import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CartLine,
  MockOrderService,
  OrderFeedback,
  OrderStatus,
  PaymentStatus,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge, StatusTone } from '@raizes/ui';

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
  imports: [FormsModule, RouterLink, RndAlert, RndButton, RndInput, RndStatusBadge],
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

      <rnd-alert class="demo-notice" tone="warning">
        <strong>Pedido local de demonstração.</strong> Ele não foi enviado à unidade. A fila do
        Admin é independente e não sincroniza automaticamente com o Customer.
      </rnd-alert>

      @if (actionFeedback()) {
        <rnd-alert class="demo-notice" tone="info" role="status">
          {{ actionFeedback() }}
        </rnd-alert>
      }

      <section class="timeline-card" aria-labelledby="timeline-title">
        <h2 id="timeline-title">Etapas do pedido</h2>
        @if (current.status === 'cancelled') {
          <div class="cancelled-state">
            <strong>Este pedido de demonstração foi cancelado.</strong>
            @if (current.cancellationReason) {
              <p>Motivo: {{ current.cancellationReason }}</p>
            }
            @if (current.refundStatus && current.refundStatus !== 'none') {
              <p>Estorno demonstrativo: {{ refundLabel(current.refundStatus) }}</p>
            }
            @if (current.paymentStatus === 'inconclusive') {
              <p>
                O pagamento estava inconclusivo no cancelamento. Caso venha a ser aprovado, um
                estorno será necessário:
              </p>
              <div class="late-payment-actions">
                <rnd-button
                  size="compact"
                  (click)="resolveLateInconclusive(current.id, 'approved')"
                  >Simular aprovação posterior</rnd-button
                >
                <rnd-button
                  size="compact"
                  variant="secondary"
                  (click)="resolveLateInconclusive(current.id, 'declined')"
                  >Simular recusa posterior</rnd-button
                >
              </div>
            }
          </div>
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
          <strong>{{ current.storeLocation.name }}</strong>
          <span>
            {{ current.storeLocation.city }}/{{ current.storeLocation.state }} ·
            {{
              current.fulfillmentType === 'pickup' ? 'Retirada na unidade' : 'Entrega demonstrativa'
            }}
          </span>
          @if (current.deliveryAddress; as address) {
            <span>
              {{ address.street }}, {{ address.number }} · {{ address.neighborhood }}
              @if (address.reference) {
                · {{ address.reference }}
              }
            </span>
          }
        </div>
        @for (line of current.items ?? []; track line.key) {
          <div class="detail-line">
            <span>
              {{ line.quantity }} × {{ line.product.name }}
              @if (line.selectedOptions.length) {
                <small>{{ optionSummary(line) }}</small>
              }
            </span>
            <strong>{{ format(line.unitPriceInCents * line.quantity) }}</strong>
          </div>
        }
        @if (current.discountInCents && current.discountInCents > 0) {
          <div class="detail-line detail-line--discount">
            <span>Desconto promocional ({{ current.promotionCode }})</span>
            <strong>− {{ format(current.discountInCents) }}</strong>
          </div>
        }
        @if (current.fulfillmentType === 'delivery') {
          <div class="detail-line">
            <span>Taxa demonstrativa de entrega</span>
            <strong>{{ format(current.storeLocation.deliveryFeeInCents) }}</strong>
          </div>
        }
        <div class="detail-total">
          <span>Total demonstrativo</span><strong>{{ format(current.totalInCents) }}</strong>
        </div>

        @if (current.status !== 'completed' && current.status !== 'cancelled') {
          <div class="cancel-box">
            @if (current.cancellationRequested) {
              <rnd-alert tone="warning">
                <strong>Solicitação de cancelamento enviada para análise administrativa.</strong>
                <p>Motivo informado: {{ current.cancellationReason }}</p>
              </rnd-alert>
            } @else {
              <h3>Precisa cancelar?</h3>
              <p>
                {{
                  current.status === 'awaiting_review'
                    ? 'Como a equipe ainda não confirmou o pedido, você pode cancelar diretamente nesta demonstração.'
                    : 'Este pedido já foi confirmado; o cancelamento seguirá para avaliação administrativa.'
                }}
              </p>
              <div class="cancel-controls">
                <rnd-input
                  inputId="cancel-reason"
                  placeholder="Motivo do cancelamento (opcional)"
                  [value]="cancelReason()"
                  (valueChange)="cancelReason.set($event)"
                />
                <rnd-button
                  size="compact"
                  variant="danger"
                  (click)="requestCancellation(current.id)"
                >
                  {{
                    current.status === 'awaiting_review'
                      ? 'Cancelar pedido'
                      : 'Solicitar cancelamento'
                  }}
                </rnd-button>
              </div>
            }
          </div>
        }
      </section>

      @if (current.status === 'completed' || current.status === 'cancelled') {
        <section class="order-details" aria-labelledby="feedback-title">
          <h2 id="feedback-title">Avaliação ou reclamação (demonstração)</h2>
          @if (current.feedback; as fb) {
            <div class="feedback-saved">
              <rnd-status-badge [tone]="fb.kind === 'evaluation' ? 'success' : 'warning'">
                {{ fb.kind === 'evaluation' ? 'Avaliação' : 'Reclamação' }} · {{ fb.rating }}/5
              </rnd-status-badge>
              <p>{{ fb.comment }}</p>
            </div>
          } @else {
            <div class="feedback-form">
              <div class="feedback-row">
                <label>
                  <span>Tipo</span>
                  <select
                    class="select"
                    name="fbKind"
                    [ngModel]="feedbackKind()"
                    (ngModelChange)="feedbackKind.set($event)"
                  >
                    <option value="evaluation">Avaliação</option>
                    <option value="complaint">Reclamação</option>
                  </select>
                </label>
                <label>
                  <span>Nota</span>
                  <select
                    class="select"
                    name="fbRating"
                    [ngModel]="feedbackRating()"
                    (ngModelChange)="setFeedbackRating($event)"
                  >
                    <option [value]="5">5 · Excelente</option>
                    <option [value]="4">4 · Bom</option>
                    <option [value]="3">3 · Regular</option>
                    <option [value]="2">2 · Ruim</option>
                    <option [value]="1">1 · Muito ruim</option>
                  </select>
                </label>
              </div>
              <label class="feedback-comment">
                <span>Comentário</span>
                <textarea
                  rows="3"
                  maxlength="280"
                  placeholder="Conte como foi sua experiência demonstrativa..."
                  [value]="feedbackComment()"
                  (input)="feedbackComment.set($any($event.target).value)"
                ></textarea>
              </label>
              <rnd-button
                size="compact"
                [disabled]="!feedbackComment().trim()"
                (click)="sendFeedback(current.id)"
              >
                Registrar relato demonstrativo
              </rnd-button>
            </div>
          }
        </section>
      }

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

  protected readonly cancelReason = signal('');
  protected readonly actionFeedback = signal('');
  protected readonly feedbackKind = signal<OrderFeedback['kind']>('evaluation');
  protected readonly feedbackRating = signal<OrderFeedback['rating']>(5);
  protected readonly feedbackComment = signal('');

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

  protected refundLabel(status: string): string {
    return (
      {
        requested: 'Solicitado (em análise demonstrativa)',
        processing: 'Em processamento',
        partial: 'Estorno parcial',
        refunded: 'Concluído',
      }[status] ?? status
    );
  }

  protected async requestCancellation(orderId: string): Promise<void> {
    try {
      const result = await this.orderService.cancelByCustomer(orderId, this.cancelReason());
      if (!result.ok) {
        this.actionFeedback.set('Não foi possível registrar o cancelamento neste estado.');
        return;
      }
      this.actionFeedback.set(
        result.outcome === 'cancelled'
          ? 'Pedido cancelado diretamente antes da conferência.'
          : 'Solicitação de cancelamento registrada para avaliação administrativa.',
      );
    } catch {
      this.actionFeedback.set('Não foi possível salvar o cancelamento. Tente novamente.');
    }
  }

  protected async resolveLateInconclusive(orderId: string, result: 'approved' | 'declined'): Promise<void> {
    try {
      if (await this.orderService.resolveInconclusivePayment(orderId, result)) {
        this.actionFeedback.set(
          result === 'approved'
            ? 'Pagamento aprovado após cancelamento: estorno demonstrativo sinalizado como solicitado.'
            : 'Pagamento recusado após cancelamento: nenhuma cobrança será mantida.',
        );
      }
    } catch {
      this.actionFeedback.set('Não foi possível salvar o resultado do pagamento. Tente novamente.');
    }
  }

  protected setFeedbackRating(value: unknown): void {
    const parsed = Number(value);
    if (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4 || parsed === 5) {
      this.feedbackRating.set(parsed);
    }
  }

  protected async sendFeedback(orderId: string): Promise<void> {
    try {
      const ok = await this.orderService.submitFeedback(
        orderId,
        this.feedbackRating(),
        this.feedbackKind(),
        this.feedbackComment(),
      );
      if (ok) this.actionFeedback.set('Relato demonstrativo registrado no pedido.');
    } catch {
      this.actionFeedback.set('Não foi possível salvar o relato. Tente novamente.');
    }
  }

  protected backToMenu(): void {
    void this.router.navigate(['/cardapio']);
  }
}
