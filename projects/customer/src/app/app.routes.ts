import { Routes } from '@angular/router';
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
    loadComponent: () => import('./features/cart/cart-page').then((module) => module.CartPage),
    title: 'Carrinho',
  },
  {
    path: 'conta',
    loadComponent: () =>
      import('./features/account/account-page').then((module) => module.AccountPage),
    title: 'Minha conta',
  },
  {
    path: 'checkout',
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
