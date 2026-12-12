import { Component, computed, inject, signal } from '@angular/core';
import { AdminOrder, MockAdminOrderService, SubstitutionStatus, formatBRL } from '@raizes/data';
import { RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';

@Component({
  selector: 'rnd-substitution-review-page',
  imports: [RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · SUBSTITUIÇÕES</p>
        <h1>Pedidos com substituição</h1>
        <p class="lead">
          Compare o item sugerido e a diferença de valor antes de registrar uma resposta.
        </p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>
    <div class="demo-notice" role="note">
      <strong>Fluxo demonstrativo.</strong>
      O painel registra respostas simuladas. Em produção, a substituição só poderá ser aceita após
      autorização explícita do cliente. Aumento de preço exige autorização específica para a
      diferença.
    </div>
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
                <span>Diferença demonstrativa</span
                ><strong>{{ differenceLabel(request.priceDifferenceInCents) }}</strong>
              </div>
              @if (request.status === 'pending') {
                <p class="authorization-note">
                  {{
                    request.priceDifferenceInCents > 0
                      ? 'Registre aceite somente depois de receber a autorização do cliente para o valor maior.'
                      : 'Registre a decisão do cliente antes de finalizar a troca.'
                  }}
                </p>
                <div class="decision-actions">
                  <rnd-button (click)="resolve(order, 'accepted')">
                    Simular autorização recebida
                  </rnd-button>

                  <rnd-button variant="secondary" (click)="resolve(order, 'declined')">
                    Simular recusa do cliente
                  </rnd-button>
                </div>
              } @else {
                <p class="resolved-note">
                  {{
                    request.status === 'declined'
                      ? 'Item indisponível removido do total. Se houve pagamento aprovado, uma solicitação de estorno demonstrativo foi aberta.'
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

  protected resolve(order: AdminOrder, status: 'accepted' | 'declined'): void {
    this.feedback.set(
      this.service.recordSubstitutionDecision(order.id, status, 'attendant')
        ? `Resposta simulada registrada para ${order.id}.`
        : 'Esta solicitação já recebeu uma resposta.',
    );
  }
}
