// Gschichtn (Stories) wie in Loidl Park, aber offen fürs ganze Dorf: Fotos sind sofort sichtbar, 7 Tage lang.
// Jede Gschicht ist ein fertiges Bild (das Handy setzt Foto, Text und Sticker zusammen und speichert neu als JPEG,
// dabei fallen GPS und alle Metadaten weg). Dazu optional eine Umfrage (frage + opt), die drüber liegt.
// Sparsam mit D1: Jede Änderung zählt gschicht_stand hoch, lesende Aufrufe lesen nur diese eine Zeile und
// geben sonst die gemerkte Antwort zurück.
//
// GET  /api/gschicht?st=N                 → {st} oder {st, liste: [{id, name, g, frage, opt, zeit, bis, r: {emoji: n}, s: [n, n, …]}]}
// GET  /api/gschicht?bild=ID[&klein=1]     → JPEG
// GET  /api/gschicht?gsehn=ID&geraet=G     → {liste: [{name, zeit}], r: [[was, name]]} nur für den Besitzer
// POST /api/gschicht {neu: {daten, klein, frage, opt}, geraet, name}  → {ok, id}
// POST /api/gschicht {weg: ID, geraet}                                 eigene löschen
// POST /api/gschicht {gsehn: ID, geraet, name}                         angeschaut
// POST /api/gschicht {reakt: ID, was, geraet, name}                    Emoji oder Spruch (s0, s1, …), Besitzer bekommt Meldung + Push
// POST /api/gschicht {stimme: ID, wahl, geraet}                        Umfrage
// POST /api/gschicht {melden: ID, grund, geraet}                       an den Betreiber (Mail)
// Betreiber: gschichtAdmin() aus zaehler.js: GET liste, POST weg
import {socialTabellen, SPRUECHE} from './social.js';
import {mailSenden} from './mail.js';

