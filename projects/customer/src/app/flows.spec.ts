import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AdminOrder,
  CartLine,
  DEMONSTRATION_LOCATIONS,
  MockAdminOrderService,
  MockCartService,
  MockLoyaltyService,
  MockOrderService,
  SAMPLE_PRODUCTS,
} from '../../../data/src/public-api';

function sampleCartLine(): CartLine {
  const product = SAMPLE_PRODUCTS[0];
  return {
    key: 'sample-key',
    product,
    selectedOptions: [],
    note: '',
    quantity: 1,
    unitPriceInCents: product.priceInCents ?? 0,
  };
}

describe('regras locais da Rede Raízes', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  it('atualiza o produto e o total quando uma substituição é aceita', () => {
    const service = TestBed.inject(MockAdminOrderService);
    const original = service.findById('RN-DEMO-207') as AdminOrder;
    const oldTotal = original.totalInCents;

    expect(service.confirmForKitchen(original.id)).toBe(false);
    expect(service.recordSubstitutionDecision(original.id, 'accepted')).toBe(true);
    const updated = service.findById(original.id) as AdminOrder;
    expect(updated.items?.[0].product.name).toBe('Tapioca especial com queijo coalho');
    expect(updated.totalInCents).toBe(oldTotal + 400);
    expect(service.confirmForKitchen(original.id)).toBe(true);
  });

  it('remove o item indisponível quando a substituição é recusada', () => {
    const service = TestBed.inject(MockAdminOrderService);
    const original = service.findById('RN-DEMO-203') as AdminOrder;
    const oldTotal = original.totalInCents;

    expect(service.recordSubstitutionDecision(original.id, 'declined')).toBe(true);
    const updated = service.findById(original.id) as AdminOrder;
    expect(updated.items?.some((item) => item.product.name === 'Tapioca de queijo coalho')).toBe(
      false,
    );
    expect(updated.totalInCents).toBeLessThan(oldTotal);
    expect(updated.paymentAmountInCents).toBe(oldTotal);
    expect(updated.refundStatus).toBe('requested');
    expect(service.waitingForReview().some((order) => order.id === original.id)).toBe(true);
    expect(service.beginRefund(original.id)).toBe(true);
    expect(service.completeRefund(original.id, oldTotal - updated.totalInCents)).toBe(true);
    expect(service.findById(original.id)?.refundStatus).toBe('partial');
    expect(service.beginRefund(original.id)).toBe(true);
    expect(service.completeRefund(original.id, oldTotal)).toBe(true);
    expect(service.findById(original.id)?.paymentStatus).toBe('refunded');
  });

  it('valida substituições no serviço e rejeita respostas duplicadas e da cozinha', () => {
    const service = TestBed.inject(MockAdminOrderService);
    expect(service.recordSubstitutionDecision('RN-DEMO-203', 'accepted', 'kitchen')).toBe(false);
    expect(service.recordSubstitutionDecision('RN-DEMO-203', 'accepted')).toBe(true);
    expect(service.recordSubstitutionDecision('RN-DEMO-203', 'declined')).toBe(false);
  });

  it('cancela e solicita estorno se a recusa remover o único item', () => {
    const service = TestBed.inject(MockAdminOrderService);
    expect(service.recordSubstitutionDecision('RN-DEMO-207', 'declined')).toBe(true);
    expect(service.findById('RN-DEMO-207')?.status).toBe('cancelled');
    expect(service.findById('RN-DEMO-207')?.refundStatus).toBe('requested');
    expect(service.beginRefund('RN-DEMO-207')).toBe(true);
  });

  it('aceita somente pontos inteiros positivos e impede crédito duplicado', () => {
    const loyalty = TestBed.inject(MockLoyaltyService);
    expect(loyalty.creditForCompletedOrder('demo-customer-001', 'order-x', 1.5)).toBe(false);
    expect(loyalty.redeemPoints('demo-customer-001', 0.5, 'teste')).toBe(false);
    expect(loyalty.creditForCompletedOrder('demo-customer-001', 'order-x', 23)).toBe(true);
    expect(loyalty.creditForCompletedOrder('demo-customer-001', 'order-x', 23)).toBe(false);
    expect(loyalty.getBalance('demo-customer-001')).toBe(448);
  });

  it('ignora quantidades fracionárias, infinitas e acima do limite do carrinho', () => {
    const cart = TestBed.inject(MockCartService);
    cart.add(SAMPLE_PRODUCTS[0]);
    const key = cart.lines()[0].key;
    cart.setQuantity(key, 2.5);
    cart.setQuantity(key, Number.POSITIVE_INFINITY);
    cart.setQuantity(key, 100);
    expect(cart.lines()[0].quantity).toBe(1);
    cart.setQuantity(key, 3);
    expect(cart.lines()[0].quantity).toBe(3);
    cart.setQuantity(key, 0);
    expect(cart.lines()).toHaveLength(0);
  });

  it('permite retirada somente a atendente e credita pontos uma vez', () => {
    const service = TestBed.inject(MockAdminOrderService);
    const loyalty = TestBed.inject(MockLoyaltyService);
    expect(service.confirmPickup('RN-DEMO-205', 'manager')).toBe(false);
    expect(service.confirmPickup('RN-DEMO-205', 'attendant')).toBe(true);
    expect(service.confirmPickup('RN-DEMO-205', 'attendant')).toBe(false);
    expect(service.findById('RN-DEMO-205')?.status).toBe('completed');
    expect(loyalty.getBalance('demo-customer-001')).toBe(455);
    expect(loyalty.getTransactions('demo-customer-001')).toHaveLength(1);
  });

  it('registra pagamento simulado e bloqueia nova tentativa enquanto inconclusivo', () => {
    const orders = TestBed.inject(MockOrderService);
    const order = orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine()],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    expect(orders.simulatePayment(order.id, 'inconclusive')).toBe(true);
    expect(orders.simulatePayment(order.id, 'approved')).toBe(false);
    expect(orders.resolveInconclusivePayment(order.id, 'approved')).toBe(true);
    expect(orders.findById(order.id)?.paymentStatus).toBe('approved');
    expect(orders.resolveInconclusivePayment(order.id, 'declined')).toBe(false);
    const declined = orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine()],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    expect(orders.simulatePayment(declined.id, 'declined')).toBe(true);
    expect(orders.simulatePayment(declined.id, 'approved')).toBe(true);
    expect(orders.findById(declined.id)?.paymentStatus).toBe('approved');
  });

  it('rejeita pedido sem itens e valor total incompatível', () => {
    const orders = TestBed.inject(MockOrderService);
    expect(() =>
      orders.create(
        'Cliente demo',
        'cliente@exemplo.invalid',
        '',
        'pix',
        0,
        [],
        DEMONSTRATION_LOCATIONS[0],
        'pickup',
      ),
    ).toThrow();
    expect(() =>
      orders.create(
        'Cliente demo',
        'cliente@exemplo.invalid',
        '',
        'pix',
        1900,
        [sampleCartLine()],
        DEMONSTRATION_LOCATIONS[0],
        'pickup',
      ),
    ).toThrow();
    expect(orders.orders()).toHaveLength(0);
  });
});
