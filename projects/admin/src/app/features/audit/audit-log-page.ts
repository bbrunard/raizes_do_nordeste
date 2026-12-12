import { Component, inject } from '@angular/core';
import { AuditEvent, MockAdminOrderService } from '@raizes/data';
import { RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-audit-log-page',
  imports: [RndStatusBadge],
  template: `
    <div class="page-heading"><div><p class="eyebrow">ADMINISTRAÇÃO · AUDITORIA</p><h1>Histórico de ações</h1><p class="lead">Ações feitas nesta sessão de demonstração, em ordem cronológica.</p></div><rnd-status-badge tone="warning">Local · temporário</rnd-status-badge></div>
    <div class="demo-notice" role="note">O registro é mantido apenas em memória. Um sistema real precisa de armazenamento protegido, regras de retenção e identificação auditável do usuário.</div>
    @if (service.auditEvents().length) {
      <ol class="audit-list">
        @for (event of service.auditEvents(); track event.id) {
          <li><span class="timeline-dot" aria-hidden="true"></span><div class="audit-entry"><div class="audit-entry__heading"><strong>{{ event.action }}</strong><rnd-status-badge tone="neutral">{{ roleLabel(event) }}</rnd-status-badge></div><p>Pedido <strong>{{ event.orderId }}</strong></p><time [attr.datetime]="event.createdAt">{{ dateLabel(event.createdAt) }}</time></div></li>
        }
      </ol>
    } @else {
      <section class="empty-state"><span class="empty-icon" aria-hidden="true">—</span><h2>Nenhuma ação registrada ainda</h2><p>Alterações feitas na conferência de pedidos e na cozinha aparecerão aqui durante esta sessão.</p></section>
    }
  `,
  styleUrl: './audit-log-page.scss',
})
export class AuditLogPage {
  protected readonly service = inject(MockAdminOrderService);

  protected roleLabel(event: AuditEvent): string {
    return ({ attendant: 'Atendente', kitchen: 'Cozinha', manager: 'Gerente', network_admin: 'Administração da rede' })[event.actorRole];
  }

  protected dateLabel(value: string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }
}
