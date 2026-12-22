import { handleHealthRequest } from '../../shared/monitorHandler.js';

export async function onRequest() {
  return handleHealthRequest('cloudflare-pages');
}
