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
    imageUrl: '/images/bolo-de-milho.jpg',
  },
  {
    id: 'sample-02',
    name: 'Cuscuz com acompanhamentos',
    description: 'Cuscuz acompanhado de combinações inspiradas na cozinha regional.',
    category: 'Pratos regionais',
    priceInCents: 2200,
    availability: 'available',
    imageUrl: '/images/cuscuz.jpg',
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
    imageUrl: '/images/suco-de-caju.jpg',
  },
  {
    id: 'sample-04',
    name: 'Pão de queijo',
    description: 'Porção para acompanhar um café ou dividir à mesa.',
    category: 'Lanches',
    priceInCents: 1200,
    availability: 'available',
    imageUrl: '/images/pao-de-queijo.jpg',
  },
  {
    id: 'sample-05',
    name: 'Tapioca de queijo coalho',
    description: 'Tapioca preparada na hora com queijo coalho.',
    category: 'Lanches',
    priceInCents: 1600,
    availability: 'available',
    imageUrl: '/images/tapioca.jpg',
  },
  {
    id: 'sample-06',
    name: 'Café coado',
    description: 'Café coado para acompanhar o seu pedido.',
    category: 'Bebidas',
    priceInCents: 600,
    availability: 'available',
    imageUrl: '/images/cafe.jpg',
  },
];

@Injectable({ providedIn: 'root' })
export class MockCatalogService {
  readonly products = signal<readonly Product[]>(SAMPLE_PRODUCTS);

  findById(id: string): Product | undefined {
    return this.products().find((product) => product.id === id);
  }

  search(term: string): readonly Product[] {
    const query = term.trim().toLocaleLowerCase('pt-BR');
    if (!query) return this.products();
    return this.products().filter((product) =>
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
}
