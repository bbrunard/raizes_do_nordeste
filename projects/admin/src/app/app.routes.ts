import { Routes } from '@angular/router';
import { adminPermissionGuard } from './core/admin-role.guard';
import { OverviewPage } from './features/overview/overview-page';

export const routes: Routes = [
  { path: '', component: OverviewPage, pathMatch: 'full', title: 'Visão geral · Administração' },
  {
    path: 'pedidos',
    canActivate: [adminPermissionGuard('view_orders')],
    loadComponent: () =>
      import('./features/orders/order-review-page').then((module) => module.OrderReviewPage),
    title: 'Conferência de pedidos',
  },
  {
    path: 'cozinha',
    canActivate: [adminPermissionGuard('advance_kitchen')],
    loadComponent: () =>
      import('./features/kitchen/kitchen-queue-page').then((module) => module.KitchenQueuePage),
    title: 'Operação da cozinha',
  },
  {
    path: 'financeiro/estornos',
    canActivate: [adminPermissionGuard('manage_refunds')],
    loadComponent: () =>
      import('./features/refunds/cancel-refund-page').then((module) => module.CancelRefundPage),
    title: 'Cancelamentos e estornos',
  },
  {
    path: 'substituicoes',
    canActivate: [adminPermissionGuard('manage_substitutions')],
    loadComponent: () =>
      import('./features/substitutions/substitution-review-page').then(
        (module) => module.SubstitutionReviewPage,
      ),
    title: 'Substituições',
  },
  {
    path: 'auditoria',
    canActivate: [adminPermissionGuard('view_audit')],
    loadComponent: () =>
      import('./features/audit/audit-log-page').then((module) => module.AuditLogPage),
    title: 'Histórico de ações',
  },
  {
    path: 'catalogo',
    canActivate: [adminPermissionGuard('manage_catalog')],
    loadComponent: () =>
      import('./features/catalog/catalog-page').then((module) => module.CatalogPage),
    title: 'Produtos e categorias',
  },
  {
    path: 'unidades',
    canActivate: [adminPermissionGuard('manage_locations')],
    loadComponent: () =>
      import('./features/locations/locations-admin-page').then(
        (module) => module.LocationsAdminPage,
      ),
    title: 'Gestão de unidades',
  },
  {
    path: 'usuarios',
    canActivate: [adminPermissionGuard('manage_users')],
    loadComponent: () => import('./features/users/roles-page').then((module) => module.RolesPage),
    title: 'Usuários e permissões',
  },
  {
    path: 'acesso-negado',
    loadComponent: () =>
      import('./features/users/access-denied-page').then((module) => module.AccessDeniedPage),
    title: 'Acesso restrito · Administração',
  },
  { path: '**', redirectTo: '' },
];
