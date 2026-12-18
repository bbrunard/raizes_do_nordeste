import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CartLine,
  MockOrderService,
  MockCatalogService,
  OrderFeedback,
  OrderSummary,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductModifierGroup,
  ProductModifierOption,
  SelectedProductOption,
  SubstitutionKind,
  SubstitutionStatus,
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
        <strong>Pedido de demonstração.</strong> Com pagamento aprovado, ele fica disponível para
        conferência no Admin quando os dois aplicativos estão abertos na mesma origem do navegador.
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
                <rnd-button size="compact" (click)="resolveLateInconclusive(current.id, 'approved')"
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
        @if (current.paymentStatus === 'approved' && current.substitution; as substitution) {
          <section class="substitution-offer" aria-labelledby="substitution-title">
            <div class="substitution-offer__heading">
              <h3 id="substitution-title">Sua solicitação de alteração</h3>
              <rnd-status-badge [tone]="substitutionTone(substitution.status)">
                {{ substitutionLabel(substitution.status) }}
              </rnd-status-badge>
            </div>
            <p>{{ substitution.reason }}</p>
            <div class="substitution-comparison">
              <span>{{ substitution.originalProductName }}</span>
              <span aria-hidden="true">{{
                substitution.kind === 'add_product' || substitution.kind === 'add_modifiers'
                  ? '+'
                  : '→'
              }}</span>
              <strong>{{ substitution.suggestedProductName }}</strong>
            </div>
            @if (substitution.selectedOptions?.length) {
              <p>
                Adicionais selecionados:
                {{ selectedOptionsLabel(substitution.selectedOptions ?? []) }}
              </p>
            }
            <p class="substitution-price">
              Valor da alteração:
              <strong>{{ differenceLabel(substitutionTotalDifference(substitution)) }}</strong>
              @if (substitutionTotalDifference(substitution) > 0) {
                · acréscimo cobrado após aprovação do Admin
              } @else if (substitutionTotalDifference(substitution) < 0) {
                · diferença a estornar após aprovação do Admin
              }
            </p>
            @if (substitution.status === 'pending') {
              <p>
                Aguardando análise e decisão da equipe administrativa. O pedido ainda não foi
                alterado.
              </p>
            } @else if (substitution.status === 'declined' && substitution.kind) {
              <p class="substitution-result">
                Solicitação recusada pelo Admin. Os itens e valores originais do pedido foram
                mantidos.
              </p>
            } @else if (substitution.status === 'accepted' && substitution.kind) {
              <p class="substitution-result">Solicitação aprovada pelo Admin.</p>
            }
          </section>
        }
      </section>

      @if (canRequestSubstitution(current)) {
        <section class="order-details substitution-form" aria-labelledby="substitution-form-title">
          <h2 id="substitution-form-title">Solicitar alteração no pedido</h2>
          <p>Após enviar, a equipe Admin analisará e poderá aceitar ou recusar a solicitação.</p>
          <label>
            O que deseja alterar?
            <select class="select" [value]="proposalKind()" (change)="selectProposalKind($event)">
              <option value="replace">Trocar um produto</option>
              <option value="add_modifiers">Adicionar adicionais a um produto</option>
              <option value="add_product">Adicionar outro produto ao pedido</option>
            </select>
          </label>

          @if (proposalKind() !== 'add_product') {
            <label>
              Produto do pedido
              <select
                class="select"
                [value]="proposalItemKey()"
                (change)="selectProposalItem($event)"
              >
                <option value="">Selecione um produto</option>
                @for (item of current.items ?? []; track item.key) {
                  <option [value]="item.key">{{ item.quantity }} × {{ item.product.name }}</option>
                }
              </select>
            </label>
          }

          @if (proposalKind() !== 'add_modifiers') {
            <label>
              {{ proposalKind() === 'replace' ? 'Produto substituto' : 'Produto adicional' }}
              <select
                class="select"
                [value]="proposalProductId()"
                (change)="selectProposalProduct($event)"
              >
                <option value="">Selecione um produto</option>
                @for (product of availableProposalProducts(current); track product.id) {
                  <option [value]="product.id">
                    {{ product.name }} · {{ format(product.priceInCents ?? 0) }}
                  </option>
                }
              </select>
            </label>
          }

          @if (proposalKind() === 'add_product') {
            <label>
              Quantidade
              <input
                class="select"
                type="number"
                min="1"
                max="99"
                [value]="proposalQuantity()"
                (input)="setProposalQuantity($event)"
              />
            </label>
          }

          @if (proposalProduct(); as product) {
            @for (group of proposalModifierGroups(product); track group.id) {
              @if (proposalKind() !== 'add_modifiers' || !group.required) {
                <fieldset>
                  <legend>
                    {{ group.name }}
                    @if (group.required) {
                      (obrigatório)
                    }
                    @if (group.maxSelections) {
                      · máximo {{ group.maxSelections }}
                    }
                  </legend>
                  @for (option of group.options; track option.id) {
                    @if (!isExistingOption(option.id)) {
                      <label class="modifier-choice">
                        <input
                          [type]="group.selection === 'single' ? 'radio' : 'checkbox'"
                          [name]="'proposal-' + group.id"
                          [checked]="isProposalOptionSelected(option.id)"
                          (change)="toggleProposalOption(group, option, $event)"
                        />
                        <span>{{ option.name }}</span>
                        <strong>{{ differenceLabel(option.additionalPriceInCents) }}</strong>
                      </label>
                    }
                  }
                </fieldset>
              }
            }
          }

          @if (proposalItem(); as item) {
            @if (proposalKind() === 'add_modifiers') {
              <p>Produto: {{ item.product.name }} · quantidade: {{ item.quantity }}</p>
            }
          }
          @if (proposalPricePreview(); as preview) {
            <p class="substitution-price">
              Diferença estimada:
              <strong>{{ differenceLabel(preview.total) }}</strong>
              @if (preview.total > 0) {
                · acréscimo cobrado após aprovação do Admin
              } @else if (preview.total < 0) {
                · diferença a estornar após aprovação do Admin
              }
            </p>
          }
          <label>
            Observação (opcional)
            <textarea
              class="proposal-note"
              rows="2"
              maxlength="240"
              [value]="proposalReason()"
              (input)="setProposalReason($event)"
            ></textarea>
          </label>
          <rnd-button
            [disabled]="!canSubmitSubstitution(current) || substitutionActionInProgress()"
            (click)="submitSubstitutionRequest(current)"
          >
            Enviar para análise do Admin
          </rnd-button>
        </section>
      }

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
        @if (current.refundRequestedAmountInCents && current.refundRequestedAmountInCents > 0) {
          <div class="detail-line detail-line--discount">
            <span>Estorno parcial solicitado</span>
            <strong>{{ format(current.refundRequestedAmountInCents) }}</strong>
          </div>
        }
        @if (current.substitution?.complementaryChargeAmountInCents; as chargeAmount) {
          @if (chargeAmount > 0) {
            <div class="detail-line">
              <span>Acréscimo complementar simulado</span>
              <strong>{{ format(chargeAmount) }}</strong>
            </div>
          }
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
  private readonly catalog = inject(MockCatalogService);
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
  protected readonly substitutionActionInProgress = signal(false);
  protected readonly proposalKind = signal<SubstitutionKind>('replace');
  protected readonly proposalItemKey = signal('');
  protected readonly proposalProductId = signal('');
  protected readonly proposalOptionIds = signal<readonly string[]>([]);
  protected readonly proposalQuantity = signal(1);
  protected readonly proposalReason = signal('');
  protected readonly proposalItem = computed(() =>
    this.order()?.items?.find((item) => item.key === this.proposalItemKey()),
  );
  protected readonly proposalProduct = computed(() => {
    const current = this.order();
    if (!current) return undefined;
    if (this.proposalKind() === 'add_modifiers') {
      const item = this.proposalItem();
      return item
        ? this.catalog
            .forLocation(current.storeLocation.id)
            .find((product) => product.id === item.product.id)
        : undefined;
    }
    return this.availableProposalProducts(current).find(
      (product) => product.id === this.proposalProductId(),
    );
  });
  protected readonly proposalPricePreview = computed(() => {
    const product = this.proposalProduct();
    if (!product || !Number.isSafeInteger(product.priceInCents)) return null;
    const selected = this.selectedProposalOptions(product);
    if (!selected) return null;
    const optionsPrice = selected.reduce((sum, option) => sum + option.additionalPriceInCents, 0);
    const kind = this.proposalKind();
    const item = this.proposalItem();
    const unitDifference =
      kind === 'replace'
        ? (product.priceInCents ?? 0) + optionsPrice - (item?.unitPriceInCents ?? 0)
        : kind === 'add_modifiers'
          ? optionsPrice
          : (product.priceInCents ?? 0) + optionsPrice;
    const quantity = kind === 'add_product' ? this.proposalQuantity() : (item?.quantity ?? 0);
    if (!quantity || !Number.isSafeInteger(unitDifference * quantity)) return null;
    return { unit: unitDifference, total: unitDifference * quantity, quantity };
  });

  protected optionSummary(item: CartLine): string {
    return item.selectedOptions.map((option) => option.optionName).join(', ');
  }

  protected selectedOptionsLabel(options: readonly SelectedProductOption[]): string {
    return options.map((option) => option.optionName).join(', ');
  }

  protected canRequestSubstitution(order: OrderSummary): boolean {
    return (
      order.origin === 'customer' &&
      order.status === 'awaiting_review' &&
      order.paymentStatus === 'approved' &&
      order.substitution?.status !== 'pending'
    );
  }

  protected availableProposalProducts(order: OrderSummary): readonly Product[] {
    const original = this.proposalItem();
    return this.catalog
      .forLocation(order.storeLocation.id)
      .filter(
        (product) =>
          product.availability === 'available' &&
          Number.isSafeInteger(product.priceInCents) &&
          (this.proposalKind() !== 'replace' || product.id !== original?.product.id),
      );
  }

  protected proposalModifierGroups(product: Product): readonly ProductModifierGroup[] {
    return product.modifierGroups ?? [];
  }

  protected isExistingOption(optionId: string): boolean {
    return (
      this.proposalKind() === 'add_modifiers' &&
      !!this.proposalItem()?.selectedOptions.some((option) => option.optionId === optionId)
    );
  }

  protected isProposalOptionSelected(optionId: string): boolean {
    return this.proposalOptionIds().includes(optionId);
  }

  protected selectProposalKind(event: Event): void {
    this.proposalKind.set((event.target as HTMLSelectElement).value as SubstitutionKind);
    this.proposalProductId.set('');
    this.proposalItemKey.set('');
    this.proposalOptionIds.set([]);
    this.proposalQuantity.set(1);
  }

  protected selectProposalItem(event: Event): void {
    this.proposalItemKey.set((event.target as HTMLSelectElement).value);
    this.proposalOptionIds.set([]);
  }

  protected selectProposalProduct(event: Event): void {
    this.proposalProductId.set((event.target as HTMLSelectElement).value);
    this.proposalOptionIds.set([]);
  }

  protected toggleProposalOption(
    group: ProductModifierGroup,
    option: ProductModifierOption,
    event: Event,
  ): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.proposalOptionIds.update((ids) => {
      if (!checked) return ids.filter((id) => id !== option.id);
      const withoutGroup =
        group.selection === 'single'
          ? ids.filter((id) => !group.options.some((candidate) => candidate.id === id))
          : [...ids];
      if (withoutGroup.includes(option.id)) return withoutGroup;
      if (
        group.maxSelections !== undefined &&
        withoutGroup.filter((id) => group.options.some((candidate) => candidate.id === id))
          .length >= group.maxSelections
      ) {
        return ids;
      }
      return [...withoutGroup, option.id];
    });
  }

  protected setProposalQuantity(event: Event): void {
    const quantity = Number((event.target as HTMLInputElement).value);
    this.proposalQuantity.set(Number.isInteger(quantity) ? quantity : 0);
  }

  protected setProposalReason(event: Event): void {
    this.proposalReason.set((event.target as HTMLTextAreaElement).value);
  }

  protected canSubmitSubstitution(order: OrderSummary): boolean {
    const kind = this.proposalKind();
    const item = this.proposalItem();
    const product = this.proposalProduct();
    const preview = this.proposalPricePreview();
    if (
      !this.canRequestSubstitution(order) ||
      !preview ||
      (kind !== 'add_product' && !item) ||
      (kind === 'add_product' && (this.proposalQuantity() < 1 || this.proposalQuantity() > 99)) ||
      (kind === 'add_modifiers' && !this.proposalOptionIds().length)
    ) {
      return false;
    }
    const selected = this.selectedProposalOptions(product!);
    if (!selected) return false;
    for (const group of product!.modifierGroups ?? []) {
      if (kind === 'add_modifiers' && group.required) continue;
      const selectedCount = selected.filter((option) => option.groupId === group.id).length;
      const existingCount =
        kind === 'add_modifiers'
          ? (item?.selectedOptions.filter((option) => option.groupId === group.id).length ?? 0)
          : 0;
      const count = selectedCount + existingCount;
      if (group.required && count === 0) return false;
      if (group.selection === 'single' && count > 1) return false;
      if (group.maxSelections !== undefined && count > group.maxSelections) return false;
    }
    return true;
  }

  private selectedProposalOptions(product: Product): readonly SelectedProductOption[] | undefined {
    const selectedIds = this.proposalOptionIds();
    if (new Set(selectedIds).size !== selectedIds.length) return undefined;
    const options: SelectedProductOption[] = [];
    for (const optionId of selectedIds) {
      const group = product.modifierGroups?.find((item) =>
        item.options.some((candidate) => candidate.id === optionId),
      );
      const option = group?.options.find((candidate) => candidate.id === optionId);
      if (!group || !option || (this.proposalKind() === 'add_modifiers' && group.required)) {
        return undefined;
      }
      options.push({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        optionName: option.name,
        additionalPriceInCents: option.additionalPriceInCents,
      });
    }
    return options;
  }

  protected substitutionTotalDifference(
    substitution: NonNullable<OrderSummary['substitution']>,
  ): number {
    return substitution.priceDifferenceInCents * (substitution.originalQuantity ?? 1);
  }

  protected currentIndex(status: OrderStatus): number {
    return TRACKING_STEPS.findIndex((step) => step.status === status);
  }

  protected substitutionQuantity(order: OrderSummary): number {
    const substitution = order.substitution;
    const line = order.items?.find((item) =>
      substitution?.originalItemKey
        ? item.key === substitution.originalItemKey
        : item.product.name === substitution?.originalProductName,
    );
    return line?.quantity ?? substitution?.originalQuantity ?? 1;
  }

  protected differenceLabel(value: number): string {
    if (value > 0) return `+ ${this.format(value)}`;
    if (value < 0) return `− ${this.format(Math.abs(value))}`;
    return 'Sem diferença';
  }

  protected substitutionLabel(status: SubstitutionStatus): string {
    return {
      pending: 'Aguardando Admin',
      accepted: 'Aprovada pelo Admin',
      declined: 'Recusada pelo Admin',
    }[status];
  }

  protected substitutionTone(status: SubstitutionStatus): StatusTone {
    if (status === 'accepted') return 'success';
    if (status === 'declined') return 'danger';
    return 'warning';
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

  protected async submitSubstitutionRequest(order: OrderSummary): Promise<void> {
    if (!this.canSubmitSubstitution(order)) return;
    this.substitutionActionInProgress.set(true);
    try {
      const kind = this.proposalKind();
      const succeeded = await this.orderService.requestSubstitution(order.id, {
        kind,
        ...(kind !== 'add_product' ? { originalItemKey: this.proposalItemKey() } : {}),
        ...(kind !== 'add_modifiers' ? { productId: this.proposalProductId() } : {}),
        selectedOptionIds: this.proposalOptionIds(),
        ...(kind === 'add_product' ? { quantity: this.proposalQuantity() } : {}),
        reason: this.proposalReason(),
      });
      this.actionFeedback.set(
        succeeded
          ? 'Solicitação enviada ao Admin. O pedido e os valores só serão alterados após a aprovação da equipe.'
          : 'Não foi possível enviar a solicitação. Verifique o pedido e tente novamente.',
      );
      if (succeeded) {
        this.proposalItemKey.set('');
        this.proposalProductId.set('');
        this.proposalOptionIds.set([]);
        this.proposalQuantity.set(1);
        this.proposalReason.set('');
      }
    } catch {
      this.actionFeedback.set('Não foi possível enviar a solicitação. Tente novamente.');
    } finally {
      this.substitutionActionInProgress.set(false);
    }
  }

  protected async resolveLateInconclusive(
    orderId: string,
    result: 'approved' | 'declined',
  ): Promise<void> {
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
