/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Vier in a Reih (Steffen, 31.12.2026). Bierfuizl ins Bierkastl werfa, wer zerst vier in a Reih hod, gwinnt.
   Zu zwoat auf oam Handy oder gegen an Bot (Leicht/Schwer). Rahmen, Weitergebn und Sieger-Blatt: stammtisch.js.
   logik is ohne Browser testbar (tests/stammtisch-logik.test.js). Feld: b[reihe*7+spaltn], reihe 0 = untn, 0 leer, 1/2 Spieler. */
var StVier = (function () {
  var W = 7, H = 6;
  // ---- Logik
  var LINIEN = (function () {
    var l = [], dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) dirs.forEach(function (d) {
      var er = r + 3 * d[1], ec = c + 3 * d[0];
      if (er < 0 || er >= H || ec >= W) return;
      l.push([0, 1, 2, 3].map(function (k) { return (r + k * d[1]) * W + c + k * d[0]; }));
    });
    return l;
  })();
  function neu() { var b = []; for (var i = 0; i < W * H; i++) b.push(0); return { b: b, dran: 1, zuege: 0 }; }
  function frei(s, c) { for (var r = 0; r < H; r++) if (!s.b[r * W + c]) return r; return -1; }
  function zug(s, c) {
    if (c < 0 || c >= W) return -1;
    var r = frei(s, c); if (r < 0) return -1;
    s.b[r * W + c] = s.dran; s.dran = 3 - s.dran; s.zuege++;
    return r;
  }
  function zruck(s, c) { for (var r = H - 1; r >= 0; r--) if (s.b[r * W + c]) { s.b[r * W + c] = 0; s.dran = 3 - s.dran; s.zuege--; return; } }
  function sieger(s) {
    for (var i = 0; i < LINIEN.length; i++) {
      var L = LINIEN[i], v = s.b[L[0]];
      if (v && s.b[L[1]] === v && s.b[L[2]] === v && s.b[L[3]] === v) return { wer: v, felder: L.slice() };
    }
    return null;
  }
  function voll(s) { return s.zuege >= W * H; }
  var ORDNUNG = [3, 2, 4, 1, 5, 0, 6];
  function gwinntMit(s, c, wer) {
    var r = frei(s, c); if (r < 0) return false;
    var alt = s.dran; s.dran = wer; zug(s, c);
    var g = sieger(s); zruck(s, c); s.dran = alt;
    return !!(g && g.wer === wer);
  }
  function bewert(s, ich) {
    var p = 0, du = 3 - ich;
    for (var c = 0; c < H; c++) { if (s.b[c * W + 3] === ich) p += 3; else if (s.b[c * W + 3] === du) p -= 3; }
    for (var i = 0; i < LINIEN.length; i++) {
      var L = LINIEN[i], a = 0, b = 0;
      for (var k = 0; k < 4; k++) { var v = s.b[L[k]]; if (v === ich) a++; else if (v === du) b++; }
      if (a && b) continue;
      if (a === 3) p += 6; else if (a === 2) p += 2;
      if (b === 3) p -= 8; else if (b === 2) p -= 2;
    }
    return p;
  }
  function minimax(s, tief, al, be, ich) {
    var g = sieger(s);
    if (g) return g.wer === ich ? 100000 + tief : -100000 - tief;
    if (voll(s)) return 0;
    if (!tief) return bewert(s, ich);
    var max = s.dran === ich, best = max ? -Infinity : Infinity;
    for (var i = 0; i < W; i++) {
      var c = ORDNUNG[i]; if (frei(s, c) < 0) continue;
      zug(s, c); var v = minimax(s, tief - 1, al, be, ich); zruck(s, c);
      if (max) { if (v > best) best = v; if (best > al) al = best; }
      else { if (v < best) best = v; if (best < be) be = best; }
      if (al >= be) break;
    }
    return best;
  }
  function bot(s, stufe) {
    var ich = s.dran, du = 3 - ich, moeglich = ORDNUNG.filter(function (c) { return frei(s, c) >= 0; });
    if (!moeglich.length) return -1;
    for (var i = 0; i < moeglich.length; i++) if (gwinntMit(s, moeglich[i], ich)) return moeglich[i];
    for (i = 0; i < moeglich.length; i++) if (gwinntMit(s, moeglich[i], du)) return moeglich[i];
    if (stufe !== 'schwer') {
      // gwichteter Zufall, Mittn öfter; ned in a Falln laffa, wenn's anders geht
      var sicher = moeglich.filter(function (c) { zug(s, c); var schlecht = frei(s, c) >= 0 && gwinntMit(s, c, du); zruck(s, c); return !schlecht; });
      var l = sicher.length ? sicher : moeglich, gw = l.map(function (c) { return 4 - Math.abs(3 - c); }), sum = gw.reduce(function (a, b) { return a + b; }, 0), z = Math.random() * sum;
      for (i = 0; i < l.length; i++) { z -= gw[i]; if (z <= 0) return l[i]; }
      return l[l.length - 1];
    }
    var best = moeglich[0], bv = -Infinity;
    moeglich.forEach(function (c) {
      zug(s, c); var v = minimax(s, 5, -Infinity, Infinity, ich); zruck(s, c);
      if (v > bv) { bv = v; best = c; }
    });
    return best;
  }
  var logik = { W: W, H: H, neu: neu, zug: zug, sieger: sieger, voll: voll, bot: bot, frei: frei };

  // ---- Oberfläche: Bierkastl aus 7 × 6 Löchern (DOM), obn a Zeil mit'm Fuizl, des grad dran is
  var el = null, ctx = null, S = null, sperr = false, botT = 0, auT = 0, lochEl = [], aktiv = false;
  function istBot(i) { return !!(ctx && ctx.bot && i === 1); }
  function start(e, c) {
    stop();
    el = e; ctx = c; S = neu(); S.dran = (c.beginnt || 0) + 1; sperr = false; aktiv = true;
    var h = '<div class="sv"><div class="sv-zeil" id="svZeil">';
    for (var k = 0; k < W; k++) h += '<button type="button" class="sv-sp" data-c="' + k + '" aria-label="Spalte ' + (k + 1) + '"><i class="sv-fuizl sv-p1 sv-vor"></i></button>';
    h += '</div><div class="sv-kastl" id="svKastl">';
    for (var r = H - 1; r >= 0; r--) for (var cc = 0; cc < W; cc++) h += '<div class="sv-loch" data-c="' + cc + '" data-i="' + (r * W + cc) + '"></div>';
    h += '</div><div class="sv-fuass"></div></div>';
    el.innerHTML = h;
    lochEl = []; el.querySelectorAll('.sv-loch').forEach(function (d) { lochEl[+d.getAttribute('data-i')] = d; });
    el.querySelector('.sv').addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-c]'); if (!t) return;
      tippe(+t.getAttribute('data-c'));
    });
    groesse(); window.addEventListener('resize', groesse);
    dran();
  }
  function groesse() {
    if (!el || !aktiv) return;
    var w = el.clientWidth - 24, h = el.clientHeight - 24, z = Math.floor(Math.min(w / (W + .5), h / (H + 1.8)));
    el.style.setProperty('--sv-z', Math.max(30, Math.min(z, 96)) + 'px');
  }
  function dran() {
    var i = S.dran - 1;
    ctx.dran(i, istBot(i) ? 'Dr Bot überlegt …' : null);
    el.querySelectorAll('.sv-vor').forEach(function (f) { f.className = 'sv-fuizl sv-p' + S.dran + ' sv-vor' + (istBot(i) ? ' aus' : ''); });
    if (istBot(i)) { sperr = true; botT = setTimeout(function () { if (!aktiv) return; sperr = false; tippe(bot(S, ctx.bot), true); }, 650); }
  }
  function tippe(c, vomBot) {
    if (!aktiv || sperr || (istBot(S.dran - 1) && !vomBot)) return false;
    var wer = S.dran, r = zug(S, c);
    if (r < 0) { try { ctx.ton.bonk(); } catch (e) {} return false; }
    sperr = true;
    var loch = lochEl[r * W + c], f = document.createElement('i');
    f.className = 'sv-fuizl sv-p' + wer;
    var fall = (H - r) * (loch.offsetHeight + 4) + 10;   // vo da Zeil obn bis ins Loch
    f.style.transform = 'translateY(' + (-fall) + 'px)';
    loch.appendChild(f);
    void f.offsetWidth;
    var dauer = 160 + 45 * (H - r);
    f.style.transition = 'transform ' + dauer + 'ms cubic-bezier(.55,0,1,.45)';
    f.style.transform = 'translateY(0)';
    auT = setTimeout(function () {
      if (!aktiv) return;
      f.classList.add('sv-land');
      try { ctx.ton.play('kugel_klack', .9) || ctx.ton.klack(); } catch (e) {}
      var g = sieger(S);
      if (g) {
        g.felder.forEach(function (i) { var x = lochEl[i].firstChild; if (x) x.classList.add('sv-sieg'); });
        el.querySelector('.sv').classList.add('sv-ende');
        ctx.dran(g.wer - 1, istBot(g.wer - 1) ? 'Dr Bot hot vier in a Reih!' : '<b>' + esc(ctx.leit[g.wer - 1]) + '</b> hot vier in a Reih!');
        auT = setTimeout(function () { if (aktiv) ctx.fertig(g.wer - 1); }, 900);
        return;
      }
      if (voll(S)) { el.querySelector('.sv').classList.add('sv-ende'); ctx.dran(0, 'Kaschta voll: Unentschieda!'); auT = setTimeout(function () { if (aktiv) ctx.fertig(null); }, 900); return; }
      sperr = false;
      dran();
    }, dauer);
    return true;
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stop() {
    aktiv = false; clearTimeout(botT); clearTimeout(auT);
    window.removeEventListener('resize', groesse);
    if (el) el.innerHTML = '';
    el = null;
  }
  return {
    id: 'vier', name: 'Vier in a Reih', e: '🔴', logik: logik, start: start, stop: stop,
    test: { zug: function (c) { return tippe(c); }, stand: function () { return S && { b: S.b.slice(), dran: S.dran, sperr: sperr }; } }
  };
})();
