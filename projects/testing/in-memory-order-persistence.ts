import { OrderSummary } from '../data/src/lib/models';
import {
  DuplicateOrderIdError,
  OrderPersistence,
  OrderStorageError,
  OrderUpdateDecision,
  PersistedOrderUpdate,
  AdminNotificationCategory,
  AdminNotificationRecord,
} from '../data/src/lib/order-persistence';

export class InMemoryOrderPersistence implements OrderPersistence {
  private readonly notifications = new Map<string, AdminNotificationRecord>();
  private readonly records = new Map<string, OrderSummary>();
  failNextOperation?: 'initialize' | 'list' | 'find' | 'create' | 'seed' | 'update';
  initializeCalls = 0;
  listCalls = 0;
  findCalls = 0;

  async initialize(): Promise<void> {
    this.initializeCalls += 1;
    this.fail('initialize');
  }

  async list(): Promise<readonly OrderSummary[]> {
    this.listCalls += 1;
    this.fail('list');
    return [...this.records.values()];
  }

  async findById(orderId: string): Promise<OrderSummary | undefined> {
    this.findCalls += 1;
    this.fail('find');
    return this.records.get(orderId);
  }

  async create(order: OrderSummary): Promise<void> {
    this.fail('create');
    if (this.records.has(order.id)) throw new DuplicateOrderIdError(`ID duplicado: ${order.id}`);
    this.records.set(order.id, order);
  }

  async seed(orders: readonly OrderSummary[]): Promise<readonly OrderSummary[]> {
    this.fail('seed');

    const inserted: OrderSummary[] = [];

    for (const order of orders) {
      if (this.records.has(order.id)) continue;

      this.records.set(order.id, order);
      inserted.push(order);
    }

    return inserted;
  }

  async update(
    orderId: string,
    expectedRevision: number,
    decide: (current: OrderSummary) => OrderUpdateDecision,
  ): Promise<PersistedOrderUpdate> {
    this.fail('update');
    const current = this.records.get(orderId);
    if (!current) return { outcome: 'not_found' };
    if ((current.revision ?? 1) !== expectedRevision) return { outcome: 'unchanged' };
    const decision = decide(current);
    if (!decision.changed) return { outcome: 'unchanged' };
    this.records.set(orderId, decision.order);
    return { outcome: 'updated', order: decision.order };
  }

  async listNotifications(): Promise<readonly AdminNotificationRecord[]> {
    return [...this.notifications.values()].map((notification) => ({
      ...notification,
    }));
  }

  async saveNotification(notification: AdminNotificationRecord): Promise<void> {
    if (this.notifications.has(notification.id)) return;

    this.notifications.set(notification.id, { ...notification });
  }

  async markNotificationsRead(
    categories: readonly AdminNotificationCategory[],
    readAt: string,
  ): Promise<void> {
    const categorySet = new Set(categories);

    for (const [id, notification] of this.notifications) {
      if (categorySet.has(notification.category) && notification.readAt === undefined) {
        this.notifications.set(id, {
          ...notification,
          readAt,
        });
      }
    }
  }

  private fail(operation: NonNullable<InMemoryOrderPersistence['failNextOperation']>): void {
    if (this.failNextOperation !== operation) return;
    this.failNextOperation = undefined;
    throw new OrderStorageError(`Falha de teste em ${operation}.`);
  }
}
