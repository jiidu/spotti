// Serves the built game from dist/.

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { createGzip } from 'node:zlib';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
};

// Images are compressed already.
const COMPRESSED_TYPES = new Set(['.html', '.js', '.css', '.svg', '.txt', '.xml', '.md']);

/** Returns the file for a URL path, or null if the path is broken or leads out of the root. */
export function resolveFile(root, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
  return file.startsWith(root + path.sep) ? file : null;
}

export function createStaticHandler(root) {
  return async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }
    const file = resolveFile(root, request.url);
    const info = file && (await stat(file).catch(() => null));
    if (!info?.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    // Built assets have a hash in their name, so they never change under the same address.
    const isHashed = file.startsWith(path.join(root, 'assets') + path.sep);
    const extension = path.extname(file);
    const canCompress = COMPRESSED_TYPES.has(extension);
    const useGzip = canCompress && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
    response.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extension] ?? 'application/octet-stream',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : { 'Content-Length': info.size }),
      ...(canCompress && { Vary: 'Accept-Encoding' }),
      'Cache-Control': isHashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    const content = createReadStream(file).on('error', () => response.destroy());
    if (useGzip) content.pipe(createGzip()).pipe(response);
    else content.pipe(response);
  };
}
