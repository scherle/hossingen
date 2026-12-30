// 🎆 Silvester 2026 / Neujahr 2027 (nur 31.12.2026 bis 1.1.2027 deutscher Zeit, danach ruht alles von selbst)
// GET /api/silvester           {jetzt (Server-Uhr, ms), liste: die ersten 10 Hossinger im neuen Jahr}   für Countdown-Abgleich und Karte
// neujahrRunde()               aus POST /api/score: wer ab 1.1.2027 0:00 eine Runde beendet, kommt in die Liste (höchstens 10)
// silvesterPush()              31.12. um 23:55: Push an alle Abos (Cron im Worker; zur Sicherheit auch beim ersten /api/neu danach)
import {pushSenden} from './push.js';
export const NEU = Date.UTC(2026, 11, 31, 23);          // 1.1.2027, 0:00 Europe/Berlin
const AB = Date.UTC(2026, 11, 30, 23), BIS = Date.UTC(2027, 0, 1, 23); // 31.12. 0:00 bis 2.1. 0:00 Europe/Berlin
const PUSH_AB = NEU - 5 * 60000, PUSH_BIS = NEU - 30000;
let bereit = false, merk = null, voll = false;
async function tabelle(db) {
  if (bereit) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS neujahr (geraet TEXT PRIMARY KEY, name TEXT NOT NULL, spiel TEXT NOT NULL, titel TEXT, zeit INTEGER NOT NULL)').run();
  bereit = true;
}
async function liste(db) {
  const jetzt = Date.now(); if (jetzt < NEU) return [];
  if (merk && jetzt - merk.t < 20000) return merk.l;
  await tabelle(db);
  const {results} = await db.prepare('SELECT name, substr(geraet, -8) AS g, spiel, titel, zeit FROM neujahr ORDER BY zeit, rowid LIMIT 10').all();
  merk = {t: jetzt, l: results}; if (results.length >= 10) voll = true; return results;
}
export async function silvesterApi(db, antwort) {
  const jetzt = Date.now(), l = jetzt >= AB && jetzt < BIS + 864e5 ? await liste(db).catch(() => []) : [];
  return antwort({jetzt, neu: NEU, liste: l});
}
// gibt Ereignisse für den Feed zurück (nur für den Allerersten)
export async function neujahrRunde(db, r) {
  const jetzt = Date.now(); if (jetzt < NEU || jetzt >= BIS || voll) return [];
  await tabelle(db);
  const ins = await db.prepare('INSERT OR IGNORE INTO neujahr (geraet, name, spiel, titel, zeit) SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM neujahr) < 10')
    .bind(r.geraet, r.name, r.spiel, r.titel || '', jetzt).run();
  if (!ins.meta?.changes) { const n = await db.prepare('SELECT COUNT(*) AS n FROM neujahr').first('n'); if (n >= 10) voll = true; return []; }
  merk = null;
  const erst = await db.prepare('SELECT geraet FROM neujahr ORDER BY zeit, rowid LIMIT 1').first('geraet');
  return erst === r.geraet ? [{art: 'neujahr', spiel: r.spiel, titel: r.titel || '', name: r.name, geraet: r.geraet, wert: ''}] : [];
}
export async function silvesterPush(env, ctx) {
  const jetzt = Date.now(); if (!env.DB || jetzt < PUSH_AB || jetzt > PUSH_BIS) return; const db = env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS push_einmal (id TEXT PRIMARY KEY, zeit INTEGER NOT NULL)').run();
  const r = await db.prepare('INSERT OR IGNORE INTO push_einmal (id, zeit) VALUES (?, ?)').bind('silvester-2026', jetzt).run(); if (!r.meta?.changes) return;
  const job = (async () => { const {results} = await db.prepare('SELECT endpoint, p256dh, auth FROM push_abo').all();
    for (const a of results) { const st = await pushSenden(a, {titel: '🎆 Silvester in Hossingen', text: 'In 5 Minuta knallt’s in Hossingen – mach d’ App auf!', url: '/', tag: 'silvester'}, env).catch(() => 0);
      if (st === 404 || st === 410) await db.prepare('DELETE FROM push_abo WHERE endpoint = ?').bind(a.endpoint).run(); } })().catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
}
