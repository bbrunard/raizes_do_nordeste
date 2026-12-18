import { OrderSummary, SubstitutionStatus } from './models';

export function applySubstitutionDecision(
  current: OrderSummary,
  orderId: string,
  status: Exclude<SubstitutionStatus, 'pending'>,
): OrderSummary | undefined {
  const substitution = current.substitution;
  if (
    !substitution ||
    substitution.status !== 'pending' ||
    !Number.isSafeInteger(substitution.priceDifferenceInCents)
  )
    return undefined;

  const items = [...(current.items ?? [])];
  const index = substitution.originalItemKey
    ? items.findIndex((item) => item.key === substitution.originalItemKey)
    : items.findIndex((item) => item.product.name === substitution.originalProductName);
  const isLegacyRequest = !substitution.kind;
  if (index < 0 && (isLegacyRequest || substitution.kind !== 'add_product')) return undefined;

  if (status === 'declined' && !isLegacyRequest) {
    // Keep the paid order unchanged when the customer proposal is rejected.
  } else if (status === 'accepted' && substitution.kind === 'add_product') {
    const quantity = substitution.originalQuantity ?? 1;
    const unitPriceInCents = substitution.priceDifferenceInCents;
    const product = substitution.suggestedProduct;
    if (
      !product ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 99 ||
      unitPriceInCents < 0
    ) {
      return undefined;
    }
    items.push({
      key: `substitution-${orderId}-${current.revision}`,
      product: {
        ...product,
        id: product.id,
        name: substitution.suggestedProductName,
        priceInCents: unitPriceInCents,
      },
      selectedOptions: substitution.selectedOptions ?? [],
      note: '',
      quantity,
      unitPriceInCents,
    });
  } else if (status === 'accepted' && substitution.kind === 'add_modifiers') {
    const original = items[index];
    const selectedOptions = [...original.selectedOptions, ...(substitution.selectedOptions ?? [])];
    const unitPriceInCents = original.unitPriceInCents + substitution.priceDifferenceInCents;
    if (!Number.isSafeInteger(unitPriceInCents) || unitPriceInCents < 0) return undefined;
    items[index] = { ...original, selectedOptions, unitPriceInCents };
  } else if (status === 'accepted' && (substitution.kind === 'replace' || isLegacyRequest)) {
    const original = items[index];
    const unitPriceInCents = original.unitPriceInCents + substitution.priceDifferenceInCents;
    if (!Number.isSafeInteger(unitPriceInCents) || unitPriceInCents < 0) return undefined;
    items[index] = {
      ...original,
      product: substitution.suggestedProduct
        ? {
            ...substitution.suggestedProduct,
            id: substitution.suggestedProduct.id,
            name: substitution.suggestedProductName,
          }
        : {
            ...original.product,
            id: `substitute-${orderId}`,
            name: substitution.suggestedProductName,
            priceInCents: unitPriceInCents,
          },
      selectedOptions:
        substitution.kind === 'replace'
          ? (substitution.selectedOptions ?? [])
          : substitution.suggestedProduct
            ? []
            : original.selectedOptions,
      unitPriceInCents,
    };
  } else if (isLegacyRequest) {
    items.splice(index, 1);
  }

  const allItemsRemoved = isLegacyRequest && status === 'declined' && items.length === 0;
  const subtotalInCents = items.reduce(
    (sum, item) => sum + item.unitPriceInCents * item.quantity,
    0,
  );
  if (!Number.isSafeInteger(subtotalInCents)) return undefined;

  const deliveryFeeInCents = allItemsRemoved
    ? 0
    : (current.deliveryFeeInCents ??
      (current.fulfillmentType === 'delivery' ? current.storeLocation.deliveryFeeInCents : 0));
  const requestedDiscount = current.discountInCents ?? 0;
  if (
    !Number.isSafeInteger(deliveryFeeInCents) ||
    deliveryFeeInCents < 0 ||
    !Number.isSafeInteger(requestedDiscount) ||
    requestedDiscount < 0
  )
    return undefined;
  const discountInCents = Math.min(requestedDiscount, subtotalInCents);
  const totalInCents = subtotalInCents + deliveryFeeInCents - discountInCents;
  if (!Number.isSafeInteger(totalInCents) || totalInCents < 0) return undefined;

  const paidAmount = current.paymentAmountInCents ?? current.totalInCents;
  const cheaperAccepted = status === 'accepted' && totalInCents < paidAmount;
  const moreExpensiveAccepted = status === 'accepted' && totalInCents > paidAmount;
  const needsRefund =
    current.paymentStatus === 'approved' &&
    (cheaperAccepted || (isLegacyRequest && status === 'declined'));
  const refundRequestedAmountInCents = needsRefund
    ? Math.max(0, paidAmount - totalInCents - (current.refundAmountInCents ?? 0))
    : current.refundRequestedAmountInCents;

  return {
    ...current,
    items,
    subtotalInCents,
    deliveryFeeInCents,
    discountInCents: discountInCents > 0 ? discountInCents : undefined,
    totalInCents,
    paymentAmountInCents: moreExpensiveAccepted ? totalInCents : paidAmount,
    ...(needsRefund
      ? {
          refundStatus: 'requested' as const,
          refundAmountInCents: current.refundAmountInCents ?? 0,
          refundRequestedAmountInCents,
        }
      : {}),
    substitution: {
      ...substitution,
      status,
      ...(moreExpensiveAccepted
        ? {
            complementaryChargeSimulated: true,
            complementaryChargeAmountInCents: totalInCents - paidAmount,
          }
        : {}),
    },
    ...(allItemsRemoved ? { status: 'cancelled' as const } : {}),
  };
}
