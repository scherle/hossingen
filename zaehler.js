import {newsAdmin} from './social.js';
import {gschichtAdmin} from './gschichtn.js';
import {profilbildAdmin} from './profilbild.js';
import {pushAn} from './api.js';
import {stimmeAdmin, stimmeOffen} from './stimme.js';
// Besucherzähler, Live-Anzeige "gerade online" und die geschützte Seite für den Betreiber (Passkey-Anmeldung).
// POST /api/ping   {geraet, spiel, neu, gespielt}  zählt Besuch und Spiele, liefert {online}
// GET  /api/online                                   {online}
// /api/admin/...                                     Anmeldung per Passkey, Feedback, Statistik (nur mit Sitzung)
const ONLINE_FENSTER = 150000; // wer sich in den letzten 2,5 Minuten gemeldet hat, ist "online"
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), c => c.charCodeAt(0));
const zufall = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async d => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? new TextEncoder().encode(d) : d));
const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), {status: s, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h}});
const tag = (t = Date.now()) => new Date(t + 3600000).toISOString().slice(0, 10); // deutsche Zeit (grob, ohne Sommerzeit)
function gleich(a, b) { a = new TextEncoder().encode(String(a)); b = new TextEncoder().encode(String(b)); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }

let bereit = false;
async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS online (geraet TEXT PRIMARY KEY, zeit INTEGER NOT NULL, spiel TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS besuche (tag TEXT NOT NULL, geraet TEXT NOT NULL, PRIMARY KEY (tag, geraet))'),
    db.prepare('CREATE TABLE IF NOT EXISTS gespielt (tag TEXT NOT NULL, spiel TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (tag, spiel))'),
    db.prepare('CREATE TABLE IF NOT EXISTS admin_keys (id TEXT PRIMARY KEY, pub TEXT NOT NULL, name TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS admin_sitzung (token TEXT PRIMARY KEY, bis INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS admin_challenge (ch TEXT PRIMARY KEY, bis INTEGER NOT NULL)'),
  ]);
  bereit = true;
}
const geraetOk = g => typeof g === 'string' && /^[a-z0-9]{12,40}$/.test(g);
const spielOk = s => typeof s === 'string' && /^[a-z0-9]{1,16}$/.test(s);
async function onlineZahl(db) { return await db.prepare('SELECT COUNT(*) AS n FROM online WHERE zeit > ?').bind(Date.now() - ONLINE_FENSTER).first('n'); }

// ---------- Passkey (WebAuthn, nur ES256) ----------
async function challengeNeu(db) { const ch = zufall(); await db.batch([db.prepare('DELETE FROM admin_challenge WHERE bis < ?').bind(Date.now()), db.prepare('INSERT INTO admin_challenge (ch, bis) VALUES (?, ?)').bind(ch, Date.now() + 300000)]); return ch; }
async function challengeAb(db, ch) { const r = await db.prepare('DELETE FROM admin_challenge WHERE ch = ? AND bis > ? RETURNING ch').bind(String(ch), Date.now()).first(); return !!r; }
function clientDataPruefen(cdj, typ, host) {
  const c = JSON.parse(new TextDecoder().decode(unb64u(cdj)));
  if (c.type !== typ || c.origin !== `https://${host}`) throw new Error('Herkunft passt nicht');
  return c.challenge;
}
function derZuRoh(der) { // ECDSA-Signatur aus DER (Passkey) in r||s (WebCrypto)
  let i = 2; if (der[1] & 0x80) i += der[1] & 0x7f;
  const teil = () => { if (der[i++] !== 2) throw new Error('DER'); const l = der[i++]; let v = der.slice(i, i + l); i += l; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const r = teil(), s = teil(), out = new Uint8Array(64); out.set(r); out.set(s, 32); return out;
}
async function sitzungNeu(db) {
  const t = zufall(), bis = Date.now() + 30 * 86400000;
  await db.batch([db.prepare('DELETE FROM admin_sitzung WHERE bis < ?').bind(Date.now()), db.prepare('INSERT INTO admin_sitzung (token, bis) VALUES (?, ?)').bind(t, bis)]);
  return json({ok: true}, 200, {'set-cookie': `hs_admin=${t}; Path=/api/admin; Max-Age=${30 * 86400}; HttpOnly; Secure; SameSite=Strict`});
}
async function angemeldet(db, request) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)hs_admin=([A-Za-z0-9_-]+)/); if (!m) return false;
  return !!(await db.prepare('SELECT token FROM admin_sitzung WHERE token = ? AND bis > ?').bind(m[1], Date.now()).first());
}

