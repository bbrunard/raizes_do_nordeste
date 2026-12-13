import { Injectable, signal } from '@angular/core';
import { CartLine, Promotion, PromotionEvaluation } from './models';

export const DEMO_PROMOTIONS: readonly Promotion[] = [
  {
    id: 'promo-raizes10',
    code: 'RAIZES10',
    title: '10% de desconto na sacola',
    description: 'Válido em pedidos a partir de R$ 25,00 em qualquer unidade demonstrativa.',
    discountType: 'percentage',
    discountValue: 10,
    minSubtotalInCents: 2500,
    validUntil: '2026-12-31T23:59:59Z',
    active: true,
  },
  {
    id: 'promo-cafe5',
    code: 'CAFE5',
    title: 'R$ 5,00 off em Bebidas e Bolos',
    description:
      'Desconto fixo demonstrativo em pedidos com itens de Bebidas ou Bolos a partir de R$ 15,00.',
    discountType: 'fixed_cents',
    discountValue: 500,
    minSubtotalInCents: 1500,
    validUntil: '2026-12-31T23:59:59Z',
    active: true,
    applicableCategories: ['Bebidas', 'Bolos'],
  },
  {
    id: 'promo-recife',
    code: 'RECIFE4',
    title: 'R$ 4,00 off na Unidade Recife',
    description: 'Campanha regional demonstrativa exclusiva para a Unidade Recife.',
    discountType: 'fixed_cents',
    discountValue: 400,
    minSubtotalInCents: 1800,
    validUntil: '2026-12-31T23:59:59Z',
    active: true,
    locationIds: ['recife-centro-demo'],
  },
  {
    id: 'promo-expirada',
    code: 'SAOJOAO2025',
    title: 'Campanha Junina (encerrada)',
    description: 'Promoção demonstrativa já encerrada para validação de vigência.',
    discountType: 'percentage',
    discountValue: 15,
    minSubtotalInCents: 2000,
    validUntil: '2025-06-30T23:59:59Z',
    active: false,
  },
];

@Injectable({ providedIn: 'root' })
export class MockPromotionService {
  readonly promotions = signal<readonly Promotion[]>(DEMO_PROMOTIONS);

  activePromotions(): readonly Promotion[] {
    const now = Date.now();
    return this.promotions().filter(
      (promo) => promo.active && new Date(promo.validUntil).getTime() >= now,
    );
  }

  evaluate(
    code: string,
    items: readonly CartLine[],
    locationId: string,
    referenceDate = new Date(),
  ): PromotionEvaluation {
    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      return { valid: false, discountInCents: 0, reason: 'Informe um cupom promocional.' };
    }

    const promo = this.promotions().find((item) => item.code.toUpperCase() === normalized);
    if (!promo) {
      return { valid: false, discountInCents: 0, reason: 'Cupom não encontrado na demonstração.' };
    }

    if (!promo.active || new Date(promo.validUntil).getTime() < referenceDate.getTime()) {
      return {
        valid: false,
        promotion: promo,
        discountInCents: 0,
        reason: `A campanha ${promo.code} está encerrada ou fora do período de validade.`,
      };
    }

    if (promo.locationIds?.length && !promo.locationIds.includes(locationId)) {
      return {
        valid: false,
        promotion: promo,
        discountInCents: 0,
        reason: `O cupom ${promo.code} não se aplica à unidade selecionada.`,
      };
    }

    const subtotalInCents = items.reduce(
      (sum, line) => sum + line.unitPriceInCents * line.quantity,
      0,
    );

    if (subtotalInCents < promo.minSubtotalInCents) {
      return {
        valid: false,
        promotion: promo,
        discountInCents: 0,
        reason: `Subtotal mínimo de R$ ${(promo.minSubtotalInCents / 100).toFixed(2).replace('.', ',')} não atingido para ${promo.code}.`,
      };
    }

    if (promo.applicableCategories?.length) {
      const hasCategory = items.some((line) =>
        promo.applicableCategories?.includes(line.product.category),
      );
      if (!hasCategory) {
        return {
          valid: false,
          promotion: promo,
          discountInCents: 0,
          reason: `O cupom ${promo.code} exige pelo menos um item das categorias: ${promo.applicableCategories.join(', ')}.`,
        };
      }
    }

    const rawDiscount =
      promo.discountType === 'percentage'
        ? Math.floor((subtotalInCents * promo.discountValue) / 100)
        : promo.discountValue;

    const discountInCents = Math.min(subtotalInCents, Math.max(0, rawDiscount));

    return {
      valid: true,
      promotion: promo,
      discountInCents,
    };
  }
}
