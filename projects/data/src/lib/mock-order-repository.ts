import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { OrderStatus, OrderSummary, PaymentStatus } from './models';
import {
  DuplicateOrderIdError,
  ORDER_PERSISTENCE,
  OrderPersistence,
  OrderUpdateDecision,
} from './order-persistence';
import { OrderChangeChannel, OrderChangeEventType } from './order-change-channel';

export type NewOrderDraft = Omit<OrderSummary, 'id' | 'createdAt' | 'revision'> & {
  readonly id?: string;
  readonly createdAt?: string;
};

export type OrderUpdater = (current: OrderSummary) => OrderSummary | undefined;

const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  awaiting_review: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const PAYMENT_TRANSITIONS: Readonly<Record<PaymentStatus, readonly PaymentStatus[]>> = {
  processing: ['approved', 'declined', 'inconclusive'],
  declined: ['declined', 'approved', 'inconclusive'],
  inconclusive: ['approved', 'declined'],
  approved: ['refunded'],
  refunded: [],
};

@Injectable({ providedIn: 'root' })
export class MockOrderRepository implements OnDestroy {
  private readonly persistence: OrderPersistence = inject(ORDER_PERSISTENCE);
  private readonly changeChannel = inject(OrderChangeChannel);
  private readonly mutableOrders = signal<readonly OrderSummary[]>([]);
  readonly orders = this.mutableOrders.asReadonly();
  private readonly mutableSynchronizationError = signal<unknown | null>(null);
  readonly synchronizationError = this.mutableSynchronizationError.asReadonly();
  private readonly mutableSynchronizationInProgress = signal(false);
  readonly synchronizationInProgress = this.mutableSynchronizationInProgress.asReadonly();
  readonly customerOrders = computed(() =>
    this.orders().filter((order) => order.origin === 'customer'),
  );
  private initialization?: Promise<void>;
  private idSequence = 1;
  private hydrated = false;
  private readonly changesDuringHydration = new Set<string>();
  private stopListening?: () => void;
  private fullRefresh?: Promise<void>;
  private fullRefreshPending = false;
  private readonly orderRefreshes = new Map<string, Promise<void>>();
  private readonly orderRefreshPending = new Set<string>();
  private foregroundRefreshQueued = false;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private retryAttempt = 0;
  private removeForegroundListeners?: () => void;
  private destroyed = false;

  initialize(): Promise<void> {
    if (!this.initialization) {
      this.listenForForegroundRecovery();
      this.stopListening = this.changeChannel.subscribe((message) => {
        if (!this.hydrated) {
          this.changesDuringHydration.add(message.orderId);
          return;
        }
        void this.refreshFromStorage(message.orderId);
      });
      const hydrate = async (): Promise<void> => {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            await this.persistence.initialize();
            this.mergeStorageOrders(await this.persistence.list());
            this.hydrated = true;
            const changedIds = [...this.changesDuringHydration];
            this.changesDuringHydration.clear();
            await Promise.all(changedIds.map((orderId) => this.refreshFromStorage(orderId)));
            return;
          } catch (error) {
            this.hydrated = false;
            if (attempt === 2) throw error;
            await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          }
        }
      };

