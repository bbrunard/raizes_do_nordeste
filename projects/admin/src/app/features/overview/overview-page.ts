
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MockAdminOrderService,
  MockAdminSessionService,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndStatusBadge } from '@raizes/ui';
import { AdminNotificationService } from '../../admin-notification.service';

@Component({
  selector: 'rnd-overview-page',
  imports: [RouterLink, RndAlert, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">
          PAINEL OPERACIONAL · {{ session.currentProfile().label }}
        </p>
        <h1>Visão geral</h1>
        <p class="lead">
          Indicadores operacionais e atalhos.
        </p>
      </div>

      <rnd-status-badge tone="warning">
        Dados de demonstração
      </rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      Indicadores calculados a partir de pedidos fictícios armazenados
      localmente neste navegador. Os dados não representam transações reais.
    </rnd-alert>

    <section class="metric-grid" aria-label="Resumo da operação">

      @if (session.can('view_orders')) {
        <a class="metric-card" routerLink="/pedidos">
          <span class="metric-card__heading">
            Aguardando conferência
            @if (notificationCounts().order_review > 0) {
              <span class="notification-badge" aria-label="Novas solicitações">
                {{ notificationCounts().order_review }}
              </span>
            }
          </span>
          <strong>{{ service.waitingForReview().length }}</strong>
          <small>Pagamentos aprovados · demo</small>
        </a>

        <a class="metric-card metric-card--warning" routerLink="/pedidos">
          <span class="metric-card__heading">
            Pagamento em verificação
            @if (notificationCounts().payment_verification > 0) {
              <span class="notification-badge" aria-label="Novas solicitações">
                {{ notificationCounts().payment_verification }}
              </span>
            }
          </span>
          <strong>{{ service.waitingForPayment().length }}</strong>
          <small>Não enviados à cozinha</small>
        </a>

        <article class="metric-card">
          <span>Concluídos</span>
          <strong>{{ completedCount() }}</strong>
          <small>Retiradas confirmadas na demonstração</small>
        </article>
      }

      @if (session.can('advance_kitchen')) {
        <a class="metric-card" routerLink="/cozinha">
          <span class="metric-card__heading">
            Na fila da cozinha
            @if (notificationCounts().kitchen > 0) {
              <span class="notification-badge" aria-label="Novas solicitações">
                {{ notificationCounts().kitchen }}
              </span>
            }
          </span>
          <strong>{{ service.kitchenQueue().length }}</strong>
          <small>Pedidos confirmados · demo</small>
        </a>
      }

      @if (session.can('manage_refunds')) {
        <a class="metric-card" routerLink="/financeiro/estornos">
          <span class="metric-card__heading">
            Estornos abertos
            @if (notificationCounts().refunds > 0) {
              <span class="notification-badge" aria-label="Novas solicitações">
                {{ notificationCounts().refunds }}
              </span>
            }
          </span>
          <strong>{{ openRefundsCount() }}</strong>
          <small>Solicitações e análises financeiras</small>
        </a>
      }

      @if (session.can('view_revenue')) {
        <article class="metric-card">
          <span>Receita demonstrativa</span>
          <strong>{{ format(approvedRevenueInCents()) }}</strong>
          <small>Valores recebidos menos estornos registrados</small>
        </article>
      }

    </section>

    <section class="quick-links" aria-labelledby="areas-title">
      <div class="section-heading">
        <p class="eyebrow">ATALHOS DE TRABALHO</p>
        <h2 id="areas-title">Operação e gestão</h2>
      </div>

      <div class="area-grid">

        @if (session.can('view_orders')) {
          <a class="area-card" routerLink="/pedidos">
            <span class="area-card__index">01 · PEDIDOS</span>
            <h3>Conferência e retirada</h3>
            <p>
              Revise os itens pagos, confirme envio à cozinha e registre retiradas.
            </p>
            <span class="area-card__link">Abrir pedidos →</span>
          </a>
        }

        @if (session.can('advance_kitchen')) {
          <a class="area-card" routerLink="/cozinha">
            <span class="area-card__index">02 · PREPARO</span>
            <h3>Fila da cozinha</h3>
            <p>Avance pedidos confirmados entre preparo e pronto.</p>
            <span class="area-card__link">Abrir cozinha →</span>
          </a>
        }

        @if (session.can('manage_substitutions')) {
          <a class="area-card" routerLink="/substituicoes">
            <span class="area-card__index">
              03 · EXCEÇÕES
              @if (notificationCounts().substitutions > 0) {
                <span class="notification-badge" aria-label="Novas solicitações">
                  {{ notificationCounts().substitutions }}
                </span>
              }
            </span>
            <h3>Substituições</h3>
            <p>
              Gerencie solicitações de substituição de produtos nos pedidos.
            </p>
            <span class="area-card__link">Abrir substituições →</span>
          </a>
        }

        @if (session.can('manage_catalog')) {
          <a class="area-card" routerLink="/catalogo">
            <span class="area-card__index">04 · CATÁLOGO</span>
            <h3>Catálogo por unidade</h3>
            <p>
              Ajuste disponibilidade por unidade ou cadastre novos produtos.
            </p>
            <span class="area-card__link">Abrir catálogo →</span>
          </a>
        }

        @if (session.can('view_audit')) {
          <a class="area-card" routerLink="/auditoria">
            <span class="area-card__index">05 · AUDITORIA</span>
            <h3>Relatório de ações</h3>
            <p>
              Consulte responsável, data/horário, operação e contexto das ações.
            </p>
            <span class="area-card__link">Abrir auditoria →</span>
          </a>
        }

        @if (session.can('manage_users')) {
          <a class="area-card" routerLink="/usuarios">
            <span class="area-card__index">06 · ACESSOS</span>
            <h3>Papéis e permissões</h3>
            <p>
              Veja a matriz de separação entre Atendente, Cozinha, Gerente e Rede.
            </p>
            <span class="area-card__link">Abrir permissões →</span>
          </a>
        }

        @if (session.can('manage_locations')) {
          <a class="area-card" routerLink="/unidades">
            <span class="area-card__index">07 · UNIDADES</span>
            <h3>Gestão de unidades</h3>
            <p>Consulte e gerencie as unidades da rede.</p>
            <span class="area-card__link">Abrir unidades →</span>
          </a>
        }

        @if (session.can('manage_refunds')) {
          <a class="area-card" routerLink="/financeiro/estornos">
            <span class="area-card__index">08 · FINANCEIRO</span>
            <h3>Cancelamentos e estornos</h3>
            <p>
              Consulte solicitações e acompanhe os processos de estorno.
            </p>
            <span class="area-card__link">Abrir financeiro →</span>
          </a>
        }

      </div>
    </section>
  `,
  styleUrl: './overview-page.scss',
})
export class OverviewPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  private readonly notifications = inject(AdminNotificationService);
  protected readonly notificationCounts = this.notifications.unreadCounts;
  protected readonly format = formatBRL;

  protected readonly completedCount = computed(
    () =>
      this.service
        .orders()
        .filter((order) => order.status === 'completed').length,
  );

  protected readonly openRefundsCount = computed(
    () =>
      this.service
        .refundOrders()
        .filter((order) =>
          ['requested', 'processing', 'partial'].includes(order.refundStatus),
        ).length,
  );

  protected readonly approvedRevenueInCents = computed(() =>
    this.service
      .orders()
      .filter(
        (order) =>
          order.paymentStatus === 'approved' &&
          order.status !== 'cancelled',
      )
      .reduce((sum, order) => {
        const paidAmount =
          order.paymentAmountInCents ?? order.totalInCents;
        const refundedAmount = order.refundAmountInCents ?? 0;

        return sum + Math.max(0, paidAmount - refundedAmount);
      }, 0),
  );
}
