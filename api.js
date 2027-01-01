// Bestenliste für "Es war einmal in Hossingen" (Cloudflare, D1-Datenbank mit Bindung "DB"). Genutzt vom Worker (worker.js) und von Pages (functions/).
// GET  /api/top?spiel=ID&geraet=…[&wert=N][&zeitraum=woche|monat|ewig]   beste 10 je Gerät (+ eigener Platz, Runden, Sterne; mit wert: Platz dieses Ergebnisses)
// GET  /api/profil?name=…           Bestwerte je Spiel für die Profilseite (alle Handys mit diesem Namen)
// GET  /api/gesamt?geraet=…         Gesamtwertung "Bester Hossinger": Summe der besten Sterne je Spiel
// GET  /api/profilbild?g=KURZ, /api/profilbilder, POST /api/profilbild  → profilbild.js
// /api/stimmen, /api/stimme, /api/stimme/ton, /api/sprecher (🎙️ Deine Sätze, Sprecher-Links)  → stimme.js
// POST /api/score                   {spiel, geraet, name, punkte, sterne, info}
// POST /api/feedback                {spiel, art, text, name, geraet, punkte}
// GET  /api/push/key                öffentlicher VAPID-Schlüssel
// POST /api/push/abo                {geraet, pid, sub}   Push-Abo speichern (sub: PushSubscription als JSON)
// POST /api/push/weg                {endpoint}
// POST /api/push/test               {endpoint}   Test-Nachricht an genau dieses Handy (Menü „Testa“)
// POST /api/einladen               {geraet, name, spiel, titel}   alle zum Mitspielen einladen (30 Min je Name+Spiel, höchstens 4 im Dorf)
// GET  /api/silvester              Server-Uhr und „Erschter im neia Johr“ (neujahr.js)
// GET/POST /api/stammtisch       🍺 Stammtisch-Tabelle und Partien (stammtisch.js)
// POST /api/push/duell              {pid, name, titel, punkte, ziel}   Herausforderer benachrichtigen: im Duell geschlagen

