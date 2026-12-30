// Gschichtn (Stories) 1:1 nach Loidl Park (functions/api/foto.js, reaktion.js, kommentar.js), gleiche Endpunkte und
// Antworten, damit js/lag.js und js/storyedit.js unverändert laufen. Unterschiede zu Loidl Park:
// - freie Spielernamen statt Familienliste (nameSauber), Besitz hängt am Gerät (geraet), nicht am Namen
// - eigene Tabellen (foto, foto_reakt, foto_komm), weil Hossingen schon eine Tabelle reaktion fürs Feed hat
// - Markieren (mit, freie Namen; Bescheid an die Handys, deren letzter Name so heißt), Ton (Gräusch aus bild/sfx, Stimmungen,
//   eigene Aufnahmen in Tabelle ton), Sticker zum Antippen (Sprachnachricht, Schieberegler, Countdown mit Erinnerung),
//   „Zu meiner Gschicht dazu“ (vo), Antworten mit Gräusch oder Sprachnachricht. Kein Video, kein GIF; Standort nur als Hossinger Ort aus der Liste im Spiel.
// - Melden an den Betreiber (Mail), Betreiber löscht auf der Admin-Seite (gschichtAdmin, aus zaehler.js)
// Zeiten in Sekunden wie in Loidl Park. Eine Gschicht ist 7 Tage sichtbar.
//
// GET  /api/foto?lag=1            → {st, jetzt, lag: [...], reaktionen: [[id, eintrag, was, name, zeit]], kommentare: [kZeile]}
// GET  /api/foto?hl=1 | ?wo=1     → {st, hl: [...], reaktionen, kommentare}   (Highlights bleiben über 7 Tage)
// GET  /api/foto?bild=ID[&klein=1]→ JPEG
// GET  /api/foto?gsehn=ID         → {liste: [[name, zeit]]}
// POST /api/foto {art:'lag', daten, klein, breit, hoch, text, frage, opt, upos, antwort, name, dev} → {ok, id}
// POST /api/foto {weg | gsehn | hl (+an) | melden (+grund), name, dev}
// POST /api/reaktion {eintrag: -id, was, an, name, dev}   → {ok, liste}
// POST /api/kommentar {eintrag: -id, text | ton | anh | weg | herz (+an), name, dev} → {ok, liste}
// POST /api/foto {erinner: id, an}  Countdown-Erinnerung (Push, wenn's so weit ist; erinnerPush() aus GET /api/neu)
// GET  /api/ton?id=N  |  POST /api/ton {name, dev, mime, daten}   eigene Aufnahmen (höchstens 300 KB, 20 pro Stunde)
import {socialTabellen} from './social.js';
import {mailSenden} from './mail.js';

const LAG_DAUER = 7 * 86400, MAX_DATEN = 950000, MAX_KLEIN = 60000, MAX_STUND = 15;
const EMOJI = {applaus: '👏', lach: '😂', feuer: '🔥', staun: '😮', liab: '❤️', verliebt: '😍', party: '🥳', affe: '🙈', traurig: '😢', prost: '🍻'};
// Schlüssel wie in Loidl Park, Texte schwäbisch (gleich wie SPR in js/lag.js)
const SPRUCH = {sauber: 'Sauber!', respekt: 'Respekt, Kerle!', kannaa: 'Des kann i au!', glueck: 'Glück ghet!', revanche: 'Revanche!', wahnsinn: 'Heilandsack!', wart: 'Wart no, i krieg di!', pfundig: 'Subber!', schee: 'Isch des schee!', glaab: 'Des glaub i ned!', hammer: 'Hammer!', gfreit: 'Freit mi!', neid: 'Do wär i gern dabei!', aufpassn: 'Pass uff di uff!'};
const UMFRAGE = ['u0', 'u1', 'u2', 'u3'];
const JPEG = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;
let bereit = false, lagMerk = null; const hlMerk = {};

