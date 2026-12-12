import { computed, Injectable, signal } from '@angular/core';
import { CartLine, Product, SelectedProductOption } from './models';

@Injectable({ providedIn: 'root' })
export class MockCartService {
  readonly lines = signal<readonly CartLine[]>([]);
  readonly itemCount = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  readonly subtotalInCents = computed(() =>
    this.lines().reduce((sum, line) => sum + line.unitPriceInCents * line.quantity, 0),
  );

  add(product: Product, selectedOptions: readonly SelectedProductOption[] = [], note = ''): void {
    if (product.priceInCents === undefined || product.availability !== 'available') return;
    const key = [product.id, ...selectedOptions.map((option) => `${option.groupId}=${option.optionId}`).sort(), note.trim()]
      .join(':');
    const unitPriceInCents =
      product.priceInCents + selectedOptions.reduce((sum, option) => sum + option.additionalPriceInCents, 0);
    this.lines.update((current) => {
      const existing = current.find((line) => line.key === key);
      if (existing) {
        return current.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { key, product, selectedOptions, note: note.trim(), quantity: 1, unitPriceInCents }];
    });
  }

  setQuantity(key: string, quantity: number): void {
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
  }
}
