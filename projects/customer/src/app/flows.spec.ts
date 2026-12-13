import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AdminOrder,
  CartLine,
  DEMONSTRATION_LOCATIONS,
  MockAdminOrderService,
  MockAdminSessionService,
  MockCartService,
  MockCatalogService,
  MockCustomerAuthService,
  MockLocationService,
  MockLoyaltyService,
  MockOrderService,
  MockPromotionService,
  SAMPLE_PRODUCTS,
} from '../../../data/src/public-api';

function sampleCartLine(index = 0): CartLine {
  const product = SAMPLE_PRODUCTS[index];
  return {
    key: `sample-key-${product.id}`,
    product,
    selectedOptions: [],
    note: '',
    quantity: 1,
    unitPriceInCents: product.priceInCents ?? 0,
  };
}

describe('regras locais e integração de serviços — Rede Raízes do Nordeste', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  it('cenário 1 e 3: pedido concluído segue fluxo completo sem pular conferência ou creditar pontos antes da retirada', () => {
    const orders = TestBed.inject(MockOrderService);
    const admin = TestBed.inject(MockAdminOrderService);
    const loyalty = TestBed.inject(MockLoyaltyService);

    const created = orders.create(
      'Maria Silva',
      'maria@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
      undefined,
      { customerId: 'demo-customer-001' },
    );

    expect(created.status).toBe('awaiting_review');
    expect(orders.simulatePayment(created.id, 'approved')).toBe(true);
    expect(orders.findById(created.id)?.status).toBe('awaiting_review');
    expect(loyalty.getBalance('demo-customer-001')).toBe(425);

    expect(admin.confirmForKitchen('RN-DEMO-201', 'attendant')).toBe(true);
    expect(admin.findById('RN-DEMO-201')?.status).toBe('confirmed');
    expect(admin.advanceKitchen('RN-DEMO-201', 'kitchen')).toBe(true);
    expect(admin.findById('RN-DEMO-201')?.status).toBe('preparing');
    expect(admin.advanceKitchen('RN-DEMO-201', 'kitchen')).toBe(true);
    expect(admin.findById('RN-DEMO-201')?.status).toBe('ready');
    expect(admin.confirmPickup('RN-DEMO-201', 'attendant')).toBe(true);
    expect(admin.findById('RN-DEMO-201')?.status).toBe('completed');
  });

  it('cenário 2: rejeita pedido inválido (sem itens, total incompatível, e-mail inválido, entrega sem endereço ou em unidade sem entrega)', () => {
    const orders = TestBed.inject(MockOrderService);
    const fortaleza = DEMONSTRATION_LOCATIONS[1];

    expect(() =>
      orders.create('Cliente', 'cliente@exemplo.invalid', '', 'pix', 0, [], DEMONSTRATION_LOCATIONS[0], 'pickup'),
    ).toThrow();

    expect(() =>
      orders.create(
        'Cliente',
        'cliente@exemplo.invalid',
        '',
        'pix',
        1900,
        [sampleCartLine(0)],
        DEMONSTRATION_LOCATIONS[0],
        'pickup',
      ),
    ).toThrow();

    expect(() =>
      orders.create(
        'Cliente',
        'email-invalido',
        '',
        'pix',
        1800,
        [sampleCartLine(0)],
        DEMONSTRATION_LOCATIONS[0],
        'pickup',
      ),
    ).toThrow();

    expect(() =>
      orders.create(
        'Cliente',
        'cliente@exemplo.invalid',
        '',
        'pix',
        1800,
        [sampleCartLine(0)],
        fortaleza,
        'delivery',
        { street: 'Rua A', number: '10', neighborhood: 'Centro' },
      ),
    ).toThrow();

    expect(orders.orders()).toHaveLength(0);
  });

  it('cenários 4, 5, 6 e 7: pagamento recusado permite nova tentativa sem duplicar; inconclusivo bloqueia nova cobrança', () => {
    const orders = TestBed.inject(MockOrderService);
    const order = orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );

    expect(orders.simulatePayment(order.id, 'declined', 'pix')).toBe(true);
    expect(orders.findById(order.id)?.paymentStatus).toBe('declined');
    expect(orders.simulatePayment(order.id, 'inconclusive', 'card')).toBe(true);
    expect(orders.orders()).toHaveLength(1);
    expect(orders.findById(order.id)?.paymentMethod).toBe('card');

    expect(orders.simulatePayment(order.id, 'approved')).toBe(false);
    expect(orders.resolveInconclusivePayment(order.id, 'approved')).toBe(true);
    expect(orders.findById(order.id)?.paymentStatus).toBe('approved');
    expect(orders.resolveInconclusivePayment(order.id, 'declined')).toBe(false);
  });

  it('cenário 8: substituição aceita com acréscimo simula cobrança complementar; menor valor solicita estorno parcial', () => {
    const service = TestBed.inject(MockAdminOrderService);

    const pricey = service.findById('RN-DEMO-207') as AdminOrder;
    const oldTotal = pricey.totalInCents;
    expect(service.confirmForKitchen(pricey.id)).toBe(false);
    expect(service.recordSubstitutionDecision(pricey.id, 'accepted', 'attendant')).toBe(true);
    const updatedPricey = service.findById(pricey.id) as AdminOrder;
    expect(updatedPricey.items?.[0].product.name).toBe('Tapioca especial com queijo coalho');
    expect(updatedPricey.totalInCents).toBe(oldTotal + 400);
    expect(updatedPricey.substitution?.complementaryChargeSimulated).toBe(true);
    expect(service.confirmForKitchen(pricey.id)).toBe(true);

    const cheaper = service.findById('RN-DEMO-203') as AdminOrder;
    const cheaperOriginalTotal = cheaper.totalInCents;
    expect(service.recordSubstitutionDecision(cheaper.id, 'accepted', 'attendant')).toBe(true);
    const updatedCheaper = service.findById(cheaper.id) as AdminOrder;
    expect(updatedCheaper.totalInCents).toBe(cheaperOriginalTotal - 200);
    expect(updatedCheaper.paymentAmountInCents).toBe(cheaperOriginalTotal);
    expect(updatedCheaper.refundStatus).toBe('requested');
  });

  it('cenário 9: substituição recusada remove item indisponível, solicita estorno e cancela se ficar sem itens', () => {
    const service = TestBed.inject(MockAdminOrderService);
    const original = service.findById('RN-DEMO-203') as AdminOrder;
    const oldTotal = original.totalInCents;

    expect(service.recordSubstitutionDecision('RN-DEMO-203', 'accepted', 'kitchen')).toBe(false);
    expect(service.recordSubstitutionDecision(original.id, 'declined', 'attendant')).toBe(true);
    const updated = service.findById(original.id) as AdminOrder;
    expect(updated.items?.some((item) => item.product.name === 'Tapioca de queijo coalho')).toBe(false);
    expect(updated.totalInCents).toBeLessThan(oldTotal);
    expect(updated.refundStatus).toBe('requested');

    expect(service.beginRefund(original.id, 'manager')).toBe(true);
    expect(service.completeRefund(original.id, oldTotal - updated.totalInCents, 'manager')).toBe(true);
    expect(service.findById(original.id)?.refundStatus).toBe('partial');
    expect(service.beginRefund(original.id, 'manager')).toBe(true);
    expect(service.completeRefund(original.id, oldTotal, 'manager')).toBe(true);
    expect(service.findById(original.id)?.paymentStatus).toBe('refunded');

    expect(service.recordSubstitutionDecision('RN-DEMO-207', 'declined', 'attendant')).toBe(true);
    expect(service.findById('RN-DEMO-207')?.status).toBe('cancelled');
    expect(service.findById('RN-DEMO-207')?.refundStatus).toBe('requested');
  });

  it('cenário 10: cancelamento pelo cliente antes vs após confirmação e aprovação posterior de inconclusivo (Regra 3.6)', () => {
    const orders = TestBed.inject(MockOrderService);
    const orderBeforeReview = orders.create(
      'Ana',
      'ana@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    orders.simulatePayment(orderBeforeReview.id, 'inconclusive');
    const cancelResult = orders.cancelByCustomer(orderBeforeReview.id, 'Desistência');
    expect(cancelResult).toEqual({ ok: true, outcome: 'cancelled' });
    expect(orders.findById(orderBeforeReview.id)?.status).toBe('cancelled');

    expect(orders.resolveInconclusivePayment(orderBeforeReview.id, 'approved')).toBe(true);
    expect(orders.findById(orderBeforeReview.id)?.refundStatus).toBe('requested');
    expect(orders.findById(orderBeforeReview.id)?.needsRefundOnApproval).toBe(true);

    const admin = TestBed.inject(MockAdminOrderService);
    expect(admin.cancelOrder('RN-DEMO-204', 'attendant')).toBe(false);
    expect(admin.cancelOrder('RN-DEMO-204', 'manager', 'Item em falta')).toBe(true);
    expect(admin.findById('RN-DEMO-204')?.status).toBe('cancelled');
    expect(admin.findById('RN-DEMO-204')?.refundStatus).toBe('requested');
  });

  it('cenário 11: fidelidade credita pontos inteiros somente na retirada por atendente e mantém saldo coerente com histórico', () => {
    const service = TestBed.inject(MockAdminOrderService);
    const loyalty = TestBed.inject(MockLoyaltyService);

    expect(loyalty.creditForCompletedOrder('demo-customer-001', 'order-x', 1.5)).toBe(false);
    expect(loyalty.redeemPoints('demo-customer-001', 0.5, 'teste')).toBe(false);

    expect(service.confirmPickup('RN-DEMO-205', 'manager')).toBe(false);
    expect(service.confirmPickup('RN-DEMO-205', 'attendant')).toBe(true);
    expect(service.confirmPickup('RN-DEMO-205', 'attendant')).toBe(false);
    expect(service.findById('RN-DEMO-205')?.status).toBe('completed');
    expect(loyalty.getBalance('demo-customer-001')).toBe(455);

    const txs = loyalty.getTransactions('demo-customer-001');
    const ledgerSum = txs.reduce((acc, tx) => acc + (tx.type === 'credit' ? tx.points : -tx.points), 0);
    expect(ledgerSum).toBe(loyalty.getBalance('demo-customer-001'));

    const redemption = loyalty.redeemReward('demo-customer-001', 'reward-cafe');
    expect(redemption.ok).toBe(true);
    expect(loyalty.getBalance('demo-customer-001')).toBe(305);
  });

  it('cenário 12: autenticação demonstrativa e preferências LGPD mantêm estado na sessão', () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.login('invalido', '123').ok).toBe(false);

    const reg = auth.register({
      name: 'Joana Nordeste',
      email: 'joana@exemplo.invalid',
      phone: '81999990000',
      password: 'segredo123',
      acceptPrivacyNotice: true,
      marketingConsent: false,
    });
    expect(reg.ok).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);

    auth.updatePrivacyPreferences({ personalization: true, marketing: false });
    expect(auth.privacyPreferences().personalization).toBe(true);
    expect(auth.privacyPreferences().marketing).toBe(false);

    const req = auth.requestLgpdAction('access_export');
    expect(req?.type).toBe('access_export');
    expect(auth.lgpdRequests()).toHaveLength(1);
  });

  it('cenário 13: cardápio por unidade varia disponibilidade, bloqueia indisponíveis e valida promoções', () => {
    const catalog = TestBed.inject(MockCatalogService);
    const locations = TestBed.inject(MockLocationService);
    const cart = TestBed.inject(MockCartService);
    const promotions = TestBed.inject(MockPromotionService);

    locations.selectLocation('fortaleza-demo');
    const fortalezaMenu = catalog.forLocation('fortaleza-demo');
    const paoDeQueijoFortaleza = fortalezaMenu.find((p) => p.id === 'sample-04')!;
    expect(paoDeQueijoFortaleza.availability).toBe('unavailable');
    expect(cart.add(paoDeQueijoFortaleza)).toBe(false);
    expect(cart.lines()).toHaveLength(0);

    locations.selectLocation('recife-centro-demo');
    const recifeMenu = catalog.forLocation('recife-centro-demo');
    const paoDeQueijoRecife = recifeMenu.find((p) => p.id === 'sample-04')!;
    expect(paoDeQueijoRecife.availability).toBe('available');
    expect(cart.add(paoDeQueijoRecife)).toBe(true);

    cart.setQuantity(cart.lines()[0].key, 3);
    const promoOk = promotions.evaluate('RAIZES10', cart.lines(), 'recife-centro-demo');
    expect(promoOk.valid).toBe(true);
    expect(promoOk.discountInCents).toBe(360);

    const promoExpired = promotions.evaluate('SAOJOAO2025', cart.lines(), 'recife-centro-demo');
    expect(promoExpired.valid).toBe(false);
  });

  it('cenário 14: sessão administrativa diferencia permissões entre papéis e ignora quantidades inválidas no carrinho', () => {
    const session = TestBed.inject(MockAdminSessionService);
    session.setRole('kitchen');
    expect(session.can('advance_kitchen')).toBe(true);
    expect(session.can('cancel_order')).toBe(false);
    expect(session.can('manage_users')).toBe(false);

    session.setRole('attendant');
    expect(session.can('confirm_pickup')).toBe(true);
    expect(session.can('advance_kitchen')).toBe(false);

    const cart = TestBed.inject(MockCartService);
    cart.add(SAMPLE_PRODUCTS[0]);
    const key = cart.lines()[0].key;
    cart.setQuantity(key, 2.5);
    cart.setQuantity(key, Number.POSITIVE_INFINITY);
    cart.setQuantity(key, 100);
    expect(cart.lines()[0].quantity).toBe(1);
  });
});
