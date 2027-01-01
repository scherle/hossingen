/* 🍺 Stammtisch wie in Loidl Park (dort public/js/stammtisch.js, 31.12.2026), auf Hossingen und Schwäbisch angepasst (01.01.2027).
   Spiele zum Handy-Weitergeben, direkt gegeneinander, Zug um Zug: Vier in a Reih, Schiffe versenka, Mäxle, Schocken,
   Wirtshaus-Würfla, Mühle, Käsekästchen (Module js/st-*.js, Würfel js/st-wuerfel.js, Aussehen css/stammtisch.css).
   Übersicht, Aufstellung und Sieger stehen in einem Blatt über der Startseite (✕ und Runterziehen schließen es, die Startseite
   bleibt an derselben Stelle). Die Partie selbst läuft in einer eigenen Vollbild-Ebene (#stSpiel) mit ✕ = „Partie abbrecha?“.
   Tabelle fürs ganze Dorf: stammtisch.js (Server, D1). Bot-Partien und Partien mit Gästen zählen nicht.
   Hossinger = Namen, die im Dorf schon bekannt sind (du selbst, zuletzt aktive, Bestenlisten, Wos isch los, Stammtisch-Tabelle);
   frei eingetippte, unbekannte Namen spielen als Gast mit. Offline gespielt: Ergebnis wartet in hossingen-st-offen.
   Nichts davon geht in Bestenliste, Abzeichen, Thron oder Chronik-Sterne.
   Braucht aus index.html: overlay, sheetWunsch, menu, hsIch, pbUrl, apiOk, geraetId, initAudio, sfx, sfxLade, tone, window.HsTon, Frag.
   Spiel-Module: { id, name, e, start(el, ctx), stop() } mit ctx = { leit, bot, beginnt, dran(i, txt), weiter(i, cb), fertig(sieger|null, liste?), kopf(n, cls), ton }. */
