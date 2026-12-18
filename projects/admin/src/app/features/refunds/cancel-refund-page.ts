import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  AdminOrder,
  MockAdminOrderService,
  MockAdminSessionService,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';
import { AdminNotificationService } from '../../admin-notification.service';

@Component({
  selector: 'rnd-cancel-refund-page',
  imports: [NgTemplateOutlet, RndAlert, RndButton, RndStatusBadge],
  template: `
    <ng-template #cancelableOrderCard let-order>
      <article class="order-card">
        <div class="order-card__heading">
          <div>
            <span class="order-id">{{ order.id }}</span>
            <h3>{{ order.customerName }}</h3>
            <p class="order-meta">
              {{ order.storeLocation.city }}/{{ order.storeLocation.state }} · Pagamento:
              {{ paymentLabel(order.paymentStatus) }}
            </p>
          </div>
          <rnd-status-badge tone="info">{{ statusLabel(order.status) }}</rnd-status-badge>
        </div>

        <div class="order-value">
          <span>Total demonstrativo</span>
          <strong>{{ format(order.totalInCents) }}</strong>
        </div>

        @if (pendingCancellation() === order.id) {
          <div class="confirmation" role="region" aria-label="Confirmar cancelamento">
            <p>
              Confirmar o cancelamento de <strong>{{ order.id }}</strong>?
              {{
                order.paymentStatus === 'approved'
                  ? 'Uma solicitação de estorno será aberta para análise financeira separada.'
                  : order.paymentStatus === 'inconclusive'
                    ? 'Pagamento inconclusivo: se aprovado depois, o estorno será sinalizado.'
                    : 'Sem cobrança aprovada no momento.'
              }}
            </p>
            <div>
              <rnd-button size="compact" variant="danger" (click)="confirmCancellation(order)">
                Confirmar cancelamento
              </rnd-button>
              <rnd-button size="compact" variant="secondary" (click)="pendingCancellation.set('')">
                Voltar
              </rnd-button>
            </div>
          </div>
        } @else {
          <rnd-button
            size="compact"
            variant="secondary"
            [disabled]="!session.can('cancel_order')"
            (click)="requestCancellationPrompt(order)"
          >
            Cancelar pedido
          </rnd-button>
        }
      </article>
    </ng-template>

    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · FINANCEIRO</p>
        <h1>Cancelamentos e estornos</h1>
        <p class="lead">
          O cancelamento do pedido e o processamento financeiro são etapas distintas.
        </p>
      </div>
      <rnd-status-badge tone="warning">Demonstração local</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Sem transações reais.</strong> As ações alteram apenas pedidos fictícios nesta sessão
      e nunca apresentam estorno como concluído sem confirmação válida na simulação.
    </rnd-alert>

    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }

    <section class="cancellation-section" aria-labelledby="cancellation-title">
      <div class="section-heading">
        <div>
          <h2 id="cancellation-title">Pedidos que podem ser cancelados</h2>
          <p>Confirme a solicitação antes de alterar o status do pedido.</p>
        </div>
        <span class="count">{{ cancelableOrders().length }}</span>
      </div>

      @if (cancelableOrders().length) {
        <div class="cancellation-groups">
          @if (awaitingReviewOrders().length) {
            <div class="cancellation-group">
              <h3>
                Aguardando conferência
                <span>{{ awaitingReviewOrders().length }}</span>
              </h3>
              <div class="order-list">
                @for (order of awaitingReviewOrders(); track order.id) {
                  <ng-container
                    *ngTemplateOutlet="cancelableOrderCard; context: { $implicit: order }"
                  ></ng-container>
                }
              </div>
            </div>
          }

          @if (inOperationOrders().length) {
            <div class="cancellation-group">
              <h3>
                Em operação
                <span>{{ inOperationOrders().length }}</span>
              </h3>
              <p class="group-description">Pedidos confirmados ou em preparo.</p>
              <div class="order-list">
                @for (order of inOperationOrders(); track order.id) {
                  <ng-container
                    *ngTemplateOutlet="cancelableOrderCard; context: { $implicit: order }"
                  ></ng-container>
                }
              </div>
            </div>
          }

          @if (readyOrders().length) {
            <div class="cancellation-group">
              <h3>
                Prontos para retirada
                <span>{{ readyOrders().length }}</span>
              </h3>
              <div class="order-list">
                @for (order of readyOrders(); track order.id) {
                  <ng-container
                    *ngTemplateOutlet="cancelableOrderCard; context: { $implicit: order }"
                  ></ng-container>
                }
              </div>
            </div>
          }
        </div>
      } @else {
        <p class="empty-state">Não há pedidos elegíveis para cancelamento nesta demonstração.</p>
      }
    </section>

    <section class="refund-section" aria-labelledby="refund-title">
      <div class="section-heading">
        <div>
          <h2 id="refund-title">Acompanhamento de estornos</h2>
          <p>Revise o estado financeiro independentemente do cancelamento.</p>
        </div>
        <span class="count count--muted">{{ service.refundOrders().length }}</span>
      </div>
      @if (service.refundOrders().length) {
        <div class="order-list">
          @for (order of service.refundOrders(); track order.id) {
            <article class="refund-card">
              <div class="refund-card__heading">
                <div>
                  <span class="order-id">{{ order.id }}</span>
                  <h3>{{ order.customerName }}</h3>
                </div>
                <rnd-status-badge [tone]="refundTone(order)">{{
                  refundLabel(order.refundStatus)
                }}</rnd-status-badge>
              </div>
              <p class="refund-copy">
                Pagamento: {{ paymentLabel(order.paymentStatus) }} · Pedido:
                {{ statusLabel(order.status) }}
              </p>

              <div class="refund-financial-summary">
                <div>
                  <span>Pagamento original</span>
                  <strong>{{ format(order.paymentAmountInCents ?? order.totalInCents) }}</strong>
                </div>
                <div>
                  <span>Valor já estornado</span>
                  <strong>{{ format(order.refundAmountInCents ?? 0) }}</strong>
                </div>
                <div>
                  <span>Valor pendente solicitado</span>
                  <strong>{{ format(order.refundRequestedAmountInCents ?? 0) }}</strong>
                </div>
                <div>
                  <span>Saldo restante</span>
                  <strong>
                    {{
                      format(
                        (order.paymentAmountInCents ?? order.totalInCents) -
                          (order.refundAmountInCents ?? 0)
                      )
                    }}
                  </strong>
                </div>
              </div>

              @if (order.refundStatus === 'requested' || order.refundStatus === 'partial') {
                <rnd-button
                  size="compact"
                  [disabled]="!session.can('manage_refunds')"
                  (click)="beginRefund(order)"
                >
                  Iniciar análise
                </rnd-button>
              }
              @if (order.refundStatus === 'processing') {
                <div class="refund-actions">
                  @if (order.refundRequestedAmountInCents) {
                    <rnd-button
                      size="compact"
                      [disabled]="!session.can('manage_refunds')"
                      (click)="completeRefund(order, requestedRefundTotal(order))"
                    >
                      Simular estorno do valor solicitado
                    </rnd-button>
                  }
                  <rnd-button
                    size="compact"
                    [disabled]="!session.can('manage_refunds')"
                    (click)="completeRefund(order, partialAmount(order))"
                  >
                    Simular estorno parcial (50%)
                  </rnd-button>
                  <rnd-button
                    size="compact"
                    variant="secondary"
                    [disabled]="!session.can('manage_refunds')"
                    (click)="
                      completeRefund(order, order.paymentAmountInCents ?? order.totalInCents)
                    "
                  >
                    Simular estorno total
                  </rnd-button>
                </div>
              }
            </article>
          }
        </div>
      } @else {
        <p class="empty-state">Ainda não há solicitações de estorno.</p>
      }
    </section>
  `,
  styleUrl: './cancel-refund-page.scss',
})
export class CancelRefundPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  private readonly notifications = inject(AdminNotificationService);
  protected readonly pendingCancellation = signal('');
  protected readonly feedback = signal('');
  protected readonly format = formatBRL;

  constructor() {
    if (this.session.can('manage_refunds')) {
      void this.notifications.markAsRead(['refunds']).catch((error: unknown) => {
        console.error('Falha ao marcar notificações de estornos como lidas.', error);
      });
    }
  }

  protected readonly awaitingReviewOrders = computed(() =>
    this.service.orders().filter((order) => order.status === 'awaiting_review'),
  );
  protected readonly inOperationOrders = computed(() =>
    this.service.orders().filter((order) => ['confirmed', 'preparing'].includes(order.status)),
  );
  protected readonly readyOrders = computed(() =>
    this.service.orders().filter((order) => order.status === 'ready'),
  );
  protected readonly cancelableOrders = computed(() => [
    ...this.awaitingReviewOrders(),
    ...this.inOperationOrders(),
    ...this.readyOrders(),
  ]);

  protected statusLabel(status: AdminOrder['status']): string {
    return {
      awaiting_review: 'Aguardando conferência',
      confirmed: 'Confirmado',
      preparing: 'Em preparo',
      ready: 'Pronto',
      completed: 'Concluído',
      cancelled: 'Cancelado',
    }[status];
  }

  protected paymentLabel(status: AdminOrder['paymentStatus']): string {
    return {
      processing: 'em processamento',
      inconclusive: 'confirmação inconclusiva',
      approved: 'aprovado',
      declined: 'não aprovado',
      refunded: 'estornado',
    }[status];
  }

  protected refundLabel(status: AdminOrder['refundStatus']): string {
    return {
      none: 'Sem estorno',
      requested: 'Solicitado',
      processing: 'Em processamento',
      partial: 'Parcial',
      refunded: 'Concluído',
    }[status];
  }

  protected refundTone(order: AdminOrder): StatusTone {
    if (order.refundStatus === 'refunded') return 'success';
    if (order.refundStatus === 'requested' || order.refundStatus === 'processing') return 'warning';
    return 'info';
  }

  protected requestCancellationPrompt(order: AdminOrder): void {
    this.pendingCancellation.set(order.id);
  }

  protected async confirmCancellation(order: AdminOrder): Promise<void> {
    try {
      const cancelled = await this.service.cancelOrder(
        order.id,
        this.session.currentRole(),
        'Cancelamento confirmado na operação administrativa',
        this.session.actorName(),
      );
      this.pendingCancellation.set('');
      this.feedback.set(
        cancelled
          ? `${order.id} foi cancelado na demonstração. O estado financeiro segue abaixo.`
          : 'Não foi possível cancelar o pedido com o papel ativo ou neste estado.',
      );
    } catch {
      this.pendingCancellation.set('');
      this.feedback.set('Não foi possível salvar o cancelamento. Tente novamente.');
    }
  }

  protected async beginRefund(order: AdminOrder): Promise<void> {
    try {
      this.feedback.set(
        (await this.service.beginRefund(
          order.id,
          this.session.currentRole(),
          this.session.actorName(),
        ))
          ? `Análise de estorno iniciada para ${order.id}.`
          : 'Não foi possível iniciar a análise deste estorno.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar o início do estorno. Tente novamente.');
    }
  }

  protected async completeRefund(order: AdminOrder, amountInCents: number): Promise<void> {
    try {
      this.feedback.set(
        (await this.service.completeRefund(
          order.id,
          amountInCents,
          this.session.currentRole(),
          this.session.actorName(),
        ))
          ? `Estado do estorno de ${order.id} atualizado na demonstração.`
          : 'O valor precisa ser maior que o já estornado e não ultrapassar o total pago.',
      );
    } catch {
      this.feedback.set('Não foi possível salvar a atualização do estorno. Tente novamente.');
    }
  }

  protected partialAmount(order: AdminOrder): number {
    const alreadyRefunded = order.refundAmountInCents ?? 0;
    const remaining = (order.paymentAmountInCents ?? order.totalInCents) - alreadyRefunded;
    return alreadyRefunded + Math.max(1, Math.floor(remaining / 2));
  }

  protected requestedRefundTotal(order: AdminOrder): number {
    const alreadyRefunded = order.refundAmountInCents ?? 0;
    const paidAmount = order.paymentAmountInCents ?? order.totalInCents;
    return Math.min(paidAmount, alreadyRefunded + (order.refundRequestedAmountInCents ?? 0));
  }
}
