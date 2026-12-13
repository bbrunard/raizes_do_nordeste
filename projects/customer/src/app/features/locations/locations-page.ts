import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  MockCartService,
  MockCatalogService,
  MockLocationService,
  StoreLocation,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-locations-page',
  imports: [RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">UNIDADES</p>
        <h1>Escolha onde pedir</h1>
        <p class="lead">
          Veja a disponibilidade de retirada, entrega e cardápio de cada unidade demonstrativa.
        </p>
      </div>
      <rnd-status-badge tone="warning">Dados fictícios</rnd-status-badge>
    </div>
    <rnd-alert tone="warning"
      ><strong>Simulação local.</strong> Endereços, horários, taxas e prazos não representam
      unidades reais. Ao trocar de unidade, disponibilidade e preços do cardápio são
      atualizados.</rnd-alert
    >
    <section class="location-grid" aria-label="Unidades demonstrativas">
      @for (location of locationService.activeLocations(); track location.id) {
        <article
          class="location-card"
          [class.is-selected]="locationService.selectedLocationId() === location.id"
        >
          <div class="location-card__heading">
            <div>
              <p class="eyebrow">{{ location.city }} · {{ location.state }}</p>
              <h2>{{ location.name }}</h2>
            </div>
            @if (locationService.selectedLocationId() === location.id) {
              <rnd-status-badge tone="success">Selecionada</rnd-status-badge>
            }
          </div>
          <p class="location-address">{{ location.address }}</p>
          <p class="location-hours">{{ location.openingHours }}</p>
          <div class="service-options">
            <div>
              <rnd-status-badge [tone]="location.pickupAvailable ? 'success' : 'neutral'">{{
                location.pickupAvailable ? 'Retirada disponível' : 'Retirada indisponível'
              }}</rnd-status-badge>
              @if (location.pickupAvailable) {
                <span>Prazo ilustrativo: {{ location.pickupEstimateMinutes }} min</span>
              }
            </div>
            <div>
              <rnd-status-badge [tone]="location.deliveryAvailable ? 'success' : 'neutral'">{{
                location.deliveryAvailable ? 'Entrega disponível' : 'Sem entrega nesta unidade'
              }}</rnd-status-badge>
              @if (location.deliveryAvailable) {
                <span
                  >{{ format(location.deliveryFeeInCents) }} · prazo ilustrativo:
                  {{ location.deliveryEstimateMinutes }} min</span
                >
              }
            </div>
          </div>
          <rnd-button
            size="large"
            [variant]="
              locationService.selectedLocationId() === location.id ? 'secondary' : 'primary'
            "
            (click)="chooseLocation(location)"
            >{{
              locationService.selectedLocationId() === location.id
                ? 'Continuar com esta unidade'
                : 'Selecionar unidade'
            }}</rnd-button
          >
        </article>
      }
    </section>
  `,
  styleUrl: './locations-page.scss',
})
export class LocationsPage {
  protected readonly locationService = inject(MockLocationService);
  private readonly cart = inject(MockCartService);
  private readonly catalog = inject(MockCatalogService);
  private readonly router = inject(Router);
  protected readonly format = formatBRL;

  protected chooseLocation(location: StoreLocation): void {
    if (this.locationService.selectLocation(location.id)) {
      this.cart.syncPricesForLocation(this.catalog, location.id);
      void this.router.navigate(['/cardapio']);
    }
  }
}