export const GS_REAKT = ['👏', '😂', '🔥', '😮', '❤️'];
const DAUER = 7 * 864e5, MAX_DATEN = 950000, MAX_KLEIN = 60000, MAX_STUND = 15;
let bereit = false, merk = null;
async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS gschicht (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, geraet TEXT NOT NULL, daten TEXT NOT NULL, klein TEXT, frage TEXT, opt TEXT, zeit INTEGER NOT NULL, bis INTEGER NOT NULL, gemeldet INTEGER NOT NULL DEFAULT 0, grund TEXT)'),
    db.prepare('CREATE INDEX IF NOT EXISTS gschicht_bis ON gschicht (bis)'),
    db.prepare('CREATE INDEX IF NOT EXISTS gschicht_geraet ON gschicht (geraet, zeit)'),
    db.prepare('CREATE TABLE IF NOT EXISTS gschicht_gsehn (gschicht INTEGER NOT NULL, geraet TEXT NOT NULL, name TEXT NOT NULL, zeit INTEGER NOT NULL, PRIMARY KEY (gschicht, geraet))'),
    db.prepare('CREATE TABLE IF NOT EXISTS gschicht_reakt (id INTEGER PRIMARY KEY AUTOINCREMENT, gschicht INTEGER NOT NULL, was TEXT NOT NULL, geraet TEXT NOT NULL, name TEXT NOT NULL, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS gschicht_reakt_g ON gschicht_reakt (gschicht)'),
    db.prepare('CREATE TABLE IF NOT EXISTS gschicht_stimme (gschicht INTEGER NOT NULL, geraet TEXT NOT NULL, wahl INTEGER NOT NULL, PRIMARY KEY (gschicht, geraet))'),
    db.prepare('CREATE TABLE IF NOT EXISTS gschicht_stand (k INTEGER PRIMARY KEY, v INTEGER NOT NULL)'),
    db.prepare('INSERT OR IGNORE INTO gschicht_stand (k, v) VALUES (1, 1)'),
  ]);
  bereit = true;
}
const standHoch = db => db.prepare('UPDATE gschicht_stand SET v = v + 1 WHERE k = 1');
const b64ok = (s, max) => typeof s === 'string' && s.length > 100 && s.length <= max && /^[A-Za-z0-9+/=]+$/.test(s);
const reaktOk = w => GS_REAKT.includes(w) || /^s([0-9]|1[0-9])$/.test(w) && +w.slice(1) < SPRUECHE.length;
const sauber = (t, n) => String(t || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

async function liste(db) {
  const st = await db.prepare('SELECT v FROM gschicht_stand WHERE k = 1').first('v'), jetzt = Date.now();
  if (merk && merk.st === st && merk.bis > jetzt) return merk.d; // merk.bis: die früheste ablaufende Gschicht
  const [g, r, s] = await db.batch([
    db.prepare('SELECT id, name, substr(geraet, -8) AS g, frage, opt, zeit, bis FROM gschicht WHERE bis > ? ORDER BY id LIMIT 400').bind(jetzt),
    db.prepare('SELECT r.gschicht, r.was, COUNT(*) AS n FROM gschicht_reakt r JOIN gschicht g ON g.id = r.gschicht WHERE g.bis > ? GROUP BY r.gschicht, r.was').bind(jetzt),
    db.prepare('SELECT s.gschicht, s.wahl, COUNT(*) AS n FROM gschicht_stimme s JOIN gschicht g ON g.id = s.gschicht WHERE g.bis > ? GROUP BY s.gschicht, s.wahl').bind(jetzt)]);
  const l = g.results.map(x => ({...x, opt: x.opt ? JSON.parse(x.opt) : null, r: {}, s: x.opt ? JSON.parse(x.opt).map(() => 0) : null})), by = Object.fromEntries(l.map(x => [x.id, x]));
  r.results.forEach(x => { if (by[x.gschicht]) by[x.gschicht].r[x.was] = x.n; });
  s.results.forEach(x => { const y = by[x.gschicht]; if (y && y.s && x.wahl < y.s.length) y.s[x.wahl] = x.n; });
  const d = {st, liste: l}; merk = {st, d, bis: l.length ? Math.min(...l.map(x => x.bis)) : jetzt + 36e5}; return d;
}

export async function gschicht(request, env, ctx, url, h) {
  const {antwort, geraetOk, nameSauber, pushAn} = h, db = env.DB; await tabellen(db); const jetzt = Date.now();
  if (request.method === 'GET') {
    const bild = +url.searchParams.get('bild') || 0;
    if (bild) {
      const k = url.searchParams.get('klein') === '1', r = await db.prepare(`SELECT ${k ? 'IFNULL(klein, daten)' : 'daten'} AS b, bis FROM gschicht WHERE id = ?`).bind(bild).first();
      if (!r || r.bis < jetzt) return new Response('weg', {status: 404, headers: {'cache-control': 'no-store'}});
      const bin = Uint8Array.from(atob(r.b), c => c.charCodeAt(0));
      return new Response(bin, {headers: {'content-type': 'image/jpeg', 'cache-control': 'public, max-age=604800, immutable'}});
    }
    const gs = +url.searchParams.get('gsehn') || 0;
    if (gs) {
      const g = url.searchParams.get('geraet') || '', o = await db.prepare('SELECT geraet FROM gschicht WHERE id = ?').bind(gs).first('geraet');
      if (!o || o !== g) return antwort({liste: [], r: []});
      const [a, b] = await db.batch([db.prepare('SELECT name, zeit FROM gschicht_gsehn WHERE gschicht = ? AND geraet != ? ORDER BY zeit DESC LIMIT 300').bind(gs, g),
        db.prepare('SELECT was, name FROM gschicht_reakt WHERE gschicht = ? ORDER BY id DESC LIMIT 300').bind(gs)]);
      return antwort({liste: a.results, r: b.results.map(x => [x.was, x.name])});
    }
    const d = await liste(db); if (+url.searchParams.get('st') === d.st) return antwort({st: d.st}); return antwort(d);
  }
  if (request.method !== 'POST') return null;
  let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
  if (!geraetOk(d.geraet)) return antwort({fehler: 'Ungültig'}, 400);
  const name = nameSauber(d.name) || 'Jemand';
  if (d.neu) {
    const n = d.neu; if (!b64ok(n.daten, MAX_DATEN) || (n.klein && !b64ok(n.klein, MAX_KLEIN))) return antwort({fehler: 'Bild zu groß oder kaputt.'}, 400);
    const z = await db.prepare('SELECT COUNT(*) AS n FROM gschicht WHERE geraet = ? AND zeit > ?').bind(d.geraet, jetzt - 36e5).first('n');
    if (z >= MAX_STUND) return antwort({fehler: 'Gnug für die Stund. Später wieder!'}, 429);
    let frage = null, opt = null;
    if (n.frage && Array.isArray(n.opt)) { frage = sauber(n.frage, 80); const o = n.opt.map(x => sauber(x, 30)).filter(Boolean).slice(0, 4); if (frage && o.length >= 2) opt = JSON.stringify(o); else frage = null; }
    const r = await db.prepare('INSERT INTO gschicht (name, geraet, daten, klein, frage, opt, zeit, bis) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(name, d.geraet, n.daten, n.klein || null, frage, opt, jetzt, jetzt + DAUER).run();
    const alt = await db.prepare('SELECT id FROM gschicht WHERE bis < ? LIMIT 50').bind(jetzt).all(); // Abgelaufene wegräumen
    const weg = alt.results.map(x => x.id), q = [standHoch(db)];
    if (weg.length) { const p = weg.map(() => '?').join(','); q.push(db.prepare(`DELETE FROM gschicht WHERE id IN (${p})`).bind(...weg), db.prepare(`DELETE FROM gschicht_gsehn WHERE gschicht IN (${p})`).bind(...weg),
      db.prepare(`DELETE FROM gschicht_reakt WHERE gschicht IN (${p})`).bind(...weg), db.prepare(`DELETE FROM gschicht_stimme WHERE gschicht IN (${p})`).bind(...weg)); }
    await db.batch(q);
    return antwort({ok: true, id: r.meta?.last_row_id ?? null});
  }
  const id = +(d.weg || d.gsehn || d.reakt || d.stimme || d.melden) || 0; if (!id) return antwort({fehler: 'Ungültig'}, 400);
  const g = await db.prepare('SELECT id, name, geraet, opt, bis FROM gschicht WHERE id = ?').bind(id).first();
  if (!g || g.bis < jetzt) return antwort({fehler: 'Die Gschicht gibt’s nimmer.'}, 410);
  if (d.weg) {
    if (g.geraet !== d.geraet) return antwort({fehler: 'Nur eigene.'}, 403);
    await db.batch([db.prepare('DELETE FROM gschicht WHERE id = ?').bind(id), db.prepare('DELETE FROM gschicht_gsehn WHERE gschicht = ?').bind(id), db.prepare('DELETE FROM gschicht_reakt WHERE gschicht = ?').bind(id), db.prepare('DELETE FROM gschicht_stimme WHERE gschicht = ?').bind(id), standHoch(db)]);
    return antwort({ok: true});
  }
  if (d.gsehn) { if (g.geraet !== d.geraet) await db.prepare('INSERT OR IGNORE INTO gschicht_gsehn (gschicht, geraet, name, zeit) VALUES (?, ?, ?, ?)').bind(id, d.geraet, name, jetzt).run(); return antwort({ok: true}); }
  if (d.stimme) {
    const o = g.opt ? JSON.parse(g.opt) : [], w = +d.wahl; if (!(w >= 0 && w < o.length)) return antwort({fehler: 'Ungültig'}, 400);
    await db.batch([db.prepare('INSERT INTO gschicht_stimme (gschicht, geraet, wahl) VALUES (?, ?, ?) ON CONFLICT(gschicht, geraet) DO UPDATE SET wahl = excluded.wahl').bind(id, d.geraet, w), standHoch(db)]);
    return antwort({ok: true});
  }
  if (d.reakt) {
    if (!reaktOk(d.was)) return antwort({fehler: 'Ungültig'}, 400);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM gschicht_reakt WHERE gschicht = ? AND geraet = ?').bind(id, d.geraet).first('n');
    if (n >= 20) return antwort({ok: true}); // kein Dauerfeuer
    await db.batch([db.prepare('INSERT INTO gschicht_reakt (gschicht, was, geraet, name, zeit) VALUES (?, ?, ?, ?, ?)').bind(id, d.was, d.geraet, name, jetzt), standHoch(db)]);
    if (g.geraet !== d.geraet) { // Besitzer erfährt's: Meldung in der Glocke und Push
      const was = d.was.startsWith('s') ? `„${SPRUECHE[+d.was.slice(1)]}“` : d.was, text = `${name} ${was} zu deiner Gschicht`;
      await socialTabellen(db);
      await db.batch([db.prepare('INSERT INTO meldung (an, text, ereignis, von, zeit) VALUES (?, ?, NULL, ?, ?)').bind(g.geraet, text, d.geraet, jetzt), db.prepare("UPDATE stand SET v = v + 1 WHERE k = 'feed'")]);
      const job = pushAn(db, env, 'geraet', g.geraet, {titel: '📸 Deine Gschicht', text, url: '/?gs=' + id, tag: 'gs' + id}).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
    }
    return antwort({ok: true});
  }
  if (d.melden) {
    const grund = sauber(d.grund, 200);
    await db.prepare('UPDATE gschicht SET gemeldet = gemeldet + 1, grund = ? WHERE id = ?').bind(grund || null, id).run();
    const mail = mailSenden(env, `Hossingen: Gschicht gemeldet (von ${g.name})`, `Eine Gschicht wurde gemeldet.\n\nVon: ${g.name}\nGrund: ${grund || '(keiner)'}\n\nAnschauen und löschen auf der Betreiber-Seite: https://hossingen.com/admin`).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(mail); else await mail;
    return antwort({ok: true});
  }
  return antwort({fehler: 'Ungültig'}, 400);
}

export async function gschichtAdmin(request, env, a, json) {
  const db = env.DB; await tabellen(db);
  if (request.method === 'GET' && a === 'gschichtn') {
    const {results} = await db.prepare('SELECT g.id, g.name, substr(g.geraet, -8) AS g, g.frage, g.zeit, g.bis, g.gemeldet, g.grund, (SELECT COUNT(*) FROM gschicht_gsehn s WHERE s.gschicht = g.id) AS gsehn, (SELECT COUNT(*) FROM gschicht_reakt r WHERE r.gschicht = g.id) AS reakt FROM gschicht g WHERE g.bis > ? ORDER BY g.gemeldet > 0 DESC, g.id DESC LIMIT 300').bind(Date.now()).all();
    return json({liste: results});
  }
  if (request.method === 'POST' && a === 'gschicht_weg') {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); } const id = +d.id || 0;
    await db.batch([db.prepare('DELETE FROM gschicht WHERE id = ?').bind(id), db.prepare('DELETE FROM gschicht_gsehn WHERE gschicht = ?').bind(id), db.prepare('DELETE FROM gschicht_reakt WHERE gschicht = ?').bind(id), db.prepare('DELETE FROM gschicht_stimme WHERE gschicht = ?').bind(id), standHoch(db)]);
    return json({ok: true});
  }
  return null;
}
