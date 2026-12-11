import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGameServer, type GameServer } from '../src/app';
import { resolveInside } from '../src/http/staticFiles';

describe('résolution des chemins statiques', () => {
  it('reste dans le dossier racine', () => {
    expect(resolveInside('/srv/web', '/assets/app.js')).toBe('/srv/web/assets/app.js');
    expect(resolveInside('/srv/web', '/')).toBe('/srv/web');
  });

  it('refuse les remontées de dossier, même encodées, et les octets nuls', () => {
    expect(resolveInside('/srv/web', '/../etc/passwd')).toBe('/srv/web/etc/passwd');
    expect(resolveInside('/srv/web', '/%2e%2e/%2e%2e/etc/passwd')).toBe('/srv/web/etc/passwd');
    expect(resolveInside('/srv/web', '/a%00b')).toBeNull();
    expect(resolveInside('/srv/web', '/%E0%A4%A')).toBeNull();
  });
});

describe('service des fichiers du front', () => {
  let server: GameServer;
  let url: string;

  beforeAll(async () => {
    const root = mkdtempSync(join(tmpdir(), 'president-web-'));
    mkdirSync(join(root, 'assets'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>Président</title>');
    writeFileSync(join(root, 'assets', 'app.js'), 'console.info(1)');
    server = createGameServer({ staticDir: root });
    url = `http://localhost:${await server.listen(0)}`;
  });

  afterAll(() => server.close());

  it('sert les fichiers avec leur type et des en-têtes de sécurité', async () => {
    const response = await fetch(`${url}/assets/app.js`);
    expect(response.headers.get('content-type')).toContain('text/javascript');
    expect(response.headers.get('cache-control')).toContain('immutable');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('renvoie index.html pour les routes du front (lien de salon)', async () => {
    const response = await fetch(`${url}/r/ABCDE`);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Président');
  });

  it('refuse un chemin mal encodé', async () => {
    expect((await fetch(`${url}/%E0%A4%A`)).status).toBe(400);
  });

  it('refuse les méthodes autres que GET', async () => {
    expect((await fetch(`${url}/`, { method: 'POST' })).status).toBe(404);
  });
});
