import type { ClientToServerEvents, ServerToClientEvents } from '@president/protocol';
import { io, type Socket } from 'socket.io-client';

export function createSocket(): Socket<ServerToClientEvents, ClientToServerEvents> {
  return io({ transports: ['websocket', 'polling'] });
}
