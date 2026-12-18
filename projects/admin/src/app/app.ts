import { Component, inject, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideArrowLeftRight,
  LucideChefHat,
  LucideClipboardCheck,
  LucideFileText,
  LucideLayoutDashboard,
  LucideMapPin,
  LucidePackage,
  LucideRotateCcw,
  LucideShield,
} from '@lucide/angular';
import { AdminPermission, AdminRole, MockAdminSessionService } from '@raizes/data';

interface NavItem {
  readonly label: string;
  readonly path: string;
  readonly icon: string;
  readonly permission: AdminPermission;
}

@Component({
  selector: 'rnd-root',
  imports: [
    FormsModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    LucideLayoutDashboard,
    LucidePackage,
    LucideMapPin,
    LucideChefHat,
    LucideClipboardCheck,
    LucideRotateCcw,
    LucideArrowLeftRight,
    LucideShield,
    LucideFileText,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly session = inject(MockAdminSessionService);
  private readonly router = inject(Router);

  protected readonly visibleSections = computed(() =>
    this.sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => this.session.can(item.permission)),
      }))
      .filter((section) => section.items.length > 0),
  );

  protected readonly sections: readonly { heading: string; items: readonly NavItem[] }[] = [
    {
      heading: 'GESTÃO',
      items: [
        { label: 'Visão geral', path: '/', icon: 'overview', permission: 'view_overview' },
        {
          label: 'Produtos e categorias',
          path: '/catalogo',
          icon: 'catalog',
          permission: 'manage_catalog',
        },
        { label: 'Unidades', path: '/unidades', icon: 'locations', permission: 'manage_locations' },
      ],
    },
    {
      heading: 'OPERAÇÃO',
      items: [
        { label: 'Cozinha', path: '/cozinha', icon: 'kitchen', permission: 'advance_kitchen' },
        { label: 'Pedidos', path: '/pedidos', icon: 'orders', permission: 'view_orders' },
        {
          label: 'Cancelamentos e estornos',
          path: '/financeiro/estornos',
          icon: 'refunds',
          permission: 'manage_refunds',
        },
        {
          label: 'Substituições',
          path: '/substituicoes',
          icon: 'substitutions',
          permission: 'manage_substitutions',
        },
      ],
    },
    {
      heading: 'ADMINISTRAÇÃO',
      items: [
        {
          label: 'Usuários e permissões',
          path: '/usuarios',
          icon: 'users',
          permission: 'manage_users',
        },
        { label: 'Auditoria', path: '/auditoria', icon: 'audit', permission: 'view_audit' },
      ],
    },
  ];

  protected changeRole(role: AdminRole): void {
    this.session.setRole(role);
    void this.router.navigate(['/']);
  }
}
