import { Component, computed, inject, signal } from '@angular/core';
import { AdminOrder, MockAdminOrderService, formatBRL } from '@raizes/data';
import { RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';

@Component({
  selector: 'rnd-cancel-refund-page',
  imports: [RndButton, RndStatusBadge],
  template: `
    <div class="page-heading"><div><p class="eyebrow">OPERAÇÃO · FINANCEIRO</p><h1>Cancelamentos e estornos</h1><p class="lead">O cancelamento do pedido e o processamento financeiro são etapas distintas.</p></div><rnd-status-badge tone="warning">Demonstração local</rnd-status-badge></div>
    <div class="demo-notice" role="note"><strong>Sem transações reais.</strong> As ações alteram apenas pedidos fictícios nesta sessão e não se conectam a um provedor de pagamento.</div>
    @if (feedback()) { <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p> }
    <section aria-labelledby="cancellation-title">
      <div class="section-heading"><div><h2 id="cancellation-title">Pedidos que podem ser cancelados</h2><p>Confirme a solicitação antes de alterar o status do pedido.</p></div><span class="count">{{ cancelableOrders().length }}</span></div>
      @if (cancelableOrders().length) {
        <div class="order-list">
          @for (order of cancelableOrders(); track order.id) {
            <article class="order-card"><div><span class="order-id">{{ order.id }}</span><h3>{{ order.customerName }}</h3><p class="order-meta">{{ statusLabel(order.status) }} · pagamento {{ paymentLabel(order.paymentStatus) }}</p></div>
              <div class="order-value"><span>Valor demonstrativo</span><strong>{{ format(order.totalInCents) }}</strong></div>
              @if (pendingCancellation() === order.id) {
                <div class="confirmation" role="group" [attr.aria-label]="'Confirmar cancelamento do pedido ' + order.id"><p>Registrar cancelamento deste pedido de demonstração? Se o pagamento foi aprovado, uma solicitação de estorno será aberta separadamente.</p><div><rnd-button variant="danger" (click)="confirmCancellation(order)">Confirmar cancelamento</rnd-button><rnd-button variant="tertiary" (click)="pendingCancellation.set('')">Voltar</rnd-button></div></div>
              } @else {
                <rnd-button variant="secondary" (click)="pendingCancellation.set(order.id)">Solicitar cancelamento</rnd-button>
              }
            </article>
          }
        </div>
      } @else { <p class="empty-state">Não há pedidos elegíveis para cancelamento nesta demonstração.</p> }
    </section>
    <section class="refund-section" aria-labelledby="refund-title">
      <div class="section-heading"><div><h2 id="refund-title">Acompanhamento de estornos</h2><p>Revise o estado financeiro independentemente do cancelamento.</p></div><span class="count count--muted">{{ service.refundOrders().length }}</span></div>
      @if (service.refundOrders().length) {
        <div class="order-list">
          @for (order of service.refundOrders(); track order.id) {
            <article class="refund-card"><div class="refund-card__heading"><div><span class="order-id">{{ order.id }}</span><h3>{{ order.customerName }}</h3></div><rnd-status-badge [tone]="refundTone(order)">{{ refundLabel(order.refundStatus) }}</rnd-status-badge></div>
              <p class="refund-copy">Pagamento: {{ paymentLabel(order.paymentStatus) }} · Pedido: {{ statusLabel(order.status) }}</p>
              @if (order.refundStatus === 'processing') { <p class="refund-copy">Escolha um resultado para esta simulação. O valor informado é cumulativo.</p> }
              <div class="refund-card__footer"><span>Itens restantes <strong>{{ format(order.totalInCents) }}</strong></span><span>Pagamento simulado <strong>{{ format(order.paymentAmountInCents ?? order.totalInCents) }}</strong></span>
                @if (order.refundStatus === 'requested' || order.refundStatus === 'partial') { <rnd-button (click)="beginRefund(order)">Iniciar análise</rnd-button> }
                @if (order.refundStatus === 'processing') {
                  <div class="refund-actions"><rnd-button size="compact" (click)="completeRefund(order, partialAmount(order))">Simular estorno parcial (50%)</rnd-button><rnd-button size="compact" variant="secondary" (click)="completeRefund(order, order.paymentAmountInCents ?? order.totalInCents)">Simular estorno total</rnd-button></div>
                }
                @if (order.refundStatus === 'partial' || order.refundStatus === 'refunded') { <span class="refund-amount">Estornado: {{ format(order.refundAmountInCents ?? 0) }}</span> }
              </div>
            </article>
          }
        </div>
      } @else { <p class="empty-state">Ainda não há solicitações de estorno.</p> }
    </section>
  `,
  styleUrl: './cancel-refund-page.scss',
})
export class CancelRefundPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly pendingCancellation = signal('');
  protected readonly feedback = signal('');
  protected readonly format = formatBRL;
  protected readonly cancelableOrders = computed(() => this.service.orders().filter((order) => !['cancelled', 'completed'].includes(order.status)));

  protected statusLabel(status: AdminOrder['status']): string {
    return ({ awaiting_review: 'Aguardando conferência', confirmed: 'Confirmado', preparing: 'Em preparo', ready: 'Pronto', completed: 'Concluído', cancelled: 'Cancelado' })[status];
  }

  protected paymentLabel(status: AdminOrder['paymentStatus']): string {
    return ({ processing: 'em processamento', inconclusive: 'confirmação inconclusiva', approved: 'aprovado', declined: 'não aprovado', refunded: 'estornado' })[status];
  }

  protected refundLabel(status: AdminOrder['refundStatus']): string {
    return ({ none: 'Sem estorno', requested: 'Solicitado', processing: 'Em processamento', partial: 'Parcial', refunded: 'Concluído' })[status];
  }

  protected refundTone(order: AdminOrder): StatusTone {
    if (order.refundStatus === 'refunded') return 'success';
    if (order.refundStatus === 'requested' || order.refundStatus === 'processing') return 'warning';
    return 'info';
  }

  protected confirmCancellation(order: AdminOrder): void {
    const cancelled = this.service.cancelOrder(order.id, 'manager');
    this.pendingCancellation.set('');
    this.feedback.set(cancelled
      ? `${order.id} foi cancelado na demonstração. O estado do estorno é acompanhado abaixo.`
      : 'O pedido não pôde ser cancelado neste estado.');
  }

  protected beginRefund(order: AdminOrder): void {
    this.feedback.set(this.service.beginRefund(order.id)
      ? `Análise de estorno iniciada para ${order.id}.`
      : 'Não foi possível iniciar a análise deste estorno.');
  }

  protected completeRefund(order: AdminOrder, amountInCents: number): void {
    this.feedback.set(this.service.completeRefund(order.id, amountInCents)
      ? `Estado do estorno de ${order.id} atualizado na demonstração.`
      : 'O valor precisa ser maior que o valor já estornado e não pode ultrapassar o total do pedido.');
  }

  protected partialAmount(order: AdminOrder): number {
  const alreadyRefunded = order.refundAmountInCents ?? 0;
  const remaining = (order.paymentAmountInCents ?? order.totalInCents) - alreadyRefunded;

  return alreadyRefunded + Math.max(1, Math.floor(remaining / 2));
  }
}
