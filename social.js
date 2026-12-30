// Neuigkeiten (Betreiber schreibt) und "Wos isch passiert" (Rekorde, Überholt, 3 Sterne) mit Reaktionen und festen Sprüchen.
// Sparsam mit D1: Jede Änderung zählt einen Stand hoch. Lesende Aufrufe prüfen nur diesen Stand (1 Zeile) und
// geben sonst die im Worker gemerkte Antwort zurück. Kein Aufruf liest eine ganze Tabelle.
//
// GET  /api/neu?st=N&geraet=G&ab=M   Stand; bei Änderung: neue Meldungen für G (nach id M), neueste Ereignis- und News-id
// GET  /api/feed                     letzte 60 Ereignisse mit Reaktionen und Sprüchen, dazu alle Neuigkeiten
// POST /api/reaktion {ereignis, was, geraet, name}   setzen oder zurücknehmen
// POST /api/spruch   {ereignis, nr, geraet, name}    fester Spruch (nr = Index in SPRUECHE), nr = -1 nimmt ihn zurück
// Betreiber (mit Sitzung, Aufruf aus zaehler.js): newsAdmin()
// Schlüssel „ereignis“: > 0 Eintrag aus Tabelle ereignis, -id Neuigkeit aus Tabelle news, -(1e9 + Hash) Eintrag aus neis.json.
// Bei Neuigkeiten gibt's keinen Besitzer: keine Meldung, keine Push, keine Sperre für eigene Einträge.

export const REAKTIONEN = ['👏', '😂', '🔥', '😮', '❤️', '😍', '🥳', '🙈', '😢', '🍻'];   // wie im Reaktions-Blatt der Gschichtn (ohne 👎)
export const SPRUECHE = ['Sauber!', 'Respekt, Kerle!', 'Des hol i mir zrück!', 'Revanche, du Seckel!', 'Glück ghet, sonst nix!', 'Heilandsack, wie hosch des gmacht?', 'Do kannsch dir a Scheible abschneida', 'Wart no, i komm!',
  // ab hier die Sprüche aus dem Reaktions-Blatt (js/lag.js, SPR), damit sie auch bei den Dorf-News-Karten gespeichert werden
  'Des kann i au!', 'Glück ghet!', 'Revanche!', 'Heilandsack!', 'Wart no, i krieg di!', 'Subber!', 'Isch des schee!', 'Des glaub i ned!', 'Hammer!', 'Freit mi!', 'Do wär i gern dabei!', 'Pass uff di uff!'];

