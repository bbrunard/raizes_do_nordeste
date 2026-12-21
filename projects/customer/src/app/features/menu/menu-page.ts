import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  MockCartService,
  MockCatalogService,
  MockCustomerAuthService,
  MockLocationService,
  MockPromotionService,
  Product,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndProductCard, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-menu-page',
  imports: [RouterLink, RndAlert, RndButton, RndInput, RndProductCard, RndStatusBadge],
  template: `
    <div class="menu-heading">
      <div>
        <p class="eyebrow">CARDÁPIO</p>
        <h1>Escolha algo gostoso</h1>
        <p class="lead">Explore os itens disponíveis na unidade selecionada e monte seu pedido.</p>
      </div>
      <rnd-status-badge tone="warning">Cardápio demonstrativo</rnd-status-badge>
    </div>

    <div class="unit-banner" aria-label="Unidade ativa no cardápio">
      @if (selectedLocation(); as unit) {
        <div>
          <span class="unit-banner__eyebrow">UNIDADE SELECIONADA</span>
          <strong>{{ unit.name }}</strong>
          <small>
            {{ unit.city }}/{{ unit.state }} ·
            {{
              unit.deliveryAvailable
                ? 'Retirada e entrega demonstrativa'
                : 'Somente retirada na unidade'
            }}
          </small>
        </div>
        <a class="unit-banner__switch" routerLink="/unidades">Trocar unidade</a>
      }
    </div>

    @if (activePromotions().length) {
  <section class="promo-strip" aria-label="Promoções vigentes">
    <button
      class="promo-strip__toggle"
      type="button"
      [attr.aria-expanded]="promotionsExpanded()"
      (click)="promotionsExpanded.update((expanded) => !expanded)"
    >

      <span class="promo-strip__toggle-content">
        <strong>Ofertas e cupons</strong>
        <small>
          {{ activePromotions().length }}
          {{ activePromotions().length === 1 ? 'oferta disponível' : 'ofertas disponíveis' }}
        </small>
      </span>

      <span class="promo-strip__toggle-action">
        {{ promotionsExpanded() ? 'Ocultar' : 'Ver ofertas' }}
      </span>
    </button>

    @if (promotionsExpanded()) {
      <div class="promo-grid">
        @for (promo of activePromotions(); track promo.id) {
          <article class="promo-card">
            <span class="promo-code">{{ promo.code }}</span>
            <strong>{{ promo.title }}</strong>
            <p>{{ promo.description }}</p>
            <small>Válido até {{ promoDate(promo.validUntil) }}</small>
          </article>
        }
      </div>
    }
  </section>
}

    <div class="menu-layout" [class.menu-layout--visitor]="!auth.isAuthenticated()">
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

        @if (isLoading()) {
          <div class="state-box" role="status" aria-live="polite">
            <p>Carregando cardápio da unidade...</p>
          </div>
        } @else if (loadError()) {
          <rnd-alert tone="danger">
            <strong>Não foi possível carregar os itens desta unidade.</strong>
            <p>{{ loadError() }}</p>
            <rnd-button variant="secondary" size="compact" (click)="retryLoad()">
              Tentar novamente
            </rnd-button>
          </rnd-alert>
        } @else if (visibleProducts().length) {
          <div class="product-grid">
            @for (product of visibleProducts(); track product.id) {
              <rnd-product-card
                [title]="product.name"
                [category]="product.category"
                [description]="product.description"
                [imageUrl]="product.imageUrl ?? ''"
                [imageAlt]="product.name + ' · ' + product.category"
                [priceLabel]="priceLabel(product)"
                [availabilityLabel]="availabilityLabel(product)"
                [availabilityTone]="availabilityTone(product)"
                [detailsHref]="'/produtos/' + product.id"
                [actionLabel]="
                  product.availability !== 'available'
                    ? 'Ver detalhes'
                    : product.modifierGroups?.length
                      ? 'Personalizar'
                      : 'Ver / Adicionar'
                "
                [canAdd]="product.availability === 'available'"
                (add)="addProduct(product)"
              />
            }
          </div>
          @if (!hasDirectAddButtons()) {
            <div class="quick-add-note">
              <p>
                Dica: clique em <strong>Ver / Adicionar</strong> ou
                <strong>Personalizar</strong> para consultar detalhes completos e foto de cada item.
              </p>
            </div>
          }
        } @else {
          <div class="empty-results">
            <h2>Nenhum produto encontrado</h2>
            <p>Tente outro termo ou escolha uma categoria diferente.</p>
            <rnd-button variant="secondary" (click)="clearFilters()">Limpar busca</rnd-button>
          </div>
        }
      </section>
      @if (auth.isAuthenticated()) {
        <aside class="order-summary" aria-labelledby="order-title">
          <div class="order-summary__heading">
            <h2 id="order-title">Sua sacola</h2>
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
              Entrega, cupons e taxas, se aplicáveis, são detalhados na sacola e no checkout.
            </p>
            <rnd-button [disabled]="!cart.itemCount()" (click)="goToCart()"
              >Revisar sacola</rnd-button
            >
          } @else {
            <div class="empty-cart">
              <p>Sua sacola está vazia.</p>
              <span>Adicione itens disponíveis da unidade para começar.</span>
            </div>
          }
        </aside>
      }
    </div>
  `,
  styleUrl: './menu-page.scss',
})
export class MenuPage {
  protected readonly cart = inject(MockCartService);
  protected readonly auth = inject(MockCustomerAuthService);
  private readonly catalog = inject(MockCatalogService);
  private readonly locations = inject(MockLocationService);
  private readonly promotions = inject(MockPromotionService);
  private readonly router = inject(Router);

