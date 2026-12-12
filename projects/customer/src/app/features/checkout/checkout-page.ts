import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  FulfillmentType,
  MockCartService,
  MockLocationService,
  MockOrderService,
  PaymentMethod,
  PaymentStatus,
  StoreLocation,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge } from '@raizes/ui';

type PaymentResult = 'approved' | 'declined' | 'inconclusive';

@Component({
  selector: 'rnd-checkout-page',
  imports: [FormsModule, RouterLink, RndAlert, RndButton, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">FINALIZAR PEDIDO</p>
        <h1>Checkout demonstrativo</h1>
        <p class="lead">Confira os dados e escolha um resultado de pagamento simulado.</p>
      </div>
      <rnd-status-badge tone="warning">Sem cobrança real</rnd-status-badge>
    </div>
    <rnd-alert tone="warning"
      ><strong>Simulação local.</strong> Os dados e pedidos ficam apenas nesta sessão. Nenhuma
      cobrança é enviada e o Admin não recebe estes pedidos.</rnd-alert
    >

    @if (unresolvedOrder(); as order) {
      <section class="payment-result payment-result--inconclusive" aria-live="polite">
        <div class="payment-result__icon" aria-hidden="true">!</div>
        <span class="payment-result__eyebrow">Pagamento em verificação</span>
        <h2>Estamos verificando seu pagamento.</h2>
        <p>
          O resultado de {{ order.id }} é inconclusivo. Para evitar uma nova tentativa duplicada,
          confirme o resultado desta simulação antes de continuar.
        </p>

        <div class="checkout-actions">
          <rnd-button (click)="resolvePending(order.id, 'approved')"
            >Simular aprovação confirmada</rnd-button
          >
          <rnd-button variant="secondary" (click)="resolvePending(order.id, 'declined')"
            >Simular recusa confirmada</rnd-button
          >
        </div>
      </section>
    } @else if (latestOrder()?.paymentStatus === 'declined') {
      <section class="payment-result payment-result--declined" aria-live="polite">
        <div class="payment-result__icon" aria-hidden="true">×</div>
        <span class="payment-result__eyebrow">Pagamento recusado</span>
        <h2>Não foi possível aprovar seu pagamento.</h2>
        <p>
          O pedido {{ latestOrder()?.id }} foi criado localmente, mas a simulação foi recusada.
          Confira os dados ou escolha outra forma de pagamento para tentar novamente.
        </p>

        <label class="field">
          <span>Novo resultado simulado</span>
          <select name="retryResult" [(ngModel)]="paymentResult">
            <option value="approved">Aprovado</option>
            <option value="declined">Recusado</option>
            <option value="inconclusive">Inconclusivo</option>
          </select>
        </label>

        <div class="checkout-actions">
          <rnd-button (click)="retryPayment()">Tentar novamente</rnd-button>
          <a class="checkout-action checkout-action--secondary" routerLink="/conta"
            >Ver histórico</a
          >
        </div>
      </section>
    } @else if (latestOrder()?.paymentStatus === 'approved' && !cart.lines().length) {
      <section class="payment-result payment-result--approved" aria-live="polite">
        <div class="payment-result__icon" aria-hidden="true">✓</div>
        <span class="payment-result__eyebrow">Pagamento aprovado</span>
        <h2>Pagamento aprovado na demonstração!</h2>
        <p>O pedido {{ latestOrder()?.id }} está no histórico desta sessão.</p>
        <a
          class="checkout-action checkout-action--primary"
          [routerLink]="['/pedidos', latestOrder()?.id]"
          >Acompanhar pedido</a
        >
      </section>
    } @else if (latestOrder()?.paymentStatus === 'approved' && !cart.lines().length) {
      <section class="payment-result" aria-live="polite">
        <h2>Pagamento aprovado na demonstração</h2>
        <p>O pedido {{ latestOrder()?.id }} está no histórico desta sessão.</p>
        <a
          class="checkout-action checkout-action--primary"
          [routerLink]="['/pedidos', latestOrder()?.id]"
          >Acompanhar pedido</a
        >
      </section>
    } @else if (cart.lines().length) {
      <div class="checkout-layout">
        <form class="checkout-form" #checkoutForm="ngForm" (ngSubmit)="submit()">
          <section class="form-section" aria-labelledby="contact-title">
            <h2 id="contact-title">Contato demonstrativo</h2>
            <label class="field"
              ><span>Nome</span
              ><input
                name="customerName"
                [(ngModel)]="customerName"
                required
                minlength="2"
                autocomplete="name"
            /></label>
            <label class="field"
              ><span>E-mail</span
              ><input
                name="customerEmail"
                [(ngModel)]="customerEmail"
                required
                type="email"
                autocomplete="email"
            /></label>
            <label class="field"
              ><span>Telefone (opcional)</span
              ><input
                name="customerPhone"
                [(ngModel)]="customerPhone"
                type="tel"
                autocomplete="tel"
            /></label>
          </section>

          <section class="form-section" aria-labelledby="fulfillment-title">
            <h2 id="fulfillment-title">Recebimento</h2>
            <label class="field"
              ><span>Unidade demonstrativa</span
              ><select name="locationId" [(ngModel)]="locationId">
                <option [value]="locations.locations[0].id">
                  {{ locations.locations[0].name }}
                </option>
              </select></label
            >
            <fieldset class="choice-group">
              <legend>Como deseja receber?</legend>
              <label
                ><input
                  type="radio"
                  name="fulfillment"
                  value="pickup"
                  [(ngModel)]="fulfillmentType"
                />
                Retirada na unidade</label
              >
              @if (location()?.deliveryAvailable) {
                <label
                  ><input
                    type="radio"
                    name="fulfillment"
                    value="delivery"
                    [(ngModel)]="fulfillmentType"
                  />
                  Entrega demonstrativa</label
                >
              }
            </fieldset>
            @if (fulfillmentType === 'delivery') {
              <label class="field"
                ><span>Rua</span
                ><input name="street" [(ngModel)]="street" required autocomplete="street-address"
              /></label>
              <div class="field-row">
                <label class="field"
                  ><span>Número</span><input name="number" [(ngModel)]="number" required /></label
                ><label class="field"
                  ><span>Bairro</span
                  ><input name="neighborhood" [(ngModel)]="neighborhood" required
                /></label>
              </div>
              <label class="field"
                ><span>Referência (opcional)</span><input name="reference" [(ngModel)]="reference"
              /></label>
            }
          </section>

          <section class="form-section" aria-labelledby="payment-title">
            <h2 id="payment-title">Pagamento de demonstração</h2>
            <fieldset class="choice-group">
              <legend>Forma de pagamento</legend>
              <label
                ><input type="radio" name="paymentMethod" value="pix" [(ngModel)]="paymentMethod" />
                Pix (simulado)</label
              >
              <label
                ><input
                  type="radio"
                  name="paymentMethod"
                  value="card"
                  [(ngModel)]="paymentMethod"
                />
                Cartão (simulado; sem dados do cartão)</label
              >
            </fieldset>
            <label class="field"
              ><span>Resultado da simulação</span
              ><select name="paymentResult" [(ngModel)]="paymentResult">
                <option value="approved">Aprovado</option>
                <option value="declined">Recusado</option>
                <option value="inconclusive">Inconclusivo</option>
              </select></label
            >
          </section>
          <p class="form-error" role="alert">{{ formError() }}</p>
          <rnd-button size="large" type="submit">Criar pedido de demonstração</rnd-button>
        </form>

        <aside class="checkout-summary" aria-labelledby="summary-heading">
          <h2 id="summary-heading">Resumo da sacola</h2>
          <ul>
            @for (line of cart.lines(); track line.key) {
              <li>
                <span>{{ line.quantity }} × {{ line.product.name }}</span
                ><strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
              </li>
            }
          </ul>
          @if (fulfillmentType === 'delivery' && location(); as selectedLocation) {
            <p class="summary-row">
              <span>Taxa de entrega demonstrativa</span
              ><strong>{{ format(selectedLocation.deliveryFeeInCents) }}</strong>
            </p>
          }
          <p class="summary-total">
            <span>Total demonstrativo</span><strong>{{ format(totalInCents()) }}</strong>
          </p>
        </aside>
      </div>
    } @else {
      <section class="empty-state">
        <h2>Sua sacola está vazia</h2>
        <p>Adicione produtos antes de finalizar a simulação.</p>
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
  private readonly orders = inject(MockOrderService);
  private readonly router = inject(Router);
  protected readonly format = formatBRL;
  protected locationId = this.locations.selectedLocationId();
  protected fulfillmentType: FulfillmentType = 'pickup';
  protected paymentMethod: PaymentMethod = 'pix';
  protected paymentResult: PaymentResult = 'approved';
  protected customerName = 'Cliente de demonstração';
  protected customerEmail = 'cliente.demo@exemplo.invalid';
  protected customerPhone = '';
  protected street = '';
  protected number = '';
  protected neighborhood = '';
  protected reference = '';
  protected readonly formError = signal('');
  protected readonly latestOrder = this.orders.latestOrder;
  protected readonly unresolvedOrder = computed(() => {
    const order = this.latestOrder();
    return order?.paymentStatus === 'inconclusive' ? order : null;
  });
  protected readonly location = computed(() => this.locations.findById(this.locationId));
  protected readonly totalInCents = computed(
    () =>
      this.cart.subtotalInCents() +
      (this.fulfillmentType === 'delivery' ? (this.location()?.deliveryFeeInCents ?? 0) : 0),
  );

  protected submit(): void {
    this.formError.set('');
    const location = this.location();
    if (!location || (this.fulfillmentType === 'delivery' && !location.deliveryAvailable)) {
      this.formError.set('Escolha uma forma de recebimento disponível para esta unidade.');
      return;
    }
    const activeOrder = this.latestOrder();
    if (activeOrder?.paymentStatus === 'inconclusive') {
      this.formError.set('Resolva o resultado inconclusivo antes de fazer outra tentativa.');
      return;
    }
    if (activeOrder?.paymentStatus === 'declined') {
      this.retryPayment();
      return;
    }
    try {
      const order = this.orders.create(
        this.customerName,
        this.customerEmail,
        this.customerPhone,
        this.paymentMethod,
        this.totalInCents(),
        this.cart.lines().map((line) => ({ ...line, selectedOptions: [...line.selectedOptions] })),
        location,
        this.fulfillmentType,
        this.fulfillmentType === 'delivery'
          ? {
              street: this.street,
              number: this.number,
              neighborhood: this.neighborhood,
              reference: this.reference || undefined,
            }
          : undefined,
      );
      if (!this.orders.simulatePayment(order.id, this.paymentResult)) {
        this.formError.set('Não foi possível concluir a simulação do pagamento.');
        return;
      }
      if (this.paymentResult === 'approved') {
        this.cart.clear();
        void this.router.navigate(['/pedidos', order.id]);
      }
    } catch {
      this.formError.set('Confira seus dados e tente criar o pedido novamente.');
    }
  }

  protected retryPayment(): void {
    const order = this.latestOrder();
    if (!order || order.paymentStatus !== 'declined') return;
    const succeeded = this.orders.simulatePayment(order.id, this.paymentResult);
    if (!succeeded) {
      this.formError.set('Não foi possível repetir a tentativa neste estado.');
      return;
    }
    if (this.paymentResult === 'approved') {
      this.cart.clear();
      void this.router.navigate(['/pedidos', order.id]);
    }
  }

  protected resolvePending(orderId: string, result: 'approved' | 'declined'): void {
    const succeeded = this.orders.resolveInconclusivePayment(orderId, result);
    if (!succeeded) {
      this.formError.set('O resultado deste pagamento já foi resolvido.');
      return;
    }
    if (result === 'approved') {
      this.cart.clear();
      void this.router.navigate(['/pedidos', orderId]);
    }
  }
}
