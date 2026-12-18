import { Component, inject, signal } from '@angular/core';
import {
  AdminOrder,
  MockAdminOrderService,
  MockAdminSessionService,
  SubstitutionStatus,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';
import { AdminNotificationService } from '../../admin-notification.service';

@Component({
  selector: 'rnd-substitution-review-page',
  imports: [RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · SUBSTITUIÇÕES</p>
        <h1>Solicitações de alteração</h1>
        <p class="lead">
          Revise as substituições e os adicionais solicitados pelos clientes antes de atualizar o
          pedido.
        </p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Fluxo demonstrativo.</strong> O pedido só muda após a aprovação da equipe. Acréscimos
      são cobrados à parte; reduções aprovadas geram solicitação de estorno parcial.
    </rnd-alert>

    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }
    @if (service.substitutionOrders().length) {
      <div class="request-list">
        @for (order of service.substitutionOrders(); track order.id) {
          @if (order.substitution; as request) {
            <article class="request-card">
              <header class="request-heading">
                <div>
                  <span class="order-id">{{ order.id }}</span>
                  <h2>{{ order.customerName }}</h2>
                </div>
                <rnd-status-badge [tone]="tone(request.status)">{{
                  statusLabel(request.status)
                }}</rnd-status-badge>
              </header>
              @if (request.kind) {
                <p class="request-kind">
                  {{
                    request.kind === 'replace'
                      ? 'Troca de produto solicitada pelo cliente'
                      : request.kind === 'add_modifiers'
                        ? 'Adicionais solicitados pelo cliente'
                        : 'Produto extra solicitado pelo cliente'
                  }}
                </p>
              }
              <p class="reason">{{ request.reason }}</p>
              <div class="comparison">
                <div>
                  <span>Item solicitado</span><strong>{{ request.originalProductName }}</strong>
                </div>
                <span class="comparison-arrow" aria-hidden="true">→</span>
                <div>
                  <span>Item sugerido</span><strong>{{ request.suggestedProductName }}</strong>
                </div>
              </div>
              <div
                class="price-difference"
                [class.price-difference--increase]="request.priceDifferenceInCents > 0"
              >
                <span>Diferença por unidade</span>
                <strong>{{ differenceLabel(request.priceDifferenceInCents) }}</strong>
              </div>
              @if (request.originalQuantity; as quantity) {
                <p class="request-total-difference">
                  Diferença total ({{ quantity }} unidade(s)):
                  <strong>{{ differenceLabel(request.priceDifferenceInCents * quantity) }}</strong>
                </p>
              }
              @if (request.selectedOptions?.length) {
                <p class="requested-options">
                  Adicionais: {{ selectedOptionsLabel(request.selectedOptions ?? []) }}
                </p>
              }
              @if (request.status === 'pending') {
                <p class="authorization-note">
                  {{
                    order.origin === 'customer'
                      ? 'Aguardando decisão do Admin.'
                      : 'Cenário demonstrativo.'
                  }}
                  Ao recusar, os valores e itens originais permanecem.
                </p>
                <div class="decision-actions">
                  <rnd-button
                    [disabled]="!session.can('manage_substitutions')"
                    (click)="resolve(order, 'accepted')"
                  >
                    Aprovar solicitação
                  </rnd-button>
                  <rnd-button
                    variant="secondary"
                    [disabled]="!session.can('manage_substitutions')"
                    (click)="resolve(order, 'declined')"
                  >
                    Recusar solicitação
                  </rnd-button>
                </div>
              } @else {
                <p class="resolved-note">
                  {{
                    request.status === 'declined'
                      ? order.origin === 'customer'
                        ? 'Solicitação recusada; o pedido e os valores originais foram mantidos.'
                        : 'Cenário demonstrativo recusado; item indisponível removido e estorno solicitado, se aplicável.'
                      : request.priceDifferenceInCents < 0
                        ? 'Solicitação aprovada; diferença encaminhada para estorno parcial.'
                        : request.complementaryChargeSimulated
                          ? 'Solicitação aprovada; cobrança complementar simulada.'
                          : 'Resposta demonstrativa registrada: ' +
                            statusLabel(request.status).toLocaleLowerCase('pt-BR') +
                            '.'
                  }}
                </p>
              }
            </article>
          }
        }
      </div>
    } @else {
      <section class="empty-state">
        <h2>Nenhuma solicitação de alteração</h2>
        <p>Trocas, adicionais e produtos extras enviados pelos clientes aparecerão aqui.</p>
      </section>
    }
  `,
  styleUrl: './substitution-review-page.scss',
})
export class SubstitutionReviewPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  private readonly notifications = inject(AdminNotificationService);
  protected readonly feedback = signal('');
  protected readonly format = formatBRL;

  constructor() {
    if (this.session.can('manage_substitutions')) {
      void this.notifications.markAsRead(['substitutions']).catch((error: unknown) => {
        console.error('Falha ao marcar notificações de substituições como lidas.', error);
      });
    }
  }

  protected differenceLabel(value: number): string {
    if (value > 0) return `+ ${this.format(value)}`;
    if (value < 0) return `− ${this.format(Math.abs(value))}`;
    return 'Sem diferença';
  }

  protected selectedOptionsLabel(options: readonly { readonly optionName: string }[]): string {
    return options.map((option) => option.optionName).join(', ');
  }

  protected statusLabel(status: SubstitutionStatus): string {
    return {
      pending: 'Aguardando análise',
      accepted: 'Aprovada pelo Admin',
      declined: 'Recusada pelo Admin',
    }[status];
  }

  protected tone(status: SubstitutionStatus): StatusTone {
    if (status === 'accepted') return 'success';
    if (status === 'declined') return 'danger';
    return 'warning';
  }

  protected async resolve(order: AdminOrder, status: 'accepted' | 'declined'): Promise<void> {
    try {
      this.feedback.set(
        (await this.service.recordSubstitutionDecision(
          order.id,
          status,
          this.session.currentRole(),
          this.session.actorName(),
        ))
          ? `Resposta simulada registrada para ${order.id}.`
          : 'Este cenário já recebeu resposta ou o papel não tem permissão.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar a decisão demonstrativa. Tente novamente.');
    }
  }
}
