import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  FulfillmentType,
  MockCartService,
  MockCatalogService,
  MockCustomerAuthService,
  MockLocationService,
  MockOrderService,
  MockPromotionService,
  PaymentMethod,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge } from '@raizes/ui';

type PaymentResult = 'approved' | 'declined' | 'inconclusive';

@Component({
  selector: 'rnd-checkout-page',
  imports: [FormsModule, RouterLink, RndAlert, RndButton, RndInput, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">FINALIZAR PEDIDO</p>
        <h1>Checkout demonstrativo</h1>
        <p class="lead">Confira os dados, unidade e forma de pagamento simulada.</p>
      </div>
      <rnd-status-badge tone="warning">Sem cobrança real</rnd-status-badge>
    </div>

    <rnd-alert tone="warning" class="checkout-alert">
      <strong>Simulação local.</strong> Os dados e pedidos ficam apenas nesta sessão. Nenhuma
      cobrança real é enviada e pagamento aprovado não significa pedido confirmado pela cozinha.
    </rnd-alert>

    @if (!auth.isAuthenticated() && cart.lines().length) {
      <rnd-alert tone="info" class="checkout-alert">
        <strong>Dica de fidelidade:</strong>
        <a routerLink="/entrar" [queryParams]="{ redirect: '/checkout' }">entre na conta demo</a>
        para vincular este pedido ao seu histórico e acumular pontos quando a retirada for
        concluída.
      </rnd-alert>
    }

    @if (unresolvedOrder(); as order) {
      <section class="payment-result payment-result--inconclusive" aria-live="polite">
        <div class="payment-result__icon" aria-hidden="true">!</div>
        <span class="payment-result__eyebrow">Pagamento inconclusivo</span>
        <h2>Estamos verificando o pagamento de {{ order.id }}.</h2>
        <p>
          Novas tentativas de cobrança estão bloqueadas para evitar duplicidade. Confirme o
          resultado desta transação simulada antes de prosseguir.
        </p>

        <div class="checkout-actions">
          <rnd-button (click)="resolvePending(order.id, 'approved')"
            >Confirmar aprovação simulada</rnd-button
          >
          <rnd-button variant="secondary" (click)="resolvePending(order.id, 'declined')"
            >Confirmar recusa simulada</rnd-button
          >
        </div>
      </section>
    } @else if (declinedOrder(); as declined) {
      <section class="payment-result payment-result--declined" aria-live="polite">
        <div class="payment-result__icon" aria-hidden="true">×</div>
        <span class="payment-result__eyebrow">Pagamento recusado</span>
        <h2>Não foi possível aprovar o pagamento de {{ declined.id }}.</h2>
        <p>
          O pedido permanece registrado localmente com total de
          <strong>{{ format(declined.totalInCents) }}</strong>. Tente novamente no mesmo pedido (sem
          duplicar) escolhendo a forma de pagamento abaixo.
        </p>

        <div class="retry-grid">
          <label class="field">
            <span>Forma de pagamento</span>
            <select
              class="select"
              name="retryMethod"
              [ngModel]="paymentMethod()"
              (ngModelChange)="paymentMethod.set($event)"
            >
              <option value="pix">Pix (simulado)</option>
              <option value="card">Cartão (simulado)</option>
            </select>
          </label>
          <label class="field">
            <span>Novo resultado simulado</span>
            <select
              class="select"
              name="retryResult"
              [ngModel]="paymentResult()"
              (ngModelChange)="paymentResult.set($event)"
            >
              <option value="approved">Aprovado</option>
              <option value="declined">Recusado</option>
              <option value="inconclusive">Inconclusivo</option>
            </select>
          </label>
        </div>

        @if (formError()) {
          <p class="form-error" role="alert">{{ formError() }}</p>
        }

        <div class="checkout-actions">
          <rnd-button (click)="retryPayment()"
            >Tentar novamente no pedido {{ declined.id }}</rnd-button
          >
          <a
            class="checkout-action checkout-action--secondary"
            [routerLink]="['/pedidos', declined.id]"
            >Ver acompanhamento</a
          >
          <rnd-button variant="tertiary" (click)="dismissDeclined()"
            >Iniciar novo pedido</rnd-button
          >
        </div>
      </section>
    } @else if (cart.lines().length) {
      @if (unavailableLines().length) {
        <rnd-alert tone="danger" class="checkout-alert">
          <strong>Existem itens indisponíveis em {{ location()?.name }}.</strong>
          <p>Ajuste seu carrinho ou escolha outra unidade antes de finalizar.</p>
          <a routerLink="/carrinho">Voltar ao carrinho</a>
        </rnd-alert>
      }

      <div class="checkout-layout">
        <form class="checkout-form" (ngSubmit)="submit()" novalidate>
          <section class="form-section" aria-labelledby="contact-title">
            <h2 id="contact-title">Contato demonstrativo</h2>
            <div class="field">
              <label for="checkout-name">Nome completo</label>
              <rnd-input
                inputId="checkout-name"
                name="customerName"
                autocomplete="name"
                [required]="true"
                [invalid]="submitted() && customerName().trim().length < 2"
                [value]="customerName()"
                (valueChange)="customerName.set($event)"
              />
            </div>
            <div class="field">
              <label for="checkout-email">E-mail</label>
              <rnd-input
                inputId="checkout-email"
                name="customerEmail"
                type="email"
                autocomplete="email"
                [required]="true"
                [invalid]="submitted() && !isEmailValid()"
                [value]="customerEmail()"
                (valueChange)="customerEmail.set($event)"
              />
            </div>
            <div class="field">
              <label for="checkout-phone">Telefone (opcional)</label>
              <rnd-input
                inputId="checkout-phone"
                name="customerPhone"
                type="tel"
                autocomplete="tel"
                [value]="customerPhone()"
                (valueChange)="customerPhone.set($event)"
              />
            </div>
          </section>

          <section class="form-section" aria-labelledby="fulfillment-title">
            <h2 id="fulfillment-title">Unidade e recebimento</h2>
            <label class="field">
              <span>Unidade demonstrativa</span>
              <select
                class="select"
                name="locationId"
                [ngModel]="locationId()"
                (ngModelChange)="onLocationChange($event)"
              >
                @for (unit of locations.activeLocations(); track unit.id) {
                  <option [value]="unit.id">
                    {{ unit.name }} ({{ unit.city }}/{{ unit.state }})
                  </option>
                }
              </select>
            </label>

            <fieldset class="choice-group">
              <legend>Como deseja receber?</legend>
              <label>
                <input
                  type="radio"
                  name="fulfillment"
                  value="pickup"
                  [checked]="fulfillmentType() === 'pickup'"
                  (change)="fulfillmentType.set('pickup')"
                />
                Retirada na unidade (grátis)
              </label>
              @if (location()?.deliveryAvailable) {
                <label>
                  <input
                    type="radio"
                    name="fulfillment"
                    value="delivery"
                    [checked]="fulfillmentType() === 'delivery'"
                    (change)="fulfillmentType.set('delivery')"
                  />
                  Entrega demonstrativa (+ {{ format(location()!.deliveryFeeInCents) }})
                </label>
              } @else {
                <span class="choice-hint">Esta unidade oferece apenas retirada no balcão.</span>
              }
            </fieldset>

            @if (fulfillmentType() === 'delivery') {
              <div class="field">
                <label for="checkout-street">Rua</label>
                <rnd-input
                  inputId="checkout-street"
                  name="street"
                  autocomplete="street-address"
                  [required]="true"
                  [invalid]="submitted() && !street().trim()"
                  [value]="street()"
                  (valueChange)="street.set($event)"
                />
              </div>
              <div class="field-row">
                <div class="field">
                  <label for="checkout-number">Número</label>
                  <rnd-input
                    inputId="checkout-number"
                    name="number"
                    [required]="true"
                    [invalid]="submitted() && !number().trim()"
                    [value]="number()"
                    (valueChange)="number.set($event)"
                  />
                </div>
                <div class="field">
                  <label for="checkout-neighborhood">Bairro</label>
                  <rnd-input
                    inputId="checkout-neighborhood"
                    name="neighborhood"
                    [required]="true"
                    [invalid]="submitted() && !neighborhood().trim()"
                    [value]="neighborhood()"
                    (valueChange)="neighborhood.set($event)"
                  />
                </div>
              </div>
              <div class="field">
                <label for="checkout-reference">Referência (opcional)</label>
                <rnd-input
                  inputId="checkout-reference"
                  name="reference"
                  [value]="reference()"
                  (valueChange)="reference.set($event)"
                />
              </div>
            }
          </section>

          <section class="form-section" aria-labelledby="payment-title">
            <h2 id="payment-title">Pagamento de demonstração</h2>
            <fieldset class="choice-group">
              <legend>Forma de pagamento</legend>
              <label>
                <input
                  type="radio"
                  name="paymentMethod"
                  value="pix"
                  [ngModel]="paymentMethod()"
                  (ngModelChange)="paymentMethod.set($event)"
                />
                Pix (simulado)
              </label>
              <label>
                <input
                  type="radio"
                  name="paymentMethod"
                  value="card"
                  [ngModel]="paymentMethod()"
                  (ngModelChange)="paymentMethod.set($event)"
                />
                Cartão (simulado; sem dados financeiros reais)
              </label>
            </fieldset>
            <label class="field">
              <span>Resultado da simulação</span>
              <select
                class="select"
                name="paymentResult"
                [ngModel]="paymentResult()"
                (ngModelChange)="paymentResult.set($event)"
              >
                <option value="approved">Aprovado (aguarda conferência)</option>
                <option value="declined">Recusado (permite nova tentativa)</option>
                <option value="inconclusive">Inconclusivo (bloqueia duplicidade)</option>
              </select>
            </label>
          </section>

          @if (formError()) {
            <p class="form-error" role="alert">{{ formError() }}</p>
          }

          <rnd-button size="large" type="submit" [disabled]="unavailableLines().length > 0">
            Criar pedido · {{ format(totalInCents()) }}
          </rnd-button>
        </form>

        <aside class="checkout-summary" aria-labelledby="summary-heading">
          <h2 id="summary-heading">Resumo da sacola</h2>
          <ul>
            @for (line of cart.lines(); track line.key) {
              <li>
                <span>{{ line.quantity }} × {{ line.product.name }}</span>
                <strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
              </li>
            }
          </ul>
          <p class="summary-row">
            <span>Subtotal</span>
            <strong>{{ format(cart.subtotalInCents()) }}</strong>
          </p>
          @if (discountInCents() > 0) {
            <p class="summary-row summary-row--discount">
              <span>Desconto ({{ promoEvaluation().promotion?.code }})</span>
              <strong>− {{ format(discountInCents()) }}</strong>
            </p>
          }
          @if (fulfillmentType() === 'delivery' && location(); as selectedLocation) {
            <p class="summary-row">
              <span>Taxa de entrega demonstrativa</span>
              <strong>{{ format(selectedLocation.deliveryFeeInCents) }}</strong>
            </p>
          }
          <p class="summary-total">
            <span>Total demonstrativo</span><strong>{{ format(totalInCents()) }}</strong>
          </p>
          <p class="summary-note">
            Pagamento aprovado encaminha o pedido para conferência da equipe antes da cozinha.
          </p>
        </aside>
      </div>
    } @else {
      <section class="empty-state">
        <h2>Sua sacola está vazia</h2>
        <p>Adicione produtos disponíveis antes de finalizar o checkout.</p>
        <a class="checkout-action checkout-action--primary" routerLink="/cardapio"
          >Explorar cardápio</a
        >
      </section>
    }
  `,
  styleUrl: './checkout-page.scss',
})
export class CheckoutPage {
  protected readonly cart = inject(MockCartService);
  protected readonly locations = inject(MockLocationService);
  protected readonly auth = inject(MockCustomerAuthService);
  private readonly catalog = inject(MockCatalogService);
  private readonly promotions = inject(MockPromotionService);
  private readonly orders = inject(MockOrderService);
  private readonly router = inject(Router);
  protected readonly format = formatBRL;

  protected readonly locationId = signal(this.locations.selectedLocationId());
  protected readonly fulfillmentType = signal<FulfillmentType>('pickup');
  protected readonly paymentMethod = signal<PaymentMethod>('pix');
  protected readonly paymentResult = signal<PaymentResult>('approved');
  protected readonly customerName = signal(
    this.auth.currentCustomer()?.name ?? 'Cliente de demonstração',
  );
  protected readonly customerEmail = signal(
    this.auth.currentCustomer()?.email ?? 'cliente.demo@exemplo.invalid',
  );
  protected readonly customerPhone = signal(this.auth.currentCustomer()?.phone ?? '');
  protected readonly street = signal('');
  protected readonly number = signal('');
  protected readonly neighborhood = signal('');
  protected readonly reference = signal('');
  protected readonly submitted = signal(false);
  protected readonly formError = signal('');
  private readonly dismissedDeclinedOrderId = signal('');

  protected readonly latestOrder = this.orders.latestOrder;
  protected readonly unresolvedOrder = computed(() => {
    const order = this.latestOrder();
    return order?.paymentStatus === 'inconclusive' ? order : null;
  });
  protected readonly declinedOrder = computed(() => {
    const order = this.latestOrder();
    if (!order || order.paymentStatus !== 'declined') return null;
    if (order.id === this.dismissedDeclinedOrderId()) return null;
    return order;
  });

  protected readonly location = computed(() => this.locations.findById(this.locationId()));
  protected readonly unavailableLines = computed(() =>
    this.cart.unavailableLinesForLocation(this.catalog, this.locationId()),
  );
  protected readonly promoEvaluation = computed(() => {
    const code = this.cart.appliedPromotionCode();
    if (!code) return { valid: false, discountInCents: 0 };
    return this.promotions.evaluate(code, this.cart.lines(), this.locationId());
  });
  protected readonly discountInCents = computed(() =>
    this.promoEvaluation().valid ? this.promoEvaluation().discountInCents : 0,
  );
  protected readonly deliveryFeeInCents = computed(() =>
    this.fulfillmentType() === 'delivery' ? (this.location()?.deliveryFeeInCents ?? 0) : 0,
  );
  protected readonly totalInCents = computed(() =>
    Math.max(1, this.cart.subtotalInCents() + this.deliveryFeeInCents() - this.discountInCents()),
  );

  constructor() {
    effect(() => {
      const customer = this.auth.currentCustomer();
      if (customer) {
        this.customerName.set(customer.name);
        this.customerEmail.set(customer.email);
        this.customerPhone.set(customer.phone);
      }
    });
  }

  protected isEmailValid(): boolean {
    return /^\S+@\S+\.\S+$/.test(this.customerEmail().trim());
  }

  protected onLocationChange(nextLocationId: string): void {
    this.locationId.set(nextLocationId);
    this.locations.selectLocation(nextLocationId);
    this.cart.syncPricesForLocation(this.catalog, nextLocationId);
    const nextLocation = this.locations.findById(nextLocationId);
    if (!nextLocation?.deliveryAvailable && this.fulfillmentType() === 'delivery') {
      this.fulfillmentType.set('pickup');
    }
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.formError.set('');

    if (this.unavailableLines().length > 0) {
      this.formError.set('Remova os itens indisponíveis na unidade antes de continuar.');
      return;
    }

    const location = this.location();
    if (!location || (this.fulfillmentType() === 'delivery' && !location.deliveryAvailable)) {
      this.formError.set('Escolha uma forma de recebimento disponível para esta unidade.');
      return;
    }

    if (this.customerName().trim().length < 2 || !this.isEmailValid()) {
      this.formError.set('Informe nome válido e e-mail válido para continuar.');
      return;
    }

    if (
      this.fulfillmentType() === 'delivery' &&
      (!this.street().trim() || !this.number().trim() || !this.neighborhood().trim())
    ) {
      this.formError.set('Preencha rua, número e bairro para a entrega demonstrativa.');
      return;
    }

    if (this.unresolvedOrder()) {
      this.formError.set('Resolva o pagamento inconclusivo antes de fazer outra tentativa.');
      return;
    }

    try {
      const order = await this.orders.create(
        this.customerName(),
        this.customerEmail(),
        this.customerPhone(),
        this.paymentMethod(),
        this.totalInCents(),
        this.cart.lines().map((line) => ({ ...line, selectedOptions: [...line.selectedOptions] })),
        location,
        this.fulfillmentType(),
        this.fulfillmentType() === 'delivery'
          ? {
              street: this.street(),
              number: this.number(),
              neighborhood: this.neighborhood(),
              reference: this.reference() || undefined,
            }
          : undefined,
        {
          customerId: this.auth.currentCustomer()?.id,
          promotionCode: this.promoEvaluation().valid
            ? this.promoEvaluation().promotion?.code
            : undefined,
          discountInCents: this.discountInCents(),
        },
      );

      this.dismissedDeclinedOrderId.set('');
      if (
        !(await this.orders.simulatePayment(order.id, this.paymentResult(), this.paymentMethod()))
      ) {
        this.formError.set('Não foi possível concluir a simulação do pagamento.');
        return;
      }

      if (this.paymentResult() === 'approved') {
        this.cart.clear();
        void this.router.navigate(['/pedidos', order.id]);
      }
    } catch {
      this.formError.set(
        'Não foi possível salvar o pedido demonstrativo. Confira os dados e tente novamente.',
      );
    }
  }

  protected async retryPayment(): Promise<void> {
    this.formError.set('');
    const order = this.declinedOrder();
    if (!order || order.paymentStatus !== 'declined') return;
    try {
      const succeeded = await this.orders.simulatePayment(
        order.id,
        this.paymentResult(),
        this.paymentMethod(),
      );
      if (!succeeded) {
        this.formError.set('Não foi possível repetir a tentativa neste estado.');
        return;
      }
      if (this.paymentResult() === 'approved') {
        this.cart.clear();
        void this.router.navigate(['/pedidos', order.id]);
      }
    } catch {
      this.formError.set('Não foi possível salvar a atualização do pagamento. Tente novamente.');
    }
  }

  protected dismissDeclined(): void {
    const order = this.declinedOrder();
    if (order) this.dismissedDeclinedOrderId.set(order.id);
    this.formError.set('');
  }

  protected async resolvePending(orderId: string, result: 'approved' | 'declined'): Promise<void> {
    this.formError.set('');
    try {
      const succeeded = await this.orders.resolveInconclusivePayment(orderId, result);
      if (!succeeded) {
        this.formError.set('O resultado deste pagamento já foi resolvido.');
        return;
      }
      if (result === 'approved') {
        this.cart.clear();
        void this.router.navigate(['/pedidos', orderId]);
      }
    } catch {
      this.formError.set('Não foi possível salvar o resultado do pagamento. Tente novamente.');
    }
  }
}
