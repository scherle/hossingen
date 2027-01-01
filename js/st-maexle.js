/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Mäxle (Steffen, 31.12.2026, Paket 1). 2–8 Leit, oa Handy, reihum.
   Heimlich unterm Becher würfln, ansagn (wahr oder gschwindlt), da Nächste glaubt's (und würfelt selba, muass höher ansagn) oder deckt auf.
   Gschwindlt = da Ansager verliert an Bierdeckl, sonst da Aufdecker. Mäxle kost 2. Wer koan Deckl mehr hod, is draußn, da Letzte gwinnt.
   Rang: 21 Mäxle > Pasch 66 … 11 > 65 … 31 (höhere Zahl vorn). Rahmen, Weitergebn und Sieger-Blatt: stammtisch.js. */
var StMaexle = (function () {
  // ---- Logik (tests/stammtisch-logik.test.js)
  var WERTE = [31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65, 11, 22, 33, 44, 55, 66, 21];   // aufsteigend
  var DECKL = 3;
  function wert(a, b) { var h = Math.max(a, b), l = Math.min(a, b); return h === 2 && l === 1 ? 21 : h * 10 + l; }
  function rang(w) { return WERTE.indexOf(w); }
  function hoeher(w, vor) { return vor == null || rang(w) > rang(vor); }
  function erlaubt(vor) { return WERTE.filter(function (w) { return hoeher(w, vor); }); }
  // Wer verliert beim Aufdecka? echt mindestens so guad wia ogsagt = da Aufdecker
  function verlierer(ansage, echt) { return rang(echt) >= rang(ansage) ? 'aufdecker' : 'ansager'; }
  function kost(ansage) { return ansage === 21 ? 2 : 1; }
  function naechst(deckl, i) { var n = deckl.length; for (var k = 1; k <= n; k++) { var j = (i + k) % n; if (deckl[j] > 0) return j; } return -1; }
  function lebend(deckl) { return deckl.filter(function (d) { return d > 0; }).length; }
  function nam(w) { return w === 21 ? 'Mäxle' : w % 11 === 0 ? 'Pasch ' + (w / 11) : String(w); }
  var logik = { WERTE: WERTE, DECKL: DECKL, wert: wert, rang: rang, hoeher: hoeher, erlaubt: erlaubt, verlierer: verlierer, kost: kost, naechst: naechst, lebend: lebend, nam: nam };

  // ---- Oberfläche
  var el = null, ctx = null, aktiv = false, T = [], S = null, zwang = [];
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function spaeter(f, ms) { T.push(setTimeout(function () { if (aktiv) f(); }, ms)); }
  function ton(n, v) { try { return ctx.ton.play(n, v == null ? .9 : v); } catch (e) { return false; } }
  function wuerfl() { return zwang.length ? zwang.shift() : StWuerfel.wurf(2); }

  function start(e, c) {
    el = e; ctx = c; aktiv = true; T = [];
    var d = []; ctx.leit.forEach(function () { d.push(DECKL); });
    S = { deckl: d, dran: ctx.beginnt % ctx.leit.length, vor: null, w: null, phase: 'weiter', gschaut: false, txt: '' };
    el.innerHTML = '<div class="sm"><div class="sm-leit"></div><div class="sm-tisch"><div class="sm-brett"></div><div class="sm-w"></div><div class="sm-becher"></div></div><div class="sm-txt"></div><div class="sm-knoepf"></div></div>';
    leit();
    rundn(S.dran);
  }
  function leit() {
    el.querySelector('.sm-leit').innerHTML = ctx.leit.map(function (n, i) {
      var d = S.deckl[i], h = '';
      for (var k = 0; k < Math.max(d, 0); k++) h += '<i style="--k:' + k + '"></i>';
      return '<div class="sm-p st-f' + (i + 1) + (i === S.dran ? ' dran' : '') + (d <= 0 ? ' raus' : '') + '">' + ctx.kopf(n) + '<span class="sm-n">' + esc(n) + '</span><span class="sm-d" aria-label="' + d + ' Deckel">' + (d > 0 ? h : '❌') + '</span></div>';
    }).join('');
  }
  function knoepf(h) { el.querySelector('.sm-knoepf').innerHTML = h; el.querySelectorAll('.sm-knoepf [data-a], .sm-knoepf [data-ansage]').forEach(function (b) { b.addEventListener('click', klick); }); }
  function txt(h) { el.querySelector('.sm-txt').innerHTML = h; }
  function zeigWuerfl(w, roll) { el.querySelector('.sm-w').innerHTML = w ? StWuerfel.html(w, { aus: true, roll: roll }) : ''; }
  function becher(wie) { var b = el.querySelector('.sm-becher'); b.className = 'sm-becher' + (wie ? ' ' + wie : ''); }

  // Neie Rundn: koa Vorgänger-Ansag
  function rundn(i) { S.vor = null; weiter(i); }
  function weiter(i) {
    S.dran = i; S.phase = 'weiter'; S.w = null; S.gschaut = false;
    leit(); zeigWuerfl(null); becher(''); txt(''); knoepf('');
    ctx.dran(i, '<b>' + esc(ctx.leit[i]) + '</b> isch dra');
    ctx.weiter(i, function () { if (aktiv) zug(); });
  }
  function zug() {
    var i = S.dran, v = S.vor;
    if (!v) { S.phase = 'wuerfln'; txt('Neie Runde! Würfl und sag a Zahl a.'); knoepf('<button class="btn big" data-a="wuerfln">🎲 Würfla</button>'); return; }
    S.phase = 'glaubn';
    zeigWuerfl(null); becher('');
    txt('<b>' + esc(ctx.leit[v.von]) + '</b> sagt: <span class="sm-ansage">' + esc(nam(v.ansage)) + '</span>' + (v.ansage === 21 ? '<br><small>Gega a Mäxle hilft bloß no aufdecka.</small>' : '<br><small>Glaubsch\'s? Dann muasch du höher asaga.</small>'));
    knoepf('<div class="row"><button class="btn rot" data-a="aufdecka">👀 Aufdecka!</button>' + (v.ansage === 21 ? '' : '<button class="btn" data-a="glaub">🍺 Glaub i</button>') + '</div>');
  }
  function klick(e) {
    if (!aktiv) return;
    var b = e.currentTarget, a = b.getAttribute('data-a'), an = b.getAttribute('data-ansage');
    try { ctx.ton.unlock(); } catch (x) {}
    if (an) return ansagn(+an);
    if (a === 'wuerfln' || a === 'glaub') return wuerfln();
    if (a === 'lupfa') return lupfa();
    if (a === 'aufdecka') return aufdecka();
    if (a === 'weida') return S.naechst && S.naechst();
  }
  function wuerfln() {
    if (S.phase !== 'wuerfln' && S.phase !== 'glaubn') return;
    S.phase = 'schuettln'; knoepf(''); txt('');
    becher('schuettl'); ton('becher_schuetteln', .9) || ctx.ton.klack();
    S.w = wuerfl();
    spaeter(function () {
      becher('zua'); ton('becher_knall', 1) || ctx.ton.bonk();
      zeigWuerfl(S.w, false);
      S.phase = 'schaun';
      txt('Jetzt heimlich under da Becher gucka!');
      knoepf('<button class="btn big" data-a="lupfa">👀 Becher lupfa</button>');
    }, 750);
  }
  function lupfa() {
    if (S.phase !== 'schaun') return;
    var auf = !el.querySelector('.sm-becher').classList.contains('auf');
    becher(auf ? 'auf' : 'zua');
    if (auf) ctx.ton.tap();
    if (!S.gschaut) { S.gschaut = true; }
    var echt = wert(S.w[0], S.w[1]), erl = erlaubt(S.vor ? S.vor.ansage : null);
    txt((auf ? 'Du hosch: <span class="sm-ansage">' + esc(nam(echt)) + '</span>' : 'Becher isch zua.') + (S.vor ? '<br><small>Muass höher sei als ' + esc(nam(S.vor.ansage)) + (hoeher(echt, S.vor.ansage) ? '' : '. Do hilft bloß schwindla! 🤫') + '</small>' : ''));
    knoepf('<button class="btn ghost klein" data-a="lupfa">' + (auf ? '🙈 Becher zua' : '👀 Becher lupfa') + '</button>' +
      '<p class="sm-was">Was sagsch a?</p><div class="sm-grid">' + erl.slice().reverse().map(function (w) {
        return '<button type="button" class="sm-z' + (w === echt ? ' wahr' : '') + '" data-ansage="' + w + '"><b>' + w + '</b><small>' + (w === 21 ? 'Mäxle' : w % 11 === 0 ? 'Pasch' : '') + (w === echt && auf ? ' ✓' : '') + '</small></button>';
      }).join('') + '</div>');
  }
  function ansagn(w) {
    if (S.phase !== 'schaun' || !S.gschaut || !hoeher(w, S.vor ? S.vor.ansage : null)) return;
    S.phase = 'gsagt';
    S.vor = { ansage: w, echt: wert(S.w[0], S.w[1]), w: S.w.slice(), von: S.dran };
    becher('zua'); ton('becher_knall', .7) || ctx.ton.klack();
    txt('<b>' + esc(ctx.leit[S.dran]) + '</b> sagt: <span class="sm-ansage">' + esc(nam(w)) + '</span>');
    knoepf('');
    var j = naechst(S.deckl, S.dran);
    spaeter(function () { weiter(j); }, 1100);
  }
  function aufdecka() {
    if (S.phase !== 'glaubn') return;
    S.phase = 'aufdeckt';
    var v = S.vor, wer = verlierer(v.ansage, v.echt), los = wer === 'ansager' ? v.von : S.dran, k = kost(v.ansage);
    zeigWuerfl(v.w, false); becher('auf'); ctx.ton.tap();
    S.deckl[los] = Math.max(0, S.deckl[los] - k);
    spaeter(function () {
      ton('bierdeckel', .9) || ctx.ton.plopp();
      if (wer === 'ansager') ton('menge_jubel', .5); else ton('tuba_fail', .6);
      leit();
    }, 500);
    txt('Agsagt: <b>' + esc(nam(v.ansage)) + '</b> · Drunder: <span class="sm-ansage">' + esc(nam(v.echt)) + '</span><br>' +
      (wer === 'ansager' ? '🤥 Gschwindlt! <b>' + esc(ctx.leit[v.von]) + '</b>' : '😇 Hot gstimmt! <b>' + esc(ctx.leit[S.dran]) + '</b>') + ' verliert ' + (k === 2 ? 'zwoi Deckel' : 'en Deckel') + '.' +
      (S.deckl[los] <= 0 ? '<br><small>' + esc(ctx.leit[los]) + ' isch drauß!</small>' : ''));
    ctx.dran(los, '<b>' + esc(ctx.leit[los]) + '</b> verliert ' + (k === 2 ? 'zwoi Deckel' : 'en Deckel'));
    if (lebend(S.deckl) <= 1) {
      var sieger = naechst(S.deckl, los);
      knoepf('');
      spaeter(function () { ctx.fertig(sieger, liste(sieger)); }, 2200);
      return;
    }
    S.naechst = function () { S.naechst = null; ctx.ton.tap(); rundn(S.deckl[los] > 0 ? los : naechst(S.deckl, los)); };
    knoepf('<button class="btn big" data-a="weida">Weiter ➜</button>');
  }
  function liste(sieger) {
    return ctx.leit.map(function (n, i) { return { n: n, d: S.deckl[i], i: i }; })
      .sort(function (a, b) { return (b.i === sieger) - (a.i === sieger) || b.d - a.d; })
      .map(function (x) { return { n: x.n, t: x.d > 0 ? x.d + ' Deckel übrig' : 'drauß' }; });
  }
  function stop() { aktiv = false; T.forEach(clearTimeout); T = []; if (el) el.innerHTML = ''; el = null; }
  return {
    id: 'maexle', name: 'Mäxle', e: '🎲', logik: logik, start: start, stop: stop,
    test: { stand: function () { return S && { phase: S.phase, dran: S.dran, deckl: S.deckl.slice(), vor: S.vor }; }, zwing: function (l) { zwang = l.slice(); } }
  };
})();
