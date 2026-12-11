import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self' 'unsafe-inline'",
};

/** Résout un chemin demandé à l'intérieur de `root`, ou null s'il tente d'en sortir. */
export function resolveInside(root: string, urlPath: string): string | null {
  const decoded = safeDecode(urlPath.split('?')[0] ?? '/');
  if (decoded === null || decoded.includes('\0')) return null;
  const absoluteRoot = resolve(root);
  const target = resolve(join(absoluteRoot, normalize(decoded)));
  return target === absoluteRoot || target.startsWith(absoluteRoot + sep) ? target : null;
}

function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function createStaticHandler(root: string) {
  const indexFile = join(resolve(root), 'index.html');
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const target = resolveInside(root, request.url ?? '/');
    if (target === null) {
      send(response, 400, 'text/plain; charset=utf-8', 'Requête invalide.');
      return;
    }
    const file = (await isFile(target)) ? target : indexFile;
    const immutable = file !== indexFile && file.includes(`${sep}assets${sep}`);
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    createReadStream(file)
      .on('error', (error) => {
        console.error('Lecture de fichier statique impossible', error);
        response.destroy(error);
      })
      .pipe(response);
  };
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export function send(response: ServerResponse, status: number, type: string, body: string): void {
  response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type });
  response.end(body);
}
