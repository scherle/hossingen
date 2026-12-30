// Profilbilder (Steffen, 30.12.2026): rundes Bild statt Buchstabe, 256×256 JPEG, nur fürs eigene Gerät
// GET  /api/profilbild?g=KURZ[&v=ZEIT]   das JPEG (KURZ = letzte 8 Zeichen der Geräte-Nummer)
// GET  /api/profilbilder                 {l: [[kurz, zeit, name]]}  wer ein Bild hat (für die Köpfe überall)
// POST /api/profilbild                   {geraet, name, daten} setzen | {geraet, weg: 1} löschen | {melden: kurz, grund, name, geraet}
import {mailSenden} from './mail.js';
const JPEG = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/, MAX = 80000; // ~60 KB Bild
let bereit = false, liste = null, listeT = 0;
async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS profilbild (geraet TEXT PRIMARY KEY, kurz TEXT NOT NULL, name TEXT, daten TEXT NOT NULL, zeit INTEGER NOT NULL, gemeldet INTEGER NOT NULL DEFAULT 0, grund TEXT)'),
    db.prepare('CREATE INDEX IF NOT EXISTS profilbild_kurz ON profilbild (kurz)'),
    db.prepare('CREATE TABLE IF NOT EXISTS profilbild_n (geraet TEXT NOT NULL, tag TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (geraet, tag))')]);
  bereit = true;
}
const tag = () => new Date().toISOString().slice(0, 10);
export async function profilbild(request, env, ctx, url, weg, h) {
  const db = env.DB; await tabellen(db);
  if (request.method === 'GET' && weg === '/api/profilbilder') {
    if (!liste || Date.now() - listeT > 30000) { const {results} = await db.prepare('SELECT kurz, zeit, name FROM profilbild ORDER BY zeit DESC LIMIT 2000').all(); liste = results.map(x => [x.kurz, x.zeit, x.name]); listeT = Date.now(); }
    return new Response(JSON.stringify({l: liste}), {headers: {'content-type': 'application/json', 'cache-control': 'public, max-age=30'}});
  }
  if (request.method === 'GET' && weg === '/api/profilbild') {
    const g = url.searchParams.get('g') || ''; if (!/^[A-Za-z0-9_-]{8}$/.test(g)) return new Response('', {status: 400});
    const r = await db.prepare('SELECT daten, zeit FROM profilbild WHERE kurz = ? ORDER BY zeit DESC LIMIT 1').bind(g).first();
    if (!r) return new Response('', {status: 404, headers: {'cache-control': 'public, max-age=60'}});
    const b = Uint8Array.from(atob(r.daten), c => c.charCodeAt(0));
    return new Response(b, {headers: {'content-type': 'image/jpeg', 'cache-control': url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300'}});
  }
  if (request.method !== 'POST' || weg !== '/api/profilbild') return null;
  let d; try { d = await request.json(); } catch (e) { return h.antwort({fehler: 'Kein JSON'}, 400); }
  if (!h.geraetOk(d.geraet)) return h.antwort({fehler: 'Gerät unbekannt.'}, 400);
  if (d.melden) {
    const p = await db.prepare('SELECT geraet, name FROM profilbild WHERE kurz = ? ORDER BY zeit DESC LIMIT 1').bind(String(d.melden).slice(0, 8)).first(); if (!p) return h.antwort({ok: true});
    const grund = String(d.grund || '').replace(/[<>\u0000-\u001f]/g, ' ').slice(0, 200);
    await db.prepare('UPDATE profilbild SET gemeldet = gemeldet + 1, grund = ? WHERE geraet = ?').bind(grund || null, p.geraet).run();
    const m = mailSenden(env, `Hossingen: Profilbild gemeldet (${p.name || '?'})`, `Ein Profilbild wurde gemeldet.\n\nVon: ${p.name || '?'}\nGemeldet von: ${h.nameSauber(d.name) || 'Jemand'}\nGrund: ${grund || '(keiner)'}\n\nAnschauen und löschen auf der Betreiber-Seite: https://hossingen.com/admin#sPb`).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(m); else await m;
    return h.antwort({ok: true});
  }
  const n = await db.prepare('SELECT n FROM profilbild_n WHERE geraet = ? AND tag = ?').bind(d.geraet, tag()).first('n') || 0;
  if (n >= 10) return h.antwort({fehler: 'Heit hosch dei Bild scho z’oft gwechselt. Morga wieder.'}, 429);
  const zaehl = db.prepare('INSERT INTO profilbild_n (geraet, tag, n) VALUES (?, ?, 1) ON CONFLICT (geraet, tag) DO UPDATE SET n = n + 1').bind(d.geraet, tag());
  liste = null;
  if (d.weg) { await db.batch([db.prepare('DELETE FROM profilbild WHERE geraet = ?').bind(d.geraet), zaehl]); return h.antwort({ok: true}); }
  const m = JPEG.exec(String(d.daten || '')); if (!m || m[1].length > MAX) return h.antwort({fehler: 'Bild kaputt oder z’groß.'}, 400);
  const b = atob(m[1].slice(0, 8)); if (b.charCodeAt(0) !== 0xff || b.charCodeAt(1) !== 0xd8) return h.antwort({fehler: 'Koi JPEG.'}, 400);
  const zeit = Date.now();
  await db.batch([db.prepare('INSERT INTO profilbild (geraet, kurz, name, daten, zeit) VALUES (?, ?, ?, ?, ?) ON CONFLICT (geraet) DO UPDATE SET kurz = excluded.kurz, name = excluded.name, daten = excluded.daten, zeit = excluded.zeit, gemeldet = 0, grund = NULL')
    .bind(d.geraet, d.geraet.slice(-8), h.nameSauber(d.name) || null, m[1], zeit), zaehl]);
  return h.antwort({ok: true, v: zeit});
}
export async function profilbildAdmin(request, env, a, json) {
  const db = env.DB; await tabellen(db);
  if (request.method === 'GET' && a === 'profilbilder') {
    const {results} = await db.prepare('SELECT kurz, name, zeit, gemeldet, grund FROM profilbild ORDER BY gemeldet > 0 DESC, zeit DESC LIMIT 500').all();
    return json({liste: results});
  }
  if (request.method === 'POST' && a === 'profilbild_weg') {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    await db.prepare('DELETE FROM profilbild WHERE kurz = ?').bind(String(d.kurz || '').slice(0, 8)).run(); liste = null;
    return json({ok: true});
  }
  return null;
}
