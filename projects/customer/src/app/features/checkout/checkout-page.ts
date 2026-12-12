import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MockCartService, formatBRL } from '@raizes/data';
import { RndAlert, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-checkout-page',
  imports: [RouterLink, RndAlert, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">FINALIZAR PEDIDO</p>
        <h1>Checkout</h1>
        <p class="lead">Revise sua sacola antes de continuar.</p>
      </div>
      <rnd-status-badge tone="warning">Pagamento indisponível</rnd-status-badge>
    </div>

    @if (cart.lines().length) {
      <div class="checkout-layout">
        <section class="checkout-unavailable" aria-labelledby="checkout-unavailable-title">
          <p class="eyebrow">PEDIDO NÃO ENVIADO</p>
          <h2 id="checkout-unavailable-title">A finalização ainda não está disponível</h2>
          <p>
            Estamos preparando a conexão segura com o sistema de pedidos. Nenhum dado pessoal
            será solicitado, nenhum pedido será enviado e nenhuma cobrança será feita nesta etapa.
          </p>
          <rnd-alert tone="warning">
            O catálogo e os valores ainda são demonstrativos. A finalização será habilitada quando
            o backend e um provedor de pagamento estiverem configurados.
          </rnd-alert>
          <div class="checkout-actions">
            <a class="checkout-action checkout-action--primary" routerLink="/carrinho">Revisar sacola</a>
            <a class="checkout-action checkout-action--secondary" routerLink="/cardapio">Voltar ao cardápio</a>
          </div>
        </section>

        <aside class="checkout-summary" aria-labelledby="summary-heading">
          <h2 id="summary-heading">Resumo demonstrativo</h2>
          <ul>
            @for (line of cart.lines(); track line.key) {
              <li>
                <span>{{ line.quantity }} × {{ line.product.name }}</span>
                <strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
              </li>
            }
          </ul>
          <p class="summary-total">
            <span>Subtotal estimado</span>
            <strong>{{ format(cart.subtotalInCents()) }}</strong>
          </p>
          <p class="summary-note">Total, entrega e disponibilidade precisam ser confirmados pela unidade.</p>
        </aside>
      </div>
    } @else {
      <section class="empty-state" aria-labelledby="empty-cart-title">
        <h2 id="empty-cart-title">Sua sacola está vazia</h2>
        <p>Adicione produtos ao pedido antes de revisar a finalização.</p>
        <a class="checkout-action checkout-action--primary" routerLink="/cardapio">Explorar cardápio</a>
      </section>
    }
  `,
  styleUrl: './checkout-page.scss',
})
export class CheckoutPage {
  protected readonly cart = inject(MockCartService);
  protected readonly format = formatBRL;
}
