import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MockCartService, MockCatalogService, Product, formatBRL } from '@raizes/data';
import { RndButton, RndInput, RndProductCard, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-menu-page',
  imports: [RndButton, RndInput, RndProductCard, RndStatusBadge],
  template: `
    <div class="menu-heading">
      <div>
        <p class="eyebrow">CARDÁPIO</p>
        <h1>Escolha algo gostoso</h1>
        <p class="lead">Explore os itens e monte seu pedido.</p>
      </div>
      <rnd-status-badge tone="warning">Cardápio demonstrativo</rnd-status-badge>
    </div>
    <div class="demo-notice" role="note">
      <strong>Ambiente de demonstração.</strong> Produtos, preços e disponibilidade são fictícios e
      não representam uma unidade real.
    </div>
    <div class="menu-layout">
      <aside class="category-rail" aria-label="Categorias do cardápio">
        <h2>Categorias</h2>
        <div class="category-list">
          @for (category of categories(); track category) {
            <button
              type="button"
              [class.is-active]="activeCategory() === category"
              [attr.aria-pressed]="activeCategory() === category"
              (click)="activeCategory.set(category)"
            >
              {{ category }}
            </button>
          }
        </div>
      </aside>
      <section class="menu-results" aria-labelledby="results-title">
        <div class="search-row">
          <label for="product-search">Buscar no cardápio</label>
          <rnd-input
            inputId="product-search"
            type="search"
            placeholder="Ex.: cuscuz, bebida..."
            [value]="searchTerm()"
            (input)="updateSearch($event)"
          />
          <span class="result-count"
            >{{ visibleProducts().length }}
            {{ visibleProducts().length === 1 ? 'item' : 'itens' }}</span
          >
        </div>
        <h2 id="results-title" class="visually-hidden">Produtos</h2>
        @if (feedback()) {
          <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
        }
        @if (visibleProducts().length) {
          <div class="product-grid">
            @for (product of visibleProducts(); track product.id) {
              <rnd-product-card
                [title]="product.name"
                [category]="product.category"
                [description]="product.description"
                [imageUrl]="product.imageUrl ?? ''"
                [priceLabel]="priceLabel(product)"
                [availabilityLabel]="availabilityLabel(product)"
                [availabilityTone]="availabilityTone(product)"
                [detailsHref]="product.modifierGroups?.length ? '/produtos/' + product.id : ''"
                [actionLabel]="product.modifierGroups?.length ? 'Personalizar' : 'Adicionar'"
                [canAdd]="product.availability === 'available'"
                (add)="addProduct(product)"
              />
            }
          </div>
        } @else {
          <div class="empty-results">
            <h2>Nenhum produto encontrado</h2>
            <p>Tente outro termo ou escolha uma categoria diferente.</p>
            <rnd-button variant="secondary" (click)="clearFilters()">Limpar busca</rnd-button>
          </div>
        }
      </section>
      <aside class="order-summary" aria-labelledby="order-title">
        <div class="order-summary__heading">
          <h2 id="order-title">Seu pedido</h2>
          <span>{{ cart.itemCount() }}</span>
        </div>
        @if (cart.lines().length) {
          <ul class="mini-cart">
            @for (line of cart.lines(); track line.key) {
              <li>
                <span>{{ line.quantity }} × {{ line.product.name }}</span
                ><strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
              </li>
            }
          </ul>
          <div class="summary-total">
            <span>Subtotal</span><strong>{{ format(cart.subtotalInCents()) }}</strong>
          </div>
          <p class="summary-caption">
            Entrega e taxas, se aplicáveis, serão informadas antes da confirmação.
          </p>
          <rnd-button [disabled]="!cart.itemCount()" (click)="goToCart()"
            >Revisar carrinho</rnd-button
          >
        } @else {
          <div class="empty-cart">
            <span class="empty-cart__icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M5 8h14l1 13H4L5 8Z" />
                <path d="M9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
            </span>
            <p>Seu carrinho está vazio.</p>
            <span>Adicione itens do cardápio para começar.</span>
          </div>
        }
      </aside>
    </div>
  `,
  styleUrl: './menu-page.scss',
})
export class MenuPage {
  protected readonly cart = inject(MockCartService);
  private readonly catalog = inject(MockCatalogService);
  private readonly router = inject(Router);
  protected readonly activeCategory = signal('Todos');
  protected readonly searchTerm = signal('');
  protected readonly feedback = signal('');
  protected readonly categories = computed(() => [
    'Todos',
    ...new Set(this.catalog.products().map((product) => product.category)),
  ]);
  protected readonly visibleProducts = computed(() => {
    const matches = this.catalog.search(this.searchTerm());
    return this.activeCategory() === 'Todos'
      ? matches
      : matches.filter((product) => product.category === this.activeCategory());
  });

  protected updateSearch(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.activeCategory.set('Todos');
  }

  protected priceLabel(product: Product): string {
    return product.priceInCents === undefined
      ? 'Preço a confirmar'
      : formatBRL(product.priceInCents);
  }

  protected availabilityLabel(product: Product): string {
    if (product.availability === 'available') return 'Disponível · demo';
    if (product.availability === 'unavailable') return 'Indisponível';
    return 'Consulte a unidade';
  }

  protected availabilityTone(product: Product): 'neutral' | 'success' | 'warning' {
    if (product.availability === 'available') return 'success';
    return product.availability === 'unavailable' ? 'neutral' : 'warning';
  }

  protected addProduct(product: Product): void {
    if (product.modifierGroups?.length) {
      void this.router.navigate(['/produtos', product.id]);
      return;
    }
    this.cart.add(product);
    this.feedback.set(`${product.name} adicionado ao carrinho.`);
  }

  protected goToCart(): void {
    void this.router.navigate(['/carrinho']);
  }

  protected format = formatBRL;
}
