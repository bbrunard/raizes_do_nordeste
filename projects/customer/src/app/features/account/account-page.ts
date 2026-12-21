import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  MockCustomerAuthService,
  MockLoyaltyService,
  MockOrderService,
  OrderStatus,
  OrderSummary,
  PaymentStatus,
  formatBRL,
} from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge, StatusTone } from '@raizes/ui';
import { BrnTabs, BrnTabsContent, BrnTabsList, BrnTabsTrigger } from '@spartan-ng/brain/tabs';

type AccountSection = 'profile' | 'orders' | 'loyalty' | 'privacy';

@Component({
  selector: 'rnd-account-page',
  imports: [
    RouterLink,
    RndAlert,
    RndButton,
    RndInput,
    RndStatusBadge,
    BrnTabs,
    BrnTabsList,
    BrnTabsTrigger,
    BrnTabsContent,
  ],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">MINHA CONTA</p>
        <h1>Olá, {{ currentCustomer()?.name }}</h1>
        <p class="lead">Sessão demonstrativa local com perfil, histórico, fidelidade e LGPD.</p>
      </div>
      <div class="heading-actions">
        <rnd-status-badge tone="warning">Conta de demonstração</rnd-status-badge>
        <rnd-button size="compact" variant="secondary" (click)="logout()">Sair</rnd-button>
      </div>
    </div>

    <div
      class="account-layout"
      [brnTabs]="activeSection()"
      orientation="vertical"
      (brnTabsChange)="onTabChange($event)"
    >
      
    
    <div class="account-navigation">
      <button
        class="account-nav__toggle"
        type="button"
        [attr.aria-expanded]="sectionMenuOpen()"
        aria-controls="account-section-options"
        (click)="toggleSectionMenu()"
      >
        <span>{{ activeSectionLabel() }}</span>
        <span class="account-nav__chevron" aria-hidden="true">⌄</span>
      </button>

      <nav
        id="account-section-options"
        class="account-nav"
        brnTabsList
        aria-label="Seções da conta"
        [class.is-open]="sectionMenuOpen()"
      >
        @for (section of sections; track section.id) {
          <button
            class="account-nav__option"
            type="button"
            [brnTabsTrigger]="section.id"
            [class.is-active]="activeSection() === section.id"
          >
            {{ section.label }}
          </button>
        }
      </nav>
    </div>
      <section class="account-content" aria-live="polite">
        <div brnTabsContent="profile">
          <div class="section-heading">
            <div>
              <h2>Meu perfil</h2>
              <p>Dados cadastrais mínimos da sessão demonstrativa.</p>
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
                  (valueChange)="editingName.set($event)"
                />
              </div>

              <div>
                <label for="profile-email">E-mail (identificador)</label>
                <rnd-input
                  inputId="profile-email"
                  type="email"
                  [value]="currentCustomer()?.email ?? ''"
                  [readOnly]="true"
                />
              </div>

              <div>
                <label for="profile-phone">Telefone</label>
                <rnd-input
                  inputId="profile-phone"
                  [value]="editingPhone()"
                  (valueChange)="editingPhone.set($event)"
                />
              </div>
            </div>

            <div class="profile-actions">
              <rnd-button variant="secondary" (click)="cancelEditing()">Cancelar</rnd-button>
              <rnd-button (click)="saveProfile()">Salvar alterações</rnd-button>
            </div>
          } @else {
            <dl class="profile-details">
              <div>
                <dt>Nome</dt>
                <dd>{{ currentCustomer()?.name }}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{{ currentCustomer()?.email }}</dd>
              </div>
              <div>
                <dt>Telefone</dt>
                <dd>{{ currentCustomer()?.phone || 'Não informado' }}</dd>
              </div>
              <div>
                <dt>Identificador local</dt>
                <dd>{{ currentCustomer()?.id }}</dd>
              </div>
            </dl>
          }
        </div>

        <div brnTabsContent="orders">
          <div class="section-heading">
            <div>
              <h2>Histórico de pedidos</h2>
              <p>Pedidos criados nesta sessão aparecem aqui com status atualizado.</p>
            </div>
            <rnd-status-badge tone="info">{{ customerOrders().length }} pedidos</rnd-status-badge>
          </div>
          @if (customerOrders().length) {
            <div class="history-list">
              @for (order of customerOrders(); track order.id) {
                <article class="history-card">
                  <div class="history-card__main">
                    <div class="history-card__top">
                      <span class="order-id">PEDIDO {{ order.id }}</span>
                      <rnd-status-badge [tone]="orderTone(order.status)">
                        {{ statusLabel(order) }}
                      </rnd-status-badge>
                    </div>
                    <p class="history-card__date">{{ dateLabel(order.createdAt) }}</p>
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
              <h3>Nenhum pedido disponível</h3>
              <p>Quando você finalizar um pedido nesta sessão, ele aparecerá aqui para consulta.</p>
              <a class="tracking-link" routerLink="/cardapio">Explorar cardápio</a>
            </div>
          }
        </div>

        <div brnTabsContent="loyalty">
          <div class="section-heading">
            <div>
              <h2>Programa de fidelidade</h2>
              <p>
                Regra: 1 ponto inteiro por R$ 1,00 apenas após a retirada ser concluída (nunca
                apenas pelo pagamento aprovado).
              </p>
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
              <p>
                Faltam {{ pointsUntilReward() }} pontos para a meta demonstrativa de 500 pontos.
              </p>
            } @else {
              <p>Você alcançou a meta demonstrativa de pontos!</p>
            }
            <div
              class="progress-track"
              role="progressbar"
              aria-label="Progresso até a meta demonstrativa de fidelidade"
              aria-valuemin="0"
              aria-valuemax="500"
              [attr.aria-valuenow]="loyaltyBalance()"
            >
              <span [style.width.%]="loyaltyProgress()"></span>
            </div>
          </div>

          <h3 class="subheading">Recompensas disponíveis</h3>
          @if (loyaltyFeedback()) {
            <p class="save-note" role="status" aria-live="polite">{{ loyaltyFeedback() }}</p>
          }
          <div class="rewards-grid">
            @for (reward of loyalty.rewards; track reward.id) {
              <article class="reward-card">
                <div>
                  <strong>{{ reward.title }}</strong>
                  <p>{{ reward.description }}</p>
                </div>
                <div class="reward-card__footer">
                  <span>{{ reward.pointsCost }} pts</span>
                  <rnd-button
                    size="compact"
                    variant="secondary"
                    [disabled]="loyaltyBalance() < reward.pointsCost"
                    (click)="redeem(reward.id)"
                  >
                    Resgatar
                  </rnd-button>
                </div>
              </article>
            }
          </div>

          <h3 class="subheading">Histórico de pontos</h3>
          @if (loyaltyTransactions().length > 0) {
            <div class="history-list">
              @for (transaction of loyaltyTransactions(); track transaction.id) {
                <article class="history-card">
                  <div>
                    <span class="order-id">{{ transaction.id }}</span>
                    <h3>{{ transaction.description }}</h3>
                    <p class="history-card__date">{{ dateLabel(transaction.createdAt) }}</p>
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
              <p>Créditos por retirada concluída e resgates aparecerão aqui.</p>
            </div>
          }
        </div>

        <div brnTabsContent="privacy">
          <div class="section-heading">
            <div>
              <h2>Privacidade e LGPD</h2>
              <p>Gerencie consentimentos, finalidade de uso e solicitações de titular.</p>
            </div>
          </div>
          <div class="privacy-groups">
            <fieldset>
              <legend>Uso de dados e personalização</legend>
              <p>
                Coletamos apenas dados mínimos para identificação do pedido e entrega (minimização
                de dados). A personalização do cardápio é opcional.
              </p>
              <label class="checkbox">
                <input
                  type="checkbox"
                  [checked]="privacyPrefs().personalization"
                  (change)="updatePreference($event, 'personalization')"
                />
                <span>Permitir personalização da experiência</span>
              </label>
            </fieldset>

            <fieldset>
              <legend>Comunicações de marketing</legend>
              <p>
                Separadas de comunicações transacionais/operacionais sobre o andamento dos pedidos.
              </p>
              <label class="checkbox">
                <input
                  type="checkbox"
                  [checked]="privacyPrefs().marketing"
                  (change)="updatePreference($event, 'marketing')"
                />
                <span>Receber novidades e promoções demonstrativas</span>
              </label>
            </fieldset>

            <div class="privacy-note">
              <strong>Mensagens operacionais e retenção legal</strong>
              <p>
                Atualizações de pagamento, substituição e entrega são estritamente necessárias ao
                serviço. Registros fiscais e de pedidos seguem prazo de retenção legal mesmo após
                pedidos de exclusão.
              </p>
            </div>

            <div class="privacy-note">
              <strong>Direitos do titular (simulação LGPD)</strong>
              <p>
                Registre solicitações demonstrativas de acesso/portabilidade ou exclusão de dados.
              </p>
              <div class="lgpd-actions">
                <rnd-button
                  size="compact"
                  variant="secondary"
                  (click)="submitLgpdRequest('access_export')"
                >
                  Solicitar acesso / exportar dados
                </rnd-button>
                <rnd-button size="compact" variant="danger" (click)="submitLgpdRequest('deletion')">
                  Solicitar exclusão de dados
                </rnd-button>
              </div>
              @if (exportedSummary()) {
                <pre class="export-preview">{{ exportedSummary() }}</pre>
              }
              @if (auth.lgpdRequests().length) {
                <ul class="lgpd-log">
                  @for (req of auth.lgpdRequests(); track req.id) {
                    <li>
                      <strong>{{ req.id }}</strong> · {{ req.note }} ({{
                        dateLabel(req.createdAt)
                      }})
                    </li>
                  }
                </ul>
              }
            </div>
          </div>
          <p class="save-note" role="status" aria-live="polite">{{ privacyMessage() }}</p>
        </div>
      </section>
    </div>
  `,
  styleUrl: './account-page.scss',
})
export class AccountPage {
  protected readonly auth = inject(MockCustomerAuthService);
  protected readonly orders = inject(MockOrderService);
  protected readonly loyalty = inject(MockLoyaltyService);
  private readonly router = inject(Router);

  protected readonly currentCustomer = this.auth.currentCustomer;
  protected readonly customerId = computed(() => this.currentCustomer()?.id ?? 'demo-customer-001');
  protected readonly customerOrders = computed(() =>
    this.orders.ordersForCustomer(this.currentCustomer()?.id),
  );
  protected readonly loyaltyAccount = computed(() => this.loyalty.getAccount(this.customerId()));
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
  protected readonly editingName = signal('');
  protected readonly editingPhone = signal('');
  protected readonly loyaltyFeedback = signal('');
  protected readonly exportedSummary = signal('');
  protected readonly privacyPrefs = this.auth.privacyPreferences;
  protected readonly privacyMessage = computed(
    () =>
      `Preferências salvas na sessão: personalização ${this.privacyPrefs().personalization ? 'ativa' : 'inativa'}; marketing ${this.privacyPrefs().marketing ? 'ativo' : 'inativo'}.`,
  );
    protected readonly sectionMenuOpen = signal(false);
    protected readonly sections: readonly { id: AccountSection; label: string }[] = [
    { id: 'profile', label: 'Meu perfil' },
    { id: 'orders', label: 'Pedidos' },
    { id: 'loyalty', label: 'Fidelidade' },
    { id: 'privacy', label: 'Privacidade' },
  ];
  protected readonly format = formatBRL;

  protected readonly activeSectionLabel = computed(
  () =>
    this.sections.find((section) => section.id === this.activeSection())?.label ??
    'Meu perfil',
  );

  protected logout(): void {
    this.auth.logout();
    void this.router.navigate(['/entrar']);
  }

  protected startEditing(): void {
    this.editingName.set(this.currentCustomer()?.name ?? '');
    this.editingPhone.set(this.currentCustomer()?.phone ?? '');
    this.editing.set(true);
  }

  protected cancelEditing(): void {
    this.editing.set(false);
  }

  protected saveProfile(): void {
    if (this.auth.updateProfile(this.editingName(), this.editingPhone())) {
      this.editing.set(false);
    }
  }

  protected redeem(rewardId: string): void {
    const result = this.loyalty.redeemReward(this.customerId(), rewardId);
    this.loyaltyFeedback.set(result.message);
  }

  protected updatePreference(event: Event, preference: 'personalization' | 'marketing'): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.auth.updatePrivacyPreferences(
      preference === 'personalization' ? { personalization: checked } : { marketing: checked },
    );
  }

  protected submitLgpdRequest(type: 'access_export' | 'deletion'): void {
    const req = this.auth.requestLgpdAction(type);
    if (!req) return;
    if (type === 'access_export') {
      this.exportedSummary.set(
        JSON.stringify(
          {
            perfil: this.currentCustomer(),
            preferencias: this.privacyPrefs(),
            saldoFidelidade: this.loyaltyBalance(),
            pedidosSessao: this.customerOrders().map((o) => ({
              id: o.id,
              status: o.status,
              totalInCents: o.totalInCents,
            })),
          },
          null,
          2,
        ),
      );
    }
  }

  protected toggleSectionMenu(): void {
  this.sectionMenuOpen.update((open) => !open);
  }

  protected onTabChange(tab: string | undefined): void {
  if (tab === 'profile' || tab === 'orders' || tab === 'loyalty' || tab === 'privacy') {
    this.activeSection.set(tab);
    this.sectionMenuOpen.set(false);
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
