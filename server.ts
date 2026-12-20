import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Hono } from 'hono';
import { createApiApp } from './server/app';
import { createLocalSqliteD1 } from './server/localD1';
import type { WorkerBindings } from './server/types';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const httpServer = http.createServer(app);

  const dbPath = path.resolve(process.cwd(), '.data', 'red-falcon-d1.sqlite');
  const localDb = createLocalSqliteD1(dbPath);

  const honoRouter = new Hono<{ Bindings: WorkerBindings }>();
  honoRouter.route('/api', createApiApp());

  // Mount raw body reader strictly for /api/* and bridge to Hono (identical runtime contract to Cloudflare Workers)
  const smallApiRaw = express.raw({ type: '*/*', limit: '1mb' });
  const uploadApiRaw = express.raw({ type: '*/*', limit: '52mb' });
  app.use(
    '/api',
    (req, res, next) => {
      if (
        (req.path === '/admin/assets/upload' || req.path === '/admin/textures/upload') &&
        req.method.toUpperCase() === 'POST'
      ) {
        uploadApiRaw(req, res, next);
      } else {
        smallApiRaw(req, res, next);
      }
    },
    async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${PORT}`;
      const url = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (val === undefined) continue;
        if (Array.isArray(val)) {
          for (const item of val) headers.append(key, item);
        } else {
          headers.set(key, val);
        }
      }

      const method = req.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';
      let body: BodyInit | undefined;
      if (hasBody && Buffer.isBuffer(req.body) && req.body.length > 0) {
        body = new Uint8Array(req.body);
      }

      const webRequest = new Request(url, {
        method,
        headers,
        body,
      });

      const bindings: WorkerBindings = {
        DB: localDb,
        ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
        SESSION_SECRET: process.env.SESSION_SECRET,
        TRIPO_API_KEY: process.env.TRIPO_API_KEY,
      };

      const webResponse = await honoRouter.fetch(webRequest, bindings);

      res.status(webResponse.status);
      webResponse.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });

      const respBuf = Buffer.from(await webResponse.arrayBuffer());
      res.send(respBuf);
    } catch (err) {
      console.error('[Dev Server API Bridge Error]', err);
      res.status(500).json({ error: 'Lỗi xử lý máy chủ.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Red Falcon] Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
