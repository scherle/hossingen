/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Schiffe versenkn am Erlensee (Steffen, 31.12.2026). Jeder versteckt seine Boot, dann wird reihum gschossn.
   Zwischn de Schüss deckt as Weitergebn-Blatt vo stammtisch.js olles zua, damit koana spickt. Oder gegen an Bot.
   logik is ohne Browser testbar (tests/stammtisch-logik.test.js). Boot: { n, l, x, y, quer } (quer = waagrecht ab x,y). */
var StSchiffe = (function () {
  var N = 8;
  var FLOTTE = [{ n: 'Floß', l: 4 }, { n: 'Ruderboot', l: 3 }, { n: 'Ruderboot', l: 3 }, { n: 'Tretboot', l: 2 }, { n: 'Tretboot', l: 2 }, { n: 'Luftmatratz', l: 1 }];
  // ---- Logik
  function felder(b) { var f = []; for (var k = 0; k < b.l; k++) f.push(b.quer ? [b.x + k, b.y] : [b.x, b.y + k]); return f; }
  function passt(boote, boot, ohne) {
    var f = felder(boot);
    for (var i = 0; i < f.length; i++) if (f[i][0] < 0 || f[i][1] < 0 || f[i][0] >= N || f[i][1] >= N) return false;
    for (var j = 0; j < boote.length; j++) {
      if (boote[j] === ohne || boote[j] === boot) continue;
      var g = felder(boote[j]);
      for (i = 0; i < f.length; i++) for (var k = 0; k < g.length; k++)
        if (Math.abs(f[i][0] - g[k][0]) <= 1 && Math.abs(f[i][1] - g[k][1]) <= 1) return false;
    }
    return true;
  }
  function zufall() {
    for (var versuch = 0; versuch < 200; versuch++) {
      var boote = [], ok = true;
      for (var i = 0; i < FLOTTE.length && ok; i++) {
        var gsetzt = false;
        for (var t = 0; t < 200 && !gsetzt; t++) {
          var quer = Math.random() < .5, b = { n: FLOTTE[i].n, l: FLOTTE[i].l, quer: quer,
            x: Math.floor(Math.random() * (quer ? N - FLOTTE[i].l + 1 : N)), y: Math.floor(Math.random() * (quer ? N : N - FLOTTE[i].l + 1)) };
          if (passt(boote, b)) { boote.push(b); gsetzt = true; }
        }
        ok = gsetzt;
      }
      if (ok) return boote;
    }
    throw new Error('koa Platz');
  }
  function feld(boote) { var s = []; for (var i = 0; i < N * N; i++) s.push(0); return { boote: boote, schuss: s }; }
  function bootBei(f, x, y) {
    for (var i = 0; i < f.boote.length; i++) if (felder(f.boote[i]).some(function (p) { return p[0] === x && p[1] === y; })) return f.boote[i];
    return null;
  }
  function versenkt(f, b) { return felder(b).every(function (p) { return f.schuss[p[1] * N + p[0]]; }); }
  function schuss(f, x, y) {
    var i = y * N + x;
    if (f.schuss[i]) return 'scho';
    f.schuss[i] = 1;
    var b = bootBei(f, x, y);
    if (!b) return 'platsch';
    return versenkt(f, b) ? 'versenkt' : 'treffer';
  }
  function aus(f) { return f.boote.every(function (b) { return versenkt(f, b); }); }
  // Wos da Schütze siagt: 0 unbekannt, 1 platsch, 2 Treffer (Boot no ned versenkt), 3 versenkt
  function sicht(f) {
    var v = [];
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var i = y * N + x;
      if (!f.schuss[i]) { v.push(0); continue; }
      var b = bootBei(f, x, y);
      v.push(!b ? 1 : versenkt(f, b) ? 3 : 2);
    }
    return v;
  }
  function frei(v, x, y) {
    if (x < 0 || y < 0 || x >= N || y >= N || v[y * N + x]) return false;
    // ums versenkte Boot rum ko nix sei (Boot berührn si ned)
    for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
      var a = x + dx, c = y + dy; if (a >= 0 && c >= 0 && a < N && c < N && v[c * N + a] === 3) return false;
    }
    return true;
  }
  function bot(f, stufe) {
    var v = sicht(f), treffer = [], x, y;
    for (var i = 0; i < N * N; i++) if (v[i] === 2) treffer.push([i % N, Math.floor(i / N)]);
    if (treffer.length) {
      // Boot weiter verfolgn: liegn zwoa Treffer in a Reih, dann in dera Richtung
      var kand = [];
      treffer.forEach(function (t) {
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nb = [t[0] + d[0], t[1] + d[1]];
          if (!frei(v, nb[0], nb[1])) return;
          var linie = treffer.length > 1 && treffer.some(function (o) { return o !== t && (d[0] ? o[1] === t[1] : o[0] === t[0]); });
          kand.push({ p: nb, w: linie ? 2 : 1 });
        });
      });
      if (kand.length) {
        var mx = Math.max.apply(null, kand.map(function (k) { return k.w; }));
        kand = kand.filter(function (k) { return k.w === mx; });
        return kand[Math.floor(Math.random() * kand.length)].p;
      }
    }
    if (stufe === 'schwer') {
      // Wahrscheinlichkeitskartn: wo passn de übrign Boot no überall hi?
      var rest = f.boote.filter(function (b) { return !versenkt(f, b); }).map(function (b) { return b.l; });
      var w = []; for (i = 0; i < N * N; i++) w.push(0);
      rest.forEach(function (l) {
        for (y = 0; y < N; y++) for (x = 0; x < N; x++) [true, false].forEach(function (q) {
          if (l === 1 && !q) return;
          var ok = true, pos = [];
          for (var k = 0; k < l && ok; k++) { var a = q ? x + k : x, c = q ? y : y + k; if (!frei(v, a, c)) ok = false; else pos.push(c * N + a); }
          if (ok) pos.forEach(function (p) { w[p]++; });
        });
      });
      var bw = -1, best = [];
      for (i = 0; i < N * N; i++) { if (w[i] > bw) { bw = w[i]; best = [i]; } else if (w[i] === bw) best.push(i); }
      if (bw > 0) { var z = best[Math.floor(Math.random() * best.length)]; return [z % N, Math.floor(z / N)]; }
    }
    var offn = [];
    for (i = 0; i < N * N; i++) if (frei(v, i % N, Math.floor(i / N))) offn.push(i);
    if (!offn.length) for (i = 0; i < N * N; i++) if (!f.schuss[i]) offn.push(i);
    var r = offn[Math.floor(Math.random() * offn.length)];
    return [r % N, Math.floor(r / N)];
  }
  var logik = { N: N, FLOTTE: FLOTTE, felder: felder, passt: passt, zufall: zufall, feld: feld, schuss: schuss, aus: aus, sicht: sicht, bot: bot, bootBei: bootBei };

  // ---- Oberfläche
  // Ablauf: A stellt auf → (Blatt) B stellt auf (Bot: Zufall) → (Blatt) wer o'fangt schiaßt → Ergebnis 1,4 s → (Blatt) da andre …
  var el = null, ctx = null, F = [null, null], phase = '', wer = 0, aktiv = false, sperr = false, T = [], aufB = null, zieh = null;
  function istBot(i) { return !!(ctx && ctx.bot && i === 1); }
  function spaeter(fn, ms) { T.push(setTimeout(function () { if (aktiv) fn(); }, ms)); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nam(i) { return istBot(i) ? 'Dr Bot' : ctx.leit[i]; }
  function start(e, c) {
    stop();
    el = e; ctx = c; aktiv = true; F = [null, null];
    if (istBot(1)) F[1] = feld(zufall());
    el.addEventListener('pointerdown', ziehStart);
    // as Handy hod grad da Spieler links in da Hand: der stellt zerst auf
    aufstelln(0);
    window.addEventListener('resize', groesse);
  }
  function groesse() {
    if (!el || !aktiv) return;
    var w = el.clientWidth - 24, h = el.clientHeight - 16, z;
    if (phase === 'auf') z = Math.min(w / N, (h - 150) / N);
    else z = Math.min(w / N, (h - 150) / (N * 1.45));   // großs Gitter 8 z + kloans 3,4 z + Titl und Flottn
    el.style.setProperty('--ss-z', Math.floor(Math.max(26, Math.min(z, 70))) + 'px');
  }
  // Gitter als HTML: art 'mei' = eigne Boot sichtbar, 'gegner' = nur Schüss
  function gitter(f, art, cls) {
    var v = sicht(f), h = '<div class="ss-gitter ' + (cls || '') + '">', boot = {};
    if (art === 'mei') f.boote.forEach(function (b, bi) { felder(b).forEach(function (q, k) { boot[q[1] * N + q[0]] = { b: b, k: k, bi: bi }; }); });
    else f.boote.forEach(function (b, bi) { if (felder(b).every(function (q) { return f.schuss[q[1] * N + q[0]]; })) felder(b).forEach(function (q, k) { boot[q[1] * N + q[0]] = { b: b, k: k, bi: bi }; }); });
    for (var i = 0; i < N * N; i++) {
      var c = 'ss-z', x = boot[i];
      if (x) c += ' ss-boot ss-l' + x.b.l + (x.b.quer ? ' quer' : ' hoch') + (x.k === 0 ? ' anf' : '') + (x.k === x.b.l - 1 ? ' end' : '');
      if (v[i] === 1) c += ' ss-platsch'; else if (v[i] === 2) c += ' ss-treffer'; else if (v[i] === 3) c += ' ss-versenkt';
      h += '<div class="' + c + '" data-i="' + i + '"' + (x ? ' data-b="' + x.bi + '"' : '') + '></div>';
    }
    return h + '</div>';
  }
  function flotte(f) {
    return '<div class="ss-flotte">' + f.boote.map(function (b) {
      var weg = felder(b).every(function (q) { return f.schuss[q[1] * N + q[0]]; });
      return '<span class="' + (weg ? 'weg' : '') + '">' + esc(b.n) + ' <i>' + new Array(b.l + 1).join('▮') + '</i></span>';
    }).join('') + '</div>';
  }

  // ---- Aufstelln
  function aufstelln(i) {
    phase = 'auf'; wer = i; aufB = zufall();
    ctx.dran(i, '<b>' + esc(ctx.leit[i]) + '</b>, versteck deine Boot!');
    zeigAuf();
  }
  function zeigAuf() {
    var f = feld(aufB);
    el.innerHTML = '<div class="ss ss-auf"><p class="ss-hilf">Boot zieha = verschieba, antippa = dreha. Boot dürfet sich ned berühra.</p>' + gitter(f, 'mei', 'gross') +
      '<div class="ss-knoepf"><button type="button" class="btn ghost" id="ssZufall">🎲 Zufall</button><button type="button" class="btn" id="ssFertig">Fertig, versteckt!</button></div></div>';
    groesse();
    el.querySelector('#ssZufall').addEventListener('click', function () { ctx.ton.tap(); aufB = zufall(); zeigAuf(); });
    el.querySelector('#ssFertig').addEventListener('click', function () { if (zieh) return; ctx.ton.tap(); aufFertig(); });
  }
  function zelle(ev) {
    var g = el.querySelector('.ss-gitter'), r = g.getBoundingClientRect(), z = r.width / N;
    return [Math.floor((ev.clientX - r.left) / z), Math.floor((ev.clientY - r.top) / z)];
  }
  // Ziehn über document, damit's nach'm Neuzeichna vom Gitter weitergeht
  function ziehStart(ev) {
    if (phase !== 'auf' || !aufB) return;
    var t = ev.target.closest && ev.target.closest('.ss-auf [data-b]'); if (!t) return;
    ev.preventDefault();
    var b = aufB[+t.getAttribute('data-b')], p = zelle(ev);
    zieh = { b: b, dx: p[0] - b.x, dy: p[1] - b.y, x0: ev.clientX, y0: ev.clientY, weit: false, id: ev.pointerId };
    document.addEventListener('pointermove', ziehMove);
    document.addEventListener('pointerup', ziehEnde);
    document.addEventListener('pointercancel', ziehEnde);
  }
  function ziehMove(e) {
    if (!zieh || e.pointerId !== zieh.id || !aktiv) return;
    if (Math.abs(e.clientX - zieh.x0) + Math.abs(e.clientY - zieh.y0) > 8) zieh.weit = true;
    if (!zieh.weit) return;
    var q = zelle(e), b = zieh.b, nb = { n: b.n, l: b.l, quer: b.quer, x: q[0] - zieh.dx, y: q[1] - zieh.dy };
    if ((nb.x !== b.x || nb.y !== b.y) && passt(aufB, nb, b)) { b.x = nb.x; b.y = nb.y; neuGitter(true); }
  }
  function ziehEnde(e) {
    if (!zieh || (e && e.pointerId !== zieh.id)) return;
    document.removeEventListener('pointermove', ziehMove);
    document.removeEventListener('pointerup', ziehEnde);
    document.removeEventListener('pointercancel', ziehEnde);
    var z = zieh; zieh = null;
    if (!aktiv || phase !== 'auf') return;
    if (!z.weit) {
      var nb = { n: z.b.n, l: z.b.l, quer: !z.b.quer, x: z.b.x, y: z.b.y };
      if (passt(aufB, nb, z.b)) { z.b.quer = nb.quer; ctx.ton.tap(); }
      else { ctx.ton.bonk(); hinweis('Do passt\'s ned na.'); }
    } else ctx.ton.play('plopp', .5);
    neuGitter(false);
  }
  function neuGitter(zieht) {
    var g = el && el.querySelector('.ss-auf .ss-gitter'); if (!g) return;
    g.outerHTML = gitter(feld(aufB), 'mei', 'gross' + (zieht ? ' ss-zieht' : ''));
  }
  function hinweis(t) {
    var h = el.querySelector('.ss-hilf'); if (!h) return;
    h.textContent = t; h.classList.add('warn');
    spaeter(function () { var x = el.querySelector('.ss-hilf'); if (x) { x.classList.remove('warn'); x.textContent = 'Boot zieha = verschieba, antippa = dreha. Boot dürfet sich ned berühra.'; } }, 1800);
  }
  function aufFertig() {
    F[wer] = feld(aufB); aufB = null;
    el.innerHTML = '';
    if (!F[1]) { ctx.weiter(1, function () { aufstelln(1); }); return; }
    zug(ctx.beginnt || 0, true);
  }

  // ---- Schiaßn
  function zug(i, erst) {
    wer = i;
    if (istBot(i)) { botZug(); return; }
    // gegen'n Bot bleibt's Handy bei oam; nach'm Aufstelln hod's da Rechte eh scho in da Hand
    if (ctx.bot || (erst && i === 1)) { zeigSchuss(); return; }
    el.innerHTML = ''; ctx.weiter(i, function () { zeigSchuss(); });
  }
  function zeigSchuss(meld) {
    phase = 'schuss'; sperr = false;
    var g = F[1 - wer], m = F[wer];
    ctx.dran(wer, '<b>' + esc(ctx.leit[wer]) + '</b>, schieß!');
    el.innerHTML = '<div class="ss ss-schuss"><p class="ss-tit">Dr Weiher vo ' + esc(nam(1 - wer)) + '</p>' + gitter(g, 'gegner', 'gross ss-ziel') + flotte(g) +
      '<div class="ss-mei"><div><p class="ss-tit">Dei Weiher</p>' + gitter(m, 'mei', 'kloa') + '</div><p class="ss-meld" id="ssMeld">' + (meld || 'Tipp a Feld a!') + '</p></div></div>';
    groesse();
    el.querySelector('.ss-ziel').addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-i]'); if (!t) return;
      var i = +t.getAttribute('data-i'); schiass(i % N, Math.floor(i / N));
    });
  }
  var SAG = { platsch: ['Platsch! Nix.', 'Ins Wasser, sauber!', 'Bloß a Fisch verschreckt.'], treffer: ['Treffer! 💥', 'Bumm, troffa!', 'Do isch ebbes!'] };
  function z(l) { return l[Math.floor(Math.random() * l.length)]; }
  function schiass(x, y) {
    if (!aktiv || sperr || phase !== 'schuss' || istBot(wer)) return false;
    var g = F[1 - wer], r = schuss(g, x, y);
    if (r === 'scho') { ctx.ton.bonk(); var m = el.querySelector('#ssMeld'); if (m) m.textContent = 'Do hosch scho nagschossa!'; return false; }
    sperr = true;
    ergebnis(r, g, x, y, function () {
      if (aus(g)) { ende(wer); return; }
      zug(1 - wer);
    });
    return true;
  }
  function ergebnis(r, g, x, y, weida) {
    var b = r === 'versenkt' ? bootBei(g, x, y) : null, txt = r === 'versenkt' ? 'Versenkt! ' + b.n + ' isch hee! 💥' : z(SAG[r]);
    if (r === 'platsch') ctx.ton.play('platsch', .8) || ctx.ton.splash(); else ctx.ton.play('bumms', 1) || ctx.ton.bonk();
    if (r === 'versenkt') spaeter(function () { ctx.ton.play('menge_jubel', .5); }, 350);
    if (phase === 'schuss' && !istBot(wer)) {
      var alt = el.querySelector('.ss-ziel'); if (alt) alt.outerHTML = gitter(g, 'gegner', 'gross ss-ziel ss-zu');
      var fl = el.querySelector('.ss-flotte'); if (fl) fl.outerHTML = flotte(g);
      var zl = el.querySelector('.ss-ziel [data-i="' + (y * N + x) + '"]'); if (zl) zl.classList.add('ss-neu');
      var m = el.querySelector('#ssMeld'); if (m) { m.textContent = txt; m.className = 'ss-meld an ' + r; }
      var big = document.createElement('div'); big.className = 'ss-big ' + r; big.textContent = r === 'platsch' ? '💦 Platsch!' : r === 'treffer' ? '💥 Treffer!' : '💥 Versenkt!';
      el.querySelector('.ss').appendChild(big);
    }
    spaeter(weida, r === 'platsch' ? 1300 : 1700);
  }
  function botZug() {
    phase = 'bot'; sperr = true;
    var m = F[0];
    ctx.dran(1, 'Dr Bot isch dra …');
    el.innerHTML = '<div class="ss ss-schuss ss-botzug"><p class="ss-tit">Dei Weiher</p>' + gitter(m, 'mei', 'gross') + flotte(m) + '<p class="ss-meld" id="ssMeld">Dr Bot zielt …</p></div>';
    groesse();
    spaeter(function () {
      var q = bot(m, ctx.bot), r = schuss(m, q[0], q[1]);
      var g = el.querySelector('.ss-gitter'); if (g) g.outerHTML = gitter(m, 'mei', 'gross');
      var c = el.querySelector('[data-i="' + (q[1] * N + q[0]) + '"]'); if (c) c.classList.add('ss-neu');
      var fl = el.querySelector('.ss-flotte'); if (fl) fl.outerHTML = flotte(m);
      var b = r === 'versenkt' ? bootBei(m, q[0], q[1]) : null;
      var mm = el.querySelector('#ssMeld'); if (mm) { mm.textContent = r === 'platsch' ? 'Dr Bot: Platsch, danaba!' : r === 'treffer' ? 'Dr Bot hot di troffa! 💥' : 'Dr Bot hot dei ' + b.n + ' versenkt!'; mm.className = 'ss-meld an ' + r; }
      if (r === 'platsch') ctx.ton.play('platsch', .8) || ctx.ton.splash(); else ctx.ton.play('bumms', 1) || ctx.ton.bonk();
      spaeter(function () {
        if (aus(m)) { ende(1); return; }
        wer = 0; zeigSchuss();
      }, 1500);
    }, 700);
  }
  function ende(sieger) {
    phase = 'ende';
    ctx.dran(sieger, istBot(sieger) ? 'Dr Bot hot alle Boot versenkt!' : '<b>' + esc(ctx.leit[sieger]) + '</b> hot alle Boot versenkt!');
    el.innerHTML = '<div class="ss ss-ende">' + [0, 1].map(function (i) {
      return '<div><p class="ss-tit">' + esc(nam(i)) + '</p>' + gitter(F[i], 'mei', 'kloa ss-offn') + '</div>';
    }).join('') + '</div>';
    groesse();
    spaeter(function () { ctx.fertig(sieger); }, 1400);
  }
  function stop() {
    aktiv = false; T.forEach(clearTimeout); T = []; ziehEnde(); zieh = null;
    window.removeEventListener('resize', groesse);
    if (el) { el.removeEventListener('pointerdown', ziehStart); el.innerHTML = ''; }
    el = null; phase = '';
  }
  return {
    id: 'schiffe', name: 'Schiffe versenka', e: '🚤', logik: logik, start: start, stop: stop,
    test: {
      phase: function () { return phase; }, wer: function () { return wer; }, sperr: function () { return sperr; },
      fertig: function () { if (phase === 'auf') aufFertig(); },
      schiass: function (x, y) { return schiass(x, y); },
      // nächstes Feld vom Gegner, wo no a Boot is (für Tests)
      ziel: function () { var g = F[1 - wer]; for (var i = 0; i < g.boote.length; i++) { var f = felder(g.boote[i]); for (var k = 0; k < f.length; k++) if (!g.schuss[f[k][1] * N + f[k][0]]) return f[k]; } return null; }
    }
  };
})();
