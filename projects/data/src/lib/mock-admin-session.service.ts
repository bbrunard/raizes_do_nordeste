import { computed, Injectable, signal } from '@angular/core';
import { AdminPermission, AdminRole } from './models';

export interface AdminRoleProfile {
  readonly role: AdminRole;
  readonly label: string;
  readonly code: string;
  readonly actorName: string;
  readonly description: string;
}

export const ADMIN_ROLE_PROFILES: readonly AdminRoleProfile[] = [
  {
    role: 'attendant',
    label: 'Atendente',
    code: 'OP',
    actorName: 'Camila (Atendente · demo)',
    description: 'Conferência de pedidos pagos, substituições e confirmação de retirada.',
  },
  {
    role: 'kitchen',
    label: 'Cozinha',
    code: 'CZ',
    actorName: 'Marcos (Cozinha · demo)',
    description: 'Fila de preparo dos pedidos e controle da disponibilidade de produtos por unidade.',
  },
  {
    role: 'manager',
    label: 'Gerente',
    code: 'GE',
    actorName: 'Fernanda (Gerente · demo)',
    description: 'Operação da unidade, cancelamentos, estornos, catálogo local e auditoria.',
  },
  {
    role: 'network_admin',
    label: 'Administração',
    code: 'RE',
    actorName: 'Roberto (Admin da rede · demo)',
    description: 'Gestão total de unidades, catálogo, relatórios, auditoria e permissões.',
  },
];

export const ROLE_PERMISSION_MAP: Readonly<Record<AdminRole, readonly AdminPermission[]>> = {
  attendant: [
    'view_overview',
    'view_orders',
    'confirm_order',
    'confirm_pickup',
    'manage_substitutions',
  ],

  kitchen: [
    'view_overview',
    'advance_kitchen',
    'manage_catalog',
  ],

  manager: [
    'view_overview',
    'view_orders',
    'confirm_order',
    'advance_kitchen',
    'manage_substitutions',
    'cancel_order',
    'manage_refunds',
    'view_revenue',
    'manage_catalog',
    'view_audit',
  ],

  network_admin: [
    'view_overview',
    'view_orders',
    'confirm_order',
    'advance_kitchen',
    'manage_substitutions',
    'cancel_order',
    'manage_refunds',
    'view_revenue',
    'manage_catalog',
    'manage_locations',
    'manage_users',
    'view_audit',
  ],
};

@Injectable({ providedIn: 'root' })
export class MockAdminSessionService {
  readonly roleProfiles = ADMIN_ROLE_PROFILES;
  readonly currentRole = signal<AdminRole>('manager');
  readonly currentProfile = computed(
    () =>
      this.roleProfiles.find((profile) => profile.role === this.currentRole()) ??
      this.roleProfiles[0],
  );
  readonly actorName = computed(() => this.currentProfile().actorName);

  setRole(role: AdminRole): void {
    this.currentRole.set(role);
  }

  can(permission: AdminPermission, role: AdminRole = this.currentRole()): boolean {
    return ROLE_PERMISSION_MAP[role].includes(permission);
  }
}
