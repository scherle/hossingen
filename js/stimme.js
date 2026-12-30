/* 🎙️ Deine Sätze (aus Loidl Park, js/aufnahme.js, auf Schwäbisch und ohne „Für Oma, Opa, Wakki“):
   Spieler nehmen vorgeschlagene Ausdrücke (js/stimmsaetze.js) mit ihrer Stimme auf: 🔴 Aufnehmen (bis 4 s, mit Pegel) → ▶️ Anhören · 🔁 Nomol · ✅ Schicka.
   Der Betreiber prüft im Admin (#sAuf), erst dann kommen sie ins Spiel: an den passenden Momenten (Jubel, Ärger, Start, Rekord, einzelne Spiele),
   zufällig unter den freigegebenen je Ausdruck, klein „🎙️ gsprochen von Name“. Der Ton-Schalter gilt, der Service Worker speichert sie (offline).
   Sprecher-Link /?sprecher=CODE: nur die Sätze des Links, bis 20 s je Satz (Tobi füllt die Lücken der Geschichte, siehe vorlesen() in index.html).
   Im Browser: Mono, Stille vorn und hinten grob weg, als WAV (22/16/11 kHz). Server: stimme.js. Nutzt aus index.html: api, apiOk, geraetId, playerName,
   overlay, sheetWunsch, pop, nameDa, menu und über window.HsStimme soundOn, ac, out, master, mode, playerName, die Spiele. */
