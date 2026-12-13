import { computed, Injectable, signal } from '@angular/core';
import {
  CartLine,
  DeliveryAddress,
  FulfillmentType,
  OrderFeedback,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  StoreLocation,
} from './models';

export interface CreateOrderOptions {
  readonly customerId?: string;
  readonly promotionCode?: string;
  readonly discountInCents?: number;
}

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
    options?: CreateOrderOptions,
  ): OrderSummary {
    const subtotalInCents = items.reduce(
      (sum, item) => sum + item.unitPriceInCents * item.quantity,
      0,
    );
    const deliveryFeeInCents = fulfillmentType === 'delivery' ? storeLocation.deliveryFeeInCents : 0;
    const discountInCents = options?.discountInCents ?? 0;
    const expectedTotalInCents = subtotalInCents + deliveryFeeInCents - discountInCents;

    if (
      !customerName.trim() ||
      !/^\S+@\S+\.\S+$/.test(customerEmail.trim()) ||
      !Number.isSafeInteger(discountInCents) ||
      discountInCents < 0 ||
      discountInCents > subtotalInCents ||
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
      customerId: options?.customerId,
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
      subtotalInCents,
      deliveryFeeInCents,
      discountInCents: discountInCents > 0 ? discountInCents : undefined,
      promotionCode: options?.promotionCode?.trim().toUpperCase() || undefined,
      totalInCents,
      paymentAmountInCents: totalInCents,
      refundStatus: 'none',
      items,
    };
    this.orders.update((current) => [order, ...current]);
    return order;
  }

    simulatePayment(
      orderId: string,
      result: 'approved' | 'declined' | 'inconclusive',
      paymentMethod ?: PaymentMethod,
    ): boolean {
      const order = this.findById(orderId);
      if (!order || !['processing', 'declined'].includes(order.paymentStatus)) return false;
      this.orders.update((current) =>
        current.map((item) =>
          item.id === orderId
            ? {
              ...item,
              paymentStatus: result,
              paymentMethod: paymentMethod ?? item.paymentMethod,
            }
            : item,
        ),
      );
      return true;
    }

    resolveInconclusivePayment(orderId: string, result: 'approved' | 'declined'): boolean {
      const order = this.findById(orderId);
      if (!order || order.paymentStatus !== 'inconclusive') return false;
      const needsRefund = order.status === 'cancelled' && result === 'approved';
      this.orders.update((current) =>
        current.map((item) =>
          item.id === orderId
            ? {
              ...item,
              paymentStatus: result,
              ...(needsRefund
                ? {
                  refundStatus: 'requested' as const,
                  refundAmountInCents: 0,
                  needsRefundOnApproval: true,
                }
                : {}),
            }
            : item,
        ),
      );
      return true;
    }

    cancelByCustomer(
      orderId: string,
      reason = 'Solicitado pelo cliente na demonstração',
    ): { ok: boolean; outcome: 'cancelled' | 'requested_admin' | 'invalid' } {
      const order = this.findById(orderId);
      if (!order || ['completed', 'cancelled'].includes(order.status)) {
        return { ok: false, outcome: 'invalid' };
      }

      const cleanReason = reason.trim() || 'Solicitado pelo cliente na demonstração';
      if (order.status === 'awaiting_review') {
        const needsRefund = order.paymentStatus === 'approved';
        const pendingInconclusive = order.paymentStatus === 'inconclusive';
        this.orders.update((current) =>
          current.map((item) =>
            item.id === orderId
              ? {
                ...item,
                status: 'cancelled',
                cancelledBy: 'customer',
                cancellationReason: cleanReason,
                ...(needsRefund
                  ? { refundStatus: 'requested' as const, refundAmountInCents: 0 }
                  : {}),
                ...(pendingInconclusive ? { needsRefundOnApproval: true } : {}),
              }
              : item,
          ),
        );
        return { ok: true, outcome: 'cancelled' };
      }

      if (order.cancellationRequested) {
        return { ok: false, outcome: 'invalid' };
      }

      this.orders.update((current) =>
        current.map((item) =>
          item.id === orderId
            ? {
              ...item,
              cancellationRequested: true,
              cancellationReason: cleanReason,
            }
            : item,
        ),
      );
      return { ok: true, outcome: 'requested_admin' };
    }

    submitFeedback(
      orderId: string,
      rating: OrderFeedback['rating'],
      kind: OrderFeedback['kind'],
      comment: string,
    ): boolean {
      const order = this.findById(orderId);
      if (!order || !comment.trim() || !['completed', 'cancelled'].includes(order.status)) {
        return false;
      }
      const feedback: OrderFeedback = {
        rating,
        kind,
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      };
      this.orders.update((current) =>
        current.map((item) => (item.id === orderId ? { ...item, feedback } : item)),
      );
      return true;
    }

    findById(orderId: string): OrderSummary | null {
      return this.orders().find((order) => order.id === orderId) ?? null;
    }

    ordersForCustomer(customerId ?: string): readonly OrderSummary[] {
  if (!customerId) return this.orders();
  return this.orders().filter(
    (order) => !order.customerId || order.customerId === customerId,
  );
}
}
