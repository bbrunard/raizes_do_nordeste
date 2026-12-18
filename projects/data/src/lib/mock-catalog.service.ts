import { Injectable, signal } from '@angular/core';
import { Availability, Product } from './models';

/** Local demonstration data only. Replace with confirmed network content before use. */
export const SAMPLE_PRODUCTS: readonly Product[] = [
  {
    id: 'sample-01',
    name: 'Bolo de milho cremoso',
    description: 'Bolo de milho de textura cremosa, preparado para compartilhar.',
    category: 'Bolos',
    priceInCents: 1800,
    availability: 'available',
    imageUrl: 'images/bolo-de-milho.jpg',
    locationOverrides: {
      'recife-centro-demo': { availability: 'available', priceInCents: 1800 },
      'fortaleza-demo': { availability: 'available', priceInCents: 1900 },
      'salvador-demo': { availability: 'available', priceInCents: 1850 },
    },
  },
  {
    id: 'sample-02',
    name: 'Cuscuz com acompanhamentos',
    description: 'Cuscuz acompanhado de combinações inspiradas na cozinha regional.',
    category: 'Pratos regionais',
    priceInCents: 2200,
    availability: 'available',
    imageUrl: 'images/cuscuz.jpg',
    locationOverrides: {
      'recife-centro-demo': { availability: 'available', priceInCents: 2200 },
      'fortaleza-demo': { availability: 'available', priceInCents: 2100 },
      'salvador-demo': { availability: 'available', priceInCents: 2300 },
    },
    modifierGroups: [
      {
        id: 'protein',
        name: 'Escolha um acompanhamento',
        required: true,
        selection: 'single',
        options: [
          { id: 'egg', name: 'Ovo mexido', additionalPriceInCents: 0 },
          { id: 'cheese', name: 'Queijo coalho', additionalPriceInCents: 400 },
          { id: 'beef', name: 'Carne de sol', additionalPriceInCents: 900 },
        ],
      },
      {
        id: 'extras',
        name: 'Adicionais',
        required: false,
        selection: 'multiple',
        maxSelections: 2,
        options: [
          { id: 'cassava', name: 'Manteiga da terra', additionalPriceInCents: 200 },
          { id: 'banana', name: 'Banana-da-terra', additionalPriceInCents: 350 },
          { id: 'coriander', name: 'Cheiro-verde', additionalPriceInCents: 0 },
        ],
      },
    ],
  },
  {
    id: 'sample-03',
    name: 'Suco de caju',
    description: 'Suco de caju servido gelado.',
    category: 'Bebidas',
    priceInCents: 900,
    availability: 'available',
    imageUrl: 'images/suco-de-caju.jpg',
    locationOverrides: {
      'recife-centro-demo': { availability: 'available', priceInCents: 900 },
      'fortaleza-demo': { availability: 'available', priceInCents: 850 },
      'salvador-demo': { availability: 'unavailable', priceInCents: 950 },
    },
  },
  {
    id: 'sample-04',
    name: 'Pão de queijo',
    description: 'Porção para acompanhar um café ou dividir à mesa.',
    category: 'Lanches',
    priceInCents: 1200,
    availability: 'available',
    imageUrl: 'images/pao-de-queijo.jpg',
    locationOverrides: {
      'recife-centro-demo': { availability: 'available', priceInCents: 1200 },
      'fortaleza-demo': { availability: 'unavailable', priceInCents: 1200 },
      'salvador-demo': { availability: 'available', priceInCents: 1250 },
    },
  },
  {
    id: 'sample-05',
    name: 'Tapioca de queijo coalho',
    description: 'Tapioca preparada na hora com queijo coalho.',
    category: 'Lanches',
    priceInCents: 1600,
    availability: 'available',
    imageUrl: 'images/tapioca.jpg',
    locationOverrides: {
      'recife-centro-demo': { availability: 'available', priceInCents: 1600 },
      'fortaleza-demo': { availability: 'available', priceInCents: 1550 },
      'salvador-demo': { availability: 'unknown', priceInCents: 1650 },
    },
  },
  {
    id: 'sample-06',
    name: 'Café coado',
    description: 'Café coado para acompanhar o seu pedido.',
    category: 'Bebidas',
    priceInCents: 600,
    availability: 'available',
    imageUrl: 'images/cafe.jpg',
    locationOverrides: {
      'recife-centro-demo': { availability: 'available', priceInCents: 600 },
      'fortaleza-demo': { availability: 'available', priceInCents: 600 },
      'salvador-demo': { availability: 'available', priceInCents: 650 },
    },
  },
];

@Injectable({ providedIn: 'root' })
export class MockCatalogService {
  readonly products = signal<readonly Product[]>(SAMPLE_PRODUCTS);

  findById(id: string): Product | undefined {
    return this.products().find((product) => product.id === id);
  }

  forLocation(locationId: string): readonly Product[] {
    return this.products().map((product) => this.resolveForLocation(product, locationId));
  }

  resolveForLocation(product: Product, locationId: string): Product {
    const override = product.locationOverrides?.[locationId];
    if (!override) return product;
    const effectiveAvailability: Availability =
      product.availability === 'unavailable'
        ? 'unavailable'
        : (override.availability ?? product.availability);
    return {
      ...product,
      availability: effectiveAvailability,
      priceInCents: override.priceInCents ?? product.priceInCents,
    };
  }

  search(term: string, locationId?: string): readonly Product[] {
    const source = locationId ? this.forLocation(locationId) : this.products();
    const query = term.trim().toLocaleLowerCase('pt-BR');
    if (!query) return source;
    return source.filter((product) =>
      `${product.name} ${product.description} ${product.category}`
        .toLocaleLowerCase('pt-BR')
        .includes(query),
    );
  }

  setAvailability(productId: string, availability: Availability): void {
    this.products.update((current) =>
      current.map((product) => (product.id === productId ? { ...product, availability } : product)),
    );
  }

  setLocationAvailability(productId: string, locationId: string, availability: Availability): void {
    this.products.update((current) =>
      current.map((product) => {
        if (product.id !== productId) return product;
        const currentOverrides = product.locationOverrides ?? {};
        const prev = currentOverrides[locationId] ?? {};
        return {
          ...product,
          locationOverrides: {
            ...currentOverrides,
            [locationId]: { ...prev, availability },
          },
        };
      }),
    );
  }

  updateProduct(
    productId: string,
    patch: Partial<
      Pick<Product, 'name' | 'description' | 'category' | 'priceInCents' | 'availability'>
    >,
  ): boolean {
    if (!this.findById(productId)) return false;
    if (
      patch.priceInCents !== undefined &&
      (!Number.isSafeInteger(patch.priceInCents) || patch.priceInCents < 0)
    ) {
      return false;
    }
    this.products.update((current) =>
      current.map((product) => (product.id === productId ? { ...product, ...patch } : product)),
    );
    return true;
  }

  addProduct(input: {
    name: string;
    description: string;
    category: string;
    priceInCents: number;
    availability?: Availability;
  }): Product | null {
    const name = input.name.trim();
    const category = input.category.trim();
    if (
      !name ||
      !category ||
      !Number.isSafeInteger(input.priceInCents) ||
      input.priceInCents <= 0
    ) {
      return null;
    }
    const created: Product = {
      id: `sample-${String(this.products().length + 1).padStart(2, '0')}`,
      name,
      description: input.description.trim() || 'Item adicionado na demonstração administrativa.',
      category,
      priceInCents: input.priceInCents,
      availability: input.availability ?? 'available',
    };
    this.products.update((current) => [...current, created]);
    return created;
  }
}
