import { computed, inject, Injectable, signal } from '@angular/core';
import { SAMPLE_PRODUCTS } from './mock-catalog.service';
import {
  AdminOrder,
  AdminRole,
  AuditEvent,
  AuditOperationType,
  CartLine,
  OrderStatus,
  PaymentStatus,
  RefundStatus,
  SubstitutionStatus,
} from './models';
import { DEMONSTRATION_LOCATIONS } from './mock-location.service';
import { MockLoyaltyService } from './mock-loyalty.service';
import { MockOrderRepository } from './mock-order-repository';

function sampleLine(productIndex: number, quantity: number): CartLine {
  const product = SAMPLE_PRODUCTS[productIndex];
  const requiredGroup = product.modifierGroups?.find((group) => group.required);
  const defaultOption = requiredGroup?.options[0];
  const selectedOptions =
    requiredGroup && defaultOption
      ? [
          {
            groupId: requiredGroup.id,
            groupName: requiredGroup.name,
            optionId: defaultOption.id,
            optionName: defaultOption.name,
            additionalPriceInCents: defaultOption.additionalPriceInCents,
          },
        ]
      : [];
  return {
    key: `seed-${product.id}`,
    product,
    selectedOptions,
    note: '',
    quantity,
    unitPriceInCents:
      (product.priceInCents ?? 0) +
      selectedOptions.reduce((sum, option) => sum + option.additionalPriceInCents, 0),
  };
}

function seedOrder(
  id: string,
  status: OrderStatus,
  paymentStatus: PaymentStatus,
  customerName: string,
  items: readonly CartLine[],
  minutesAgo: number,
  refundStatus: AdminOrder['refundStatus'] = 'none',
  substitution?: AdminOrder['substitution'],
  customerId?: string,
  locationIndex = 0,
): AdminOrder {
  const totalInCents = items.reduce((sum, item) => sum + item.unitPriceInCents * item.quantity, 0);
  return {
    id,
    revision: 1,
    origin: 'admin_demo',
    status,
    paymentStatus,
    customerId,
    paymentMethod: 'pix',
    fulfillmentType: 'pickup',
    storeLocation: DEMONSTRATION_LOCATIONS[locationIndex] ?? DEMONSTRATION_LOCATIONS[0],
    customerName,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    items,
    totalInCents,
    paymentAmountInCents: totalInCents,
    refundStatus,
    substitution,
  };
}

const DEMO_ADMIN_ORDERS: readonly AdminOrder[] = [
  seedOrder(
    'RN-DEMO-201',
    'awaiting_review',
    'approved',
    'Ana (demonstração)',
    [sampleLine(1, 1), sampleLine(2, 2)],
    4,
  ),
  seedOrder(
    'RN-DEMO-202',
    'awaiting_review',
    'processing',
    'João (demonstração)',
    [sampleLine(0, 1)],
    2,
  ),
  seedOrder(
    'RN-DEMO-208',
    'awaiting_review',
    'inconclusive',
    'Lia (demonstração)',
    [sampleLine(3, 1)],
    3,
    'none',
    undefined,
    undefined,
    1,
  ),
  seedOrder(
    'RN-DEMO-203',
    'awaiting_review',
    'approved',
    'Marina (demonstração)',
    [sampleLine(4, 1), sampleLine(5, 1)],
    12,
    'none',
    {
      originalProductName: 'Tapioca de queijo coalho',
      suggestedProductName: 'Tapioca de coco',
      priceDifferenceInCents: -200,
      reason: 'Item original indisponível · cenário demonstrativo',
      status: 'pending',
    },
  ),
  seedOrder(
    'RN-DEMO-207',
    'awaiting_review',
    'approved',
    'Bia (demonstração)',
    [sampleLine(4, 1)],
    10,
    'none',
    {
      originalProductName: 'Tapioca de queijo coalho',
      suggestedProductName: 'Tapioca especial com queijo coalho',
      priceDifferenceInCents: 400,
      reason: 'Substituição de item indisponível · autorização obrigatória no cenário real',
      status: 'pending',
    },
  ),
  seedOrder('RN-DEMO-204', 'preparing', 'approved', 'Caio (demonstração)', [sampleLine(1, 2)], 18),
  seedOrder(
    'RN-DEMO-205',
    'ready',
    'approved',
    'Luiza (demonstração)',
    [sampleLine(0, 1), sampleLine(3, 1)],
    28,
    'none',
    undefined,
    'demo-customer-001',
  ),
  seedOrder(
    'RN-DEMO-206',
    'cancelled',
    'approved',
    'Rafa (demonstração)',
    [sampleLine(2, 2)],
    46,
    'requested',
  ),
];