var Stammtisch = (function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function get(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function gleich(a, b) { return String(a || '').trim().toLocaleLowerCase('de-DE') === String(b || '').trim().toLocaleLowerCase('de-DE'); }
  function ich() { try { return (window.hsIch && hsIch()) || ''; } catch (e) { return ''; } }

  var BOT = '🤖 Bot';
  var SPIELE = [
    { id: 'vier', m: 'StVier', n: 'Vier in a Reih', e: '🔴', txt: 'Bierdeckel ins Kistle werfa. Wer zerscht vier in a Reih hot, gwinnt.', leit: '2 · oder gega Bot', min: 2, max: 2, bot: true },
    { id: 'schiffe', m: 'StSchiffe', n: 'Schiffe versenka', e: '🚤', txt: 'Boot im Dobelweiher verstecka, dann reihum schießa. Ned spicka!', leit: '2 · oder gega Bot', min: 2, max: 2, bot: true },
    { id: 'maexle', m: 'StMaexle', n: 'Mäxle', e: '🎲', txt: 'Heimlich underm Becher würfla, asaga, glauba oder aufdecka. Wer schwindlt, verliert en Bierdeckel.', leit: '2–8 Leit', min: 2, max: 8 },
    { id: 'schocken', m: 'StSchocken', n: 'Schocken', e: '🍺', txt: 'Drei Würfl, drei Würf. Dr Schlechtschte kriegt Deckel, wer am End die wenigschte hot, gwinnt.', leit: '2–8 Leit', min: 2, max: 8 },
    { id: 'wuerfln', m: 'StWuerfln', n: 'Wirtshaus-Würfla', e: '📝', txt: 'Fünf Würfl, drei Würf, 13 Zeila auf em Zettel. Die meischte Punkte gwinnet.', leit: '1–4 Leit', min: 1, max: 4 },
    { id: 'muehle', m: 'StMuehle', n: 'Mühle', e: '⚪', txt: 'Neun Stoi setza, dann zieha. Wer a Mühle baut, nimmt em andra en Stoi weg.', leit: '2 · oder gega Bot', min: 2, max: 2, bot: true },
    { id: 'kaestchen', m: 'StKaestchen', n: 'Käsekästchen', e: '✏️', txt: 'Reihum en Strich zieha. Wer a Kästle zuamacht, kriegt\'s und darf nomol.', leit: '2–4 · au mit Bot', min: 2, max: 4, bot: true, rbot: true },
    { id: 'werbini', n: 'Wer bin i?', e: '❓', txt: 'Handy an d\'Stirn, die andre erklärets.', bald: true }
  ];
  function spielInfo(id) { return SPIELE.filter(function (s) { return s.id === id; })[0]; }

  // ---- Ton: Geräusche aus bild/sfx über sfx() in index.html; was es in Hossingen nicht gibt, klingt ähnlich
  var TON_NAME = { kugel_klack: 'holzstoa', plopp: 'klick', bumms: 'aufprall', menge_jubel: 'jubel', menge_prost: 'klirren', klingel: 'glocke', kronkorken: 'klick', tuba_fail: 'aww', stift: 'bleistift' };
  var TOENE = ['holzstoa', 'klick', 'platsch', 'aufprall', 'jubel', 'klirren', 'glocke', 'aww', 'bleistift', 'becher_knall', 'becher_schuetteln', 'bierdeckel', 'wuerfel_rollen'];
  function piep(f, d, typ, f2, v) { try { tone(f, d, typ, f2, v); } catch (e) {} }
  function tusch() { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { piep(f, i === 3 ? .45 : .14, 'triangle', null, .09); }, i * 120); }); }
  var Ton = {
    play: function (n, v) {
      if (n === 'tusch') { tusch(); return true; }
      n = TON_NAME[n] || n;
      try { if (window.HsTon && HsTon.hat && HsTon.hat(n)) { sfx(n, v == null ? .8 : Math.min(1, v)); return true; } sfxLade(n); } catch (e) {}
      return false;
    },
    tap: function () { piep(660, .06, 'triangle', null, .05); },
    klack: function () { piep(190, .07, 'square', 110, .05); },
    plopp: function () { piep(560, .08, 'sine', 280, .08); },
    splash: function () { piep(400, .25, 'sawtooth', 80, .03); },
    bonk: function () { piep(150, .14, 'sawtooth', 75, .06); },
    win: function () { tusch(); },
    fail: function () { if (!Ton.play('aww', .7)) piep(300, .5, 'triangle', 150, .08); },
    unlock: function () { try { initAudio(); } catch (e) {} }
  };
  function vorladen() { try { initAudio(); TOENE.forEach(function (n) { sfxLade(n); }); } catch (e) {} if (window.StWuerfel) StWuerfel.vorlad(); }

  // ---- Leit: runde Köpfe mit Profilbild (pbUrl), sonst Anfangsbuchstabe auf einer Farbe
  var FARBE = ['#2f6b3a', '#a0522d', '#2d5f8a', '#8a5a00', '#7b3f8c', '#b03a2e', '#1f7a6d', '#5a6b1e'];
  function kopf(n, cls) {
    if (n === BOT) return '<span class="pa st-bot' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><span class="pa-e">🤖</span></span>';
    var h = 0, s = String(n || '?'); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    var u = ''; try { u = pbUrl(n) || ''; } catch (e) {}
    return '<span class="pa' + (cls ? ' ' + cls : '') + '" aria-hidden="true" style="--pa:' + FARBE[h % FARBE.length] + '"><span class="pa-b">' + esc(s.trim().slice(0, 1).toUpperCase() || '?') + '</span>' +
      (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  // Namen, die im Dorf bekannt sind: du, zuletzt aktive Hossinger, Bestenlisten, Wos isch los, Stammtisch-Tabelle
  function bekannte() {
    var l = [], dazu = function (n) { n = String(n || '').trim(); if (n && n !== '?' && n !== BOT && !l.some(function (x) { return gleich(x, n); })) l.push(n); };
    dazu(ich());
    try { (window.hsLeitAktiv ? hsLeitAktiv() : []).forEach(function (x) { dazu(x.n); }); } catch (e) {}
    try { (window.hsLeute ? hsLeute() : []).forEach(dazu); } catch (e) {}
    daten.tabelln.forEach(function (p) { dazu(p.name); });
    return l;
  }
  function inDorf(n) { return bekannte().some(function (x) { return gleich(x, n); }); }
  // Namen zum Antippen: du zuerst, dann wer zuletzt am Stammtisch war (auch Gäste), dann zuletzt aktive Hossinger
  function familie() {
    var l = [], dazu = function (n) { n = String(n || '').trim(); if (n && n !== BOT && !l.some(function (x) { return gleich(x, n); })) l.push(n); };
    dazu(ich());
    get('hossingen-st-leit', []).forEach(dazu);
    try { (window.hsLeitAktiv ? hsLeitAktiv() : []).forEach(function (x) { dazu(x.n); }); } catch (e) {}
    daten.tabelln.forEach(function (p) { dazu(p.name); });
    return l.slice(0, 18);
  }
  function merkLeit(leit) {
    var l = leit.filter(function (n) { return n !== BOT && !gleich(n, ich()); });
    get('hossingen-st-leit', []).forEach(function (n) { if (!l.some(function (x) { return gleich(x, n); })) l.push(n); });
    set('hossingen-st-leit', l.slice(0, 12));
  }

  // ---- Zustand
  var ansicht = '', wake = null;
  var cfg = load();   // { a, b, bot: null|'leicht'|'schwer', beginnt: 0|1, filter, runde: [], rb, rbot }
  var P = null;       // laufende Partie { spiel, G, leit, bot, beginnt, pid, aus }
  function load() {
    var d = get('hossingen-st', null) || {}, i = ich();
    return { a: d.a || i, b: d.b || '', bot: d.bot || null, beginnt: d.beginnt ? 1 : 0, filter: d.filter || 'alle',
      runde: Array.isArray(d.runde) ? d.runde.slice(0, 8) : (i ? [i] : []), rb: +d.rb || 0, rbot: d.rbot || null };
  }
  function save() { set('hossingen-st', cfg); }

  // ---- Server: Tabelle und letzte Partien
  var daten = get('hossingen-st-cache', null) || { tabelln: [], letzte: [] };
  function online() { try { return apiOk(); } catch (e) { return false; } }
  function laden() {
    nachschicka();
    if (!online()) return Promise.resolve(daten);
    return fetch('/api/stammtisch', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && Array.isArray(j.tabelln)) {
          daten = j; set('hossingen-st-cache', j);
          if (ansicht === 'uebersicht' && !P && $('stBody')) uebersicht(true);   // nie mitten in einer Partie neu zeichnen
        }
        return daten;
      }).catch(function () { return daten; });
  }
  var schickt = false;
  function nachschicka() {
    var l = get('hossingen-st-offen', []);
    if (!l.length || schickt || navigator.onLine === false || !online()) return;
    schickt = true;
    var e = l[0];
    fetch('/api/stammtisch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ geraet: geraetId(), name: ich() }, e)) })
      .then(function (r) {
        // 4xx = kaputt, nicht mehr probieren (außer 429: später); 5xx/offline = später nochmal
        if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429)) { set('hossingen-st-offen', get('hossingen-st-offen', []).filter(function (x) { return x.pid !== e.pid; })); schickt = false; if (r.ok) laden(); else nachschicka(); }
        else schickt = false;
      }).catch(function () { schickt = false; });
  }
  window.addEventListener('online', function () { setTimeout(nachschicka, 1500); });
  function merka(sieger) {
    if (!P || P.bot) return false;
    var leit = P.leit.slice();
    if (leit.length < 2 || !leit.every(inDorf)) return false;
    var e = { spiel: P.spiel, leit: leit, sieger: sieger == null ? '' : leit[sieger], remis: sieger == null ? 1 : 0, pid: P.pid };
    var l = get('hossingen-st-offen', []); if (!l.some(function (x) { return x.pid === e.pid; })) l.push(e);
    set('hossingen-st-offen', l);
    // gleich in die gemerkte Tabelle, damit's sofort passt (der Server bestätigt's später)
    leit.forEach(function (n) {
      var p = daten.tabelln.filter(function (x) { return gleich(x.name, n); })[0];
      if (!p) { p = { name: n, siege: 0, partien: 0, pro: {} }; daten.tabelln.push(p); }
      var s = p.pro[e.spiel] || (p.pro[e.spiel] = [0, 0]);
      p.partien++; s[1]++; if (e.sieger === n) { p.siege++; s[0]++; }
    });
    daten.letzte.unshift({ id: 0, spiel: e.spiel, leit: leit, sieger: e.sieger, remis: e.remis, zeit: Date.now() });
    set('hossingen-st-cache', daten);
    nachschicka();
    return true;
  }

  // ---- Blatt über der Startseite
  function zu() { stopPartie(); konfettiWeg(); ansicht = ''; try { HsTon.still(false); } catch (e) {} menu(); }
  function blatt() {
    if ($('stBody')) return $('stBody');
    sheetWunsch = Date.now();
    overlay('<div class="stm st-blatt" id="stBody"></div>', [{ t: 'Zruck', cls: 'versteckt', f: zu }]);
    var b = $('card').querySelector('.btns'); if (b) b.classList.add('st-btns');
    return $('stBody');
  }
  function render(html, wie) {
    var body = blatt(), card = $('card'), gleichA = wie && wie === ansicht, y = card ? card.scrollTop : 0;
    ansicht = wie || '';
    body.innerHTML = html;
    if (card) card.scrollTop = gleichA ? y : 0;
  }
  function chip(on, attr, txt) { return '<button type="button" class="chip' + (on ? ' on' : '') + '" ' + attr + '>' + txt + '</button>'; }
  function uhr(ms) {
    var d = new Date(ms), h = new Date(); h.setHours(0, 0, 0, 0);
    var t = new Date(d); t.setHours(0, 0, 0, 0);
    var diff = Math.round((h - t) / 864e5), z = d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
    return (diff === 0 ? 'heit' : diff === 1 ? 'geschtern' : d.getDate() + '.' + (d.getMonth() + 1) + '.') + ' ' + z;
  }
  function aufzaehl(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]; }
  function partieText(x, html) {
    var b = function (t) { return html ? '<b>' + esc(t) + '</b>' : t; }, si = spielInfo(x.spiel), sp = b(si ? si.n : x.spiel);
    if (x.remis) return aufzaehl(x.leit.map(b)) + ': Unentschieda bei ' + sp;
    var rest = x.leit.filter(function (n) { return n !== x.sieger; });
    return b(x.sieger) + ' hot ' + aufzaehl(rest.map(b)) + ' bei ' + sp + ' gschlaga';
  }
  function tabelleHtml() {
    var f = cfg.filter, l = daten.tabelln.map(function (p) {
      var w = f === 'alle' ? [p.siege, p.partien] : (p.pro[f] || [0, 0]);
      return { n: p.name, s: w[0], p: w[1] };
    }).filter(function (x) { return x.p; }).sort(function (a, b) { return b.s - a.s || a.p - b.p || a.n.localeCompare(b.n, 'de'); });
    var chips = '<div class="modes st-filter">' + chip(f === 'alle', 'data-f="alle"', 'Alle') + SPIELE.filter(function (s) { return !s.bald; }).map(function (s) { return chip(f === s.id, 'data-f="' + s.id + '"', s.e + ' ' + esc(s.n)); }).join('') + '</div>';
    if (!l.length) return chips + '<p class="pt-leer">No hot koiner gwonna. Wer fangt a?</p>';
    var max = Math.max(1, l[0].s);
    return chips + '<ol class="pt-stand st-tab">' + l.slice(0, 30).map(function (x, i) {
      return '<li><span class="pt-pl-nr">' + (i + 1) + '.</span>' + kopf(x.n) + '<span class="pt-stand-nm">' + esc(x.n) + '<i class="pt-balken"><i style="width:' + Math.round(100 * x.s / max) + '%"></i></i></span>' +
        '<span class="pt-stand-pt">' + x.s + '<small> / ' + x.p + '</small></span></li>';
    }).join('') + '</ol><p class="st-klein">Siege / Partien. Zählt, wenn bloß Hossinger mitspielet (mindeschtens zwoi).</p>';
  }

  // ---- 1. Übersicht
  function uebersicht(still) {
    stopPartie();
    try { HsTon.still(false); } catch (e) {}
    var html = '<h2 class="pt-h">🍺 Stammtisch</h2><p class="pt-sub">Gegeneinander spiela, oi Handy, reihum weitergeba.</p>' +
      '<div class="st-spiele">' + SPIELE.map(function (s) {
        return '<button type="button" class="st-sp' + (s.bald ? ' bald' : '') + '" data-sp="' + s.id + '"' + (s.bald ? ' disabled' : '') + '><span class="st-sp-e">' + s.e + '</span>' +
          '<span class="st-sp-t"><b>' + esc(s.n) + '</b><small>' + esc(s.txt) + '</small></span><span class="st-sp-l">' + (s.bald ? 'bald' : esc(s.leit)) + '</span></button>';
      }).join('') + '</div>' +
      '<h3 class="pt-h3">Stammtisch-Tabelle</h3><div id="stTab">' + tabelleHtml() + '</div>' +
      (daten.letzte.length ? '<h3 class="pt-h3">Letzte Partien</h3><ul class="st-letzte">' + daten.letzte.slice(0, 5).map(function (x) {
        return '<li><span>🍺 ' + partieText(x, true) + '</span><small>' + uhr(x.zeit) + '</small></li>';
      }).join('') + '</ul>' : '') +
      '<div class="row"><button type="button" class="btn ghost" id="stZruck">Zruck</button></div>';
    render(html, 'uebersicht');
    var body = $('stBody');
    body.querySelectorAll('[data-sp]').forEach(function (b) { b.addEventListener('click', function () { Ton.unlock(); Ton.tap(); platz = cfg.a && !cfg.b && !cfg.bot ? 'b' : 'a'; aufstellung(b.getAttribute('data-sp')); }); });
    body.querySelectorAll('[data-f]').forEach(function (b) { b.addEventListener('click', function () { Ton.tap(); cfg.filter = b.getAttribute('data-f'); save(); $('stTab').innerHTML = tabelleHtml(); uebersicht(true); }); });
    $('stZruck').addEventListener('click', function () { Ton.tap(); zu(); });
  }

  // ---- 2. Aufstellung (Duell: zwei Plätze)
  var platz = 'a';
  function eigenHtml() { return '<form class="b-own pt-own"><input maxlength="14" placeholder="Anderer Nama (Gascht)" aria-label="Anderer Nama" autocomplete="off" enterkeyhint="done"><button class="chip">Dazua</button></form>'; }
  function aufstellung(id) {
    var s = spielInfo(id); if (!s || s.bald) return;
    if (s.max > 2) return aufstellungRunde(id);
    if (cfg.a && gleich(cfg.a, cfg.b)) cfg.b = '';
    var fam = familie(), gegenBot = !!cfg.bot;
    if (cfg.a && !fam.some(function (x) { return gleich(x, cfg.a); })) fam.unshift(cfg.a);
    if (cfg.b && !fam.some(function (x) { return gleich(x, cfg.b); })) fam.push(cfg.b);
    var sitz = function (k, n) {
      var leer = !n, istBot = k === 'b' && gegenBot;
      return '<button type="button" class="st-sitz' + (platz === k ? ' on' : '') + '" data-platz="' + k + '">' + (istBot ? kopf(BOT, 'gross') : leer ? '<span class="pa st-leer gross"><span class="pa-e">?</span></span>' : kopf(n, 'gross')) +
        '<span class="st-sitz-n">' + (istBot ? 'Bot (' + (cfg.bot === 'schwer' ? 'Schwer' : 'Leicht') + ')' : leer ? 'Wer?' : esc(n)) + '</span>' +
        '<span class="st-sitz-f st-f' + (k === 'a' ? 1 : 2) + '"></span></button>';
    };
    var html = '<h2 class="pt-h">' + s.e + ' ' + esc(s.n) + '</h2><p class="pt-sub">' + esc(s.txt) + '</p>' +
      '<div class="st-sitze">' + sitz('a', cfg.a) + '<span class="st-gegen">gega</span>' + sitz('b', cfg.b) + '</div>' +
      '<div class="pt-opt"><span class="pt-lab">Gegner</span><div class="modes">' + chip(!gegenBot, 'data-bot=""', '🧑 Mensch') + chip(cfg.bot === 'leicht', 'data-bot="leicht"', '🤖 Leicht') + chip(cfg.bot === 'schwer', 'data-bot="schwer"', '🤖 Schwer') + '</div></div>' +
      (platz === 'b' && gegenBot ? '' : '<p class="st-wer">Tipp en Nama für ' + (platz === 'a' ? 'links' : 'rechts') + ':</p><div class="pt-names">' + fam.map(function (n) {
        var vergebn = gleich(platz === 'a' ? cfg.b : cfg.a, n) && !gegenBot;
        return chip(gleich(platz === 'a' ? cfg.a : cfg.b, n), 'data-n="' + esc(n) + '"' + (vergebn ? ' disabled' : ''), esc(n));
      }).join('') + '</div>' + eigenHtml()) +
      '<p class="pt-hint" id="stHint">' + hinweis() + '</p>' +
      '<div class="row"><button type="button" class="btn ghost" id="stZruck">Zruck</button><button type="button" class="btn" id="stGo"' + (bereit() ? '' : ' disabled') + '>Los goht\'s!</button></div>';
    render(html, 'auf-' + id);
    var body = $('stBody');
    body.querySelectorAll('[data-platz]').forEach(function (b) { b.addEventListener('click', function () { Ton.tap(); platz = b.getAttribute('data-platz'); aufstellung(id); }); });
    body.querySelectorAll('[data-bot]').forEach(function (b) { b.addEventListener('click', function () { Ton.tap(); cfg.bot = b.getAttribute('data-bot') || null; if (cfg.bot && platz === 'b') platz = 'a'; save(); aufstellung(id); }); });
    body.querySelectorAll('[data-n]').forEach(function (b) { b.addEventListener('click', function () { waehl(b.getAttribute('data-n'), id); }); });
    var f = body.querySelector('.pt-own');
    if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = this.querySelector('input').value.trim().replace(/\s+/g, ' ').slice(0, 14); if (v) waehl(v, id); });
    $('stZruck').addEventListener('click', function () { Ton.tap(); uebersicht(); });
    $('stGo').addEventListener('click', function () { if (bereit()) { Ton.unlock(); Ton.tap(); starte(id, null); } });
  }
  // ---- 2b. Aufstellung für Runden-Spiele: Name antippen = dazu/weg, Reihenfolge = Sitzordnung
  function aufstellungRunde(id) {
    var s = spielInfo(id), fam = familie();
    var r = cfg.runde.filter(function (n, i, l) { return n && l.findIndex(function (x) { return gleich(x, n); }) === i; });
    var mitBot = !!(s.rbot && cfg.rbot), maxM = s.max - (mitBot ? 1 : 0);   // ein Bot nimmt einen Sitz weg
    if (r.length > maxM) r = r.slice(0, maxM);
    cfg.runde = r;
    r.forEach(function (n) { if (!fam.some(function (x) { return gleich(x, n); })) fam.push(n); });
    var alle = r.length + (mitBot ? 1 : 0);
    var sitze = r.map(function (n, i) {
      return '<button type="button" class="st-rs st-f' + (i + 1) + '" data-weg="' + i + '" aria-label="' + esc(n) + ' weg">' + kopf(n) + '<span class="st-rs-n">' + esc(n) + '</span><span class="st-rs-x">×</span><span class="st-rs-nr">' + (i + 1) + '</span></button>';
    }).join('') + (mitBot ? '<span class="st-rs st-f' + (r.length + 1) + '">' + kopf(BOT) + '<span class="st-rs-n">Bot (' + (cfg.rbot === 'schwer' ? 'Schwer' : 'Leicht') + ')</span><span class="st-rs-nr">' + (r.length + 1) + '</span></span>' : '') +
      (alle < s.max ? '<span class="st-rs leer"><span class="pa st-leer"><span class="pa-e">+</span></span><span class="st-rs-n">' + (alle < s.min ? 'Wer no?' : 'No wer?') + '</span></span>' : '');
    var html = '<h2 class="pt-h">' + s.e + ' ' + esc(s.n) + '</h2><p class="pt-sub">' + esc(s.txt) + '</p>' +
      '<div class="st-runde">' + sitze + '</div>' +
      (s.rbot ? '<div class="pt-opt"><span class="pt-lab">Bot dazua?</span><div class="modes">' + chip(!mitBot, 'data-rbot=""', '🧑 Ohne') + chip(cfg.rbot === 'leicht', 'data-rbot="leicht"', '🤖 Leicht') + chip(cfg.rbot === 'schwer', 'data-rbot="schwer"', '🤖 Schwer') + '</div></div>' : '') +
      (r.length > 1 ? '<div class="st-misch"><button type="button" class="chip" id="stMisch">🔀 Sitzordnung mischa</button></div>' : '') +
      '<p class="st-wer">Wer spielt mit? (' + (s.min === s.max ? s.min : s.min + '–' + s.max) + ' Leit, Reihafolg = Sitzordnung)</p><div class="pt-names">' + fam.map(function (n) {
        var drin = r.some(function (x) { return gleich(x, n); });
        return chip(drin, 'data-n="' + esc(n) + '"' + (!drin && r.length >= maxM ? ' disabled' : ''), esc(n));
      }).join('') + '</div>' +
      (r.length < maxM ? eigenHtml() : '') +
      '<p class="pt-hint" id="stHint">' + hinweisRunde(s) + '</p>' +
      '<div class="row"><button type="button" class="btn ghost" id="stZruck">Zruck</button><button type="button" class="btn" id="stGo"' + (alle >= s.min ? '' : ' disabled') + '>Los goht\'s!</button></div>';
    render(html, 'auf-' + id);
    var body = $('stBody');
    body.querySelectorAll('[data-rbot]').forEach(function (b) { b.addEventListener('click', function () { Ton.tap(); cfg.rbot = b.getAttribute('data-rbot') || null; save(); aufstellungRunde(id); }); });
    body.querySelectorAll('[data-weg]').forEach(function (b) { b.addEventListener('click', function () { Ton.tap(); cfg.runde.splice(+b.getAttribute('data-weg'), 1); save(); aufstellungRunde(id); }); });
    body.querySelectorAll('[data-n]').forEach(function (b) { b.addEventListener('click', function () { rundeWaehl(b.getAttribute('data-n'), id); }); });
    var f = body.querySelector('.pt-own');
    if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = this.querySelector('input').value.trim().replace(/\s+/g, ' ').slice(0, 14); if (v) rundeWaehl(v, id); });
    var m = $('stMisch');
    if (m) m.addEventListener('click', function () { Ton.tap(); var l = cfg.runde; for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } save(); aufstellungRunde(id); });
    $('stZruck').addEventListener('click', function () { Ton.tap(); uebersicht(); });
    $('stGo').addEventListener('click', function () { if (alle >= s.min) { Ton.unlock(); Ton.tap(); starte(id, null); } });
  }
  function rundeWaehl(n, id) {
    Ton.unlock(); Ton.tap();
    var s = spielInfo(id), i = cfg.runde.findIndex(function (x) { return gleich(x, n); });
    if (i >= 0) cfg.runde.splice(i, 1);
    else if (cfg.runde.length < s.max - (s.rbot && cfg.rbot ? 1 : 0)) cfg.runde.push(n);
    save(); aufstellungRunde(id);
  }
  function hinweisRunde(s) {
    var r = cfg.runde;
    if (s.rbot && cfg.rbot) return r.length + 1 < s.min ? 'Wer spielt gega da Bot?' : 'Mit em Bot zählt\'s ned für d\'Tabelle.';
    if (r.length < s.min) return s.min === 1 ? 'Wer spielt?' : 'Mindeschtens ' + s.min + ' Leit.';
    if (r.length < 2) return 'Alloi spiela goht, zählt aber ned für d\'Tabelle.';
    if (!r.every(inDorf)) return 'Mit em Gascht zählt\'s ned für d\'Tabelle.';
    return 'Zählt für d\'Stammtisch-Tabelle.';
  }
  function bereit() { return !!cfg.a && (cfg.bot || (cfg.b && !gleich(cfg.a, cfg.b))); }
  function hinweis() {
    if (!cfg.a) return 'Wer spielt links?';
    if (!cfg.bot && !cfg.b) return 'Und wer spielt rechts dagega?';
    if (cfg.bot) return 'Gega da Bot zählt\'s ned für d\'Tabelle.';
    if (!inDorf(cfg.a) || !inDorf(cfg.b)) return 'Mit em Gascht zählt\'s ned für d\'Tabelle.';
    return 'Zählt für d\'Stammtisch-Tabelle.';
  }
  function waehl(n, id) {
    Ton.unlock(); Ton.tap();
    var ander = platz === 'a' ? cfg.b : cfg.a;
    if (!cfg.bot && ander && gleich(ander, n)) { var h = $('stHint'); if (h) { h.textContent = n + ' sitzt scho auf dr andra Seite.'; h.classList.add('warn'); } return; }
    cfg[platz] = n;
    if (platz === 'a' && !cfg.bot && !cfg.b) platz = 'b';
    save(); aufstellung(id);
  }

  // ---- 3. Partie in der Vollbild-Ebene
  function ebene() {
    if ($('stSpiel')) return;
    var d = document.createElement('div');
    d.id = 'stSpiel'; d.className = 'stm st-spiel'; d.hidden = true;
    d.innerHTML = '<div class="st-obn"><div class="st-kopf" id="stKopf"></div><button type="button" id="stX" class="st-x" aria-label="Partie abbrecha">✕</button></div>' +
      '<div class="st-feld" id="stFeld"></div><div class="st-weiter" id="stWeiter" hidden></div>';
    document.body.appendChild(d);
    var k = document.createElement('div'); k.id = 'stKonfetti'; k.className = 'st-konfetti'; k.hidden = true; document.body.appendChild(k);
    $('stX').addEventListener('click', frag);
  }
  function pid() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  function starte(id, beginnt) {
    var s = spielInfo(id), G = s && window[s.m];
    if (!G || !G.start) return;
    ebene(); stopPartie(); konfettiWeg();
    var runde = s.max > 2, leit = runde ? cfg.runde.slice() : [cfg.a, cfg.bot ? BOT : cfg.b], bot = runde ? null : cfg.bot;
    if (runde && s.rbot && cfg.rbot) { leit = leit.slice(0, s.max - 1).concat([BOT]); bot = cfg.rbot; }
    if (beginnt == null) {   // abwechselnd bzw. reihum
      if (runde) { beginnt = cfg.rb % leit.length; cfg.rb = (beginnt + 1) % leit.length; }
      else { beginnt = cfg.beginnt; cfg.beginnt = 1 - cfg.beginnt; }
      save();
    }
    merkLeit(leit);
    P = { spiel: id, G: G, leit: leit, bot: bot, beginnt: beginnt, pid: pid(), aus: false };
    ansicht = 'partie';
    var sp = $('stSpiel'); sp.hidden = false; document.body.classList.add('st-an');
    $('stKopf').innerHTML = ''; $('stWeiter').hidden = true; $('stWeiter').innerHTML = '';
    try { HsTon.still(true); } catch (e) {}
    vorladen();
    wach(true);
    var meins = P;
    var ctx = {
      leit: leit, bot: bot, beginnt: beginnt, kopf: kopf, ton: Ton,
      dran: function (i, txt) { if (P !== meins) return; $('stKopf').innerHTML = kopf(leit[i]) + '<span class="st-dran st-f' + (i + 1) + '">' + (txt || ('Jetzt isch <b>' + esc(leit[i]) + '</b> dra')) + '</span>'; },
      weiter: function (i, cb) { if (P === meins) weiter(i, cb); },
      fertig: function (sieger, liste) { if (P === meins && !P.aus) ende(sieger, liste); }
    };
    try { G.start($('stFeld'), ctx); } catch (e) { console.error(e); uebersicht(); }
  }
  // Weitergeben-Blatt: deckt alles zu, bis der Richtige „I bin's“ drückt
  function weiter(i, cb) {
    var n = P.leit[i], ander = P.leit.length === 2 ? P.leit[1 - i] + ', guck' : 'Die andre guckat';
    var b = $('stWeiter');
    b.innerHTML = '<div class="st-w-in">' + kopf(n, 'riesig') + '<p class="st-w-t">📱 Handy an <b>' + esc(n) + '</b></p>' +
      '<p class="st-w-s">' + esc(ander) + ' weg! 🙈</p><button type="button" class="btn big" id="stWJa">I bin\'s, ' + esc(n) + '</button></div>';
    b.hidden = false;
    Ton.play('klingel', .5);
    var meins = P;
    $('stWJa').addEventListener('click', function () { Ton.unlock(); Ton.tap(); b.hidden = true; b.innerHTML = ''; if (P === meins) cb(); });
  }
  var SPRUCH = {
    sieg: ['# hot\'s drauf! Prost mitanand!', 'Subber, #! Die Runde goht auf di.', '# isch dr Stammtisch-König!', 'Heilandsack, #, du bisch mir oiner!'],
    remis: ['Unentschieda! Prost mitanand!', 'Koiner gwinnt, koiner verliert. Nomol!'],
    bot: ['Dr Bot hot gwonna. Probier\'s nomol, #!', 'A Blechkischt isch er, aber gwonna hot er.']
  };
  function zufall(l) { return l[Math.floor(Math.random() * l.length)]; }
  function ende(sieger, liste) {
    P.aus = true;
    var s = spielInfo(P.spiel), istBot = sieger != null && P.leit[sieger] === BOT, n = sieger != null ? P.leit[sieger] : null;
    var gezaehlt = merka(sieger);
    setTimeout(function () {
      if (!P || !P.aus) return;
      $('stSpiel').hidden = true; document.body.classList.remove('st-an');
      try { HsTon.still(false); } catch (e) {}
      var txt = sieger == null ? zufall(SPRUCH.remis) : istBot ? zufall(SPRUCH.bot).replace('#', P.leit[0]) : zufall(SPRUCH.sieg).replace('#', n);
      var html = '<div class="pt-ende"><h2 class="pt-h pt-sieg">' + (sieger == null ? 'Unentschieda!' : esc(istBot ? 'Dr Bot' : n) + ' gwinnt!') + '</h2>' +
        '<div class="st-sieger">' + (sieger == null ? P.leit.slice(0, 4).map(function (x) { return kopf(x, 'gross'); }).join('') : '<span class="pt-krone">👑</span>' + kopf(n, 'riesig')) + '</div>' +
        '<p class="pt-blase">' + esc(txt) + '</p>' +
        (liste && liste.length ? '<ol class="st-liste">' + liste.map(function (x) { return '<li>' + kopf(x.n) + '<span>' + esc(x.n === BOT ? 'Dr Bot' : x.n) + '</span><b>' + esc(x.t) + '</b></li>'; }).join('') + '</ol>' : '') +
        '<p class="pt-hint">' + esc(s.n) + (gezaehlt ? ' · zählt für d\'Stammtisch-Tabelle' : P.bot ? ' · gega da Bot, zählt ned' : P.leit.length < 2 ? ' · alloi, zählt ned' : ' · mit em Gascht, zählt ned') + '</p>' +
        '<div class="row"><button type="button" class="btn ghost" id="stFertig">Fertig</button><button type="button" class="btn ghost" id="stAnders">Anders Spiel</button><button type="button" class="btn" id="stRevanche">⚔️ Revanche</button></div></div>';
      render(html, 'ende');
      if (sieger != null && !istBot) { konfetti(); Ton.play('tusch', 1); setTimeout(function () { Ton.play('menge_jubel', .8); }, 700); }
      else if (istBot) Ton.fail(); else Ton.play('menge_prost', .8) || Ton.win();
      var id = P.spiel, beg = (P.beginnt + 1) % P.leit.length;
      $('stRevanche').addEventListener('click', function () { Ton.tap(); konfettiWeg(); starte(id, beg); });
      $('stAnders').addEventListener('click', function () { Ton.tap(); konfettiWeg(); uebersicht(); });
      $('stFertig').addEventListener('click', function () { Ton.tap(); zu(); });
    }, 1600);
  }
  function stopPartie() {
    if (!P) return;
    P.aus = true;
    try { P.G.stop(); } catch (e) {}
    P = null;
    var w = $('stWeiter'); if (w) { w.hidden = true; w.innerHTML = ''; }
    if ($('stFeld')) $('stFeld').innerHTML = '';
    if ($('stKopf')) $('stKopf').innerHTML = '';
    if ($('stSpiel')) $('stSpiel').hidden = true;
    document.body.classList.remove('st-an');
    wach(false);
  }
  function frag() {
    Ton.tap();
    var f = window.Frag ? Frag.ja('Partie abbrecha?', { ja: 'Abbrecha', na: 'Weiterspiela', rot: true, klein: 'Abbrochene Partien zählet ned.' }) : Promise.resolve(true);
    f.then(function (ja) { if (ja) uebersicht(); });
  }
  // Bildschirm bleibt an (wie bei der Party in Loidl); nach dem Zurückkommen aus dem Hintergrund neu anfordern
  function wach(an) {
    try { if (wake) wake.release(); } catch (e) {} wake = null;
    if (!an) return;
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }).catch(function () {}); } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && P && !P.aus) wach(true); });

  function konfetti() {
    var k = $('stKonfetti'); if (!k) return;
    var f = ['#f2c14e', '#d2332f', '#7cc457', '#2d5f8a', '#fff6e2', '#1f4a32'], h = '';
    for (var i = 0; i < 50; i++) h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + f[i % f.length] + ';animation-delay:' + (Math.random() * 1.6).toFixed(2) + 's;animation-duration:' + (2.4 + Math.random() * 1.6).toFixed(2) + 's"></i>';
    k.innerHTML = h; k.hidden = false;
    setTimeout(konfettiWeg, 6000);
  }
  function konfettiWeg() { var k = $('stKonfetti'); if (k) { k.innerHTML = ''; k.hidden = true; } }

  if (!document.querySelector('link[href*="css/stammtisch.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/stammtisch.css?v=1'; document.head.appendChild(l); }

  return {
    oeffnen: function () { cfg = load(); ansicht = ''; konfettiWeg(); vorladen(); uebersicht(); laden(); },
    aktiv: function () { return !!(P && !P.aus); },
    offen: function () { return !!$('stBody') || !!(P && !P.aus); },
    laden: laden,
    daten: function () { return daten; },
    partieText: partieText,
    SPIELE: SPIELE,
    BOT: BOT,
    test: {
      set: function (o) { for (var k in o) cfg[k] = o[k]; save(); },
      starte: function (id, beginnt) { starte(id, beginnt == null ? 0 : beginnt); },
      partie: function () { return P; },
      inDorf: inDorf
    }
  };
})();
