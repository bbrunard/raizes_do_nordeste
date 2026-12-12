
import { Injectable, signal } from '@angular/core';
import {
  LoyaltyAccount,
  LoyaltyTransaction,
} from './models';

@Injectable({
  providedIn: 'root',
})
export class MockLoyaltyService {
  private transactionSequence = 1;

  private readonly accounts = signal<readonly LoyaltyAccount[]>([
    {
      customerId: 'demo-customer-001',
      balance: 425,
      transactions: [],
    },
  ]);

  readonly accounts$ = this.accounts.asReadonly();

  getAccount(customerId: string): LoyaltyAccount | undefined {
    return this.accounts().find(
      account => account.customerId === customerId
    );
  }

  getBalance(customerId: string): number {
    return this.getAccount(customerId)?.balance ?? 0;
  }

  getTransactions(
    customerId: string
  ): readonly LoyaltyTransaction[] {
    return this.getAccount(customerId)?.transactions ?? [];
  }

  creditForCompletedOrder(
    customerId: string,
    orderId: string,
    points: number,
  ): boolean {
    const account = this.getAccount(customerId);

    if (!account || !Number.isSafeInteger(points) || points <= 0) {
      return false;
    }

    const alreadyCredited = account.transactions.some(
      transaction =>
        transaction.orderId === orderId &&
        transaction.type === 'credit'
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

  redeemPoints(
    customerId: string,
    points: number,
    description: string,
  ): boolean {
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

  private updateAccount(
    account: LoyaltyAccount,
    transaction: LoyaltyTransaction,
    balanceChange: number,
  ): void {
    this.accounts.update(accounts =>
      accounts.map(current =>
        current.customerId === account.customerId
          ? {
              ...current,
              balance: current.balance + balanceChange,
              transactions: [
                transaction,
                ...current.transactions,
              ],
            }
          : current
      )
    );
  }
}