async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS foto (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, geraet TEXT NOT NULL, text TEXT, daten TEXT NOT NULL, klein TEXT, breit INTEGER, hoch INTEGER, zeit INTEGER NOT NULL, bis INTEGER NOT NULL, frage TEXT, opt TEXT, upos TEXT, antwort INTEGER, hl INTEGER, gemeldet INTEGER NOT NULL DEFAULT 0, grund TEXT)'),
    db.prepare('CREATE INDEX IF NOT EXISTS foto_bis ON foto (bis)'),
    db.prepare('CREATE INDEX IF NOT EXISTS foto_geraet ON foto (geraet, zeit)'),
    db.prepare('CREATE TABLE IF NOT EXISTS foto_gsehn (foto INTEGER NOT NULL, geraet TEXT NOT NULL, name TEXT NOT NULL, zeit INTEGER NOT NULL, PRIMARY KEY (foto, geraet))'),
    db.prepare('CREATE TABLE IF NOT EXISTS foto_reakt (id INTEGER PRIMARY KEY AUTOINCREMENT, eintrag INTEGER NOT NULL, was TEXT NOT NULL, name TEXT NOT NULL, geraet TEXT NOT NULL, zeit INTEGER NOT NULL, UNIQUE (eintrag, was, geraet))'),
    db.prepare('CREATE INDEX IF NOT EXISTS foto_reakt_g ON foto_reakt (geraet, zeit)'),
    db.prepare('CREATE TABLE IF NOT EXISTS foto_komm (id INTEGER PRIMARY KEY AUTOINCREMENT, eintrag INTEGER NOT NULL, name TEXT NOT NULL, geraet TEXT NOT NULL, text TEXT NOT NULL, herz TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS foto_komm_e ON foto_komm (eintrag, id)'),
    db.prepare('CREATE TABLE IF NOT EXISTS foto_stand (k INTEGER PRIMARY KEY, v INTEGER NOT NULL)'),
    db.prepare('INSERT OR IGNORE INTO foto_stand (k, v) VALUES (1, 1)'),
  ]);
  for (const sp of ['mit TEXT', 'stick TEXT', 'ton TEXT', 'vo INTEGER', 'bearb INTEGER']) await db.prepare('ALTER TABLE foto ADD COLUMN ' + sp).run().catch(() => {});
  for (const sp of ['ton INTEGER', 'anh TEXT']) await db.prepare('ALTER TABLE foto_komm ADD COLUMN ' + sp).run().catch(() => {});
  await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS ton (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, geraet TEXT NOT NULL, mime TEXT NOT NULL, daten TEXT NOT NULL, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS ton_geraet ON ton (geraet, zeit)'),
    db.prepare('CREATE TABLE IF NOT EXISTS erinner (foto INTEGER NOT NULL, geraet TEXT NOT NULL, titel TEXT, ziel INTEGER NOT NULL, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (foto, geraet))'),
    db.prepare('CREATE INDEX IF NOT EXISTS erinner_offen ON erinner (ok, ziel)')]);
  bereit = true;
}
const STAND = 'UPDATE foto_stand SET v = v + 1 WHERE k = 1';
const sauber = (t, n) => String(t || '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const herzL = h => { try { const l = JSON.parse(h || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const kZeile = x => [x.id, x.eintrag, x.name, x.text, x.zeit, herzL(x.herz), x.ton || 0, x.anh || ''];
const ZAHL = (v, a, b, d) => { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const winkl = r => { r = +r; if (!isFinite(r)) return 0; return r - 2 * Math.PI * Math.round(r / (2 * Math.PI)); };
const TON_DATEI = /^(musik\/[a-z]{2,20}|sfx\/[a-z0-9_]{2,40})$/, MIME = /^audio\/(mp4|aac|x-m4a|webm|ogg|mpeg|wav|x-wav)$/;
const tonVon = async (db, id, dev) => { id = Math.trunc(+id) || 0; if (!id) return 0; const r = await db.prepare('SELECT id, geraet FROM ton WHERE id = ?').bind(id).first(); return r && r.geraet === dev ? r.id : 0; };
const anhSauber = a => (a = String(a || ''), TON_DATEI.test(a) ? a : '');
const mitLesn = x => { if (!x.bearb) delete x.bearb; for (const k of ['mit', 'stick']) { if (x[k]) { try { x[k] = JSON.parse(x[k]); } catch (e) { x[k] = null; } } if (!x[k]) delete x[k]; } if (!x.ton) delete x.ton; if (!x.vo) delete x.vo; return x; };
async function stickLesn(db, l, dev, jetzt) { // Sticker zum Antippen wie Loidl Park (Standort nur mit Hossinger Orten, ohne GIF)
  if (!Array.isArray(l)) return null; const aus = [];
  for (const d of l.slice(0, 8)) {
    if (!d || typeof d !== 'object') continue;
    const o = {k: String(d.k || ''), x: +ZAHL(d.x, 0, 1, .5).toFixed(3), y: +ZAHL(d.y, 0, 1, .5).toFixed(3), s: +ZAHL(d.s, .3, 4, 1).toFixed(2), r: +winkl(d.r).toFixed(2)};
    if (d.st) o.st = Math.trunc(ZAHL(d.st, 0, 5, 0));
    if (o.k === 'sprach') { o.ton = await tonVon(db, d.ton, dev); o.d = Math.round(ZAHL(d.d, 0, 30, 0)); if (!o.ton) continue; }
    else if (o.k === 'regler') { o.frage = sauber(d.frage, 50); o.emo = sauber(d.emo, 8) || '😍'; }
    else if (o.k === 'ort') { o.name = sauber(d.name, 40); if (!o.name) continue; const la = +d.lat, lo = +d.lon; if (isFinite(la) && isFinite(lo)) { o.lat = Math.round(la * 1e4) / 1e4; o.lon = Math.round(lo * 1e4) / 1e4; } }   // 📍 Hossinger Ort (Koordinaten der Dorfkarte)
    else if (o.k === 'count') { o.titel = sauber(d.titel, 30) || 'Countdown'; o.ziel = Math.trunc(+d.ziel || 0); if (o.ziel < (jetzt - 86400) * 1000 || o.ziel > (jetzt + 400 * 86400) * 1000) continue; }
    else continue;
    aus.push(o);
  }
  return aus.length ? aus : null;
}
async function tonLesn(db, t, dev) { // eine Stimmung (musik/…) plus bis zu 6 Gräusch oder Aufnahmen nacheinander
  const ok = [];
  for (const x of String(t || '').split('|').map(s => s.trim()).filter(Boolean).slice(0, 7)) {
    const m = /^t:(\d+)$/.exec(x), y = TON_DATEI.test(x) ? x : m && await tonVon(db, m[1], dev) ? x : null;
    if (y && !ok.includes(y)) ok.push(y);
  }
  const istM = x => x.startsWith('musik/');
  return ok.filter(istM).slice(0, 1).concat(ok.filter(x => !istM(x)).slice(0, 6)).join('|') || null;
}
async function geraeteVon(db, name) { // Handys, deren zuletzt benutzter Name so heißt (für Markieren)
  const {results} = await db.prepare('SELECT geraet FROM punkte WHERE id IN (SELECT MAX(id) FROM punkte WHERE name = ? COLLATE NOCASE GROUP BY geraet) LIMIT 5').bind(name).all().catch(() => ({results: []}));
  const g = new Set(results.map(x => x.geraet));
  const f = await db.prepare('SELECT DISTINCT geraet FROM foto WHERE name = ? COLLATE NOCASE LIMIT 5').bind(name).all().catch(() => ({results: []}));
  f.results.forEach(x => g.add(x.geraet)); return [...g].slice(0, 6);
}
let erinnerZuletzt = 0;
export async function erinnerPush(env, ctx, pushAn) { // Countdown-Erinnerungen, höchstens 1× pro Minute und Isolate
  const jetzt = Date.now(); if (jetzt - erinnerZuletzt < 60000 || !env.DB) return; erinnerZuletzt = jetzt;
  const job = (async () => { try {
    const {results} = await env.DB.prepare('SELECT foto, geraet, titel FROM erinner WHERE ok = 0 AND ziel <= ? LIMIT 20').bind(Math.floor(jetzt / 1000)).all();
    for (const e of results) {
      await env.DB.prepare('UPDATE erinner SET ok = 1 WHERE foto = ? AND geraet = ?').bind(e.foto, e.geraet).run();
      await pushAn(env.DB, env, 'geraet', e.geraet, {titel: '⏰ ' + (e.titel || 'Countdown'), text: 'Jetzt isch so weit!', url: '/?lag=' + e.foto, tag: 'lag' + e.foto}).catch(() => {});
    }
  } catch (e) { /* Tabelle gibt's noch nicht */ } })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
}
const SP = 'id, name, text, zeit, bis, breit, hoch, frage, opt, antwort, hl, upos, mit, stick, ton, vo, bearb';
async function rx(db, l) { // Reaktionen und Kommentare zu den Gschichtn in l
  const neg = l.map(x => -x.id); if (!neg.length) return {reaktionen: [], kommentare: []};
  const q = neg.map(() => '?').join(',');
  const [r, k] = await db.batch([db.prepare(`SELECT id, eintrag, was, name, zeit FROM foto_reakt WHERE eintrag IN (${q}) ORDER BY id`).bind(...neg),
    db.prepare(`SELECT id, eintrag, name, text, zeit, herz, ton, anh FROM foto_komm WHERE eintrag IN (${q}) ORDER BY id`).bind(...neg)]);
  return {reaktionen: r.results.map(x => [x.id, x.eintrag, x.was, x.name, x.zeit]), kommentare: k.results.map(kZeile)};
}
async function besitzer(db, eintrag, jetzt) {
  if (!(eintrag < 0)) return null;
  return db.prepare('SELECT id, name, geraet, opt FROM foto WHERE id = ? AND (bis > ? OR hl IS NOT NULL)').bind(-eintrag, jetzt).first();
}
async function melde(db, env, ctx, pushAn, an, von, vonGeraet, text, id) { // Glocke + Push an den Besitzer (Gerät)
  if (!an || an === vonGeraet) return;
  await socialTabellen(db);
  await db.batch([db.prepare('INSERT INTO meldung (an, text, ereignis, von, zeit) VALUES (?, ?, ?, ?, ?)').bind(an, `${von} ${text}`, id ? -Math.abs(id) : null, vonGeraet, Date.now()), db.prepare("UPDATE stand SET v = v + 1 WHERE k = 'feed'")]);
  const job = pushAn(db, env, 'geraet', an, {titel: '📸 Gschichtn', text: `${von} ${text}`, url: '/?fuerdi=1', tag: 'lag' + id}).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
}

export async function gschicht(request, env, ctx, url, weg, h) {
  const {antwort, geraetOk, nameSauber, pushAn} = h, db = env.DB, jetzt = Math.floor(Date.now() / 1000);
  const json = (d, s) => antwort(d, s);
  await tabellen(db);
  if (request.method === 'GET') {
    if (weg === '/api/giphy') return json({an: false});
    if (weg === '/api/ton') {
      const x = await db.prepare('SELECT mime, daten FROM ton WHERE id = ?').bind(Math.trunc(+url.searchParams.get('id')) || 0).first();
      if (!x) return new Response('weg', {status: 404});
      const bin = Uint8Array.from(atob(x.daten), c => c.charCodeAt(0));
      return new Response(bin, {headers: {'content-type': x.mime, 'cache-control': 'private, max-age=31536000, immutable', 'content-length': String(bin.length)}});
    }
    if (weg !== '/api/foto') return null;
    const p = url.searchParams;
    if (p.has('bild')) {
      const id = +p.get('bild') || 0, kl = p.has('klein');
      const f = await db.prepare(`SELECT bis, hl, ${kl ? 'COALESCE(klein, daten)' : 'daten'} AS d FROM foto WHERE id = ?`).bind(id).first();
      if (!f || (f.bis < jetzt - 3600 && !f.hl)) return new Response('weg', {status: 404, headers: {'cache-control': 'no-store'}});
      return new Response(Uint8Array.from(atob(f.d), c => c.charCodeAt(0)), {headers: {'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400, immutable'}});
    }
    const st = await db.prepare('SELECT v FROM foto_stand WHERE k = 1').first('v');
    if (p.has('lag')) {
      if (lagMerk && lagMerk.st === st && jetzt - lagMerk.zeit < 300) return json({...lagMerk.d, jetzt});
      const {results} = await db.prepare(`SELECT ${SP} FROM foto WHERE bis > ? ORDER BY id LIMIT 400`).bind(jetzt).all();
      const d = {st, jetzt, lag: results.map(mitLesn), ...(await rx(db, results))}; lagMerk = {st, zeit: jetzt, d}; return json(d);
    }
    if (p.has('hl') || p.has('wo')) {
      const wo = p.has('wo') ? 2 : 1; if (hlMerk[wo] && hlMerk[wo].st === st) return json(hlMerk[wo].d);
      const {results} = await db.prepare(`SELECT ${SP} FROM foto WHERE hl = ? ORDER BY id DESC LIMIT 120`).bind(wo).all();
      const d = {st, hl: results.map(mitLesn), ...(await rx(db, results))}; hlMerk[wo] = {st, d}; return json(d);
    }
    if (p.has('gsehn')) { // wer hat's angeschaut (wie Loidl Park, nur die Zeilen dieser Gschicht)
      const id = +p.get('gsehn') || 0;
      const {results} = await db.prepare('SELECT name, zeit FROM foto_gsehn WHERE foto = ? ORDER BY zeit DESC LIMIT 50').bind(id).all();
      return json({liste: results.map(x => [x.name, x.zeit])});
    }
    return json({error: 'Was willsch?'}, 400);
  }
  if (request.method !== 'POST') return null;
  if ((+request.headers.get('content-length') || 0) > MAX_DATEN + MAX_KLEIN + 16000) return json({error: 'Foto z’groß.'}, 413);
  let b; try { b = await request.clone().json(); } catch (e) { return json({error: 'Ungültige Daten.'}, 400); }
  if (weg === '/api/reaktion' && !(+b.eintrag < 0)) return null;   // Reaktion im Feed (ereignis) gehört zu social.js
  const dev = String(b.dev || ''); if (!geraetOk(dev)) return json({error: 'Gerät unbekannt.'}, 400);
  const name = nameSauber(String(b.name || '')); if (!name) return json({error: 'Sag zerscht, wer du bisch!'}, 400);

  if (weg === '/api/ton') {
    const mime = String(b.mime || '').split(';')[0].trim().toLowerCase(); if (!MIME.test(mime)) return json({error: 'Des Format goht ned.'}, 400);
    const daten = String(b.daten || '').replace(/^data:[^,]*,/, ''); if (!/^[A-Za-z0-9+/=]+$/.test(daten)) return json({error: 'Kaputt.'}, 400);
    if (daten.length * 0.75 > 300 * 1024) return json({error: 'Aufnahm z’lang (höchstens ca. 30 Sekunda).'}, 413);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM ton WHERE geraet = ? AND zeit > ?').bind(dev, jetzt - 3600).first('n');
    if (n >= 20) return json({error: 'Langsam! Höchstens 20 Aufnahma in der Stund.'}, 429);
    const r = await db.prepare('INSERT INTO ton (name, geraet, mime, daten, zeit) VALUES (?, ?, ?, ?, ?) RETURNING id').bind(name, dev, mime, daten, jetzt).first();
    if (Math.random() < 0.03) await db.prepare("DELETE FROM ton WHERE zeit < ? AND id NOT IN (SELECT CAST(substr(ton, 3) AS INTEGER) FROM foto WHERE hl IS NOT NULL AND ton LIKE 't:%')").bind(jetzt - 30 * 86400).run().catch(() => {});
    return json({ok: true, id: r && r.id});
  }
  if (weg === '/api/reaktion') {
    const eintrag = Math.trunc(+b.eintrag), was = String(b.was || ''), an = !!b.an && b.an !== '0';
    const istSpruch = Object.hasOwn(SPRUCH, was), istUmf = UMFRAGE.includes(was), istRegler = /^s(\d|[1-9]\d|100)$/.test(was);
    if (!istSpruch && !istUmf && !istRegler && !Object.hasOwn(EMOJI, was)) return json({error: 'Des goht ned.'}, 400);
    const e = await besitzer(db, eintrag, jetzt); if (!e) return json({error: 'Die Gschicht gibt’s nemme.'}, 404);
    if (e.geraet === dev && !istRegler) return json({error: 'Dir selber goht ned.'}, 400);   // beim Schieberegler schiebt der Besitzer mit
    const q = [];
    if (an) {
      const n = await db.prepare('SELECT COUNT(*) AS n FROM foto_reakt WHERE geraet = ? AND zeit > ?').bind(dev, jetzt - 600).first('n');
      if (n >= 60) return json({error: 'Langsam! Wart a bissle.'}, 429);
      if (istUmf) q.push(db.prepare('DELETE FROM foto_reakt WHERE eintrag = ? AND geraet = ? AND was IN (?, ?, ?, ?) AND was <> ?').bind(eintrag, dev, ...UMFRAGE, was));
      if (istRegler) q.push(db.prepare("DELETE FROM foto_reakt WHERE eintrag = ? AND geraet = ? AND was LIKE 's%' AND was <> ?").bind(eintrag, dev, was));
      if (istSpruch) { const k = Object.keys(SPRUCH); q.push(db.prepare(`DELETE FROM foto_reakt WHERE eintrag = ? AND geraet = ? AND was IN (${k.map(() => '?').join(',')}) AND was <> ?`).bind(eintrag, dev, ...k, was)); }
      q.push(db.prepare('INSERT OR IGNORE INTO foto_reakt (eintrag, was, name, geraet, zeit) VALUES (?, ?, ?, ?, ?)').bind(eintrag, was, name, dev, jetzt));
    } else { q.push(db.prepare('DELETE FROM foto_reakt WHERE eintrag = ? AND was = ? AND geraet = ?').bind(eintrag, was, dev));
      if (EMOJI[was] || SPRUCH[was]) q.push(db.prepare('DELETE FROM meldung WHERE ereignis = ? AND von = ? AND text LIKE ?').bind(eintrag, dev, '%' + (EMOJI[was] || SPRUCH[was]) + '%')); }   // zurückgenommen: auch aus „Für di“
    const vorher = an ? await db.prepare('SELECT 1 AS x FROM foto_reakt WHERE eintrag = ? AND was = ? AND geraet = ?').bind(eintrag, was, dev).first() : 1;
    q.push(db.prepare(STAND)); await db.batch(q);
    if (!vorher && e.geraet !== dev) {
      let t = istSpruch ? `„${SPRUCH[was]}“ zu deiner Gschicht` : `${EMOJI[was]} zu deiner Gschicht`;
      if (istRegler) t = `🎚️ hot gschoba: ${was.slice(1)} %`;
      if (istUmf) { const o = JSON.parse(e.opt || '[]'); t = `hot abgstimmt: 🗳️ ${o[+was.slice(1)] || ''}`; }
      await melde(db, env, ctx, pushAn, e.geraet, name, dev, t, e.id);
    }
    const {results} = await db.prepare('SELECT id, eintrag, was, name, zeit FROM foto_reakt WHERE eintrag = ? ORDER BY id').bind(eintrag).all();
    return json({ok: true, liste: results.map(x => [x.id, x.eintrag, x.was, x.name, x.zeit])});
  }

  if (weg === '/api/kommentar') {
    const liste = async e => (await db.prepare('SELECT id, eintrag, name, text, zeit, herz, ton, anh FROM foto_komm WHERE eintrag = ? ORDER BY id').bind(e).all()).results.map(kZeile);
    if (b.weg) {
      const k = await db.prepare('SELECT id, eintrag, geraet FROM foto_komm WHERE id = ?').bind(+b.weg || 0).first();
      if (!k) return json({ok: true, liste: []});
      if (k.geraet !== dev) return json({error: 'Des isch ned deiner.'}, 403);
      await db.batch([db.prepare('DELETE FROM foto_komm WHERE id = ?').bind(k.id), db.prepare(STAND)]);
      return json({ok: true, liste: await liste(k.eintrag)});
    }
    if (b.herz) {
      const k = await db.prepare('SELECT id, eintrag, geraet, text, herz FROM foto_komm WHERE id = ?').bind(+b.herz || 0).first();
      if (!k) return json({ok: true, liste: []});
      let l = herzL(k.herz); const drin = l.includes(name), an = b.an !== false && b.an !== 0;
      if (an !== drin) {
        l = an ? l.concat([name]).slice(-50) : l.filter(n => n !== name);
        await db.batch([db.prepare('UPDATE foto_komm SET herz = ? WHERE id = ?').bind(JSON.stringify(l), k.id), db.prepare(STAND)]);
        if (an) await melde(db, env, ctx, pushAn, k.geraet, name, dev, `❤️ gfällt dein Kommentar: ${k.text}`, -k.eintrag);
      }
      return json({ok: true, liste: await liste(k.eintrag)});
    }
    const eintrag = Math.trunc(+b.eintrag), ton = b.ton ? await tonVon(db, b.ton, dev) : 0;
    if (b.ton && !ton) return json({error: 'Die Aufnahm gibt’s ned.'}, 400);
    const anh = ton ? '' : anhSauber(b.anh); if (b.anh && !anh && !ton) return json({error: 'Des goht ned.'}, 400);
    const text = sauber(b.text, 120) || (ton ? '🎙️ Sprachnachricht' : anh ? '🔊 Gräusch' : '');
    if (!text) return json({error: 'Schreib zerscht ebbes.'}, 400);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM foto_komm WHERE geraet = ? AND zeit > ?').bind(dev, jetzt - 600).first('n');
    if (n >= 12) return json({error: 'Langsam! Wart a bissle.'}, 429);
    const e = await besitzer(db, eintrag, jetzt); if (!e) return json({error: 'Die Gschicht gibt’s nemme.'}, 404);
    const vorher = (await db.prepare('SELECT DISTINCT geraet FROM foto_komm WHERE eintrag = ? LIMIT 20').bind(eintrag).all()).results.map(x => x.geraet);
    await db.batch([db.prepare('INSERT INTO foto_komm (eintrag, name, geraet, text, zeit, ton, anh) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(eintrag, name, dev, text, jetzt, ton || null, anh || null), db.prepare(STAND)]);
    await melde(db, env, ctx, pushAn, e.geraet, name, dev, `💬 zu deiner Gschicht: ${text}`, e.id);
    for (const g of vorher) if (g !== e.geraet) await melde(db, env, ctx, pushAn, g, name, dev, `💬 hot au gschrieba: ${text}`, e.id);
    return json({ok: true, liste: await liste(eintrag)});
  }

  if (weg !== '/api/foto') return null;
  if (b.erinner) { // 🔔 Erinner mi am Countdown-Sticker
    const f = await db.prepare('SELECT id, stick FROM foto WHERE id = ?').bind(Math.trunc(+b.erinner) || 0).first();
    let c = null; try { c = (JSON.parse(f && f.stick || '[]') || []).filter(d => d.k === 'count')[0]; } catch (e) {}
    if (!c) return json({error: 'Den Countdown gibt’s nemme.'}, 404);
    if (b.an === 0 || b.an === '0') await db.prepare('DELETE FROM erinner WHERE foto = ? AND geraet = ?').bind(f.id, dev).run();
    else await db.prepare('INSERT OR REPLACE INTO erinner (foto, geraet, titel, ziel, ok) VALUES (?, ?, ?, ?, 0)').bind(f.id, dev, c.titel || 'Countdown', Math.floor(c.ziel / 1000)).run();
    return json({ok: true});
  }
  if (b.bearbeite) { // ✏️ eigene Gschicht korrigieren: Bildunterschrift, Umfrage (Antworten nur ohne Stimmen), Sticker-Texte; Reaktionen und Gsehn bleiben
    const f = await db.prepare('SELECT id, geraet, frage, opt, stick FROM foto WHERE id = ? AND (bis > ? OR hl IS NOT NULL)').bind(Math.trunc(+b.bearbeite) || 0, jetzt).first();
    if (!f) return json({error: 'Die Gschicht gibt’s nemme.'}, 404);
    if (f.geraet !== dev) return json({error: 'Des isch ned deins.'}, 403);
    const text = sauber(b.text, 100) || null; let frage = f.frage, opt = f.opt, stick = f.stick;
    if (f.frage) {
      frage = sauber(b.frage, 60) || f.frage;
      if (Array.isArray(b.opt)) { const o = b.opt.map(x => sauber(x, 24)).filter(Boolean).slice(0, 4), alt = JSON.parse(f.opt || '[]');
        const n = await db.prepare("SELECT COUNT(*) AS n FROM foto_reakt WHERE eintrag = ? AND was LIKE 'u%'").bind(-f.id).first('n');
        if (!n && o.length === alt.length) opt = JSON.stringify(o); }
    }
    if (Array.isArray(b.stick) && f.stick) { const alt = JSON.parse(f.stick || '[]');   // nur Texte ändern, Lage und Art bleiben
      const neu = alt.map((s, i) => { const d = b.stick[i] || {}; if (s.k === 'regler' && d.k === 'regler') return {...s, frage: sauber(d.frage, 50)}; if (s.k === 'count' && d.k === 'count') return {...s, titel: sauber(d.titel, 30) || 'Countdown'}; return s; });
      stick = JSON.stringify(neu); }
    await db.batch([db.prepare('UPDATE foto SET text = ?, frage = ?, opt = ?, stick = ?, bearb = 1 WHERE id = ?').bind(text, frage, opt, stick, f.id), db.prepare(STAND)]);
    return json({ok: true, neu: {text, frage, opt, stick: stick ? JSON.parse(stick) : undefined}});
  }
  const fid = +(b.weg || b.gsehn || b.hl || b.melden) || 0;
  if (fid) {
    const f = await db.prepare('SELECT id, name, geraet, bis, hl FROM foto WHERE id = ?').bind(fid).first();
    if (!f) return json(b.weg ? {ok: true} : {error: 'Die Gschicht gibt’s nemme.'}, b.weg ? 200 : 404);
    if (b.weg) {
      if (f.geraet !== dev) return json({error: 'Des isch ned deins.'}, 403);
      await db.batch([db.prepare('DELETE FROM foto WHERE id = ?').bind(f.id), db.prepare('DELETE FROM foto_gsehn WHERE foto = ?').bind(f.id), db.prepare('DELETE FROM foto_reakt WHERE eintrag = ?').bind(-f.id), db.prepare('DELETE FROM foto_komm WHERE eintrag = ?').bind(-f.id), db.prepare(STAND)]);
      return json({ok: true});
    }
    if (b.gsehn) { if (f.geraet !== dev) await db.prepare('INSERT OR IGNORE INTO foto_gsehn (foto, geraet, name, zeit) VALUES (?, ?, ?, ?)').bind(f.id, dev, name, jetzt).run(); return json({ok: true}); }
    if (b.hl) {
      if (f.geraet !== dev) return json({error: 'Des isch ned deins.'}, 403);
      await db.batch([db.prepare('UPDATE foto SET hl = ? WHERE id = ?').bind(b.an === 0 || b.an === '0' ? null : 1, f.id), db.prepare(STAND)]);
      return json({ok: true});
    }
    const grund = sauber(b.grund, 200); // melden
    await db.prepare('UPDATE foto SET gemeldet = gemeldet + 1, grund = ? WHERE id = ?').bind(grund || null, f.id).run();
    const mail = mailSenden(env, `Hossingen: Gschicht gemeldet (von ${f.name})`, `Eine Gschicht wurde gemeldet.\n\nVon: ${f.name}\nGrund: ${grund || '(keiner)'}\n\nAnschauen und löschen auf der Betreiber-Seite: https://hossingen.com/admin`).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(mail); else await mail;
    return json({ok: true});
  }
  if (b.art !== 'lag') return json({error: 'Des goht ned.'}, 400);
  const m = JPEG.exec(String(b.daten || '')); if (!m || m[1].length > MAX_DATEN) return json({error: 'Foto kaputt oder z’groß.'}, 400);
  const k = JPEG.exec(String(b.klein || '')), klein = k && k[1].length <= MAX_KLEIN ? k[1] : null;
  const n = await db.prepare('SELECT COUNT(*) AS n FROM foto WHERE geraet = ? AND zeit > ?').bind(dev, jetzt - 3600).first('n');
  if (n >= MAX_STUND) return json({error: `Langsam! Höchstens ${MAX_STUND} Fotos in der Stund.`}, 429);
  let frage = null, opt = null, upos = null, antw = null;
  const fr = sauber(b.frage, 60), o = Array.isArray(b.opt) ? b.opt.map(x => sauber(x, 24)).filter(Boolean).slice(0, 4) : [];
  if (fr && o.length >= 2) {
    frage = fr; opt = JSON.stringify(o);
    const pp = String(b.upos || '').split(',').map(Number);
    if (pp.length === 2 && pp.every(v => v >= 0 && v <= 1)) upos = pp.map(v => v.toFixed(3)).join(',');
  }
  const auf = b.antwort ? await db.prepare('SELECT id, geraet FROM foto WHERE id = ? AND (bis > ? OR hl IS NOT NULL)').bind(+b.antwort || 0, jetzt).first() : null;
  if (auf) antw = auf.id;
  const text = sauber(b.text, 100) || null;
  const stick = await stickLesn(db, b.stick, dev, jetzt), ton = await tonLesn(db, b.ton, dev), mit = [];
  if (Array.isArray(b.mit)) for (const x of b.mit.slice(0, 12)) { const r = nameSauber(String(x || '')); if (r && r.toLowerCase() !== name.toLowerCase() && !mit.some(y => y.toLowerCase() === r.toLowerCase())) mit.push(r); }
  const vo = b.vo ? await db.prepare('SELECT id, geraet FROM foto WHERE id = ? AND (bis > ? OR hl IS NOT NULL)').bind(Math.trunc(+b.vo) || 0, jetzt).first() : null;
  const q = [db.prepare('INSERT INTO foto (name, geraet, text, daten, klein, breit, hoch, zeit, bis, frage, opt, upos, antwort, mit, stick, ton, vo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(name, dev, text, m[1], klein, Math.trunc(+b.breit) || null, Math.trunc(+b.hoch) || null, jetzt, jetzt + LAG_DAUER, frage, opt, upos, antw, mit.length ? JSON.stringify(mit) : null, stick ? JSON.stringify(stick) : null, ton, vo ? vo.id : null), db.prepare(STAND)];
  if (Math.random() < 0.2) { // Abgelaufene wegräumen (1 h Gnadenfrist), Highlights bleiben
    q.push(db.prepare('DELETE FROM foto_gsehn WHERE foto IN (SELECT id FROM foto WHERE bis < ? AND hl IS NULL)').bind(jetzt - 3600));
    q.push(db.prepare('DELETE FROM foto WHERE bis < ? AND hl IS NULL').bind(jetzt - 3600));
  }
  const r = await db.batch(q), id = r[0].results?.[0]?.id;
  if (id && vo) await melde(db, env, ctx, pushAn, vo.geraet, name, dev, '↪️ hot dei Gschicht in sei Gschicht übernomma', id);
  if (id) for (const n of mit) for (const g of await geraeteVon(db, n)) await melde(db, env, ctx, pushAn, g, name, dev, `🏷️ hot di in seiner Gschicht markiert${text ? ': ' + text : ''}`, id);
  if (id && auf) await melde(db, env, ctx, pushAn, auf.geraet, name, dev, `📷 hot mit am Foto auf dei Gschicht gantwortet${text ? ': ' + text : ''}`, id);
  return json({ok: true, id, status: 'ok'});
}

export async function gschichtAdmin(request, env, a, json) {
  const db = env.DB; await tabellen(db); const jetzt = Math.floor(Date.now() / 1000);
  if (request.method === 'GET' && a === 'gschichtn') {
    const {results} = await db.prepare('SELECT f.id, f.name, substr(f.geraet, -8) AS g, f.text, f.frage, f.zeit, f.bis, f.hl, f.gemeldet, f.grund, (SELECT COUNT(*) FROM foto_gsehn s WHERE s.foto = f.id) AS gsehn, (SELECT COUNT(*) FROM foto_reakt r WHERE r.eintrag = -f.id) + (SELECT COUNT(*) FROM foto_komm k WHERE k.eintrag = -f.id) AS reakt FROM foto f WHERE f.bis > ? OR f.hl IS NOT NULL ORDER BY f.gemeldet DESC, f.id DESC LIMIT 200').bind(jetzt).all();
    return json({liste: results.map(x => ({...x, zeit: x.zeit * 1000, bis: x.bis * 1000}))});
  }
  if (request.method === 'POST' && a === 'gschicht_weg') {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); } const id = +d.id || 0;
    await db.batch([db.prepare('DELETE FROM foto WHERE id = ?').bind(id), db.prepare('DELETE FROM foto_gsehn WHERE foto = ?').bind(id), db.prepare('DELETE FROM foto_reakt WHERE eintrag = ?').bind(-id), db.prepare('DELETE FROM foto_komm WHERE eintrag = ?').bind(-id), db.prepare(STAND)]);
    return json({ok: true});
  }
  return null;
}
