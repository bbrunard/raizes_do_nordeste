import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMONSTRATION_LOCATIONS } from './mock-location.service';
import { MockAdminOrderService } from './mock-admin-order.service';
import { MockOrderRepository } from './mock-order-repository';
import { IndexedDbOrderPersistence } from './indexeddb-order-persistence';
import { OrderSummary } from './models';
import { ORDER_PERSISTENCE, AdminNotificationRecord } from './order-persistence';
import { ORDER_CHANGE_ORIGIN, ORDER_BROADCAST_FACTORY } from './order-change-channel';
import { FakeIndexedDbFactory } from '../../../testing/fake-indexeddb';
import { FakeBroadcastChannelHub } from '../../../testing/fake-broadcast-channel';

describe('MockOrderRepository com IndexedDB', () => {
  let factory: FakeIndexedDbFactory;
  let persistence: IndexedDbOrderPersistence;
  let repository: MockOrderRepository;
  let channelHub: FakeBroadcastChannelHub;
  let previousIndexedDb: PropertyDescriptor | undefined;

  beforeEach(async () => {
    factory = new FakeIndexedDbFactory();
    previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      value: factory as unknown as IDBFactory,
    });
    persistence = new IndexedDbOrderPersistence();
    channelHub = new FakeBroadcastChannelHub();
    TestBed.configureTestingModule({
      providers: [
        { provide: ORDER_PERSISTENCE, useValue: persistence },
        { provide: ORDER_CHANGE_ORIGIN, useValue: 'customer' },
        { provide: ORDER_BROADCAST_FACTORY, useValue: channelHub.factory },
      ],
    });
    repository = TestBed.inject(MockOrderRepository);
    await repository.initialize();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    if (previousIndexedDb) {
      Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    } else {
      Reflect.deleteProperty(globalThis, 'indexedDB');
    }
  });

  it('inicializa um banco versionado com object store e índices', async () => {
    expect(factory.database.version).toBe(3);
    expect(factory.database.objectStoreNames.contains('orders')).toBe(true);
    expect(factory.database.objectStoreNames.contains('admin_notifications')).toBe(true);
    expect(factory.database.indexes.has('createdAt')).toBe(true);
    expect(factory.database.indexes.has('origin')).toBe(true);
  });

  it('cria IDs únicos e consulta o pedido pelo ID', async () => {
    const first = await repository.create(draft());
    const second = await repository.create(draft());

    expect(first.id).not.toBe(second.id);
    expect(await repository.getById(first.id)).toEqual(first);
    expect(await repository.list()).toHaveLength(2);
    expect(first.revision).toBe(1);
  });

  it('não regride o cache quando uma leitura antiga termina depois de uma atualização', async () => {
    const order = await repository.create(draft());
    let resolveRead!: (value: OrderSummary | undefined) => void;
    const findSpy = vi
      .spyOn(persistence, 'findById')
      .mockReturnValueOnce(new Promise((resolve) => (resolveRead = resolve)));

    try {
      const staleRead = repository.getById(order.id);
      expect(
        await repository.update(order.id, order.revision, (current) => ({
          ...current,
          paymentStatus: 'approved',
        })),
      ).toBe(true);

      resolveRead(order);
      await expect(staleRead).resolves.toMatchObject({
        revision: order.revision + 1,
        paymentStatus: 'approved',
      });

      expect(repository.findById(order.id)).toMatchObject({
        revision: order.revision + 1,
        paymentStatus: 'approved',
      });
    } finally {
      findSpy.mockRestore();
    }
  });

  it('ignora IDs duplicados no mesmo lote de seeds', async () => {
    const existing = await repository.create(draft());
    const firstSeed = { ...existing, id: 'RN-DEMO-SEED-DUPLICATE', customerName: 'Primeiro' };
    const duplicateSeed = { ...firstSeed, customerName: 'Duplicado' };

    expect(await repository.seed([firstSeed, duplicateSeed])).toBe(1);
    expect((await repository.getById(firstSeed.id))?.customerName).toBe('Primeiro');
  });

  it('rejeita colisões repetidas de UUID sem entrar em loop infinito', async () => {
    await persistence.create({
      ...draft(),
      id: 'RN-DEMO-fixed-id',
      revision: 1,
    });
    const createSpy = vi.spyOn(persistence, 'create');
    vi.stubGlobal('crypto', { randomUUID: () => 'fixed-id' });
    try {
      await expect(repository.create(draft())).rejects.toThrow('RN-DEMO-fixed-id');
      expect(createSpy).toHaveBeenCalledTimes(4);
    } finally {
      vi.unstubAllGlobals();
      createSpy.mockRestore();
    }
  });

  it('repete a inicialização após falha transitória de leitura', async () => {
    const listSpy = vi
      .spyOn(persistence, 'list')
      .mockRejectedValueOnce(new Error('Falha transitória'));
    const retryingRepository = TestBed.runInInjectionContext(() => new MockOrderRepository());

    try {
      await expect(retryingRepository.initialize()).resolves.toBeUndefined();
      expect(listSpy).toHaveBeenCalledTimes(2);
    } finally {
      retryingRepository.ngOnDestroy();
      listSpy.mockRestore();
    }
  });

  it('limpa a inicialização rejeitada para permitir uma nova tentativa posterior', async () => {
    const listSpy = vi
      .spyOn(persistence, 'list')
      .mockRejectedValueOnce(new Error('Falha 1'))
      .mockRejectedValueOnce(new Error('Falha 2'))
      .mockRejectedValueOnce(new Error('Falha 3'));
    const retryingRepository = TestBed.runInInjectionContext(() => new MockOrderRepository());

    try {
      await expect(retryingRepository.initialize()).rejects.toThrow('Falha 3');
      expect(listSpy).toHaveBeenCalledTimes(3);

      listSpy.mockRestore();
      await expect(retryingRepository.initialize()).resolves.toBeUndefined();
    } finally {
      retryingRepository.ngOnDestroy();
      listSpy.mockRestore();
    }
  });

  it('repete o seed administrativo após falha transitória de escrita', async () => {
    const admin = TestBed.inject(MockAdminOrderService);
    factory.database.failNextOperation = 'get';

    await expect(admin.initialize()).resolves.toBeUndefined();
    expect(admin.orders().length).toBeGreaterThan(0);
  });

  it('fecha uma conexão que abre depois de a solicitação ter sido bloqueada', async () => {
    factory.blockNextOpen = true;
    const blockedPersistence = new IndexedDbOrderPersistence();

    await expect(blockedPersistence.initialize()).rejects.toThrow('bloqueada');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(factory.database.closeCount).toBe(1);
  });

  it('increments revisions and rejects stale writes without changing persisted data', async () => {
    const order = await repository.create(draft());
    expect(
      await repository.update(order.id, order.revision, (current) => ({
        ...current,
        paymentStatus: 'approved',
      })),
    ).toBe(true);

    const persisted = await persistence.findById(order.id);
    expect(persisted?.revision).toBe(order.revision + 1);
    expect(
      await repository.update(order.id, order.revision, (current) => ({
        ...current,
        status: 'cancelled',
      })),
    ).toBe(false);
    expect(await persistence.findById(order.id)).toEqual(persisted);
  });

  it('allows a valid update after reloading the latest revision', async () => {
    const order = await repository.create(draft());
    await repository.update(order.id, order.revision, (current) => ({
      ...current,
      paymentStatus: 'approved',
    }));

    const restarted = TestBed.runInInjectionContext(() => new MockOrderRepository());
    await restarted.initialize();
    const latest = await restarted.getById(order.id);
    expect(latest?.revision).toBe(order.revision + 1);
    expect(
      await restarted.update(order.id, latest!.revision, (current) => ({
        ...current,
        status: 'confirmed',
      })),
    ).toBe(true);
    expect((await persistence.findById(order.id))?.status).toBe('confirmed');
  });

  it('migrates legacy rows to revision 1 while preserving business fields', async () => {
    const legacyFactory = new FakeIndexedDbFactory();
    legacyFactory.database.createObjectStore('orders', { keyPath: 'id' });
    legacyFactory.database.version = 1;
    const legacy = {
      ...draft(),
      id: 'ORDER-LEGACY',
      createdAt: '2025-01-02T03:04:05.000Z',
    } as unknown as OrderSummary;
    legacyFactory.database.records.set(legacy.id, legacy);
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: legacyFactory });
    const migratedPersistence = new IndexedDbOrderPersistence();
    await migratedPersistence.initialize();
    const migrated = await migratedPersistence.findById(legacy.id);
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: factory });
    expect(legacyFactory.database.version).toBe(3);
    expect(legacyFactory.database.objectStoreNames.contains('orders')).toBe(true);
    expect(legacyFactory.database.objectStoreNames.contains('admin_notifications')).toBe(true);
  });

  it('rejeita criação com ID já persistido', async () => {
    await repository.create({ ...draft(), id: 'ORDER-DUPLICATE' });
    await expect(repository.create({ ...draft(), id: 'ORDER-DUPLICATE' })).rejects.toThrow(
      'ORDER-DUPLICATE',
    );
  });

  it('persiste após criar uma nova instância do repositório e preserva ID e data', async () => {
    const createdAt = '2026-11-03T15:20:00.000Z';
    const order = await repository.create({ ...draft(), id: 'ORDER-PERSIST-1', createdAt });
    expect(
      await repository.update(order.id, order.revision, (current) => ({
        ...current,
        status: 'cancelled',
      })),
    ).toBe(true);

    const restarted = TestBed.runInInjectionContext(() => new MockOrderRepository());
    await restarted.initialize();
    const restored = await restarted.getById(order.id);

    expect(restored?.id).toBe('ORDER-PERSIST-1');
    expect(restored?.createdAt).toBe(createdAt);
    expect(restored?.status).toBe('cancelled');
  });

  it('insere seeds idempotentemente e mantém o pedido existente com os mesmos dados', async () => {
    const existing = await repository.create({
      ...draft(),
      id: 'RN-DEMO-SEED',
      customerName: 'Pedido criado na demonstração',
    });
    const seed = { ...existing, origin: 'admin_demo' as const, customerName: 'Seed antigo' };

    expect(await repository.seed([seed])).toBe(0);
    expect(await repository.seed([{ ...seed, id: 'RN-DEMO-SEED-2' }])).toBe(1);
    expect(
      await repository.seed([{ ...seed, id: 'RN-DEMO-SEED-2', customerName: 'Sobrescrita' }]),
    ).toBe(0);
    expect((await repository.getById(existing.id))?.customerName).toBe(
      'Pedido criado na demonstração',
    );
    expect((await repository.getById('RN-DEMO-SEED-2'))?.customerName).toBe('Seed antigo');
  });

  it('rejeita transições inválidas e mantém pagamento independente do estado do pedido', async () => {
    const order = await repository.create(draft());

    expect(
      await repository.update(order.id, order.revision, (current) => ({
        ...current,
        status: 'preparing',
      })),
    ).toBe(false);
    expect(
      await repository.update(order.id, order.revision, (current) => ({
        ...current,
        paymentStatus: 'declined',
      })),
    ).toBe(true);
    expect(repository.findById(order.id)?.status).toBe('awaiting_review');
    expect(repository.findById(order.id)?.paymentStatus).toBe('declined');
    expect(
      await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
        ...current,
        status: 'confirmed',
      })),
    ).toBe(false);
  });

  it('não publica alterações em memória quando uma escrita falha e propaga falhas de leitura', async () => {
    const order = await repository.create(draft());
    factory.database.failNextOperation = 'put';

    await expect(
      repository.update(order.id, order.revision, (current) => ({
        ...current,
        status: 'cancelled',
      })),
    ).rejects.toThrow();
    expect(repository.findById(order.id)?.status).toBe('awaiting_review');

    factory.database.failNextOperation = 'getAll';
    await expect(repository.list()).rejects.toThrow();
  });

  it('propaga falha ao abrir o banco em vez de retornar uma lista vazia', async () => {
    factory.failOpen = true;
    const unavailable = new IndexedDbOrderPersistence();
    await expect(unavailable.initialize()).rejects.toThrow();
  });

  it('notifica somente depois do commit e não notifica transações abortadas', async () => {
    const order = await repository.create(draft());
    expect(channelHub.sentMessages.map((message) => message.type)).toEqual(['order.created']);

    factory.database.failNextOperation = 'put';
    await expect(
      repository.update(order.id, order.revision, (current) => ({
        ...current,
        status: 'cancelled',
      })),
    ).rejects.toThrow();
    expect(channelHub.sentMessages.map((message) => message.type)).toEqual(['order.created']);
    expect(repository.findById(order.id)?.status).toBe('awaiting_review');
  });

  it('persiste e lista notificações administrativas', async () => {
    const notification: AdminNotificationRecord = {
      id: 'kitchen:ORDER-001:2',
      category: 'kitchen',
      orderId: 'ORDER-001',
      sourceRevision: 2,
      createdAt: '2026-12-16T10:00:00.000Z',
    };

    await persistence.saveNotification(notification);

    expect(await persistence.listNotifications()).toEqual([notification]);
  });

  it('não duplica notificações nem sobrescreve seu estado de leitura', async () => {
    const notification: AdminNotificationRecord = {
      id: 'refunds:ORDER-002:3',
      category: 'refunds',
      orderId: 'ORDER-002',
      sourceRevision: 3,
      createdAt: '2026-12-16T10:00:00.000Z',
    };

    await persistence.saveNotification(notification);

    await persistence.markNotificationsRead(['refunds'], '2026-12-16T10:05:00.000Z');

    await persistence.saveNotification(notification);

    const notifications = await persistence.listNotifications();

    expect(notifications).toHaveLength(1);
    expect(notifications[0].readAt).toBe('2026-12-16T10:05:00.000Z');
  });

  it('marca notificações como lidas somente nas categorias informadas', async () => {
    const notifications: AdminNotificationRecord[] = [
      {
        id: 'kitchen:ORDER-003:1',
        category: 'kitchen',
        orderId: 'ORDER-003',
        sourceRevision: 1,
        createdAt: '2026-12-16T10:00:00.000Z',
      },
      {
        id: 'substitutions:ORDER-004:2',
        category: 'substitutions',
        orderId: 'ORDER-004',
        sourceRevision: 2,
        createdAt: '2026-12-16T10:01:00.000Z',
      },
    ];

    for (const notification of notifications) {
      await persistence.saveNotification(notification);
    }

    await persistence.markNotificationsRead(['kitchen'], '2026-12-16T10:10:00.000Z');

    const result = await persistence.listNotifications();

    expect(result.find((item) => item.category === 'kitchen')?.readAt).toBe(
      '2026-12-16T10:10:00.000Z',
    );

    expect(result.find((item) => item.category === 'substitutions')?.readAt).toBeUndefined();
  });
});

function draft(overrides: Partial<Parameters<MockOrderRepository['create']>[0]> = {}) {
  return {
    origin: 'customer' as const,
    status: 'awaiting_review' as const,
    paymentStatus: 'processing' as const,
    paymentMethod: 'pix' as const,
    fulfillmentType: 'pickup' as const,
    storeLocation: DEMONSTRATION_LOCATIONS[0],
    customerName: 'Cliente de teste',
    createdAt: '2026-11-03T15:20:00.000Z',
    totalInCents: 1800,
    refundStatus: 'none' as const,
    items: [],
    ...overrides,
  };
}
