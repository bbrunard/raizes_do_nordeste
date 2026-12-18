
import { computed, effect, inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  AdminNotificationCategory,
  AdminNotificationRecord,
  MockOrderRepository,
  OrderChangeChannel,
  ORDER_PERSISTENCE,
  OrderSummary,
} from '@raizes/data';

const CATEGORIES: readonly AdminNotificationCategory[] = [
  'order_review',
  'payment_verification',
  'kitchen',
  'substitutions',
  'refunds',
];

const OPEN_REFUND_STATUSES = ['requested', 'processing', 'partial'];

@Injectable({ providedIn: 'root' })
export class AdminNotificationService implements OnDestroy {
  private readonly repository = inject(MockOrderRepository);
  private readonly persistence = inject(ORDER_PERSISTENCE);
  private readonly changeChannel = inject(OrderChangeChannel);

  private readonly ready = signal(false);
  private readonly mutableNotifications =
    signal<readonly AdminNotificationRecord[]>([]);

  readonly notifications = this.mutableNotifications.asReadonly();

  private previousOrders = new Map<string, OrderSummary>();
  private processing = Promise.resolve();
  private initialization?: Promise<void>;
  private readonly stopListening: () => void;

  readonly unreadCounts = computed(() => {
    const orders = new Map(
      this.repository.orders().map((order) => [order.id, order]),
    );

    return Object.fromEntries(
      CATEGORIES.map((category) => [
        category,
        this.notifications().filter(
          (notification) =>
            notification.category === category &&
            notification.readAt === undefined &&
            this.isActive(category, orders.get(notification.orderId)),
        ).length,
      ]),
    ) as Record<AdminNotificationCategory, number>;
  });

  constructor() {
    this.stopListening = this.changeChannel.subscribe((message) => {
      if (message.type === 'notification.updated') {
        void this.refreshNotifications().catch((error: unknown) => {
          console.error('Falha ao sincronizar notificações administrativas.', error);
        });
      }
    });

    effect(() => {
      const orders = this.repository.orders();

      if (!this.ready()) return;

      this.enqueueDetection(orders);
    });
  }

  async initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = (async () => {
        await this.repository.initialize();

        this.mutableNotifications.set(
          await this.persistence.listNotifications(),
        );

        // O estado já existente é a referência inicial.
        // Não deve gerar notificações retroativas.
        this.previousOrders = new Map(
          this.repository.orders().map((order) => [order.id, order]),
        );

        this.ready.set(true);
      })().catch((error: unknown) => {
        this.initialization = undefined;
        throw error;
      });
    }

    await this.initialization;
  }

  async markAsRead(
    categories: readonly AdminNotificationCategory[],
  ): Promise<void> {
    if (categories.length === 0) return;

    await this.persistence.markNotificationsRead(
      categories,
      new Date().toISOString(),
    );

    this.changeChannel.publishNotificationUpdate();
    await this.refreshNotifications();
  }

  async refreshNotifications(): Promise<void> {
    this.mutableNotifications.set(
      await this.persistence.listNotifications(),
    );
  }

  async waitForProcessing(): Promise<void> {
    await this.processing;
  }

  ngOnDestroy(): void {
    this.stopListening();
  }

  private enqueueDetection(orders: readonly OrderSummary[]): void {
    const snapshot = [...orders];

    this.processing = this.processing
      .then(() => this.detectTransitions(snapshot))
      .catch((error: unknown) => {
        console.error('Falha ao processar notificações administrativas.', error);
      });
  }

  private async detectTransitions(
    orders: readonly OrderSummary[],
  ): Promise<void> {
    const nextOrders = new Map(orders.map((order) => [order.id, order]));
    const createdNotifications: AdminNotificationRecord[] = [];

    for (const order of orders) {
      if (order.origin === 'admin_demo') continue;

      const previous = this.previousOrders.get(order.id);

      for (const category of CATEGORIES) {
        if (
          this.enteredCategory(category, previous, order)
        ) {
          createdNotifications.push({
            id: `${category}:${order.id}:${order.revision}`,
            category,
            orderId: order.id,
            sourceRevision: order.revision,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    // Atualiza o snapshot antes de aguardar o IndexedDB,
    // evitando processar novamente a mesma transição.
    this.previousOrders = nextOrders;

    for (const notification of createdNotifications) {
      await this.persistence.saveNotification(notification);
    }

    if (createdNotifications.length > 0) {
      await this.refreshNotifications();
    }
  }

  private enteredCategory(
    category: AdminNotificationCategory,
    previous: OrderSummary | undefined,
    current: OrderSummary,
  ): boolean {
    switch (category) {
      case 'order_review':
        return (
          this.isWaitingForReview(current) &&
          !this.isWaitingForReview(previous)
        );

      case 'payment_verification':
        return (
          this.isWaitingForPayment(current) &&
          !this.isWaitingForPayment(previous)
        );

      case 'kitchen':
        return (
          current.status === 'confirmed' &&
          previous?.status !== 'confirmed'
        );

      case 'substitutions':
        return (
          current.substitution?.status === 'pending' &&
          previous?.substitution?.status !== 'pending'
        );

      case 'refunds':
        return (
          OPEN_REFUND_STATUSES.includes(current.refundStatus) &&
          !OPEN_REFUND_STATUSES.includes(previous?.refundStatus ?? 'none')
        );
    }
  }

  private isWaitingForReview(order?: OrderSummary): boolean {
    return !!order &&
      order.status === 'awaiting_review' &&
      order.paymentStatus === 'approved' &&
      order.substitution?.status !== 'pending';
  }

  private isWaitingForPayment(order?: OrderSummary): boolean {
    return !!order &&
      order.status === 'awaiting_review' &&
      ['processing', 'inconclusive'].includes(order.paymentStatus);
  }

  private isActive(
    category: AdminNotificationCategory,
    order?: OrderSummary,
  ): boolean {
    if (!order || order.origin === 'admin_demo') return false;

    switch (category) {
      case 'order_review':
        return this.isWaitingForReview(order);

      case 'payment_verification':
        return this.isWaitingForPayment(order);

      case 'kitchen':
        return order.status === 'confirmed';

      case 'substitutions':
        return order.substitution?.status === 'pending';

      case 'refunds':
        return OPEN_REFUND_STATUSES.includes(order.refundStatus);
    }
  }
}
