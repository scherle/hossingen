// 🎙️ Deine Sätze (wie Loidl Park, functions/api/aufnahme.js): Spieler nehmen vorgeschlagene Ausdrücke (js/stimmsaetze.js) mit ihrer Stimme auf,
// der Betreiber prüft im Admin (#sAuf), erst dann kommen sie ins Spiel. Dazu geheime Sprecher-Links (/?sprecher=CODE), z. B. für Tobi und die Lücken der Geschichte.
// GET  /api/stimmen                               {l: [[id, k, name]]}  freigegebene Aufnahmen (für die Momente im Spiel und das Vorlesen)
// GET  /api/stimme?meine=GERAET                   {l: [[id, k, status]]} eigene Aufnahmen mit Stand (neu = wartet, ok = im Spiel, nein = abgelehnt)
// GET  /api/stimme/ton?id=N[&g=GERAET|&c=CODE]    die Aufnahme; freigegebene für alle, sonst nur fürs eigene Gerät bzw. den Sprecher-Link
// POST /api/stimme  {geraet, name, k, text, mime, daten}  aufnehmen (ersetzt die eigene Aufnahme desselben Ausdrucks) | {geraet, weg: id} löschen
// GET  /api/sprecher?code=C                       {name, bis, saetze: [{k, t, id, status}]}
// POST /api/sprecher {code, geraet, k, mime, daten} | {code, weg: id}
// Admin (zaehler.js): stimmen, stimme_ton, stimme_status {id, status: ok|nein}, sprecher_neu {name, saetze}, sprecher_links, sprecher_weg {code}
import {mailSenden} from './mail.js';
const MIME = /^audio\/(wav|x-wav|webm|ogg|mpeg)$/, KEY = /^[a-z][a-z0-9]{0,15}$/, B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_SPIELER = 300 * 1024, MAX_SPRECHER = 950 * 1024, LINK_TAGE = 30;
let bereit = false, freiMerk = null;
async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS stimme (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL, text TEXT, name TEXT, geraet TEXT, link TEXT, mime TEXT, daten TEXT, status TEXT NOT NULL DEFAULT \'neu\', zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS stimme_status ON stimme (status, id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS stimme_geraet ON stimme (geraet, k)'),
    db.prepare('CREATE INDEX IF NOT EXISTS stimme_link ON stimme (link, k)'),
    db.prepare('CREATE TABLE IF NOT EXISTS sprecher (code TEXT PRIMARY KEY, name TEXT NOT NULL, saetze TEXT NOT NULL, bis INTEGER NOT NULL, zeit INTEGER NOT NULL)')]);
  bereit = true;
}
const clean = (v, n) => String(v || '').replace(/[<>\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function audio(b, max) { // prüft mime und Base64-Daten, gibt {mime, daten} oder einen Fehlertext zurück
  const mime = String(b.mime || '').split(';')[0].trim().toLowerCase(); if (!MIME.test(mime)) return 'Des Format goht ned.';
  const daten = String(b.daten || '').replace(/^data:[^,]*,/, ''); if (!daten || !B64.test(daten)) return 'Koi Aufnahm dabei.';
  const n = Math.floor(daten.length * 3 / 4); if (n > max) return 'Aufnahm z’groß.'; if (n < 1000) return 'Aufnahm z’kurz.';
  return {mime, daten};
}
function tonAntwort(request, x, frei) { // mit Range (Safari spielt Audio sonst nicht)
  const bin = Uint8Array.from(atob(x.daten), c => c.charCodeAt(0)), kopf = {'content-type': x.mime, 'accept-ranges': 'bytes', 'cache-control': frei ? 'public, max-age=31536000, immutable' : 'private, no-store'};
  const rg = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (rg && bin.length) {
    const a = rg[1] === '' ? Math.max(0, bin.length - +(rg[2] || 0)) : +rg[1], e = rg[1] !== '' && rg[2] !== '' ? Math.min(+rg[2], bin.length - 1) : bin.length - 1;
    if (a > e || a >= bin.length) return new Response(null, {status: 416, headers: {'content-range': 'bytes */' + bin.length}});
    return new Response(bin.slice(a, e + 1), {status: 206, headers: {...kopf, 'content-range': `bytes ${a}-${e}/${bin.length}`}});
  }
  return new Response(bin, {headers: {...kopf, 'content-length': String(bin.length)}});
}
async function linkVon(db, code) {
  code = String(code || ''); if (!/^[A-Za-z0-9]{12,40}$/.test(code)) return null;
  const l = await db.prepare('SELECT code, name, saetze, bis FROM sprecher WHERE code = ?').bind(code).first();
  if (!l || l.bis < Date.now()) return null; try { l.saetze = JSON.parse(l.saetze) || []; } catch (e) { l.saetze = []; } return l;
}
async function melden(db, env, ctx, wer, text) { // Mail an den Betreiber wie beim Feedback, höchstens alle 15 Minuten eine
  const vorher = await db.prepare("SELECT COUNT(*) AS n FROM stimme WHERE status = 'neu' AND zeit > ?").bind(Date.now() - 15 * 60000).first('n');
  if (vorher > 1) return;
  const m = mailSenden(env, `Hossingen: neue Aufnahme von ${wer}`, `${wer} hat einen Satz aufgenommen: „${text}“\n\nAnhören und freigeben auf der Betreiber-Seite: https://hossingen.com/admin#sAuf`).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(m); else await m;
}
export async function stimme(request, env, ctx, url, weg, h) {
  const db = env.DB, json = h.antwort; await tabellen(db);
  if (request.method === 'GET') {
    if (weg === '/api/stimmen') {
      if (!freiMerk || Date.now() - freiMerk.t > 60000) { const {results} = await db.prepare("SELECT id, k, name FROM stimme WHERE status = 'ok' ORDER BY id DESC LIMIT 400").all(); freiMerk = {t: Date.now(), l: results.map(x => [x.id, x.k, x.name || ''])}; }
      return new Response(JSON.stringify({l: freiMerk.l}), {headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60'}});
    }
    if (weg === '/api/stimme/ton') {
      const x = await db.prepare('SELECT mime, daten, status, geraet, link FROM stimme WHERE id = ?').bind(Math.trunc(+url.searchParams.get('id')) || 0).first();
      if (!x || !x.daten) return new Response('weg', {status: 404, headers: {'cache-control': 'no-store'}});
      const g = url.searchParams.get('g'), c = url.searchParams.get('c');
      if (x.status !== 'ok' && !((g && g === x.geraet) || (c && c === x.link))) return new Response('noch ned freigegeben', {status: 403});
      return tonAntwort(request, x, x.status === 'ok');
    }
    if (weg === '/api/stimme') {
      const g = url.searchParams.get('meine') || ''; if (!h.geraetOk(g)) return json({l: []});
      const {results} = await db.prepare('SELECT id, k, status FROM stimme WHERE geraet = ? AND link IS NULL ORDER BY id LIMIT 200').bind(g).all();
      return json({l: results.map(x => [x.id, x.k, x.status])});
    }
    if (weg === '/api/sprecher') {
      const l = await linkVon(db, url.searchParams.get('code')); if (!l) return json({fehler: 'Der Link gilt nimmer. Frag beim Steffen nach am neua.'}, 404);
      const {results} = await db.prepare('SELECT id, k, status FROM stimme WHERE link = ? ORDER BY id').bind(l.code).all(), st = {};
      for (const x of results) st[x.k] = x;
      return json({name: l.name, bis: l.bis, saetze: l.saetze.map(s => ({k: s.k, t: s.t, id: st[s.k]?.id || 0, status: st[s.k]?.status || ''}))});
    }
    return null;
  }
  if (request.method !== 'POST') return null;
  const sprecher = weg === '/api/sprecher', max = sprecher ? MAX_SPRECHER : MAX_SPIELER;
  if ((+request.headers.get('content-length') || 0) > max * 1.4 + 4000) return json({fehler: 'Aufnahm z’groß.'}, 413);
  let b; try { b = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
  const jetzt = Date.now();
  if (sprecher) {
    const l = await linkVon(db, b.code); if (!l) return json({fehler: 'Der Link gilt nimmer.'}, 404);
    if (b.weg) { await db.prepare('DELETE FROM stimme WHERE id = ? AND link = ?').bind(Math.trunc(+b.weg) || 0, l.code).run(); return json({ok: true}); }
    const s = l.saetze.find(x => x.k === b.k); if (!s) return json({fehler: 'Den Satz gibt’s ned.'}, 400);
    const a = audio(b, max); if (typeof a === 'string') return json({fehler: a}, 400);
    const dev = h.geraetOk(b.geraet) ? b.geraet : null, alt = await db.prepare('SELECT id FROM stimme WHERE link = ? AND k = ?').bind(l.code, s.k).first();
    let id;
    if (alt) { await db.prepare("UPDATE stimme SET text = ?, name = ?, geraet = ?, mime = ?, daten = ?, status = 'neu', zeit = ? WHERE id = ?").bind(clean(s.t, 400), l.name, dev, a.mime, a.daten, jetzt, alt.id).run(); id = alt.id; }
    else id = (await db.prepare('INSERT INTO stimme (k, text, name, geraet, link, mime, daten, zeit) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id').bind(s.k, clean(s.t, 400), l.name, dev, l.code, a.mime, a.daten, jetzt).first())?.id;
    freiMerk = null; await melden(db, env, ctx, l.name + ' (Sprecher-Link)', clean(s.t, 120));
    return json({ok: true, id});
  }
  if (!h.geraetOk(b.geraet)) return json({fehler: 'Gerät unbekannt.'}, 400);
  if (b.weg) { await db.prepare('DELETE FROM stimme WHERE id = ? AND geraet = ? AND link IS NULL').bind(Math.trunc(+b.weg) || 0, b.geraet).run(); freiMerk = null; return json({ok: true}); }
  const name = h.nameSauber(String(b.name || '')); if (!name) return json({fehler: 'Sag zerscht, wer du bisch!'}, 400);
  const k = String(b.k || ''); if (!KEY.test(k) || k.startsWith('tobi')) return json({fehler: 'Den Satz gibt’s ned.'}, 400);
  const text = clean(b.text, 140); if (!text) return json({fehler: 'Den Satz gibt’s ned.'}, 400);
  const a = audio(b, max); if (typeof a === 'string') return json({fehler: a}, 400);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM stimme WHERE geraet = ? AND zeit > ?").bind(b.geraet, jetzt - 3600000).first('n');
  if (n >= 40) return json({fehler: 'Langsam! Höchstens 40 Aufnahma in dr Stund.'}, 429);
  const alt = await db.prepare('SELECT id FROM stimme WHERE geraet = ? AND k = ? AND link IS NULL').bind(b.geraet, k).first();
  let id;
  if (alt) { await db.prepare("UPDATE stimme SET text = ?, name = ?, mime = ?, daten = ?, status = 'neu', zeit = ? WHERE id = ?").bind(text, name, a.mime, a.daten, jetzt, alt.id).run(); id = alt.id; }
  else id = (await db.prepare('INSERT INTO stimme (k, text, name, geraet, mime, daten, zeit) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id').bind(k, text, name, b.geraet, a.mime, a.daten, jetzt).first())?.id;
  freiMerk = null; await melden(db, env, ctx, name, text);
  return json({ok: true, id});
}
export async function stimmeOffen(db) { try { await tabellen(db); return await db.prepare("SELECT COUNT(*) AS n FROM stimme WHERE status = 'neu'").first('n') || 0; } catch (e) { return 0; } }
export async function stimmeAdmin(request, env, ctx, a, json, pushAn) {
  const db = env.DB; await tabellen(db); const url = new URL(request.url);
  if (request.method === 'GET' && a === 'stimmen') {
    const {results} = await db.prepare("SELECT id, k, text, name, link, mime, status, zeit, LENGTH(daten) AS laenge, geraet IS NOT NULL AS push FROM stimme ORDER BY status = 'neu' DESC, id DESC LIMIT 300").all();
    return json({liste: results.map(x => ({...x, bytes: Math.floor((x.laenge || 0) * 3 / 4), laenge: undefined, sprecher: !!x.link, link: undefined}))});
  }
  if (request.method === 'GET' && a === 'stimme_ton') {
    const x = await db.prepare('SELECT mime, daten FROM stimme WHERE id = ?').bind(+url.searchParams.get('id') || 0).first();
    if (!x || !x.daten) return new Response('Keine Aufnahme', {status: 404}); return tonAntwort(request, x, false);
  }
  if (request.method === 'GET' && a === 'sprecher_links') {
    const {results} = await db.prepare('SELECT s.code, s.name, s.saetze, s.bis, s.zeit, (SELECT COUNT(*) FROM stimme t WHERE t.link = s.code) AS auf FROM sprecher s ORDER BY s.zeit DESC LIMIT 50').all();
    return json({liste: results.map(x => { let n = 0; try { n = JSON.parse(x.saetze).length; } catch (e) {} return {code: x.code, name: x.name, bis: x.bis, zeit: x.zeit, n, auf: x.auf}; })});
  }
  if (request.method !== 'POST') return null;
  let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
  if (a === 'stimme_status') {
    const id = +d.id || 0, x = await db.prepare('SELECT geraet, text, link, status FROM stimme WHERE id = ?').bind(id).first(); if (!x) return json({fehler: 'Unbekannt'}, 404);
    if (d.status === 'ok') {
      await db.prepare("UPDATE stimme SET status = 'ok' WHERE id = ? AND daten IS NOT NULL").bind(id).run();
      if (x.geraet && x.status !== 'ok') { const job = pushAn(db, env, 'geraet', x.geraet, {titel: '🎙️ Dei Stimm isch jetzt im Spiel!', text: `„${String(x.text || '').slice(0, 90)}“ ${x.link ? 'isch jetzt in dr Gschicht.' : 'hört jetzt jeder in Hossingen.'}`, url: x.link ? '/' : '/?stimme=1', tag: 'stimme'}).catch(() => {}); if (ctx?.waitUntil) ctx.waitUntil(job); else await job; }
    } else if (d.status === 'nein') await db.prepare("UPDATE stimme SET status = 'nein', daten = NULL WHERE id = ?").bind(id).run(); // abgelehnt: die Datei ist weg, nur der Stand bleibt
    else return json({fehler: 'Ungültig'}, 400);
    freiMerk = null; return json({ok: true});
  }
  if (a === 'sprecher_neu') {
    const name = clean(d.name, 40); if (!name) return json({fehler: 'Name fehlt'}, 400);
    const saetze = (Array.isArray(d.saetze) ? d.saetze : []).map(s => ({k: String(s && s.k || ''), t: clean(s && s.t, 400)})).filter(s => KEY.test(s.k) && s.t).slice(0, 60);
    if (!saetze.length) return json({fehler: 'Keine Sätze ausgewählt'}, 400);
    const Z = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', code = [...crypto.getRandomValues(new Uint8Array(20))].map(b => Z[b % Z.length]).join(''), jetzt = Date.now();
    await db.prepare('INSERT INTO sprecher (code, name, saetze, bis, zeit) VALUES (?, ?, ?, ?, ?)').bind(code, name, JSON.stringify(saetze), jetzt + LINK_TAGE * 864e5, jetzt).run();
    return json({ok: true, code, bis: jetzt + LINK_TAGE * 864e5});
  }
  if (a === 'sprecher_weg') { await db.prepare('DELETE FROM sprecher WHERE code = ?').bind(String(d.code || '')).run(); return json({ok: true}); }
  return null;
}
