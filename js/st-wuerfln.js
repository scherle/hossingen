/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Wirtshaus-Würfln (Steffen, 31.12.2026, Paket 1). 1–4 Leit, offn am Tisch.
   Fünf Würfl, bis zu drei Würf, Würfl antippn = haltn. Danach muass a Zeil am Zettl her (aa mit 0).
   13 Zeiln: Oaser … Sechser (+35, wenn obn 63 zamkemma), Drei Gleiche, Vier Gleiche (Summe), Voies Haus 25, Kloane Straß 30,
   Große Straß 40, Stammtisch! (fünf gleiche) 50, Wurscht (Summe). Meiste Punkt gwinnt, gleich = unentschiedn. Alloa spuin zählt ned. */
var StWuerfln = (function () {
  // ---- Logik (tests/stammtisch-logik.test.js)
  var ZEILN = [
    { k: '1', n: 'Einser' }, { k: '2', n: 'Zwoier' }, { k: '3', n: 'Dreier' }, { k: '4', n: 'Vierer' }, { k: '5', n: 'Fünfer' }, { k: '6', n: 'Sechser' },
    { k: '3g', n: 'Drei Gleiche' }, { k: '4g', n: 'Vier Gleiche' }, { k: 'fh', n: 'Volls Haus' }, { k: 'ks', n: 'Kleine Stroß' },
    { k: 'gs', n: 'Große Stroß' }, { k: 'st', n: 'Stammtisch!' }, { k: 'wu', n: 'Wurscht' }
  ];
  var BONUS = 35, GRENZ = 63;
  function zaehl(w) { var c = [0, 0, 0, 0, 0, 0, 0]; w.forEach(function (x) { c[x]++; }); return c; }
  function summ(w) { return w.reduce(function (a, b) { return a + b; }, 0); }
  function folge(c, len) { var r = 0; for (var i = 1; i <= 6; i++) { r = c[i] ? r + 1 : 0; if (r >= len) return true; } return false; }
  function punkte(k, w) {
    var c = zaehl(w), m = Math.max.apply(null, c);
    if (/^[1-6]$/.test(k)) return c[+k] * +k;
    if (k === '3g') return m >= 3 ? summ(w) : 0;
    if (k === '4g') return m >= 4 ? summ(w) : 0;
    if (k === 'fh') return c.indexOf(3) > 0 && c.indexOf(2) > 0 ? 25 : 0;
    if (k === 'ks') return folge(c, 4) ? 30 : 0;
    if (k === 'gs') return folge(c, 5) ? 40 : 0;
    if (k === 'st') return m === 5 ? 50 : 0;
    if (k === 'wu') return summ(w);
    return 0;
  }
  function summe(z) {
    var obn = 0, untn = 0;
    ZEILN.forEach(function (r, i) { var v = z[r.k]; if (v == null) return; if (i < 6) obn += v; else untn += v; });
    var bonus = obn >= GRENZ ? BONUS : 0;
    return { obn: obn, bonus: bonus, untn: untn, gesamt: obn + bonus + untn };
  }
  function voll(z) { return ZEILN.every(function (r) { return z[r.k] != null; }); }
  function sieger(zettl) {
    var s = zettl.map(function (z) { return summe(z).gesamt; }), m = Math.max.apply(null, s), l = [];
    s.forEach(function (x, i) { if (x === m) l.push(i); });
    return l.length === 1 ? l[0] : null;
  }
  var logik = { ZEILN: ZEILN, punkte: punkte, summe: summe, voll: voll, sieger: sieger };

  // ---- Oberfläche
  var el = null, ctx = null, aktiv = false, T = [], S = null, zwang = [];
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function spaeter(f, ms) { T.push(setTimeout(function () { if (aktiv) f(); }, ms)); }
  function ton(n, v) { try { return ctx.ton.play(n, v == null ? .9 : v); } catch (e) { return false; } }

  function start(e, c) {
    el = e; ctx = c; aktiv = true; T = [];
    S = { zettl: ctx.leit.map(function () { return {}; }), dran: ctx.beginnt % ctx.leit.length, w: [0, 0, 0, 0, 0], halt: [false, false, false, false, false], n: 0, phase: 'zug' };
    el.innerHTML = '<div class="sz st-n' + ctx.leit.length + '"><div class="sz-tisch"><div class="sz-brett"></div><div class="sz-w"></div></div><div class="sz-txt"></div><div class="sz-knoepf"></div><div class="sz-zettl"></div></div>';
    el.querySelector('.sz-w').addEventListener('click', halt);
    el.querySelector('.sz-zettl').addEventListener('click', eintrag);
    zugStart();
  }
  function zettl() {
    var dran = S.phase === 'ende' ? -1 : S.dran, vor = S.n > 0 && S.phase === 'zug';
    var kopf = '<tr><th></th>' + ctx.leit.map(function (n, i) { return '<th class="st-f' + (i + 1) + (i === dran ? ' dran' : '') + '">' + ctx.kopf(n) + '<span>' + esc(n) + '</span></th>'; }).join('') + '</tr>';
    var zeil = function (r, ri) {
      return '<tr' + (ri === 6 ? ' class="sz-trenn"' : '') + '><td class="sz-zn">' + esc(r.n) + '</td>' + ctx.leit.map(function (n, i) {
        var v = S.zettl[i][r.k];
        if (v != null) return '<td class="sz-v' + (v === 0 ? ' null' : '') + '">' + (v === 0 ? '–' : v) + '</td>';
        if (i === dran && vor) { var p = punkte(r.k, S.w); return '<td><button type="button" class="sz-neu' + (p ? '' : ' null') + '" data-k="' + r.k + '">' + p + '</button></td>'; }
        return '<td></td>';
      }).join('') + '</tr>';
    };
    var summ = function (txt, f, cls) { return '<tr class="' + cls + '"><td class="sz-zn">' + txt + '</td>' + S.zettl.map(function (z) { return '<td>' + f(summe(z)) + '</td>'; }).join('') + '</tr>'; };
    el.querySelector('.sz-zettl').innerHTML = '<table>' + kopf + ZEILN.slice(0, 6).map(zeil).join('') +
      summ('Obn (ab 63: +35)', function (s) { return s.obn + (s.bonus ? ' <small>+35</small>' : ''); }, 'sz-zw') +
      ZEILN.slice(6).map(function (r, i) { return zeil(r, i + 6); }).join('') +
      summ('Gesamt', function (s) { return '<b>' + s.gesamt + '</b>'; }, 'sz-ges') + '</table>';
  }
  function knoepf(h) { el.querySelector('.sz-knoepf').innerHTML = h; el.querySelectorAll('.sz-knoepf [data-a]').forEach(function (b) { b.addEventListener('click', klick); }); }
  function txt(h) { el.querySelector('.sz-txt').innerHTML = h; }
  function zeig(roll) {
    var darf = S.phase === 'zug' && S.n > 0 && S.n < 3;
    el.querySelector('.sz-w').innerHTML = StWuerfel.html(S.n ? S.w : [0, 0, 0, 0, 0], { gehalten: S.halt, roll: roll, aus: !darf });
  }
  function zugStart() {
    S.phase = 'zug'; S.w = [0, 0, 0, 0, 0]; S.halt = [false, false, false, false, false]; S.n = 0;
    var i = S.dran, rest = ZEILN.filter(function (r) { return S.zettl[i][r.k] == null; }).length;
    ctx.dran(i, '<b>' + esc(ctx.leit[i]) + '</b> isch dra');
    zeig(false); zettl();
    txt(ctx.leit.length > 1 ? '📱 Handy an <b>' + esc(ctx.leit[i]) + '</b> · no ' + rest + ' Zeila' : 'No ' + rest + ' Zeila auf em Zettel');
    knoepf('<button class="btn big" data-a="wurf">🎲 Würfla</button>');
  }
  function klick(e) {
    if (!aktiv) return;
    try { ctx.ton.unlock(); } catch (x) {}
    if (e.currentTarget.getAttribute('data-a') === 'wurf') wurf();
  }
  function halt(e) {
    var b = e.target.closest && e.target.closest('[data-wi]');
    if (!b || !aktiv || S.phase !== 'zug' || !S.n || S.n >= 3) return;
    var i = +b.getAttribute('data-wi');
    S.halt[i] = !S.halt[i]; ctx.ton.tap();
    zeig(false); knoepfZug();
  }
  function wurf() {
    if (S.phase !== 'zug' || S.n >= 3 || S.halt.every(Boolean)) return;
    var neu = zwang.length ? zwang.shift() : StWuerfel.wurf(5);
    S.w = S.w.map(function (w, i) { return S.halt[i] ? w : neu[i]; });
    S.n++;
    ton('wuerfel_rollen', .9) || ctx.ton.klack();
    zeig(true); zettl();
    if (punkte('st', S.w)) { txt('<span class="sk-gross">🍻 Stammtisch!</span>'); ton('menge_jubel', .7); }
    else txt(S.n < 3 ? 'Würfl antippa = bhalta, dann nomol. Oder glei a Zeil auf em Zettel antippa.' : 'Jetzt a Zeil auf em Zettel antippa.');
    knoepfZug();
  }
  function knoepfZug() {
    if (S.n >= 3) { knoepf('<p class="sz-hin">👇 Zeil aussuacha</p>'); return; }
    knoepf('<button class="btn" data-a="wurf"' + (S.halt.every(Boolean) ? ' disabled' : '') + '>🎲 Nomol (' + (S.n + 1) + '/3)</button>');
  }
  function eintrag(e) {
    var b = e.target.closest && e.target.closest('[data-k]');
    if (!b || !aktiv || S.phase !== 'zug' || !S.n) return;
    var k = b.getAttribute('data-k'), i = S.dran;
    if (S.zettl[i][k] != null) return;
    var p = punkte(k, S.w);
    S.zettl[i][k] = p;
    if (p) ton('stift', .7) || ctx.ton.tap(); else ctx.ton.tap();
    S.phase = 'gschriebn';
    zettl(); knoepf('');
    if (S.zettl.every(voll)) {
      S.phase = 'ende'; zettl();
      var sg = sieger(S.zettl);
      if (ctx.leit.length === 1) sg = 0;
      txt('Zettel voll!');
      spaeter(function () { ctx.fertig(sg, liste()); }, 1500);
      return;
    }
    spaeter(function () { S.dran = (S.dran + 1) % ctx.leit.length; zugStart(); }, 700);
  }
  function liste() {
    return ctx.leit.map(function (n, i) { return { n: n, p: summe(S.zettl[i]).gesamt }; }).sort(function (a, b) { return b.p - a.p; })
      .map(function (x) { return { n: x.n, t: x.p + ' Punkte' }; });
  }
  function stop() { aktiv = false; T.forEach(clearTimeout); T = []; if (el) el.innerHTML = ''; el = null; }
  return {
    id: 'wuerfln', name: 'Wirtshaus-Würfla', e: '🎲', logik: logik, start: start, stop: stop,
    test: {
      stand: function () { return S && { phase: S.phase, dran: S.dran, n: S.n, w: S.w.slice(), zettl: JSON.parse(JSON.stringify(S.zettl)) }; },
      zwing: function (l) { zwang = l.slice(); },
      fuell: function (i) { if (!S) return; ZEILN.slice(1).forEach(function (r) { if (S.zettl[i][r.k] == null) S.zettl[i][r.k] = 0; }); zettl(); }
    }
  };
})();
