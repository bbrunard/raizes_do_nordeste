import { Component, inject, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminOrder, MockAdminOrderService, formatBRL } from '@raizes/data';
import { RndButton, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-order-review-page',
  imports: [RouterLink, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · PEDIDOS</p>
        <h1>Conferência de pedidos</h1>
        <p class="lead">Revise os pedidos pagos antes de encaminhá-los à cozinha.</p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>
    <div class="demo-notice" role="note">
      <strong>Fila local de exemplo.</strong> Estes pedidos não vieram de clientes nem representam
      operações reais.
    </div>
    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }
    <section class="review-section" aria-labelledby="review-title">
      <div class="section-heading">
        <div>
          <h2 id="review-title">Aguardando conferência</h2>
          <p>Somente pagamentos aprovados podem seguir para a cozinha.</p>
        </div>
        <span class="count">{{ service.waitingForReview().length }}</span>
      </div>
      @if (service.waitingForReview().length) {
        <div class="order-list">
          @for (order of service.waitingForReview(); track order.id) {
            <article class="order-card">
              <div class="order-card__heading">
                <div>
                  <p class="order-id">{{ order.id }}</p>
                  <h3>{{ order.customerName }}</h3>
                </div>
                <rnd-status-badge tone="success">Pagamento aprovado · demo</rnd-status-badge>
              </div>
              <ul class="item-list">
                @for (item of order.items ?? []; track item.key) {
                  <li>
                    <span
                      >{{ item.quantity }} × {{ item.product.name }}
                      @if (item.selectedOptions.length) {
                        <small>{{ optionSummary(item) }}</small>
                      }</span
                    ><strong>{{ format(item.unitPriceInCents * item.quantity) }}</strong>
                  </li>
                }
              </ul>
              <div class="order-card__footer">
                <span class="total-label"
                  >Total demonstrativo <strong>{{ format(order.totalInCents) }}</strong></span
                ><rnd-button (click)="confirm(order)">Confirmar e enviar à cozinha</rnd-button>
              </div>
            </article>
          }
        </div>
      } @else {
        <div class="empty-state">
          <h3>Nenhum pedido aguardando conferência</h3>
          <p>Pedidos pagos aparecerão aqui antes de entrar na fila de preparo.</p>
        </div>
      }
    </section>
    <div class="secondary-queues">
      <section class="payment-section" aria-labelledby="payment-review-title">
        <div class="section-heading">
          <div>
            <h2 id="payment-review-title">Pagamento em verificação</h2>
            <p>Este estado não confirma o pedido e não o envia à cozinha.</p>
          </div>
          <span class="count count--muted">{{ service.waitingForPayment().length }}</span>
        </div>
        @if (service.waitingForPayment().length) {
          <ul class="payment-list">
            @for (order of service.waitingForPayment(); track order.id) {
              <li>
                <span
                  ><strong>{{ order.id }}</strong> · {{ order.customerName }}</span
                ><rnd-status-badge tone="warning">{{
                  paymentStatusLabel(order.paymentStatus)
                }}</rnd-status-badge>
              </li>
            }
          </ul>
        } @else {
          <p class="no-pending">Não há pagamentos em verificação neste momento.</p>
        }
      </section>
      <section class="pickup-section" aria-labelledby="pickup-title">
        <div class="section-heading">
          <div>
            <h2 id="pickup-title">Prontos para retirada</h2>
            <p>Confirme a entrega ao cliente para concluir o pedido.</p>
          </div>
          <span class="count">{{ readyForPickup().length }}</span>
        </div>

        @if (readyForPickup().length) {
          <div class="order-list">
            @for (order of readyForPickup(); track order.id) {
              <article class="order-card">
                <div class="order-card__heading">
                  <div>
                    <p class="order-id">{{ order.id }}</p>
                    <h3>{{ order.customerName }}</h3>
                  </div>
                  <rnd-status-badge tone="success">Pronto para retirada</rnd-status-badge>
                </div>

                <div class="order-card__footer">
                  <span class="total-label">
                    Total demonstrativo
                    <strong>{{ format(order.totalInCents) }}</strong>
                  </span>
                  <rnd-button (click)="confirmPickup(order)">Confirmar retirada</rnd-button>
                </div>
              </article>
            }
          </div>
        } @else {
          <div class="empty-state">
            <h3>Nenhum pedido aguardando retirada</h3>
            <p>Os pedidos marcados como prontos pela cozinha aparecerão aqui.</p>
          </div>
        }
      </section>
    </div>
    <a class="kitchen-link" routerLink="/cozinha"
      >Abrir fila da cozinha <span aria-hidden="true">→</span></a
    >
  `,
  styleUrl: './order-review-page.scss',
})
export class OrderReviewPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly feedback = signal('');
  protected readonly format = formatBRL;
  protected readonly readyForPickup = computed(() =>
    this.service.kitchenQueue().filter((order) => order.status === 'ready'),
  );

  protected confirmPickup(order: AdminOrder): void {
    const confirmed = this.service.confirmPickup(order.id, 'attendant');

    this.feedback.set(
      confirmed
        ? `${order.id}: retirada registrada com sucesso.`
        : 'Não foi possível confirmar a retirada. Verifique o status do pedido.',
    );
  }

  protected optionSummary(item: NonNullable<AdminOrder['items']>[number]): string {
    return item.selectedOptions.map((option) => option.optionName).join(', ');
  }

  protected paymentStatusLabel(status: AdminOrder['paymentStatus']): string {
    return status === 'inconclusive' ? 'Confirmação inconclusiva' : 'Em processamento';
  }

  protected confirm(order: AdminOrder): void {
    const confirmed = this.service.confirmForKitchen(order.id, 'attendant');
    this.feedback.set(
      confirmed
        ? `${order.id} foi conferido e entrou na fila da cozinha.`
        : 'Somente pedidos com pagamento aprovado podem seguir para a cozinha.',
    );
  }
}
