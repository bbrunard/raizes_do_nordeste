import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MockCustomerAuthService } from '@raizes/data';
import { RndAlert, RndButton, RndInput, RndStatusBadge } from '@raizes/ui';
import { BrnTabs, BrnTabsContent, BrnTabsList, BrnTabsTrigger } from '@spartan-ng/brain/tabs';

@Component({
  selector: 'rnd-auth-page',
  imports: [
    FormsModule,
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
        <p class="eyebrow">ACESSO DEMONSTRATIVO</p>
        <h1>Entrar ou criar conta</h1>
        <p class="lead">
          Acesse seu perfil, histórico de pedidos, fidelidade e preferências de privacidade.
        </p>
      </div>
      <rnd-status-badge tone="warning">Autenticação simulada</rnd-status-badge>
    </div>

    <rnd-alert tone="warning">
      <strong>Autenticação demonstrativa local.</strong> O acesso e os cadastros ficam apenas em
      memória nesta sessão e não representam segurança real ou validação em servidor.
    </rnd-alert>

    <section class="auth-card" aria-label="Acesso à conta de demonstração">
      <div [brnTabs]="activeTab()" (brnTabsChange)="activeTab.set($event === 'register' ? 'register' : 'login')">
        <div class="auth-tabs" brnTabsList aria-label="Modo de acesso">
          <button
            type="button"
            brnTabsTrigger="login"
            [class.is-active]="activeTab() === 'login'"
          >
            Entrar
          </button>
          <button
            type="button"
            brnTabsTrigger="register"
            [class.is-active]="activeTab() === 'register'"
          >
            Criar conta
          </button>
        </div>

        <div brnTabsContent="login" class="auth-panel">
          <form class="auth-form" (ngSubmit)="submitLogin()" novalidate>
            <div class="field">
              <label for="login-email">E-mail</label>
              <rnd-input
                inputId="login-email"
                name="loginEmail"
                type="email"
                autocomplete="email"
                placeholder="cliente.demo@exemplo.invalid"
                [required]="true"
                [invalid]="loginSubmitted() && !loginEmail().trim()"
                [value]="loginEmail()"
                (valueChange)="loginEmail.set($event)"
              />
            </div>

            <div class="field">
              <label for="login-password">Senha demonstrativa</label>
              <rnd-input
                inputId="login-password"
                name="loginPassword"
                type="password"
                autocomplete="current-password"
                placeholder="Mínimo 4 caracteres"
                [required]="true"
                [invalid]="loginSubmitted() && loginPassword().trim().length < 4"
                [value]="loginPassword()"
                (valueChange)="loginPassword.set($event)"
              />
            </div>

            @if (loginError()) {
              <p class="form-error" role="alert">{{ loginError() }}</p>
            }

            <div class="auth-actions">
              <rnd-button size="large" type="submit">Entrar na conta</rnd-button>
              <rnd-button size="large" variant="secondary" (click)="quickDemoLogin()">
                Usar conta demo (cliente.demo&#64;exemplo.invalid)
              </rnd-button>
            </div>

            <p class="demo-credentials">
              Credencial padrão de demonstração: <code>cliente.demo&#64;exemplo.invalid</code> ·
              senha <code>demo123</code>
            </p>
          </form>
        </div>

        <div brnTabsContent="register" class="auth-panel">
          <form class="auth-form" (ngSubmit)="submitRegister()" novalidate>
            <div class="field">
              <label for="register-name">Nome completo</label>
              <rnd-input
                inputId="register-name"
                name="registerName"
                autocomplete="name"
                placeholder="Seu nome"
                [required]="true"
                [invalid]="registerSubmitted() && registerName().trim().length < 2"
                [value]="registerName()"
                (valueChange)="registerName.set($event)"
              />
            </div>

            <div class="field">
              <label for="register-email">E-mail</label>
              <rnd-input
                inputId="register-email"
                name="registerEmail"
                type="email"
                autocomplete="email"
                placeholder="voce@exemplo.invalid"
                [required]="true"
                [invalid]="registerSubmitted() && !registerEmail().trim()"
                [value]="registerEmail()"
                (valueChange)="registerEmail.set($event)"
              />
            </div>

            <div class="field">
              <label for="register-phone">Telefone (opcional)</label>
              <rnd-input
                inputId="register-phone"
                name="registerPhone"
                type="tel"
                autocomplete="tel"
                placeholder="(81) 90000-0000"
                [value]="registerPhone()"
                (valueChange)="registerPhone.set($event)"
              />
            </div>

            <div class="field">
              <label for="register-password">Senha demonstrativa</label>
              <rnd-input
                inputId="register-password"
                name="registerPassword"
                type="password"
                autocomplete="new-password"
                placeholder="Mínimo 6 caracteres"
                [required]="true"
                [invalid]="registerSubmitted() && registerPassword().trim().length < 6"
                [value]="registerPassword()"
                (valueChange)="registerPassword.set($event)"
              />
            </div>

            <div class="lgpd-consents">
              <label class="checkbox">
                <input
                  type="checkbox"
                  [checked]="acceptPrivacy()"
                  (change)="acceptPrivacy.set($any($event.target).checked)"
                />
                <span>
                  Li e compreendi que os dados informados serão usados apenas nesta simulação local
                  para identificação do pedido e atendimento (finalidade operacional mínima).
                </span>
              </label>

              <label class="checkbox">
                <input
                  type="checkbox"
                  [checked]="marketingConsent()"
                  (change)="marketingConsent.set($any($event.target).checked)"
                />
                <span>
                  Desejo receber novidades e campanhas promocionais demonstrativas (opcional e
                  separado das notificações do pedido).
                </span>
              </label>
            </div>

            @if (registerError()) {
              <p class="form-error" role="alert">{{ registerError() }}</p>
            }

            <div class="auth-actions">
              <rnd-button size="large" type="submit">Criar conta demonstrativa</rnd-button>
            </div>
          </form>
        </div>
      </div>
    </section>

    <p class="back-note">
      Prefere continuar navegando sem cadastro? <a routerLink="/cardapio">Voltar ao cardápio</a>.
    </p>
  `,
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  private readonly auth = inject(MockCustomerAuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly activeTab = signal<'login' | 'register'>('login');
  protected readonly loginEmail = signal('cliente.demo@exemplo.invalid');
  protected readonly loginPassword = signal('');
  protected readonly loginSubmitted = signal(false);
  protected readonly loginError = signal('');

  protected readonly registerName = signal('');
  protected readonly registerEmail = signal('');
  protected readonly registerPhone = signal('');
  protected readonly registerPassword = signal('');
  protected readonly acceptPrivacy = signal(false);
  protected readonly marketingConsent = signal(false);
  protected readonly registerSubmitted = signal(false);
  protected readonly registerError = signal('');

  protected submitLogin(): void {
    this.loginSubmitted.set(true);
    this.loginError.set('');
    const result = this.auth.login(this.loginEmail(), this.loginPassword());
    if (!result.ok) {
      this.loginError.set(result.error ?? 'Não foi possível entrar.');
      return;
    }
    this.navigateAfterAuth();
  }

  protected quickDemoLogin(): void {
    this.auth.loginAsDemo();
    this.navigateAfterAuth();
  }

  protected submitRegister(): void {
    this.registerSubmitted.set(true);
    this.registerError.set('');
    const result = this.auth.register({
      name: this.registerName(),
      email: this.registerEmail(),
      phone: this.registerPhone(),
      password: this.registerPassword(),
      acceptPrivacyNotice: this.acceptPrivacy(),
      marketingConsent: this.marketingConsent(),
    });
    if (!result.ok) {
      this.registerError.set(result.error ?? 'Confira os dados do cadastro.');
      return;
    }
    this.navigateAfterAuth();
  }

  private navigateAfterAuth(): void {
    const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/conta';
    void this.router.navigateByUrl(redirect);
  }
}
