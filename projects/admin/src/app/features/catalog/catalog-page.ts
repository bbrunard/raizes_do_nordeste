import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Availability,
  MockAdminOrderService,
  MockAdminSessionService,
  MockCatalogService,
  MockLocationService,
  Product,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge, StatusTone } from '@raizes/ui';

@Component({
  selector: 'rnd-catalog-page',
  imports: [FormsModule, RndAlert, RndButton, RndInput, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">GESTÃO · CATÁLOGO</p>
        <h1>Produtos e categorias</h1>
        <p class="lead">
          Consulte itens por unidade, ajuste a disponibilidade local ou cadastre novos produtos da
          rede.
        </p>
      </div>
      <rnd-status-badge tone="warning">Demonstração local</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Catálogo fictício.</strong> Alterações de disponibilidade por unidade e novos itens
      são registradas na auditoria desta sessão, sem sincronização externa com o Customer App.
    </rnd-alert>

    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }

    @if (session.currentRole() === 'network_admin') {
      <section class="new-product-card" aria-labelledby="new-product-title">
        <h2 id="new-product-title">Novo produto demonstrativo (Administração da rede)</h2>
        <form class="new-product-form" (ngSubmit)="createProduct()">
          <label>
            <span>Nome</span>
            <rnd-input
              inputId="new-prod-name"
              placeholder="Ex.: Bolo de rolo"
              [value]="newName()"
              (valueChange)="newName.set($event)"
            />
          </label>
          <label>
            <span>Categoria</span>
            <rnd-input
              inputId="new-prod-cat"
              placeholder="Ex.: Bolos"
              [value]="newCategory()"
              (valueChange)="newCategory.set($event)"
            />
          </label>
          <label>
            <span>Preço (R$)</span>
            <rnd-input
              inputId="new-prod-price"
              type="number"
              placeholder="15.00"
              [value]="newPriceReais()"
              (valueChange)="newPriceReais.set($event)"
            />
          </label>
          <rnd-button type="submit" size="compact">Adicionar ao catálogo</rnd-button>
        </form>
      </section>
    }

    <div class="catalog-toolbar">
      <span>{{ visibleProducts().length }} produtos exibidos</span>
      <div class="toolbar-filters">
        <label for="catalog-unit">
          Unidade
          <select
            id="catalog-unit"
            class="select"
            [ngModel]="selectedLocationId()"
            (ngModelChange)="selectedLocationId.set($event)"
          >
            @for (unit of locations.activeLocations(); track unit.id) {
              <option [value]="unit.id">{{ unit.name }}</option>
            }
          </select>
        </label>
        <label for="catalog-filter">
          Categoria
          <select
            id="catalog-filter"
            class="select"
            [ngModel]="activeCategory()"
            (ngModelChange)="activeCategory.set($event)"
          >
            @for (category of categories(); track category) {
              <option [value]="category">{{ category }}</option>
            }
          </select>
        </label>
      </div>
    </div>

    <div class="product-list">
      @for (product of visibleProducts(); track product.id) {
        <article class="product-row">
          <div class="product-row__identity">
            <span class="product-mark" aria-hidden="true">RN</span>
            <div>
              <span class="product-category">{{ product.category }}</span>
              <h2>{{ product.name }}</h2>
              <p>{{ product.description }}</p>
            </div>
          </div>
          <div class="product-row__price">
            <span>Preço na unidade</span>
            <strong>{{ priceLabel(product) }}</strong>
          </div>
          <div class="product-row__availability">
            <rnd-status-badge [tone]="tone(product.availability)">{{
              label(product.availability)
            }}</rnd-status-badge>
            <rnd-button
              size="compact"
              variant="secondary"
              [disabled]="!session.can('manage_catalog')"
              (click)="toggleAvailability(product)"
            >
              {{
                product.availability === 'available'
                  ? 'Indisponibilizar na unidade'
                  : 'Disponibilizar na unidade'
              }}
            </rnd-button>
          </div>
        </article>
      }
    </div>
  `,
  styleUrl: './catalog-page.scss',
})
export class CatalogPage {
  protected readonly service = inject(MockCatalogService);
  protected readonly locations = inject(MockLocationService);
  protected readonly session = inject(MockAdminSessionService);
  private readonly adminOrders = inject(MockAdminOrderService);

  protected readonly feedback = signal('');
  protected readonly activeCategory = signal('Todas');
  protected readonly selectedLocationId = signal(
    this.locations.activeLocations()[0]?.id ?? 'recife-centro-demo',
  );
  protected readonly newName = signal('');
  protected readonly newCategory = signal('Lanches');
  protected readonly newPriceReais = signal('14.00');

  protected readonly resolvedProducts = computed(() =>
    this.service.forLocation(this.selectedLocationId()),
  );
  protected readonly categories = computed(() => [
    'Todas',
    ...new Set(this.resolvedProducts().map((product) => product.category)),
  ]);
  protected readonly visibleProducts = computed(() =>
    this.activeCategory() === 'Todas'
      ? this.resolvedProducts()
      : this.resolvedProducts().filter((product) => product.category === this.activeCategory()),
  );

  protected priceLabel(product: Product): string {
    return product.priceInCents === undefined ? 'A confirmar' : formatBRL(product.priceInCents);
  }

  protected label(value: Availability): string {
    if (value === 'available') return 'Disponível · demo';
    if (value === 'unavailable') return 'Indisponível · demo';
    return 'Consulte a unidade';
  }

  protected tone(value: Availability): StatusTone {
    if (value === 'available') return 'success';
    if (value === 'unavailable') return 'neutral';
    return 'warning';
  }

  protected toggleAvailability(product: Product): void {
    const next: Availability = product.availability === 'available' ? 'unavailable' : 'available';
    const unit = this.locations.findById(this.selectedLocationId());
    this.service.setLocationAvailability(product.id, this.selectedLocationId(), next);
    this.adminOrders.recordOperationalEvent(
      product.id,
      `${product.name} marcado como ${next === 'available' ? 'disponível' : 'indisponível'} em ${unit?.city ?? this.selectedLocationId()}`,
      this.session.currentRole(),
      'catalog',
      unit?.name,
      this.session.actorName(),
    );
    this.feedback.set(
      `${product.name}: disponibilidade em ${unit?.name ?? 'unidade'} marcada como ${next === 'available' ? 'disponível' : 'indisponível'}.`,
    );
  }

  protected createProduct(): void {
    const priceInCents = Math.round(Number(this.newPriceReais().replace(',', '.')) * 100);
    const created = this.service.addProduct({
      name: this.newName(),
      description: 'Produto regional cadastrado na demonstração administrativa.',
      category: this.newCategory(),
      priceInCents,
    });
    if (!created) {
      this.feedback.set('Informe nome, categoria e preço positivo válido.');
      return;
    }
    this.adminOrders.recordOperationalEvent(
      created.id,
      `Novo produto cadastrado no catálogo da rede: ${created.name}`,
      this.session.currentRole(),
      'catalog',
      `${created.category} · ${formatBRL(created.priceInCents ?? 0)}`,
      this.session.actorName(),
    );
    this.feedback.set(`Produto ${created.name} adicionado ao catálogo demonstrativo.`);
    this.newName.set('');
  }
}
