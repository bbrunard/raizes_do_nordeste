import { Injectable, signal } from '@angular/core';
import { LoyaltyAccount, LoyaltyReward, LoyaltyTransaction } from './models';

export const DEMO_LOYALTY_REWARDS: readonly LoyaltyReward[] = [
  {
    id: 'reward-cafe',
    title: 'Café coado regional',
    description: 'Vale 1 café coado em qualquer unidade participante na demonstração.',
    pointsCost: 150,
  },
  {
    id: 'reward-caju',
    title: 'Suco de caju gelado',
    description: 'Vale 1 suco de caju (300 ml) demonstrativo.',
    pointsCost: 250,
  },
  {
    id: 'reward-bolo',
    title: 'Bolo de milho cremoso',
    description: 'Vale 1 fatia/unidade demonstrativa de bolo de milho.',
    pointsCost: 500,
  },
];

@Injectable({
  providedIn: 'root',
})
export class MockLoyaltyService {
  private transactionSequence = 3;

  readonly rewards = DEMO_LOYALTY_REWARDS;

  private readonly accounts = signal<readonly LoyaltyAccount[]>([
    {
      customerId: 'demo-customer-001',
      balance: 425,
      transactions: [
        {
          id: 'LOYALTY-2',
          customerId: 'demo-customer-001',
          orderId: 'RN-DEMO-102',
          points: 150,
          type: 'credit',
          description: 'Crédito demonstrativo de retirada concluída (RN-DEMO-102)',
          createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
        },
        {
          id: 'LOYALTY-1',
          customerId: 'demo-customer-001',
          orderId: 'RN-DEMO-101',
          points: 275,
          type: 'credit',
          description: 'Crédito demonstrativo de retirada concluída (RN-DEMO-101)',
          createdAt: new Date(Date.now() - 7 * 86_400_000).toISOString(),
        },
      ],
    },
  ]);

  readonly accounts$ = this.accounts.asReadonly();

  ensureAccount(customerId: string): LoyaltyAccount {
    const existing = this.getAccount(customerId);
    if (existing) return existing;
    const created: LoyaltyAccount = {
      customerId,
      balance: 0,
      transactions: [],
    };
    this.accounts.update((current) => [...current, created]);
    return created;
  }

  getAccount(customerId: string): LoyaltyAccount | undefined {
    return this.accounts().find((account) => account.customerId === customerId);
  }

  getBalance(customerId: string): number {
    return this.getAccount(customerId)?.balance ?? 0;
  }

  getTransactions(customerId: string): readonly LoyaltyTransaction[] {
    return this.getAccount(customerId)?.transactions ?? [];
  }

  creditForCompletedOrder(customerId: string, orderId: string, points: number): boolean {
    const account = this.getAccount(customerId);

    if (!account || !Number.isSafeInteger(points) || points <= 0) {
      return false;
    }

    const alreadyCredited = account.transactions.some(
      (transaction) => transaction.orderId === orderId && transaction.type === 'credit',
    );

    if (alreadyCredited) {
      return false;
    }

    const transaction: LoyaltyTransaction = {
      id: `LOYALTY-${this.transactionSequence++}`,
      customerId,
      orderId,
      points,
      type: 'credit',
      description: `Pontos recebidos pelo pedido ${orderId}`,
      createdAt: new Date().toISOString(),
    };

    this.updateAccount(account, transaction, points);

    return true;
  }

  redeemPoints(customerId: string, points: number, description: string): boolean {
    const account = this.getAccount(customerId);

    if (!account || !Number.isSafeInteger(points) || points <= 0 || account.balance < points) {
      return false;
    }

    const transaction: LoyaltyTransaction = {
      id: `LOYALTY-${this.transactionSequence++}`,
      customerId,
      points,
      type: 'debit',
      description,
      createdAt: new Date().toISOString(),
    };

    this.updateAccount(account, transaction, -points);

    return true;
  }

  redeemReward(customerId: string, rewardId: string): { ok: boolean; message: string } {
    const reward = this.rewards.find((item) => item.id === rewardId);
    if (!reward) {
      return { ok: false, message: 'Recompensa não encontrada.' };
    }
    const ok = this.redeemPoints(
      customerId,
      reward.pointsCost,
      `Resgate demonstrativo: ${reward.title}`,
    );
    return ok
      ? {
          ok: true,
          message: `Recompensa "${reward.title}" resgatada na demonstração (-${reward.pointsCost} pontos).`,
        }
      : {
          ok: false,
          message: `Saldo insuficiente para resgatar "${reward.title}" (${reward.pointsCost} pontos).`,
        };
  }

  private updateAccount(
    account: LoyaltyAccount,
    transaction: LoyaltyTransaction,
    balanceChange: number,
  ): void {
    this.accounts.update((accounts) =>
      accounts.map((current) =>
        current.customerId === account.customerId
          ? {
              ...current,
              balance: current.balance + balanceChange,
              transactions: [transaction, ...current.transactions],
            }
          : current,
      ),
    );
  }
}
