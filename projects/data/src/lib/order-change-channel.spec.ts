import { createEnvironmentInjector, EnvironmentInjector, Injector } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { DEMONSTRATION_LOCATIONS } from './mock-location.service';
import { MockOrderRepository } from './mock-order-repository';
import { OrderSummary } from './models';
import {
  ORDER_BROADCAST_FACTORY,
  ORDER_CHANGE_ORIGIN,
  OrderBroadcastFactory,
  OrderChangeChannel,
} from './order-change-channel';
import { ORDER_PERSISTENCE } from './order-persistence';
import { InMemoryOrderPersistence } from '../../../testing/in-memory-order-persistence';
import { FakeBroadcastChannelHub } from '../../../testing/fake-broadcast-channel';

describe('sincronização de pedidos entre instâncias', () => {
  it('notifica criação e atualização somente depois de persistidas', async () => {
    const persistence = new InMemoryOrderPersistence();
    const hub = new FakeBroadcastChannelHub();
    const injector = createOrderInjector(persistence, 'customer', hub.factory);
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();

    const order = await repository.create(draft());
    expect((await persistence.findById(order.id))?.id).toBe(order.id);
    expect(hub.sentMessages.map((message) => message.type)).toEqual(['order.created']);

    expect(
      await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
        ...current,
        paymentStatus: 'approved',
      })),
    ).toBe(true);
    expect(hub.sentMessages.at(-1)?.type).toBe('payment.updated');
    expect(Object.keys(hub.sentMessages[0]).sort()).toEqual([
      'instanceId',
      'orderId',
      'origin',
      'type',
    ]);

    injector.destroy();
  });

  it('não envia notificações quando criação ou atualização falha', async () => {
    const persistence = new InMemoryOrderPersistence();
    const hub = new FakeBroadcastChannelHub();
    const injector = createOrderInjector(persistence, 'customer', hub.factory);
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();

    persistence.failNextOperation = 'create';
    await expect(repository.create(draft())).rejects.toThrow();
    expect(hub.sentMessages).toHaveLength(0);

    const order = await repository.create(draft());
    persistence.failNextOperation = 'update';
    await expect(
      repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
        ...current,
        paymentStatus: 'approved',
      })),
    ).rejects.toThrow();
    expect(hub.sentMessages.map((message) => message.type)).toEqual(['order.created']);
    injector.destroy();
  });

  it('duas instâncias sincronizam signals relendo IndexedDB sem eco', async () => {
    const persistence = new InMemoryOrderPersistence();
    const hub = new FakeBroadcastChannelHub();
    const customer = createOrderInjector(persistence, 'customer', hub.factory);
    const admin = createOrderInjector(persistence, 'admin', hub.factory);
    const customerRepository = customer.get(MockOrderRepository);
    const adminRepository = admin.get(MockOrderRepository);
    await Promise.all([customerRepository.initialize(), adminRepository.initialize()]);

    const order = await customerRepository.create(draft());
    await flushMessages();
    expect(adminRepository.findById(order.id)).toEqual(order);
    expect(hub.sentMessages).toHaveLength(1);

    expect(
      await adminRepository.update(
        order.id,
        adminRepository.findById(order.id)!.revision,
        (current) => ({
          ...current,
          paymentStatus: 'approved',
        }),
      ),
    ).toBe(true);
    await flushMessages();
    expect(customerRepository.findById(order.id)?.paymentStatus).toBe('approved');

    const updated = adminRepository.findById(order.id)!;
    expect(
      await adminRepository.update(order.id, updated.revision, (current) => ({
        ...current,
        feedback: {
          rating: 5,
          kind: 'evaluation',
          comment: 'Atendimento ótimo',
          createdAt: '2026-11-03T15:20:00.000Z',
        },
      })),
    ).toBe(true);
    await flushMessages();
    expect(customerRepository.findById(order.id)?.feedback?.rating).toBe(5);
    expect(hub.sentMessages.map((message) => message.type)).toEqual([
      'order.created',
      'payment.updated',
      'order.feedback_updated',
    ]);

    const beforeOwnMessage = customerRepository.orders();
    hub.dispatchTo(hub.channels[0], hub.sentMessages[0]);
    await flushMessages();
    expect(customerRepository.orders()).toBe(beforeOwnMessage);

    customer.destroy();
    admin.destroy();
    expect(hub.channels.every((channel) => channel.closed)).toBe(true);
    expect(hub.channels.every((channel) => channel.listeners.size === 0)).toBe(true);
  });

  it('emite eventos compatíveis com transições de cozinha, retirada, cancelamento, substituição e estorno', async () => {
    const persistence = new InMemoryOrderPersistence();
    const hub = new FakeBroadcastChannelHub();
    const injector = createOrderInjector(persistence, 'admin', hub.factory);
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();

    const order = await repository.create(draft());
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      paymentStatus: 'approved',
    }));
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      status: 'confirmed',
    }));
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      status: 'preparing',
    }));
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      status: 'ready',
    }));
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      status: 'completed',
    }));
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      substitution: {
        originalProductName: 'Original',
        suggestedProductName: 'Substituto',
        priceDifferenceInCents: 0,
        reason: 'Demonstração',
        status: 'accepted',
      },
    }));
    await repository.update(order.id, repository.findById(order.id)!.revision, (current) => ({
      ...current,
      refundStatus: 'requested',
    }));

    const cancelled = await repository.create(draft());
    await repository.update(
      cancelled.id,
      repository.findById(cancelled.id)!.revision,
      (current) => ({ ...current, status: 'cancelled' }),
    );
    const requested = await repository.create(draft());
    await repository.update(
      requested.id,
      repository.findById(requested.id)!.revision,
      (current) => ({
        ...current,
        cancellationRequested: true,
      }),
    );

    expect(hub.sentMessages.map((message) => message.type)).toEqual([
      'order.created',
      'payment.updated',
      'order.confirmed',
      'order.preparation_started',
      'order.ready',
      'order.picked_up',
      'order.substitution_updated',
      'order.refund_updated',
      'order.created',
      'order.cancelled',
      'order.created',
      'order.cancellation_requested',
    ]);
    injector.destroy();
  });

  it('mantém a persistência quando BroadcastChannel não está disponível e fecha o canal ao destruir', async () => {
    const persistence = new InMemoryOrderPersistence();
    const unsupported = createOrderInjector(persistence, 'customer', () => undefined);
    const unsupportedRepository = unsupported.get(MockOrderRepository);
    await unsupportedRepository.initialize();
    const order = await unsupportedRepository.create(draft());
    expect((await persistence.findById(order.id))?.id).toBe(order.id);
    unsupported.destroy();

    const hub = new FakeBroadcastChannelHub();
    const injector = createOrderInjector(persistence, 'customer', hub.factory);
    injector.get(OrderChangeChannel);
    const channel = hub.channels[0];
    expect(channel.closed).toBe(false);
    injector.destroy();
    expect(channel.closed).toBe(true);
    expect(channel.listeners.size).toBe(0);
  });
  it('recupera alterações perdidas pelo canal ao retornar o foco e coalesce eventos', async () => {
    const persistence = new InMemoryOrderPersistence();
    const hub = new FakeBroadcastChannelHub();
    const injector = createOrderInjector(persistence, 'customer', hub.factory);
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();
    const order = await repository.create(draft());
    const initialListCalls = persistence.listCalls;

    await persistPaymentUpdate(persistence, order);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flushMessages();

    expect(repository.findById(order.id)?.paymentStatus).toBe('approved');
    expect(persistence.listCalls - initialListCalls).toBe(1);
    expect(hub.sentMessages.map((message) => message.type)).toEqual(['order.created']);
    injector.destroy();
  });

  it('recarrega do IndexedDB quando o documento volta a ficar visível', async () => {
    const persistence = new InMemoryOrderPersistence();
    const injector = createOrderInjector(
      persistence,
      'customer',
      new FakeBroadcastChannelHub().factory,
    );
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();
    const order = await repository.create(draft());
    const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    try {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      const listCalls = persistence.listCalls;
      await persistPaymentUpdate(persistence, order);

      document.dispatchEvent(new Event('visibilitychange'));
      await flushMessages();
      expect(persistence.listCalls).toBe(listCalls);
      expect(repository.findById(order.id)?.paymentStatus).toBe('processing');

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      await flushMessages();
      expect(repository.findById(order.id)?.paymentStatus).toBe('approved');
      expect(persistence.listCalls).toBe(listCalls + 1);
    } finally {
      if (original) Object.defineProperty(document, 'visibilityState', original);
      else Reflect.deleteProperty(document, 'visibilityState');
      injector.destroy();
    }
  });

  it('expõe falha de releitura, preserva Signals e permite nova tentativa', async () => {
    const persistence = new InMemoryOrderPersistence();
    const hub = new FakeBroadcastChannelHub();
    const injector = createOrderInjector(persistence, 'customer', hub.factory);
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();
    const order = await repository.create(draft());
    await persistPaymentUpdate(persistence, order);

    persistence.failNextOperation = 'find';
    hub.dispatchTo(hub.channels[0], {
      type: 'payment.updated',
      orderId: order.id,
      origin: 'admin',
      instanceId: 'another-instance',
    });
    await flushMessages();

    expect(repository.synchronizationError()).toBeInstanceOf(Error);
    expect(repository.findById(order.id)?.paymentStatus).toBe('processing');

    await repository.retrySynchronization();
    expect(repository.synchronizationError()).toBeNull();
    expect(repository.findById(order.id)?.paymentStatus).toBe('approved');
    injector.destroy();
  });

  it('usa uma única consulta para eventos concorrentes de recuperação', async () => {
    const persistence = new InMemoryOrderPersistence();
    const injector = createOrderInjector(
      persistence,
      'customer',
      new FakeBroadcastChannelHub().factory,
    );
    const repository = injector.get(MockOrderRepository);
    await repository.initialize();
    const initialListCalls = persistence.listCalls;

    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flushMessages();

    expect(persistence.listCalls - initialListCalls).toBe(1);
    injector.destroy();
  });
});

