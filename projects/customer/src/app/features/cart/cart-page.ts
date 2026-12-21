import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CartLine,
  MockCartService,
  MockCatalogService,
  MockLocationService,
  MockPromotionService,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndQuantityStepper } from '@raizes/ui';

@Component({
  selector: 'rnd-cart-page',
  imports: [RouterLink, RndAlert, RndButton, RndInput, RndQuantityStepper],
  template: `
    <a class="back-link" routerLink="/cardapio">← Continuar escolhendo</a>
    <div class="page-heading">
      <div>
        <p class="eyebrow">
          SEU PEDIDO · {{ selectedLocation()?.city }}/{{ selectedLocation()?.state }}
        </p>
        <h1>Carrinho</h1>
        <p class="lead">Revise os itens, opções e cupons antes de seguir para o checkout.</p>
      </div>
    </div>

    @if (unavailableLines().length) {
      <rnd-alert tone="danger" class="cart-alert">
        <strong>Itens indisponíveis na unidade {{ selectedLocation()?.name }}.</strong>
        <p>
          Remova os itens indisponíveis abaixo ou <a routerLink="/unidades">troque de unidade</a>
          para continuar.
        </p>
      </rnd-alert>
    }

    @if (cart.lines().length) {
      <div class="cart-layout">
        <section class="cart-list" aria-label="Itens do carrinho">
          @for (line of cart.lines(); track line.key) {
            <article class="cart-item" [class.is-unavailable]="isLineUnavailable(line)">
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
                @if (isLineUnavailable(line)) {
                  <p class="unavailable-tag">Indisponível em {{ selectedLocation()?.name }}</p>
                }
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
                    [min]="0"
                    [max]="99"
                    [label]="line.product.name"
                    [compact]="true"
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

          <div class="coupon-box">
            <label for="coupon-input">Cupom promocional (opcional)</label>
            <div class="coupon-row">
              <rnd-input
                inputId="coupon-input"
                placeholder="Ex.: RAIZES10"
                [value]="couponDraft()"
                (valueChange)="couponDraft.set($event)"
              />
              <rnd-button size="compact" variant="secondary" (click)="applyCoupon()">
                Aplicar
              </rnd-button>
            </div>
            @if (couponFeedback()) {
              <p
                class="coupon-message"
                [class.coupon-message--error]="!appliedPromo().valid"
                role="status"
                aria-live="polite"
              >
                {{ couponFeedback() }}
              </p>
            }
            @if (cart.appliedPromotionCode()) {
              <button type="button" class="clear-coupon" (click)="clearCoupon()">
                Remover cupom {{ cart.appliedPromotionCode() }}
              </button>
            }
          </div>

          <div class="summary-row">
            <span>Subtotal ({{ cart.itemCount() }})</span>
            <strong>{{ format(cart.subtotalInCents()) }}</strong>
          </div>
          @if (appliedPromo().valid && appliedPromo().discountInCents > 0) {
            <div class="summary-row summary-row--discount">
              <span>Desconto ({{ appliedPromo().promotion?.code }})</span>
              <strong>− {{ format(appliedPromo().discountInCents) }}</strong>
            </div>
          }
          <div class="summary-row">
            <span>Entrega e taxas</span><span>Calculado no checkout</span>
          </div>
          <div class="summary-total">
            <span>Total parcial</span>
            <strong>{{ format(netSubtotalInCents()) }}</strong>
          </div>
          <p>Valores demonstrativos nesta sessão local.</p>
          <rnd-button
            size="large"
            [disabled]="unavailableLines().length > 0"
            (click)="continueToCheckout()"
            >Continuar para checkout</rnd-button
          >
        </aside>
      </div>
    } @else {
      <section class="empty-cart">
        <span class="empty-icon" aria-hidden="true">＋</span>
        <h2>Seu carrinho está vazio</h2>
        <p>Escolha itens disponíveis na unidade para montar seu pedido.</p>
        <rnd-button (click)="goToMenu()">Ver cardápio</rnd-button>
      </section>
    }
  `,
  styleUrl: './cart-page.scss',
})
export class CartPage {
  protected readonly cart = inject(MockCartService);
  private readonly catalog = inject(MockCatalogService);
  private readonly locations = inject(MockLocationService);
  private readonly promotions = inject(MockPromotionService);
  private readonly router = inject(Router);
  protected readonly format = formatBRL;

  protected readonly selectedLocation = this.locations.selectedLocation;
  protected readonly couponDraft = signal(this.cart.appliedPromotionCode());
  protected readonly couponFeedback = signal('');

  protected readonly unavailableLines = computed(() =>
    this.cart.unavailableLinesForLocation(this.catalog, this.locations.selectedLocationId()),
  );

  protected readonly appliedPromo = computed(() => {
    const code = this.cart.appliedPromotionCode();
    if (!code) return { valid: false, discountInCents: 0 };
    return this.promotions.evaluate(code, this.cart.lines(), this.locations.selectedLocationId());
  });

  protected readonly netSubtotalInCents = computed(() =>
    Math.max(
      0,
      this.cart.subtotalInCents() -
        (this.appliedPromo().valid ? this.appliedPromo().discountInCents : 0),
    ),
  );

  protected isLineUnavailable(line: CartLine): boolean {
    return this.unavailableLines().some((item) => item.key === line.key);
  }

  protected applyCoupon(): void {
    const evaluation = this.promotions.evaluate(
      this.couponDraft(),
      this.cart.lines(),
      this.locations.selectedLocationId(),
    );
    if (evaluation.valid && evaluation.promotion) {
      this.cart.appliedPromotionCode.set(evaluation.promotion.code);
      this.couponFeedback.set(
        `Cupom ${evaluation.promotion.code} aplicado: desconto de ${this.format(evaluation.discountInCents)}.`,
      );
    } else {
      this.cart.appliedPromotionCode.set('');
      this.couponFeedback.set(evaluation.reason ?? 'Cupom inválido.');
    }
  }

  protected clearCoupon(): void {
    this.cart.appliedPromotionCode.set('');
    this.couponDraft.set('');
    this.couponFeedback.set('');
  }

  protected changeQuantity(line: CartLine, change: number): void {
    this.cart.setQuantity(line.key, line.quantity + change);
  }

  protected remove(line: CartLine): void {
    this.cart.remove(line.key);
  }

  protected continueToCheckout(): void {
    if (this.unavailableLines().length > 0) return;
    void this.router.navigate(['/checkout']);
  }

  protected goToMenu(): void {
    void this.router.navigate(['/cardapio']);
  }
}
