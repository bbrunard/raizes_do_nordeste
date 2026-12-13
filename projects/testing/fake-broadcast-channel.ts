import {
  OrderBroadcastFactory,
  OrderBroadcastPort,
  OrderChangeMessage,
} from '../data/src/lib/order-change-channel';

export class FakeBroadcastChannelHub {
  readonly sentMessages: OrderChangeMessage[] = [];
  readonly channels: FakeBroadcastChannel[] = [];

  readonly factory: OrderBroadcastFactory = (name) => this.open(name);

  open(name: string): FakeBroadcastChannel {
    const channel = new FakeBroadcastChannel(name, this);
    this.channels.push(channel);
    return channel;
  }

  broadcast(sender: FakeBroadcastChannel, message: OrderChangeMessage): void {
    this.sentMessages.push(message);
    for (const channel of this.channels) {
      if (channel !== sender && channel.name === sender.name && !channel.closed) {
        channel.dispatch(message);
      }
    }
  }

  dispatchTo(channel: FakeBroadcastChannel, message: unknown): void {
    channel.dispatch(message);
  }
}

export class FakeBroadcastChannel implements OrderBroadcastPort {
  readonly listeners = new Set<(event: MessageEvent) => void>();
  closed = false;

  constructor(
    readonly name: string,
    private readonly hub: FakeBroadcastChannelHub,
  ) {}

  postMessage(message: OrderChangeMessage): void {
    if (this.closed) throw new Error('BroadcastChannel is closed');
    this.hub.broadcast(this, message);
  }

  addEventListener(_type: 'message', listener: (event: MessageEvent) => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'message', listener: (event: MessageEvent) => void): void {
    this.listeners.delete(listener);
  }

  close(): void {
    this.closed = true;
    this.listeners.clear();
  }

  dispatch(data: unknown): void {
    const event = { data } as MessageEvent;
    for (const listener of this.listeners) listener(event);
  }
}
