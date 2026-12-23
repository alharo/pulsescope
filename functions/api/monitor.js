import { handleMonitorRequest } from '../../shared/monitorHandler.js';

export async function onRequest(context) {
  return handleMonitorRequest(context.request, {
    runtime: 'cloudflare-pages',
    env: context.env || {},
  });
}
