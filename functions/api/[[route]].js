// Für Cloudflare Pages: leitet /api/* an die gemeinsame Bestenliste weiter.
import {bestenliste} from '../../api.js';
export const onRequest = c => bestenliste(c.request, c.env, {waitUntil: p => c.waitUntil(p)});
