
type FakeEventHandler = ((event: Event) => void) | null;

class FakeRequest<T = unknown> {
  result!: T;
  error: DOMException | null = null;
  onsuccess: FakeEventHandler = null;
  onerror: FakeEventHandler = null;
}

class FakeDatabase {
  version = 0;
  readonly stores = new Map<string, Map<string, unknown>>();
  readonly indexes = new Set<string>();
  failNextOperation?: string;
  closeCount = 0;

  readonly objectStoreNames = {
    contains: (name: string) => this.stores.has(name),
  };

  get records(): Map<string, unknown> {
    return this.stores.get('orders') ?? new Map();
  }

  onversionchange: FakeEventHandler = null;

  createObjectStore(
    name: string,
    options: IDBObjectStoreParameters,
  ): FakeObjectStore {
    if (options.keyPath !== 'id') {
      throw new Error('Unexpected object store keyPath');
    }

    if (this.stores.has(name)) {
      throw new DOMException('Object store already exists', 'ConstraintError');
    }

    this.stores.set(name, new Map());
    return new FakeObjectStore(this, name);
  }

  transaction(storeName: string, mode: IDBTransactionMode): FakeTransaction {
    if (!this.stores.has(storeName)) {
      throw new DOMException('Object store not found', 'NotFoundError');
    }

    return new FakeTransaction(this, storeName, mode);
  }

  close(): void {
    this.closeCount += 1;
  }
}

class FakeTransaction {
  error: DOMException | null = null;
  oncomplete: FakeEventHandler = null;
  onerror: FakeEventHandler = null;
  onabort: FakeEventHandler = null;

  private pending = 0;
  private aborted = false;
  private completionQueued = false;
  private readonly snapshot: Map<string, unknown>;

  constructor(
    private readonly database: FakeDatabase,
    private readonly storeName: string,
    private readonly mode: IDBTransactionMode,
  ) {
    this.snapshot = new Map(database.stores.get(storeName)!);
  }

  objectStore(name: string): FakeObjectStore {
    if (name !== this.storeName) {
      throw new DOMException('Object store not in transaction', 'NotFoundError');
    }

    return new FakeObjectStore(this.database, name, this);
  }

  abort(): void {
    if (this.aborted) return;

    this.aborted = true;

    if (this.mode === 'readwrite') {
      const records = this.database.stores.get(this.storeName)!;
      records.clear();

      for (const [key, value] of this.snapshot) {
        records.set(key, value);
      }
    }

    queueMicrotask(() => this.onabort?.(new Event('abort')));
  }

  enqueue<T>(request: FakeRequest<T>, action: () => T): void {
    this.pending += 1;

    queueMicrotask(() => {
      if (this.aborted) {
        this.pending -= 1;
        return;
      }

      try {
        request.result = action();
        request.onsuccess?.(new Event('success'));
      } catch (error) {
        const domError =
          error instanceof DOMException
            ? error
            : new DOMException(String(error));

        request.error = domError;
        this.error = domError;
        request.onerror?.(new Event('error'));
        this.onerror?.(new Event('error'));
        this.abort();
      }

      this.pending -= 1;
      this.queueCompletion();
    });
  }

  private queueCompletion(): void {
    if (this.pending !== 0 || this.aborted || this.completionQueued) {
      return;
    }

    this.completionQueued = true;

    queueMicrotask(() => {
      this.completionQueued = false;

      if (this.pending === 0 && !this.aborted) {
        this.oncomplete?.(new Event('complete'));
      }
    });
  }
}

class FakeObjectStore {
  private get records(): Map<string, unknown> {
    const records = this.database.stores.get(this.storeName);

    if (!records) {
      throw new DOMException('Object store not found', 'NotFoundError');
    }

    return records;
  }

  constructor(
    private readonly database: FakeDatabase,
    private readonly storeName: string,
    private readonly transaction?: FakeTransaction,
  ) {}

  createIndex(
    name: string,
    _keyPath: string,
    _options?: IDBIndexParameters,
  ): void {
    this.database.indexes.add(`${this.storeName}:${name}`);
    this.database.indexes.add(name);
  }

  get(key: IDBValidKey): IDBRequest<unknown> {
    return this.request(() => {
      this.failIfRequested('get');
      return this.clone(this.records.get(String(key)));
    });
  }

  getAll(): IDBRequest<unknown[]> {
    return this.request(() => {
      this.failIfRequested('getAll');
      return [...this.records.values()].map((value) => this.clone(value));
    });
  }

  add(value: unknown): IDBRequest<string> {
  return this.request<string>(() => {
    this.failIfRequested('add');

    const id = (value as { id: string }).id;

    if (this.records.has(id)) {
      throw new DOMException('Duplicate key', 'ConstraintError');
    }

    this.records.set(id, this.clone(value));
    return id;
  });
}

  put(value: unknown): IDBRequest<string> {
  return this.request<string>(() => {
    this.failIfRequested('put');

    const id = (value as { id: string }).id;
    this.records.set(id, this.clone(value));

    return id;
  });
}

  private request<T>(action: () => T): IDBRequest<T> {
    const request = new FakeRequest<T>();

    if (!this.transaction) {
      return request as unknown as IDBRequest<T>;
    }

    this.transaction.enqueue(request, action);
    return request as unknown as IDBRequest<T>;
  }

  private failIfRequested(operation: string): void {
    if (this.database.failNextOperation !== operation) return;

    this.database.failNextOperation = undefined;

    throw new DOMException(
      `Forced ${operation} failure`,
      'UnknownError',
    );
  }

  private clone<T>(value: T): T {
    return value === undefined ? value : structuredClone(value);
  }
}

class FakeOpenRequest extends FakeRequest<IDBDatabase> {
  onupgradeneeded: ((event: IDBVersionChangeEvent) => void) | null = null;
  onblocked: FakeEventHandler = null;
}

export class FakeIndexedDbFactory {
  readonly database = new FakeDatabase();

  failOpen = false;
  blockNextOpen = false;

  open(_name: string, version?: number): IDBOpenDBRequest {
    const request = new FakeOpenRequest();

    queueMicrotask(() => {
      if (this.failOpen) {
        request.error = new DOMException(
          'Forced open failure',
          'UnknownError',
        );

        request.onerror?.(new Event('error'));
        return;
      }

      if (this.blockNextOpen) {
        this.blockNextOpen = false;
        request.result = this.database as unknown as IDBDatabase;
        request.onblocked?.(new Event('blocked'));

        queueMicrotask(() => request.onsuccess?.(new Event('success')));
        return;
      }

      const oldVersion = this.database.version;
      const nextVersion = version ?? 1;

      request.result = this.database as unknown as IDBDatabase;

      if (oldVersion < nextVersion) {
        this.database.version = nextVersion;

        request.onupgradeneeded?.({
          oldVersion,
        } as IDBVersionChangeEvent);
      }

      queueMicrotask(() => request.onsuccess?.(new Event('success')));
    });

    return request as unknown as IDBOpenDBRequest;
  }
}
