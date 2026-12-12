import { Injectable, signal } from '@angular/core';
import { StoreLocation } from './models';

export const DEMONSTRATION_LOCATIONS: readonly StoreLocation[] = [
  {
    id: 'recife-centro-demo',
    name: 'Unidade Recife · demonstração',
    city: 'Recife',
    state: 'PE',
    address: 'Endereço fictício · Centro',
    openingHours: 'Todos os dias, das 10h às 22h · horário demonstrativo',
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
    address: 'Endereço fictício · Centro',
    openingHours: 'Todos os dias, das 10h às 22h · horário demonstrativo',
    pickupAvailable: true,
    deliveryAvailable: false,
    deliveryFeeInCents: 0,
    pickupEstimateMinutes: 30,
    deliveryEstimateMinutes: 0,
  },
];

@Injectable({ providedIn: 'root' })
export class MockLocationService {
  readonly locations = DEMONSTRATION_LOCATIONS;
  readonly selectedLocationId = signal(this.locations[0]?.id ?? '');

  findById(id: string): StoreLocation | undefined {
    return this.locations.find((location) => location.id === id);
  }

  selectLocation(id: string): boolean {
    if (!this.findById(id)) return false;
    this.selectedLocationId.set(id);
    return true;
  }
}
