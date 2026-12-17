import { Hono } from 'hono';
import { createApiApp } from '../server/app';
import type { WorkerBindings } from '../server/types';

const workerApi = new Hono<{ Bindings: WorkerBindings }>();
workerApi.route('/api', createApiApp());

export default {
  async fetch(request: Request, env: WorkerBindings): Promise<Response> {
    const url = new URL(request.url);

    // Route all /api/* requests through Hono + Cloudflare D1
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return workerApi.fetch(request, env);
    }

    // Serve Vite SPA Static Assets for "/" and "/admin"
    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) {
        return assetResponse;
      }

      // SPA fallback for client-side routes like /admin
      if (request.method === 'GET' || request.method === 'HEAD') {
        const lastSegment = url.pathname.split('/').pop() ?? '';
        if (!lastSegment.includes('.')) {
          const indexUrl = new URL('/index.html', url.origin);
          return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
        }
      }

      return assetResponse;
    }

    return new Response('Not Found', { status: 404 });
  },
};
