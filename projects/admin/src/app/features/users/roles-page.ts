import { Component, inject } from '@angular/core';
import {
  AdminPermission,
  AdminRole,
  MockAdminSessionService,
  ROLE_PERMISSION_MAP,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge } from '@raizes/ui';

interface PermissionRow {
  readonly action: string;
  readonly scope: string;
  readonly permission: AdminPermission;
}

@Component({
  selector: 'rnd-roles-page',
  imports: [RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">ADMINISTRAÇÃO · ACESSOS</p>
        <h1>Usuários e permissões</h1>
        <p class="lead">
          Separação aplicada entre Atendente, Cozinha, Gerente e Administração da rede.
        </p>
      </div>
      <rnd-status-badge tone="warning">Simulação no front-end</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Permissões simuladas na interface.</strong> Este controle bloqueia rotas e ações
      incompatíveis no front-end para demonstração, mas não substitui autorização no servidor.
    </rnd-alert>

    <section class="role-summary" aria-label="Perfis disponíveis">
      @for (profile of session.roleProfiles; track profile.role) {
        <article [class.is-active]="session.currentRole() === profile.role">
          <span class="role-code">{{ profile.code }}</span>
          <h2>{{ profile.label }}</h2>
          <p>{{ profile.description }}</p>
          <rnd-button
            size="compact"
            [variant]="session.currentRole() === profile.role ? 'primary' : 'secondary'"
            (click)="selectRole(profile.role)"
          >
            {{ session.currentRole() === profile.role ? 'Papel ativo' : 'Simular este papel' }}
          </rnd-button>
        </article>
      }
    </section>

    <section class="matrix-section" aria-labelledby="matrix-title">
      <div class="matrix-heading">
        <h2 id="matrix-title">Matriz de permissões aplicada</h2>
        <p>Reflete exatamente os bloqueios ativos nos serviços e rotas administrativas.</p>
      </div>
      <div
        class="table-scroll"
        role="region"
        aria-label="Matriz de permissões, use a rolagem horizontal se necessário"
        tabindex="0"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Ação</th>
              @for (profile of session.roleProfiles; track profile.role) {
                <th scope="col">{{ profile.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows; track row.permission) {
              <tr>
                <th scope="row">
                  <strong>{{ row.action }}</strong>
                  <small>{{ row.scope }}</small>
                </th>
                @for (profile of session.roleProfiles; track profile.role) {
                  <td>
                    <span
                      [class.allowed]="isAllowed(profile.role, row.permission)"
                      [class.denied]="!isAllowed(profile.role, row.permission)"
                    >
                      {{ isAllowed(profile.role, row.permission) ? 'Permitido' : 'Sem acesso' }}
                    </span>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styleUrl: './roles-page.scss',
})
export class RolesPage {
  protected readonly session = inject(MockAdminSessionService);

  protected readonly rows: readonly PermissionRow[] = [
    {
      action: 'Consultar visão geral',
      scope: 'Indicadores da operação',
      permission: 'view_overview',
    },
    {
      action: 'Consultar pedidos',
      scope: 'Fila de conferência e retirada',
      permission: 'view_orders',
    },
    {
      action: 'Confirmar pedido pago',
      scope: 'Enviar pedido conferido à cozinha',
      permission: 'confirm_order',
    },
    {
      action: 'Confirmar retirada do pedido',
      scope: 'Concluir pedido e creditar pontos',
      permission: 'confirm_pickup',
    },
    {
      action: 'Avançar preparo na cozinha',
      scope: 'Confirmado → em preparo → pronto',
      permission: 'advance_kitchen',
    },
    {
      action: 'Gerenciar substituições',
      scope: 'Registrar aceite ou recusa',
      permission: 'manage_substitutions',
    },
    {
      action: 'Cancelar pedido',
      scope: 'Com motivo e registro em auditoria',
      permission: 'cancel_order',
    },
    {
      action: 'Processar estornos',
      scope: 'Análise e estorno parcial/total',
      permission: 'manage_refunds',
    },
    {
      action: 'Gerir catálogo e disponibilidade',
      scope: 'Disponibilidade por unidade',
      permission: 'manage_catalog',
    },
    {
      action: 'Gerir unidades da rede',
      scope: 'Ativar/pausar/criar unidades',
      permission: 'manage_locations',
    },
    {
      action: 'Gerenciar usuários e permissões',
      scope: 'Acesso administrativo global',
      permission: 'manage_users',
    },
    {
      action: 'Consultar auditoria',
      scope: 'Histórico detalhado de ações',
      permission: 'view_audit',
    },
    {
      action: 'Consultar receita demonstrativa',
      scope: 'Visualização dos valores de pedidos com pagamento aprovado',
      permission: 'view_revenue',
    },
  ];

  protected isAllowed(role: AdminRole, permission: AdminPermission): boolean {
    return ROLE_PERMISSION_MAP[role].includes(permission);
  }

  protected selectRole(role: AdminRole): void {
    this.session.setRole(role);
  }
}