      this.initialization = hydrate().catch((error: unknown) => {
        this.stopListening?.();
        this.stopListening = undefined;
        this.removeForegroundListeners?.();
        this.removeForegroundListeners = undefined;
        this.changesDuringHydration.clear();
        this.initialization = undefined;
        throw error;
      });
    }
    return this.initialization;
  }

  async getById(orderId: string): Promise<OrderSummary | undefined> {
    await this.initialize();
    const order = await this.persistence.findById(orderId);
    if (!order) return undefined;
    this.replaceCachedIfNewer(order);
    return this.findById(orderId);
  }

  findById(orderId: string): OrderSummary | undefined {
    return this.orders().find((order) => order.id === orderId);
  }

  async list(): Promise<readonly OrderSummary[]> {
    await this.initialize();
    const orders = await this.persistence.list();
    this.mergeStorageOrders(orders);
    return orders;
  }

  async retrySynchronization(): Promise<void> {
    await this.initialize();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.retryAttempt = 0;
    await this.refreshAllFromStorage();
  }

  async create(draft: NewOrderDraft): Promise<OrderSummary> {
    await this.initialize();
    const providedId = draft.id;
    const { id: _ignoredId, createdAt, ...orderFields } = draft;
    const attempts = providedId ? 1 : 4;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const id = providedId ?? this.nextUniqueId();
      if (this.findById(id)) {
        if (providedId) {
          throw new DuplicateOrderIdError(`Já existe um pedido com o identificador ${id}.`);
        }
        continue;
      }

      const order: OrderSummary = {
        ...orderFields,
        id,
        revision: 1,
        createdAt: createdAt ?? new Date().toISOString(),
      };

      try {
        await this.persistence.create(order);
        this.mutableOrders.update((current) => [order, ...current]);
        this.changeChannel.publish('order.created', order.id);
        return order;
      } catch (error) {
        if (!(error instanceof DuplicateOrderIdError) || providedId || attempt === attempts - 1) {
          throw error;
        }
      }
    }

    throw new Error('Não foi possível gerar um identificador único para o pedido.');
  }

  async seed(orders: readonly OrderSummary[]): Promise<number> {
    await this.initialize();
    const inserted = await this.persistence.seed(
      orders.map((order) => ({ ...order, revision: validRevision(order.revision) })),
    );
    if (inserted.length) {
      const knownIds = new Set(this.orders().map((order) => order.id));
      this.mutableOrders.update((current) => [
        ...current,
        ...inserted.filter((order) => {
          if (knownIds.has(order.id)) return false;
          knownIds.add(order.id);
          return true;
        }),
      ]);
      for (const order of inserted) this.changeChannel.publish('order.created', order.id);
    }
    return inserted.length;
  }

  async update(orderId: string, expectedRevision: number, updater: OrderUpdater): Promise<boolean> {
    await this.initialize();
    let previousOrder: OrderSummary | undefined;
    const result = await this.persistence.update(
      orderId,
      expectedRevision,
      (stored): OrderUpdateDecision => {
        const previous = { ...stored, revision: validRevision(stored.revision) };
        previousOrder = previous;
        const next = updater(previous);
        const valid =
          !!next &&
          next.id === previous.id &&
          (next.revision === previous.revision || next.revision === undefined) &&
          next.createdAt === previous.createdAt &&
          next.origin === previous.origin &&
          this.isValidTransition(previous, next) &&
          !this.isUnchanged(previous, next);
        return {
          changed: valid,
          order: valid ? { ...next, revision: previous.revision + 1 } : previous,
        };
      },
    );

    if (result.outcome !== 'updated') return false;
    this.replaceCached(result.order);
    for (const type of this.eventsForUpdate(previousOrder, result.order)) {
      this.changeChannel.publish(type, orderId);
    }
    return true;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopListening?.();
    this.removeForegroundListeners?.();
    if (this.retryTimer) clearTimeout(this.retryTimer);
  }

  private refreshFromStorage(orderId: string): Promise<void> {
    if (this.fullRefresh) {
      this.fullRefreshPending = true;
      return this.fullRefresh;
    }
    const existing = this.orderRefreshes.get(orderId);
    if (existing) {
      this.orderRefreshPending.add(orderId);
      return existing;
    }

    const refresh = this.persistence
      .findById(orderId)
      .then((order) => {
        if (order) this.replaceCachedIfNewer(order);
      })
      .catch((error: unknown) => this.markSynchronizationFailed(error))
      .finally(() => {
        this.orderRefreshes.delete(orderId);
        if (this.orderRefreshPending.delete(orderId)) void this.refreshFromStorage(orderId);
      });
    this.orderRefreshes.set(orderId, refresh);
    return refresh;
  }

  private refreshAllFromStorage(): Promise<void> {
    if (this.fullRefresh) return this.fullRefresh;

    this.mutableSynchronizationInProgress.set(true);
    const refresh = this.persistence
      .list()
      .then((orders) => {
        this.mergeStorageOrders(orders);
        this.markSynchronizationSucceeded();
      })
      .catch((error: unknown) => this.markSynchronizationFailed(error))
      .finally(() => {
        this.mutableSynchronizationInProgress.set(false);
        this.fullRefresh = undefined;
        if (this.fullRefreshPending) {
          this.fullRefreshPending = false;
          void this.refreshAllFromStorage();
        }
      });
    this.fullRefresh = refresh;
    return refresh;
  }

  private listenForForegroundRecovery(): void {
    const browserWindow = globalThis.window;
    const browserDocument = globalThis.document;
    if (!browserWindow || !browserDocument) return;

    const onFocus = () => {
      if (browserDocument.visibilityState === 'visible') this.queueForegroundRefresh();
    };
    const onVisibilityChange = () => {
      if (browserDocument.visibilityState === 'visible') this.queueForegroundRefresh();
    };
    browserWindow.addEventListener('focus', onFocus);
    browserDocument.addEventListener('visibilitychange', onVisibilityChange);
    this.removeForegroundListeners = () => {
      browserWindow.removeEventListener('focus', onFocus);
      browserDocument.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private queueForegroundRefresh(): void {
    if (this.destroyed || !this.hydrated || this.foregroundRefreshQueued) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.retryAttempt = 0;
    this.foregroundRefreshQueued = true;
    queueMicrotask(() => {
      this.foregroundRefreshQueued = false;
      if (this.destroyed) return;
      void this.refreshAllFromStorage();
    });
  }

  private mergeStorageOrders(orders: readonly OrderSummary[]): void {
    const cachedById = new Map(this.orders().map((order) => [order.id, order]));
    const merged = orders.map((stored) => {
      const cached = cachedById.get(stored.id);
      return cached && cached.revision > stored.revision ? cached : stored;
    });
    const storedIds = new Set(orders.map((order) => order.id));
    for (const cached of cachedById.values()) {
      if (!storedIds.has(cached.id)) merged.push(cached);
    }
    this.mutableOrders.set(merged);
  }

  private replaceCachedIfNewer(order: OrderSummary): void {
    const cached = this.findById(order.id);
    if (!cached || order.revision >= cached.revision) this.replaceCached(order);
  }

  private markSynchronizationSucceeded(): void {
    this.mutableSynchronizationError.set(null);
    this.retryAttempt = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }

  private markSynchronizationFailed(error: unknown): void {
    this.mutableSynchronizationError.set(error);
    this.scheduleSynchronizationRetry();
  }

  private scheduleSynchronizationRetry(): void {
    if (this.destroyed || this.retryTimer || this.retryAttempt >= 3) return;
    const delays = [250, 500, 1000];
    const delay = delays[this.retryAttempt++];
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      if (this.destroyed) return;
      void this.refreshAllFromStorage();
    }, delay);
  }

  private eventsForUpdate(
    previous: OrderSummary | undefined,
    next: OrderSummary,
  ): readonly OrderChangeEventType[] {
    if (!previous) return [];
    const events: OrderChangeEventType[] = [];
    if (previous.status !== next.status) {
      const statusEvent: Partial<Record<OrderStatus, OrderChangeEventType>> = {
        confirmed: 'order.confirmed',
        preparing: 'order.preparation_started',
        ready: 'order.ready',
        completed: 'order.picked_up',
        cancelled: 'order.cancelled',
      };
      const event = statusEvent[next.status];
      if (event) events.push(event);
    }
    if (!previous.cancellationRequested && next.cancellationRequested) {
      events.push('order.cancellation_requested');
    }
    if (
      previous.paymentStatus !== next.paymentStatus ||
      previous.paymentMethod !== next.paymentMethod ||
      previous.paymentAmountInCents !== next.paymentAmountInCents
    ) {
      events.push('payment.updated');
    }
    if (
      previous.substitution?.status !== next.substitution?.status ||
      previous.substitution?.originalProductName !== next.substitution?.originalProductName ||
      previous.substitution?.suggestedProductName !== next.substitution?.suggestedProductName ||
      previous.substitution?.priceDifferenceInCents !== next.substitution?.priceDifferenceInCents
    ) {
      events.push('order.substitution_updated');
    }
    if (
      previous.refundStatus !== next.refundStatus ||
      previous.refundAmountInCents !== next.refundAmountInCents ||
      previous.refundRequestedAmountInCents !== next.refundRequestedAmountInCents
    ) {
      events.push('order.refund_updated');
    }
    if (
      previous.feedback?.rating !== next.feedback?.rating ||
      previous.feedback?.kind !== next.feedback?.kind ||
      previous.feedback?.comment !== next.feedback?.comment ||
      previous.feedback?.createdAt !== next.feedback?.createdAt
    ) {
      events.push('order.feedback_updated');
    }
    return events;
  }

  private replaceCached(order: OrderSummary): void {
    this.mutableOrders.update((current) => {
      const index = current.findIndex((item) => item.id === order.id);
      if (index < 0) return [order, ...current];
      const updated = [...current];
      updated[index] = order;
      return updated;
    });
  }

  private isValidTransition(previous: OrderSummary, next: OrderSummary): boolean {
    if (
      previous.status !== next.status &&
      !ORDER_TRANSITIONS[previous.status].includes(next.status)
    ) {
      return false;
    }
    if (
      previous.paymentStatus !== next.paymentStatus &&
      !PAYMENT_TRANSITIONS[previous.paymentStatus].includes(next.paymentStatus)
    ) {
      return false;
    }
    if (
      previous.status !== next.status &&
      next.status === 'confirmed' &&
      (next.paymentStatus !== 'approved' || next.substitution?.status === 'pending')
    ) {
      return false;
    }
    if (next.paymentStatus === 'refunded' && next.refundStatus !== 'refunded') return false;
    return true;
  }

  private isUnchanged(previous: OrderSummary, next: OrderSummary): boolean {
    const previousKeys = Object.keys(previous) as (keyof OrderSummary)[];
    const nextKeys = Object.keys(next) as (keyof OrderSummary)[];
    return (
      previousKeys.length === nextKeys.length &&
      previousKeys.every((key) => Object.is(previous[key], next[key]))
    );
  }

  private nextUniqueId(): string {
    const randomId = globalThis.crypto?.randomUUID?.();
    const fallback = `${Date.now().toString(36)}-${this.idSequence++}-${Math.random()
      .toString(36)
      .slice(2)}`;
    return `RN-DEMO-${randomId ?? fallback}`;
  }
}

function validRevision(revision: number | undefined): number {
  return Number.isSafeInteger(revision) && (revision ?? 0) > 0 ? revision! : 1;
}
