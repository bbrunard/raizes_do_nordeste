import { computed, Injectable, signal } from '@angular/core';
import {
  CartLine,
  DeliveryAddress,
  FulfillmentType,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  StoreLocation,
} from './models';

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
    const expectedTotalInCents = items.reduce(
      (sum, item) => sum + item.unitPriceInCents * item.quantity,
      fulfillmentType === 'delivery' ? storeLocation.deliveryFeeInCents : 0,
    );
    if (
      !customerName.trim() ||
      !/^\S+@\S+\.\S+$/.test(customerEmail.trim()) ||
      !Number.isSafeInteger(totalInCents) ||
      totalInCents <= 0 ||
      totalInCents !== expectedTotalInCents ||
      items.length === 0 ||
      items.some(
        (item) =>
          !Number.isSafeInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 99 ||
          !Number.isSafeInteger(item.unitPriceInCents) ||
          item.unitPriceInCents < 0,
      ) ||
      (fulfillmentType === 'delivery' &&
        (!storeLocation.deliveryAvailable ||
          !deliveryAddress?.street.trim() ||
          !deliveryAddress.number.trim() ||
          !deliveryAddress.neighborhood.trim())) ||
      (fulfillmentType === 'pickup' && !storeLocation.pickupAvailable)
    )
      throw new Error('Dados inválidos para criar o pedido demonstrativo.');
    const order: OrderSummary = {
      id: `RN-DEMO-${this.sequence++}`,
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      customerPhone: customerPhone.trim() || undefined,
      status: 'awaiting_review',
      paymentStatus: 'processing',
      paymentMethod,
      fulfillmentType,
      storeLocation,
      deliveryAddress,
      createdAt: new Date().toISOString(),
      totalInCents,
      paymentAmountInCents: totalInCents,
      items,
    };
    this.orders.update((current) => [order, ...current]);
    return order;
  }

  simulatePayment(orderId: string, result: 'approved' | 'declined' | 'inconclusive'): boolean {
    const order = this.findById(orderId);
    if (!order || !['processing', 'declined'].includes(order.paymentStatus)) return false;
    this.updatePaymentStatus(orderId, result);
    return true;
  }

  resolveInconclusivePayment(orderId: string, result: 'approved' | 'declined'): boolean {
    const order = this.findById(orderId);
    if (!order || order.paymentStatus !== 'inconclusive') return false;
    this.updatePaymentStatus(orderId, result);
    return true;
  }

  private updatePaymentStatus(orderId: string, paymentStatus: PaymentStatus): void {
    this.orders.update((current) =>
      current.map((order) => (order.id === orderId ? { ...order, paymentStatus } : order)),
    );
  }

  findById(orderId: string): OrderSummary | null {
    return this.orders().find((order) => order.id === orderId) ?? null;
  }
}
