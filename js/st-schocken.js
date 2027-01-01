/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Schocken (Steffen, 31.12.2026, Paket 1). 2–8 Leit, offn am Tisch, koa Spickschutz.
   Drei Würfl, bis zu drei Würf, Würfl antippn = beiseitlegn. Da Erste in da Rundn gibt de Wurfzahl vor.
   Rang: Schock aus (1-1-1) > Schock 6 … 2 (1-1-x, x Deckl) > General 666 … 222 (3) > Straß 456 … 123 (2) > da Rest nach Augen (1).
   Gleich guad: mehr Würf verliert, dann wer später dran war. Da Schlechteste kriagt de Deckl vom Bestn aus'm Topf (13), Schock aus = da ganze Rest.
   Topf leer = Schluss, wer de wenigstn Deckl hod, gwinnt (gleich = unentschiedn). Da Verlierer fangt de nächste Rundn o. */
var StSchocken = (function () {
  // ---- Logik (tests/stammtisch-logik.test.js)
  var TOPF = 13;
  function bewert(w) {
    var s = w.slice().sort(function (a, b) { return b - a; });
    if (s[0] === 1) return { art: 'schockaus', deckl: TOPF, rang: 1000, n: 'Schock aus!' };
    if (s[1] === 1 && s[2] === 1) return { art: 'schock', deckl: s[0], rang: 900 + s[0], n: 'Schock ' + s[0] };
    if (s[0] === s[2]) return { art: 'general', deckl: 3, rang: 800 + s[0], n: 'General ' + s[0] + s[0] + s[0] };
    if (s[0] - s[1] === 1 && s[1] - s[2] === 1) return { art: 'strasse', deckl: 2, rang: 700 + s[0], n: 'Straß ' + s[2] + '-' + s[1] + '-' + s[0] };
    return { art: 'zahl', deckl: 1, rang: s[0] * 100 + s[1] * 10 + s[2], n: s.join('-') };
  }
  // wuerfe: [{ rang, n (Würf), ord (Reihnfolg in da Rundn) }] → Index vom Schlechtestn / Bestn
  function schlechter(a, b) { return a.rang !== b.rang ? a.rang < b.rang : a.n !== b.n ? a.n > b.n : a.ord > b.ord; }
  function verlierer(wuerfe) { var j = 0; for (var i = 1; i < wuerfe.length; i++) if (schlechter(wuerfe[i], wuerfe[j])) j = i; return j; }
  function bester(wuerfe) { var j = 0; for (var i = 1; i < wuerfe.length; i++) if (schlechter(wuerfe[j], wuerfe[i])) j = i; return j; }
  function sieger(deckl) {
    var m = Math.min.apply(null, deckl), l = []; deckl.forEach(function (d, i) { if (d === m) l.push(i); });
    return l.length === 1 ? l[0] : null;
  }
  var logik = { TOPF: TOPF, bewert: bewert, verlierer: verlierer, bester: bester, sieger: sieger };

  // ---- Oberfläche
  var el = null, ctx = null, aktiv = false, T = [], S = null, zwang = [];
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function spaeter(f, ms) { T.push(setTimeout(function () { if (aktiv) f(); }, ms)); }
  function ton(n, v) { try { return ctx.ton.play(n, v == null ? .9 : v); } catch (e) { return false; } }

  function start(e, c) {
    el = e; ctx = c; aktiv = true; T = [];
    var d = []; ctx.leit.forEach(function () { d.push(0); });
    S = { deckl: d, topf: TOPF, anf: ctx.beginnt % ctx.leit.length, ord: 0, max: 3, wuerfe: [], w: [0, 0, 0], halt: [false, false, false], n: 0, phase: '' };
    el.innerHTML = '<div class="sk"><div class="sk-leit"></div><div class="sk-topf"></div><div class="sk-tisch"><div class="sk-brett"></div><div class="sk-w"></div></div><div class="sk-txt"></div><div class="sk-knoepf"></div><ol class="sk-rundn"></ol></div>';
    el.querySelector('.sk-w').addEventListener('click', halt);
    zugStart();
  }
  function wer() { return (S.anf + S.ord) % ctx.leit.length; }
  function leit() {
    var dran = S.phase === 'ende' ? -1 : wer();
    el.querySelector('.sk-leit').innerHTML = ctx.leit.map(function (n, i) {
      return '<div class="sk-p st-f' + (i + 1) + (i === dran ? ' dran' : '') + '">' + ctx.kopf(n) + '<span class="sk-n">' + esc(n) + '</span><span class="sk-d"><i></i>' + S.deckl[i] + '</span></div>';
    }).join('');
    el.querySelector('.sk-topf').innerHTML = '<i></i> Im Topf: <b>' + S.topf + '</b>';
    el.querySelector('.sk-rundn').innerHTML = S.wuerfe.map(function (x) {
      return '<li class="st-f' + (x.i + 1) + '">' + ctx.kopf(ctx.leit[x.i]) + '<span>' + esc(ctx.leit[x.i]) + '</span><b>' + esc(x.b.n) + '</b><small>' + x.n + '×</small></li>';
    }).join('');
  }
  function knoepf(h) { el.querySelector('.sk-knoepf').innerHTML = h; el.querySelectorAll('.sk-knoepf [data-a]').forEach(function (b) { b.addEventListener('click', klick); }); }
  function txt(h) { el.querySelector('.sk-txt').innerHTML = h; }
  function zeig(roll) {
    var darf = S.phase === 'zug' && S.n > 0 && S.n < S.max;
    el.querySelector('.sk-w').innerHTML = S.n ? StWuerfel.html(S.w, { gehalten: S.halt, roll: roll, aus: !darf }) : StWuerfel.html([0, 0, 0], { aus: true });
  }
  function zugStart() {
    S.phase = 'zug'; S.w = [0, 0, 0]; S.halt = [false, false, false]; S.n = 0;
    var i = wer();
    ctx.dran(i, '<b>' + esc(ctx.leit[i]) + '</b> isch dra');
    leit(); zeig(false);
    txt(S.ord === 0 ? '📱 Handy an <b>' + esc(ctx.leit[i]) + '</b>. Du fangsch a und gibsch vor, wie oft gwürflt wird.' : '📱 Handy an <b>' + esc(ctx.leit[i]) + '</b>. Höchstens ' + S.max + (S.max === 1 ? ' Wurf.' : ' Würf.'));
    knoepf('<button class="btn big" data-a="wurf">🎲 Würfla</button>');
  }
  function klick(e) {
    if (!aktiv) return;
    var a = e.currentTarget.getAttribute('data-a');
    try { ctx.ton.unlock(); } catch (x) {}
    if (a === 'wurf') return wurf();
    if (a === 'steh') return steh();
    if (a === 'weida') return S.weida && S.weida();
  }
  function halt(e) {
    var b = e.target.closest && e.target.closest('[data-wi]');
    if (!b || !aktiv || S.phase !== 'zug' || !S.n || S.n >= S.max) return;
    var i = +b.getAttribute('data-wi');
    S.halt[i] = !S.halt[i]; ctx.ton.tap();
    zeig(false); knoepfZug();
  }
  function wurf() {
    if (S.phase !== 'zug' || S.n >= S.max || S.halt.every(Boolean)) return;
    var neu = zwang.length ? zwang.shift() : StWuerfel.wurf(3);
    S.w = S.w.map(function (w, i) { return S.halt[i] ? w : neu[i]; });
    S.n++;
    ton('wuerfel_rollen', .9) || ctx.ton.klack();
    zeig(true);
    var b = bewert(S.w);
    if (b.art === 'schockaus') { txt('<span class="sk-gross">🔥 Schock aus!</span>'); ton('menge_jubel', .7); knoepf(''); S.phase = 'warte'; spaeter(steh, 1400); return; }
    if (S.n >= S.max) { S.phase = 'warte'; txt('<span class="sk-gross">' + esc(b.n) + '</span>'); knoepf(''); spaeter(steh, 1300); return; }
    txt('<span class="sk-gross">' + esc(b.n) + '</span><br><small>Würfl antippa = beiseitlega</small>');
    knoepfZug();
  }
  function knoepfZug() {
    var alle = S.halt.every(Boolean);
    knoepf('<div class="row"><button class="btn ghost" data-a="steh">✋ Stande lassa</button><button class="btn" data-a="wurf"' + (alle ? ' disabled' : '') + '>🎲 Nomol (' + (S.n + 1) + '/' + S.max + ')</button></div>');
  }
  function steh() {
    if (!aktiv || (S.phase !== 'zug' && S.phase !== 'warte') || !S.n) return;
    S.phase = 'gstandn';
    if (S.ord === 0) S.max = S.n;
    S.wuerfe.push({ i: wer(), w: S.w.slice(), n: S.n, ord: S.ord, b: bewert(S.w), rang: bewert(S.w).rang });
    S.ord++;
    ctx.ton.tap();
    if (S.ord >= ctx.leit.length) return rundnEnde();
    zugStart();
  }
  function rundnEnde() {
    S.phase = 'rundn';
    var v = verlierer(S.wuerfe), b = bester(S.wuerfe), los = S.wuerfe[v].i, gut = S.wuerfe[b];
    var anz = Math.min(gut.b.deckl, S.topf);
    S.deckl[los] += anz; S.topf -= anz;
    leit();
    el.querySelectorAll('.sk-rundn li')[v].classList.add('verlorn');
    el.querySelectorAll('.sk-rundn li')[b].classList.add('best');
    ton('bierdeckel', .9) || ctx.ton.plopp();
    if (gut.b.art === 'schockaus') ton('menge_jubel', .7); else if (anz >= 3) ton('menge_prost', .6);
    ctx.dran(los, '<b>' + esc(ctx.leit[los]) + '</b> kriegt ' + anz + ' Deckel');
    txt('<b>' + esc(ctx.leit[los]) + '</b> kriegt <span class="sk-gross">' + anz + ' Deckel</span><br><small>' + esc(gut.b.n) + ' vom ' + esc(ctx.leit[gut.i]) + '</small>');
    S.wuerfe = S.wuerfe;   // bleibt zum Oschaun stehn, bis Weida
    if (S.topf <= 0) {
      S.phase = 'ende'; knoepf('');
      var sg = sieger(S.deckl);
      spaeter(function () { ctx.fertig(sg, liste()); }, 2400);
      return;
    }
    S.weida = function () { S.weida = null; ctx.ton.tap(); S.anf = los; S.ord = 0; S.max = 3; S.wuerfe = []; zugStart(); };
    knoepf('<button class="btn big" data-a="weida">Nächste Runde ➜</button>');
  }
  function liste() {
    return ctx.leit.map(function (n, i) { return { n: n, d: S.deckl[i] }; }).sort(function (a, b) { return a.d - b.d; })
      .map(function (x) { return { n: x.n, t: x.d + ' Deckel' }; });
  }
  function stop() { aktiv = false; T.forEach(clearTimeout); T = []; if (el) el.innerHTML = ''; el = null; }
  return {
    id: 'schocken', name: 'Schocken', e: '🍺', logik: logik, start: start, stop: stop,
    test: { stand: function () { return S && { phase: S.phase, wer: wer(), deckl: S.deckl.slice(), topf: S.topf, n: S.n, max: S.max }; }, zwing: function (l) { zwang = l.slice(); } }
  };
})();
