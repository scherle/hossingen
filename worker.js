// Für Cloudflare Workers: /api/* geht an die Bestenliste, alles andere sind die Dateien des Spiels.
import {bestenliste} from './api.js';
import {silvesterPush} from './neujahr.js';
// Videos mit Range-Anfragen ausliefern (Safari auf iPhone spielt Videos sonst nicht ab)
async function mitRange(request, env) {
  const r = await env.ASSETS.fetch(new Request(request.url, {method: 'GET'})); if (!r.ok) return r;
  const buf = await r.arrayBuffer(), n = buf.byteLength, h = new Headers(r.headers);
  h.set('accept-ranges', 'bytes'); h.set('content-type', 'video/mp4'); h.set('cache-control', 'public, max-age=86400'); h.delete('content-encoding');
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!m) { h.set('content-length', String(n)); return new Response(request.method === 'HEAD' ? null : buf, {status: 200, headers: h}); }
  let a = m[1] === '' ? Math.max(0, n - +m[2]) : +m[1], b = m[1] !== '' && m[2] !== '' ? Math.min(+m[2], n - 1) : n - 1;
  if (a >= n || a > b) { h.set('content-range', `bytes */${n}`); return new Response(null, {status: 416, headers: h}); }
  h.set('content-range', `bytes ${a}-${b}/${n}`); h.set('content-length', String(b - a + 1));
  return new Response(request.method === 'HEAD' ? null : buf.slice(a, b + 1), {status: 206, headers: h});
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return bestenliste(request, env, ctx);
    if (url.pathname.endsWith('.mp4')) return mitRange(request, env);
    return env.ASSETS.fetch(request);
  },
  // Cron (wrangler.jsonc): 31.12. 22:55 UTC = 23:55 deutscher Zeit, Push „In 5 Minuta knallt’s“
  async scheduled(event, env, ctx) { await silvesterPush(env, ctx).catch(() => {}); },
};
