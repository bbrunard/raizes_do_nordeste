import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MockAdminOrderService } from '@raizes/data';
import { RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-overview-page',
  imports: [RouterLink, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">PAINEL OPERACIONAL</p>
        <h1>Visão geral</h1>
        <p class="lead">Acompanhe a conferência dos pedidos e a fila de preparo.</p>
      </div>
      <rnd-status-badge tone="warning">Dados de demonstração</rnd-status-badge>
    </div>
    <div class="demo-notice" role="note">
      Indicadores calculados a partir de pedidos fictícios armazenados apenas nesta sessão.
    </div>
    <section class="metric-grid" aria-label="Resumo da operação">
      <a class="metric-card" routerLink="/pedidos"
        ><span>Aguardando conferência</span><strong>{{ service.waitingForReview().length }}</strong
        ><small>Pagamentos aprovados · demo</small></a
      >
      <a class="metric-card" routerLink="/cozinha"
        ><span>Na fila da cozinha</span><strong>{{ service.kitchenQueue().length }}</strong
        ><small>Pedidos confirmados · demo</small></a
      >
      <a class="metric-card metric-card--warning" routerLink="/pedidos"
        ><span>Pagamento em verificação</span
        ><strong>{{ service.waitingForPayment().length }}</strong
        ><small>Não enviados à cozinha</small></a
      >
    </section>
    <section class="quick-links" aria-labelledby="areas-title">
      <div class="section-heading">
        <p class="eyebrow">ATALHOS DE TRABALHO</p>
        <h2 id="areas-title">Operação e gestão</h2>
      </div>
      <div class="area-grid">
        <a class="area-card" routerLink="/pedidos"
          ><span class="area-card__index">01 · PEDIDOS</span>
          <h3>Conferência</h3>
          <p>Revise os itens pagos e confirme o que segue à cozinha.</p>
          <span class="area-card__link">Abrir pedidos →</span></a
        >
        <a class="area-card" routerLink="/cozinha"
          ><span class="area-card__index">02 · PREPARO</span>
          <h3>Fila da cozinha</h3>
          <p>Avance pedidos confirmados entre preparo, pronto e retirada.</p>
          <span class="area-card__link">Abrir cozinha →</span></a
        >
        <article class="area-card area-card--upcoming">
          <span class="area-card__index">03 · GESTÃO</span>
          <h3>Gestão administrativa</h3>
          <p>
            Gerencie o catálogo, acompanhe alterações e consulte as propostas de permissões e
            auditoria.
          </p>
          <span class="upcoming-label">Áreas administrativas</span>
        </article>
      </div>
    </section>
  `,
  styleUrl: './overview-page.scss',
})
export class OverviewPage {
  protected readonly service = inject(MockAdminOrderService);
}
