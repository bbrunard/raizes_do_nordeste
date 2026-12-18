import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEMONSTRATION_LOCATIONS,
  MockAdminOrderService,
  MockAdminSessionService,
  MockLocationService,
  MockOrderService,
  ORDER_PERSISTENCE,
  ORDER_CHANGE_ORIGIN,
  ORDER_BROADCAST_FACTORY,
  SAMPLE_PRODUCTS,
} from '../../../data/src/public-api';
import { InMemoryOrderPersistence } from '../../../testing/in-memory-order-persistence';
import { adminPermissionGuard } from './core/admin-role.guard';
import { AuditLogPage } from './features/audit/audit-log-page';
import { CatalogPage } from './features/catalog/catalog-page';
import { LocationsAdminPage } from './features/locations/locations-admin-page';
import { OrderReviewPage } from './features/orders/order-review-page';
import { CancelRefundPage } from './features/refunds/cancel-refund-page';
import { SubstitutionReviewPage } from './features/substitutions/substitution-review-page';
import { AccessDeniedPage } from './features/users/access-denied-page';

describe('Admin App — permissões, cancelamentos, catálogo e auditoria', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        { provide: ORDER_PERSISTENCE, useValue: new InMemoryOrderPersistence() },
        { provide: ORDER_CHANGE_ORIGIN, useValue: 'admin' },
        { provide: ORDER_BROADCAST_FACTORY, useValue: () => undefined },
        provideRouter([
          { path: 'acesso-negado', component: AccessDeniedPage },
          { path: 'pedidos', component: OrderReviewPage },
        ]),
      ],
    }).compileComponents();
    await TestBed.inject(MockAdminOrderService).initialize();
  });

  it('bloqueia acesso a rotas administrativas incompatíveis com o papel ativo', () => {
    const session = TestBed.inject(MockAdminSessionService);
    const router = TestBed.inject(Router);

    session.setRole('kitchen');
    const refundGuard = adminPermissionGuard('manage_refunds');
    const res = TestBed.runInInjectionContext(() => refundGuard({} as never, {} as never));
    expect(res instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(res as UrlTree)).toContain('/acesso-negado');

    session.setRole('manager');
    const usersGuard = adminPermissionGuard('manage_users');
    const resUsers = TestBed.runInInjectionContext(() => usersGuard({} as never, {} as never));
    expect(resUsers instanceof UrlTree).toBe(true);

    session.setRole('network_admin');
    const allowedUsers = TestBed.runInInjectionContext(() => usersGuard({} as never, {} as never));
    expect(allowedUsers).toBe(true);
  });

  it('CancelRefundPage renderiza os cards de pedidos canceláveis e exige confirmação antes de cancelar', async () => {
    const session = TestBed.inject(MockAdminSessionService);
    const adminOrders = TestBed.inject(MockAdminOrderService);
    session.setRole('manager');

    const fixture = TestBed.createComponent(CancelRefundPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const cancelButtons = Array.from(el.querySelectorAll('button')).filter((btn) =>
      btn.textContent?.includes('Cancelar pedido'),
    );
    expect(cancelButtons.length).toBeGreaterThan(0);

    (cancelButtons[0] as HTMLButtonElement).click();
    fixture.detectChanges();

    const confirmBtn = Array.from(el.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Confirmar cancelamento'),
    ) as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();

    confirmBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.textContent).toContain('foi cancelado na demonstração');
    expect(adminOrders.auditEvents().some((e) => e.operationType === 'cancellation')).toBe(true);
  });

  it('OrderReviewPage desabilita confirmação de retirada para gerente e permite para atendente', () => {
    const session = TestBed.inject(MockAdminSessionService);
    session.setRole('manager');

    const fixture = TestBed.createComponent(OrderReviewPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const restrictedBtn = Array.from(el.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Restrito ao Atendente'),
    ) as HTMLButtonElement;
    expect(restrictedBtn).toBeTruthy();
    expect(restrictedBtn.disabled).toBe(true);

    session.setRole('attendant');
    fixture.detectChanges();
    const pickupBtn = Array.from(el.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Confirmar retirada'),
    ) as HTMLButtonElement;
    expect(pickupBtn).toBeTruthy();
    expect(pickupBtn.disabled).toBe(false);
  });

  it('CatalogPage e LocationsAdminPage registram ações detalhadas na AuditLogPage', () => {
    const session = TestBed.inject(MockAdminSessionService);
    const locations = TestBed.inject(MockLocationService);
    session.setRole('network_admin');

    const catalogFixture = TestBed.createComponent(CatalogPage);
    catalogFixture.detectChanges();
    const catalogEl = catalogFixture.nativeElement as HTMLElement;
    const toggleBtn = Array.from(catalogEl.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Indisponibilizar na unidade'),
    ) as HTMLButtonElement;
    toggleBtn.click();
    catalogFixture.detectChanges();

    const locFixture = TestBed.createComponent(LocationsAdminPage);
    locFixture.detectChanges();
    const initialCount = locations.locationsSignal().length;
    const locEl = locFixture.nativeElement as HTMLElement;
    const pauseBtn = Array.from(locEl.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Desativar unidade'),
    ) as HTMLButtonElement;
    pauseBtn.click();
    locFixture.detectChanges();
    expect(locations.activeLocations().length).toBe(initialCount - 1);

    const auditFixture = TestBed.createComponent(AuditLogPage);
    auditFixture.detectChanges();
    const auditEl = auditFixture.nativeElement as HTMLElement;
    expect(auditEl.textContent).toContain('Administração da rede');
    expect(auditEl.textContent).toContain('Catálogo');
    expect(auditEl.textContent).toContain('Unidade');
  });

  it('permite ao Admin aprovar uma solicitação de substituição enviada pelo cliente', async () => {
    const session = TestBed.inject(MockAdminSessionService);
    const adminOrders = TestBed.inject(MockAdminOrderService);
    const orders = TestBed.inject(MockOrderService);
    session.setRole('attendant');

    const originalProduct = SAMPLE_PRODUCTS[0];
    const originalLine = {
      key: 'customer-substitution-admin-test',
      product: originalProduct,
      selectedOptions: [],
      note: '',
      quantity: 1,
      unitPriceInCents: originalProduct.priceInCents ?? 0,
    };
    const order = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      originalLine.unitPriceInCents,
      [originalLine],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    expect(await orders.simulatePayment(order.id, 'approved')).toBe(true);
    expect(
      await orders.requestSubstitution(order.id, {
        kind: 'replace',
        originalItemKey: originalLine.key,
        productId: SAMPLE_PRODUCTS[4].id,
      }),
    ).toBe(true);

    const fixture = TestBed.createComponent(SubstitutionReviewPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const requestCard = Array.from(el.querySelectorAll('.request-card')).find((card) =>
      card.textContent?.includes(order.id),
    ) as HTMLButtonElement;
    expect(requestCard).toBeTruthy();
    const approveButton = Array.from(requestCard.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Aprovar solicitação'),
    ) as HTMLButtonElement;
    expect(approveButton).toBeTruthy();
    approveButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(adminOrders.findById(order.id)?.substitution?.status).toBe('accepted');
    expect(adminOrders.findById(order.id)?.totalInCents).toBe(SAMPLE_PRODUCTS[4].priceInCents);
    expect(el.textContent).toContain(`Resposta simulada registrada para ${order.id}`);
  });
});
