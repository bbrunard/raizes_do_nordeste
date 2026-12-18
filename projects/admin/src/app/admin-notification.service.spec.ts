import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEMONSTRATION_LOCATIONS,
  MockOrderRepository,
  ORDER_BROADCAST_FACTORY,
  ORDER_CHANGE_ORIGIN,
  ORDER_PERSISTENCE,
  OrderChangeChannel,
  OrderSummary,
} from '@raizes/data';
import { InMemoryOrderPersistence } from '../../../testing/in-memory-order-persistence';
import { FakeBroadcastChannelHub } from '../../../testing/fake-broadcast-channel';
import { AdminNotificationService } from './admin-notification.service';

describe('AdminNotificationService', () => {
  let persistence: InMemoryOrderPersistence;
  let repository: MockOrderRepository;
  let service: AdminNotificationService;
  let channelHub: FakeBroadcastChannelHub;

  beforeEach(async () => {
    persistence = new InMemoryOrderPersistence();
    channelHub = new FakeBroadcastChannelHub();
    await TestBed.configureTestingModule({
      providers: [
        { provide: ORDER_PERSISTENCE, useValue: persistence },
        { provide: ORDER_CHANGE_ORIGIN, useValue: 'admin' },
        { provide: ORDER_BROADCAST_FACTORY, useValue: channelHub.factory },
      ],
    }).compileComponents();

    repository = TestBed.inject(MockOrderRepository);
    service = TestBed.inject(AdminNotificationService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('não gera notificações retroativas para pedidos existentes', async () => {
    await repository.initialize();
    await repository.create(draft());

    await service.initialize();
    TestBed.flushEffects();
    await service.waitForProcessing();

    expect(service.notifications()).toEqual([]);
  });

  it('gera payment_verification ao criar pedido em processamento', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();

    expect(service.notifications()).toEqual([
      expect.objectContaining({
        category: 'payment_verification',
        orderId: order.id,
      }),
    ]);
  });

  it('gera order_review quando pagamento aprovado entra em conferência', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();

    await updateOrder(order.id, (current) => ({
      ...current,
      paymentStatus: 'approved',
    }));

    expect(service.notifications()).toContainEqual(
      expect.objectContaining({
        category: 'order_review',
        orderId: order.id,
      }),
    );
  });

  it('gera kitchen ao confirmar pedido', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();
    await updateOrder(order.id, (current) => ({
      ...current,
      paymentStatus: 'approved',
    }));
    await updateOrder(order.id, (current) => ({
      ...current,
      status: 'confirmed',
    }));

    expect(service.notifications()).toContainEqual(
      expect.objectContaining({
        category: 'kitchen',
        orderId: order.id,
      }),
    );
  });

  it('não duplica kitchen ao avançar para preparing e remove a contagem ativa', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();
    await updateOrder(order.id, (current) => ({
      ...current,
      paymentStatus: 'approved',
    }));
    await updateOrder(order.id, (current) => ({
      ...current,
      status: 'confirmed',
    }));
    await updateOrder(order.id, (current) => ({
      ...current,
      status: 'preparing',
    }));

    expect(service.notifications().filter((item) => item.category === 'kitchen')).toHaveLength(1);
    expect(service.unreadCounts().kitchen).toBe(0);
  });

  it('gera substitutions ao solicitar substituição', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();

    await updateOrder(order.id, (current) => ({
      ...current,
      substitution: {
        originalProductName: 'Produto original',
        suggestedProductName: 'Produto sugerido',
        priceDifferenceInCents: 0,
        reason: 'Produto indisponível',
        status: 'pending',
      },
    }));

    expect(service.notifications()).toContainEqual(
      expect.objectContaining({
        category: 'substitutions',
        orderId: order.id,
      }),
    );
  });

  it('gera refunds ao solicitar estorno', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();

    await updateOrder(order.id, (current) => ({
      ...current,
      refundStatus: 'requested',
    }));

    expect(service.notifications()).toContainEqual(
      expect.objectContaining({
        category: 'refunds',
        orderId: order.id,
      }),
    );
  });

  it('marca como lidas somente as categorias informadas', async () => {
    await service.initialize();
    const notifications = [
      {
        id: 'kitchen:ORDER-1:1',
        category: 'kitchen' as const,
        orderId: 'ORDER-1',
        sourceRevision: 1,
        createdAt: '2026-12-18T10:00:00.000Z',
      },
      {
        id: 'substitutions:ORDER-2:1',
        category: 'substitutions' as const,
        orderId: 'ORDER-2',
        sourceRevision: 1,
        createdAt: '2026-12-18T10:00:00.000Z',
      },
    ];
    for (const notification of notifications) {
      await persistence.saveNotification(notification);
    }
    await service.refreshNotifications();

    await service.markAsRead(['kitchen']);

    const persisted = await persistence.listNotifications();
    expect(persisted.find((item) => item.category === 'kitchen')?.readAt).toBeDefined();
    expect(persisted.find((item) => item.category === 'substitutions')?.readAt).toBeUndefined();
  });

  it('persiste notificações após reinicialização do serviço', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();

    const restarted = TestBed.runInInjectionContext(() => new AdminNotificationService());
    await restarted.initialize();

    expect(restarted.notifications()).toContainEqual(
      expect.objectContaining({
        category: 'payment_verification',
        orderId: order.id,
      }),
    );
    restarted.ngOnDestroy();
  });

  it('remove a contagem ativa quando a solicitação deixa de atender ao critério', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();
    expect(service.unreadCounts().payment_verification).toBe(1);

    await updateOrder(order.id, (current) => ({
      ...current,
      paymentStatus: 'approved',
    }));

    expect(service.unreadCounts().payment_verification).toBe(0);
    expect(service.unreadCounts().order_review).toBe(1);
  });

  it('não gera notificações para pedidos admin_demo', async () => {
    await service.initialize();
    await repository.create(draft({ origin: 'admin_demo' }));
    await flushDetection();

    expect(service.notifications()).toEqual([]);
  });

  it('não duplica notificações em atualizações repetidas', async () => {
    await service.initialize();
    const order = await repository.create(draft());
    await flushDetection();

    await updateOrder(order.id, (current) => ({
      ...current,
      customerName: 'Nome atualizado',
    }));

    expect(
      service.notifications().filter((item) => item.category === 'payment_verification'),
    ).toHaveLength(1);
  });

  it('sincroniza marcação de leitura entre instâncias na mesma origem', async () => {
    await service.initialize();
    await persistence.saveNotification({
      id: 'kitchen:ORDER-SYNC:1',
      category: 'kitchen',
      orderId: 'ORDER-SYNC',
      sourceRevision: 1,
      createdAt: '2026-12-18T10:00:00.000Z',
    });
    await service.refreshNotifications();

    const secondInjector = createEnvironmentInjector(
      [
        AdminNotificationService,
        {
          provide: OrderChangeChannel,
          useFactory: () => new OrderChangeChannel(),
        },
      ],
      TestBed.inject(EnvironmentInjector),
    );
    const second = secondInjector.get(AdminNotificationService);
    await second.initialize();

    await service.markAsRead(['kitchen']);
    await Promise.resolve();
    await Promise.resolve();

    expect(second.notifications()[0].readAt).toBeDefined();
    expect(channelHub.sentMessages.at(-1)?.type).toBe('notification.updated');
    secondInjector.destroy();
  });

  async function flushDetection(): Promise<void> {
    TestBed.flushEffects();
    await service.waitForProcessing();
  }

  async function updateOrder(
    orderId: string,
    updater: (current: OrderSummary) => OrderSummary,
  ): Promise<void> {
    const current = repository.findById(orderId)!;
    await repository.update(orderId, current.revision, updater);
    await flushDetection();
  }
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
    createdAt: '2026-12-18T10:00:00.000Z',
    totalInCents: 1800,
    refundStatus: 'none' as const,
    items: [],
    ...overrides,
  };
}
