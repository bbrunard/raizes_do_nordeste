import { computed, inject, Injectable } from '@angular/core';
import {
  CartLine,
  CustomerSubstitutionProposal,
  DeliveryAddress,
  FulfillmentType,
  OrderFeedback,
  OrderSummary,
  PaymentMethod,
  StoreLocation,
  Product,
  SelectedProductOption,
} from './models';
import { MockOrderRepository } from './mock-order-repository';
import { applySubstitutionDecision } from './substitution-decision';
import { MockCatalogService } from './mock-catalog.service';

function resolveSelectedOptions(
  product: Product,
  selectedOptionIds: readonly string[],
  existingOptions: readonly SelectedProductOption[] = [],
  optionalOnly = false,
): readonly SelectedProductOption[] | undefined {
  if (new Set(selectedOptionIds).size !== selectedOptionIds.length) return undefined;
  const groups = product.modifierGroups ?? [];
  const selected: SelectedProductOption[] = [];

  for (const id of selectedOptionIds) {
    const group = groups.find((candidate) => candidate.options.some((option) => option.id === id));
    const option = group?.options.find((candidate) => candidate.id === id);
    if (!group || !option || (optionalOnly && group.required)) return undefined;
    selected.push({
      groupId: group.id,
      groupName: group.name,
      optionId: option.id,
      optionName: option.name,
      additionalPriceInCents: option.additionalPriceInCents,
    });
  }

  const combined = [...existingOptions, ...selected];
  if (existingOptions.some((existing) => selected.some((item) => item.optionId === existing.optionId))) {
    return undefined;
  }
  for (const group of groups) {
    const count = combined.filter((option) => option.groupId === group.id).length;
    if ((group.required && count === 0) || (group.selection === 'single' && count > 1)) {
      return undefined;
    }
    if (group.maxSelections !== undefined && count > group.maxSelections) return undefined;
  }
  return selected;
}

function basePrice(product: Product): number | undefined {
  const price = product.priceInCents;
  return Number.isSafeInteger(price) && (price ?? -1) >= 0 ? price : undefined;
}

export interface CreateOrderOptions {
  readonly customerId?: string;
  readonly promotionCode?: string;
  readonly discountInCents?: number;
}

@Injectable({ providedIn: 'root' })
export class MockOrderService {
  private readonly repository = inject(MockOrderRepository);
  private readonly catalog = inject(MockCatalogService);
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

  async requestSubstitution(
    orderId: string,
    proposal: CustomerSubstitutionProposal,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (
      !order ||
      order.origin !== 'customer' ||
      order.status !== 'awaiting_review' ||
      order.paymentStatus !== 'approved' ||
      order.substitution?.status === 'pending'
    ) {
      return false;
    }

    const items = order.items ?? [];
    const original = proposal.originalItemKey
      ? items.find((item) => item.key === proposal.originalItemKey)
      : undefined;
    if (
      (proposal.kind === 'replace' || proposal.kind === 'add_modifiers') &&
      !original
    ) return false;

    const productId = proposal.kind === 'add_modifiers' ? original?.product.id : proposal.productId;
    const product = productId
      ? this.catalog.forLocation(order.storeLocation.id).find((item) => item.id === productId)
      : undefined;
    if (!product || product.availability !== 'available') return false;

    const selectedOptions = resolveSelectedOptions(
      product,
      proposal.selectedOptionIds ?? [],
      proposal.kind === 'add_modifiers' ? original?.selectedOptions : [],
      proposal.kind === 'add_modifiers',
    );
    if (!selectedOptions) return false;

    const productPrice = basePrice(product);
    if (productPrice === undefined) return false;
    const optionsPrice = selectedOptions.reduce(
      (sum, option) => sum + option.additionalPriceInCents,
      0,
    );
    const proposedUnitPrice =
      proposal.kind === 'add_modifiers'
        ? (original?.unitPriceInCents ?? 0) + optionsPrice
        : productPrice + optionsPrice;
    if (!Number.isSafeInteger(proposedUnitPrice) || proposedUnitPrice < 0) return false;

    const quantity =
      proposal.kind === 'add_product' ? proposal.quantity : original?.quantity;
    if (!Number.isSafeInteger(quantity) || (quantity ?? 0) < 1 || (quantity ?? 0) > 99) {
      return false;
    }

    const difference =
      proposal.kind === 'replace'
        ? proposedUnitPrice - (original?.unitPriceInCents ?? 0)
        : proposal.kind === 'add_modifiers'
          ? optionsPrice
          : proposedUnitPrice;
    if (!Number.isSafeInteger(difference)) return false;

    const substitution = {
      kind: proposal.kind,
      originalProductName: original?.product.name ?? 'Produto adicional',
      originalItemKey: original?.key,
      originalQuantity: quantity,
      suggestedProductName: product.name,
      suggestedProduct: product,
      selectedOptions,
      priceDifferenceInCents: difference,
      reason: proposal.reason?.trim() || 'Solicitação enviada pelo cliente',
      status: 'pending' as const,
    };

    return this.repository.update(orderId, order.revision, (current) => {
      if (
        current.origin !== 'customer' ||
        current.status !== 'awaiting_review' ||
        current.paymentStatus !== 'approved' ||
        current.substitution?.status === 'pending'
      ) {
        return undefined;
      }
      return { ...current, substitution };
    });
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
