import { computed, Injectable, signal } from '@angular/core';
import { MockCatalogService } from './mock-catalog.service';
import { CartLine, Product, SelectedProductOption } from './models';

@Injectable({ providedIn: 'root' })
export class MockCartService {
  private readonly maximumQuantity = 99;
  readonly lines = signal<readonly CartLine[]>([]);
  readonly appliedPromotionCode = signal('');
  readonly itemCount = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  readonly subtotalInCents = computed(() =>
    this.lines().reduce((sum, line) => sum + line.unitPriceInCents * line.quantity, 0),
  );

  add(
    product: Product,
    selectedOptions: readonly SelectedProductOption[] = [],
    note = '',
  ): boolean {
    if (
      product.priceInCents === undefined ||
      !Number.isSafeInteger(product.priceInCents) ||
      product.priceInCents < 0 ||
      product.availability !== 'available' ||
      selectedOptions.some(
        (option) =>
          !Number.isSafeInteger(option.additionalPriceInCents) || option.additionalPriceInCents < 0,
      )
    )
      return false;

    const key = [
      product.id,
      ...selectedOptions.map((option) => `${option.groupId}=${option.optionId}`).sort(),
      note.trim(),
    ].join(':');
    const unitPriceInCents =
      product.priceInCents +
      selectedOptions.reduce((sum, option) => sum + option.additionalPriceInCents, 0);

    let added = false;
    this.lines.update((current) => {
      const existing = current.find((line) => line.key === key);
      if (existing) {
        if (existing.quantity >= this.maximumQuantity) return current;
        added = true;
        return current.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      added = true;
      return [
        ...current,
        { key, product, selectedOptions, note: note.trim(), quantity: 1, unitPriceInCents },
      ];
    });
    return added;
  }

  setQuantity(key: string, quantity: number): void {
    if (
      !Number.isFinite(quantity) ||
      !Number.isInteger(quantity) ||
      quantity > this.maximumQuantity
    )
      return;
    this.lines.update((current) => {
      if (quantity <= 0) return current.filter((line) => line.key !== key);
      return current.map((line) => (line.key === key ? { ...line, quantity } : line));
    });
  }

  remove(key: string): void {
    this.lines.update((current) => current.filter((line) => line.key !== key));
  }

  clear(): void {
    this.lines.set([]);
    this.appliedPromotionCode.set('');
  }

  unavailableLinesForLocation(
    catalog: MockCatalogService,
    locationId: string,
  ): readonly CartLine[] {
    return this.lines().filter((line) => {
      const base = catalog.findById(line.product.id);
      if (!base) return true;
      return catalog.resolveForLocation(base, locationId).availability !== 'available';
    });
  }

  syncPricesForLocation(catalog: MockCatalogService, locationId: string): void {
    this.lines.update((current) =>
      current.map((line) => {
        const base = catalog.findById(line.product.id);
        if (!base) return line;
        const resolved = catalog.resolveForLocation(base, locationId);
        const optionsTotal = line.selectedOptions.reduce(
          (sum, opt) => sum + opt.additionalPriceInCents,
          0,
        );
        const unitPriceInCents =
          resolved.priceInCents !== undefined
            ? resolved.priceInCents + optionsTotal
            : line.unitPriceInCents;
        return { ...line, product: resolved, unitPriceInCents };
      }),
    );
  }
}
