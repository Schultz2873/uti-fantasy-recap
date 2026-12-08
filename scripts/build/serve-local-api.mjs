import { createServer } from 'node:http';
import { createServer as createStaticServer } from 'http-server';

const upstream = new URL(process.env.UTI_API_ORIGIN ?? 'http://localhost:8080');
const port = Number(process.env.UTI_FRONTEND_PORT ?? 4200);
const staticServer = createStaticServer({ root: 'dist/uti-fantasy-baseball/browser', cache: -1 });
const serveStatic = staticServer.server.listeners('request')[0];

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/v1/')) {
    serveStatic.call(staticServer.server, request, response);
    return;
  }
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }

  try {
    const target = new URL(upstream);
    target.pathname = url.pathname;
    target.search = url.search;
    const result = await fetch(target, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const body = Buffer.from(await result.arrayBuffer());
    response.writeHead(result.status, {
      'Content-Type': result.headers.get('Content-Type') ?? 'application/json',
      'Cache-Control': 'no-store',
    }).end(body);
  } catch {
    response.writeHead(502, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ detail: 'The local roster API is unavailable.' }));
  }
}).listen(port, '127.0.0.1', () => console.log(`Angular and the local API proxy are at http://localhost:${port}`));
