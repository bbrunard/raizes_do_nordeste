import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MockAdminOrderService,
  MockAdminSessionService,
  MockLocationService,
  StoreLocation,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-locations-admin-page',
  imports: [FormsModule, RndAlert, RndButton, RndInput, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">ADMINISTRAÇÃO DA REDE · UNIDADES</p>
        <h1>Gestão de unidades</h1>
        <p class="lead">
          Ative ou pause canais de atendimento e cadastre novas unidades demonstrativas da rede.
        </p>
      </div>
      <rnd-status-badge tone="warning">Demonstração local</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="admin-notice">
      <strong>Exclusivo da Administração da rede.</strong> Alterações ficam apenas na memória desta
      sessão e geram registro na auditoria local.
    </rnd-alert>

    @if (feedback()) {
      <p class="feedback" role="status" aria-live="polite">{{ feedback() }}</p>
    }

    <section class="new-unit-card" aria-labelledby="new-unit-title">
      <h2 id="new-unit-title">Cadastrar nova unidade demonstrativa</h2>
      <form class="new-unit-form" (ngSubmit)="createLocation()">
        <label>
          <span>Nome da unidade</span>
          <rnd-input
            inputId="unit-name"
            placeholder="Ex.: Unidade Olinda · demonstração"
            [value]="name()"
            (valueChange)="name.set($event)"
          />
        </label>
        <label>
          <span>Cidade</span>
          <rnd-input
            inputId="unit-city"
            placeholder="Ex.: Olinda"
            [value]="city()"
            (valueChange)="city.set($event)"
          />
        </label>
        <label>
          <span>UF</span>
          <rnd-input
            inputId="unit-state"
            placeholder="PE"
            [value]="stateCode()"
            (valueChange)="stateCode.set($event)"
          />
        </label>
        <label>
          <span>Endereço fictício</span>
          <rnd-input
            inputId="unit-address"
            placeholder="Endereço fictício · Bairro Novo"
            [value]="address()"
            (valueChange)="address.set($event)"
          />
        </label>
        <rnd-button type="submit" size="compact">Adicionar unidade</rnd-button>
      </form>
    </section>

    <div class="units-list">
      @for (unit of locations.locationsSignal(); track unit.id) {
        <article class="unit-card">
          <div class="unit-card__head">
            <div>
              <span class="order-id">{{ unit.city }}/{{ unit.state }}</span>
              <h2>{{ unit.name }}</h2>
              <p>{{ unit.address }}</p>
            </div>
            <rnd-status-badge [tone]="unit.active !== false ? 'success' : 'neutral'">
              {{ unit.active !== false ? 'Ativa' : 'Inativa' }}
            </rnd-status-badge>
          </div>
          <div class="unit-card__meta">
            <span>Retirada: {{ unit.pickupAvailable ? 'Ativa' : 'Pausada' }}</span>
            <span>
              Entrega:
              {{
                unit.deliveryAvailable
                  ? 'Ativa (' + format(unit.deliveryFeeInCents) + ')'
                  : 'Indisponível'
              }}
            </span>
          </div>
          <div class="unit-card__actions">
            <rnd-button size="compact" variant="secondary" (click)="toggleActive(unit)">
              {{ unit.active !== false ? 'Desativar unidade' : 'Reativar unidade' }}
            </rnd-button>
            <rnd-button size="compact" variant="secondary" (click)="toggleDelivery(unit)">
              {{ unit.deliveryAvailable ? 'Pausar entrega' : 'Habilitar entrega' }}
            </rnd-button>
          </div>
        </article>
      }
    </div>
  `,
  styles: `
    .new-unit-card,
    .unit-card {
      padding: 1.25rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-card);
      background: var(--color-surface);
      margin-bottom: 1rem;
    }
    .new-unit-card h2,
    .unit-card h2 {
      margin: 0 0 0.75rem;
      font-size: 1.05rem;
      color: var(--color-brand-950);
    }
    .new-unit-form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 0.75rem;
      align-items: end;
    }
    .new-unit-form label {
      display: grid;
      gap: 0.3rem;
      font-size: 0.8rem;
      font-weight: 700;
    }
    .units-list {
      display: grid;
      gap: 0.85rem;
    }
    .unit-card__head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
    }
    .unit-card__head p {
      margin: 0.25rem 0 0;
      color: var(--color-text-muted);
      font-size: 0.85rem;
    }
    .unit-card__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      margin: 0.85rem 0;
      color: var(--color-text-muted);
      font-size: 0.82rem;
    }
    .unit-card__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.65rem;
    }
  `,
})
export class LocationsAdminPage {
  protected readonly locations = inject(MockLocationService);
  private readonly adminOrders = inject(MockAdminOrderService);
  private readonly session = inject(MockAdminSessionService);
  protected readonly format = formatBRL;

  protected readonly name = signal('');
  protected readonly city = signal('');
  protected readonly stateCode = signal('PE');
  protected readonly address = signal('');
  protected readonly feedback = signal('');

  protected createLocation(): void {
    const created = this.locations.addLocation({
      name: this.name(),
      city: this.city(),
      state: this.stateCode(),
      address: this.address(),
      openingHours: 'Todos os dias, das 10h às 22h · horário demonstrativo',
      active: true,
      pickupAvailable: true,
      deliveryAvailable: true,
      deliveryFeeInCents: 790,
      pickupEstimateMinutes: 25,
      deliveryEstimateMinutes: 45,
    });
    if (!created) {
      this.feedback.set('Preencha nome, cidade, UF (2 letras) e endereço fictício.');
      return;
    }
    this.adminOrders.recordOperationalEvent(
      created.id,
      `Nova unidade demonstrativa cadastrada: ${created.name}`,
      this.session.currentRole(),
      'location',
      `${created.city}/${created.state}`,
      this.session.actorName(),
    );
    this.feedback.set(`Unidade ${created.name} cadastrada na demonstração.`);
    this.name.set('');
    this.city.set('');
    this.address.set('');
  }

  protected toggleActive(unit: StoreLocation): void {
    const next = unit.active === false;
    this.locations.updateLocation(unit.id, { active: next });
    this.adminOrders.recordOperationalEvent(
      unit.id,
      `Unidade ${unit.name} ${next ? 'reativada' : 'desativada'} na demonstração`,
      this.session.currentRole(),
      'location',
      `${unit.city}/${unit.state}`,
      this.session.actorName(),
    );
    this.feedback.set(`${unit.name}: ${next ? 'reativada' : 'desativada'} localmente.`);
  }

  protected toggleDelivery(unit: StoreLocation): void {
    const next = !unit.deliveryAvailable;
    this.locations.updateLocation(unit.id, {
      deliveryAvailable: next,
      deliveryFeeInCents: next ? unit.deliveryFeeInCents || 790 : 0,
      deliveryEstimateMinutes: next ? unit.deliveryEstimateMinutes || 45 : 0,
    });
    this.adminOrders.recordOperationalEvent(
      unit.id,
      `Canal de entrega da unidade ${unit.name} ${next ? 'habilitado' : 'pausado'}`,
      this.session.currentRole(),
      'location',
      `${unit.city}/${unit.state}`,
      this.session.actorName(),
    );
    this.feedback.set(`${unit.name}: entrega ${next ? 'habilitada' : 'pausada'}.`);
  }
}