import {mailSenden} from './mail.js';
import {zaehler} from './zaehler.js';
import {pushSenden} from './push.js';
import {social, ereignisse} from './social.js';
import {gschicht, erinnerPush} from './gschichtn.js';
import {profilbild} from './profilbild.js';
import {stimme} from './stimme.js';
import {silvesterApi, neujahrRunde, silvesterPush} from './neujahr.js';
import {stammtisch} from './stammtisch.js';
const SPIELE_FB = ['allgemein'];
const profilMerk = new Map(); let uebMerk = null, jahrMerk = null, jahrPush = false, wocheMerk = null, wochePush = {};
// Spiel der Woche: feste Reihenfolge, Woche 0 beginnt Montag 28.12.2026, 0 Uhr deutscher Zeit. Neue Spiele hinten anhängen, sonst verschiebt sich alles
const WOCHE = ['7m', 'maibaum', 'kegeln', 'stock', 'drachen', 'krone', 'schanze', 'feuer', 'kirche', 'bauernhof', 'grenz', 'sack', 'brunnen', 'hammel', 'kutsche', 'schuh', 'burtel', 'weckle', 'reiter', 'maus', 'rat', 'ski', 'loben', 'lamm', 'kisten', 'fass', 'hockete', 'goela', 'kelten', 'hexe', 'grombira', 'bagger', 'feuerwehr', 'gaertnerei', 'laterne', 'holz', 'schlitten', 'neubau', 'maikaefer', 'schmuggler', 'most', 'tauchen', 'museum', 'raubritter', 'voelkerball', 'pommes', 'party', 'schaefer', 'silvester'];
const WOCHE0 = Date.UTC(2026, 11, 27, 23), WOCHE_MS = 7 * 864e5;
const wocheNr = t => Math.floor((t - WOCHE0) / WOCHE_MS);
async function wocheRang(db, nr) {
  const spiel = WOCHE.filter(id => SPIELE.includes(id))[((nr % WOCHE.length) + WOCHE.length) % WOCHE.length], ab = WOCHE0 + nr * WOCHE_MS, w = WENIGER.includes(spiel);
  const {results} = await db.prepare(`WITH b AS (SELECT geraet, ${w ? 'MIN' : 'MAX'}(punkte) AS p, MIN(zeit) AS z FROM punkte WHERE spiel = ? AND zeit >= ? AND zeit < ? GROUP BY geraet),
    n AS (SELECT geraet, name FROM punkte WHERE id IN (SELECT MAX(id) FROM punkte GROUP BY geraet))
    SELECT n.name, substr(b.geraet, -8) AS g, b.p FROM b JOIN n ON n.geraet = b.geraet ORDER BY b.p ${w ? 'ASC' : 'DESC'}, b.z ASC LIMIT 30`).bind(spiel, ab, ab + WOCHE_MS).all();
  return {nr, spiel, ab, bis: ab + WOCHE_MS, liste: results};
}
async function wocheDaten(db) { // gemerkt, solange keine neue Runde dazukommt (höchstens 1× pro Minute neu)
  const jetzt = Date.now(), nr = wocheNr(jetzt);
  if (wocheMerk && wocheMerk.nr === nr && jetzt - wocheMerk.t < 60000) return wocheMerk.d;
  const max = await db.prepare('SELECT MAX(id) AS m FROM punkte').first('m');
  if (!(wocheMerk && wocheMerk.nr === nr && wocheMerk.max === max)) { const d = await wocheRang(db, nr), v = nr > 0 ? await wocheRang(db, nr - 1) : null;
    d.vorher = v && v.liste[0] ? {spiel: v.spiel, name: v.liste[0].name, g: v.liste[0].g, p: v.liste[0].p} : null; wocheMerk = {nr, max, d}; }
  wocheMerk.t = jetzt; return wocheMerk.d;
}
// Montags ab 8 Uhr einmal Push an alle: Sieger der letzten Woche und das neue Spiel
async function wochePushPruefen(db, env, ctx) {
  const jetzt = Date.now(), nr = wocheNr(jetzt); if (nr < 1 || wochePush[nr] || jetzt < WOCHE0 + nr * WOCHE_MS + 8 * 3600e3 || jetzt > WOCHE0 + nr * WOCHE_MS + 2 * 864e5) return; wochePush[nr] = 1;
  await db.prepare('CREATE TABLE IF NOT EXISTS push_einmal (id TEXT PRIMARY KEY, zeit INTEGER NOT NULL)').run();
  const r = await db.prepare('INSERT OR IGNORE INTO push_einmal (id, zeit) VALUES (?, ?)').bind('woche-' + nr, jetzt).run(); if (!r.meta?.changes) return;
  const d = await wocheDaten(db), text = (d.vorher ? `${d.vorher.name} hat das Spiel der Woche gewonnen! ` : '') + 'Neues Spiel der Woche ist da. Wer holt sich den Wochensieg?';
  const job = (async () => { const {results} = await db.prepare('SELECT endpoint, p256dh, auth FROM push_abo').all();
    for (const a of results) { const st = await pushSenden(a, {titel: '🏅 Spiel der Woche', text, url: '/?woche=1', tag: 'woche'}, env).catch(() => 0);
      if (st === 404 || st === 410) await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(a.endpoint).run(); } })().catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
}
async function jahrDaten(db) {
  const max = await db.prepare('SELECT MAX(id) AS m FROM punkte').first('m');
  if (jahrMerk && jahrMerk.max === max) return jahrMerk.d;
  const von = Date.UTC(2025, 11, 31, 23), bis = Date.UTC(2026, 11, 31, 23);
  const {results} = await db.prepare('SELECT id, spiel, geraet, name, punkte, sterne, zeit FROM punkte WHERE zeit >= ? AND zeit < ? ORDER BY id').bind(von, bis).all();
  const L = {}, best = {}, halter = {}, spielRunden = {}, nam = {}; let runden = 0;
  for (const r of results) {
    nam[r.geraet] = r.name; const p = L[r.geraet] ||= {runden: 0, tage: {}, spiele: {}, st: {}, ueber: {}, erst: null, nacht: 0};
    p.runden++; runden++; const d = new Date(r.zeit + 3600000), tag = d.toISOString().slice(0, 10); p.tage[tag] = 1; if (!p.erst) p.erst = tag; if (d.getUTCHours() >= 22 || d.getUTCHours() < 5) p.nacht++;
    p.spiele[r.spiel] = (p.spiele[r.spiel] || 0) + 1; spielRunden[r.spiel] = (spielRunden[r.spiel] || 0) + 1; p.st[r.spiel] = Math.max(p.st[r.spiel] || 0, r.sterne);
    const w = WENIGER.includes(r.spiel), besser = best[r.spiel] == null || (w ? r.punkte < best[r.spiel] : r.punkte > best[r.spiel]);
    if (besser) { if (halter[r.spiel] && halter[r.spiel] !== r.geraet) p.ueber[halter[r.spiel]] = (p.ueber[halter[r.spiel]] || 0) + 1; best[r.spiel] = r.punkte; halter[r.spiel] = r.geraet; }
  }
  const rek = {}; for (const sp in halter) (rek[halter[sp]] ||= []).push(sp);
  const leute = {};
  for (const g in L) { const p = L[g], sp = Object.entries(p.spiele).sort((a, b) => b[1] - a[1]), ue = Object.entries(p.ueber).sort((a, b) => b[1] - a[1]), st = Object.values(p.st);
    leute[g] = {name: nam[g], runden: p.runden, tage: Object.keys(p.tage).length, erst: p.erst, spiele: sp.length, lieb: sp[0]?.[0] || null, liebN: sp[0]?.[1] || 0, nacht: p.nacht,
      sterne: st.reduce((a, b) => a + b, 0), gold: st.filter(x => x >= 3).length, rekorde: (rek[g] || []).filter(x => x !== 'main'), ueber: ue[0] ? nam[ue[0][0]] : null, ueberN: ue[0]?.[1] || 0, ueberAlle: ue.reduce((a, b) => a + b[1], 0)}; }
  const nachSterne = Object.values(leute).sort((a, b) => b.sterne - a.sterne || b.runden - a.runden), fleissig = Object.values(leute).sort((a, b) => b.runden - a.runden)[0], top = Object.entries(spielRunden).sort((a, b) => b[1] - a[1])[0];
  const d = {leute, dorf: {runden, leute: Object.keys(leute).length, spiele: Object.keys(spielRunden).length, top3: nachSterne.slice(0, 3).map(x => [x.name, x.sterne]), fleissig: fleissig ? [fleissig.name, fleissig.runden] : null, topSpiel: top || null}};
  jahrMerk = {max, d}; return d;
}
// Push „Dein Jahr 2026“ an alle, einmal: am 31.12.2026 ab 10 Uhr, ausgelöst vom ersten Aufruf danach (kein Cron nötig)
async function jahrPushPruefen(db, env, ctx) {
  const jetzt = Date.now(), ab = Date.UTC(2026, 11, 31, 9); if (jahrPush || jetzt < ab || jetzt > ab + 3 * 864e5) return; jahrPush = true;
  await db.prepare('CREATE TABLE IF NOT EXISTS push_einmal (id TEXT PRIMARY KEY, zeit INTEGER NOT NULL)').run();
  const r = await db.prepare('INSERT OR IGNORE INTO push_einmal (id, zeit) VALUES (?, ?)').bind('jahr-2026', jetzt).run(); if (!r.meta?.changes) return;
  const job = (async () => { const {results} = await db.prepare('SELECT endpoint, p256dh, auth FROM push_abo').all();
    for (const a of results) { const st = await pushSenden(a, {titel: '🎆 Dein Hossingen-Jahr 2026', text: 'Dein Jahresrückblick ist da: Runden, Lieblingsspiel, Rekorde und wen du am öftesten überholt hast.', url: '/?jahr=1', tag: 'jahr'}, env).catch(() => 0);
      if (st === 404 || st === 410) await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(a.endpoint).run(); } })().catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
}
const ART_TEXT = {leicht: 'Zu leicht', passt: 'Passt', schwer: 'Zu schwer', unlogisch: 'Unlogisch', fehler: 'Fehler', idee: 'Spielidee', sage: 'Sage oder Legende', spitz: 'Spitzname', sonst: 'Sonstiges', komisch: 'Schaut komisch aus', ruckelt: 'Hängt oder ruckelt', wunsch: 'Wunsch'};
const WENIGER = ['ski'];
let topIndex = false; const topMerk = new Map();
function zrAb(zr) { // Beginn der Woche (Mo 0 Uhr) bzw. des Monats in Europe/Berlin, als ms
  if (zr === 'ewig') return 0;
  const jetzt = new Date(), t = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hour12: false}).formatToParts(jetzt).map(x => [x.type, x.value]));
  let d = new Date(Date.UTC(+t.year, +t.month - 1, +t.day)); if (zr === 'woche') d = new Date(+d - ((['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(t.weekday)) * 86400000)); else d = new Date(Date.UTC(+t.year, +t.month - 1, 1));
  const off = (() => { const b = new Date(d.toLocaleString('en-US', {timeZone: 'Europe/Berlin'})), u = new Date(d.toLocaleString('en-US', {timeZone: 'UTC'})); return b - u; })();
  return +d - off;
} // kleiner ist besser (Zeit in Hundertstel)
const SPIELE = ['main', '7m', 'grenz', 'krone', 'maus', 'rat', 'ski', 'schanze', 'burtel', 'schuh', 'feuer', 'stock', 'reiter', 'weckle', 'hammel', 'brunnen', 'maibaum', 'kegeln', 'sack', 'kutsche', 'drachen', 'fass', 'grombira', 'maikaefer', 'schmuggler', 'most', 'tauchen', 'museum', 'raubritter', 'kirche', 'lamm', 'kelten', 'goela', 'bagger', 'gaertnerei', 'kisten', 'hockete', 'bauernhof', 'neubau', 'laterne', 'voelkerball', 'pommes', 'party', 'feuerwehr', 'schaefer', 'holz', 'schlitten', 'hexe', 'loben', 'silvester'];
const MAX_PUNKTE = 100000;
const ARTEN = ['leicht', 'passt', 'schwer', 'unlogisch', 'fehler', 'idee', 'sage', 'spitz', 'sonst', 'komisch', 'ruckelt', 'wunsch'];
// Grober Filter für Namen; trifft Teilwörter, Groß-/Kleinschreibung egal
const SPERRE = ['arsch', 'fick', 'fotze', 'hure', 'nazi', 'hitler', 'nutte', 'wichs', 'schwuchtel', 'neger', 'kanake', 'fuck', 'shit', 'cunt', 'bitch', 'porn', 'sieg heil'];

let bereit = false;
async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS punkte (id INTEGER PRIMARY KEY AUTOINCREMENT, spiel TEXT NOT NULL, geraet TEXT NOT NULL, name TEXT NOT NULL, punkte INTEGER NOT NULL, sterne INTEGER NOT NULL, info TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS punkte_spiel ON punkte (spiel, punkte DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS punkte_geraet ON punkte (geraet, spiel)'),
    db.prepare('CREATE TABLE IF NOT EXISTS anfragen (wer TEXT NOT NULL, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS anfragen_wer ON anfragen (wer, zeit)'),
    db.prepare('CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, spiel TEXT NOT NULL, art TEXT NOT NULL, text TEXT, name TEXT, geraet TEXT, punkte INTEGER, zeit INTEGER NOT NULL, gemailt INTEGER NOT NULL DEFAULT 0, bild TEXT, erledigt INTEGER NOT NULL DEFAULT 0)'),
  ]);
  await db.prepare('CREATE TABLE IF NOT EXISTS push_abo (endpoint TEXT PRIMARY KEY, geraet TEXT, pid TEXT, p256dh TEXT NOT NULL, auth TEXT NOT NULL, zeit INTEGER NOT NULL)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS push_geraet ON push_abo (geraet)').run(); await db.prepare('CREATE INDEX IF NOT EXISTS push_pid ON push_abo (pid)').run();
  await db.prepare('ALTER TABLE feedback ADD COLUMN bild TEXT').run().catch(() => {}); // ältere Datenbank: Spalte für Screenshots nachrüsten
  await db.prepare('ALTER TABLE feedback ADD COLUMN erledigt INTEGER NOT NULL DEFAULT 0').run().catch(() => {}); // abgehakt, wenn das Feedback bearbeitet ist
  for (const sp of ['antwort TEXT', 'antwort_zeit INTEGER', 'erledigt_zeit INTEGER']) await db.prepare('ALTER TABLE feedback ADD COLUMN ' + sp).run().catch(() => {}); // Antwort vom Betreiber, Zeitpunkt umgesetzt
  await db.prepare('CREATE INDEX IF NOT EXISTS feedback_geraet ON feedback (geraet)').run();
  bereit = true;
}
const antwort = (daten, status = 200) => new Response(JSON.stringify(daten), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
const geraetOk = g => typeof g === 'string' && /^[a-z0-9]{12,40}$/.test(g);
function nameSauber(n) {
  if (typeof n !== 'string') return null;
  n = n.normalize('NFC').replace(/[^\p{L}\p{N} .\-_'’]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (!n) return null; const k = n.toLowerCase().replace(/[\s.\-_]/g, '');
  return SPERRE.some(w => k.includes(w.replace(/\s/g, ''))) ? null : n;
}
async function hash(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''); }

const textSauber = (t, n) => typeof t === 'string' ? t.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n) : '';
async function erster(db, spiel) { // wer führt? (Gerät + Name)
  if (spiel === 'gesamt') return db.prepare(`WITH s AS (SELECT geraet, spiel, MAX(sterne) AS st FROM punkte GROUP BY geraet, spiel), g AS (SELECT geraet, SUM(st) AS sterne, COUNT(*) AS spiele FROM s GROUP BY geraet),
    n AS (SELECT geraet, name, MAX(zeit) AS z FROM punkte GROUP BY geraet) SELECT g.geraet, n.name FROM g JOIN n ON n.geraet = g.geraet ORDER BY g.sterne DESC, g.spiele DESC, n.z ASC LIMIT 1`).first();
  const wenig = WENIGER.includes(spiel);
  return db.prepare(`SELECT geraet, name FROM (SELECT geraet, name, ${wenig ? 'MIN' : 'MAX'}(punkte) AS p, MIN(zeit) AS z FROM punkte WHERE spiel = ? GROUP BY geraet) ORDER BY p ${wenig ? 'ASC' : 'DESC'}, z ASC LIMIT 1`).bind(spiel).first();
}
export async function pushAn(db, env, spalte, wert, nachricht) { // an alle Abos eines Geräts bzw. einer Push-ID
  const {results} = await db.prepare(`SELECT endpoint, p256dh, auth FROM push_abo WHERE ${spalte === 'pid' ? 'pid' : 'geraet'} = ?`).bind(wert).all();
  for (const a of results) { const st = await pushSenden(a, nachricht, env); if (st === 404 || st === 410) await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(a.endpoint).run(); }
}
export async function bestenliste(request, env, ctx) {
  if (!env.DB) return antwort({fehler: 'Keine Datenbank verbunden (Bindung DB fehlt).'}, 503);
  const db = env.DB, url = new URL(request.url), weg = url.pathname.replace(/\/+$/, '');
  try {
    await tabellen(db);
    if (weg === '/api/ping' || weg === '/api/online' || weg.startsWith('/api/admin/')) { const r = await zaehler(request, env, weg, ctx); if (r) return r; }
    if (weg === '/api/neu') { await silvesterPush(env, ctx).catch(() => {}); await jahrPushPruefen(db, env, ctx).catch(() => {}); await wochePushPruefen(db, env, ctx).catch(() => {}); await erinnerPush(env, ctx, pushAn).catch(() => {}); }
    if (weg === '/api/foto' || weg === '/api/reaktion' || weg === '/api/kommentar' || weg === '/api/giphy' || weg === '/api/ton') { const r = await gschicht(request, env, ctx, url, weg, {antwort, geraetOk, nameSauber, pushAn}); if (r) return r; }
    if (weg === '/api/stimmen' || weg === '/api/stimme' || weg === '/api/stimme/ton' || weg === '/api/sprecher') { const r = await stimme(request, env, ctx, url, weg, {antwort, geraetOk, nameSauber}); if (r) return r; }
    if (weg === '/api/profilbild' || weg === '/api/profilbilder') { const r = await profilbild(request, env, ctx, url, weg, {antwort, geraetOk, nameSauber}); if (r) return r; }
    if (weg === '/api/stammtisch') { const r = await stammtisch(request, env, ctx, weg, {antwort, geraetOk, nameSauber, ereignisse}); if (r) return r; }
    if (['/api/neu', '/api/feed', '/api/beliebt', '/api/reaktion', '/api/spruch', '/api/ekomm'].includes(weg)) { const r = await social(request, env, ctx, weg, url, {antwort, geraetOk, nameSauber, pushAn}); if (r) return r; }
    if (request.method === 'GET' && weg === '/api/top') { // zeitraum=woche|monat|ewig; Rangliste je Spiel+Zeitraum gemerkt, solange keine neue Runde dazukommt
      const spiel = url.searchParams.get('spiel'), ich = url.searchParams.get('geraet') || '', wert = url.searchParams.get('wert'), zr = ['woche', 'monat'].includes(url.searchParams.get('zeitraum')) ? url.searchParams.get('zeitraum') : 'ewig';
      if (!SPIELE.includes(spiel)) return antwort({fehler: 'Unbekanntes Spiel'}, 400);
      const wenig = WENIGER.includes(spiel), agg = wenig ? 'MIN' : 'MAX', ab = zrAb(zr);
      if (!topIndex) { await db.prepare('CREATE INDEX IF NOT EXISTS punkte_spiel_zeit ON punkte (spiel, zeit)').run(); topIndex = true; }
      const max = await db.prepare('SELECT MAX(id) AS m FROM punkte WHERE spiel = ?').bind(spiel).first('m'), k = spiel + '|' + zr + '|' + ab;
      let rl = topMerk.get(k);
      if (!rl || rl.max !== max) {
        const {results} = await db.prepare(`SELECT geraet, ${agg}(punkte) AS punkte, MAX(sterne) AS sterne, COUNT(*) AS runden, MAX(zeit) AS zuletzt,
          (SELECT name FROM punkte q WHERE q.geraet = p.geraet ORDER BY q.id DESC LIMIT 1) AS name, (SELECT info FROM punkte q WHERE q.geraet = p.geraet AND q.spiel = ?1 ORDER BY q.punkte ${wenig ? 'ASC' : 'DESC'}, q.zeit ASC LIMIT 1) AS info, MIN(zeit) AS zeit
          FROM punkte p WHERE spiel = ?1 AND zeit >= ?2 GROUP BY geraet`).bind(spiel, ab).all();
        results.sort((a, b) => (wenig ? a.punkte - b.punkte : b.punkte - a.punkte) || a.zeit - b.zeit);
        rl = {max, l: results.map((x, i) => ({...x, platz: i + 1}))}; topMerk.set(k, rl); if (topMerk.size > 200) topMerk.delete(topMerk.keys().next().value);
      }
      const zeig = x => ({platz: x.platz, name: x.name, punkte: x.punkte, info: x.info, sterne: x.sterne, runden: x.runden, zeit: x.zuletzt, g: x.geraet.slice(-8), ich: x.geraet === ich});
      const aus = {spiel, zeitraum: zr, anzahl: rl.l.length, liste: rl.l.filter(x => x.platz <= 10 || x.geraet === ich).map(zeig)};
      // Platz dieses einen Ergebnisses unter den Bestwerten aller anderen Geräte
      if (wert !== null && wert !== '' && isFinite(+wert)) { const w = Math.round(+wert), andere = rl.l.filter(x => x.geraet !== ich);
        aus.rang = andere.filter(x => wenig ? x.punkte < w : x.punkte > w).length + 1; aus.anzahl = andere.length + 1; }
      return antwort(aus);
    }
    if (request.method === 'GET' && weg === '/api/uebersicht') { // je Spiel: Top 3 und wie oft gespielt. Gemerkt, solange keine neue Runde dazukommt (höchstens 1× pro Minute neu)
      const jetzt = Date.now();
      if (!uebMerk || jetzt - uebMerk.t > 60000) { const max = await db.prepare('SELECT MAX(id) AS m FROM punkte').first('m');
        if (!uebMerk || uebMerk.max !== max) {
          const [b, n, c] = await db.batch([db.prepare('SELECT spiel, geraet, MAX(punkte) AS mx, MIN(punkte) AS mn, MIN(zeit) AS z FROM punkte GROUP BY spiel, geraet'),
            db.prepare('SELECT geraet, name FROM punkte WHERE id IN (SELECT MAX(id) FROM punkte GROUP BY geraet)'), db.prepare('SELECT spiel, COUNT(*) AS n FROM punkte GROUP BY spiel')]);
          const nam = Object.fromEntries(n.results.map(x => [x.geraet, x.name])), sp = {};
          for (const x of c.results) sp[x.spiel] = {n: x.n, top: []};
          const gr = {}; for (const x of b.results) (gr[x.spiel] ||= []).push(x);
          for (const [id, l] of Object.entries(gr)) { const w = WENIGER.includes(id);
            l.sort((a, b) => (w ? a.mn - b.mn : b.mx - a.mx) || a.z - b.z);
            (sp[id] ||= {n: 0, top: []}).top = l.slice(0, 3).map(x => ({name: nam[x.geraet] || '?', g: x.geraet.slice(-8), p: w ? x.mn : x.mx})); }
          uebMerk = {max, d: {spiele: sp}}; }
        uebMerk.t = jetzt; }
      return antwort(uebMerk.d);
    }
    if (request.method === 'GET' && weg === '/api/gesamt') { // Bester Hossinger: Sterne (bestes je Spiel), Spiele, Throne, zuletzt; zeitraum=woche|monat|ewig; gemerkt, solange keine neue Runde dazukommt
      const ich = url.searchParams.get('geraet') || '', zr = ['woche', 'monat'].includes(url.searchParams.get('zeitraum')) ? url.searchParams.get('zeitraum') : 'ewig', ab = zrAb(zr);
      const max = await db.prepare('SELECT MAX(id) AS m FROM punkte').first('m'), k = 'gesamt|' + zr + '|' + ab;
      let rl = topMerk.get(k);
      if (!rl || rl.max !== max) {
        const wl = WENIGER.map(w => `'${w}'`).join(',') || "''";
        const {results} = await db.prepare(`WITH s AS (SELECT geraet, spiel, MAX(sterne) AS st, CASE WHEN spiel IN (${wl}) THEN MIN(punkte) ELSE MAX(punkte) END AS best, MIN(zeit) AS z0, MAX(zeit) AS z1 FROM punkte WHERE zeit >= ?1 GROUP BY geraet, spiel),
          t AS (SELECT geraet, ROW_NUMBER() OVER (PARTITION BY spiel ORDER BY CASE WHEN spiel IN (${wl}) THEN best ELSE -best END, z0) AS rg FROM s),
          g AS (SELECT geraet, SUM(st) AS sterne, COUNT(*) AS spiele, MAX(z1) AS zuletzt FROM s GROUP BY geraet),
          th AS (SELECT geraet, COUNT(*) AS throne FROM t WHERE rg = 1 GROUP BY geraet),
          n AS (SELECT geraet, name, MAX(zeit) AS z FROM punkte GROUP BY geraet)
          SELECT g.geraet, n.name, g.sterne, g.spiele, g.zuletzt, COALESCE(th.throne, 0) AS throne, (SELECT COUNT(*) FROM punkte q WHERE q.geraet = g.geraet AND q.zeit >= ?1) AS runden
          FROM g JOIN n ON n.geraet = g.geraet LEFT JOIN th ON th.geraet = g.geraet ORDER BY g.sterne DESC, g.spiele DESC, n.z ASC`).bind(ab).all();
        rl = {max, l: results.map((x, i) => ({...x, platz: i + 1}))}; topMerk.set(k, rl); if (topMerk.size > 200) topMerk.delete(topMerk.keys().next().value);
      }
      const zeig = x => ({platz: x.platz, name: x.name, sterne: x.sterne, punkte: x.sterne, spiele: x.spiele, throne: x.throne, runden: x.runden, zeit: x.zuletzt, g: x.geraet.slice(-8), ich: x.geraet === ich});
      return antwort({maxSterne: SPIELE.length * 3, zeitraum: zr, anzahl: rl.l.length, liste: rl.l.filter(x => x.platz <= 20 || x.geraet === ich).map(zeig)});
    }
    if (weg === '/api/push/key') return antwort({key: env.VAPID_PUBLIC || null});
    if (request.method === 'POST' && weg === '/api/push/abo') {
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      const sub = d.sub || {}, ep = sub.endpoint, k = sub.keys || {};
      if (!geraetOk(d.geraet) || !geraetOk(d.pid) || typeof ep !== 'string' || !/^https:\/\//.test(ep) || ep.length > 800 || typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 120 || k.auth.length > 40) return antwort({fehler: 'Ungültig'}, 400);
      await db.prepare('INSERT INTO push_abo (endpoint, geraet, pid, p256dh, auth, zeit) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET geraet = excluded.geraet, pid = excluded.pid, p256dh = excluded.p256dh, auth = excluded.auth, zeit = excluded.zeit')
        .bind(ep, d.geraet, d.pid, k.p256dh, k.auth, Date.now()).run();
      return antwort({ok: true});
    }
    if (request.method === 'POST' && weg === '/api/push/test') { // „Testa“ im Menü: eine Nachricht an genau dieses Handy, höchstens alle 30 s
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      if (typeof d.endpoint !== 'string' || d.endpoint.length > 800) return antwort({fehler: 'Ungültig'}, 400);
      const a = await db.prepare('SELECT endpoint, p256dh, auth FROM push_abo WHERE endpoint = ?').bind(d.endpoint).first(); if (!a) return antwort({grund: 'koa Abo'});
      await db.prepare('CREATE TABLE IF NOT EXISTS push_einmal (id TEXT PRIMARY KEY, zeit INTEGER NOT NULL)').run();
      const jetzt = Date.now(), id = 'test|' + d.endpoint.slice(-60), alt = await db.prepare('SELECT zeit FROM push_einmal WHERE id = ?').bind(id).first('zeit');
      if (alt && jetzt - alt < 30000) return antwort({grund: 'z schnell'});
      await db.prepare('INSERT INTO push_einmal (id, zeit) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET zeit = excluded.zeit').bind(id, jetzt).run();
      const st = await pushSenden(a, {titel: '🔔 Test vo Hossingen', text: 'Wenn du des liesch, klappt’s mit de Nachrichta.', url: '/', tag: 'test'}, env).catch(() => 0);
      if (st === 404 || st === 410) { await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(a.endpoint).run(); return antwort({grund: 'abglaffa'}); }
      return antwort({ok: st >= 200 && st < 300, st});
    }
    if (request.method === 'POST' && weg === '/api/push/weg') {
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      if (typeof d.endpoint === 'string') await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(d.endpoint).run();
      return antwort({ok: true});
    }
    if (request.method === 'POST' && weg === '/api/einladen') { // „Lad’s Dorf ei“: Push an alle außer dem eigenen Handy, Link /?spiel=ID
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      const name = nameSauber(d.name); if (!geraetOk(d.geraet) || !name || !SPIELE.includes(d.spiel)) return antwort({fehler: 'Ungültig'}, 400);
      await db.prepare('CREATE TABLE IF NOT EXISTS push_einmal (id TEXT PRIMARY KEY, zeit INTEGER NOT NULL)').run();
      const jetzt = Date.now(), ab = jetzt - 30 * 60000, pre = `ruaf|${d.spiel}|${name.toLowerCase()}|`;
      if (await db.prepare('SELECT 1 FROM push_einmal WHERE id >= ? AND id < ? AND zeit > ? LIMIT 1').bind(pre, pre + '~', ab).first()) return antwort({gedrosselt: 'ich'});
      if ((await db.prepare("SELECT COUNT(*) AS n FROM push_einmal WHERE id >= 'ruaf|' AND id < 'ruaf~' AND zeit > ?").bind(ab).first('n')) >= 4) return antwort({gedrosselt: 'dorf'});
      await db.prepare('INSERT OR IGNORE INTO push_einmal (id, zeit) VALUES (?, ?)').bind(pre + jetzt, jetzt).run();
      const titel = textSauber(d.titel, 60) || d.spiel, {results} = await db.prepare('SELECT endpoint, p256dh, auth FROM push_abo WHERE geraet IS NULL OR geraet != ?').bind(d.geraet).all();
      const job = (async () => { for (const a of results) { const st = await pushSenden(a, {titel: `📣 ${name} lädt di ei`, text: `${name} spielt grad „${titel}“. Spielsch mit?`, url: `/?spiel=${encodeURIComponent(d.spiel)}`, tag: 'ruaf-' + d.spiel}, env).catch(() => 0);
        if (st === 404 || st === 410) await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(a.endpoint).run(); } })().catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return antwort({ok: true, n: results.length});
    }
    if (request.method === 'POST' && weg === '/api/push/duell') {
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      if (!geraetOk(d.pid)) return antwort({fehler: 'Ungültig'}, 400);
      const jetzt = Date.now(), wer = 'duell:' + d.pid, n = await db.prepare('SELECT COUNT(*) AS n FROM anfragen WHERE wer = ? AND zeit > ?').bind(wer, jetzt - 3600000).first('n');
      if (n >= 5) return antwort({ok: true}); // höchstens 5 Duell-Nachrichten je Stunde an denselben Spieler
      await db.prepare('INSERT INTO anfragen (wer, zeit) VALUES (?, ?)').bind(wer, jetzt).run();
      const name = nameSauber(d.name) || 'Jemand', titel = textSauber(d.titel, 60), p = textSauber(String(d.punkte ?? ''), 30), z = textSauber(String(d.ziel ?? ''), 30);
      const job = pushAn(db, env, 'pid', d.pid, {titel: '⚔️ Im Duell geschlagen!', text: `${name} hat dich bei „${titel}“ geschlagen: ${p} gegen deine ${z}. Revanche?`, url: '/', tag: 'duell'});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return antwort({ok: true});
    }
    if (request.method === 'POST' && weg === '/api/score') {
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      const name = nameSauber(d.name), punkte = Math.round(+d.punkte), sterne = Math.round(+d.sterne);
      if (!SPIELE.includes(d.spiel) || !geraetOk(d.geraet)) return antwort({fehler: 'Ungültig'}, 400);
      if (!name) return antwort({fehler: 'Name nicht erlaubt'}, 422);
      if (!(punkte >= 0 && punkte <= MAX_PUNKTE) || !(sterne >= 0 && sterne <= 3)) return antwort({fehler: 'Ungültige Punkte'}, 422);
      // Höchstens 30 Einträge in 10 Minuten je Anschluss; IP wird nur als Tages-Hash gespeichert
      const jetzt = Date.now(), tag = new Date().toISOString().slice(0, 10), wer = await hash((request.headers.get('cf-connecting-ip') || 'x') + tag);
      const n = await db.prepare('SELECT COUNT(*) AS n FROM anfragen WHERE wer = ? AND zeit > ?').bind(wer, jetzt - 600000).first('n');
      if (n >= 30) return antwort({fehler: 'Zu viele Einträge, bitte später'}, 429);
      const info = typeof d.info === 'string' ? d.info.slice(0, 60) : '';
      const vorher = await Promise.all([erster(db, d.spiel), erster(db, 'gesamt')]).catch(() => [null, null]);
      const meinBest = await db.prepare('SELECT MAX(sterne) AS s FROM punkte WHERE geraet = ? AND spiel = ?').bind(d.geraet, d.spiel).first('s').catch(() => 3);
      await db.batch([
        db.prepare('INSERT INTO anfragen (wer, zeit) VALUES (?, ?)').bind(wer, jetzt),
        db.prepare('DELETE FROM anfragen WHERE zeit < ?').bind(jetzt - 86400000),
        db.prepare('INSERT INTO punkte (spiel, geraet, name, punkte, sterne, info, zeit) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(d.spiel, d.geraet, name, punkte, sterne, info, jetzt),
        db.prepare('UPDATE punkte SET name = ? WHERE geraet = ? AND name != ?').bind(name, d.geraet, name), // Namensänderung gilt für alle eigenen Einträge
      ]);
      // Vom 1. Platz verdrängt? Dann bekommt der bisherige Erste eine Push-Nachricht (Spiel und Gesamtwertung)
      const job = (async () => { const nachher = await Promise.all([erster(db, d.spiel), erster(db, 'gesamt')]); const titel = textSauber(d.titel, 60) || d.spiel;
        // Einträge für "Wos isch passiert": neuer Rekord (mit Überholtem), neuer Bester Hossinger, erstmals 3 Sterne
        const ev = [], basis = {spiel: d.spiel, titel, name, geraet: d.geraet, wert: String(punkte)};
        if (nachher[0] && nachher[0].geraet === d.geraet && (!vorher[0] || vorher[0].geraet !== d.geraet)) ev.push({...basis, art: vorher[0] ? 'ueberholt' : 'rekord', ueber: vorher[0]?.name, ueber_geraet: vorher[0]?.geraet});
        if (nachher[1] && nachher[1].geraet === d.geraet && vorher[1] && vorher[1].geraet !== d.geraet) ev.push({...basis, spiel: 'gesamt', titel: 'Bester Hossinger', art: 'gesamt', ueber: vorher[1].name, ueber_geraet: vorher[1].geraet});
        if (sterne === 3 && !(meinBest >= 3) && !ev.some(e => e.spiel === d.spiel)) ev.push({...basis, art: 'drei'});
        ev.push(...await neujahrRunde(db, {spiel: d.spiel, titel, name, geraet: d.geraet}).catch(() => []));
        await ereignisse(db, ev).catch(() => {});
        for (let i = 0; i < 2; i++) { const a = vorher[i], b = nachher[i]; if (!a || !b || a.geraet === b.geraet || b.geraet !== d.geraet) continue;
          await pushAn(db, env, 'geraet', a.geraet, i === 0 ? {titel: '🏆 Platz 1 ist weg!', text: `${name} hat dich bei „${titel}“ vom 1. Platz verdrängt. Holst du ihn dir zurück?`, url: '/', tag: 'platz-' + d.spiel}
            : {titel: '🏆 Nicht mehr Bester Hossinger!', text: `${name} hat dich in der Gesamtwertung vom 1. Platz verdrängt.`, url: '/', tag: 'platz-gesamt'}); } })().catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return antwort({ok: true});
    }
    if (request.method === 'GET' && weg === '/api/feedback') { // eigene Rückmeldungen mit Stand und Antwort (nur dieses Gerät)
      const g = url.searchParams.get('meine') || ''; if (!geraetOk(g)) return antwort({liste: []});
      const {results} = await db.prepare('SELECT id, spiel, art, substr(text, 1, 160) AS text, zeit, erledigt, erledigt_zeit, antwort, antwort_zeit FROM feedback WHERE geraet = ? ORDER BY id DESC LIMIT 30').bind(g).all();
      return antwort({liste: results});
    }
    if (request.method === 'POST' && (weg === '/api/wechsel/neu' || weg === '/api/wechsel/einloesen')) { // Handywechsel: Code auf dem alten Handy holen, auf dem neuen eingeben
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      await db.prepare('CREATE TABLE IF NOT EXISTS wechsel (code TEXT PRIMARY KEY, geraet TEXT NOT NULL, zeit INTEGER NOT NULL)').run();
      const jetzt = Date.now();
      if (weg === '/api/wechsel/neu') {
        if (!geraetOk(d.geraet)) return antwort({fehler: 'Ungültig'}, 400);
        const Z = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', zf = crypto.getRandomValues(new Uint8Array(8)), code = [...zf].map(b => Z[b % 32]).join('');
        await db.batch([db.prepare('DELETE FROM wechsel WHERE geraet = ? OR zeit < ?').bind(d.geraet, jetzt - 864e5), db.prepare('INSERT INTO wechsel (code, geraet, zeit) VALUES (?, ?, ?)').bind(code, d.geraet, jetzt)]);
        return antwort({code, bis: jetzt + 864e5});
      }
      const ip = request.headers.get('CF-Connecting-IP') || 'x', wer = 'wechsel:' + ip, n = await db.prepare('SELECT COUNT(*) AS n FROM anfragen WHERE wer = ? AND zeit > ?').bind(wer, jetzt - 3600000).first('n');
      if (n >= 10) return antwort({fehler: 'Zu viele Versuche. In einer Stunde nochmal.'}, 429); // gegen Durchprobieren
      await db.prepare('INSERT INTO anfragen (wer, zeit) VALUES (?, ?)').bind(wer, jetzt).run();
      const code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/I/g, '1').slice(0, 8);
      const r = await db.prepare('SELECT geraet FROM wechsel WHERE code = ? AND zeit > ?').bind(code, jetzt - 864e5).first();
      if (!r) return antwort({fehler: 'Code falsch oder abgelaufen.'}, 404);
      await db.prepare('DELETE FROM wechsel WHERE code = ?').bind(code).run(); // nur einmal gültig
      const nm = await db.prepare('SELECT name FROM punkte WHERE geraet = ? ORDER BY id DESC LIMIT 1').bind(r.geraet).first('name');
      return antwort({geraet: r.geraet, name: nm || ''});
    }
    if (request.method === 'GET' && weg === '/api/silvester') return silvesterApi(db, antwort);
    if (request.method === 'GET' && weg === '/api/woche') { await wochePushPruefen(db, env, ctx).catch(() => {}); return antwort(await wocheDaten(db)); }
    if (request.method === 'GET' && weg === '/api/profil') { // Profilseite: Bestwerte je Spiel aller Handys, deren letzter Name so heißt (gemerkt 60 s je Name)
      const name = nameSauber(url.searchParams.get('name')); if (!name) return antwort({spiele: {}});
      const k = name.toLowerCase(), m = profilMerk.get(k); if (m && Date.now() - m.t < 60000) return antwort(m.d);
      const {results} = await db.prepare(`WITH n AS (SELECT geraet, name FROM punkte WHERE id IN (SELECT MAX(id) FROM punkte GROUP BY geraet))
        SELECT spiel, MAX(sterne) AS st, MAX(punkte) AS mx, MIN(punkte) AS mn, COUNT(*) AS n, MAX(zeit) AS z FROM punkte WHERE geraet IN (SELECT geraet FROM n WHERE name = ? COLLATE NOCASE) GROUP BY spiel`).bind(name).all();
      const d = {spiele: Object.fromEntries(results.map(r => [r.spiel, {st: r.st, p: WENIGER.includes(r.spiel) ? r.mn : r.mx, n: r.n, z: r.z}]))};
      if (profilMerk.size > 300) profilMerk.clear(); profilMerk.set(k, {t: Date.now(), d}); return antwort(d);
    }
    if (request.method === 'GET' && weg === '/api/meine') { // eigene Bestwerte je Spiel (nach Neuinstallation oder Handywechsel), über den Index punkte_geraet
      const g = url.searchParams.get('geraet') || ''; if (!geraetOk(g)) return antwort({spiele: {}});
      const {results} = await db.prepare('SELECT spiel, MAX(sterne) AS st, MAX(punkte) AS mx, MIN(punkte) AS mn, COUNT(*) AS n FROM punkte WHERE geraet = ? GROUP BY spiel').bind(g).all();
      return antwort({spiele: Object.fromEntries(results.map(r => [r.spiel, {st: r.st, p: WENIGER.includes(r.spiel) ? r.mn : r.mx, n: r.n}]))});
    }
    if (request.method === 'GET' && weg === '/api/jahr') { // Jahresrückblick 2026: für alle auf einmal gerechnet und gemerkt, solange keine neue Runde dazukommt
      const g = url.searchParams.get('geraet') || '', j = await jahrDaten(db);
      return antwort({jahr: 2026, ich: j.leute[g] || null, dorf: j.dorf});
    }
    if (request.method === 'POST' && weg === '/api/feedback') {
      let d; try { d = await request.json(); } catch (e) { return antwort({fehler: 'Kein JSON'}, 400); }
      if (!(SPIELE.includes(d.spiel) || SPIELE_FB.includes(d.spiel)) || !ARTEN.includes(d.art)) return antwort({fehler: 'Ungültig'}, 400);
      const jetzt = Date.now(), tag = new Date().toISOString().slice(0, 10), wer = await hash((request.headers.get('cf-connecting-ip') || 'x') + tag);
      const n = await db.prepare('SELECT COUNT(*) AS n FROM anfragen WHERE wer = ? AND zeit > ?').bind(wer, jetzt - 600000).first('n');
      if (n >= 30) return antwort({fehler: 'Zu viele Einträge, bitte später'}, 429);
      // Bot-Fallen: verstecktes Feld ausgefüllt, zu schnell abgeschickt oder viele Links. Bots bekommen ein „ok“, es wird aber nichts gespeichert.
      const roh = typeof d.text === 'string' ? d.text : '', links = (roh.match(/https?:\/\/|www\./gi) || []).length;
      if ((d.hp && String(d.hp).trim()) || !(+d.dauer >= 3000) || links > 2) return antwort({ok: true});
      // Cloudflare Turnstile: Ist ein Schlüssel hinterlegt, muss das Häkchen-Token gültig sein
      let geprueft = true; // Schlägt die Prüfung fehl (z. B. iPhone-App, Werbeblocker), wird trotzdem gespeichert, aber markiert
      if (env.TURNSTILE_SECRET) {
        const f = new FormData(); f.append('secret', env.TURNSTILE_SECRET); f.append('response', String(d.ts || '')); f.append('remoteip', request.headers.get('cf-connecting-ip') || '');
        const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method: 'POST', body: f}).then(r => r.json()).catch(() => ({success: false}));
        if (!v.success) geprueft = false;
      }
      const lang = d.spiel === 'allgemein' ? 4000 : 600, text = typeof d.text === 'string' ? d.text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, lang) : '', name = typeof d.name === 'string' ? d.name.slice(0, 40) : '';
      if (d.spiel === 'allgemein' && text.length < 5) return antwort({fehler: 'Zu kurz'}, 422);
      const geraet = geraetOk(d.geraet) ? d.geraet : '', punkte = Number.isFinite(+d.punkte) ? Math.round(+d.punkte) : null;
      // Freiwilliger Screenshot: im Handy verkleinertes JPEG als Base64, höchstens ca. 600 KB
      const bild = typeof d.bild === 'string' && d.bild.length <= 800000 && /^[A-Za-z0-9+/]+=*$/.test(d.bild) && d.bild.startsWith('/9j/') ? d.bild : null;
      await db.batch([
        db.prepare('INSERT INTO anfragen (wer, zeit) VALUES (?, ?)').bind(wer, jetzt),
        db.prepare('INSERT INTO feedback (spiel, art, text, name, geraet, punkte, zeit, bild) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(d.spiel, d.art, text, name, geraet, punkte, jetzt, bild),
      ]);
      // Mail an feedback@hossingen.com, ohne den Spieler warten zu lassen
      const titel = typeof d.spielname === 'string' ? d.spielname.slice(0, 60) : d.spiel, artT = ART_TEXT[d.art];
      const betreff = (geprueft ? '' : '[ohne Bot-Prüfung] ') + (d.spiel === 'allgemein' ? `Hossingen: ${artT}${name ? ' von ' + name : ''}` : `Hossingen Feedback: ${titel} – ${artT}`);
      const inhalt = [d.spiel === 'allgemein' ? `Art: ${artT}` : `Spiel: ${titel}\nBewertung: ${artT}${punkte !== null ? `\nPunkte: ${punkte}` : ''}`,
        `Name: ${name || '(keiner)'}`, ...(bild ? ['Screenshot: im Anhang'] : []), `Zeit: ${new Date(jetzt).toLocaleString('de-DE', {timeZone: 'Europe/Berlin'})}`, '', text || '(kein Text)'].join('\n');
      const mail = mailSenden(env, betreff, inhalt, bild ? {name: `screenshot-${jetzt}.jpg`, typ: 'image/jpeg', base64: bild} : null).then(ok => ok && db.prepare('UPDATE feedback SET gemailt = 1 WHERE zeit = ? AND spiel = ? AND art = ?').bind(jetzt, d.spiel, d.art).run());
      if (ctx && ctx.waitUntil) ctx.waitUntil(mail); else await mail;
      return antwort({ok: true});
    }
    return antwort({fehler: 'Nicht gefunden'}, 404);
  } catch (e) { return antwort({fehler: 'Serverfehler'}, 500); }
}
