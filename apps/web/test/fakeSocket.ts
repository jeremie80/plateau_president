import type { Ack } from '@president/protocol';
import type { SocketLike } from '../src/net/GameClient';

type Handler = (...args: never[]) => void;

/** Fausse socket : enregistre les émissions et laisse le test répondre aux accusés de réception. */
export class FakeSocket implements SocketLike {
  connected = false;
  readonly emitted: { event: string; args: unknown[] }[] = [];
  private handlers = new Map<string, Set<Handler>>();
  responder: (event: string, args: unknown[]) => Ack<unknown> = () => ({ ok: true, data: null });

  on(event: string, handler: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
    return this;
  }

  emit(event: string, ...args: unknown[]) {
    this.emitted.push({ event, args: args.slice(0, -1) });
    const ack = args.at(-1);
    if (typeof ack === 'function')
      queueMicrotask(() => ack(this.responder(event, args.slice(0, -1))));
    return this;
  }

  /** Simule un événement envoyé par le serveur. */
  receive(event: string, ...args: unknown[]) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect') this.connected = false;
    for (const handler of this.handlers.get(event) ?? [])
      (handler as (...a: unknown[]) => void)(...args);
  }
}
