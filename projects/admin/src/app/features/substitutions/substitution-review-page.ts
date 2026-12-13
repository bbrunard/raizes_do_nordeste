import { Component, inject, signal } from '@angular/core';
import {
  AdminOrder,
  MockAdminOrderService,
  MockAdminSessionService,
  SubstitutionStatus,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';

@Component({
  selector: 'rnd-substitution-review-page',
  imports: [RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · SUBSTITUIÇÕES</p>
        <h1>Pedidos com substituição</h1>
        <p class="lead">
          Compare o item sugerido e a diferença de valor antes de registrar a autorização do cliente.
        </p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Fluxo demonstrativo.</strong> Substituição mais cara exige autorização expressa (com
      cobrança complementar simulada). Substituição mais barata encaminha a diferença para estorno
      parcial.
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
                <span>Diferença demonstrativa</span>
                <strong>{{ differenceLabel(request.priceDifferenceInCents) }}</strong>
              </div>
              @if (request.status === 'pending') {
                <p class="authorization-note">
                  {{
                    request.priceDifferenceInCents > 0
                      ? 'Registre aceite somente após autorização expressa do cliente para cobrança complementar simulada.'
                      : 'Registre a decisão do cliente. Se menor valor, a diferença seguirá para estorno parcial.'
                  }}
                </p>
                <div class="decision-actions">
                  <rnd-button
                    [disabled]="!session.can('manage_substitutions')"
                    (click)="resolve(order, 'accepted')"
                  >
                    {{
                      request.priceDifferenceInCents > 0
                        ? 'Simular autorização + acréscimo'
                        : 'Simular autorização recebida'
                    }}
                  </rnd-button>

                  <rnd-button
                    variant="secondary"
                    [disabled]="!session.can('manage_substitutions')"
                    (click)="resolve(order, 'declined')"
                  >
                    Simular recusa do cliente
                  </rnd-button>
                </div>
              } @else {
                <p class="resolved-note">
                  {{
                    request.status === 'declined'
                      ? 'Item indisponível removido do total. Se houve pagamento aprovado, uma solicitação de estorno demonstrativo foi aberta.'
                      : request.priceDifferenceInCents < 0
                        ? 'Substituição de menor valor aceita; diferença encaminhada para estorno parcial.'
                        : request.complementaryChargeSimulated
                          ? 'Substituição aceita com cobrança complementar simulada na demonstração.'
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
        <h2>Nenhuma substituição pendente</h2>
        <p>Solicitações do catálogo aparecerão aqui.</p>
      </section>
    }
  `,
  styleUrl: './substitution-review-page.scss',
})
export class SubstitutionReviewPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  protected readonly feedback = signal('');
  protected readonly format = formatBRL;

  protected differenceLabel(value: number): string {
    if (value > 0) return `+ ${this.format(value)}`;
    if (value < 0) return `− ${this.format(Math.abs(value))}`;
    return 'Sem diferença';
  }

  protected statusLabel(status: SubstitutionStatus): string {
    return {
      pending: 'Aguardando resposta',
      accepted: 'Aceita · demonstração',
      declined: 'Recusada · demonstração',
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
        await this.service.recordSubstitutionDecision(
          order.id,
          status,
          this.session.currentRole(),
          this.session.actorName(),
        )
          ? `Resposta simulada registrada para ${order.id}.`
          : 'Esta solicitação já recebeu resposta ou o papel não tem permissão.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar a substituição. Tente novamente.');
    }
  }
}
