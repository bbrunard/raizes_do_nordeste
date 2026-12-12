import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  MockCartService,
  MockCatalogService,
  Product,
  ProductModifierGroup,
  ProductModifierOption,
  SelectedProductOption,
  formatBRL,
} from '@raizes/data';
import { RndButton, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-product-detail-page',
  imports: [RouterLink, RndButton, RndStatusBadge],
  template: `
    @if (product(); as item) {
      <a class="back-link" routerLink="/cardapio">← Voltar ao cardápio</a>
      <div class="demo-notice" role="note">
        <strong>Produto demonstrativo.</strong> Nome, descrição, adicionais e preços são fictícios.
      </div>
      <div class="product-detail">
        <div
          class="product-visual"
          role="img"
          [attr.aria-label]="'Imagem ilustrativa de ' + item.name"
        >
          <span class="visual-leaf" aria-hidden="true"></span
          ><span class="visual-mark" aria-hidden="true">RN</span>
          <rnd-status-badge tone="warning">Imagem ilustrativa</rnd-status-badge>
        </div>
        <section class="product-config" aria-labelledby="product-name">
          <p class="eyebrow">{{ item.category }}</p>
          <h1 id="product-name">{{ item.name }}</h1>
          <p class="description">{{ item.description }}</p>
          <p class="base-price">
            {{ format(item.priceInCents ?? 0) }} <span>valor demonstrativo</span>
          </p>
          @for (group of item.modifierGroups ?? []; track group.id) {
            <fieldset class="option-group">
              <legend>
                {{ group.name }}
                @if (group.required) {
                  <span class="required-label">Obrigatório</span>
                } @else {
                  <span class="optional-label">Opcional</span>
                }
              </legend>
              @if (group.selection === 'multiple' && group.maxSelections) {
                <p class="selection-hint">Escolha até {{ group.maxSelections }} opções.</p>
              }
              @for (option of group.options; track option.id) {
                <label class="option-row" [class.is-selected]="isSelected(group.id, option.id)">
                  <input
                    [type]="group.selection === 'single' ? 'radio' : 'checkbox'"
                    [name]="group.id"
                    [checked]="isSelected(group.id, option.id)"
                    [disabled]="isAtLimit(group, option.id)"
                    (change)="toggleOption(group, option, $event)"
                  />
                  <span>{{ option.name }}</span>
                  <strong>{{
                    option.additionalPriceInCents
                      ? '+ ' + format(option.additionalPriceInCents)
                      : 'Sem custo adicional'
                  }}</strong>
                </label>
              }
            </fieldset>
          }
          <label class="note-field" for="product-note">Observações <span>opcional</span></label>
          <textarea
            id="product-note"
            rows="3"
            maxlength="160"
            placeholder="Alguma orientação para este item?"
            [value]="note()"
            (input)="updateNote($event)"
          ></textarea>
          @if (!canAdd()) {
            <p class="validation-note" role="status">
              Selecione uma opção obrigatória para continuar.
            </p>
          }
          <div class="add-row">
            <div class="quantity-control" aria-label="Quantidade">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                [disabled]="quantity() <= 1"
                (click)="quantity.update((value) => value - 1)"
              >
                −
              </button>
              <output aria-live="polite">{{ quantity() }}</output>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                (click)="quantity.update((value) => value + 1)"
              >
                +
              </button>
            </div>
            <rnd-button size="large" [disabled]="!canAdd()" (click)="addToCart()"
              >Adicionar · {{ format(totalInCents()) }}</rnd-button
            >
          </div>
        </section>
      </div>
    } @else {
      <section class="not-found">
        <h1>Produto não encontrado</h1>
        <p>Este item não está no cardápio demonstrativo.</p>
        <a routerLink="/cardapio">Voltar ao cardápio</a>
      </section>
    }
  `,
  styleUrl: './product-detail-page.scss',
})
export class ProductDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalog = inject(MockCatalogService);
  private readonly cart = inject(MockCartService);
  private readonly routeParams = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly productId = computed(() => this.routeParams().get('id') ?? '');
  protected readonly product = computed(() => this.catalog.findById(this.productId()));
  protected readonly choices = signal<Readonly<Record<string, readonly string[]>>>({});
  protected readonly quantity = signal(1);
  protected readonly note = signal('');
  protected readonly selectedOptions = computed(() => {
    const selected = this.choices();
    return (this.product()?.modifierGroups ?? []).flatMap((group) =>
      group.options
        .filter((option) => selected[group.id]?.includes(option.id))
        .map((option) => this.toSelectedOption(group, option)),
    );
  });
  protected readonly canAdd = computed(() =>
    (this.product()?.modifierGroups ?? [])
      .filter((group) => group.required)
      .every((group) => (this.choices()[group.id]?.length ?? 0) > 0),
  );
  protected readonly totalInCents = computed(() => {
    const unit =
      (this.product()?.priceInCents ?? 0) +
      this.selectedOptions().reduce((sum, option) => sum + option.additionalPriceInCents, 0);
    return unit * this.quantity();
  });
  protected format = formatBRL;

  protected isSelected(groupId: string, optionId: string): boolean {
    return this.choices()[groupId]?.includes(optionId) ?? false;
  }

  protected isAtLimit(group: ProductModifierGroup, optionId: string): boolean {
    if (
      group.selection !== 'multiple' ||
      !group.maxSelections ||
      this.isSelected(group.id, optionId)
    )
      return false;
    return (this.choices()[group.id]?.length ?? 0) >= group.maxSelections;
  }

  protected toggleOption(
    group: ProductModifierGroup,
    option: ProductModifierOption,
    event: Event,
  ): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.choices.update((current) => {
      const selected = current[group.id] ?? [];
      let next: readonly string[];
      if (group.selection === 'single') {
        next = checked ? [option.id] : [];
      } else if (checked && (!group.maxSelections || selected.length < group.maxSelections)) {
        next = [...selected, option.id];
      } else {
        next = selected.filter((id) => id !== option.id);
      }
      return { ...current, [group.id]: next };
    });
  }

  protected updateNote(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
  }

  protected addToCart(): void {
    const product = this.product();
    if (!product || !this.canAdd()) return;
    for (let i = 0; i < this.quantity(); i += 1) {
      this.cart.add(product, this.selectedOptions(), this.note());
    }
    void this.router.navigate(['/carrinho']);
  }

  private toSelectedOption(
    group: ProductModifierGroup,
    option: ProductModifierOption,
  ): SelectedProductOption {
    return {
      groupId: group.id,
      groupName: group.name,
      optionId: option.id,
      optionName: option.name,
      additionalPriceInCents: option.additionalPriceInCents,
    };
  }
}
