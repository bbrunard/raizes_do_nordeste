import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEMONSTRATION_LOCATIONS,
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
import { App } from './app';
import { routes } from './app.routes';
import { AccountPage } from './features/account/account-page';
import { CheckoutPage } from './features/checkout/checkout-page';
import { MenuPage } from './features/menu/menu-page';
import { OrderTrackingPage } from './features/orders/order-tracking-page';
import { ProductDetailPage } from './features/product-detail/product-detail-page';

describe('Customer UI, rotas, acessibilidade e responsividade', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        { provide: ORDER_PERSISTENCE, useValue: new InMemoryOrderPersistence() },
        { provide: ORDER_CHANGE_ORIGIN, useValue: 'customer' },
        { provide: ORDER_BROADCAST_FACTORY, useValue: () => undefined },
        provideRouter([
          { path: '', component: MenuPage },
          { path: 'login', component: MenuPage },
          { path: 'entrar', component: MenuPage },
          { path: 'cart', component: MenuPage },
          { path: 'carrinho', component: MenuPage },
          { path: 'checkout', component: MenuPage },
          { path: 'produtos/:id', component: ProductDetailPage },
          { path: 'conta', component: AccountPage },
          { path: 'pedidos/:id', component: OrderTrackingPage },
          { path: '**', redirectTo: '' },
        ]),
      ],
    }).compileComponents();
    await TestBed.inject(MockOrderRepository).initialize();
  });

  it('protege conta, sacola e checkout, e volta a bloquear a sacola após logout', () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    auth.logout();
    const router = TestBed.inject(Router);

    for (const path of ['/conta', '/carrinho', '/cart', '/checkout']) {
      const result = TestBed.runInInjectionContext(() =>
        customerAuthGuard({} as never, { url: path } as never),
      );
      expect(result instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(result as UrlTree)).toBe(
        `/login?redirect=${encodeURIComponent(path)}`,
      );
    }

    auth.loginAsDemo();
    for (const path of ['/conta', '/carrinho', '/cart', '/checkout']) {
      expect(
        TestBed.runInInjectionContext(() => customerAuthGuard({} as never, { url: path } as never)),
      ).toBe(true);
    }

    auth.logout();
    const loggedOut = TestBed.runInInjectionContext(() =>
      customerAuthGuard({} as never, { url: '/cart' } as never),
    );
    expect(router.serializeUrl(loggedOut as UrlTree)).toBe('/login?redirect=%2Fcart');
  });

  it('oculta o acesso a sacola e só libera após logar', () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.bag-link')).toBeNull();

    auth.loginAsDemo();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.bag-link')).not.toBeNull();

    auth.logout();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.bag-link')).toBeNull();
  });

  it('permite navegar pelo catálogo sem login', () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    const fixture = TestBed.createComponent(MenuPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.menu-results')).not.toBeNull();
    expect(el.querySelector('.order-summary')).toBeNull();
    expect(el.querySelector('.menu-layout')?.classList).toContain('menu-layout--visitor');

    auth.loginAsDemo();
    fixture.detectChanges();
    expect(el.querySelector('.order-summary')).not.toBeNull();
    expect(el.querySelector('.menu-layout')?.classList).not.toContain('menu-layout--visitor');

    auth.logout();
    fixture.detectChanges();
    expect(el.querySelector('.order-summary')).toBeNull();
  });

  it('permite ao cliente solicitar uma troca pelo acompanhamento e aguarda o Admin', async () => {
    const orders = TestBed.inject(MockOrderService);
    const product = SAMPLE_PRODUCTS[0];
    const line = {
      key: 'substitution-ui-line',
      product,
      selectedOptions: [],
      note: '',
      quantity: 1,
      unitPriceInCents: product.priceInCents ?? 0,
    };
    const order = await orders.create(
      'Cliente demo',
      'cliente@exemplo.invalid',
      '',
      'pix',
      line.unitPriceInCents,
      [line],
      DEMONSTRATION_LOCATIONS[0],
      'pickup',
    );
    expect(await orders.simulatePayment(order.id, 'approved')).toBe(true);

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/pedidos/${order.id}`, OrderTrackingPage);
    const page = harness.routeNativeElement as HTMLElement;
    const form = page.querySelector('.substitution-form') as HTMLElement;
    expect(form).toBeTruthy();

    const selects = form.querySelectorAll('select');
    selects[1].value = line.key;
    selects[1].dispatchEvent(new Event('change', { bubbles: true }));
    harness.fixture.detectChanges();

    const productSelect = form.querySelectorAll('select')[2] as HTMLSelectElement;
    productSelect.value = SAMPLE_PRODUCTS[4].id;
    productSelect.dispatchEvent(new Event('change', { bubbles: true }));
    harness.fixture.detectChanges();

    const submit = Array.from(form.querySelectorAll('rnd-button button')).find((button) =>
      button.textContent?.includes('Enviar para análise do Admin'),
    ) as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    submit.click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(orders.findById(order.id)?.substitution?.status).toBe('pending');
    expect(orders.findById(order.id)?.totalInCents).toBe(line.unitPriceInCents);
    expect(page.textContent).toContain('Aguardando análise e decisão da equipe administrativa');
    expect(page.textContent).not.toContain('Aceitar substituição');
  });

  it('exige login antes de adicionar produto e libera após autenticar', async () => {
    const auth = TestBed.inject(MockCustomerAuthService);
    const cart = TestBed.inject(MockCartService);
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/produtos/sample-01', ProductDetailPage);
    let addButton = harness.routeNativeElement?.querySelector(
      'rnd-button button',
    ) as HTMLButtonElement;
    expect(addButton.disabled).toBe(false);
    addButton.click();
    await harness.fixture.whenStable();

    expect(cart.lines()).toHaveLength(0);
    expect(router.url).toBe('/login?redirect=%2Fprodutos%2Fsample-01');

    auth.loginAsDemo();
    await harness.navigateByUrl('/produtos/sample-01', ProductDetailPage);
    addButton = harness.routeNativeElement?.querySelector('rnd-button button') as HTMLButtonElement;
    addButton.click();
    await harness.fixture.whenStable();

    expect(cart.lines()).toHaveLength(1);
    expect(router.url).toBe('/carrinho');
  });

  it('configura cart e login nas rotas Customer', () => {
    expect(routes.find((route) => route.path === 'cart')?.canActivate).toContain(customerAuthGuard);
    expect(routes.find((route) => route.path === 'carrinho')?.canActivate).toContain(
      customerAuthGuard,
    );
    expect(routes.find((route) => route.path === 'login')).toBeDefined();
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

    const deliveryRadio = el.querySelector(
      'input[name="fulfillment"][value="delivery"]',
    ) as HTMLInputElement;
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

    const privacyTab = Array.from(tabs).find((t) =>
      t.textContent?.includes('Privacidade'),
    ) as HTMLElement;
    privacyTab.click();
    fixture.detectChanges();

    const marketingCheckbox = el.querySelectorAll('input[type="checkbox"]')[1] as HTMLInputElement;
    marketingCheckbox.click();
    fixture.detectChanges();

    expect(auth.privacyPreferences().marketing).toBe(true);
    expect(el.textContent).toContain('marketing ativo');
  });
});