var Stimme = (function () {
  'use strict';
  function H() { return window.HsStimme || {}; }
  var K_FREI = 'hossingen-stimmen', K_OK = 'hossingen-stimme-ok', NACHLAUF = 500;
  var ST = { '': ['offen', 'st-no'], neu: ['⏳ wartet auf Prüfung', 'st-neu'], ok: ['✓ im Spiel', 'st-drin'], nein: ['✕ abgelehnt, nomol?', 'st-nein'] };
  function $(id) { return document.getElementById(id); }
  function e(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (x) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (x) {} }
  function toast(t) { try { pop(t); } catch (x) {} }
  function online() { try { return apiOk(); } catch (x) { return false; } }
  function spielGibt(s) { try { return H().spielGibt(s); } catch (x) { return false; } }
  function gruppen() { return (window.STIMM_SAETZE || []).filter(function (g) { return !g.s || spielGibt(g.s); }); }
  function textVon(k) { var t = ''; (window.STIMM_SAETZE || []).forEach(function (g) { g.l.forEach(function (x) { if (x[0] === k) t = x[1]; }); }); return t; }

  // ---------- Freigegebene Aufnahmen: [[id, k, name]] ----------
  var frei = []; try { frei = JSON.parse(lsGet(K_FREI) || '[]') || []; } catch (x) { frei = []; }
  var freiT = 0;
  function tonUrl(id) { return '/api/stimme/ton?id=' + id + '&f=1'; }
  function holFrei(zwinga) {
    if (!online() || (!zwinga && Date.now() - freiT < 10 * 60000)) return Promise.resolve();
    freiT = Date.now();
    return fetch('/api/stimmen', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !Array.isArray(d.l)) return;
      frei = d.l; lsSet(K_FREI, JSON.stringify(frei)); vorladen();
    }).catch(function () {});
  }
  // offline nutzbar: einmal holen, der Service Worker legt sie in den Cache „hossingen-stimme“
  var vorGeladen = {};
  function vorladen() {
    var l = frei.filter(function (x) { return /^tobi/.test(x[1]); }).concat(frei.filter(function (x) { return !/^tobi/.test(x[1]); }).slice(0, 80)).filter(function (x) { return !vorGeladen[x[0]]; }), i = 0;
    (function weiter() { if (i >= l.length || !online()) return; var x = l[i++]; vorGeladen[x[0]] = 1;
      fetch(tonUrl(x[0])).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).catch(function () {}).then(function () { setTimeout(weiter, 300); }); })();
  }
  function tobi(t) { // neueste freigegebene Aufnahme eines Story-Satzes (tobiN), sonst ''
    var x = frei.filter(function (y) { return y[1] === 'tobi' + t; })[0]; return x ? tonUrl(x[0]) : '';
  }

  // ---------- Abspielen an den Momenten im Spiel ----------
  var puffer = {}, letzt = 0, spielt = false;
  function keys(m, s) {
    var k = {}; (window.STIMM_SAETZE || []).forEach(function (g) { if (g.m === m && (s ? g.s === s : !g.s)) g.l.forEach(function (x) { k[x[0]] = 1; }); }); return k;
  }
  function moment(m, s, o) {
    o = o || {};
    var h = H(); if (!h.soundOn || !h.ac || spielt) return false;
    var jetzt = Date.now(); if (jetzt - letzt < (o.abstand != null ? o.abstand : 6000)) return false;
    var ks = keys(m, s), je = {};
    frei.forEach(function (x) { if (ks[x[1]]) (je[x[1]] = je[x[1]] || []).push(x); });
    var ausdr = Object.keys(je); if (!ausdr.length) return false;
    if (Math.random() > (o.p != null ? o.p : 1)) return false;
    var l = je[ausdr[Math.floor(Math.random() * ausdr.length)]], x = l[Math.floor(Math.random() * l.length)];   // erst der Ausdruck, dann eine seiner Aufnahmen
    letzt = jetzt; spiel(x, jetzt); return true;
  }
  function spiel(x, t0) {
    spielt = true;
    var fertig = function () { spielt = false; };
    var los = function (buf) {
      var h = H(), ac = h.ac; if (!h.soundOn || !ac || Date.now() - t0 > 2500) return fertig();
      try {
        var s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = 1; s.connect(g).connect(h.out());
        s.onended = function () { fertig(); setTimeout(wegSchild, 900); }; s.start(); schild(x[2]);
      } catch (y) { fertig(); }
    };
    if (puffer[x[0]]) return los(puffer[x[0]]);
    fetch(tonUrl(x[0])).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (b) { return new Promise(function (ok, no) { var p = H().ac.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }); })
      .then(function (buf) { puffer[x[0]] = buf; los(buf); }).catch(fertig);
  }
  function schild(name) {
    var el = $('stmWer'); if (!el) { el = document.createElement('div'); el.id = 'stmWer'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
    el.textContent = '🎙️ gsprochen von ' + (name || 'jemand'); el.classList.add('an');
  }
  function wegSchild() { var el = $('stmWer'); if (el && !spielt) el.classList.remove('an'); }
  function sfxHaken(n) { if (n === 'jubel') moment('jubel', null, { p: 0.45 }); else if (n === 'aww') moment('aerger', null, { p: 0.45 }); }
  function rekord() { setTimeout(function () { moment('rekord', null, { abstand: 0 }); }, 700); }
  // Spielstart (Hossinger Leiter oder Dorfspiel): anfeuern
  var warMode = '';
  setInterval(function () {
    var m = H().mode || '';
    if ((m === 'mini' || m === 'play') && m !== warMode) setTimeout(function () { if (H().mode === m) moment('anfeuern', null, { p: 0.6, abstand: 0 }); }, 1200);
    warMode = m;
  }, 400);

  // ---------- Eigener Stand: k → {id, status} ----------
  var meine = {}, meineT = 0;
  function holMeine() {
    if (!online()) return Promise.resolve();
    return fetch('/api/stimme?meine=' + geraetId(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !Array.isArray(d.l)) return; var m = {}; d.l.forEach(function (x) { m[x[1]] = { id: x[0], status: x[2] }; }); meine = m; meineT = Date.now();
    }).catch(function () {});
  }
  function kurz() { // Untertitel für die Aktionskarte und das Menü
    var n = { ok: 0, neu: 0 }; Object.keys(meine).forEach(function (k) { var s = meine[k].status; if (n[s] != null) n[s]++; });
    return n.ok || n.neu ? [n.ok ? n.ok + ' im Spiel' : '', n.neu ? n.neu + ' wartet' + (n.neu > 1 ? 'a' : '') : ''].filter(Boolean).join(' · ') : 'Dei Stimm fürs Spiel aufnehma';
  }

  // ---------- Blatt: Liste der Sätze ----------
  // ctx: {art: 'spieler'|'sprecher', code, name, saetze: [{k, t}], max}
  var ctx = null, auf = {}, rec = null, spieltK = null, schickt = {};
  function stand(k) { return ctx.art === 'sprecher' ? (ctx.stand[k] || { id: 0, status: '' }) : (meine[k] || { id: 0, status: '' }); }
  function einverstanden() { return lsGet(K_OK) === '1'; }
  function knoepfe(k) {
    var a = auf[k], s = stand(k), sperr = einverstanden() ? '' : ' disabled';
    if (rec && rec.k === k) {
      return rec.bereit ? '<button type="button" class="btn stm-rec an" data-tu="rec" data-k="' + k + '">⏹️ Stopp <span class="stm-zeit" id="stmZeit">' + ctx.max + '</span></button><span class="stm-pegel" aria-hidden="true"><i id="stmPegel"></i></span>'
        : '<button type="button" class="btn stm-rec" disabled>🎙️ Moment …</button>';
    }
    if (a && a.wird) return '<button type="button" class="btn stm-rec" disabled>⏳ Moment …</button>';
    if (a && a.blob) {
      return '<button type="button" class="btn alt" data-tu="hoer" data-k="' + k + '">' + (spieltK === k ? '⏸️ Stopp' : '▶️ Anhören') + '</button>' +
        '<button type="button" class="btn alt" data-tu="rec" data-k="' + k + '">🔁 Nomol</button>' +
        '<button type="button" class="btn stm-schick" data-tu="schick" data-k="' + k + '"' + (schickt[k] ? ' disabled' : '') + '>' + (schickt[k] ? '⏳' : '✅ Schicka') + '</button>';
    }
    var q = s.id && s.status !== 'nein' ? '/api/stimme/ton?id=' + s.id + (s.status === 'ok' ? '&f=1' : ctx.art === 'sprecher' ? '&c=' + encodeURIComponent(ctx.code) : '&g=' + geraetId()) : '';
    return (q ? '<button type="button" class="btn alt" data-tu="hoer" data-k="' + k + '" data-q="' + e(q) + '">' + (spieltK === k ? '⏸️ Stopp' : '▶️ Anhören') + '</button>' : '') +
      '<button type="button" class="btn stm-rec' + (s.id && s.status !== 'nein' ? ' alt' : '') + '" data-tu="rec" data-k="' + k + '"' + sperr + '>🔴 ' + (s.id && s.status !== 'nein' ? 'Nomol' : 'Aufnehmen') + '</button>' +
      (s.id ? '<button type="button" class="btn alt stm-weg" data-tu="weg" data-k="' + k + '" aria-label="Aufnahme löschen">🗑️</button>' : '');
  }
  function item(k, t) {
    var sx = ST[stand(k).status] || ST[''];
    return '<li class="stm-satz ' + sx[1] + '" data-k="' + k + '"><div class="stm-kopf"><span class="stm-text">„' + e(t) + '“</span><span class="stm-st">' + sx[0] + '</span></div><div class="stm-knoepfe">' + knoepfe(k) + '</div></li>';
  }
  function hinweis() {
    if (einverstanden()) return '';
    return '<label class="stm-ok"><input type="checkbox" id="stmOk"><span>Dei Stimm kommt nach Prüfung ins Spiel und isch dann für alle hörbar. Du kannsch sie jederzeit wieder lösche.</span></label>';
  }
  var grpOffen = {};
  document.addEventListener('toggle', function (ev) { var d = ev.target; if (d && d.classList && d.classList.contains('stm-grp')) grpOffen[d.getAttribute('data-gi')] = d.open; }, true);
  function zeig() {
    var box = $('stmBox'); if (!box || !ctx) return;
    var h = hinweis();
    if (ctx.art === 'sprecher') {
      h += '<ul class="stm-liste">' + ctx.saetze.map(function (s) { return item(s.k, s.t); }).join('') + '</ul>';
    } else {
      gruppen().forEach(function (g, i) { var fertig = g.l.filter(function (x) { return stand(x[0]).status; }).length;   // Gruppen zum Aufklappen (Steffen, 30.12.2026)
        h += '<details class="stm-grp" data-gi="' + i + '"' + (grpOffen[i] ? ' open' : '') + '><summary class="stm-h3"><span>' + e(g.g) + '</span><small>' + fertig + '/' + g.l.length + '</small></summary><ul class="stm-liste">' + g.l.map(function (x) { return item(x[0], x[1]); }).join('') + '</ul></details>'; });
    }
    box.innerHTML = h;
    var c = $('stmOk'); if (c) c.addEventListener('change', function () { if (c.checked) { lsSet(K_OK, '1'); zeig(); } });
  }
  function zeile(k) {
    var box = $('stmBox'), li = box && box.querySelector('li[data-k="' + k + '"]'); if (!li) return;
    var t = ctx.art === 'sprecher' ? (ctx.saetze.filter(function (s) { return s.k === k; })[0] || {}).t : textVon(k);
    var n = document.createElement('div'); n.innerHTML = item(k, t); li.replaceWith(n.firstChild);
  }
  function klick(ev) {
    var b = ev.target.closest('button[data-tu]'); if (!b || !ctx) return;
    var tu = b.getAttribute('data-tu'), k = b.getAttribute('data-k');
    if (tu === 'rec') { if (rec && rec.k === k) stopp(); else starten(k); }
    else if (tu === 'hoer') hoern(k, b.getAttribute('data-q'));
    else if (tu === 'schick') schicka(k);
    else if (tu === 'weg') loesch(k);
  }
  function blatt(titel, unter, zurueck) {
    try { sheetWunsch = Date.now(); } catch (x) {}
    overlay('<h2>🎙️ ' + e(titel) + '</h2><p class="small stm-tipp">' + unter + '</p><div class="stm" id="stmBox"></div>', [{ t: 'Zruck', alt: 1, f: function () { aufraeumen(); zurueck(); } }]);
    var box = $('stmBox'); box.addEventListener('click', klick);
    zeig();
  }
  function aufraeumen() { stopp(true); hoerStopp(); warmAus(); Object.keys(auf).forEach(function (k) { if (auf[k] && auf[k].url) URL.revokeObjectURL(auf[k].url); }); auf = {}; }
  function oeffnen(zurueck) {
    zurueck = zurueck || function () { try { menu(); } catch (x) {} };
    if (!online()) { toast('Aufnehma goht bloß auf hossingen.com.'); return; }
    try { if (!nameDa(true) || !H().name) { toast('Sag zerscht, wer du bisch!'); return menu(); } } catch (x) {}
    ctx = { art: 'spieler', max: 4, ziel: 150 * 1024, stand: {} };
    blatt('Deine Sätze', 'Nimm an Spruch mit deiner Stimm auf. Ruhig reda, Handy a Handbreit vorm Mund, ruhig übertrieba. Nach dr Prüfung hört ihn jeder im Spiel, wenn’s passt.', zurueck);
    holMeine().then(function () { if (ctx && ctx.art === 'spieler') zeig(); });
  }
  function sprecher(code) {
    if (!online()) return;
    fetch('/api/sprecher?code=' + encodeURIComponent(code), { cache: 'no-store' }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (d) {
      if (!d || !Array.isArray(d.saetze)) { toast(d && d.fehler ? d.fehler : 'Der Link gilt nimmer.'); return; }
      var st = {}; d.saetze.forEach(function (s) { if (s.id) st[s.k] = { id: s.id, status: s.status }; });
      ctx = { art: 'sprecher', code: code, name: d.name, saetze: d.saetze.map(function (s) { return { k: s.k, t: s.t }; }), stand: st, max: 20, ziel: 900 * 1024 };
      blatt('Sätze für Hossingen', 'Servus ' + e(d.name) + '! Nimm jeden Satz auf (bis 20 Sekunda), hör nei und schick ihn ab. Nach dr Prüfung kommt er ins Spiel. Ruhig und deutlich reda, am beschta in am stilla Raum.', function () { try { history.replaceState(null, '', location.pathname); } catch (x) {} menu(); });
    }).catch(function () { toast('Grad koi Netz. Probier’s glei nomol.'); });
  }

  // ---------- Aufnehmen (wie Loidl Park, mit Vorlauf und Pegel) ----------
  function mimeWahl() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var l = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (var i = 0; i < l.length; i++) if (MediaRecorder.isTypeSupported(l[i])) return l[i];
    return '';
  }
  var actx = null;
  function rctx() { if (!actx) { var C = window.AudioContext || window.webkitAudioContext; if (C) try { actx = new C(); } catch (x) {} } return actx; }
  // Vorlauf: nach der ersten Aufnahme bleibt das Mikro offen, solange das Blatt offen ist (nichts wird gespeichert), ein Ringpuffer hält die letzte Sekunde
  var warm = null, VORLAUF = 1.0;
  function warmAn(stream) {
    if (warm && warm.stream === stream) return;
    warmAus(true);
    warm = { stream: stream, ring: null, pos: 0, voll: false };
    var c = rctx(); if (!c || !c.createScriptProcessor) return;
    try {
      if (c.state === 'suspended' && c.resume) c.resume();
      var src = c.createMediaStreamSource(stream), sp = c.createScriptProcessor(4096, 1, 1), stumm = c.createGain(), an = c.createAnalyser();
      stumm.gain.value = 0; an.fftSize = 512; warm.an = an; warm.ring = new Float32Array(Math.round(c.sampleRate * VORLAUF)); warm.sr = c.sampleRate;
      sp.onaudioprocess = function (ev) {
        var d = ev.inputBuffer.getChannelData(0), R = warm && warm.ring; if (!R) return;
        for (var i = 0; i < d.length; i++) { R[warm.pos++] = d[i]; if (warm.pos >= R.length) { warm.pos = 0; warm.voll = true; } }
      };
      src.connect(an); src.connect(sp); sp.connect(stumm); stumm.connect(c.destination);
      warm.knoten = [src, sp, stumm, an];
    } catch (x) { warm.ring = null; }
  }
  function sfxMik(an) { try { if (window.Sfx && Sfx.mik) Sfx.mik(an); } catch (x) {} }
  function mikGsperrt() { try { return localStorage.getItem('hossingen-mik-aus') === '1'; } catch (x) { return false; } }
  function warmAus(bleibt) {
    if (!warm) return;
    (warm.knoten || []).forEach(function (n) { try { n.disconnect(); } catch (x) {} });
    if (warm.stream) warm.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (x) {} });
    warm = null;
    if (!bleibt) sfxMik(false);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && !rec) warmAus(); });
  function vorlauf() {
    if (!warm || !warm.ring || !warm.voll) return null;
    var R = warm.ring, o = new Float32Array(R.length);
    o.set(R.subarray(warm.pos)); o.set(R.subarray(0, warm.pos), R.length - warm.pos);
    return { pcm: o, sr: warm.sr };
  }
  function pegel(r) { // Pegelanzeige während der Aufnahme
    var d = new Float32Array(512);
    (function tick() {
      if (rec !== r) return;
      var el = $('stmPegel'), an = warm && warm.an;
      if (el && an) { an.getFloatTimeDomainData(d); var s = 0; for (var i = 0; i < d.length; i++) s += d[i] * d[i]; el.style.width = Math.min(100, Math.sqrt(s / d.length) * 450) + '%'; }
      requestAnimationFrame(tick);
    })();
  }
  var musik = null;
  function ducken(an) { try { var master = H().master, ac = H().ac, soundOn = H().soundOn; if (!master || !ac) return; if (an) { if (musik === null) musik = master.gain.value; master.gain.setTargetAtTime(0, ac.currentTime, .05); } else if (musik !== null) { master.gain.setTargetAtTime(soundOn ? musik : 0, ac.currentTime, .2); musik = null; } } catch (x) {} }
  function starten(k) {
    if (!einverstanden()) { toast('Erst des Häkle setza.'); return; }
    if (rec) stopp(true);
    hoerStopp();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast('Des Handy ko do leider ned aufnehma.'); return; }
    if (mikGsperrt()) { toast('🎙️ S Mikrofon isch aus. Eischalta: dei Kopf oba rechts → Mikrofon.'); return; }
    var r = rec = { k: k, bereit: false, teile: [], vor: vorlauf() };
    zeile(k); ducken(true);
    var offen = !!(warm && warm.stream && warm.stream.active);
    if (!offen) sfxMik(true);   // iPhone: Audio-Sitzung auf play-and-record, sonst InvalidStateError
    var holn = offen ? Promise.resolve(warm.stream) : navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    holn.then(function (stream) {
      if (rec !== r) { if (!warm || warm.stream !== stream) { stream.getTracks().forEach(function (t) { t.stop(); }); if (!warm) sfxMik(false); } return; }
      warmAn(stream);
      var mime = mimeWahl(), mr;
      try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 96000 } : undefined); } catch (x) { mr = new MediaRecorder(stream); }
      r.stream = stream; r.mr = mr; r.mime = mr.mimeType || mime || 'audio/webm';
      mr.ondataavailable = function (ev) { if (ev.data && ev.data.size) r.teile.push(ev.data); };
      mr.onstop = function () { freigebn(r); if (!r.weg) fertig(r); };
      mr.start(250);
      r.t0 = Date.now(); r.bereit = true; zeile(k); pegel(r);
      r.uhr = setInterval(function () {
        var rest = ctx.max - (Date.now() - r.t0) / 1000, el = $('stmZeit');
        if (el) el.textContent = Math.max(0, Math.ceil(rest));
        if (rest <= 0) stopp();
      }, 200);
    }).catch(function (x) {
      if (rec === r) rec = null;
      if (!warm) sfxMik(false);
      ducken(false); zeile(k);
      toast(x && (x.name === 'NotAllowedError' || x.name === 'SecurityError') ? 'Ohne Mikrofon goht’s ned. Erlaub’s in de Einstellunga vom Browser.' : 'Mikrofon goht grad ned.');
    });
  }
  function freigebn(r) {
    clearInterval(r.uhr);
    if (r.stream && (!warm || warm.stream !== r.stream)) r.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (x) {} });
    r.stream = null;
  }
  function stopp(verwerfa) {
    var r = rec; if (!r) return;
    rec = null; r.weg = !!verwerfa; ducken(false);
    // Nachlauf 0,5 s: das Ende vom Wort kommt oft erst nach dem Stopp-Tipp
    if (r.mr && r.mr.state !== 'inactive') setTimeout(function () { try { if (r.mr.state !== 'inactive') r.mr.stop(); else freigebn(r); } catch (x) { freigebn(r); } }, verwerfa ? 0 : NACHLAUF);
    else freigebn(r);
    if (!verwerfa) { var alt = auf[r.k]; if (alt && alt.url) URL.revokeObjectURL(alt.url); auf[r.k] = { wird: true }; }
    zeile(r.k);
  }
  function fertig(r) {
    var roh = new Blob(r.teile, { type: r.mime });
    verarbeiten(roh, r.vor, ctx.ziel).then(function (x) {
      var alt = auf[r.k]; if (alt && alt.url) URL.revokeObjectURL(alt.url);
      if (!x) { delete auf[r.k]; zeile(r.k); toast('Hot ned highaua. Probier’s nomol.'); return; }
      if (x.leis) { delete auf[r.k]; zeile(r.k); toast('I hab nix ghört. Red a bissle lauter, Handy näher na.'); return; }
      auf[r.k] = { blob: x.blob, mime: x.mime, url: URL.createObjectURL(x.blob) };
      zeile(r.k); hoern(r.k);   // gleich einmal vorspielen
    });
  }
  function alsBuffer(b) { if (b.arrayBuffer) return b.arrayBuffer(); return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = no; f.readAsArrayBuffer(b); }); }
  function dekodiern(ab) { var c = rctx(); if (!c) return Promise.reject(new Error('kein AudioContext')); return new Promise(function (ok, no) { var p = c.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); }); }
  var ROH_OK = /^audio\/(webm|ogg)/;   // immer WAV (spielt auf jedem Handy); das Original nur, wenn das Handy es nicht umwandeln kann (.m4a/mp4 nimmt der Server nicht an)
  function verarbeiten(roh, vor, ziel) {
    return alsBuffer(roh).then(dekodiern).then(function (b) {
      var sr = b.sampleRate, n = b.length, mono = new Float32Array(n), ch = b.numberOfChannels;
      for (var c = 0; c < ch; c++) { var d = b.getChannelData(c); for (var i = 0; i < n; i++) mono[i] += d[i] / ch; }
      if (vor && vor.pcm && vor.pcm.length) { var v = umrechna(vor.pcm, vor.sr, sr), m2 = new Float32Array(v.length + mono.length); m2.set(v); m2.set(mono, v.length); mono = m2; }
      var t = schneidn(mono, sr); if (!t) return { leis: true };
      for (var rates = [22050, 16000, 11025], j = 0; j < rates.length; j++) {
        var wav = wavBaun(umrechna(t, sr, rates[j]), rates[j]);
        if (wav.size <= ziel || j === rates.length - 1) {
          return { blob: wav, mime: 'audio/wav' };
        }
      }
    }).catch(function () { return roh.size > 1000 && roh.size <= ziel && ROH_OK.test(roh.type) ? { blob: roh, mime: roh.type.split(';')[0] } : null; });
  }
  function schneidn(x, sr) { // Stille vorn und hinten weg, dann auf −1 dB lauter
    var w = Math.max(1, Math.round(sr / 100)), m = Math.floor(x.length / w), rms = new Float32Array(m), peak = 0, i, j;
    for (i = 0; i < m; i++) { var s = 0; for (j = i * w; j < (i + 1) * w; j++) { s += x[j] * x[j]; var a = Math.abs(x[j]); if (a > peak) peak = a; } rms[i] = Math.sqrt(s / w); }
    if (!m || peak < 0.01) return null;
    var sort = Array.prototype.slice.call(rms).sort(function (a, b) { return a - b; }), boden = sort[Math.floor(m * 0.1)], hoch = sort[m - 1];
    var thr = Math.max(boden * 3, hoch * 0.08, 0.003), a0 = -1, a1 = -1;
    for (i = 0; i < m; i++) if (rms[i] > thr) { if (a0 < 0) a0 = i; a1 = i; }
    if (a0 < 0) return null;
    var von = Math.max(0, (a0 - 30) * w), bis = Math.min(x.length, (a1 + 25) * w);
    if (bis - von < sr * 0.15) return null;
    var y = x.slice(von, bis), g = Math.min(8, 0.89 / peak);
    if (g > 1) for (i = 0; i < y.length; i++) y[i] *= g;
    var f = Math.min(y.length >> 1, Math.round(sr * 0.01));
    for (i = 0; i < f; i++) { y[i] *= i / f; y[y.length - 1 - i] *= i / f; }
    return y;
  }
  function umrechna(x, von, nach) {
    if (von === nach) return x;
    var r = von / nach, n = Math.floor(x.length / r), y = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var a = i * r, b = a + r, s = 0, c = 0;
      if (r <= 1) { var k = Math.floor(a), f = a - k; y[i] = x[k] * (1 - f) + (x[k + 1] || 0) * f; continue; }
      for (var j = Math.floor(a); j < Math.min(x.length, Math.ceil(b)); j++) { s += x[j]; c++; }
      y[i] = c ? s / c : 0;
    }
    return y;
  }
  function wavBaun(x, sr) {
    var n = x.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function str(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var s = Math.max(-1, Math.min(1, x[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return new Blob([buf], { type: 'audio/wav' });
  }

  // ---------- Anhören ----------
  var player = null;
  function hoerStopp() { if (player) { try { player.pause(); } catch (x) {} } player = null; if (spieltK) { var k = spieltK; spieltK = null; zeile(k); } }
  function hoern(k, q) {
    var a = auf[k], url = a && a.url ? a.url : q; if (!url) return;
    if (spieltK === k) { hoerStopp(); return; }
    hoerStopp();
    if (!rec) warmAus();   // iPhone: solange das Mikro offen ist, spielt iOS leise bis gar nicht
    var p = player = new Audio(); spieltK = k; zeile(k);
    function aus() { if (player === p) { player = null; spieltK = null; zeile(k); } }
    p.onended = p.onerror = aus; p.src = url; var pr = p.play(); if (pr && pr.catch) pr.catch(aus);
  }

  // ---------- Schicken und Löschen ----------
  function alsBase64(b) { return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(String(f.result).replace(/^data:[^,]*,/, '')); }; f.onerror = no; f.readAsDataURL(b); }); }
  function schicka(k) {
    var a = auf[k]; if (!a || !a.blob || schickt[k] || !ctx) return;
    var c = ctx; hoerStopp(); schickt[k] = 1; zeile(k);
    alsBase64(a.blob).then(function (b64) {
      var body = c.art === 'sprecher' ? { code: c.code, geraet: geraetId(), k: k, mime: a.mime, daten: b64 } : { geraet: geraetId(), name: H().name, k: k, text: textVon(k), mime: a.mime, daten: b64 };
      return fetch(c.art === 'sprecher' ? '/api/sprecher' : '/api/stimme', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || !d.ok) throw new Error(d.fehler || ''); return d; }); })
      .then(function (d) {
        URL.revokeObjectURL(a.url); if (auf[k] === a) delete auf[k];
        (c.art === 'sprecher' ? c.stand : meine)[k] = { id: d.id, status: 'neu' };
        toast('🎙️ Vergelt’s Gott! Isch beim Steffen zum Prüfa.');
      }).catch(function (x) { toast(x && x.message ? x.message : 'Hot ned highaua. Probier’s später nomol.'); })
      .then(function () { delete schickt[k]; zeile(k); });
  }
  function loesch(k) {
    var s = stand(k), c = ctx; if (!s.id || !confirm('Die Aufnahme lösche? Sie isch dann au aus em Spiel.')) return;
    fetch(c.art === 'sprecher' ? '/api/sprecher' : '/api/stimme', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c.art === 'sprecher' ? { code: c.code, weg: s.id } : { geraet: geraetId(), weg: s.id }) })
      .then(function (r) { if (!r.ok) throw 0; delete (c.art === 'sprecher' ? c.stand : meine)[k]; frei = frei.filter(function (x) { return x[0] !== s.id; }); lsSet(K_FREI, JSON.stringify(frei)); zeile(k); toast('🗑️ Glöscht.'); })
      .catch(function () { toast('Hot ned highaua.'); });
  }

  // ---------- Start ----------
  function start() {
    if (!document.querySelector('link[href*="css/stimme.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/stimme.css?v=1'; document.head.appendChild(l); }
    setTimeout(function () { holFrei(); holMeine(); }, 2500);
    setInterval(function () { if (!document.hidden) holFrei(); }, 10 * 60000);
    var q = null; try { q = new URLSearchParams(location.search); } catch (x) {}
    if (q && q.get('sprecher')) setTimeout(function () { sprecher(q.get('sprecher')); }, 1400);
    else if (q && q.get('stimme')) setTimeout(function () { if (H().name) oeffnen(); }, 1400);
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (ev) {
      var u = ev.data && ev.data.url; if (!u) return; try { if (new URL(u, location.origin).searchParams.get('stimme') && H().mode !== 'mini' && H().mode !== 'play') oeffnen(); } catch (x) {}
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  return { liste: function () { return frei.slice(); }, tonUrl: tonUrl, textVon: textVon, mikAus: function () { if (rec) stopp(true); warmAus(); }, oeffnen: oeffnen, sprecher: sprecher, moment: moment, sfx: sfxHaken, rekord: rekord, tobi: tobi, kurz: kurz, holFrei: holFrei,
    test: { verarbeiten: verarbeiten, wavBaun: wavBaun, get frei() { return frei; }, set frei(v) { frei = v; }, get meine() { return meine; } } };
})();
