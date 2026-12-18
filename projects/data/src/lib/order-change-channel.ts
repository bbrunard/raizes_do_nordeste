import { inject, Injectable, InjectionToken, OnDestroy } from '@angular/core';

export type OrderChangeOrigin = 'customer' | 'admin';

export type OrderChangeEventType =
  | 'order.created'
  | 'notification.updated'
  | 'payment.updated'
  | 'order.confirmed'
  | 'order.preparation_started'
  | 'order.ready'
  | 'order.picked_up'
  | 'order.cancelled'
  | 'order.cancellation_requested'
  | 'order.substitution_updated'
  | 'order.refund_updated'
  | 'order.feedback_updated';

export interface OrderChangeMessage {
  readonly type: OrderChangeEventType;
  readonly orderId: string;
  readonly origin: OrderChangeOrigin;
  readonly instanceId: string;
}

export interface OrderBroadcastPort {
  postMessage(message: OrderChangeMessage): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  close(): void;
}

export type OrderBroadcastFactory = (channelName: string) => OrderBroadcastPort | undefined;

export const ORDER_CHANGE_ORIGIN = new InjectionToken<OrderChangeOrigin>('ORDER_CHANGE_ORIGIN');

export const ORDER_BROADCAST_FACTORY = new InjectionToken<OrderBroadcastFactory>(
  'ORDER_BROADCAST_FACTORY',
  {
    factory: () => (channelName) => {
      if (typeof globalThis.BroadcastChannel !== 'function') return undefined;
      return new globalThis.BroadcastChannel(channelName);
    },
  },
);

const CHANNEL_NAME = 'raizes-do-nordeste:order-changes:v1';
const EVENT_TYPES = new Set<OrderChangeEventType>([
  'order.created',
  'notification.updated',
  'payment.updated',
  'order.confirmed',
  'order.preparation_started',
  'order.ready',
  'order.picked_up',
  'order.cancelled',
  'order.cancellation_requested',
  'order.substitution_updated',
  'order.refund_updated',
  'order.feedback_updated',
]);

@Injectable({ providedIn: 'root' })
export class OrderChangeChannel implements OnDestroy {
  readonly instanceId = createInstanceId();
  private readonly origin = inject(ORDER_CHANGE_ORIGIN);
  private readonly factory = inject(ORDER_BROADCAST_FACTORY);
  private readonly listeners = new Set<(message: OrderChangeMessage) => void>();
  private readonly channel?: OrderBroadcastPort;
  private readonly receive = (event: MessageEvent): void => {
    const message = parseMessage(event.data);
    if (!message || message.instanceId === this.instanceId) return;
    for (const listener of this.listeners) {
      try {
        listener(message);
      } catch {
      }
    }
  };

  constructor() {
    try {
      this.channel = this.factory(CHANNEL_NAME);
      this.channel?.addEventListener('message', this.receive);
    } catch {
    }
  }

  subscribe(listener: (message: OrderChangeMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(type: OrderChangeEventType, orderId: string): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage({
        type,
        orderId,
        origin: this.origin,
        instanceId: this.instanceId,
      } satisfies OrderChangeMessage);
    } catch {
    }
  }

  publishNotificationUpdate(): void {
    this.publish('notification.updated', 'admin_notifications');
  }

  ngOnDestroy(): void {
    this.channel?.removeEventListener('message', this.receive);
    this.channel?.close();
    this.listeners.clear();
  }
}

function parseMessage(value: unknown): OrderChangeMessage | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const message = value as Partial<OrderChangeMessage>;
  if (
    !EVENT_TYPES.has(message.type as OrderChangeEventType) ||
    typeof message.orderId !== 'string' ||
    message.orderId.length === 0 ||
    (message.origin !== 'customer' && message.origin !== 'admin') ||
    typeof message.instanceId !== 'string' ||
    message.instanceId.length === 0
  ) {
    return undefined;
  }
  return message as OrderChangeMessage;
}

function createInstanceId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  );
}
