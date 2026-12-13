import { InjectionToken } from '@angular/core';
import { OrderSummary } from './models';

export interface OrderUpdateDecision {
  readonly changed: boolean;
  readonly order: OrderSummary;
}

export type PersistedOrderUpdate =
  | { readonly outcome: 'updated'; readonly order: OrderSummary }
  | { readonly outcome: 'unchanged' | 'not_found' };

export interface OrderPersistence {
  initialize(): Promise<void>;
  list(): Promise<readonly OrderSummary[]>;
  findById(orderId: string): Promise<OrderSummary | undefined>;
  create(order: OrderSummary): Promise<void>;
  seed(orders: readonly OrderSummary[]): Promise<readonly OrderSummary[]>;
  update(
    orderId: string,
    expectedRevision: number,
    decide: (current: OrderSummary) => OrderUpdateDecision,
  ): Promise<PersistedOrderUpdate>;
}

export class OrderStorageError extends Error {
  override readonly name: string = 'OrderStorageError';

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

export class DuplicateOrderIdError extends OrderStorageError {
  override readonly name: string = 'DuplicateOrderIdError';
}

export const ORDER_PERSISTENCE = new InjectionToken<OrderPersistence>('ORDER_PERSISTENCE');
