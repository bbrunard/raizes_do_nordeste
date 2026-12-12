import { Component, computed, inject } from '@angular/core';
import { AuditEvent, MockAdminOrderService } from '@raizes/data';
import { RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-audit-log-page',
  imports: [RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">ADMINISTRAÇÃO · AUDITORIA</p>
        <h1>Histórico de ações</h1>
        <p class="lead">Acompanhe as ações realizadas pelas equipes nesta sessão.</p>
      </div>
      <rnd-status-badge tone="warning">Local · temporário</rnd-status-badge>
    </div>

    <div class="demo-notice" role="note">
      <strong>Registro demonstrativo.</strong>
      Os eventos ficam armazenados apenas em memória durante esta sessão. Um sistema real exige
      armazenamento protegido, retenção definida e identificação auditável dos usuários.
    </div>

    <section class="audit-summary" aria-label="Resumo da auditoria">
      <article class="summary-card">
        <span class="summary-card__label">Total de registros</span>
        <strong>{{ totalEvents() }}</strong>
        <span class="summary-card__description">Ações nesta sessão</span>
      </article>

      <article class="summary-card">
        <span class="summary-card__label">Responsáveis envolvidos</span>
        <strong>{{ uniqueActors() }}</strong>
        <span class="summary-card__description">Papéis administrativos</span>
      </article>
    </section>

    <section class="audit-history" aria-labelledby="audit-history-title">
      <div class="audit-history__heading">
        <div>
          <p class="eyebrow">REGISTROS</p>
          <h2 id="audit-history-title">Linha do tempo</h2>
          <p>Histórico das ações realizadas no sistema.</p>
        </div>
        <span class="audit-total">{{ totalEvents() }} eventos</span>
      </div>

      @if (totalEvents()) {
        <ol class="audit-list">
          @for (event of service.auditEvents(); track event.id) {
            <li>
              <span class="timeline-dot" aria-hidden="true"></span>

              <article class="audit-entry">
                <div class="audit-entry__heading">
                  <strong>{{ event.action }}</strong>
                  <rnd-status-badge tone="neutral">
                    {{ roleLabel(event) }}
                  </rnd-status-badge>
                </div>

                <div class="audit-entry__details">
                  <span>
                    <span class="detail-label">Pedido</span>
                    <strong>{{ event.orderId }}</strong>
                  </span>

                  <time [attr.datetime]="event.createdAt">
                    {{ dateLabel(event.createdAt) }}
                  </time>
                </div>
              </article>
            </li>
          }
        </ol>
      } @else {
        <section class="empty-state">
          <span class="empty-icon" aria-hidden="true">—</span>
          <h3>Nenhuma ação registrada ainda</h3>
          <p>
            Cancelamentos, análises financeiras, estornos e alterações nos pedidos aparecerão aqui
            durante esta sessão.
          </p>
        </section>
      }
    </section>
  `,
  styleUrl: './audit-log-page.scss',
})
export class AuditLogPage {
  protected readonly service = inject(MockAdminOrderService);

  protected readonly totalEvents = computed(() => this.service.auditEvents().length);

  protected readonly uniqueActors = computed(
    () => new Set(this.service.auditEvents().map((event) => event.actorRole)).size,
  );

  protected roleLabel(event: AuditEvent): string {
    return {
      attendant: 'Atendente',
      kitchen: 'Cozinha',
      manager: 'Gerente',
      network_admin: 'Administração da rede',
    }[event.actorRole];
  }

  protected dateLabel(value: string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(value),
    );
  }
}
