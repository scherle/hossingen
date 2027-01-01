/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Mühle (Steffen, 31.12.2026, Paket 2). Zu zwoat offn auf oam Handy oder gegen an Bot (Leicht/Schwer).
   Regln: 9 Stoa pro Nas, zerst setzn, dann ziagn (aufn Nachbarpunkt), mit 3 Stoa springa. Mühle = an Stoa vom andern weg
   (aus ana Mühle nur, wenn er sonst koan hod). Verlorn hod, wer unter 3 Stoa kimmt oder ned ziagn ko.
   Unentschiedn: 50 Züg nach'm Setzn ohne Mühle. Brettl gmoit (img/st/muehle-brett.jpg), Linien im Code (Hilfslinien), Stoa gmoit.
   logik is ohne Browser testbar (tests/stammtisch-logik.test.js). Punkte 0–23: drei Ringe à 8, im Uhrzeigersinn ab links obn. */
var StMuehle = (function () {
  // ---- Logik
  var XY = [];   // Raster 0..6
  (function () {
    var ring = [[0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3]];
    for (var r = 0; r < 3; r++) ring.forEach(function (p) {
      var m = 3, k = 3 - r;   // Abstand vo da Mittn: 3, 2, 1
      XY.push([m + (p[0] - 3) * k / 3, m + (p[1] - 3) * k / 3]);
    });
  })();
  var NACHB = [], MUEHLN = [];
  (function () {
    for (var i = 0; i < 24; i++) NACHB.push([]);
    function verb(a, b) { NACHB[a].push(b); NACHB[b].push(a); }
    for (var r = 0; r < 3; r++) for (var k = 0; k < 8; k++) verb(r * 8 + k, r * 8 + (k + 1) % 8);
    [1, 3, 5, 7].forEach(function (k) { verb(k, 8 + k); verb(8 + k, 16 + k); MUEHLN.push([k, 8 + k, 16 + k]); });
    for (r = 0; r < 3; r++) [0, 2, 4, 6].forEach(function (k) { MUEHLN.push([r * 8 + k, r * 8 + k + 1, r * 8 + (k + 2) % 8]); });
  })();
  var REMIS = 50;
  function neu() { var b = []; for (var i = 0; i < 24; i++) b.push(0); return { b: b, dran: 1, hand: [0, 9, 9], nimm: false, ohne: 0, zuege: 0 }; }
  function zahl(s, w) { var n = 0; for (var i = 0; i < 24; i++) if (s.b[i] === w) n++; return n; }
  function phase(s, w) { return s.hand[w] > 0 ? 'setz' : zahl(s, w) <= 3 ? 'spring' : 'zieh'; }
  function inMuehle(s, p) {
    var w = s.b[p]; if (!w) return false;
    for (var i = 0; i < MUEHLN.length; i++) { var m = MUEHLN[i]; if (m.indexOf(p) >= 0 && s.b[m[0]] === w && s.b[m[1]] === w && s.b[m[2]] === w) return true; }
    return false;
  }
  function wegnehmbar(s, w) {   // Stoa vo w, de ma wegnehma derf
    var alle = [], frei = [];
    for (var i = 0; i < 24; i++) if (s.b[i] === w) { alle.push(i); if (!inMuehle(s, i)) frei.push(i); }
    return frei.length ? frei : alle;
  }
  function ziele(s, von) {   // wo derf da Stoa vo „von“ hi
    var w = s.b[von]; if (!w || w !== s.dran || phase(s, w) === 'setz') return [];
    if (phase(s, w) === 'spring') { var l = []; for (var i = 0; i < 24; i++) if (!s.b[i]) l.push(i); return l; }
    return NACHB[von].filter(function (p) { return !s.b[p]; });
  }
  function kannZiagn(s, w) {
    if (s.hand[w] > 0) return true;
    var alt = s.dran; s.dran = w;
    for (var i = 0; i < 24; i++) if (s.b[i] === w && ziele(s, i).length) { s.dran = alt; return true; }
    s.dran = alt; return false;
  }
  // Schritt 1: setzn (von = -1) oder ziagn. Gibt true, wenn's a Mühle worn is (dann wart s.nimm aufs Wegnehma).
  function zug(s, von, nach) {
    if (s.nimm || nach < 0 || nach > 23 || s.b[nach]) return null;
    var w = s.dran;
    if (von < 0) { if (phase(s, w) !== 'setz') return null; s.hand[w]--; }
    else { if (ziele(s, von).indexOf(nach) < 0) return null; s.b[von] = 0; }
    s.b[nach] = w; s.zuege++;
    if (inMuehle(s, nach)) { s.nimm = true; s.ohne = 0; return true; }
    if (!s.hand[1] && !s.hand[2]) s.ohne++;
    s.dran = 3 - w;
    return false;
  }
  function nimm(s, p) {
    if (!s.nimm) return false;
    var du = 3 - s.dran;
    if (wegnehmbar(s, du).indexOf(p) < 0) return false;
    s.b[p] = 0; s.nimm = false; s.dran = du;
    return true;
  }
  function sieger(s) {   // nach am fertign Zug: 1/2 = gwunna, 0 = remis, null = weida
    if (s.nimm) return null;
    for (var w = 1; w <= 2; w++) if (!s.hand[w] && zahl(s, w) < 3) return 3 - w;
    if (!kannZiagn(s, s.dran)) return 3 - s.dran;
    if (s.ohne >= REMIS) return 0;
    return null;
  }
  function kopie(s) { return { b: s.b.slice(), dran: s.dran, hand: s.hand.slice(), nimm: s.nimm, ohne: s.ohne, zuege: s.zuege }; }
  // Olle ganzn Züg { von, nach, weg } (weg = -1, wenn koa Mühle)
  function olleZuege(s) {
    var w = s.dran, l = [], von = [];
    if (phase(s, w) === 'setz') von = [-1];
    else for (var i = 0; i < 24; i++) if (s.b[i] === w) von.push(i);
    von.forEach(function (v) {
      var zl = v < 0 ? s.b.map(function (x, i) { return x ? -1 : i; }).filter(function (i) { return i >= 0; }) : ziele(s, v);
      zl.forEach(function (n) {
        var k = kopie(s);
        if (zug(k, v, n)) wegnehmbar(k, 3 - w).forEach(function (p) { l.push({ von: v, nach: n, weg: p }); });
        else l.push({ von: v, nach: n, weg: -1 });
      });
    });
    return l;
  }
  function fuehr(s, z) { zug(s, z.von, z.nach); if (z.weg >= 0) nimm(s, z.weg); return s; }
  function offeneMuehl(s, w) {   // Zwoara mit freiem drittn Punkt
    var n = 0;
    MUEHLN.forEach(function (m) { var a = 0, f = 0; m.forEach(function (p) { if (s.b[p] === w) a++; else if (!s.b[p]) f++; }); if (a === 2 && f === 1) n++; });
    return n;
  }
  function bewert(s, ich) {
    var du = 3 - ich, g = sieger(s);
    if (g === ich) return 10000; if (g === du) return -10000; if (g === 0) return 0;
    var st = (zahl(s, ich) + s.hand[ich]) - (zahl(s, du) + s.hand[du]);
    var mob = 0;
    if (!s.hand[ich] && !s.hand[du]) { var a = s.dran; s.dran = ich; var mi = olleZuege(s).length; s.dran = du; var md = olleZuege(s).length; s.dran = a; mob = mi - md; }
    return st * 60 + (offeneMuehl(s, ich) - offeneMuehl(s, du)) * 12 + mob * 2;
  }
  function minimax(s, tief, al, be, ich, budget) {
    var g = sieger(s);
    if (g !== null || !tief || budget.n <= 0) return bewert(s, ich) + (g !== null && g !== 0 ? (g === ich ? tief : -tief) : 0);
    var l = olleZuege(s), max = s.dran === ich, best = max ? -Infinity : Infinity;
    for (var i = 0; i < l.length; i++) {
      budget.n--;
      var v = minimax(fuehr(kopie(s), l[i]), tief - 1, al, be, ich, budget);
      if (max) { if (v > best) best = v; if (best > al) al = best; } else { if (v < best) best = v; if (best < be) be = best; }
      if (al >= be) break;
    }
    return best;
  }
  function bot(s, stufe) {
    var ich = s.dran, du = 3 - ich, l = olleZuege(s);
    if (!l.length) return null;
    // a Mühle zua, wenn's geht
    var mit = l.filter(function (z) { return z.weg >= 0; });
    if (stufe !== 'schwer') {
      if (mit.length && Math.random() < .85) return mit[Math.floor(Math.random() * mit.length)];
      // a offne Mühle vom andern zuamacha (setzn) bzw. ned glei a Mühle hergebn
      var sicher = l.filter(function (z) { var k = fuehr(kopie(s), z); return !olleZuege(k).some(function (y) { return y.weg >= 0; }); });
      if (sicher.length && Math.random() < .7) return sicher[Math.floor(Math.random() * sicher.length)];
      return l[Math.floor(Math.random() * l.length)];
    }
    var tief = phase(s, ich) === 'spring' || phase(s, du) === 'spring' ? 2 : 3, budget = { n: 60000 }, best = l[0], bv = -Infinity;
    // Reihnfolg mischn, damit er ned immer gleich spuit
    l.sort(function () { return Math.random() - .5; });
    l.sort(function (a, b) { return (b.weg >= 0) - (a.weg >= 0); });
    for (var i = 0; i < l.length; i++) {
      var v = minimax(fuehr(kopie(s), l[i]), tief - 1, -Infinity, Infinity, ich, budget);
      if (v > bv) { bv = v; best = l[i]; }
    }
    return best;
  }
  var logik = { XY: XY, NACHB: NACHB, MUEHLN: MUEHLN, REMIS: REMIS, neu: neu, zahl: zahl, phase: phase, inMuehle: inMuehle, wegnehmbar: wegnehmbar,
    ziele: ziele, zug: zug, nimm: nimm, sieger: sieger, olleZuege: olleZuege, fuehr: fuehr, kopie: kopie, bot: bot };

  // ---- Oberfläche: Brettl mit 24 Punktn (Knöpf), Stoa ois eigne Elemente, de si zum Ziel bewegn
  var el = null, ctx = null, S = null, aktiv = false, sperr = false, wahl = -1, botT = 0, auT = 0, stoa = {}, sid = 0, nochWeg = -1;
  function istBot(i) { return !!(ctx && ctx.bot && i === 1); }
  function nam(w) { return istBot(w - 1) ? 'Dr Bot' : ctx.leit[w - 1]; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var RAND = 11, SP = 78;   // Punkt in % vom Brettl (innerhalb vom Rahmen)
  function pos(p) { return { l: (RAND + XY[p][0] / 6 * SP) + '%', t: (RAND + XY[p][1] / 6 * SP) + '%' }; }
  function start(e, c) {
    stop();
    el = e; ctx = c; S = neu(); S.dran = (c.beginnt || 0) + 1; aktiv = true; sperr = false; wahl = -1; stoa = {};
    var lin = '', pk = '';
    var q = function (v) { return RAND + v / 6 * SP; };
    [[0, 6], [1, 5], [2, 4]].forEach(function (r) { lin += '<rect x="' + q(r[0]) + '" y="' + q(r[0]) + '" width="' + (q(r[1]) - q(r[0])) + '" height="' + (q(r[1]) - q(r[0])) + '"/>'; });
    lin += '<line x1="' + q(3) + '" y1="' + q(0) + '" x2="' + q(3) + '" y2="' + q(2) + '"/><line x1="' + q(3) + '" y1="' + q(4) + '" x2="' + q(3) + '" y2="' + q(6) + '"/>' +
      '<line x1="' + q(0) + '" y1="' + q(3) + '" x2="' + q(2) + '" y2="' + q(3) + '"/><line x1="' + q(4) + '" y1="' + q(3) + '" x2="' + q(6) + '" y2="' + q(3) + '"/>';
    XY.forEach(function (xy, p) { lin += '<circle cx="' + q(xy[0]) + '" cy="' + q(xy[1]) + '" r="1.6"/>'; var o = pos(p); pk += '<button type="button" class="smu-p" data-p="' + p + '" style="left:' + o.l + ';top:' + o.t + '" aria-label="Punkt ' + (p + 1) + '"></button>'; });
    el.innerHTML = '<div class="smu">' + vorrat(2) +
      '<div class="smu-brett" id="smuBrett"><svg class="smu-lin" viewBox="0 0 100 100" aria-hidden="true">' + lin + '</svg>' + pk + '<div class="smu-stoa" id="smuStoa"></div></div>' +
      vorrat(1) + '<p class="smu-txt" id="smuTxt"></p></div>';
    el.querySelector('#smuBrett').addEventListener('click', function (ev) { var t = ev.target.closest('[data-p]'); if (t) tippe(+t.getAttribute('data-p')); });
    groesse(); window.addEventListener('resize', groesse);
    zeichne(); dran();
  }
  function vorrat(w) { return '<div class="smu-vor smu-v' + w + '" id="smuV' + w + '"></div>'; }
  function groesse() {
    if (!el || !aktiv) return;
    var w = el.clientWidth - 16, h = el.clientHeight - 140;
    el.style.setProperty('--smu-g', Math.max(220, Math.min(w, h, 560)) + 'px');
  }
  function stoaEl(w) {
    var d = document.createElement('i'); d.className = 'smu-s smu-s' + w; d.setAttribute('data-id', ++sid);
    return d;
  }
  // Stoa-Elemente an S.b anpassn (neie dazua, weggnommane weg); bewegt werd in tippe()
  function zeichne() {
    var box = el.querySelector('#smuStoa'), da = {};
    for (var p = 0; p < 24; p++) {
      var w = S.b[p], d = stoa[p];
      if (d && (!w || +d.getAttribute('data-w') !== w)) { d.remove(); delete stoa[p]; d = null; }
      if (w && !d) { d = stoaEl(w); d.setAttribute('data-w', w); var o = pos(p); d.style.left = o.l; d.style.top = o.t; box.appendChild(d); stoa[p] = d; d.classList.add('smu-neu'); }
      if (d) { d.classList.toggle('smu-wahl', p === wahl); d.classList.toggle('smu-weg', !!(S.nimm && S.b[p] === 3 - S.dran && wegnehmbar(S, 3 - S.dran).indexOf(p) >= 0) && !istBot(S.dran - 1)); da[p] = 1; }
    }
    // Ziele zoagn
    var zl = wahl >= 0 ? ziele(S, wahl) : [];
    el.querySelectorAll('.smu-p').forEach(function (b) { b.classList.toggle('smu-ziel', zl.indexOf(+b.getAttribute('data-p')) >= 0); });
    [1, 2].forEach(function (w) {
      var v = el.querySelector('#smuV' + w), h = '';
      for (var k = 0; k < S.hand[w]; k++) h += '<i class="smu-s smu-s' + w + ' smu-mini"></i>';
      v.innerHTML = '<span class="smu-vn">' + esc(nam(w)) + '</span><span class="smu-vs">' + h + '</span><span class="smu-vz">' + (S.hand[w] ? S.hand[w] + ' zum Setza' : zahl(S, w) + ' auf em Brettle') + '</span>';
      v.classList.toggle('dran', S.dran === w);
    });
  }
  function txt(t) { var e = el && el.querySelector('#smuTxt'); if (e) e.innerHTML = t; }
  function dran() {
    var w = S.dran, i = w - 1, ph = phase(S, w);
    var was = S.nimm ? 'Mühle! Nimm ' + esc(nam(3 - w)) + ' en Stoi weg.' : ph === 'setz' ? 'Setz en Stoi auf en freia Punkt.' : ph === 'spring' ? 'Bloß no 3 Stoi: du darfsch springa!' : 'Tipp en Stoi a, dann en freia Nochbarpunkt.';
    ctx.dran(i, istBot(i) ? (S.nimm ? 'Mühle! Dr Bot nimmt en Stoi …' : 'Dr Bot überlegt …') : S.nimm ? '<b>Mühle!</b> ' + esc(ctx.leit[i]) + ' nimmt en Stoi weg' : null);
    txt(istBot(i) ? '' : was);
    if (istBot(i)) {
      sperr = true;
      botT = setTimeout(function () {
        if (!aktiv) return;
        sperr = false;
        if (S.nimm) { var wl = wegnehmbar(S, 3 - S.dran); schlag(wl.indexOf(nochWeg) >= 0 ? nochWeg : wl[Math.floor(Math.random() * wl.length)], true); return; }
        var z = bot(S, ctx.bot);
        if (!z) return;
        nochWeg = z.weg;
        if (z.von >= 0) wahl = z.von;
        setz(z.von, z.nach, true);
      }, 700);
    }
  }
  function tippe(p) {
    if (!aktiv || sperr || istBot(S.dran - 1)) return;
    var w = S.dran;
    if (S.nimm) return schlag(p);
    if (phase(S, w) === 'setz') return setz(-1, p);
    if (S.b[p] === w) { wahl = wahl === p ? -1 : p; try { ctx.ton.tap(); } catch (e) {} zeichne(); return; }
    if (wahl >= 0 && !S.b[p]) return setz(wahl, p);
    try { ctx.ton.bonk(); } catch (e) {}
  }
  function setz(von, nach, vomBot) {
    var d = von >= 0 ? stoa[von] : null, w = S.dran;
    var m = zug(S, von, nach);
    if (m === null) { try { ctx.ton.bonk(); } catch (e) {} return; }
    wahl = -1; sperr = true;
    if (d) { delete stoa[von]; stoa[nach] = d; var o = pos(nach); d.style.left = o.l; d.style.top = o.t; }
    zeichne();
    try { ctx.ton.play('holzstoa', .9) || ctx.ton.klack(); } catch (e) {}
    auT = setTimeout(function () {
      if (!aktiv) return;
      sperr = false;
      if (m) {
        try { ctx.ton.play('kronkorken', .6); } catch (e) {}
        muehlBlitz(nach);
        if (vomBot) { dran(); return; }
      }
      weida();
    }, d ? 320 : 220);
    return w;
  }
  function muehlBlitz(p) {
    MUEHLN.forEach(function (m) {
      if (m.indexOf(p) >= 0 && S.b[m[0]] && S.b[m[0]] === S.b[m[1]] && S.b[m[1]] === S.b[m[2]]) m.forEach(function (q) { if (stoa[q]) { stoa[q].classList.remove('smu-blitz'); void stoa[q].offsetWidth; stoa[q].classList.add('smu-blitz'); } });
    });
  }
  function schlag(p, vomBot) {
    if (!nimm(S, p)) { try { ctx.ton.bonk(); } catch (e) {} return; }
    var d = stoa[p];
    if (d) { delete stoa[p]; d.classList.add('smu-raus'); setTimeout(function () { d.remove(); }, 400); }
    try { ctx.ton.play('bierdeckel', .8) || ctx.ton.plopp(); } catch (e) {}
    zeichne();
    weida();
  }
  function weida() {
    var g = sieger(S);
    if (g !== null) {
      sperr = true;
      el.querySelector('.smu').classList.add('smu-ende');
      if (g === 0) { ctx.dran(0, '50 Züg ohne Mühle: Unentschieda!'); txt(''); auT = setTimeout(function () { if (aktiv) ctx.fertig(null); }, 1000); return; }
      var verl = 3 - g, wie = !S.hand[verl] && zahl(S, verl) < 3 ? 'hot bloß no zwoi Stoi' : 'ka nemme zieha';
      ctx.dran(g - 1, '<b>' + esc(nam(g)) + '</b> gwinnt! ' + esc(nam(verl)) + ' ' + wie + '.');
      txt('');
      auT = setTimeout(function () { if (aktiv) ctx.fertig(g - 1); }, 1100);
      return;
    }
    zeichne(); dran();
  }
  function stop() {
    aktiv = false; clearTimeout(botT); clearTimeout(auT);
    window.removeEventListener('resize', groesse);
    if (el) el.innerHTML = '';
    el = null; stoa = {};
  }
  return {
    id: 'muehle', name: 'Mühle', e: '⚪', logik: logik, start: start, stop: stop,
    test: {
      stand: function () { return S && { b: S.b.slice(), dran: S.dran, hand: S.hand.slice(), nimm: S.nimm, sperr: sperr, ohne: S.ohne }; },
      tipp: function (p) { tippe(p); },
      // da Mensch-Spieler macht an ganzn Zug wia da leichte Bot (zum Durchspuin im Test)
      zugAuto: function () {
        if (!aktiv || sperr || istBot(S.dran - 1)) return false;
        if (S.nimm) { schlag(wegnehmbar(S, 3 - S.dran)[0]); return true; }
        var z = bot(S, 'leicht'); if (!z) return false;
        if (z.von >= 0) { wahl = z.von; }
        setz(z.von, z.nach); return true;
      }
    }
  };
})();
