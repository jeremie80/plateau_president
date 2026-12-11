import { createGameServer } from './app';

const port = Number(process.env.PORT ?? 3000);
const staticDir = process.env.STATIC_DIR;

const server = createGameServer(staticDir ? { staticDir } : {});
const actualPort = await server.listen(port, '0.0.0.0');
console.info(`Serveur Président à l’écoute sur le port ${actualPort}`);

const shutdown = () => {
  console.info('Arrêt du serveur…');
  void server.close().then(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
