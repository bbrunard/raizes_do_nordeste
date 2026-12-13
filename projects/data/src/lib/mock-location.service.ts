import { computed, Injectable, signal } from '@angular/core';
import { StoreLocation } from './models';

export const DEMONSTRATION_LOCATIONS: readonly StoreLocation[] = [
  {
    id: 'recife-centro-demo',
    name: 'Unidade Recife · demonstração',
    city: 'Recife',
    state: 'PE',
    address: 'Endereço fictício · Centro',
    openingHours: 'Todos os dias, das 10h às 22h · horário demonstrativo',
    active: true,
    pickupAvailable: true,
    deliveryAvailable: true,
    deliveryFeeInCents: 890,
    pickupEstimateMinutes: 25,
    deliveryEstimateMinutes: 50,
  },
  {
    id: 'fortaleza-demo',
    name: 'Unidade Fortaleza · demonstração',
    city: 'Fortaleza',
    state: 'CE',
    address: 'Endereço fictício · Aldeota',
    openingHours: 'Todos os dias, das 10h às 22h · horário demonstrativo',
    active: true,
    pickupAvailable: true,
    deliveryAvailable: false,
    deliveryFeeInCents: 0,
    pickupEstimateMinutes: 30,
    deliveryEstimateMinutes: 0,
  },
  {
    id: 'salvador-demo',
    name: 'Unidade Salvador · demonstração',
    city: 'Salvador',
    state: 'BA',
    address: 'Endereço fictício · Barra',
    openingHours: 'Terça a domingo, das 11h às 22h · horário demonstrativo',
    active: true,
    pickupAvailable: true,
    deliveryAvailable: true,
    deliveryFeeInCents: 650,
    pickupEstimateMinutes: 20,
    deliveryEstimateMinutes: 45,
  },
];

@Injectable({ providedIn: 'root' })
export class MockLocationService {
  private readonly locationList = signal<readonly StoreLocation[]>(DEMONSTRATION_LOCATIONS);
  readonly locationsSignal = this.locationList.asReadonly();
  readonly activeLocations = computed(() =>
    this.locationList().filter((location) => location.active !== false),
  );
  readonly selectedLocationId = signal(DEMONSTRATION_LOCATIONS[0]?.id ?? '');
  readonly selectedLocation = computed(
    () => this.findById(this.selectedLocationId()) ?? this.activeLocations()[0],
  );

  get locations(): readonly StoreLocation[] {
    return this.activeLocations();
  }

  findById(id: string): StoreLocation | undefined {
    return this.locationList().find((location) => location.id === id);
  }

  selectLocation(id: string): boolean {
    const found = this.findById(id);
    if (!found || found.active === false) return false;
    this.selectedLocationId.set(id);
    return true;
  }

  updateLocation(
    id: string,
    patch: Partial<
      Pick<
        StoreLocation,
        | 'name'
        | 'address'
        | 'openingHours'
        | 'active'
        | 'pickupAvailable'
        | 'deliveryAvailable'
        | 'deliveryFeeInCents'
        | 'pickupEstimateMinutes'
        | 'deliveryEstimateMinutes'
      >
    >,
  ): boolean {
    if (!this.findById(id)) return false;
    this.locationList.update((current) =>
      current.map((location) => (location.id === id ? { ...location, ...patch } : location)),
    );
    if (this.selectedLocationId() === id && patch.active === false) {
      const next = this.activeLocations()[0];
      if (next) this.selectedLocationId.set(next.id);
    }
    return true;
  }

  addLocation(input: Omit<StoreLocation, 'id'>): StoreLocation | null {
    const name = input.name.trim();
    const city = input.city.trim();
    const state = input.state.trim().toUpperCase();
    const address = input.address.trim();
    if (!name || !city || state.length !== 2 || !address) return null;

    const slug = `${city}-${Date.now()}`
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-');
    const created: StoreLocation = {
      ...input,
      id: `${slug}-demo`,
      name,
      city,
      state,
      address,
      active: input.active ?? true,
    };
    this.locationList.update((current) => [...current, created]);
    return created;
  }
}
