// 🍺 Stammtisch (aus Loidl Park übernommen, 01.01.2027): Spiele zum Handy-Weitergeben, die Tabelle gilt fürs ganze Dorf.
// POST /api/stammtisch {spiel, leit: [Namen], sieger: Name | '', remis: 0|1, pid, geraet, name}  → {ok, dopplt?}
//      2 bis 8 Namen, keiner doppelt, Sieger muss mitspielen. Bot-Partien und Partien mit Gästen schickt der Client gar nicht.
//      pid = Partie-Kennung vom Handy: dieselbe pid zweimal (Doppeltippen, Nachschicken) wird ignoriert.
//      Jede neue Partie kommt als Ereignis (art 'stammtisch') in „Wos isch los“ (social.js), mit Reaktionen wie die anderen Einträge.
// GET  /api/stammtisch → {tabelln: [{name, siege, partien, pro: {vier: [siege, partien], …}}], letzte: [{id, spiel, leit, sieger, remis, zeit}]}
//      letzte = die neuesten 20 Partien. Gemerkt pro Worker nach MAX(id): solange nichts dazukommt, liest ein Aufruf bloß 1 Zeile.
// Nicht in der Tabelle punkte: nichts davon landet in Bestenliste, Abzeichen, Thron oder Chronik-Sternen.
export const ST_SPIELE = {vier: 'Vier in a Reih', schiffe: 'Schiffe versenka', maexle: 'Mäxle', schocken: 'Schocken', wuerfln: 'Wirtshaus-Würfla', muehle: 'Mühle', kaestchen: 'Käsekästchen'};
const SCHEMA = 'CREATE TABLE IF NOT EXISTS stammtisch (id INTEGER PRIMARY KEY AUTOINCREMENT, spiel TEXT NOT NULL, leit TEXT NOT NULL, sieger TEXT, remis INTEGER NOT NULL DEFAULT 0, zeit INTEGER NOT NULL, pid TEXT UNIQUE, geraet TEXT)';

let bereit = false;
async function tabelle(db) { if (bereit) return; await db.prepare(SCHEMA).run(); bereit = true; }

const gleich = (a, b) => String(a).toLocaleLowerCase('de-DE') === String(b).toLocaleLowerCase('de-DE');
export const aufzaehl = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1];

// prüft ein Ergebnis, gibt die gesäuberte Fassung zurück oder {fehler}
export function stPruef(b, nameSauber) {
  if (!b || typeof b !== 'object') return {fehler: 'Ungültige Daten.'};
  if (!ST_SPIELE[b.spiel]) return {fehler: 'Des Spiel gibt’s ned.'};
  const pid = String(b.pid || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (pid.length < 8) return {fehler: 'Partie-Kennung fehlt.'};
  if (!Array.isArray(b.leit) || b.leit.length < 2 || b.leit.length > 8) return {fehler: 'Zwoi bis acht Leit.'};
  const leit = b.leit.map(nameSauber);
  if (leit.some(n => !n || n === '?')) return {fehler: 'Ungültiger Name.'};
  if (leit.some((n, i) => leit.findIndex(m => gleich(m, n)) !== i)) return {fehler: 'Oiner isch doppelt.'};
  const remis = b.remis ? 1 : 0;
  const sieger = remis ? '' : leit.find(n => gleich(n, nameSauber(b.sieger) || '')) || '';
  if (!remis && !sieger) return {fehler: 'Dr Sieger spielt ja gar ned mit.'};
  return {spiel: b.spiel, leit, sieger, remis, pid};
}

let gmerkt = null; // {m, antwort}
async function lesen(db) {
  const m = (await db.prepare('SELECT MAX(id) AS m FROM stammtisch').first('m')) || 0;
  if (gmerkt && gmerkt.m === m) return gmerkt.antwort;
  const t = {}, letzte = [];
  const rows = (await db.prepare('SELECT id, spiel, leit, sieger, remis, zeit FROM stammtisch ORDER BY id').all()).results || [];
  for (const r of rows) {
    let leit = []; try { leit = JSON.parse(r.leit); } catch (e) {}
    for (const n of leit) {
      const k = n.toLocaleLowerCase('de-DE'), p = t[k] || (t[k] = {name: n, siege: 0, partien: 0, pro: {}});
      const s = p.pro[r.spiel] || (p.pro[r.spiel] = [0, 0]);
      p.partien++; s[1]++;
      if (!r.remis && gleich(r.sieger, n)) { p.siege++; s[0]++; }
    }
    letzte.push({id: r.id, spiel: r.spiel, leit, sieger: r.sieger || '', remis: r.remis, zeit: r.zeit});
  }
  const tabelln = Object.values(t).sort((a, b) => b.siege - a.siege || a.partien - b.partien || a.name.localeCompare(b.name, 'de'));
  const antwort = {tabelln, letzte: letzte.slice(-20).reverse()};
  gmerkt = {m, antwort};
  return antwort;
}

export async function stammtisch(request, env, ctx, weg, h) { // h = {antwort, geraetOk, nameSauber, ereignisse}
  if (weg !== '/api/stammtisch') return null;
  const db = env.DB; await tabelle(db);
  if (request.method === 'GET') return h.antwort(await lesen(db));
  if (request.method !== 'POST') return null;
  if ((+request.headers.get('content-length') || 0) > 4000) return h.antwort({fehler: 'Z’groß.'}, 413);
  let b; try { b = await request.json(); } catch (e) { return h.antwort({fehler: 'Kein JSON'}, 400); }
  if (!h.geraetOk(b && b.geraet)) return h.antwort({fehler: 'Ungültig'}, 400);
  const p = stPruef(b, h.nameSauber);
  if (p.fehler) return h.antwort(p, 400);
  const jetzt = Date.now(), wer = 'stammtisch:' + b.geraet;
  const n = await db.prepare('SELECT COUNT(*) AS n FROM anfragen WHERE wer = ? AND zeit > ?').bind(wer, jetzt - 600000).first('n');
  if (n >= 40) return h.antwort({fehler: 'Langsam, langsam!'}, 429);
  const r = await db.prepare('INSERT OR IGNORE INTO stammtisch (spiel, leit, sieger, remis, zeit, pid, geraet) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(p.spiel, JSON.stringify(p.leit), p.sieger, p.remis, jetzt, p.pid, b.geraet).run();
  const neu = !!(r.meta && r.meta.changes);
  if (neu) {
    await db.prepare('INSERT INTO anfragen (wer, zeit) VALUES (?, ?)').bind(wer, jetzt).run();
    const vorn = p.remis ? p.leit[0] : p.sieger, rest = p.leit.filter(x => x !== vorn);
    await h.ereignisse(db, [{art: 'stammtisch', spiel: 'stammtisch', titel: ST_SPIELE[p.spiel], name: vorn, geraet: b.geraet, ueber: aufzaehl(rest), wert: p.remis ? 'remis' : ''}]).catch(() => {});
  }
  return h.antwort({ok: true, dopplt: !neu});
}
