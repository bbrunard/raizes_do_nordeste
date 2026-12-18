import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AdminOrder,
  MockAdminOrderService,
  MockAdminSessionService,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge } from '@raizes/ui';
import { AdminNotificationService } from '../../admin-notification.service';

@Component({
  selector: 'rnd-order-review-page',
  imports: [RouterLink, RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · PEDIDOS</p>
        <h1>Conferência de pedidos</h1>
        <p class="lead">Revise os pedidos pagos antes de encaminhá-los à cozinha.</p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Fila local de exemplo.</strong> Pagamento aprovado não envia automaticamente à
      cozinha; requer conferência. A confirmação de retirada é exclusiva do papel Atendente.
    </rnd-alert>

    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }

    <section class="review-section" aria-labelledby="review-title">
      <div class="section-heading">
        <div>
          <h2 id="review-title">Aguardando conferência</h2>
          <p>Somente pagamentos aprovados sem substituição pendente podem seguir para a cozinha.</p>
        </div>
        <span class="count">{{ service.waitingForReview().length }}</span>
      </div>
      @if (service.waitingForReview().length) {
        <div class="order-list">
          @for (order of service.waitingForReview(); track order.id) {
            <article class="order-card">
              <div class="order-card__heading">
                <div>
                  <p class="order-id">
                    {{ order.id }} · {{ order.storeLocation.city }}/{{ order.storeLocation.state }}
                  </p>
                  <h3>{{ order.customerName }}</h3>
                </div>
                <rnd-status-badge tone="success">Pagamento aprovado · demo</rnd-status-badge>
              </div>
              <ul class="item-list">
                @for (item of order.items ?? []; track item.key) {
                  <li>
                    <span>
                      {{ item.quantity }} × {{ item.product.name }}
                      @if (item.selectedOptions.length) {
                        <small>{{ optionSummary(item) }}</small>
                      }
                    </span>
                    <strong>{{ format(item.unitPriceInCents * item.quantity) }}</strong>
                  </li>
                }
              </ul>
              <div class="order-card__footer">
                <span class="total-label">
                  Total demonstrativo <strong>{{ format(order.totalInCents) }}</strong>
                </span>
                <rnd-button [disabled]="!session.can('confirm_order')" (click)="confirm(order)">
                  Confirmar e enviar à cozinha
                </rnd-button>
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
                <div class="payment-row-head">
                  <span
                    ><strong>{{ order.id }}</strong> · {{ order.customerName }}</span
                  >
                  <rnd-status-badge tone="warning">{{
                    paymentStatusLabel(order.paymentStatus)
                  }}</rnd-status-badge>
                </div>
                @if (order.paymentStatus === 'inconclusive') {
                  <div class="inconclusive-actions">
                    <rnd-button
                      size="compact"
                      variant="secondary"
                      [disabled]="!session.can('confirm_order')"
                      (click)="resolveInconclusive(order, 'approved')"
                    >
                      Confirmar aprovação
                    </rnd-button>
                    <rnd-button
                      size="compact"
                      variant="tertiary"
                      [disabled]="!session.can('confirm_order')"
                      (click)="resolveInconclusive(order, 'declined')"
                    >
                      Confirmar recusa
                    </rnd-button>
                  </div>
                }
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
            <p>
              A confirmação de retirada conclui o pedido e credita pontos (exclusivo Atendente).
            </p>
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
                  <rnd-button
                    [disabled]="!session.can('confirm_pickup')"
                    (click)="confirmPickup(order)"
                  >
                    {{
                      session.can('confirm_pickup') ? 'Confirmar retirada' : 'Restrito ao Atendente'
                    }}
                  </rnd-button>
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
    @if (session.can('advance_kitchen')) {
      <a class="kitchen-link" routerLink="/cozinha"
        >Abrir fila da cozinha <span aria-hidden="true">→</span></a
      >
    }
  `,
  styleUrl: './order-review-page.scss',
})
export class OrderReviewPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  private readonly notifications = inject(AdminNotificationService);
  protected readonly feedback = signal('');
  protected readonly format = formatBRL;
  protected readonly readyForPickup = computed(() =>
    this.service.kitchenQueue().filter((order) => order.status === 'ready'),
  );

  constructor() {
    if (this.session.can('view_orders')) {
      void this.notifications
        .markAsRead(['order_review', 'payment_verification'])
        .catch((error: unknown) => {
          console.error('Falha ao marcar notificações de pedidos como lidas.', error);
        });
    }
  }

  protected async confirmPickup(order: AdminOrder): Promise<void> {
    try {
      const confirmed = await this.service.confirmPickup(
        order.id,
        this.session.currentRole(),
        this.session.actorName(),
      );
      this.feedback.set(
        confirmed
          ? `${order.id}: retirada registrada com sucesso.`
          : 'A confirmação de retirada é permitida somente ao papel Atendente para pedidos prontos.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar a confirmação da retirada. Tente novamente.');
    }
  }

  protected async resolveInconclusive(
    order: AdminOrder,
    result: 'approved' | 'declined',
  ): Promise<void> {
    try {
      const resolved = await this.service.resolveInconclusivePayment(
        order.id,
        result,
        this.session.currentRole(),
        this.session.actorName(),
      );
      this.feedback.set(
        resolved
          ? `${order.id}: pagamento inconclusivo resolvido como ${result === 'approved' ? 'aprovado' : 'recusado'}.`
          : 'Não foi possível resolver este pagamento.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar a resolução do pagamento. Tente novamente.');
    }
  }

  protected optionSummary(item: NonNullable<AdminOrder['items']>[number]): string {
    return item.selectedOptions.map((option) => option.optionName).join(', ');
  }

  protected paymentStatusLabel(status: AdminOrder['paymentStatus']): string {
    return status === 'inconclusive' ? 'Confirmação inconclusiva' : 'Em processamento';
  }

  protected async confirm(order: AdminOrder): Promise<void> {
    try {
      const confirmed = await this.service.confirmForKitchen(
        order.id,
        this.session.currentRole(),
        this.session.actorName(),
      );
      this.feedback.set(
        confirmed
          ? `${order.id} foi conferido e entrou na fila da cozinha.`
          : 'Somente pedidos com pagamento aprovado e papel autorizado podem seguir para a cozinha.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar a conferência do pedido. Tente novamente.');
    }
  }
}
