import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CartLine, MockCartService, formatBRL } from '@raizes/data';
import { RndButton, RndQuantityStepper } from '@raizes/ui';

@Component({
  selector: 'rnd-cart-page',
  imports: [RouterLink, RndButton, RndQuantityStepper],
  template: `
    <a class="back-link" routerLink="/cardapio">← Continuar escolhendo</a>
    <div class="page-heading">
      <div>
        <p class="eyebrow">SEU PEDIDO</p>
        <h1>Carrinho</h1>
        <p class="lead">Revise os itens e as opções escolhidas.</p>
      </div>
    </div>
    <div class="demo-notice" role="note">
      <strong>Pedido de demonstração.</strong> Nada será enviado à cozinha nem cobrado.
    </div>
    @if (cart.lines().length) {
      <div class="cart-layout">
        <section class="cart-list" aria-label="Itens do carrinho">
          @for (line of cart.lines(); track line.key) {
            <article class="cart-item">
              <div
                class="item-art"
                [class.item-art--has-image]="line.product.imageUrl"
                aria-hidden="true"
              >
                @if (line.product.imageUrl) {
                  <img [src]="line.product.imageUrl" alt="" loading="lazy" />
                } @else {
                  <span>RN</span>
                }
              </div>
              <div class="item-detail">
                <div class="item-heading">
                  <h2>{{ line.product.name }}</h2>
                  <strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
                </div>
                @if (line.selectedOptions.length) {
                  <ul class="selected-options">
                    @for (option of line.selectedOptions; track option.groupId + option.optionId) {
                      <li>{{ option.groupName }}: {{ option.optionName }}</li>
                    }
                  </ul>
                }
                @if (line.note) {
                  <p class="item-note">Observação: {{ line.note }}</p>
                }
                <div class="item-actions">
                  <rnd-quantity-stepper
                    [quantity]="line.quantity"
                    [label]="line.product.name"
                    (change)="changeQuantity(line, $event)"
                  />
                  <button class="remove-button" type="button" (click)="remove(line)">
                    Remover
                  </button>
                </div>
              </div>
            </article>
          }
        </section>
        <aside class="summary-card" aria-labelledby="summary-title">
          <h2 id="summary-title">Resumo do pedido</h2>
          <div class="summary-row">
            <span>Itens ({{ cart.itemCount() }})</span
            ><strong>{{ format(cart.subtotalInCents()) }}</strong>
          </div>
          <div class="summary-row"><span>Entrega e taxas</span><span>A calcular</span></div>
          <div class="summary-total">
            <span>Subtotal</span><strong>{{ format(cart.subtotalInCents()) }}</strong>
          </div>
          <p>O total final será informado antes da confirmação. Valores aqui são fictícios.</p>
          <rnd-button size="large" (click)="continueToCheckout()"
            >Continuar para checkout</rnd-button
          >
        </aside>
      </div>
    } @else {
      <section class="empty-cart">
        <span class="empty-icon" aria-hidden="true">＋</span>
        <h2>Seu carrinho está vazio</h2>
        <p>Escolha algo do cardápio para montar seu pedido.</p>
        <rnd-button (click)="goToMenu()">Ver cardápio</rnd-button>
      </section>
    }
  `,
  styleUrl: './cart-page.scss',
})
export class CartPage {
  protected readonly cart = inject(MockCartService);
  private readonly router = inject(Router);
  protected format = formatBRL;

  protected changeQuantity(line: CartLine, change: number): void {
    this.cart.setQuantity(line.key, line.quantity + change);
  }

  protected remove(line: CartLine): void {
    this.cart.remove(line.key);
  }

  protected continueToCheckout(): void {
    void this.router.navigate(['/checkout']);
  }

  protected goToMenu(): void {
    void this.router.navigate(['/cardapio']);
  }
}
