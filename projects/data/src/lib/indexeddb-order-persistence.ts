import { Injectable } from '@angular/core';
import { OrderSummary } from './models';
import {
  DuplicateOrderIdError,
  OrderPersistence,
  OrderStorageError,
  OrderUpdateDecision,
  PersistedOrderUpdate,
} from './order-persistence';

const DATABASE_NAME = 'raizes-do-nordeste-demo';
const DATABASE_VERSION = 2;
const ORDERS_STORE = 'orders';

@Injectable({ providedIn: 'root' })
export class IndexedDbOrderPersistence implements OrderPersistence {
  private databasePromise?: Promise<IDBDatabase>;
  private migrationRequired = false;

  initialize(): Promise<void> {
    return this.open().then(async () => {
      if (!this.migrationRequired) return;
      await this.migrateMissingRevisions();
      this.migrationRequired = false;
    });
  }

  async list(): Promise<readonly OrderSummary[]> {
    return this.withStore('readonly', (store, finish) => {
      const request = store.getAll() as IDBRequest<OrderSummary[]>;
      request.onsuccess = () => finish(request.result);
    });
  }

  async findById(orderId: string): Promise<OrderSummary | undefined> {
    return this.withStore('readonly', (store, finish) => {
      const request = store.get(orderId) as IDBRequest<OrderSummary | undefined>;
      request.onsuccess = () => finish(request.result);
    });
  }

  async create(order: OrderSummary): Promise<void> {
    try {
      await this.withStore('readwrite', (store, finish) => {
        store.add(order);
        finish(undefined);
      });
    } catch (error) {
      if (this.isConstraintError(error)) {
        throw new DuplicateOrderIdError(`Já existe um pedido com o identificador ${order.id}.`, {
          cause: error,
        });
      }
      throw error;
    }
  }

  async seed(orders: readonly OrderSummary[]): Promise<readonly OrderSummary[]> {
    return this.withStore('readwrite', (store, finish, onComplete) => {
      const inserted: OrderSummary[] = [];
      if (orders.length === 0) {
        finish(inserted);
        return;
      }

      const seenIds = new Set<string>();
      for (const order of orders) {
        if (seenIds.has(order.id)) continue;
        seenIds.add(order.id);
        const request = store.get(order.id) as IDBRequest<OrderSummary | undefined>;
        request.onsuccess = () => {
          if (request.result !== undefined) return;
          store.add(order);
          inserted.push(order);
        };
      }
      onComplete(() => inserted);
    });
  }

  async update(
    orderId: string,
    expectedRevision: number,
    decide: (current: OrderSummary) => OrderUpdateDecision,
  ): Promise<PersistedOrderUpdate> {
    return this.withStore('readwrite', (store, finish) => {
      const request = store.get(orderId) as IDBRequest<OrderSummary | undefined>;
      request.onsuccess = () => {
        const stored = request.result;
        if (!stored) {
          finish({ outcome: 'not_found' });
          return;
        }
        const current = { ...stored, revision: stored.revision ?? 1 };
        if (current.revision !== expectedRevision) {
          finish({ outcome: 'unchanged' });
          return;
        }

        const decision = decide(current);
        if (!decision.changed) {
          finish({ outcome: 'unchanged' });
          return;
        }
        store.put(decision.order);
        finish({ outcome: 'updated', order: decision.order });
      };
    });
  }

  private async migrateMissingRevisions(): Promise<void> {
    await this.withStore('readwrite', (store, finish) => {
      const request = store.getAll() as IDBRequest<OrderSummary[]>;
      request.onsuccess = () => {
        for (const order of request.result) {
          if (!Number.isSafeInteger(order.revision) || order.revision < 1) {
            store.put({ ...order, revision: 1 });
          }
        }
        finish(undefined);
      };
    });
  }

  private open(): Promise<IDBDatabase> {
    if (this.databasePromise) return this.databasePromise;

    this.databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const factory = globalThis.indexedDB;
      if (!factory) {
        reject(new OrderStorageError('IndexedDB não está disponível neste navegador.'));
        return;
      }

      let request: IDBOpenDBRequest;
      try {
        request = factory.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        reject(this.asStorageError('Não foi possível abrir o armazenamento de pedidos.', error));
        return;
      }

      let blocked = false;
      request.onupgradeneeded = (event) => {
        const database = request.result;
        const oldVersion = event.oldVersion;
        this.migrationRequired = oldVersion < 2;

        if (oldVersion < 1 && !database.objectStoreNames.contains(ORDERS_STORE)) {
          const store = database.createObjectStore(ORDERS_STORE, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
          store.createIndex('origin', 'origin', { unique: false });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        if (blocked) {
          database.close();
          return;
        }
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => reject(this.asStorageError('Falha ao abrir o banco de pedidos.', request.error));
      request.onblocked = () => {
        blocked = true;
        reject(new OrderStorageError('A atualização do banco está bloqueada por outra aba.'));
      };
    }).catch((error: unknown) => {
      this.databasePromise = undefined;
      throw error;
    });

    return this.databasePromise;
  }

  private async withStore<T>(
    mode: IDBTransactionMode,
    work: (
      store: IDBObjectStore,
      finish: (result: T) => void,
      onComplete: (result: () => T) => void,
    ) => void,
  ): Promise<T> {
    const database = await this.open();
    return new Promise<T>((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction(ORDERS_STORE, mode);
      } catch (error) {
        reject(this.asStorageError('Não foi possível iniciar a transação de pedidos.', error));
        return;
      }

      let result: T;
      let hasResult = false;
      let transactionError: unknown;
      let resultFactory: (() => T) | undefined;
      const finish = (value: T) => {
        result = value;
        hasResult = true;
      };
      const onComplete = (factory: () => T) => {
        resultFactory = factory;
      };

      transaction.oncomplete = () => {
        try {
          if (resultFactory) finish(resultFactory());
          if (!hasResult) {
            reject(new OrderStorageError('A transação terminou sem produzir um resultado.'));
            return;
          }
          resolve(result);
        } catch (error) {
          reject(this.asStorageError('Falha ao concluir a transação de pedidos.', error));
        }
      };
      transaction.onerror = () => {
        reject(this.asStorageError('Falha de leitura ou escrita no banco de pedidos.', transaction.error ?? transactionError));
      };
      transaction.onabort = () => {
        reject(this.asStorageError('A transação de pedidos foi cancelada.', transaction.error ?? transactionError));
      };

      try {
        work(transaction.objectStore(ORDERS_STORE), finish, onComplete);
      } catch (error) {
        transactionError = error;
        try {
          transaction.abort();
        } catch {
          reject(this.asStorageError('Falha ao executar a operação de pedidos.', error));
        }
      }
    });
  }

  private isConstraintError(error: unknown): boolean {
    return error instanceof OrderStorageError && error.cause instanceof DOMException
      ? error.cause.name === 'ConstraintError'
      : error instanceof DOMException && error.name === 'ConstraintError';
  }

  private asStorageError(message: string, cause?: unknown): OrderStorageError {
    return cause instanceof OrderStorageError
      ? cause
      : new OrderStorageError(message, cause === undefined ? undefined : { cause });
  }
}

