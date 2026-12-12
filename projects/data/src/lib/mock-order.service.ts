import { computed, Injectable, signal } from '@angular/core';
import { CartLine, DeliveryAddress, FulfillmentType, OrderSummary, PaymentMethod, PaymentStatus, StoreLocation } from './models';

@Injectable({ providedIn: 'root' })
export class MockOrderService {
  readonly orders = signal<readonly OrderSummary[]>([]);
  readonly latestOrder = computed(() => this.orders()[0] ?? null);
  private sequence = 1;

  create(
    customerName: string,
    customerEmail: string,
    customerPhone: string,
    paymentMethod: PaymentMethod,
    totalInCents: number,
    items: readonly CartLine[],
    storeLocation: StoreLocation,
    fulfillmentType: FulfillmentType,
    deliveryAddress?: DeliveryAddress,
  ): OrderSummary {
    const order: OrderSummary = {
      id: `RN-DEMO-${this.sequence++}`,
      customerName,
      customerEmail,
      customerPhone: customerPhone || undefined,
      status: 'awaiting_review',
      paymentStatus: 'processing',
      paymentMethod,
      fulfillmentType,
      storeLocation,
      deliveryAddress,
      createdAt: new Date().toISOString(),
      totalInCents,
      items,
    };
    this.orders.update((current) => [order, ...current]);
    return order;
  }

  setPaymentStatus(orderId: string, paymentStatus: PaymentStatus): void {
    this.orders.update((current) =>
      current.map((order) => (order.id === orderId ? { ...order, paymentStatus } : order)),
    );
  }

  findById(orderId: string): OrderSummary | null {
    return this.orders().find((order) => order.id === orderId) ?? null;
  }
}