let bereit = false, merk = null, beliebt = null; // merk = {st, daten}
export async function socialTabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS stand (k TEXT PRIMARY KEY, v INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS ereignis (id INTEGER PRIMARY KEY AUTOINCREMENT, art TEXT NOT NULL, spiel TEXT NOT NULL, titel TEXT, name TEXT NOT NULL, geraet TEXT NOT NULL, ueber TEXT, ueber_geraet TEXT, wert TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS reaktion (id INTEGER PRIMARY KEY AUTOINCREMENT, ereignis INTEGER NOT NULL, was TEXT NOT NULL, geraet TEXT NOT NULL, name TEXT NOT NULL, zeit INTEGER NOT NULL, UNIQUE (ereignis, was, geraet))'),
    db.prepare('CREATE INDEX IF NOT EXISTS reaktion_er ON reaktion (ereignis)'),
    db.prepare('CREATE TABLE IF NOT EXISTS spruch (id INTEGER PRIMARY KEY AUTOINCREMENT, ereignis INTEGER NOT NULL, nr INTEGER NOT NULL, geraet TEXT NOT NULL, name TEXT NOT NULL, zeit INTEGER NOT NULL, UNIQUE (ereignis, geraet))'),
    db.prepare('CREATE INDEX IF NOT EXISTS spruch_er ON spruch (ereignis)'),
    db.prepare('CREATE TABLE IF NOT EXISTS meldung (id INTEGER PRIMARY KEY AUTOINCREMENT, an TEXT NOT NULL, text TEXT NOT NULL, ereignis INTEGER, von TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS meldung_an ON meldung (an, id)'),
    db.prepare('CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, titel TEXT NOT NULL, text TEXT, spiel TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS ekomm (id INTEGER PRIMARY KEY AUTOINCREMENT, ereignis INTEGER NOT NULL, name TEXT NOT NULL, geraet TEXT NOT NULL, text TEXT NOT NULL, herz TEXT, zeit INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS ekomm_er ON ekomm (ereignis, id)'),
    db.prepare("INSERT OR IGNORE INTO stand (k, v) VALUES ('feed', 1)"),
  ]);
  bereit = true;
}
// gleicher Hash wie im Client (index.html, neisKey): FNV-1a über die neis-id
export const neisKey = id => { let h = 0x811c9dc5; const s = String(id); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return -(1e9 + h); };
let neisMerk = null; // {t, m: Map(key -> titel)}, aus der ausgelieferten neis.json, 10 Minuten gemerkt
async function neisListe(env, url) {
  if (neisMerk && Date.now() - neisMerk.t < 600000) return neisMerk.m;
  try { const r = env.ASSETS ? await env.ASSETS.fetch(new Request(new URL('/neis.json', url).href)) : null; if (r && r.ok) { const d = await r.json(); neisMerk = {t: Date.now(), m: new Map((d.neis || []).filter(m => m && m.id).map(m => [neisKey(m.id), String(m.titel || '')]))}; } } catch (e) {}
  return neisMerk ? neisMerk.m : new Map();
}
// Eintrag zu einem Schlüssel: Ereignis (mit Besitzer) oder Neuigkeit (geraet = null); null = unbekannt
async function eintrag(db, env, url, id) {
  if (id > 0) return db.prepare('SELECT id, art, spiel, titel, geraet FROM ereignis WHERE id = ?').bind(id).first();
  if (id < -1e9) { const t = (await neisListe(env, url)).get(id); return t === undefined ? null : {id, art: 'news', spiel: '', titel: t, geraet: null}; }
  if (id < 0) { const n = await db.prepare('SELECT id, titel FROM news WHERE id = ?').bind(-id).first(); return n ? {id, art: 'news', spiel: '', titel: n.titel, geraet: null} : null; }
  return null;
}
const standHoch = db => db.prepare("UPDATE stand SET v = v + 1 WHERE k = 'feed'");
const stand = db => db.prepare("SELECT v FROM stand WHERE k = 'feed'").first('v');

