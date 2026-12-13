import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideLogIn, LucideMapPin, LucideShoppingBag, LucideUser } from '@lucide/angular';
import { MockCartService, MockCustomerAuthService, MockLocationService } from '@raizes/data';

@Component({
  selector: 'rnd-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    LucideMapPin,
    LucideUser,
    LucideLogIn,
    LucideShoppingBag,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly cart = inject(MockCartService);
  protected readonly locationService = inject(MockLocationService);
  protected readonly auth = inject(MockCustomerAuthService);
  protected readonly selectedLocation = this.locationService.selectedLocation;
  protected readonly accountLabel = computed(() => {
    const customer = this.auth.currentCustomer();
    if (!customer) return 'Entrar';
    return customer.name.split(' ')[0] || 'Minha conta';
  });
  protected readonly navigation = [
    { label: 'Início', path: '/', ready: true },
    { label: 'Cardápio', path: '/cardapio', ready: true },
    { label: 'Unidades', path: '/unidades', ready: true },
  ];
}