  protected readonly activeCategory = signal('Todos');
  protected readonly searchTerm = signal('');
  protected readonly feedback = signal('');
  protected readonly isLoading = signal(false);
  protected readonly loadError = signal('');
  protected readonly promotionsExpanded = signal(false);

  protected readonly selectedLocation = this.locations.selectedLocation;
  protected readonly activePromotions = computed(() => this.promotions.activePromotions());
  protected readonly locationProducts = computed(() =>
    this.catalog.forLocation(this.locations.selectedLocationId()),
  );
  protected readonly categories = computed(() => [
    'Todos',
    ...new Set(this.locationProducts().map((product) => product.category)),
  ]);
  protected readonly visibleProducts = computed(() => {
    const matches = this.catalog.search(this.searchTerm(), this.locations.selectedLocationId());
    return this.activeCategory() === 'Todos'
      ? matches
      : matches.filter((product) => product.category === this.activeCategory());
  });

  protected hasDirectAddButtons(): boolean {
    return false;
  }

  protected updateSearch(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.activeCategory.set('Todos');
  }

  protected retryLoad(): void {
    this.loadError.set('');
    this.isLoading.set(false);
  }

  protected priceLabel(product: Product): string {
    return product.priceInCents === undefined
      ? 'Preço a confirmar'
      : formatBRL(product.priceInCents);
  }

  protected availabilityLabel(product: Product): string {
    if (product.availability === 'available') return 'Disponível na unidade';
    if (product.availability === 'unavailable') return 'Indisponível nesta unidade';
    return 'Consulte a unidade';
  }

  protected availabilityTone(product: Product): 'neutral' | 'success' | 'warning' {
    if (product.availability === 'available') return 'success';
    return product.availability === 'unavailable' ? 'neutral' : 'warning';
  }

  protected addProduct(product: Product): void {
    if (product.availability !== 'available') {
      this.feedback.set(`${product.name} não está disponível nesta unidade no momento.`);
      return;
    }
    if (product.modifierGroups?.length) {
      void this.router.navigate(['/produtos', product.id]);
      return;
    }
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { redirect: '/cardapio' } });
      return;
    }
    if (this.cart.add(product)) {
      this.feedback.set(`${product.name} adicionado à sacola.`);
    }
  }

  protected promoDate(iso: string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(iso));
  }

  protected goToCart(): void {
    void this.router.navigate(['/carrinho']);
  }

  protected format = formatBRL;
}