// beim Speichern eines Ergebnisses aufgerufen (aus api.js), schreibt nur, liest nichts Großes
export async function ereignisse(db, liste) {
  if (!liste.length) return; await socialTabellen(db); const jetzt = Date.now();
  await db.batch([...liste.map(e => db.prepare('INSERT INTO ereignis (art, spiel, titel, name, geraet, ueber, ueber_geraet, wert, zeit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(e.art, e.spiel, e.titel || '', e.name, e.geraet, e.ueber || null, e.ueber_geraet || null, e.wert || '', jetzt)), standHoch(db)]);
}

async function feedDaten(db) {
  const st = await stand(db); if (merk && merk.st === st) return merk.daten;
  const er = await db.prepare('SELECT id, art, spiel, titel, name, geraet, ueber, ueber_geraet, wert, zeit FROM ereignis ORDER BY id DESC LIMIT 60').all();
  const min = er.results.length ? er.results[er.results.length - 1].id : 0;
  const [re, sp, nw, ko] = await db.batch([ // dazu alles zu Neuigkeiten (Schlüssel < 0)
    db.prepare('SELECT ereignis, was, geraet, name FROM reaktion WHERE ereignis >= ? OR ereignis < 0').bind(min),
    db.prepare('SELECT ereignis, nr, geraet, name FROM spruch WHERE ereignis >= ? OR ereignis < 0 ORDER BY id').bind(min),
    db.prepare('SELECT id, titel, text, spiel, zeit FROM news ORDER BY id DESC LIMIT 30'),
    db.prepare('SELECT id, ereignis, name, geraet, text, herz, zeit FROM ekomm WHERE ereignis >= ? OR ereignis < 0 ORDER BY id').bind(min),
  ]);
  const nIds = new Set(nw.results.map(n => -n.id)), gilt = k => k > 0 || k < -1e9 || nIds.has(k); // Reaktionen zu gelöschten Neuigkeiten weglassen
  re.results = re.results.filter(r => gilt(r.ereignis)); sp.results = sp.results.filter(r => gilt(r.ereignis)); ko.results = ko.results.filter(r => gilt(r.ereignis));
  // Geräte-Nummern werden nicht verschickt, nur ein kurzer Hash, damit der Client "meins" erkennt
  const kurz = g => g ? g.slice(-8) : null;
  const daten = {st, ereignisse: er.results.map(e => ({...e, geraet: kurz(e.geraet), ueber_geraet: kurz(e.ueber_geraet)})),
    reaktionen: re.results.map(r => [r.ereignis, r.was, kurz(r.geraet), r.name]), sprueche: sp.results.map(s => [s.ereignis, s.nr, kurz(s.geraet), s.name]), news: nw.results,
    kommentare: ko.results.map(k => [k.id, k.ereignis, k.name, k.text, k.zeit, herzL(k.herz), kurz(k.geraet)])};
  merk = {st, daten}; return daten;
}

async function grenze(db, wer, n, ms) { // einfache Spam-Grenze über die vorhandene Tabelle anfragen
  const jetzt = Date.now(), z = await db.prepare('SELECT COUNT(*) AS n FROM anfragen WHERE wer = ? AND zeit > ?').bind(wer, jetzt - ms).first('n');
  if (z >= n) return false; await db.prepare('INSERT INTO anfragen (wer, zeit) VALUES (?, ?)').bind(wer, jetzt).run(); return true;
}
const herzL = x => { try { const l = JSON.parse(x || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const ART_TXT = {rekord: 'Rekord', ueberholt: 'Rekord', drei: '3 Sterne', gesamt: 'Bester Hossinger'};

export async function social(request, env, ctx, weg, url, h) { // h = {antwort, geraetOk, nameSauber, pushAn}
  const db = env.DB; await socialTabellen(db);
  if (request.method === 'GET' && weg === '/api/neu' && url.searchParams.get('liste')) { // 🔔 Für di: die letzten 40 eigenen Meldungen, nur beim Öffnen des Blatts
    const g = url.searchParams.get('geraet') || ''; if (!h.geraetOk(g)) return h.antwort({meldungen: []});
    return h.antwort({meldungen: (await db.prepare('SELECT id, text, ereignis, zeit FROM meldung WHERE an = ? ORDER BY id DESC LIMIT 40').bind(g).all()).results});
  }
  if (request.method === 'GET' && weg === '/api/neu') {
    const st = await stand(db), alt = +url.searchParams.get('st') || 0, g = url.searchParams.get('geraet') || '', ab = +url.searchParams.get('ab') || 0;
    if (st === alt) return h.antwort({st});
    const d = await feedDaten(db), aus = {st, ids: d.ereignisse.map(e => e.id), newsIds: d.news.map(n => n.id), news: d.news[0] || null, meldungen: []};
    if (h.geraetOk(g)) aus.meldungen = (await db.prepare('SELECT id, text, ereignis, zeit FROM meldung WHERE an = ? AND id > ? ORDER BY id DESC LIMIT 10').bind(g, ab).all()).results;
    return h.antwort(aus);
  }
  if (request.method === 'GET' && weg === '/api/feed') return h.antwort(await feedDaten(db));
  if (request.method === 'GET' && weg === '/api/beliebt') { // wie oft jedes Spiel in den letzten 14 Tagen gespielt wurde, 10 Minuten gemerkt
    if (!beliebt || Date.now() - beliebt.t > 600000) { const ab = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
      beliebt = {t: Date.now(), d: Object.fromEntries((await db.prepare('SELECT spiel, SUM(n) AS n FROM gespielt WHERE tag >= ? GROUP BY spiel').bind(ab).all()).results.map(r => [r.spiel, r.n]))}; }
    return h.antwort(beliebt.d);
  }
  if (request.method === 'POST' && weg === '/api/ekomm') { // Kommentar zu einem Eintrag (Dorf-News-Karte und Feed): {ereignis, text} | {weg} | {herz, an}
    let d; try { d = await request.json(); } catch (e) { return h.antwort({fehler: 'Kein JSON'}, 400); }
    const name = h.nameSauber(d.name); if (!h.geraetOk(d.geraet) || !name) return h.antwort({fehler: 'Ungültig'}, 400);
    if (d.weg || d.herz) {
      const k = await db.prepare('SELECT id, ereignis, geraet, text, herz FROM ekomm WHERE id = ?').bind(+(d.weg || d.herz) || 0).first(); if (!k) return h.antwort({ok: true});
      if (d.weg) { if (k.geraet !== d.geraet) return h.antwort({fehler: 'Ned deiner'}, 403); await db.batch([db.prepare('DELETE FROM ekomm WHERE id = ?').bind(k.id), db.prepare("DELETE FROM meldung WHERE ereignis = ? AND von = ? AND text LIKE ?").bind(k.ereignis, d.geraet, '%💬%' + k.text), standHoch(db)]); return h.antwort({ok: true}); }
      let l = herzL(k.herz); const an = d.an !== false && d.an !== 0, drin = l.includes(name);
      if (an !== drin) { l = an ? l.concat([name]).slice(-50) : l.filter(n => n !== name); const q = [db.prepare('UPDATE ekomm SET herz = ? WHERE id = ?').bind(JSON.stringify(l), k.id), standHoch(db)];
        if (an && k.geraet !== d.geraet && k.ereignis > 0) q.push(db.prepare('INSERT INTO meldung (an, text, ereignis, von, zeit) VALUES (?, ?, ?, ?, ?)').bind(k.geraet, `${name} ❤️ gfällt dein Kommentar: ${k.text}`, k.ereignis, d.geraet, Date.now()));
        await db.batch(q); }
      return h.antwort({ok: true});
    }
    const id = Math.round(+d.ereignis), text = String(d.text || '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!id || !Number.isSafeInteger(id) || !text) return h.antwort({fehler: 'Ungültig'}, 400);
    const e = await eintrag(db, env, url, id); if (!e) return h.antwort({fehler: 'Unbekannt'}, 404);
    if (!(await grenze(db, 'ekomm:' + d.geraet, 12, 600000))) return h.antwort({fehler: 'Langsam, langsam!'}, 429);
    const q = [db.prepare('INSERT INTO ekomm (ereignis, name, geraet, text, zeit) VALUES (?, ?, ?, ?, ?)').bind(id, name, d.geraet, text, Date.now()), standHoch(db)], an = new Set();
    if (!e.geraet) { await db.batch(q); return h.antwort({ok: true}); } // Neuigkeit: niemand zum Benachrichtigen
    const vorher = (await db.prepare('SELECT DISTINCT geraet FROM ekomm WHERE ereignis = ? LIMIT 20').bind(id).all()).results.map(x => x.geraet);
    if (e.geraet !== d.geraet) an.add(e.geraet); for (const g of vorher) if (g !== d.geraet) an.add(g);
    for (const g of an) q.push(db.prepare('INSERT INTO meldung (an, text, ereignis, von, zeit) VALUES (?, ?, ?, ?, ?)').bind(g, `${name} 💬 ${g === e.geraet ? 'zu deinem ' + (ART_TXT[e.art] || 'Eintrag') : 'hot au gschrieba'} bei „${e.titel || e.spiel}“: ${text}`, id, d.geraet, Date.now()));
    await db.batch(q);
    if (e.geraet !== d.geraet) { const job = (async () => { if (await grenze(db, 'sozpush:' + e.geraet, 1, 600000)) await h.pushAn(db, env, 'geraet', e.geraet, {titel: '🔔 Wos isch passiert', text: `${name}: ${text}`, url: '/?fuerdi=1', tag: 'feed'}); })().catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
    return h.antwort({ok: true});
  }
  if (request.method === 'POST' && (weg === '/api/reaktion' || weg === '/api/spruch')) {
    let d; try { d = await request.json(); } catch (e) { return h.antwort({fehler: 'Kein JSON'}, 400); }
    const name = h.nameSauber(d.name), id = Math.round(+d.ereignis);
    if (!h.geraetOk(d.geraet) || !name || !id || !Number.isSafeInteger(id)) return h.antwort({fehler: 'Ungültig'}, 400);
    const e = await eintrag(db, env, url, id); if (!e) return h.antwort({fehler: 'Unbekannt'}, 404);
    const mel = (...a) => e.geraet ? [db.prepare(a[0]).bind(...a.slice(1))] : []; // Meldungen nur bei Einträgen mit Besitzer
    if (e.geraet && e.geraet === d.geraet) return h.antwort({fehler: 'Nicht auf eigene Einträge'}, 400);
    if (!(await grenze(db, 'soz:' + d.geraet, 60, 600000))) return h.antwort({fehler: 'Langsam, langsam!'}, 429);
    let text = null;
    if (weg === '/api/reaktion') {
      if (!REAKTIONEN.includes(d.was)) return h.antwort({fehler: 'Ungültig'}, 400);
      const da = await db.prepare('SELECT id FROM reaktion WHERE ereignis = ? AND was = ? AND geraet = ?').bind(id, d.was, d.geraet).first();
      if (da) await db.batch([db.prepare('DELETE FROM reaktion WHERE id = ?').bind(da.id), ...mel('DELETE FROM meldung WHERE an = ? AND ereignis = ? AND von = ?', e.geraet, id, d.geraet + d.was), standHoch(db)]);
      else { text = `${name} ${d.was} zu deinem ${ART_TXT[e.art] || 'Eintrag'} bei „${e.titel || e.spiel}“`;
        await db.batch([db.prepare('INSERT INTO reaktion (ereignis, was, geraet, name, zeit) VALUES (?, ?, ?, ?, ?)').bind(id, d.was, d.geraet, name, Date.now()),
          ...mel('INSERT INTO meldung (an, text, ereignis, von, zeit) VALUES (?, ?, ?, ?, ?)', e.geraet, text, id, d.geraet + d.was, Date.now()), standHoch(db)]); }
    } else {
      const nr = Math.round(+d.nr);
      if (nr === -1) await db.batch([db.prepare('DELETE FROM spruch WHERE ereignis = ? AND geraet = ?').bind(id, d.geraet), ...mel('DELETE FROM meldung WHERE an = ? AND ereignis = ? AND von = ?', e.geraet, id, d.geraet + 's'), standHoch(db)]);
      else { if (!(nr >= 0 && nr < SPRUECHE.length)) return h.antwort({fehler: 'Ungültig'}, 400); text = `${name}: „${SPRUECHE[nr]}“ (zu „${e.titel || e.spiel}“)`;
        await db.batch([db.prepare('INSERT INTO spruch (ereignis, nr, geraet, name, zeit) VALUES (?, ?, ?, ?, ?) ON CONFLICT(ereignis, geraet) DO UPDATE SET nr = excluded.nr, zeit = excluded.zeit').bind(id, nr, d.geraet, name, Date.now()),
          ...mel('DELETE FROM meldung WHERE an = ? AND ereignis = ? AND von = ?', e.geraet, id, d.geraet + 's'),
          ...mel('INSERT INTO meldung (an, text, ereignis, von, zeit) VALUES (?, ?, ?, ?, ?)', e.geraet, text, id, d.geraet + 's', Date.now()), standHoch(db)]); }
    }
    // Push an den Besitzer, höchstens eine in 10 Minuten
    if (text && e.geraet) { const job = (async () => { if (await grenze(db, 'sozpush:' + e.geraet, 1, 600000)) await h.pushAn(db, env, 'geraet', e.geraet, {titel: '🔔 Wos isch passiert', text, url: '/?fuerdi=1', tag: 'feed'}); })().catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
    // ab und zu aufräumen: Reaktionen, Sprüche und Meldungen älter als 60 Tage
    if (Math.random() < .02) { const alt = Date.now() - 60 * 86400000; await db.batch(['reaktion', 'spruch', 'meldung'].map(t => db.prepare(`DELETE FROM ${t} WHERE zeit < ?`).bind(alt))); }
    return h.antwort({ok: true});
  }
  return null;
}

// Betreiber: Neuigkeiten anlegen, ändern, löschen
export async function newsAdmin(request, env, a, json) {
  const db = env.DB; await socialTabellen(db);
  if (request.method === 'GET' && a === 'news') return json({liste: (await db.prepare('SELECT id, titel, text, spiel, zeit FROM news ORDER BY id DESC LIMIT 100').all()).results});
  if (request.method === 'POST' && (a === 'news' || a === 'news_weg')) {
    let d; try { d = await request.json(); } catch (e) { return json({fehler: 'Kein JSON'}, 400); }
    if (a === 'news_weg') { await db.batch([db.prepare('DELETE FROM news WHERE id = ?').bind(+d.id || 0), standHoch(db)]); return json({ok: true}); }
    const titel = String(d.titel || '').replace(/[<>]/g, '').trim().slice(0, 80), text = String(d.text || '').replace(/[<>]/g, '').trim().slice(0, 1200), spiel = /^[a-z0-9]{1,20}$/.test(d.spiel || '') ? d.spiel : null;
    if (!titel) return json({fehler: 'Titel fehlt'}, 400);
    if (+d.id) await db.batch([db.prepare('UPDATE news SET titel = ?, text = ?, spiel = ? WHERE id = ?').bind(titel, text, spiel, +d.id), standHoch(db)]);
    else await db.batch([db.prepare('INSERT INTO news (titel, text, spiel, zeit) VALUES (?, ?, ?, ?)').bind(titel, text, spiel, Date.now()), standHoch(db)]);
    return json({ok: true});
  }
  return null;
}
