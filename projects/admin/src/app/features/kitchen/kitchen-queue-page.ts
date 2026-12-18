import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AdminOrder,
  MockAdminOrderService,
  MockAdminSessionService,
  OrderStatus,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';
import { AdminNotificationService } from '../../admin-notification.service';

interface KitchenColumn {
  readonly status: 'confirmed' | 'preparing' | 'ready';
  readonly title: string;
}

@Component({
  selector: 'rnd-kitchen-queue-page',
  imports: [RouterLink, RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">OPERAÇÃO · COZINHA</p>
        <h1>Fila de preparo</h1>
        <p class="lead">Pedidos confirmados pela equipe, organizados por etapa.</p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Fila local de exemplo.</strong> Pedidos só aparecem aqui depois da conferência e da
      aprovação do pagamento.
    </rnd-alert>

    <div class="queue-summary">
      <span>{{ service.kitchenQueue().length }} pedidos na fila</span>
      @if (session.can('view_orders')) {
        <a routerLink="/pedidos">Conferir novos pedidos <span aria-hidden="true">→</span></a>
      }
    </div>
    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }
    <div class="kitchen-board">
      @for (column of columns; track column.status) {
        <section
          class="kitchen-column"
          [class.kitchen-column--confirmed]="column.status === 'confirmed'"
          [class.kitchen-column--preparing]="column.status === 'preparing'"
          [class.kitchen-column--ready]="column.status === 'ready'"
          [attr.aria-labelledby]="'column-' + column.status"
        >
          <header>
            <h2 [id]="'column-' + column.status">{{ column.title }}</h2>
            <span>{{ ordersFor(column.status).length }}</span>
          </header>
          @if (ordersFor(column.status).length) {
            <div class="column-orders">
              @for (order of ordersFor(column.status); track order.id) {
                <article class="kitchen-order">
                  <div class="kitchen-order__heading">
                    <div>
                      <span class="order-id">{{ order.id }}</span>
                      <h3>{{ order.customerName }}</h3>
                    </div>
                    <rnd-status-badge [tone]="paymentTone(order.paymentStatus)">{{
                      paymentLabel(order.paymentStatus)
                    }}</rnd-status-badge>
                  </div>
                  <p class="time-label">{{ dateLabel(order.createdAt) }}</p>
                  <ul>
                    @for (item of order.items ?? []; track item.key) {
                      <li>
                        <strong>{{ item.quantity }}×</strong> {{ item.product.name }}
                        @if (item.selectedOptions.length) {
                          <small>{{ optionSummary(item) }}</small>
                        }
                        @if (item.note) {
                          <small>Observação: {{ item.note }}</small>
                        }
                      </li>
                    }
                  </ul>
                  <p class="order-total">
                    Total demonstrativo <strong>{{ format(order.totalInCents) }}</strong>
                  </p>
                  <rnd-button
                    size="compact"
                    [disabled]="order.status === 'ready' || !session.can('advance_kitchen')"
                    (click)="advance(order)"
                  >
                    {{ actionLabel(order.status) }}
                  </rnd-button>
                </article>
              }
            </div>
          } @else {
            <p class="column-empty">Nenhum pedido nesta etapa.</p>
          }
        </section>
      }
    </div>
    <p class="workflow-note">
      Pedidos aguardando pagamento ou conferência não aparecem no quadro da cozinha.
    </p>
  `,
  styleUrl: './kitchen-queue-page.scss',
})
export class KitchenQueuePage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  private readonly notifications = inject(AdminNotificationService);
  private readonly feedbackText = signal('');
  protected readonly feedback = computed(() => this.feedbackText());
  protected readonly columns: readonly KitchenColumn[] = [
    { status: 'confirmed', title: 'Confirmados' },
    { status: 'preparing', title: 'Em preparo' },
    { status: 'ready', title: 'Prontos' },
  ];
  protected readonly format = formatBRL;

  constructor() {
    if (this.session.can('advance_kitchen')) {
      void this.notifications.markAsRead(['kitchen']).catch((error: unknown) => {
        console.error('Falha ao marcar notificações da cozinha como lidas.', error);
      });
    }
  }

  protected optionSummary(item: NonNullable<AdminOrder['items']>[number]): string {
    return item.selectedOptions.map((option) => option.optionName).join(', ');
  }

  protected ordersFor(status: KitchenColumn['status']): readonly AdminOrder[] {
    return this.service.kitchenQueue().filter((order) => order.status === status);
  }

  protected actionLabel(status: OrderStatus): string {
    switch (status) {
      case 'confirmed':
        return 'Iniciar preparo';
      case 'preparing':
        return 'Marcar como pronto';
      case 'ready':
        return 'Aguardando retirada (Atendente)';
      default:
        return 'Avançar';
    }
  }

  protected paymentLabel(status: AdminOrder['paymentStatus']): string {
    return status === 'approved' ? 'Pagamento aprovado' : 'Pagamento não confirmado';
  }

  protected paymentTone(status: AdminOrder['paymentStatus']): StatusTone {
    return status === 'approved' ? 'success' : 'warning';
  }

  protected dateLabel(value: string): string {
    return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(
      new Date(value),
    );
  }

  protected async advance(order: AdminOrder): Promise<void> {
    if (order.status === 'ready') {
      this.feedbackText.set(
        `${order.id}: preparo concluído. Aguardando confirmação da retirada pelo atendente.`,
      );
      return;
    }

    try {
      const advanced = await this.service.advanceKitchen(
        order.id,
        this.session.currentRole(),
        this.session.actorName(),
      );
      this.feedbackText.set(
        advanced ? `${order.id}: etapa atualizada.` : 'Não foi possível avançar este pedido.',
      );
    } catch {
      this.feedbackText.set('Não foi possível salvar a etapa da cozinha. Tente novamente.');
    }
  }
}
