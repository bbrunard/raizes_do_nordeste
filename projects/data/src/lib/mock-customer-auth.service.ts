import { computed, inject, Injectable, signal } from '@angular/core';
import { MockLoyaltyService } from './mock-loyalty.service';
import { CustomerAccount, LgpdRequest, PrivacyPreferences } from './models';

interface DemoStoredCustomer extends CustomerAccount {
  readonly demoPassword: string;
}

const INITIAL_DEMO_CUSTOMERS: readonly DemoStoredCustomer[] = [
  {
    id: 'demo-customer-001',
    name: 'Cliente de demonstração',
    email: 'cliente.demo@exemplo.invalid',
    phone: '(81) 90000-0000',
    createdAt: '2026-01-15T12:00:00Z',
    isDemo: true,
    demoPassword: 'demo123',
  },
];

@Injectable({ providedIn: 'root' })
export class MockCustomerAuthService {
  private readonly loyalty = inject(MockLoyaltyService);
  private readonly accounts = signal<readonly DemoStoredCustomer[]>(INITIAL_DEMO_CUSTOMERS);
  private readonly activeCustomerId = signal<string | null>(null);
  private readonly preferencesByCustomer = signal<Readonly<Record<string, PrivacyPreferences>>>({
    'demo-customer-001': {
      personalization: false,
      marketing: false,
      updatedAt: '2026-01-15T12:00:00Z',
    },
  });
  private readonly requestsByCustomer = signal<Readonly<Record<string, readonly LgpdRequest[]>>>(
    {},
  );
  private requestSequence = 1;

  readonly currentCustomer = computed<CustomerAccount | null>(() => {
    const id = this.activeCustomerId();
    if (!id) return null;
    const found = this.accounts().find((account) => account.id === id);
    if (!found) return null;
    const { demoPassword: _, ...publicAccount } = found;
    return publicAccount;
  });

  readonly isAuthenticated = computed(() => this.currentCustomer() !== null);

  readonly privacyPreferences = computed<PrivacyPreferences>(() => {
    const id = this.activeCustomerId() ?? 'guest';
    return (
      this.preferencesByCustomer()[id] ?? {
        personalization: false,
        marketing: false,
        updatedAt: new Date().toISOString(),
      }
    );
  });

  readonly lgpdRequests = computed<readonly LgpdRequest[]>(() => {
    const id = this.activeCustomerId();
    return id ? (this.requestsByCustomer()[id] ?? []) : [];
  });

  login(email: string, password: string): { ok: boolean; error?: string } {
    const normalizedEmail = email.trim().toLocaleLowerCase('pt-BR');
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return { ok: false, error: 'Informe um e-mail válido.' };
    }
    if (password.trim().length < 4) {
      return { ok: false, error: 'Informe a senha demonstrativa (mínimo 4 caracteres).' };
    }

    const matched = this.accounts().find(
      (account) => account.email.toLocaleLowerCase('pt-BR') === normalizedEmail,
    );
    if (!matched || matched.demoPassword !== password) {
      return {
        ok: false,
        error:
          'Credenciais demonstrativas inválidas. Use cliente.demo@exemplo.invalid / demo123 ou cadastre uma conta.',
      };
    }

    this.activeCustomerId.set(matched.id);
    this.loyalty.ensureAccount(matched.id);
    return { ok: true };
  }

  loginAsDemo(): void {
    this.activeCustomerId.set('demo-customer-001');
    this.loyalty.ensureAccount('demo-customer-001');
  }

  register(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    acceptPrivacyNotice: boolean;
    marketingConsent?: boolean;
  }): { ok: boolean; error?: string; customer?: CustomerAccount } {
    const name = input.name.trim();
    const email = input.email.trim().toLocaleLowerCase('pt-BR');
    const phone = input.phone.trim();
    const password = input.password;

    if (name.length < 2) {
      return { ok: false, error: 'Informe um nome com pelo menos 2 caracteres.' };
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return { ok: false, error: 'Informe um e-mail válido.' };
    }
    if (password.trim().length < 6) {
      return { ok: false, error: 'A senha demonstrativa deve ter pelo menos 6 caracteres.' };
    }
    if (!input.acceptPrivacyNotice) {
      return {
        ok: false,
        error: 'É necessário confirmar a ciência do aviso de privacidade para criar o cadastro.',
      };
    }
    if (this.accounts().some((account) => account.email.toLocaleLowerCase('pt-BR') === email)) {
      return { ok: false, error: 'Já existe uma conta demonstrativa com este e-mail.' };
    }

    const id = `demo-customer-${String(this.accounts().length + 1).padStart(3, '0')}`;
    const created: DemoStoredCustomer = {
      id,
      name,
      email,
      phone: phone || 'Não informado',
      createdAt: new Date().toISOString(),
      isDemo: true,
      demoPassword: password,
    };

    this.accounts.update((current) => [...current, created]);
    this.preferencesByCustomer.update((current) => ({
      ...current,
      [id]: {
        personalization: false,
        marketing: Boolean(input.marketingConsent),
        updatedAt: new Date().toISOString(),
      },
    }));
    this.activeCustomerId.set(id);
    this.loyalty.ensureAccount(id);

    const { demoPassword: _, ...publicAccount } = created;
    return { ok: true, customer: publicAccount };
  }

  logout(): void {
    this.activeCustomerId.set(null);
  }

  updateProfile(name: string, phone: string): boolean {
    const id = this.activeCustomerId();
    const trimmedName = name.trim();
    if (!id || trimmedName.length < 2) return false;
    this.accounts.update((current) =>
      current.map((account) =>
        account.id === id
          ? { ...account, name: trimmedName, phone: phone.trim() || account.phone }
          : account,
      ),
    );
    return true;
  }

  updatePrivacyPreferences(
    patch: Partial<Pick<PrivacyPreferences, 'personalization' | 'marketing'>>,
  ): void {
    const id = this.activeCustomerId() ?? 'guest';
    const current = this.privacyPreferences();
    this.preferencesByCustomer.update((map) => ({
      ...map,
      [id]: {
        personalization: patch.personalization ?? current.personalization,
        marketing: patch.marketing ?? current.marketing,
        updatedAt: new Date().toISOString(),
      },
    }));
  }

  requestLgpdAction(type: LgpdRequest['type'], note = ''): LgpdRequest | null {
    const id = this.activeCustomerId();
    if (!id) return null;
    const request: LgpdRequest = {
      id: `LGPD-${this.requestSequence++}`,
      customerId: id,
      type,
      status: 'registered_demo',
      note:
        note.trim() ||
        (type === 'access_export'
          ? 'Solicitação demonstrativa de acesso/portabilidade de dados pessoais.'
          : 'Solicitação demonstrativa de exclusão de dados não sujeitos à retenção legal.'),
      createdAt: new Date().toISOString(),
    };
    this.requestsByCustomer.update((current) => ({
      ...current,
      [id]: [request, ...(current[id] ?? [])],
    }));
    return request;
  }
}
