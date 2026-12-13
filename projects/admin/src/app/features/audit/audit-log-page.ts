import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminRole, AuditEvent, AuditOperationType, MockAdminOrderService } from '@raizes/data';
import { RndAlert, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-audit-log-page',
  imports: [FormsModule, RndAlert, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">ADMINISTRAÇÃO · AUDITORIA</p>
        <h1>Histórico de ações</h1>
        <p class="lead">Acompanhe responsável, data/horário, tipo de operação e contexto.</p>
      </div>
      <rnd-status-badge tone="warning">Local · temporário</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Registro demonstrativo.</strong> Os eventos ficam em memória durante esta sessão. Um
      sistema real exige armazenamento imutável, retenção definida e identidade autenticada.
    </rnd-alert>

    <section class="audit-summary" aria-label="Resumo da auditoria">
      <article class="summary-card">
        <span class="summary-card__label">Registros filtrados</span>
        <strong>{{ filteredEvents().length }}</strong>
        <span class="summary-card__description">Total na sessão: {{ totalEvents() }}</span>
      </article>
      <article class="summary-card">
        <span class="summary-card__label">Responsáveis envolvidos</span>
        <strong>{{ uniqueActors() }}</strong>
        <span class="summary-card__description">Papéis administrativos</span>
      </article>
    </section>

    <div class="audit-filters">
      <label>
        <span>Filtrar por papel</span>
        <select class="select" [ngModel]="roleFilter()" (ngModelChange)="roleFilter.set($event)">
          <option value="all">Todos os papéis</option>
          <option value="attendant">Atendente</option>
          <option value="kitchen">Cozinha</option>
          <option value="manager">Gerente</option>
          <option value="network_admin">Administração da rede</option>
        </select>
      </label>
      <label>
        <span>Tipo de operação</span>
        <select
          class="select"
          [ngModel]="operationFilter()"
          (ngModelChange)="operationFilter.set($event)"
        >
          <option value="all">Todas as operações</option>
          <option value="order_review">Conferência</option>
          <option value="kitchen_progress">Cozinha</option>
          <option value="pickup_confirmation">Retirada</option>
          <option value="substitution">Substituição</option>
          <option value="cancellation">Cancelamento</option>
          <option value="refund">Estorno</option>
          <option value="catalog">Catálogo</option>
          <option value="location">Unidade</option>
        </select>
      </label>
    </div>

    <section class="audit-history" aria-labelledby="audit-history-title">
      <div class="audit-history__heading">
        <div>
          <p class="eyebrow">REGISTROS</p>
          <h2 id="audit-history-title">Linha do tempo</h2>
        </div>
        <span class="audit-total">{{ filteredEvents().length }} eventos</span>
      </div>

      @if (filteredEvents().length) {
        <ol class="audit-list">
          @for (event of filteredEvents(); track event.id) {
            <li>
              <span class="timeline-dot" aria-hidden="true"></span>
              <article class="audit-entry">
                <div class="audit-entry__heading">
                  <strong>{{ event.action }}</strong>
                  <div class="audit-badges">
                    @if (event.operationType) {
                      <rnd-status-badge tone="info">{{
                        operationLabel(event.operationType)
                      }}</rnd-status-badge>
                    }
                    <rnd-status-badge tone="neutral">{{ roleLabel(event) }}</rnd-status-badge>
                  </div>
                </div>
                @if (event.context) {
                  <p class="audit-context">Contexto: {{ event.context }}</p>
                }
                <div class="audit-entry__details">
                  <span>
                    <span class="detail-label">Alvo</span>
                    <strong>{{ event.orderId }}</strong>
                    @if (event.actorName) {
                      <span class="detail-label">· Responsável: {{ event.actorName }}</span>
                    }
                  </span>
                  <time [attr.datetime]="event.createdAt">{{ dateLabel(event.createdAt) }}</time>
                </div>
              </article>
            </li>
          }
        </ol>
      } @else {
        <section class="empty-state">
          <h3>Nenhuma ação registrada para o filtro atual</h3>
          <p>
            Operações em pedidos, cozinha, cancelamentos, estornos, catálogo e unidades aparecerão
            aqui durante esta sessão.
          </p>
        </section>
      }
    </section>
  `,
  styleUrl: './audit-log-page.scss',
})
export class AuditLogPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly roleFilter = signal<'all' | AdminRole>('all');
  protected readonly operationFilter = signal<'all' | AuditOperationType>('all');

  protected readonly totalEvents = computed(() => this.service.auditEvents().length);
  protected readonly uniqueActors = computed(
    () => new Set(this.service.auditEvents().map((event) => event.actorRole)).size,
  );
  protected readonly filteredEvents = computed(() =>
    this.service.auditEvents().filter((event) => {
      if (this.roleFilter() !== 'all' && event.actorRole !== this.roleFilter()) return false;
      if (this.operationFilter() !== 'all' && event.operationType !== this.operationFilter())
        return false;
      return true;
    }),
  );

  protected roleLabel(event: AuditEvent): string {
    return {
      attendant: 'Atendente',
      kitchen: 'Cozinha',
      manager: 'Gerente',
      network_admin: 'Administração da rede',
    }[event.actorRole];
  }

  protected operationLabel(type: AuditOperationType): string {
    return {
      order_review: 'Conferência',
      kitchen_progress: 'Cozinha',
      pickup_confirmation: 'Retirada',
      cancellation: 'Cancelamento',
      refund: 'Estorno',
      substitution: 'Substituição',
      catalog: 'Catálogo',
      location: 'Unidade',
      payment_resolution: 'Pagamento',
    }[type];
  }

  protected dateLabel(value: string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(value),
    );
  }
}
