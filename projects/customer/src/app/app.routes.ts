import { Routes } from '@angular/router';
import { customerAuthGuard } from './core/customer-auth.guard';
import { HomePage } from './features/home/home-page';

export const routes: Routes = [
  { path: '', component: HomePage, pathMatch: 'full', title: 'Raízes do Nordeste' },
  {
    path: 'cardapio',
    loadComponent: () => import('./features/menu/menu-page').then((module) => module.MenuPage),
    title: 'Cardápio',
  },
  {
    path: 'unidades',
    loadComponent: () =>
      import('./features/locations/locations-page').then((module) => module.LocationsPage),
    title: 'Unidades',
  },
  {
    path: 'produtos/:id',
    loadComponent: () =>
      import('./features/product-detail/product-detail-page').then(
        (module) => module.ProductDetailPage,
      ),
    title: 'Personalizar produto',
  },
  {
    path: 'carrinho',
    canActivate: [customerAuthGuard],
    loadComponent: () => import('./features/cart/cart-page').then((module) => module.CartPage),
    title: 'Carrinho',
  },
  {
    path: 'cart',
    canActivate: [customerAuthGuard],
    loadComponent: () => import('./features/cart/cart-page').then((module) => module.CartPage),
    title: 'Carrinho',
  },
  {
    path: 'entrar',
    loadComponent: () => import('./features/auth/auth-page').then((module) => module.AuthPage),
    title: 'Entrar ou cadastrar',
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/auth-page').then((module) => module.AuthPage),
    title: 'Entrar ou cadastrar',
  },
  {
    path: 'conta',
    canActivate: [customerAuthGuard],
    loadComponent: () =>
      import('./features/account/account-page').then((module) => module.AccountPage),
    title: 'Minha conta',
  },
  {
    path: 'checkout',
    canActivate: [customerAuthGuard],
    loadComponent: () =>
      import('./features/checkout/checkout-page').then((module) => module.CheckoutPage),
    title: 'Checkout',
  },
  { path: 'pagamento/:status', redirectTo: 'checkout' },
  {
    path: 'pedidos/:id',
    loadComponent: () =>
      import('./features/orders/order-tracking-page').then((module) => module.OrderTrackingPage),
    title: 'Acompanhar pedido',
  },
  { path: '**', redirectTo: '' },
];