function persistPaymentUpdate(
  persistence: InMemoryOrderPersistence,
  order: Pick<OrderSummary, 'id' | 'revision'>,
) {
  return persistence.update(order.id, order.revision, (current) => ({
    changed: true,
    order: { ...current, paymentStatus: 'approved', revision: current.revision + 1 },
  }));
}

function createOrderInjector(
  persistence: InMemoryOrderPersistence,
  origin: 'customer' | 'admin',
  factory: OrderBroadcastFactory,
) {
  return createEnvironmentInjector(
    [
      { provide: ORDER_PERSISTENCE, useValue: persistence },
      { provide: ORDER_CHANGE_ORIGIN, useValue: origin },
      { provide: ORDER_BROADCAST_FACTORY, useValue: factory },
      OrderChangeChannel,
      MockOrderRepository,
    ],
    Injector.NULL as unknown as EnvironmentInjector,
  );
}

function draft() {
  return {
    origin: 'customer' as const,
    status: 'awaiting_review' as const,
    paymentStatus: 'processing' as const,
    paymentMethod: 'pix' as const,
    fulfillmentType: 'pickup' as const,
    storeLocation: DEMONSTRATION_LOCATIONS[0],
    customerName: 'Cliente da sincronização',
    totalInCents: 1800,
    refundStatus: 'none' as const,
    items: [],
  };
}

async function flushMessages(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
