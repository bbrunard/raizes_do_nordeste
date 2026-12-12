import { Routes } from '@angular/router';
import { OverviewPage } from './features/overview/overview-page';

export const routes: Routes = [
  { path: '', component: OverviewPage, pathMatch: 'full', title: 'Visão geral · Administração' },
  {
    path: 'pedidos',
    loadComponent: () =>
      import('./features/orders/order-review-page').then((module) => module.OrderReviewPage),
    title: 'Conferência de pedidos',
  },
  {
    path: 'cozinha',
    loadComponent: () =>
      import('./features/kitchen/kitchen-queue-page').then((module) => module.KitchenQueuePage),
    title: 'Operação da cozinha',
  },
  {
    path: 'financeiro/estornos',
    loadComponent: () =>
      import('./features/refunds/cancel-refund-page').then((module) => module.CancelRefundPage),
    title: 'Cancelamentos e estornos',
  },
  {
    path: 'substituicoes',
    loadComponent: () =>
      import('./features/substitutions/substitution-review-page').then(
        (module) => module.SubstitutionReviewPage,
      ),
    title: 'Substituições',
  },
  {
    path: 'auditoria',
    loadComponent: () =>
      import('./features/audit/audit-log-page').then((module) => module.AuditLogPage),
    title: 'Histórico de ações',
  },
  {
    path: 'catalogo',
    loadComponent: () =>
      import('./features/catalog/catalog-page').then((module) => module.CatalogPage),
    title: 'Produtos e categorias',
  },
  {
    path: 'usuarios',
    loadComponent: () => import('./features/users/roles-page').then((module) => module.RolesPage),
    title: 'Usuários e permissões',
  },
  { path: '**', redirectTo: '' },
];