@Injectable({ providedIn: 'root' })
export class MockAdminOrderService {
  private readonly repository = inject(MockOrderRepository);
  readonly orders = this.repository.orders;
  readonly auditEvents = signal<readonly AuditEvent[]>([]);
  readonly loyaltyService = inject(MockLoyaltyService);
  readonly waitingForReview = computed(() =>
    this.orders().filter(
      (order) =>
        order.status === 'awaiting_review' &&
        order.paymentStatus === 'approved' &&
        (!order.substitution || order.substitution.status !== 'pending'),
    ),
  );
  readonly waitingForPayment = computed(() =>
    this.orders().filter(
      (order) =>
        order.status === 'awaiting_review' &&
        ['processing', 'inconclusive'].includes(order.paymentStatus),
    ),
  );
  readonly kitchenQueue = computed(() =>
    this.orders().filter((order) => ['confirmed', 'preparing', 'ready'].includes(order.status)),
  );
  private auditSequence = 1;

  private seedPromise?: Promise<void>;

  initialize(): Promise<void> {
    if (!this.seedPromise) {
      const seedOrders = async (): Promise<void> => {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            await this.repository.seed(DEMO_ADMIN_ORDERS);
            return;
          } catch (error) {
            if (attempt === 2) throw error;
            await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          }
        }
      };
      this.seedPromise = seedOrders().catch((error: unknown) => {
        this.seedPromise = undefined;
        throw error;
      });
    }
    return this.seedPromise;
  }

  async confirmForKitchen(
    orderId: string,
    actorRole: AdminRole = 'attendant',
    actorName?: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (
      !order ||
      !['attendant', 'manager', 'network_admin'].includes(actorRole) ||
      order.status !== 'awaiting_review' ||
      order.paymentStatus !== 'approved' ||
      (order.substitution && order.substitution.status === 'pending')
    )
      return false;
    return this.updateStatus(
      orderId,
      order.revision,
      'confirmed',
      actorRole,
      'Pedido conferido e enviado à cozinha',
      'order_review',
      actorName,
      `Unidade ${order.storeLocation.city}/${order.storeLocation.state}`,
    );
  }

  async advanceKitchen(
    orderId: string,
    actorRole: AdminRole = 'kitchen',
    actorName?: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);

    if (!order || !['kitchen', 'manager', 'network_admin'].includes(actorRole)) return false;

    if (!['confirmed', 'preparing'].includes(order.status)) return false;

    const next: OrderStatus = order.status === 'confirmed' ? 'preparing' : 'ready';

    if (!next) return false;

    return this.updateStatus(
      orderId,
      order.revision,
      next,
      actorRole,
      this.transitionLabel(next),
      'kitchen_progress',
      actorName,
      `Transição ${order.status} → ${next}`,
    );
  }

  registerPickup(orderId: string, actorRole: AdminRole = 'attendant', actorName?: string): Promise<boolean> {
    return this.confirmPickup(orderId, actorRole, actorName);
  }

  async confirmPickup(orderId: string, actorRole: AdminRole = 'attendant', actorName?: string): Promise<boolean> {
    const order = await this.repository.getById(orderId);

    if (!order || order.status !== 'ready') {
      return false;
    }

    if (actorRole !== 'attendant') {
      return false;
    }

    const completed = await this.updateStatus(
      orderId,
      order.revision,
      'completed',
      actorRole,
      'Retirada do pedido confirmada',
      'pickup_confirmation',
      actorName,
      order.customerId
        ? `Cliente ${order.customerId} elegível ao crédito de fidelidade`
        : 'Pedido demonstrativo sem vínculo de fidelidade',
    );
    if (!completed) return false;

    if (order.customerId) {
      const points = Math.floor(order.totalInCents / 100);

      if (points > 0) {
        this.loyaltyService.creditForCompletedOrder(order.customerId, order.id, points);
      }
    }

    return true;
  }

  async resolveInconclusivePayment(
    orderId: string,
    result: 'approved' | 'declined',
    actorRole: AdminRole = 'manager',
    actorName?: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (
      !order ||
      !['attendant', 'manager', 'network_admin'].includes(actorRole) ||
      order.paymentStatus !== 'inconclusive'
    ) {
      return false;
    }

    let lateApprovalOnCancelled = false;
    const updated = await this.repository.update(orderId, order.revision, (current) => {
      if (current.paymentStatus !== 'inconclusive') return undefined;
      lateApprovalOnCancelled = current.status === 'cancelled' && result === 'approved';
      return {
        ...current,
        paymentStatus: result,
        ...(lateApprovalOnCancelled
          ? {
              refundStatus: 'requested' as const,
              refundAmountInCents: current.refundAmountInCents ?? 0,
              needsRefundOnApproval: true,
            }
          : {}),
      };
    });
    if (!updated) return false;

    this.recordAudit(
      orderId,
      lateApprovalOnCancelled
        ? 'Pagamento inconclusivo confirmado após cancelamento; solicitação de estorno aberta'
        : result === 'approved'
          ? 'Pagamento inconclusivo resolvido como aprovado na demonstração'
          : 'Pagamento inconclusivo resolvido como recusado na demonstração',
      actorRole,
      'payment_resolution',
      actorName,
      lateApprovalOnCancelled
        ? 'Regra 3.6: aprovação posterior a cancelamento requer estorno'
        : `Resultado simulado: ${result}`,
    );

    return true;
  }

  async cancelOrder(
    orderId: string,
    actorRole: AdminRole = 'manager',
    reason = 'Cancelamento administrativo registrado na demonstração',
    actorName?: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (
      !order ||
      !['manager', 'network_admin'].includes(actorRole) ||
      ['completed', 'cancelled'].includes(order.status)
    )
      return false;
    let wasInconclusive = false;
    const cancelled = await this.repository.update(orderId, order.revision, (current) => {
      if (['completed', 'cancelled'].includes(current.status)) return undefined;
      wasInconclusive = current.paymentStatus === 'inconclusive';
      return {
        ...current,
        status: 'cancelled',
        cancelledBy: actorRole,
        cancellationReason: reason.trim() || undefined,
        refundStatus:
          current.paymentStatus === 'approved' ? ('requested' as const) : current.refundStatus,
        refundAmountInCents:
          current.paymentStatus === 'approved' ? 0 : current.refundAmountInCents,
        ...(wasInconclusive ? { needsRefundOnApproval: true } : {}),
      };
    });
    if (!cancelled) return false;
    this.recordAudit(
      orderId,
      wasInconclusive
        ? 'Cancelamento registrado com pagamento inconclusivo; monitorar estorno se houver aprovação posterior'
        : 'Cancelamento registrado; análise financeira segue separada',
      actorRole,
      'cancellation',
      actorName,
      reason.trim() || `Estado anterior: ${order.status}`,
    );
    return true;
  }

  async beginRefund(orderId: string, actorRole: AdminRole = 'manager', actorName?: string): Promise<boolean> {
    const order = await this.repository.getById(orderId);

    if (
      !order ||
      !['manager', 'network_admin'].includes(actorRole) ||
      order.paymentStatus !== 'approved' ||
      !['requested', 'partial'].includes(order.refundStatus) ||
      (order.refundAmountInCents ?? 0) >= (order.paymentAmountInCents ?? order.totalInCents)
    ) {
      return false;
    }

    if (!(await this.updateRefund(orderId, order.revision, 'processing', order.refundAmountInCents ?? 0))) return false;

    this.recordAudit(
      orderId,
      'Análise de estorno iniciada',
      actorRole,
      'refund',
      actorName,
      `Pago: R$ ${((order.paymentAmountInCents ?? order.totalInCents) / 100).toFixed(2)}`,
    );
    return true;
  }

  async completeRefund(
    orderId: string,
    amountInCents: number,
    actorRole: AdminRole = 'manager',
    actorName?: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);

    if (
      !order ||
      !['manager', 'network_admin'].includes(actorRole) ||
      order.refundStatus !== 'processing'
    ) {
      return false;
    }

    let paidAmount = 0;
    let isFullRefund = false;

    // O valor recebido representa o total acumulado, não apenas a parcela atual.
    const updated = await this.repository.update(orderId, order.revision, (current) => {
      if (current.refundStatus !== 'processing') return undefined;
      const alreadyRefunded = current.refundAmountInCents ?? 0;
      paidAmount = current.paymentAmountInCents ?? current.totalInCents;
      if (
        !Number.isSafeInteger(amountInCents) ||
        amountInCents <= alreadyRefunded ||
        amountInCents > paidAmount
      ) return undefined;
      isFullRefund = amountInCents === paidAmount;
      return {
        ...current,
        refundStatus: isFullRefund ? 'refunded' : 'partial',
        refundAmountInCents: amountInCents,
        paymentStatus: isFullRefund ? 'refunded' : current.paymentStatus,
      };
    });
    if (!updated) return false;

    this.recordAudit(
      orderId,
      isFullRefund
        ? 'Estorno total concluído na demonstração'
        : 'Estorno parcial registrado na demonstração',
      actorRole,
      'refund',
      actorName,
      `Acumulado estornado: ${amountInCents} centavos de ${paidAmount} centavos`,
    );

    return true;
  }

  async recordSubstitutionDecision(
    orderId: string,
    status: Exclude<SubstitutionStatus, 'pending'>,
    actorRole: AdminRole = 'attendant',
    actorName?: string,
  ): Promise<boolean> {
    const order = await this.repository.getById(orderId);
    if (
      !order?.substitution ||
      order.status !== 'awaiting_review' ||
      order.paymentStatus !== 'approved' ||
      order.substitution.status !== 'pending' ||
      !['accepted', 'declined'].includes(status) ||
      !['attendant', 'manager', 'network_admin'].includes(actorRole)
    )
      return false;

    let substitution = order.substitution;
    let totalInCents = order.totalInCents;
    let allItemsRemoved = false;
    let cheaperAccepted = false;
    let moreExpensiveAccepted = false;

    const updated = await this.repository.update(orderId, order.revision, (current) => {
      if (
        current.status !== 'awaiting_review' ||
        current.paymentStatus !== 'approved' ||
        current.substitution?.status !== 'pending'
      ) return undefined;

      substitution = current.substitution;
      const items = [...(current.items ?? [])];
      const index = items.findIndex((item) => item.product.name === substitution!.originalProductName);
      if (index < 0) return undefined;

      if (status === 'accepted') {
        const original = items[index];
        const unitPriceInCents = original.unitPriceInCents + substitution.priceDifferenceInCents;
        if (!Number.isSafeInteger(unitPriceInCents) || unitPriceInCents < 0) return undefined;
        items[index] = {
          ...original,
          product: {
            ...original.product,
            id: `substitute-${orderId}`,
            name: substitution.suggestedProductName,
            priceInCents: unitPriceInCents,
          },
          unitPriceInCents,
        };
      } else {
        items.splice(index, 1);
      }

      totalInCents = items.reduce((sum, item) => sum + item.unitPriceInCents * item.quantity, 0);
      allItemsRemoved = status === 'declined' && items.length === 0;
      const paidAmount = current.paymentAmountInCents ?? current.totalInCents;
      cheaperAccepted = status === 'accepted' && totalInCents < paidAmount;
      moreExpensiveAccepted = status === 'accepted' && totalInCents > paidAmount;

      return {
        ...current,
        items,
        totalInCents,
        paymentAmountInCents: moreExpensiveAccepted ? totalInCents : paidAmount,
        ...((status === 'declined' || cheaperAccepted) && current.paymentStatus === 'approved'
          ? {
              refundStatus: 'requested' as const,
              refundAmountInCents: current.refundAmountInCents ?? 0,
            }
          : {}),
        substitution: {
          ...substitution,
          status,
          ...(moreExpensiveAccepted ? { complementaryChargeSimulated: true } : {}),
        },
        ...(allItemsRemoved ? { status: 'cancelled' as const } : {}),
      };
    });
    if (!updated) return false;
    const action =
      status === 'accepted'
        ? moreExpensiveAccepted
          ? 'Substituição com acréscimo autorizada; cobrança complementar simulada na demonstração'
          : cheaperAccepted
            ? 'Substituição de menor valor aceita; diferença encaminhada para estorno parcial'
            : 'Substituição aceita; item e total atualizados na demonstração'
        : allItemsRemoved
          ? 'Substituição recusada; pedido cancelado porque não restaram itens'
          : 'Substituição recusada; item indisponível removido e total atualizado';
    this.recordAudit(
      orderId,
      action,
      actorRole,
      'substitution',
      actorName,
      `${substitution.originalProductName} → ${substitution.suggestedProductName} (dif.: ${substitution.priceDifferenceInCents} centavos)`,
    );
    return true;
  }

  recordOperationalEvent(
    resourceId: string,
    action: string,
    actorRole: AdminRole,
    operationType: AuditOperationType,
    context?: string,
    actorName?: string,
  ): void {
    this.recordAudit(resourceId, action, actorRole, operationType, actorName, context);
  }

  refundOrders(status?: RefundStatus): readonly AdminOrder[] {
    return this.orders().filter((order) =>
      status ? order.refundStatus === status : order.refundStatus !== 'none',
    );
  }

  substitutionOrders(status?: SubstitutionStatus): readonly AdminOrder[] {
    return this.orders().filter(
      (order) => order.substitution && (!status || order.substitution.status === status),
    );
  }

  findById(orderId: string): AdminOrder | undefined {
    return this.repository.findById(orderId);
  }

  getById(orderId: string): Promise<AdminOrder | undefined> {
    return this.repository.getById(orderId);
  }

  private async updateStatus(
    orderId: string,
    expectedRevision: number,
    status: OrderStatus,
    actorRole: AdminRole,
    action: string,
    operationType: AuditOperationType,
    actorName?: string,
    context?: string,
  ): Promise<boolean> {
    const updated = await this.repository.update(orderId, expectedRevision, (order) => ({ ...order, status }));
    if (!updated) return false;
    this.recordAudit(orderId, action, actorRole, operationType, actorName, context);
    return true;
  }

  private async updateRefund(
    orderId: string,
    expectedRevision: number,
    refundStatus: RefundStatus,
    refundAmountInCents: number,
  ): Promise<boolean> {
    return this.repository.update(orderId, expectedRevision, (order) => ({
      ...order,
      refundStatus,
      refundAmountInCents,
    }));
  }

  private recordAudit(
    orderId: string,
    action: string,
    actorRole: AdminRole,
    operationType?: AuditOperationType,
    actorName?: string,
    context?: string,
  ): void {
    this.auditEvents.update((events) => [
      {
        id: `audit-${this.auditSequence++}`,
        orderId,
        action,
        actorRole,
        actorName,
        operationType,
        context,
        createdAt: new Date().toISOString(),
      },
      ...events,
    ]);
  }

  private transitionLabel(status: OrderStatus): string {
    switch (status) {
      case 'preparing':
        return 'Preparo iniciado';
      case 'ready':
        return 'Pedido pronto para retirada';
      case 'completed':
        return 'Retirada registrada';
      default:
        return 'Estado atualizado';
    }
  }
}
