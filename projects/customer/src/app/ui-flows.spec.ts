import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MockCartService,
  MockCatalogService,
  MockCustomerAuthService,
  MockLocationService,
  MockOrderService,
  MockOrderRepository,
  ORDER_CHANGE_ORIGIN,
  ORDER_BROADCAST_FACTORY,
  ORDER_PERSISTENCE,
  SAMPLE_PRODUCTS,
} from '../../../data/src/public-api';
import { InMemoryOrderPersistence } from '../../../testing/in-memory-order-persistence';
import { customerAuthGuard } from './core/customer-auth.guard';
import { AccountPage } from './features/account/account-page';
import { CheckoutPage } from './features/checkout/checkout-page';
import { MenuPage } from './features/menu/menu-page';
import { OrderTrackingPage } from './features/orders/order-tracking-page';

describe('Customer UI, rotas, acessibilidade e responsividade', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        { provide: ORDER_PERSISTENCE, useValue: new InMemoryOrderPersistence() },
        { provide: ORDER_CHANGE_ORIGIN, useValue: 'customer' },
        { provide: ORDER_BROADCAST_FACTORY, useValue: () => undefined },
        provideRouter([
          { path: 'entrar', component: MenuPage },
          { path: 'conta', component: AccountPage },
          { path: 'pedidos/:id', component: OrderTrackingPage },
        ]),
      ],
    }).compileComponents();
    await TestBed.inject(MockOrderRepository).initialize();
  });

  it('protege /conta via customerAuthGuard redirecionando usuário não autenticado para /entrar', () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    auth.logout();

    const result = TestBed.runInInjectionContext(() =>
      customerAuthGuard({} as never, { url: '/conta' } as never),
    );
    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/entrar?redirect=%2Fconta');

    auth.loginAsDemo();
    const allowed = TestBed.runInInjectionContext(() =>
      customerAuthGuard({} as never, { url: '/conta' } as never),
    );
    expect(allowed).toBe(true);
  });

  it('MenuPage exibe unidade selecionada, promoções vigentes e variação de disponibilidade ao trocar unidade', () => {
    const locations = TestBed.inject(MockLocationService);
    locations.selectLocation('fortaleza-demo');

    const fixture = TestBed.createComponent(MenuPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Unidade Fortaleza');
    expect(el.textContent).toContain('RAIZES10');
    expect(el.textContent).toContain('Indisponível nesta unidade');
  });

  it('CheckoutPage recalcula total reativamente ao alternar para entrega e lista todas as unidades', () => {
    const cart = TestBed.inject(MockCartService);
    const locations = TestBed.inject(MockLocationService);
    const catalog = TestBed.inject(MockCatalogService);
    const orders = TestBed.inject(MockOrderService);

    locations.selectLocation('recife-centro-demo');
    cart.add(catalog.resolveForLocation(SAMPLE_PRODUCTS[0], 'recife-centro-demo'));

    const fixture = TestBed.createComponent(CheckoutPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const locationOptions = el.querySelectorAll('select[name="locationId"] option');
    expect(locationOptions.length).toBe(3);

    const deliveryRadio = el.querySelector('input[name="fulfillment"][value="delivery"]') as HTMLInputElement;
    expect(deliveryRadio).toBeTruthy();
    deliveryRadio.checked = true;
    deliveryRadio.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(el.textContent).toContain('Taxa de entrega demonstrativa');
    expect(el.textContent).toContain('26,90');

    // Tenta submeter sem preencher rua/número/bairro -> deve impedir criação e exibir alerta acessível
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(orders.orders()).toHaveLength(0);
    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Preencha rua, número e bairro');
  });

  it('AccountPage renderiza abas acessíveis WAI-ARIA (Spartan Tabs), fidelidade e LGPD', () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    auth.loginAsDemo();

    const fixture = TestBed.createComponent(AccountPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const tabs = el.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(4);

    const privacyTab = Array.from(tabs).find((t) => t.textContent?.includes('Privacidade')) as HTMLElement;
    privacyTab.click();
    fixture.detectChanges();

    const marketingCheckbox = el.querySelectorAll('input[type="checkbox"]')[1] as HTMLInputElement;
    marketingCheckbox.click();
    fixture.detectChanges();

    expect(auth.privacyPreferences().marketing).toBe(true);
    expect(el.textContent).toContain('marketing ativo');
  });
});
