// Gschichtn (Stories) 1:1 nach Loidl Park (functions/api/foto.js, reaktion.js, kommentar.js), gleiche Endpunkte und
// Antworten, damit js/lag.js und js/storyedit.js unverändert laufen. Unterschiede zu Loidl Park:
// - freie Spielernamen statt Familienliste (nameSauber), Besitz hängt am Gerät (geraet), nicht am Namen
// - eigene Tabellen (foto, foto_reakt, foto_komm), weil Hossingen schon eine Tabelle reaktion fürs Feed hat
// - kein Video, kein Ton, keine Sticker zum Antippen, kein Markieren (gibt's in Hossingen nicht)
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
// POST /api/kommentar {eintrag: -id, text | weg | herz (+an), name, dev} → {ok, liste}
import {socialTabellen} from './social.js';
import {mailSenden} from './mail.js';

const LAG_DAUER = 7 * 86400, MAX_DATEN = 950000, MAX_KLEIN = 60000, MAX_STUND = 15;
const EMOJI = {applaus: '👏', buh: '👎', lach: '😂', feuer: '🔥', staun: '😮', liab: '❤️', verliebt: '😍', party: '🥳', affe: '🙈', traurig: '😢', prost: '🍻'};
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
  bereit = true;
}
const STAND = 'UPDATE foto_stand SET v = v + 1 WHERE k = 1';
const sauber = (t, n) => String(t || '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const herzL = h => { try { const l = JSON.parse(h || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const kZeile = x => [x.id, x.eintrag, x.name, x.text, x.zeit, herzL(x.herz), 0, ''];
const SP = 'id, name, text, zeit, bis, breit, hoch, frage, opt, antwort, hl, upos';
async function rx(db, l) { // Reaktionen und Kommentare zu den Gschichtn in l
  const neg = l.map(x => -x.id); if (!neg.length) return {reaktionen: [], kommentare: []};
  const q = neg.map(() => '?').join(',');
  const [r, k] = await db.batch([db.prepare(`SELECT id, eintrag, was, name, zeit FROM foto_reakt WHERE eintrag IN (${q}) ORDER BY id`).bind(...neg),
    db.prepare(`SELECT id, eintrag, name, text, zeit, herz FROM foto_komm WHERE eintrag IN (${q}) ORDER BY id`).bind(...neg)]);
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
      const d = {st, jetzt, lag: results, ...(await rx(db, results))}; lagMerk = {st, zeit: jetzt, d}; return json(d);
    }
    if (p.has('hl') || p.has('wo')) {
      const wo = p.has('wo') ? 2 : 1; if (hlMerk[wo] && hlMerk[wo].st === st) return json(hlMerk[wo].d);
      const {results} = await db.prepare(`SELECT ${SP} FROM foto WHERE hl = ? ORDER BY id DESC LIMIT 120`).bind(wo).all();
      const d = {st, hl: results, ...(await rx(db, results))}; hlMerk[wo] = {st, d}; return json(d);
    }
    if (p.has('gsehn')) { // wer hat's angeschaut (wie Loidl Park, nur die Zeilen dieser Gschicht)
      const id = +p.get('gsehn') || 0;
      const {results} = await db.prepare('SELECT name, zeit FROM foto_gsehn WHERE foto = ? ORDER BY zeit DESC LIMIT 50').bind(id).all();
      return json({liste: results.map(x => [x.name, x.zeit])});
    }
    return json({error: 'Was willsch?'}, 400);
  }
  if (request.method !== 'POST') return null;
  if ((+request.headers.get('content-length') || 0) > MAX_DATEN + MAX_KLEIN + 8000) return json({error: 'Foto z’groß.'}, 413);
  let b; try { b = await request.json(); } catch (e) { return json({error: 'Ungültige Daten.'}, 400); }
  const dev = String(b.dev || ''); if (!geraetOk(dev)) return json({error: 'Gerät unbekannt.'}, 400);
  const name = nameSauber(String(b.name || '')); if (!name) return json({error: 'Sag zerscht, wer du bisch!'}, 400);

  if (weg === '/api/reaktion') {
    const eintrag = Math.trunc(+b.eintrag), was = String(b.was || ''), an = !!b.an && b.an !== '0';
    const istSpruch = Object.hasOwn(SPRUCH, was), istUmf = UMFRAGE.includes(was);
    if (!istSpruch && !istUmf && !Object.hasOwn(EMOJI, was)) return json({error: 'Des goht ned.'}, 400);
    const e = await besitzer(db, eintrag, jetzt); if (!e) return json({error: 'Die Gschicht gibt’s nemme.'}, 404);
    if (e.geraet === dev) return json({error: 'Dir selber goht ned.'}, 400);
    const q = [];
    if (an) {
      const n = await db.prepare('SELECT COUNT(*) AS n FROM foto_reakt WHERE geraet = ? AND zeit > ?').bind(dev, jetzt - 600).first('n');
      if (n >= 60) return json({error: 'Langsam! Wart a bissle.'}, 429);
      if (istUmf) q.push(db.prepare('DELETE FROM foto_reakt WHERE eintrag = ? AND geraet = ? AND was IN (?, ?, ?, ?) AND was <> ?').bind(eintrag, dev, ...UMFRAGE, was));
      if (istSpruch) { const k = Object.keys(SPRUCH); q.push(db.prepare(`DELETE FROM foto_reakt WHERE eintrag = ? AND geraet = ? AND was IN (${k.map(() => '?').join(',')}) AND was <> ?`).bind(eintrag, dev, ...k, was)); }
      q.push(db.prepare('INSERT OR IGNORE INTO foto_reakt (eintrag, was, name, geraet, zeit) VALUES (?, ?, ?, ?, ?)').bind(eintrag, was, name, dev, jetzt));
    } else q.push(db.prepare('DELETE FROM foto_reakt WHERE eintrag = ? AND was = ? AND geraet = ?').bind(eintrag, was, dev));
    const vorher = an ? await db.prepare('SELECT 1 AS x FROM foto_reakt WHERE eintrag = ? AND was = ? AND geraet = ?').bind(eintrag, was, dev).first() : 1;
    q.push(db.prepare(STAND)); await db.batch(q);
    if (!vorher) {
      let t = istSpruch ? `„${SPRUCH[was]}“ zu deiner Gschicht` : `${EMOJI[was]} zu deiner Gschicht`;
      if (istUmf) { const o = JSON.parse(e.opt || '[]'); t = `hot abgstimmt: 🗳️ ${o[+was.slice(1)] || ''}`; }
      await melde(db, env, ctx, pushAn, e.geraet, name, dev, t, e.id);
    }
    const {results} = await db.prepare('SELECT id, eintrag, was, name, zeit FROM foto_reakt WHERE eintrag = ? ORDER BY id').bind(eintrag).all();
    return json({ok: true, liste: results.map(x => [x.id, x.eintrag, x.was, x.name, x.zeit])});
  }

  if (weg === '/api/kommentar') {
    const liste = async e => (await db.prepare('SELECT id, eintrag, name, text, zeit, herz FROM foto_komm WHERE eintrag = ? ORDER BY id').bind(e).all()).results.map(kZeile);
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
    const eintrag = Math.trunc(+b.eintrag), text = sauber(b.text, 120);
    if (!text) return json({error: 'Schreib zerscht ebbes.'}, 400);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM foto_komm WHERE geraet = ? AND zeit > ?').bind(dev, jetzt - 600).first('n');
    if (n >= 12) return json({error: 'Langsam! Wart a bissle.'}, 429);
    const e = await besitzer(db, eintrag, jetzt); if (!e) return json({error: 'Die Gschicht gibt’s nemme.'}, 404);
    const vorher = (await db.prepare('SELECT DISTINCT geraet FROM foto_komm WHERE eintrag = ? LIMIT 20').bind(eintrag).all()).results.map(x => x.geraet);
    await db.batch([db.prepare('INSERT INTO foto_komm (eintrag, name, geraet, text, zeit) VALUES (?, ?, ?, ?, ?)').bind(eintrag, name, dev, text, jetzt), db.prepare(STAND)]);
    await melde(db, env, ctx, pushAn, e.geraet, name, dev, `💬 zu deiner Gschicht: ${text}`, e.id);
    for (const g of vorher) if (g !== e.geraet) await melde(db, env, ctx, pushAn, g, name, dev, `💬 hot au gschrieba: ${text}`, e.id);
    return json({ok: true, liste: await liste(eintrag)});
  }

  if (weg !== '/api/foto') return null;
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
  const q = [db.prepare('INSERT INTO foto (name, geraet, text, daten, klein, breit, hoch, zeit, bis, frage, opt, upos, antwort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(name, dev, text, m[1], klein, Math.trunc(+b.breit) || null, Math.trunc(+b.hoch) || null, jetzt, jetzt + LAG_DAUER, frage, opt, upos, antw), db.prepare(STAND)];
  if (Math.random() < 0.2) { // Abgelaufene wegräumen (1 h Gnadenfrist), Highlights bleiben
    q.push(db.prepare('DELETE FROM foto_gsehn WHERE foto IN (SELECT id FROM foto WHERE bis < ? AND hl IS NULL)').bind(jetzt - 3600));
    q.push(db.prepare('DELETE FROM foto WHERE bis < ? AND hl IS NULL').bind(jetzt - 3600));
  }
  const r = await db.batch(q), id = r[0].results?.[0]?.id;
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
