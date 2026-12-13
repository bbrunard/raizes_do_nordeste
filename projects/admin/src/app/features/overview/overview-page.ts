import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MockAdminOrderService,
  MockAdminSessionService,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-overview-page',
  imports: [RouterLink, RndAlert, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">PAINEL OPERACIONAL · {{ session.currentProfile().label }}</p>
        <h1>Visão geral</h1>
        <p class="lead">Indicadores operacionais e atalhos conforme o perfil ativo.</p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      Indicadores calculados a partir de pedidos fictícios armazenados apenas nesta sessão.
    </rnd-alert>

    <section class="metric-grid" aria-label="Resumo da operação">
      <a class="metric-card" routerLink="/pedidos">
        <span>Aguardando conferência</span>
        <strong>{{ service.waitingForReview().length }}</strong>
        <small>Pagamentos aprovados · demo</small>
      </a>
      <a class="metric-card" routerLink="/cozinha">
        <span>Na fila da cozinha</span>
        <strong>{{ service.kitchenQueue().length }}</strong>
        <small>Pedidos confirmados · demo</small>
      </a>
      <a class="metric-card metric-card--warning" routerLink="/pedidos">
        <span>Pagamento em verificação</span>
        <strong>{{ service.waitingForPayment().length }}</strong>
        <small>Não enviados à cozinha</small>
      </a>
      <article class="metric-card">
        <span>Concluídos</span>
        <strong>{{ completedCount() }}</strong>
        <small>Retiradas confirmadas na sessão</small>
      </article>
      <a class="metric-card" routerLink="/financeiro/estornos">
        <span>Estornos abertos</span>
        <strong>{{ openRefundsCount() }}</strong>
        <small>Solicitações/análises financeiras</small>
      </a>
      <article class="metric-card">
        <span>Receita demonstrativa</span>
        <strong>{{ format(approvedRevenueInCents()) }}</strong>
        <small>Pedidos com pagamento aprovado</small>
      </article>
    </section>

    <section class="quick-links" aria-labelledby="areas-title">
      <div class="section-heading">
        <p class="eyebrow">ATALHOS DE TRABALHO</p>
        <h2 id="areas-title">Operação e gestão</h2>
      </div>
      <div class="area-grid">
        <a class="area-card" routerLink="/pedidos">
          <span class="area-card__index">01 · PEDIDOS</span>
          <h3>Conferência e retirada</h3>
          <p>Revise os itens pagos, confirme envio à cozinha e registre retiradas.</p>
          <span class="area-card__link">Abrir pedidos →</span>
        </a>
        <a class="area-card" routerLink="/cozinha">
          <span class="area-card__index">02 · PREPARO</span>
          <h3>Fila da cozinha</h3>
          <p>Avance pedidos confirmados entre preparo e pronto.</p>
          <span class="area-card__link">Abrir cozinha →</span>
        </a>
        <a class="area-card" routerLink="/substituicoes">
          <span class="area-card__index">03 · EXCEÇÕES</span>
          <h3>Substituições e estornos</h3>
          <p>Gerencie substituições com autorização e acompanhe reembolsos.</p>
          <span class="area-card__link">Abrir substituições →</span>
        </a>
        <a class="area-card" routerLink="/catalogo">
          <span class="area-card__index">04 · CATÁLOGO</span>
          <h3>Catálogo por unidade</h3>
          <p>Ajuste disponibilidade por unidade ou cadastre novos produtos.</p>
          <span class="area-card__link">Abrir catálogo →</span>
        </a>
        <a class="area-card" routerLink="/auditoria">
          <span class="area-card__index">05 · AUDITORIA</span>
          <h3>Relatório de ações</h3>
          <p>Consulte responsável, data/horário, operação e contexto das ações.</p>
          <span class="area-card__link">Abrir auditoria →</span>
        </a>
        <a class="area-card" routerLink="/usuarios">
          <span class="area-card__index">06 · ACESSOS</span>
          <h3>Papéis e permissões</h3>
          <p>Veja a matriz de separação entre Atendente, Cozinha, Gerente e Rede.</p>
          <span class="area-card__link">Abrir permissões →</span>
        </a>
      </div>
    </section>
  `,
  styleUrl: './overview-page.scss',
})
export class OverviewPage {
  protected readonly service = inject(MockAdminOrderService);
  protected readonly session = inject(MockAdminSessionService);
  protected readonly format = formatBRL;

  protected readonly completedCount = computed(
    () => this.service.orders().filter((order) => order.status === 'completed').length,
  );
  protected readonly openRefundsCount = computed(
    () =>
      this.service
        .refundOrders()
        .filter((order) => ['requested', 'processing', 'partial'].includes(order.refundStatus))
        .length,
  );
  protected readonly approvedRevenueInCents = computed(() =>
    this.service
      .orders()
      .filter((order) => order.paymentStatus === 'approved' && order.status !== 'cancelled')
      .reduce((sum, order) => sum + order.totalInCents, 0),
  );
}
