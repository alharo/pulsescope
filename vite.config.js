import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { handleMonitorRequest, handleHealthRequest } from './shared/monitorHandler.js';

/**
 * Vite dev & preview middleware plugin that routes /api/health and /api/monitor
 * directly through the same Web-standard handlers used by Cloudflare Pages Functions.
 */
function pulsescopeApiPlugin() {
  const attachMiddleware = (server) => {
    server.middlewares.use(async (req, res, next) => {
      if (!req.url || !req.url.startsWith('/api/')) {
        return next();
      }
      try {
        const host = req.headers.host || 'localhost:5173';
        const fullUrl = new URL(req.url, `http://${host}`);
        if (fullUrl.pathname === '/api/health') {
          const response = await handleHealthRequest('vite-dev');
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
          return;
        }
        if (fullUrl.pathname === '/api/monitor') {
          const request = new Request(fullUrl.toString(), { method: req.method || 'GET' });
          const response = await handleMonitorRequest(request, { runtime: 'vite-dev' });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
          return;
        }
        return next();
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: err?.message || 'Internal dev server error' }));
      }
    });
  };

  return {
    name: 'pulsescope-api-middleware',
    configureServer: attachMiddleware,
    configurePreviewServer: attachMiddleware,
  };
}

export default defineConfig({
  plugins: [react(), pulsescopeApiPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
