// Für Cloudflare Workers: /api/* geht an die Bestenliste, alles andere sind die Dateien des Spiels.
import {bestenliste} from './api.js';
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return bestenliste(request, env, ctx);
    return env.ASSETS.fetch(request);
  },
};
