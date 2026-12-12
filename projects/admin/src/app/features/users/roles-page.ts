import { Component } from '@angular/core';
import { AdminRole } from '@raizes/data';
import { RndStatusBadge } from '@raizes/ui';

interface RoleColumn {
  readonly id: AdminRole;
  readonly label: string;
}

interface PermissionRow {
  readonly action: string;
  readonly scope: string;
  readonly permissions: Readonly<Record<AdminRole, boolean>>;
}

@Component({
  selector: 'rnd-roles-page',
  imports: [RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">ADMINISTRAÇÃO · ACESSOS</p>
        <h1>Usuários e permissões</h1>
        <p class="lead">
          Matriz inicial para discutir a separação entre operação, cozinha e gestão.
        </p>
      </div>
      <rnd-status-badge tone="warning">Proposta · não aplicada</rnd-status-badge>
    </div>
    <div class="demo-notice" role="note">
      <strong>Referência de produto, não controle de segurança.</strong> Ainda não há autenticação
      nem autorização no front-end ou backend. Valide esta matriz com os requisitos antes de
      implementar acesso real.
    </div>
    <section class="role-summary" aria-label="Perfis previstos">
      @for (role of roles; track role.id) {
        <article>
          <span class="role-code">{{ role.code }}</span>
          <h2>{{ role.label }}</h2>
          <p>{{ role.description }}</p>
        </article>
      }
    </section>
    <section class="matrix-section" aria-labelledby="matrix-title">
      <div class="matrix-heading">
        <div>
          <h2 id="matrix-title">Matriz preliminar</h2>
          <p>Permissões propostas a partir das telas administrativas.</p>
        </div>
      </div>
      <div
        class="table-scroll"
        role="region"
        aria-label="Matriz de permissões, role tab para rolar horizontalmente"
        tabindex="0"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Ação</th>
              @for (role of roles; track role.id) {
                <th scope="col">{{ role.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of permissions; track row.action) {
              <tr>
                <th scope="row">
                  <strong>{{ row.action }}</strong><small>{{ row.scope }}</small>
                </th>
                @for (role of roles; track role.id) {
                  <td>
                    <span
                      [class.allowed]="row.permissions[role.id]"
                      [class.denied]="!row.permissions[role.id]"
                      >{{ row.permissions[role.id] ? 'Permitido' : 'Sem acesso' }}</span
                    >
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
  protected readonly roles: readonly (RoleColumn & {
    readonly code: string;
    readonly description: string;
  })[] = [
    {
      id: 'attendant',
      code: 'OP',
      label: 'Atendente',
      description: 'Conferência dos pedidos e atendimento.',
    },
    { id: 'kitchen', code: 'CZ', label: 'Cozinha', description: 'Acesso às etapas de preparo.' },
    {
      id: 'manager',
      code: 'GE',
      label: 'Gerente',
      description: 'Operação e acompanhamento financeiro.',
    },
    {
      id: 'network_admin',
      code: 'RE',
      label: 'Administração da rede',
      description: 'Gestão global de unidades e acessos.',
    },
  ];

  protected readonly permissions: readonly PermissionRow[] = [
    {
      action: 'Consultar pedidos',
      scope: 'Pedidos da unidade',
      permissions: { attendant: true, kitchen: true, manager: true, network_admin: true },
    },
    {
      action: 'Confirmar pedido pago',
      scope: 'Antes de enviar à cozinha',
      permissions: { attendant: true, kitchen: false, manager: true, network_admin: true },
    },
    {
      action: 'Avançar preparo',
      scope: 'Confirmado → preparo → pronto',
      permissions: { attendant: false, kitchen: true, manager: true, network_admin: true },
    },
    {
      action: 'Registrar cancelamento',
      scope: 'Com motivo e confirmação',
      permissions: { attendant: false, kitchen: false, manager: true, network_admin: true },
    },
    {
      action: 'Processar estorno',
      scope: 'Fluxo financeiro autorizado',
      permissions: { attendant: false, kitchen: false, manager: true, network_admin: true },
    },
    {
      action: 'Editar catálogo da rede',
      scope: 'Produtos, categorias e preços',
      permissions: { attendant: false, kitchen: false, manager: false, network_admin: true },
    },
    {
      action: 'Gerenciar usuários e unidades',
      scope: 'Acesso administrativo global',
      permissions: { attendant: false, kitchen: false, manager: false, network_admin: true },
    },
  ];
}
