/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Käsekästchen (Steffen, 31.12.2026, Paket 2). 2–4 Leit offn auf oam Handy, a Bot ko mitspuin (Leicht/Schwer).
   Reihum an Strich zwischen zwoa Punkt ziagn. Wer a Kastl zuamacht, kriagt's und derf nomoi. De meistn Kastl gwinnan.
   Feld: zu zwoat 5 × 5 Kastl (ungrad, koa Unentschiedn), zu dritt und viert 6 × 6. Papier gmoit (img/st/kariert.jpg),
   Punkt und Strich im Code (Bleistift). logik is ohne Browser testbar. Striche: zerst waagrecht (R+1)·C, dann senkrecht R·(C+1). */
var StKaestchen = (function () {
  // ---- Logik
  function neu(c, r, n) {
    var s = { C: c, R: r, n: n || 2, dran: 0, l: [], k: [], zuege: 0 };
    var L = (r + 1) * c + r * (c + 1);
    for (var i = 0; i < L; i++) s.l.push(-1);
    for (i = 0; i < c * r; i++) s.k.push(-1);
    return s;
  }
  function groesse(n) { return n <= 2 ? [5, 5] : [6, 6]; }
  function waag(s) { return (s.R + 1) * s.C; }
  function seitn(s, b) {   // Striche ums Kastl b: obn, untn, links, rechts
    var r = Math.floor(b / s.C), c = b % s.C, H = waag(s);
    return [r * s.C + c, (r + 1) * s.C + c, H + r * (s.C + 1) + c, H + r * (s.C + 1) + c + 1];
  }
  function kastln(s, i) {   // Kastl, de an Strich i hänga
    var H = waag(s), l = [];
    if (i < H) { var r = Math.floor(i / s.C), c = i % s.C; if (r > 0) l.push((r - 1) * s.C + c); if (r < s.R) l.push(r * s.C + c); }
    else { var j = i - H, rr = Math.floor(j / (s.C + 1)), cc = j % (s.C + 1); if (cc > 0) l.push(rr * s.C + cc - 1); if (cc < s.C) l.push(rr * s.C + cc); }
    return l;
  }
  function zu(s, b) { return seitn(s, b).filter(function (i) { return s.l[i] >= 0; }).length; }
  // Strich ziagn: gibt de neu zuagmachtn Kastl zruck (leer = da Nächste is dran), null = geht ned
  function zug(s, i) {
    if (i < 0 || i >= s.l.length || s.l[i] >= 0) return null;
    s.l[i] = s.dran; s.zuege++;
    var neu = kastln(s, i).filter(function (b) { return zu(s, b) === 4 && s.k[b] < 0; });
    neu.forEach(function (b) { s.k[b] = s.dran; });
    if (!neu.length) s.dran = (s.dran + 1) % s.n;
    return neu;
  }
  function fertig(s) { return s.k.every(function (x) { return x >= 0; }); }
  function stand(s) { var p = []; for (var i = 0; i < s.n; i++) p.push(0); s.k.forEach(function (x) { if (x >= 0) p[x]++; }); return p; }
  function sieger(s) {   // Index oder null (gleich vui) – nur am End sinnvoll
    var p = stand(s), max = Math.max.apply(null, p), w = [];
    p.forEach(function (v, i) { if (v === max) w.push(i); });
    return w.length === 1 ? w[0] : null;
  }
  function kopie(s) { return { C: s.C, R: s.R, n: s.n, dran: s.dran, l: s.l.slice(), k: s.k.slice(), zuege: s.zuege }; }
  function frei(s) { var l = []; for (var i = 0; i < s.l.length; i++) if (s.l[i] < 0) l.push(i); return l; }
  function nimmt(s, i) { return kastln(s, i).some(function (b) { return zu(s, b) === 3; }); }
  function sicher(s, i) { return kastln(s, i).every(function (b) { return zu(s, b) < 2; }); }   // macht koa drittes Seitl
  // Wia vui Kastl kriagt da Nächste hintereinander, wenn ma i ziagt (gierig)
  function hergeb(s, i) {
    var k = kopie(s); zug(k, i);
    var n = 0, g = true;
    while (g) {
      g = false;
      var f = frei(k);
      for (var j = 0; j < f.length; j++) if (nimmt(k, f[j])) { n += zug(k, f[j]).length; g = true; break; }
    }
    return n;
  }
  function zufall(l) { return l[Math.floor(Math.random() * l.length)]; }
  function bot(s, stufe) {
    var f = frei(s); if (!f.length) return -1;
    var nehm = f.filter(function (i) { return nimmt(s, i); });
    var sich = f.filter(function (i) { return !nimmt(s, i) && sicher(s, i); });
    if (stufe !== 'schwer') {
      if (nehm.length && Math.random() < .85) return zufall(nehm);
      if (sich.length && Math.random() < .75) return zufall(sich);
      return zufall(f);
    }
    if (nehm.length) return nehm[0];
    if (sich.length) return zufall(sich);
    // nix sichers mehr: de kleanste Kettn hergebn
    var bv = Infinity, bl = [];
    f.forEach(function (i) { var v = hergeb(s, i); if (v < bv) { bv = v; bl = [i]; } else if (v === bv) bl.push(i); });
    return zufall(bl);
  }
  var logik = { neu: neu, groesse: groesse, seitn: seitn, kastln: kastln, zu: zu, zug: zug, fertig: fertig, stand: stand, sieger: sieger, frei: frei, bot: bot, hergeb: hergeb };

  // ---- Oberfläche: SVG mit Punkt und Strich, drüber Kastl mit de Köpf
  var el = null, ctx = null, S = null, aktiv = false, sperr = false, botT = 0, auT = 0, BOT = '🤖 Bot';
  function istBot(i) { return !!(ctx && ctx.leit[i] === (window.Stammtisch ? Stammtisch.BOT : BOT)); }
  function nam(i) { return istBot(i) ? 'Dr Bot' : ctx.leit[i]; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var A = 10, Q = 0;   // Rand und Kastlgröß im SVG-Koordinatnsystem
  function xy(r, c) { return [A + c * Q, A + r * Q]; }
  function strich(i) {
    var H = waag(S);
    if (i < H) { var r = Math.floor(i / S.C), c = i % S.C; return [xy(r, c), xy(r, c + 1)]; }
    var j = i - H, rr = Math.floor(j / (S.C + 1)), cc = j % (S.C + 1); return [xy(rr, cc), xy(rr + 1, cc)];
  }
  function start(e, c) {
    stop();
    el = e; ctx = c; aktiv = true; sperr = false;
    var g = groesse(c.leit.length);
    S = neu(g[0], g[1], c.leit.length); S.dran = (c.beginnt || 0) % S.n;
    Q = 20; var W = A * 2 + S.C * Q, Hh = A * 2 + S.R * Q;
    var tr = '', pk = '';
    for (var i = 0; i < S.l.length; i++) {
      var p = strich(i), mx = (p[0][0] + p[1][0]) / 2, my = (p[0][1] + p[1][1]) / 2, wg = p[0][1] === p[1][1];
      // Tippfläche: a Raute rund um'n Strich, damit ma aa daneben trifft
      var d = Q / 2;
      tr += '<polygon class="sk2-t" data-i="' + i + '" points="' + (wg ? [mx - d, my, mx, my - d * .9, mx + d, my, mx, my + d * .9] : [mx, my - d, mx + d * .9, my, mx, my + d, mx - d * .9, my]).join(',') + '"/>';
    }
    for (var r = 0; r <= S.R; r++) for (var cc = 0; cc <= S.C; cc++) { var q = xy(r, cc); pk += '<circle class="sk2-pk" cx="' + q[0] + '" cy="' + q[1] + '" r="1.5"/>'; }
    el.innerHTML = '<div class="sk2"><div class="sk2-leit" id="sk2Leit"></div>' +
      '<div class="sk2-blatt" id="sk2Blatt" style="--sk2-ar:' + (W / Hh) + '"><div class="sk2-kastl" id="sk2K" style="--sk2-c:' + S.C + ';--sk2-r:' + S.R + ';--sk2-a:' + (A / W * 100) + '%;--sk2-at:' + (A / Hh * 100) + '%"></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + Hh + '" class="sk2-svg"><g id="sk2L"></g>' + pk + '<g id="sk2T">' + tr + '</g></svg></div>' +
      '<p class="sk2-txt" id="sk2Txt"></p></div>';
    var kb = '';
    for (i = 0; i < S.C * S.R; i++) kb += '<div class="sk2-k" data-b="' + i + '"></div>';
    el.querySelector('#sk2K').innerHTML = kb;
    el.querySelector('#sk2T').addEventListener('click', function (ev) { var t = ev.target.closest('[data-i]'); if (t) tippe(+t.getAttribute('data-i')); });
    passGroesse(); window.addEventListener('resize', passGroesse);
    zeichne(); dran();
  }
  function passGroesse() {
    if (!el || !aktiv) return;
    var ar = S.C / S.R, w = el.clientWidth - 16, h = el.clientHeight - 120;
    var bw = Math.min(w, h * ar, 620);
    el.style.setProperty('--sk2-w', Math.max(240, bw) + 'px');
  }
  function zeichne() {
    var p = stand(S);
    el.querySelector('#sk2Leit').innerHTML = ctx.leit.map(function (n, i) {
      return '<span class="sk2-p st-f' + (i + 1) + (S.dran === i && !fertig(S) ? ' dran' : '') + '">' + ctx.kopf(n) + '<span class="sk2-pn">' + esc(nam(i)) + '</span><b>' + p[i] + '</b></span>';
    }).join('');
  }
  function txt(t) { var e = el && el.querySelector('#sk2Txt'); if (e) e.innerHTML = t; }
  function dran() {
    var i = S.dran;
    ctx.dran(i, istBot(i) ? 'Dr Bot überlegt …' : null);
    txt(istBot(i) ? '' : S.zuege ? 'Tipp zwischa zwoi Pünktle. Kästle zua = nomol.' : 'Tipp zwischa zwoi Pünktle, dann zieht ' + esc(ctx.leit[i]) + ' en Strich. Wer a Kästle zuamacht, darf nomol.');
    el.querySelector('.sk2').classList.toggle('sk2-bot', istBot(i));
    if (istBot(i)) { sperr = true; botT = setTimeout(function () { if (!aktiv) return; sperr = false; tippe(bot(S, ctx.bot || 'leicht'), true); }, 550); }
  }
  function tippe(i, vomBot) {
    if (!aktiv || sperr || (istBot(S.dran) && !vomBot)) return false;
    var wer = S.dran, neuK = zug(S, i);
    if (neuK === null) { try { ctx.ton.bonk(); } catch (e) {} return false; }
    var p = strich(i), ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    ln.setAttribute('x1', p[0][0]); ln.setAttribute('y1', p[0][1]); ln.setAttribute('x2', p[1][0]); ln.setAttribute('y2', p[1][1]);
    ln.setAttribute('class', 'sk2-l st-f' + (wer + 1));
    el.querySelector('#sk2L').appendChild(ln);
    var t = el.querySelector('.sk2-t[data-i="' + i + '"]'); if (t) t.remove();
    try { ctx.ton.play('bleistift', .8) || ctx.ton.tap(); } catch (e) {}
    neuK.forEach(function (b) {
      var k = el.querySelector('.sk2-k[data-b="' + b + '"]');
      k.className = 'sk2-k zua st-f' + (wer + 1); k.innerHTML = ctx.kopf(ctx.leit[wer]);
    });
    if (neuK.length) { try { ctx.ton.play('bierdeckel', .5) || ctx.ton.plopp(); } catch (e) {} }
    zeichne();
    if (fertig(S)) {
      sperr = true; el.querySelector('.sk2').classList.add('sk2-ende');
      var g = sieger(S), pt = stand(S);
      ctx.dran(g == null ? 0 : g, g == null ? 'Alle Kästle zua: Unentschieda!' : '<b>' + esc(nam(g)) + '</b> hot die meischte Kästle!');
      txt('');
      var liste = ctx.leit.map(function (n, k) { return { n: n, t: pt[k] + ' Kästle', p: pt[k] }; }).sort(function (a, b) { return b.p - a.p; }).map(function (x) { return { n: x.n, t: x.t }; });
      auT = setTimeout(function () { if (aktiv) ctx.fertig(g, liste); }, 1100);
      return true;
    }
    if (!neuK.length || vomBot) dran();
    else txt('Kästle zua! ' + esc(nam(wer)) + ' darf nomol.');
    return true;
  }
  function stop() {
    aktiv = false; clearTimeout(botT); clearTimeout(auT);
    window.removeEventListener('resize', passGroesse);
    if (el) el.innerHTML = '';
    el = null;
  }
  return {
    id: 'kaestchen', name: 'Käsekästchen', e: '✏️', logik: logik, start: start, stop: stop,
    test: {
      stand: function () { return S && { l: S.l.slice(), k: S.k.slice(), dran: S.dran, sperr: sperr, n: S.n, C: S.C, R: S.R }; },
      tipp: function (i) { return tippe(i); },
      zugAuto: function () { if (!aktiv || sperr || istBot(S.dran)) return false; return tippe(bot(S, 'schwer')); }
    }
  };
})();
