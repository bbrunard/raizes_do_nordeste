import { Component, computed, inject, signal } from '@angular/core';
import { Availability, MockCatalogService, Product, formatBRL } from '@raizes/data';
import { RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';

@Component({
  selector: 'rnd-catalog-page',
  imports: [RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">GESTÃO · CATÁLOGO</p>
        <h1>Produtos e categorias</h1>
        <p class="lead">Consulte os itens de demonstração e ajuste a disponibilidade local.</p>
      </div>
      <rnd-status-badge tone="warning">Demonstração local</rnd-status-badge>
    </div>
    <div class="demo-notice" role="note">
      <strong>Catálogo fictício.</strong> Nomes, categorias, descrições e valores são provisórios.
      As alterações de disponibilidade não persistem nem se sincronizam com o Customer App.
    </div>
    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }
    <div class="catalog-toolbar">
      <span>{{ service.products().length }} produtos de exemplo</span
      ><label for="catalog-filter"
        >Categoria
        <select id="catalog-filter" (change)="changeCategory($event)">
          @for (category of categories(); track category) {
            <option [value]="category">{{ category }}</option>
          }
        </select></label
      >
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
            <span>Preço fictício</span><strong>{{ priceLabel(product) }}</strong>
          </div>
          <div class="product-row__availability">
            <rnd-status-badge [tone]="tone(product.availability)">{{
              label(product.availability)
            }}</rnd-status-badge><rnd-button
              size="compact"
              variant="secondary"
              (click)="toggleAvailability(product)"
              >{{
                product.availability === 'available' ? 'Marcar indisponível' : 'Marcar disponível'
              }}</rnd-button
            >
          </div>
        </article>
      }
    </div>
  `,
  styleUrl: './catalog-page.scss',
})
export class CatalogPage {
  protected readonly service = inject(MockCatalogService);
  protected readonly feedback = signal('');
  protected readonly activeCategory = signal('Todas');
  protected readonly categories = computed(() => [
    'Todas',
    ...new Set(this.service.products().map((product) => product.category)),
  ]);
  protected readonly visibleProducts = computed(() =>
    this.activeCategory() === 'Todas'
      ? this.service.products()
      : this.service.products().filter((product) => product.category === this.activeCategory()),
  );

  protected changeCategory(event: Event): void {
    this.activeCategory.set((event.target as HTMLSelectElement).value);
  }

  protected priceLabel(product: Product): string {
    return product.priceInCents === undefined ? 'A confirmar' : formatBRL(product.priceInCents);
  }

  protected label(value: Availability): string {
    if (value === 'available') return 'Disponível · demo';
    if (value === 'unavailable') return 'Indisponível · demo';
    return 'Não informado';
  }

  protected tone(value: Availability): StatusTone {
    if (value === 'available') return 'success';
    if (value === 'unavailable') return 'neutral';
    return 'warning';
  }

  protected toggleAvailability(product: Product): void {
    const next: Availability = product.availability === 'available' ? 'unavailable' : 'available';
    this.service.setAvailability(product.id, next);
    this.feedback.set(
      `${product.name}: disponibilidade local marcada como ${next === 'available' ? 'disponível' : 'indisponível'}.`,
    );
  }
}
