import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MockOrderService,
  MockLoyaltyService,
  LoyaltyTransaction,
  OrderSummary,
  PaymentStatus,
  OrderStatus,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge, StatusTone } from '@raizes/ui';

type AccountSection = 'profile' | 'orders' | 'loyalty' | 'privacy';

@Component({
  selector: 'rnd-account-page',
  imports: [RouterLink, RndAlert, RndButton, RndInput, RndStatusBadge],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">MINHA CONTA</p>
        <h1>Olá, {{ profileName() }}</h1>
        <p class="lead">Área de demonstração, sem login ou dados salvos.</p>
      </div>
      <rnd-status-badge tone="warning">Conta de exemplo</rnd-status-badge>
    </div>
    <rnd-alert tone="warning"
      ><strong>Perfil fictício.</strong> Alterações e preferências ficam só na memória desta
      página.</rnd-alert
    >
    <div class="account-layout">
      <nav class="account-nav" aria-label="Seções da conta">
        @for (section of sections; track section.id) {
          <button
            type="button"
            [class.is-active]="activeSection() === section.id"
            [attr.aria-pressed]="activeSection() === section.id"
            (click)="activeSection.set(section.id)"
          >
            {{ section.label }}
          </button>
        }
      </nav>
      <section class="account-content" aria-live="polite">
        @if (activeSection() === 'profile') {
          <div class="section-heading">
            <div>
              <h2>Meu perfil</h2>
              <p>Dados de demonstração para visualizar a tela.</p>
            </div>

            @if (!editing()) {
              <rnd-button variant="secondary" size="compact" (click)="startEditing()">
                Editar perfil
              </rnd-button>
            }
          </div>
          @if (editing()) {
            <div class="profile-fields">
              <div>
                <label for="profile-name">Nome</label>
                <rnd-input
                  inputId="profile-name"
                  [value]="editingName()"
                  (input)="updateName($event)"
                />
              </div>

              <div>
                <label for="profile-email">E-mail de exemplo</label>
                <rnd-input
                  inputId="profile-email"
                  type="email"
                  value="cliente.demo@exemplo.invalid"
                  [readOnly]="true"
                />
              </div>

              <div>
                <label for="profile-phone">Telefone</label>
                <rnd-input inputId="profile-phone" value="(00) 00000-0000" [readOnly]="true" />
              </div>
            </div>

            <div class="profile-actions">
              <rnd-button variant="secondary" (click)="cancelEditing()"> Cancelar </rnd-button>

              <rnd-button (click)="saveProfile()"> Salvar alterações </rnd-button>
            </div>
          } @else {
            <dl class="profile-details">
              <div>
                <dt>Nome</dt>
                <dd>{{ profileName() }}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>cliente.demo&#64;exemplo.invalid</dd>
              </div>
              <div>
                <dt>Telefone</dt>
                <dd>(00) 00000-0000</dd>
              </div>
            </dl>
          }
        }

        @if (activeSection() === 'orders') {
          <div class="section-heading">
            <div>
              <h2>Histórico de pedidos</h2>
              <p>Acompanhe seus pedidos e consulte os detalhes de cada compra.</p>
            </div>
            <rnd-status-badge tone="info">Demonstração</rnd-status-badge>
          </div>
          @if (orders.orders().length) {
            <div class="history-list">
              @for (order of orders.orders(); track order.id) {
                <article class="history-card">
                  <div class="history-card__main">
                    <div class="history-card__top">
                      <span class="order-id">PEDIDO {{ order.id }}</span>
                      <rnd-status-badge [tone]="orderTone(order.status)">
                        {{ statusLabel(order) }}
                      </rnd-status-badge>
                    </div>

                    <p class="history-card__date">
                      {{ dateLabel(order.createdAt) }}
                    </p>

                    <div class="history-card__metadata">
                      <span>{{ order.storeLocation.name }}</span>
                      <span>{{ order.storeLocation.city }}/{{ order.storeLocation.state }}</span>
                      <span>{{ order.fulfillmentType === 'pickup' ? 'Retirada' : 'Entrega' }}</span>
                    </div>

                    <p class="history-card__payment">
                      Pagamento: {{ paymentLabel(order.paymentStatus) }}
                    </p>
                    <a class="tracking-link" [routerLink]="['/pedidos', order.id]"
                      >Acompanhar pedido</a
                    >
                  </div>

                  <div class="history-card__total">
                    <span>Total</span>
                    <strong>{{ format(order.totalInCents) }}</strong>
                  </div>
                </article>
              }
            </div>
          } @else {
            <div class="empty-state">
              <div class="empty-state__icon" aria-hidden="true">☕</div>
              <h3>Nenhum pedido disponível</h3>
              <p>
                Quando você realizar pedidos, eles aparecerão aqui para consulta. Esta demonstração
                ainda não mantém um histórico persistente.
              </p>
            </div>
          }
        }

        @if (activeSection() === 'loyalty') {
          <div class="section-heading">
            <div>
              <h2>Programa de fidelidade</h2>
              <p>Acompanhe seus pontos e suas movimentações.</p>
            </div>
            <rnd-status-badge tone="info">Demonstração</rnd-status-badge>
          </div>

          <div class="points-card">
            <span>SEU SALDO DE PONTOS</span>

            <strong>
              {{ loyaltyBalance() }}
              <small>pontos</small>
            </strong>

            @if (pointsUntilReward() > 0) {
              <p>Faltam {{ pointsUntilReward() }} pontos para o próximo benefício demonstrativo.</p>
            } @else {
              <p>Você alcançou a meta demonstrativa de pontos!</p>
            }

            <div
              class="progress-track"
              role="progressbar"
              aria-label="Progresso até o benefício demonstrativo"
              aria-valuemin="0"
              aria-valuemax="500"
              [attr.aria-valuenow]="loyaltyBalance()"
            >
              <span [style.width.%]="loyaltyProgress()"></span>
            </div>
          </div>

          <h3 class="subheading">Histórico de pontos</h3>

          @if (loyaltyTransactions().length > 0) {
            <div class="history-list">
              @for (transaction of loyaltyTransactions(); track transaction.id) {
                <article>
                  <div>
                    <span class="order-id">
                      {{ transaction.id }}
                    </span>

                    <h3>{{ transaction.description }}</h3>

                    <p>{{ dateLabel(transaction.createdAt) }}</p>
                  </div>

                  <strong
                    [class.points-credit]="transaction.type === 'credit'"
                    [class.points-debit]="transaction.type === 'debit'"
                  >
                    {{ transaction.type === 'credit' ? '+' : '-' }}
                    {{ transaction.points }} pts
                  </strong>
                </article>
              }
            </div>
          } @else {
            <div class="empty-state">
              <h3>Nenhuma movimentação registrada</h3>
              <p>Quando houver créditos ou resgates de pontos, as movimentações aparecerão aqui.</p>
            </div>
          }
        }
        @if (activeSection() === 'privacy') {
          <div class="section-heading">
            <div>
              <h2>Privacidade e comunicação</h2>
              <p>Preferências locais, sem envio de dados.</p>
            </div>
          </div>
          <div class="privacy-groups">
            <fieldset>
              <legend>Uso de dados</legend>
              <p>
                Preferências para personalizar a experiência. A base não coleta dados neste momento.
              </p>
              <label
                ><input
                  type="checkbox"
                  [checked]="personalization()"
                  (change)="updatePreference($event, 'personalization')"
                />
                Permitir personalização da experiência</label
              >
            </fieldset>
            <fieldset>
              <legend>Comunicações de marketing</legend>
              <p>Separadas de mensagens necessárias sobre um pedido.</p>
              <label
                ><input
                  type="checkbox"
                  [checked]="marketing()"
                  (change)="updatePreference($event, 'marketing')"
                />
                Receber novidades e ofertas demonstrativas</label
              >
            </fieldset>
            <div class="privacy-note">
              <strong>Mensagens operacionais</strong>
              <p>
                Atualizações de pedido são distintas de comunicações de marketing e dependem de um
                canal real a ser definido.
              </p>
            </div>
          </div>
          <p class="save-note" role="status" aria-live="polite">{{ privacyMessage() }}</p>
        }
      </section>
    </div>
  `,
  styleUrl: './account-page.scss',
})
export class AccountPage {
  protected readonly orders = inject(MockOrderService);
  protected readonly loyalty = inject(MockLoyaltyService);
  protected readonly customerId = 'demo-customer-001';
  protected readonly loyaltyAccount = computed(() => this.loyalty.getAccount(this.customerId));
  protected readonly loyaltyBalance = computed(() => this.loyaltyAccount()?.balance ?? 0);
  protected readonly loyaltyTransactions = computed(
    () => this.loyaltyAccount()?.transactions ?? [],
  );
  protected readonly loyaltyProgress = computed(() =>
    Math.min((this.loyaltyBalance() / 500) * 100, 100),
  );
  protected readonly pointsUntilReward = computed(() => Math.max(500 - this.loyaltyBalance(), 0));
  protected readonly activeSection = signal<AccountSection>('profile');
  protected readonly editing = signal(false);
  protected readonly profileName = signal('Cliente de demonstração');
  protected readonly editingName = signal('');
  protected readonly personalization = signal(false);
  protected readonly marketing = signal(false);
  protected readonly privacyMessage = computed(
    () =>
      `Preferências locais: personalização ${this.personalization() ? 'ativa' : 'inativa'}; marketing ${this.marketing() ? 'ativo' : 'inativo'}.`,
  );
  protected readonly sections: readonly { id: AccountSection; label: string }[] = [
    { id: 'profile', label: 'Meu perfil' },
    { id: 'orders', label: 'Histórico de pedidos' },
    { id: 'loyalty', label: 'Fidelidade' },
    { id: 'privacy', label: 'Privacidade' },
  ];
  protected readonly format = formatBRL;

  protected startEditing(): void {
    this.editingName.set(this.profileName());
    this.editing.set(true);
  }

  protected updateName(event: Event): void {
    this.editingName.set((event.target as HTMLInputElement).value);
  }

  protected cancelEditing(): void {
    this.editingName.set(this.profileName());
    this.editing.set(false);
  }

  protected saveProfile(): void {
    const name = this.editingName().trim();

    if (!name) return;

    this.profileName.set(name);
    this.editing.set(false);
  }

  protected updatePreference(event: Event, preference: 'personalization' | 'marketing'): void {
    const checked = (event.target as HTMLInputElement).checked;

    if (preference === 'personalization') {
      this.personalization.set(checked);
    } else {
      this.marketing.set(checked);
    }
  }

  protected statusLabel(order: OrderSummary): string {
    if (order.status === 'ready' && order.fulfillmentType === 'delivery')
      return 'Saiu para entrega';
    const status: OrderStatus = order.status;
    return {
      awaiting_review: 'Aguardando conferência',
      confirmed: 'Confirmado',
      preparing: 'Em preparo',
      ready: 'Pronto para retirada',
      completed: 'Concluído',
      cancelled: 'Cancelado',
    }[status];
  }

  protected orderTone(status: OrderStatus): StatusTone {
    const tones: Record<OrderStatus, StatusTone> = {
      awaiting_review: 'warning',
      confirmed: 'info',
      preparing: 'info',
      ready: 'success',
      completed: 'success',
      cancelled: 'danger',
    };

    return tones[status];
  }

  protected paymentLabel(status: PaymentStatus): string {
    return {
      processing: 'em processamento · demo',
      inconclusive: 'confirmação inconclusiva · demo',
      approved: 'aprovado · demo',
      declined: 'não aprovado · demo',
      refunded: 'estornado · demo',
    }[status];
  }

  protected dateLabel(value: string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(value),
    );
  }
}
