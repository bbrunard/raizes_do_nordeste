import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CartLine, MockOrderService, OrderStatus, PaymentStatus, formatBRL } from '@raizes/data';
import { RndAlert, RndButton, RndStatusBadge, StatusTone } from '@raizes/ui';

interface TrackingStep {
  readonly status: OrderStatus;
  readonly title: string;
  readonly description: string;
}

const TRACKING_STEPS: readonly TrackingStep[] = [
  {
    status: 'awaiting_review',
    title: 'Aguardando conferência',
    description: 'A unidade precisa revisar o pedido antes de enviá-lo à cozinha.',
  },
  {
    status: 'confirmed',
    title: 'Pedido confirmado',
    description: 'A unidade confirmou os itens e as informações do pedido.',
  },
  {
    status: 'preparing',
    title: 'Em preparo',
    description: 'A cozinha iniciou a preparação do pedido.',
  },
  {
    status: 'ready',
    title: 'Pronto para retirada',
    description: 'A unidade informará quando o pedido estiver disponível.',
  },
  { status: 'completed', title: 'Concluído', description: 'O pedido foi finalizado.' },
];

@Component({
  selector: 'rnd-order-tracking-page',
  imports: [RouterLink, RndAlert, RndButton, RndStatusBadge],
  template: `
    @if (order(); as current) {
      <a class="back-link" routerLink="/cardapio">← Voltar ao cardápio</a>
      <div class="tracking-heading">
        <div>
          <p class="eyebrow">ACOMPANHAMENTO</p>
          <h1>Pedido {{ current.id }}</h1>
          <p>Olá, {{ current.customerName }}. Veja as etapas deste pedido de demonstração.</p>
        </div>
        <rnd-status-badge [tone]="paymentTone(current.paymentStatus)">{{
          paymentLabel(current.paymentStatus)
        }}</rnd-status-badge>
      </div>
      <rnd-alert class="demo-notice" tone="warning"
        ><strong>Pedido local de demonstração.</strong> Ele não foi enviado à unidade. A fila do
        Admin é independente e não sincroniza com o Customer.</rnd-alert
      >
      <section class="timeline-card" aria-labelledby="timeline-title">
        <h2 id="timeline-title">Etapas do pedido</h2>
        @if (current.status === 'cancelled') {
          <p class="cancelled-state">Este pedido de demonstração foi cancelado.</p>
        } @else {
          <ol class="timeline">
            @for (step of steps; track step.status; let index = $index) {
              <li
                [class.is-complete]="index < currentIndex(current.status)"
                [class.is-current]="index === currentIndex(current.status)"
                [attr.aria-current]="index === currentIndex(current.status) ? 'step' : null"
              >
                <span class="timeline__marker" aria-hidden="true">
                  @if (index < currentIndex(current.status)) {
                    ✓
                  } @else {
                    {{ index + 1 }}
                  }
                </span>
                <div>
                  <h3>
                    {{
                      step.status === 'ready' && current.fulfillmentType === 'delivery'
                        ? 'Saiu para entrega'
                        : step.title
                    }}
                  </h3>
                  <p>
                    {{
                      step.status === 'ready' && current.fulfillmentType === 'delivery'
                        ? 'A unidade marcou o pedido como enviado para entrega.'
                        : step.description
                    }}
                  </p>
                </div>
              </li>
            }
          </ol>
        }
      </section>
      <section class="order-details" aria-labelledby="details-title">
        <h2 id="details-title">Resumo</h2>
        <p class="payment-state">Pagamento: {{ paymentLabel(current.paymentStatus) }}</p>
        <div class="fulfillment-details">
          <strong>{{ current.storeLocation.name }}</strong><span
            >{{ current.storeLocation.city }}/{{ current.storeLocation.state }} ·
            {{
              current.fulfillmentType === 'pickup' ? 'Retirada na unidade' : 'Entrega demonstrativa'
            }}</span
          >
          @if (current.deliveryAddress; as address) {
            <span
              >{{ address.street }}, {{ address.number }} · {{ address.neighborhood }}
              @if (address.reference) {
                · {{ address.reference }}
              }
            </span>
          }
        </div>
        @for (line of current.items ?? []; track line.key) {
          <div class="detail-line">
            <span
              >{{ line.quantity }} × {{ line.product.name }}
              @if (line.selectedOptions.length) {
                <small>{{ optionSummary(line) }}</small>
              }</span
            ><strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
          </div>
        }
        @if (current.fulfillmentType === 'delivery') {
          <div class="detail-line">
            <span>Taxa demonstrativa de entrega</span
            ><strong>{{ format(current.storeLocation.deliveryFeeInCents) }}</strong>
          </div>
        }
        <div class="detail-total">
          <span>Total demonstrativo</span><strong>{{ format(current.totalInCents) }}</strong>
        </div>
      </section>
      <p class="workflow-note">
        Pedidos pagos ainda aguardam conferência. A fila da cozinha recebe somente pedidos que a
        equipe confirmou.
      </p>
      <rnd-button variant="secondary" (click)="backToMenu()">Voltar ao cardápio</rnd-button>
    } @else {
      <section class="not-found">
        <rnd-status-badge tone="warning">Sessão de demonstração</rnd-status-badge>
        <h1>Pedido não disponível</h1>
        <p>Pedidos locais desaparecem quando a sessão é reiniciada.</p>
        <rnd-button (click)="backToMenu()">Abrir cardápio</rnd-button>
      </section>
    }
  `,
  styleUrl: './order-tracking-page.scss',
})
export class OrderTrackingPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly orderService = inject(MockOrderService);
  private readonly routeParams = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly orderId = computed(() => this.routeParams().get('id') ?? '');
  protected readonly order = computed(() => this.orderService.findById(this.orderId()));
  protected readonly steps = TRACKING_STEPS;
  protected readonly format = formatBRL;

  protected optionSummary(item: CartLine): string {
    return item.selectedOptions.map((option) => option.optionName).join(', ');
  }

  protected currentIndex(status: OrderStatus): number {
    return TRACKING_STEPS.findIndex((step) => step.status === status);
  }

  protected paymentLabel(status: PaymentStatus): string {
    return (
      {
        approved: 'Aprovado · demonstração',
        processing: 'Em processamento',
        inconclusive: 'Confirmação inconclusiva',
        declined: 'Não aprovado',
        refunded: 'Estornado',
      }[status] ?? 'Não informado'
    );
  }

  protected paymentTone(status: PaymentStatus): StatusTone {
    if (status === 'approved') return 'success';
    if (status === 'declined' || status === 'refunded') return 'danger';
    return 'warning';
  }

  protected backToMenu(): void {
    void this.router.navigate(['/cardapio']);
  }
}
