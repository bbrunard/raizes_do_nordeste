import { computed, inject, Injectable } from '@angular/core';
import {
  CartLine,
  DeliveryAddress,
  FulfillmentType,
  OrderFeedback,
  OrderSummary,
  PaymentMethod,
  StoreLocation,
} from './models';
import { MockOrderRepository } from './mock-order-repository';

export interface CreateOrderOptions {
  readonly customerId?: string;
  readonly promotionCode?: string;
  readonly discountInCents?: number;
}

@Injectable({ providedIn: 'root' })
export class MockOrderService {
  private readonly repository = inject(MockOrderRepository);
  readonly orders = this.repository.orders;
  readonly latestOrder = computed(() => this.repository.customerOrders()[0] ?? null);

  async create(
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
  ): Promise<OrderSummary> {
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
    ) {
      throw new Error('Dados inválidos para criar o pedido demonstrativo.');
    }

    return this.repository.create({
      origin: 'customer',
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
      subtotalInCents,
      deliveryFeeInCents,
      discountInCents: discountInCents > 0 ? discountInCents : undefined,
      promotionCode: options?.promotionCode?.trim().toUpperCase() || undefined,
      totalInCents,
      paymentAmountInCents: totalInCents,
      refundStatus: 'none',
      items,
    });
  }

  async simulatePayment(
    orderId: string,
    result: 'approved' | 'declined' | 'inconclusive',
    paymentMethod?: PaymentMethod,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (!order || !['processing', 'declined'].includes(order.paymentStatus)) return false;
    return this.repository.update(orderId, order.revision, (current) => ({
      ...current,
      paymentStatus: result,
      paymentMethod: paymentMethod ?? current.paymentMethod,
    }));
  }

  async resolveInconclusivePayment(orderId: string, result: 'approved' | 'declined'): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (!order || order.paymentStatus !== 'inconclusive') return false;
    const needsRefund = order.status === 'cancelled' && result === 'approved';
    return this.repository.update(orderId, order.revision, (current) => ({
      ...current,
      paymentStatus: result,
      ...(needsRefund
        ? {
            refundStatus: 'requested' as const,
            refundAmountInCents: 0,
            needsRefundOnApproval: true,
          }
        : {}),
    }));
  }

  async cancelByCustomer(
    orderId: string,
    reason = 'Solicitado pelo cliente na demonstração',
  ): Promise<{ ok: boolean; outcome: 'cancelled' | 'requested_admin' | 'invalid' }> {
    const order = await this.repository.getById(orderId);
    if (!order || ['completed', 'cancelled'].includes(order.status)) {
      return { ok: false, outcome: 'invalid' };
    }

    const cleanReason = reason.trim() || 'Solicitado pelo cliente na demonstração';
    if (order.status === 'awaiting_review') {
      const cancelled = await this.repository.update(orderId, order.revision, (current) => {
        if (current.status !== 'awaiting_review') return undefined;
        return {
          ...current,
          status: 'cancelled',
          cancelledBy: 'customer',
          cancellationReason: cleanReason,
          ...(current.paymentStatus === 'approved'
            ? { refundStatus: 'requested' as const, refundAmountInCents: 0 }
            : {}),
          ...(current.paymentStatus === 'inconclusive' ? { needsRefundOnApproval: true } : {}),
        };
      });
      return cancelled
        ? { ok: true, outcome: 'cancelled' }
        : { ok: false, outcome: 'invalid' };
    }

    if (order.cancellationRequested) return { ok: false, outcome: 'invalid' };
    const requested = await this.repository.update(orderId, order.revision, (current) => {
      if (['completed', 'cancelled'].includes(current.status) || current.cancellationRequested)
        return undefined;
      return { ...current, cancellationRequested: true, cancellationReason: cleanReason };
    });
    return requested
      ? { ok: true, outcome: 'requested_admin' }
      : { ok: false, outcome: 'invalid' };
  }

  async submitFeedback(
    orderId: string,
    rating: OrderFeedback['rating'],
    kind: OrderFeedback['kind'],
    comment: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (!order || !comment.trim() || !['completed', 'cancelled'].includes(order.status)) {
      return false;
    }
    const feedback: OrderFeedback = {
      rating,
      kind,
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    };
    return this.repository.update(orderId, order.revision, (current) => ({ ...current, feedback }));
  }

  findById(orderId: string): OrderSummary | null {
    return this.repository.findById(orderId) ?? null;
  }

  getById(orderId: string): Promise<OrderSummary | undefined> {
    return this.repository.getById(orderId);
  }

  ordersForCustomer(customerId?: string): readonly OrderSummary[] {
    if (!customerId) return [];
    return this.repository.orders().filter((order) => order.customerId === customerId);
  }
}