export async function zaehler(request, env, weg, ctx) {
  const db = env.DB, host = new URL(request.url).hostname; await tabellen(db);
  if (request.method === 'POST' && weg === '/api/ping') {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    if (!geraetOk(d.geraet)) return json({fehler: 'Ungültig'}, 400);
    const jetzt = Date.now(), q = [db.prepare('INSERT INTO online (geraet, zeit, spiel) VALUES (?, ?, ?) ON CONFLICT(geraet) DO UPDATE SET zeit = excluded.zeit, spiel = excluded.spiel').bind(d.geraet, jetzt, spielOk(d.spiel) ? d.spiel : null)];
    if (d.neu) q.push(db.prepare('INSERT OR IGNORE INTO besuche (tag, geraet) VALUES (?, ?)').bind(tag(jetzt), d.geraet));
    if (spielOk(d.gespielt)) q.push(db.prepare('INSERT INTO gespielt (tag, spiel, n) VALUES (?, ?, 1) ON CONFLICT(tag, spiel) DO UPDATE SET n = n + 1').bind(tag(jetzt), d.gespielt));
    if (Math.random() < .02) q.push(db.prepare('DELETE FROM online WHERE zeit < ?').bind(jetzt - 86400000));
    await db.batch(q); return json({online: await onlineZahl(db)});
  }
  if (request.method === 'GET' && weg === '/api/online') return json({online: await onlineZahl(db)});

  // ---------- Betreiber-Bereich ----------
  if (!weg.startsWith('/api/admin/')) return null;
  const a = weg.slice(11);
  if (request.method === 'POST' && (a === 'einrichten-start' || a === 'einrichten')) {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    if (!env.ADMIN_SETUP || !gleich(d.code || '', env.ADMIN_SETUP)) { await new Promise(r => setTimeout(r, 800)); return json({fehler: 'Einrichtungs-Code falsch'}, 403); }
    if (a === 'einrichten-start') return json({challenge: await challengeNeu(db), rpId: host, user: b64u(new TextEncoder().encode('hossingen-admin'))});
    try {
      const ch = clientDataPruefen(d.clientDataJSON, 'webauthn.create', host); if (!(await challengeAb(db, ch))) throw new Error('Challenge abgelaufen');
      if (+d.alg !== -7) throw new Error('Nur ES256-Passkeys');
      await crypto.subtle.importKey('spki', unb64u(d.pub), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']); // gültiger Schlüssel?
      await db.prepare('INSERT OR REPLACE INTO admin_keys (id, pub, name, zeit) VALUES (?, ?, ?, ?)').bind(String(d.id).slice(0, 400), String(d.pub), String(d.name || 'Passkey').slice(0, 60), Date.now()).run();
      return sitzungNeu(db);
    } catch (e) { return json({fehler: 'Passkey ging nicht: ' + e.message}, 400); }
  }
  if (request.method === 'POST' && a === 'anmelden-start') {
    const keys = await db.prepare('SELECT id FROM admin_keys').all();
    return json({challenge: await challengeNeu(db), rpId: host, ids: keys.results.map(k => k.id)});
  }
  if (request.method === 'POST' && a === 'anmelden') {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    try {
      const k = await db.prepare('SELECT pub FROM admin_keys WHERE id = ?').bind(String(d.id)).first(); if (!k) throw new Error('Passkey unbekannt');
      const ch = clientDataPruefen(d.clientDataJSON, 'webauthn.get', host); if (!(await challengeAb(db, ch))) throw new Error('Challenge abgelaufen');
      const auth = unb64u(d.authenticatorData), rp = await sha(host);
      if (!rp.every((v, i) => v === auth[i])) throw new Error('Falsche Seite'); if ((auth[32] & 5) !== 5) throw new Error('Nicht bestätigt');
      const cdh = await sha(unb64u(d.clientDataJSON)), daten = new Uint8Array(auth.length + 32); daten.set(auth); daten.set(cdh, auth.length);
      const key = await crypto.subtle.importKey('spki', unb64u(k.pub), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
      if (!(await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, key, derZuRoh(unb64u(d.signature)), daten))) throw new Error('Signatur falsch');
      return sitzungNeu(db);
    } catch (e) { await new Promise(r => setTimeout(r, 500)); return json({fehler: 'Anmeldung ging nicht: ' + e.message}, 403); }
  }
  if (!(await angemeldet(db, request))) return json({fehler: 'Nicht angemeldet'}, 401);
  if (request.method === 'POST' && a === 'abmelden') { const m = (request.headers.get('cookie') || '').match(/hs_admin=([A-Za-z0-9_-]+)/); if (m) await db.prepare('DELETE FROM admin_sitzung WHERE token = ?').bind(m[1]).run(); return json({ok: true}, 200, {'set-cookie': 'hs_admin=; Path=/api/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict'}); }
  if (request.method === 'GET' && a === 'feedback') {
    const r = await db.prepare('SELECT id, spiel, art, text, name, punkte, zeit, gemailt, erledigt, antwort, antwort_zeit, IFNULL(LENGTH(geraet), 0) > 0 AS kann, bild IS NOT NULL AS hatbild FROM feedback ORDER BY id DESC LIMIT 500').all();
    return json({liste: r.results});
  }
  if (request.method === 'GET' && a === 'bild') {
    const r = await db.prepare('SELECT bild FROM feedback WHERE id = ?').bind(+new URL(request.url).searchParams.get('id') || 0).first();
    if (!r || !r.bild) return new Response('Kein Bild', {status: 404});
    return new Response(unb64u(r.bild), {headers: {'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400'}});
  }
  if (request.method === 'POST' && a === 'erledigt') {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    const id = +d.id || 0, f = await db.prepare('SELECT geraet, erledigt_zeit, spiel FROM feedback WHERE id = ?').bind(id).first();
    await db.prepare('UPDATE feedback SET erledigt = ?, erledigt_zeit = COALESCE(erledigt_zeit, ?) WHERE id = ?').bind(d.erledigt ? 1 : 0, d.erledigt ? Date.now() : null, id).run();
    // Wer die Rückmeldung geschickt hat, erfährt einmal, dass sie umgesetzt ist
    if (d.erledigt && f && f.geraet && !f.erledigt_zeit) { const job = pushAn(db, env, 'geraet', f.geraet, {titel: '✅ Deine Rückmeldung ist umgesetzt', text: 'Danke! Schau in Hossingen unter „📬 Deine Rückmeldungen“.', url: '/?fuerdi=1', tag: 'rueck'}).catch(() => {}); if (ctx?.waitUntil) ctx.waitUntil(job); else await job; }
    return json({ok: true});
  }
  if (request.method === 'POST' && a === 'antwort') { // Antwort an den Spieler, der die Rückmeldung geschickt hat
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    const id = +d.id || 0, text = String(d.text || '').replace(/[<>]/g, '').trim().slice(0, 600), f = await db.prepare('SELECT geraet, antwort FROM feedback WHERE id = ?').bind(id).first();
    if (!f) return json({fehler: 'Unbekannt'}, 404);
    await db.prepare('UPDATE feedback SET antwort = ?, antwort_zeit = ? WHERE id = ?').bind(text || null, text ? Date.now() : null, id).run();
    if (text && f.geraet && text !== f.antwort) { const job = pushAn(db, env, 'geraet', f.geraet, {titel: '📬 Antwort auf deine Rückmeldung', text: text.slice(0, 120), url: '/?fuerdi=1', tag: 'rueck'}).catch(() => {}); if (ctx?.waitUntil) ctx.waitUntil(job); else await job; }
    return json({ok: true});
  }
  if (request.method === 'GET' && a === 'statistik') {
    const ab = tag(Date.now() - 29 * 86400000), ab7 = tag(Date.now() - 6 * 86400000);
    const [tage, spiele, spiele7, gesamt, geraete, jetzt, wo, fb] = await db.batch([
      db.prepare('SELECT tag, COUNT(*) AS n FROM besuche WHERE tag >= ? GROUP BY tag ORDER BY tag').bind(ab),
      db.prepare('SELECT spiel, SUM(n) AS n FROM gespielt GROUP BY spiel ORDER BY n DESC'),
      db.prepare('SELECT spiel, SUM(n) AS n FROM gespielt WHERE tag >= ? GROUP BY spiel').bind(ab7),
      db.prepare('SELECT COUNT(DISTINCT geraet) AS n FROM besuche'),
      db.prepare('SELECT COUNT(DISTINCT geraet) AS n FROM punkte'),
      db.prepare('SELECT COUNT(*) AS n FROM online WHERE zeit > ?').bind(Date.now() - ONLINE_FENSTER),
      db.prepare('SELECT spiel, COUNT(*) AS n FROM online WHERE zeit > ? GROUP BY spiel').bind(Date.now() - ONLINE_FENSTER),
      db.prepare('SELECT SUM(erledigt = 0) AS offen, COUNT(*) AS alle FROM feedback'),
    ]);
    // Spielerübersicht: je Gerät der aktuelle Spitzname, Runden, Spiele, beste Sterne, erstes und letztes Mal; dazu neue Spieler pro Tag
    const [spieler, neu] = await db.batch([
      db.prepare(`WITH b AS (SELECT geraet, spiel, MAX(sterne) AS st FROM punkte GROUP BY geraet, spiel), s AS (SELECT geraet, SUM(st) AS sterne FROM b GROUP BY geraet),
        p AS (SELECT geraet, COUNT(*) AS runden, COUNT(DISTINCT spiel) AS spiele, MIN(zeit) AS erst, MAX(zeit) AS zuletzt FROM punkte GROUP BY geraet),
        n AS (SELECT geraet, name FROM punkte WHERE id IN (SELECT MAX(id) FROM punkte GROUP BY geraet))
        SELECT n.name, p.geraet AS g, p.runden, p.spiele, s.sterne, p.erst, p.zuletzt, EXISTS (SELECT 1 FROM push_abo a WHERE a.geraet = p.geraet) AS push
        FROM p JOIN n ON n.geraet = p.geraet JOIN s ON s.geraet = p.geraet ORDER BY p.zuletzt DESC LIMIT 500`),
      db.prepare(`SELECT date(erst / 1000, 'unixepoch', '+1 hour') AS tag, COUNT(*) AS n FROM (SELECT MIN(zeit) AS erst FROM punkte GROUP BY geraet) GROUP BY tag ORDER BY tag`),
    ]).catch(() => [{results: []}, {results: []}]);
    return json({spieler: spieler.results, neuSpieler: neu.results, tage: tage.results, spiele: spiele.results, spiele7: spiele7.results, besucherGesamt: gesamt.results[0].n, mitBestenliste: geraete.results[0].n, online: jetzt.results[0].n, wo: wo.results, feedback: fb.results[0]});
  }
  if (request.method === 'GET' && a === 'live') { // leicht: nur was sich sekündlich ändert, für die Live-Anzeige
    const t = Date.now() - ONLINE_FENSTER, [on, wo, fb] = await db.batch([db.prepare('SELECT COUNT(*) AS n FROM online WHERE zeit > ?').bind(t), db.prepare('SELECT spiel, COUNT(*) AS n FROM online WHERE zeit > ? GROUP BY spiel').bind(t), db.prepare('SELECT COUNT(*) AS n, MAX(id) AS max FROM feedback WHERE erledigt = 0')]);
    const pMax = await db.prepare('SELECT MAX(id) AS m FROM punkte').first('m').catch(() => 0);
    return json({online: on.results[0].n, wo: wo.results, offen: fb.results[0].n, fbMax: fb.results[0].max, pMax, stimmen: await stimmeOffen(db)});
  }
  if (request.method === 'GET' && a === 'verlauf') { // die letzten Runden aller Spieler, neueste zuerst (liest höchstens 150 Zeilen)
    return json({liste: (await db.prepare('SELECT id, zeit, name, geraet AS g, spiel, punkte, sterne FROM punkte ORDER BY id DESC LIMIT 150').all()).results});
  }
  if (request.method === 'GET' && a === 'spieler') { // ein Spieler: alle Runden der letzten 60 Tage und seine Besuchstage
    const g = new URL(request.url).searchParams.get('g') || ''; if (!/^[A-Za-z0-9_-]{8,64}$/.test(g)) return json({fehler: 'Ungültig'}, 400);
    await db.prepare('CREATE INDEX IF NOT EXISTS besuche_geraet ON besuche (geraet, tag)').run();
    const ab = Date.now() - 60 * 86400000, [r, b] = await db.batch([
      db.prepare('SELECT zeit, name, spiel, punkte, sterne FROM punkte WHERE geraet = ? AND zeit > ? ORDER BY zeit DESC LIMIT 3000').bind(g, ab),
      db.prepare('SELECT tag FROM besuche WHERE geraet = ? ORDER BY tag DESC LIMIT 90').bind(g)]);
    return json({runden: r.results, besuche: b.results.map(x => x.tag)});
  }
  if (a === 'gschichtn' || a === 'gschicht_weg') { const r = await gschichtAdmin(request, env, a, json); if (r) return r; }
  if (a === 'profilbilder' || a === 'profilbild_weg') { const r = await profilbildAdmin(request, env, a, json); if (r) return r; }
  if (['stimmen', 'stimme_ton', 'stimme_status', 'sprecher_neu', 'sprecher_links', 'sprecher_weg'].includes(a)) { const r = await stimmeAdmin(request, env, ctx, a, json, pushAn); if (r) return r; }
  if (a === 'news' || a === 'news_weg') { const r = await newsAdmin(request, env, a, json); if (r) return r; }
  if (request.method === 'GET' && a === 'ich') return json({ok: true});
  return json({fehler: 'Nicht gefunden'}, 404);
}
