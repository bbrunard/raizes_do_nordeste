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
  MockOrderRepository,
  ORDER_CHANGE_ORIGIN,
  ORDER_BROADCAST_FACTORY,
  ORDER_PERSISTENCE,
  MockPromotionService,
  SAMPLE_PRODUCTS,
} from '../../../data/src/public-api';
import { InMemoryOrderPersistence } from '../../../testing/in-memory-order-persistence';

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
  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ORDER_PERSISTENCE, useValue: new InMemoryOrderPersistence() },
        { provide: ORDER_CHANGE_ORIGIN, useValue: 'customer' },
        { provide: ORDER_BROADCAST_FACTORY, useValue: () => undefined },
      ],
    });
    await TestBed.inject(MockOrderRepository).initialize();
    await TestBed.inject(MockAdminOrderService).initialize();
  });

  it('cenário 1 e 3: pedido concluído segue fluxo completo sem pular conferência ou creditar pontos antes da retirada', async () => {
    const orders = TestBed.inject(MockOrderService);
    const admin = TestBed.inject(MockAdminOrderService);
    const loyalty = TestBed.inject(MockLoyaltyService);

    const created = await orders.create(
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
    expect(await orders.simulatePayment(created.id, 'approved')).toBe(true);
    expect(orders.findById(created.id)?.status).toBe('awaiting_review');
    expect(loyalty.getBalance('demo-customer-001')).toBe(425);

    expect(admin.findById(created.id)?.id).toBe(created.id);
    expect(admin.waitingForReview().some((order) => order.id === created.id)).toBe(true);
    expect(await admin.confirmForKitchen(created.id, 'attendant')).toBe(true);
    expect(orders.findById(created.id)?.status).toBe('confirmed');
    expect(await admin.advanceKitchen(created.id, 'kitchen')).toBe(true);
    expect(orders.findById(created.id)?.status).toBe('preparing');
    expect(await admin.advanceKitchen(created.id, 'kitchen')).toBe(true);
    expect(orders.findById(created.id)?.status).toBe('ready');
    expect(await admin.confirmPickup(created.id, 'attendant')).toBe(true);
    expect(orders.findById(created.id)?.status).toBe('completed');
    expect(loyalty.getBalance('demo-customer-001')).toBe(443);
  });

  it('cenário 2: rejeita pedido inválido (sem itens, total incompatível, e-mail inválido, entrega sem endereço ou em unidade sem entrega)', async () => {
    const orders = TestBed.inject(MockOrderService);
    const fortaleza = DEMONSTRATION_LOCATIONS[1];

    await expect(
      orders.create(
        'Cliente',
        'cliente@exemplo.invalid',
        '',
        'pix',
        0,
        [],
        DEMONSTRATION_LOCATIONS[0],
        'pickup',
      ),
    ).rejects.toThrow();

    await expect(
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
    ).rejects.toThrow();

    await expect(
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
    ).rejects.toThrow();

    await expect(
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
    ).rejects.toThrow();

    expect(orders.orders().filter((order) => order.origin === 'customer')).toHaveLength(0);
  });

  it('cenários 4, 5, 6 e 7: pagamento recusado permite nova tentativa sem duplicar; inconclusivo bloqueia nova cobrança', async () => {
    const orders = TestBed.inject(MockOrderService);
    const order = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );

    expect(await orders.simulatePayment(order.id, 'declined', 'pix')).toBe(true);
    expect(orders.findById(order.id)?.paymentStatus).toBe('declined');
    expect(await orders.simulatePayment(order.id, 'inconclusive', 'card')).toBe(true);
    expect(orders.orders().filter((item) => item.origin === 'customer')).toHaveLength(1);
    expect(orders.findById(order.id)?.paymentMethod).toBe('card');

    expect(await orders.simulatePayment(order.id, 'approved')).toBe(false);
    expect(await orders.resolveInconclusivePayment(order.id, 'approved')).toBe(true);
    expect(orders.findById(order.id)?.paymentStatus).toBe('approved');
    expect(await orders.resolveInconclusivePayment(order.id, 'declined')).toBe(false);
  });

  it('cenário 8: substituição aceita com acréscimo simula cobrança complementar; menor valor solicita estorno parcial', async () => {
    const service = TestBed.inject(MockAdminOrderService);

    const pricey = service.findById('RN-DEMO-207') as AdminOrder;
    const oldTotal = pricey.totalInCents;
    expect(await service.confirmForKitchen(pricey.id)).toBe(false);
    expect(await service.recordSubstitutionDecision(pricey.id, 'accepted', 'attendant')).toBe(true);
    const updatedPricey = service.findById(pricey.id) as AdminOrder;
    expect(updatedPricey.items?.[0].product.name).toBe('Tapioca especial com queijo coalho');
    expect(updatedPricey.totalInCents).toBe(oldTotal + 400);
    expect(updatedPricey.substitution?.complementaryChargeSimulated).toBe(true);
    expect(await service.confirmForKitchen(pricey.id)).toBe(true);

    const cheaper = service.findById('RN-DEMO-203') as AdminOrder;
    const cheaperOriginalTotal = cheaper.totalInCents;
    expect(await service.recordSubstitutionDecision(cheaper.id, 'accepted', 'attendant')).toBe(
      true,
    );
    const updatedCheaper = service.findById(cheaper.id) as AdminOrder;
    expect(updatedCheaper.totalInCents).toBe(cheaperOriginalTotal - 200);
    expect(updatedCheaper.paymentAmountInCents).toBe(cheaperOriginalTotal);
    expect(updatedCheaper.refundStatus).toBe('requested');
  });

  it('cliente solicita troca e o Admin aprova com diferença por quantidade, frete e desconto', async () => {
    const orders = TestBed.inject(MockOrderService);
    const admin = TestBed.inject(MockAdminOrderService);
    const catalog = TestBed.inject(MockCatalogService);
    const location = DEMONSTRATION_LOCATIONS[0];
    const originalLine = { ...sampleCartLine(0), quantity: 2 };
    const address = { street: 'Rua Demo', number: '10', neighborhood: 'Centro' };
    const fee = location.deliveryFeeInCents;
    const originalTotal = originalLine.unitPriceInCents * 2 + fee - 500;

    const cheaperOrder = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      originalTotal,
      [originalLine],
      location,
      'delivery',
      address,
      { discountInCents: 500 },
    );
    expect(await orders.simulatePayment(cheaperOrder.id, 'approved')).toBe(true);
    const cheaperProduct = catalog.resolveForLocation(SAMPLE_PRODUCTS[4], location.id);
    expect(
      await orders.requestSubstitution(cheaperOrder.id, {
        kind: 'replace',
        originalItemKey: originalLine.key,
        productId: cheaperProduct.id,
      }),
    ).toBe(true);
    expect(orders.findById(cheaperOrder.id)?.substitution?.priceDifferenceInCents).toBe(-200);
    expect(await admin.recordSubstitutionDecision(cheaperOrder.id, 'accepted', 'attendant')).toBe(
      true,
    );

    const cheaperResult = orders.findById(cheaperOrder.id);
    expect(cheaperResult?.subtotalInCents).toBe(3200);
    expect(cheaperResult?.deliveryFeeInCents).toBe(fee);
    expect(cheaperResult?.discountInCents).toBe(500);
    expect(cheaperResult?.totalInCents).toBe(originalTotal - 400);
    expect(cheaperResult?.paymentAmountInCents).toBe(originalTotal);
    expect(cheaperResult?.refundStatus).toBe('requested');
    expect(cheaperResult?.refundRequestedAmountInCents).toBe(400);
    expect(await admin.beginRefund(cheaperOrder.id, 'manager')).toBe(true);
    expect(await admin.completeRefund(cheaperOrder.id, 400, 'manager')).toBe(true);
    expect(orders.findById(cheaperOrder.id)?.refundRequestedAmountInCents).toBe(0);

    const pricierOriginalLine = { ...sampleCartLine(5), quantity: 2 };
    const pricierOriginalTotal = pricierOriginalLine.unitPriceInCents * 2 + fee - 500;
    const pricierOrder = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      pricierOriginalTotal,
      [pricierOriginalLine],
      location,
      'delivery',
      address,
      { discountInCents: 500 },
    );
    expect(await orders.simulatePayment(pricierOrder.id, 'approved')).toBe(true);
    const pricierProduct = catalog.resolveForLocation(SAMPLE_PRODUCTS[3], location.id);
    expect(
      await orders.requestSubstitution(pricierOrder.id, {
        kind: 'replace',
        originalItemKey: pricierOriginalLine.key,
        productId: pricierProduct.id,
      }),
    ).toBe(true);
    expect(orders.findById(pricierOrder.id)?.substitution?.priceDifferenceInCents).toBe(600);
    expect(await admin.recordSubstitutionDecision(pricierOrder.id, 'accepted', 'attendant')).toBe(
      true,
    );

    const pricierResult = orders.findById(pricierOrder.id);
    expect(pricierResult?.subtotalInCents).toBe(2400);
    expect(pricierResult?.totalInCents).toBe(pricierOriginalTotal + 1200);
    expect(pricierResult?.paymentAmountInCents).toBe(pricierOriginalTotal + 1200);
    expect(pricierResult?.substitution?.complementaryChargeSimulated).toBe(true);
    expect(pricierResult?.substitution?.complementaryChargeAmountInCents).toBe(1200);
  });

  it('cliente solicita adicionais e produto extra; Admin aprova valores ou recusa sem alterar o pedido', async () => {
    const orders = TestBed.inject(MockOrderService);
    const admin = TestBed.inject(MockAdminOrderService);
    const location = DEMONSTRATION_LOCATIONS[0];
    const cuscuz = SAMPLE_PRODUCTS[1];
    const requiredGroup = cuscuz.modifierGroups?.find((group) => group.required);
    const requiredOption = requiredGroup?.options[0];
    const unitPriceInCents =
      (cuscuz.priceInCents ?? 0) + (requiredOption?.additionalPriceInCents ?? 0);
    const cuscuzLine: CartLine = {
      key: 'customer-add-modifiers-line',
      product: cuscuz,
      selectedOptions:
        requiredGroup && requiredOption
          ? [
              {
                groupId: requiredGroup.id,
                groupName: requiredGroup.name,
                optionId: requiredOption.id,
                optionName: requiredOption.name,
                additionalPriceInCents: requiredOption.additionalPriceInCents,
              },
            ]
          : [],
      note: '',
      quantity: 2,
      unitPriceInCents,
    };
    const addOnTotal = unitPriceInCents * cuscuzLine.quantity;
    const addOnOrder = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      addOnTotal,
      [cuscuzLine],
      location,
      'pickup',
    );
    expect(await orders.simulatePayment(addOnOrder.id, 'approved')).toBe(true);
    expect(
      await orders.requestSubstitution(addOnOrder.id, {
        kind: 'add_modifiers',
        originalItemKey: cuscuzLine.key,
        selectedOptionIds: ['cassava', 'banana'],
        reason: 'Adicionar acompanhamentos',
      }),
    ).toBe(true);
    expect(orders.findById(addOnOrder.id)?.substitution?.priceDifferenceInCents).toBe(550);
    expect(await admin.recordSubstitutionDecision(addOnOrder.id, 'accepted', 'attendant')).toBe(
      true,
    );
    const updatedAddOnOrder = orders.findById(addOnOrder.id);
    expect(updatedAddOnOrder?.items?.[0].selectedOptions).toHaveLength(3);
    expect(updatedAddOnOrder?.totalInCents).toBe(addOnTotal + 1100);
    expect(updatedAddOnOrder?.substitution?.complementaryChargeAmountInCents).toBe(1100);

    const baseLine = sampleCartLine(0);
    const addProductOrder = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      baseLine.unitPriceInCents,
      [baseLine],
      location,
      'pickup',
    );
    expect(await orders.simulatePayment(addProductOrder.id, 'approved')).toBe(true);
    expect(
      await orders.requestSubstitution(addProductOrder.id, {
        kind: 'add_product',
        productId: SAMPLE_PRODUCTS[5].id,
        quantity: 2,
      }),
    ).toBe(true);
    expect(
      await admin.recordSubstitutionDecision(addProductOrder.id, 'accepted', 'attendant'),
    ).toBe(true);
    expect(orders.findById(addProductOrder.id)?.items).toHaveLength(2);
    expect(orders.findById(addProductOrder.id)?.totalInCents).toBe(
      baseLine.unitPriceInCents + (SAMPLE_PRODUCTS[5].priceInCents ?? 0) * 2,
    );

    const rejectedLine = sampleCartLine(0);
    const rejectedOrder = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      rejectedLine.unitPriceInCents,
      [rejectedLine],
      location,
      'pickup',
    );
    expect(await orders.simulatePayment(rejectedOrder.id, 'approved')).toBe(true);
    expect(
      await orders.requestSubstitution(rejectedOrder.id, {
        kind: 'replace',
        originalItemKey: rejectedLine.key,
        productId: SAMPLE_PRODUCTS[4].id,
      }),
    ).toBe(true);
    expect(await admin.recordSubstitutionDecision(rejectedOrder.id, 'declined', 'attendant')).toBe(
      true,
    );
    const declined = orders.findById(rejectedOrder.id);
    expect(declined?.substitution?.status).toBe('declined');
    expect(declined?.items?.[0].product.id).toBe(rejectedLine.product.id);
    expect(declined?.totalInCents).toBe(rejectedLine.unitPriceInCents);
    expect(declined?.refundStatus).toBe('none');
  });

  it('cenário 9: substituição demonstrativa recusada remove item indisponível, solicita estorno e cancela se ficar sem itens', async () => {
    const service = TestBed.inject(MockAdminOrderService);
    const original = service.findById('RN-DEMO-203') as AdminOrder;
    const oldTotal = original.totalInCents;

    expect(await service.recordSubstitutionDecision('RN-DEMO-203', 'accepted', 'kitchen')).toBe(
      false,
    );
    expect(await service.recordSubstitutionDecision(original.id, 'declined', 'attendant')).toBe(
      true,
    );
    const updated = service.findById(original.id) as AdminOrder;
    expect(updated.items?.some((item) => item.product.name === 'Tapioca de queijo coalho')).toBe(
      false,
    );
    expect(updated.totalInCents).toBeLessThan(oldTotal);
    expect(updated.refundStatus).toBe('requested');

    expect(await service.beginRefund(original.id, 'manager')).toBe(true);
    expect(
      await service.completeRefund(original.id, oldTotal - updated.totalInCents, 'manager'),
    ).toBe(true);
    expect(service.findById(original.id)?.refundStatus).toBe('partial');
    expect(await service.beginRefund(original.id, 'manager')).toBe(true);
    expect(await service.completeRefund(original.id, oldTotal, 'manager')).toBe(true);
    expect(service.findById(original.id)?.paymentStatus).toBe('refunded');

    expect(await service.recordSubstitutionDecision('RN-DEMO-207', 'declined', 'attendant')).toBe(
      true,
    );
    expect(service.findById('RN-DEMO-207')?.status).toBe('cancelled');
    expect(service.findById('RN-DEMO-207')?.refundStatus).toBe('requested');
  });

  it('cenário 10: cancelamento pelo cliente antes vs após confirmação e aprovação posterior de inconclusivo (Regra 3.6)', async () => {
    const orders = TestBed.inject(MockOrderService);
    const orderBeforeReview = await orders.create(
      'Ana',
      'ana@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    await orders.simulatePayment(orderBeforeReview.id, 'inconclusive');
    const cancelResult = await orders.cancelByCustomer(orderBeforeReview.id, 'Desistência');
    expect(cancelResult).toEqual({ ok: true, outcome: 'cancelled' });
    expect(orders.findById(orderBeforeReview.id)?.status).toBe('cancelled');

    expect(await orders.resolveInconclusivePayment(orderBeforeReview.id, 'approved')).toBe(true);
    expect(orders.findById(orderBeforeReview.id)?.refundStatus).toBe('requested');
    expect(orders.findById(orderBeforeReview.id)?.needsRefundOnApproval).toBe(true);

    const admin = TestBed.inject(MockAdminOrderService);
    expect(await admin.cancelOrder('RN-DEMO-204', 'attendant')).toBe(false);
    expect(await admin.cancelOrder('RN-DEMO-204', 'manager', 'Item em falta')).toBe(true);
    expect(admin.findById('RN-DEMO-204')?.status).toBe('cancelled');
    expect(admin.findById('RN-DEMO-204')?.refundStatus).toBe('requested');
  });

  it('cenário 11: fidelidade credita pontos inteiros somente na retirada por atendente e mantém saldo coerente com histórico', async () => {
    const service = TestBed.inject(MockAdminOrderService);
    const loyalty = TestBed.inject(MockLoyaltyService);

    expect(loyalty.creditForCompletedOrder('demo-customer-001', 'order-x', 1.5)).toBe(false);
    expect(loyalty.redeemPoints('demo-customer-001', 0.5, 'teste')).toBe(false);

    expect(await service.confirmPickup('RN-DEMO-205', 'manager')).toBe(false);
    expect(await service.confirmPickup('RN-DEMO-205', 'attendant')).toBe(true);
    expect(await service.confirmPickup('RN-DEMO-205', 'attendant')).toBe(false);
    expect(service.findById('RN-DEMO-205')?.status).toBe('completed');
    expect(loyalty.getBalance('demo-customer-001')).toBe(455);

    const txs = loyalty.getTransactions('demo-customer-001');
    const ledgerSum = txs.reduce(
      (acc, tx) => acc + (tx.type === 'credit' ? tx.points : -tx.points),
      0,
    );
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

  it('histórico da conta não expõe pedidos sem vínculo ou pertencentes a outro cliente', async () => {
    const orders = TestBed.inject(MockOrderService);
    const first = await orders.create(
      'Cliente A',
      'cliente-a@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
      undefined,
      { customerId: 'customer-a' },
    );
    const second = await orders.create(
      'Cliente B',
      'cliente-b@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
      undefined,
      { customerId: 'customer-b' },
    );

    expect(orders.ordersForCustomer()).toEqual([]);
    expect(orders.ordersForCustomer('customer-a').map((order) => order.id)).toEqual([first.id]);
    expect(orders.ordersForCustomer('customer-b').map((order) => order.id)).toEqual([second.id]);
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

  it('repositório cria IDs únicos, consulta por ID e preserva os seeds sem sobrescrevê-los', async () => {
    const orders = TestBed.inject(MockOrderService);
    const admin = TestBed.inject(MockAdminOrderService);
    const repository = TestBed.inject(MockOrderRepository);

    const first = await orders.create(
      'Cliente A',
      'a@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    const second = await orders.create(
      'Cliente B',
      'b@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );

    expect(first.id).not.toBe(second.id);
    expect(repository.findById(first.id)).toEqual(first);
    expect(admin.findById(first.id)).toEqual(first);

    const seed = admin.findById('RN-DEMO-201')!;
    expect(seed.origin).toBe('admin_demo');
    expect(await repository.seed([{ ...seed, customerName: 'Tentativa de sobrescrita' }])).toBe(0);
    expect(admin.findById(seed.id)?.customerName).toBe(seed.customerName);
  });

  it('repositório valida transições, mantém pagamento independente e ignora atualização repetida', async () => {
    const orders = TestBed.inject(MockOrderService);
    const repository = TestBed.inject(MockOrderRepository);
    const order = await orders.create(
      'Cliente',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );

    expect(await orders.simulatePayment(order.id, 'declined')).toBe(true);
    expect(orders.findById(order.id)?.status).toBe('awaiting_review');
    expect(orders.findById(order.id)?.paymentStatus).toBe('declined');
    expect(await orders.simulatePayment(order.id, 'approved')).toBe(true);

    expect(
      await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
        ...current,
        status: 'preparing',
      })),
    ).toBe(false);
    expect(
      await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
        ...current,
        status: 'confirmed',
      })),
    ).toBe(true);
    expect(
      await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
        ...current,
        status: 'confirmed',
      })),
    ).toBe(false);
    expect(orders.findById(order.id)?.status).toBe('confirmed');
    expect(orders.findById(order.id)?.paymentStatus).toBe('approved');
    expect(await orders.simulatePayment(order.id, 'approved')).toBe(false);
  });

  it('rejects a concurrent duplicate customer cancellation', async () => {
    const orders = TestBed.inject(MockOrderService);
    const order = await orders.create(
      'Cliente',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    const outcomes = await Promise.all([
      orders.cancelByCustomer(order.id, 'Desistência 1'),
      orders.cancelByCustomer(order.id, 'Desistência 2'),
    ]);
    expect(outcomes.filter((result) => result.ok)).toHaveLength(1);
    expect(outcomes.filter((result) => !result.ok)).toHaveLength(1);
    expect((await orders.getById(order.id))?.status).toBe('cancelled');
  });

  it('rejects one of two concurrent updates based on the same revision', async () => {
    const orders = TestBed.inject(MockOrderService);
    const repository = TestBed.inject(MockOrderRepository);
    const order = await orders.create(
      'Cliente',
      'cliente@exemplo.invalid',
      '',
      'pix',
      1800,
      [sampleCartLine(0)],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    const outcomes = await Promise.all([
      repository.update(order.id, order.revision, (current) => ({
        ...current,
        paymentStatus: 'approved',
      })),
      repository.update(order.id, order.revision, (current) => ({
        ...current,
        paymentStatus: 'declined',
      })),
    ]);
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    const persisted = await repository.getById(order.id);
    expect(persisted?.revision).toBe(2);
    expect(['approved', 'declined']).toContain(persisted?.paymentStatus);
  });

  it('serializes customer cancellation against administrative confirmation', async () => {
    const orders = TestBed.inject(MockOrderService);
    const admin = TestBed.inject(MockAdminOrderService);
    const outcomes = await Promise.all([
      orders.cancelByCustomer('RN-DEMO-201', 'Cliente desistiu'),
      admin.confirmForKitchen('RN-DEMO-201', 'attendant'),
    ]);
    const current = await orders.getById('RN-DEMO-201');
    expect(current?.status === 'cancelled' || current?.status === 'confirmed').toBe(true);
    expect(
      outcomes.filter((outcome) => (typeof outcome === 'object' ? outcome.ok : outcome)),
    ).toHaveLength(1);
    if (current?.status === 'confirmed') expect(current.cancellationRequested ?? false).toBe(false);
  });

  it('allows only one concurrent refund and never exceeds the authorized amount', async () => {
    const admin = TestBed.inject(MockAdminOrderService);
    const order = admin.findById('RN-DEMO-206')!;
    expect(await admin.beginRefund(order.id, 'manager')).toBe(true);
    const latest = await admin.getById(order.id);
    const amount = latest!.paymentAmountInCents ?? latest!.totalInCents;
    expect(await admin.completeRefund(order.id, amount + 1, 'manager')).toBe(false);
    expect((await admin.getById(order.id))?.refundStatus).toBe('processing');
    expect((await admin.getById(order.id))?.refundAmountInCents ?? 0).toBe(0);
    const outcomes = await Promise.all([
      admin.completeRefund(order.id, amount, 'manager'),
      admin.completeRefund(order.id, amount, 'manager'),
    ]);
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    const persisted = await admin.getById(order.id);
    expect(persisted?.refundAmountInCents).toBe(amount);
    expect(await admin.completeRefund(order.id, amount + 1, 'manager')).toBe(false);
    expect((await admin.getById(order.id))?.refundAmountInCents).toBe(amount);
  });

  it('allows only one concurrent substitution decision and preserves matching totals', async () => {
    const admin = TestBed.inject(MockAdminOrderService);
    const outcomes = await Promise.all([
      admin.recordSubstitutionDecision('RN-DEMO-203', 'accepted', 'attendant'),
      admin.recordSubstitutionDecision('RN-DEMO-203', 'declined', 'attendant'),
    ]);
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    const order = await admin.getById('RN-DEMO-203');
    expect(order?.substitution?.status).toMatch(/accepted|declined/);
    expect(order?.totalInCents).toBe(
      (order?.items ?? []).reduce((sum, item) => sum + item.unitPriceInCents * item.quantity, 0),
    );
  });
});
