import type { Rng } from '@president/engine';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { cryptoIds, type IdFactory } from './rooms/ids';
import { RoomService } from './rooms/RoomService';
import { createStaticHandler, send } from './http/staticFiles';
import { attachGateway, broadcastRoom, type GameIo } from './transport/gateway';

export interface GameServerOptions {
  /** Dossier du front compilé ; absent en développement (Vite sert le front). */
  readonly staticDir?: string;
  readonly rng?: Rng;
  readonly ids?: IdFactory;
}

export interface GameServer {
  readonly http: HttpServer;
  readonly service: RoomService;
  listen(port: number, host?: string): Promise<number>;
  close(): Promise<void>;
}

export function createGameServer(options: GameServerOptions = {}): GameServer {
  const serveStatic = options.staticDir ? createStaticHandler(options.staticDir) : null;
  const http = createServer((request, response) => {
    if (request.url === '/healthz') {
      send(response, 200, 'application/json', JSON.stringify({ status: 'ok' }));
      return;
    }
    if (serveStatic && request.method === 'GET') {
      serveStatic(request, response).catch((error: unknown) => {
        console.error('Erreur en servant un fichier statique', error);
        if (!response.headersSent)
          send(response, 500, 'text/plain; charset=utf-8', 'Erreur interne.');
      });
      return;
    }
    send(response, 404, 'text/plain; charset=utf-8', 'Introuvable.');
  });
  const io: GameIo = new Server(http, { maxHttpBufferSize: 16_000, serveClient: false });
  const service: RoomService = new RoomService({
    ids: options.ids ?? cryptoIds,
    rng: options.rng ?? Math.random,
    notify: (room) => broadcastRoom(io, service, room),
  });
  attachGateway(io, service);

  return {
    http,
    service,
    listen: (port, host) =>
      new Promise((resolve) => {
        http.listen(port, host, () => resolve((http.address() as AddressInfo).port));
      }),
    close: () => new Promise((resolve) => void io.close(() => resolve())),
  };
}
