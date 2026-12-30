/* „Aktuelle Lag“ (Steffen, 26.12.2026): Fotos wia Storys, 7 Tag lang (seit 28.12.2026, vorher 24 Stund) für olle sichtbar, sofort (Steffen ko auf da
   Admin-Seitn löschn). Leistn mit runde Köpf auf dr Startseit unter da Karte, bunter Ring = no ned angschaut.
   Antippen: Vollbild, tippn rechts = weida, links = zruck, alle 7 s vo selber weida (Pause, solang ma schreibt).
   Reaktionen (👏 😂 🔥 😮 ❤️) und Kommentare über reaktion.js/kommentar.js mit eintrag = -id; da Besitzer kriagt
   a Meldung (Kartl + Push, meldung.js). Server: functions/api/foto.js (GET ?lag=1 is gmerkt, liest 2 Zeiln).
   Gsehne Storys merkt si des Handy in lp-lag-gsehn. */
var Lag = (function () {
  var KOPF = {};   // Hossingen: keine gemalten Köpfe, kopf() zeigt den Anfangsbuchstaben im Kreis
  var EMO = [['applaus', '👏'], ['lach', '😂'], ['feuer', '🔥'], ['staun', '😮']];
  var K_GSEHN = 'lp-lag-gsehn', DAUER = 7000, dz = 7000, tonIs = '', rg = null;
  var daten = { lag: [], reaktionen: [], kommentare: [] }, st = null, laedt = false;
  // Highlights (aufghobne Storys, bleibn) und de grad zoagte Quelle fürs Vollbild (D = daten oder hlDaten)
  var hlDaten = { lag: [], reaktionen: [], kommentare: [] }, hlSt = null, D = daten, gsehnVo = {}, K_GM = 'lp-lag-gmeldt';
  var voll = null, folge = [], pos = 0, timer = 0, t0 = 0, pause = false, raf = 0;
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tap() { try { if (window.Sfx && Sfx.tap) Sfx.tap(); } catch (e) {} }
  function ich() { return window.Foto ? Foto.ich() : ''; }
  function norm(s) { return String(s || '').trim().toLocaleLowerCase('de-DE'); }
  function vorn(n) { return String(n || '').replace(/^(Oma|Opa) /, ''); }
  function kopf(n, kl) {
    var pu = window.pbUrl && n ? window.pbUrl(n) : '';   // Hossingen: Profilbild
    if (pu) return '<img class="' + (kl || '') + ' lg-pb" src="' + pu + '" alt="">';
    var k = KOPF[n];
    return k ? '<img class="' + (kl || '') + '" src="img/kopf/' + k + '.png" alt="">' : '<span class="' + (kl || '') + ' lg-ini">' + esc(String(n || '?').charAt(0)) + '</span>';
  }
  function gn(y) { return y.grp || y.name; }   // Kreis, in dem a Gschicht grad laft (Markierte ham a Kopie mit grp)
  function gsehn() { try { return JSON.parse(localStorage.getItem(K_GSEHN) || '[]'); } catch (e) { return []; } }
  function merk(id) { var g = gsehn(); if (g.indexOf(id) < 0) { g.push(id); try { localStorage.setItem(K_GSEHN, JSON.stringify(g.slice(-300))); } catch (e) {} } }
  function vor(s) {
    var d = Math.max(0, Math.floor(Date.now() / 1000) - s);
    if (d < 60) return 'grad eben';
    if (d < 3600) return 'vor ' + Math.floor(d / 60) + ' Min.';
    if (d < 172800) return 'vor ' + Math.floor(d / 3600) + ' Std.';
    return 'vor ' + Math.floor(d / 86400) + ' Tag';
  }

  // ---- Leistn auf dr Startseit
  function leute() {
    var g = {}, ord = [];
    // Markierte (Steffen, 29.12.2026: „dass es in ihrer Story auch auftaucht“): a Kopie mit grp = Markierte kimmt in eanan Kreis
    function dazu(n, x) { if (!g[n]) { g[n] = []; ord.push(n); } g[n].push(x); }
    daten.lag.forEach(function (x) {
      dazu(x.name, x);
      (x.mit || []).forEach(function (m) { if (norm(m) !== norm(x.name)) { var c = {}; for (var k in x) c[k] = x[k]; c.grp = m; dazu(m, c); } });
    });
    var gs = gsehn(), me = norm(ich());
    return ord.map(function (n) { return { name: n, l: g[n], neu: g[n].some(function (x) { return gs.indexOf(x.id) < 0; }), mei: norm(n) === me }; })
      .sort(function (a, b) {   // wia de Leistn: Ungelesne zerst (neuste vorn), dann de eigne, dann da Rest (Steffen, 29.12.2026)
        var an = a.neu && !a.mei, bn = b.neu && !b.mei;
        return (bn - an) || (bn ? 0 : (b.mei - a.mei)) || (spaet(b) - spaet(a));
      });
    function spaet(p) { return Math.max.apply(null, p.l.map(function (x) { return x.zeit || 0; })); }
  }
  function leiste() {
    var el = $('lagLeiste');
    if (!el) {
      // ganz obn auf dr Startseit (Steffen, 28.12.2026: über da Landkartn)
      var slot = $('lagSlot'), nach = $('neisBtn'); if (!slot && (!nach || !nach.parentNode)) return;
      el = document.createElement('div'); el.id = 'lagLeiste'; el.className = 'lg-leiste';
      if (slot) slot.appendChild(el); else nach.parentNode.insertBefore(el, nach.nextSibling);
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-lg]'); if (!b) return;
        tap();
        var n = b.getAttribute('data-lg');
        if (n === '+') { neu(); return; }
        if (n === '*hl') { zeigHL(); return; }
        if (n === '*pn') { pnZeig(); return; }
        if (n.indexOf('*x:') === 0) { try { if (window.LagExtraTap) window.LagExtraTap(n.slice(3)); } catch (er) {} return; }
        zeigPerson(n);
      });
    }
    var l = leute(), mei = l.filter(function (p) { return p.mei; })[0], h = '', gs = gsehn();
    // ganz obn ohne Überschrift auf schwarzm Grund wia bei Storys (Steffen, 28.12.2026)
    h += '<div class="lg-reihe">';
    if (ich()) h += '<button type="button" class="lg-p lg-plus" data-lg="+">' + (mei ? kopf(mei.name, 'lg-k') : '<span class="lg-k lg-leer">📷</span>') + '<i>+</i><span class="lg-n">Dei Gschicht</span></button>';
    // Reihenfolg (Steffen, 29.12.2026: „de neuestn ungelesenen vorne“): zerst olle mit Ungelesnem (Personen, Highlights, Park-News)
    // nach da neuestn Gschicht, dann de eigne, dann da Rest nach Zeit
    var eintr = [];
    var hlNeu = hlDaten.lag.some(function (x) { return gsehn().indexOf(x.id) < 0; });
    if (hlDaten.lag.length) eintr.push({ neu: hlNeu, t: Math.max.apply(null, hlDaten.lag.map(function (x) { return x.zeit || 0; })), h: '<button type="button" class="lg-p lg-hl' + (hlNeu ? ' lg-neu' : ' lg-gsehn') + '" data-lg="*hl"><span class="lg-ring"' + ring({ l: hlDaten.lag }) + '><span class="lg-k lg-leer">⭐</span></span><span class="lg-n">Highlights</span></button>' });
    var pn = pnListe(), pnG = +(localStorage.getItem(K_PN) || 0);
    if (pn.length) eintr.push({ neu: pnNeu(pn), t: Math.max.apply(null, pn.map(function (x) { return x.d ? x.d.getTime() / 1000 : 0; })), h: '<button type="button" class="lg-p lg-pn' + (pnNeu(pn) ? ' lg-neu' : ' lg-gsehn') + '" data-lg="*pn"><span class="lg-ring"' + ring({ l: pn }, function (x) { return x.id <= pnG; }) + '><span class="lg-k lg-leer">🏆</span></span><span class="lg-n">Dorfgschwätz</span></button>' });
    try { (window.LagExtra ? window.LagExtra() : []).forEach(function (x) { eintr.push(x); }); } catch (e) {}
    // Ring in Stückl: oans pro Story, bunt = no ned gsehn, grau = gsehn, Lückn dazwischn (Steffen, 28.12.2026: „wia Instagram“)
    // Aa bei Highlights und Park-News (Steffen, 28.12.2026: „wia vui ungelesn san“)
    function ring(p, gsehnF) {
      gsehnF = gsehnF || function (x) { return gs.indexOf(x.id) >= 0; };
      var n = p.l.length, gap = n > 1 ? Math.min(8, 60 / n) : 0, st = 360 / n, teil = [], LUECK = 'rgba(255,255,255,.22)', FB = ['#ffb300', '#ff7a2e', '#ff4d55', '#e0307f', '#c02ab5'];
      p.l.forEach(function (x, i) {
        var a = i * st + gap / 2, b = (i + 1) * st - gap / 2, c = !gsehnF(x) ? FB[Math.min(FB.length - 1, Math.floor(i / n * FB.length))] : 'rgba(255,255,255,.7)';
        if (gap) teil.push(LUECK + ' ' + (i * st).toFixed(1) + 'deg ' + a.toFixed(1) + 'deg');
        teil.push(c + ' ' + a.toFixed(1) + 'deg ' + b.toFixed(1) + 'deg');
        if (gap) teil.push(LUECK + ' ' + b.toFixed(1) + 'deg ' + ((i + 1) * st).toFixed(1) + 'deg');
      });
      return ' style="background:conic-gradient(' + teil.join(',') + ')"';
    }
    l.forEach(function (p) {
      var pt = Math.max.apply(null, p.l.map(function (x) { return x.zeit || 0; })), hh;
      if (p.mei) hh = '<button type="button" class="lg-p' + (p.neu ? ' lg-neu' : ' lg-gsehn') + '" data-lg="' + esc(p.name) + '"><span class="lg-ring"' + ring(p) + '>' + kopf(p.name, 'lg-k') + '</span><span class="lg-n">Du</span></button>';
      else hh = '<button type="button" class="lg-p' + (p.neu ? ' lg-neu' : ' lg-gsehn') + '" data-lg="' + esc(p.name) + '"><span class="lg-ring"' + ring(p) + '>' + kopf(p.name, 'lg-k') + '</span><span class="lg-n">' + esc(vorn(p.name)) + '</span></button>';
      eintr.push({ neu: p.neu && !p.mei, mei: p.mei, t: pt, h: hh });
    });
    eintr.sort(function (a, b) { return (b.neu - a.neu) || (b.neu ? 0 : (!!b.mei - !!a.mei)) || (b.t - a.t); });
    eintr.forEach(function (e) { h += e.h; });
    if (!l.length && !ich() && !hlDaten.lag.length) h += '<span class="lg-leer-t">No nix do.</span>';
    h += '</div>';
    el.innerHTML = h;
  }

  // Zerst des zoagn, wos zletzt im Speicher war, dann vom Server nachziehn (Steffen, 28.12.2026: „laden so blöd nach“)
  function cacheLesn(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function cacheSchreib(k, j) { try { localStorage.setItem(k, JSON.stringify(j)); } catch (e) {} }
  (function () {
    var jetzt = Date.now() / 1000, c = cacheLesn('lp-lag-cache'), h = cacheLesn('lp-hl-cache');
    if (c && c.lag) { c.lag = c.lag.filter(function (x) { return !x.bis || x.bis > jetzt || x.hl; }); daten = c; D = daten; }
    if (h && h.lag) hlDaten = h;
  })();
  function laden() {
    if (laedt) return Promise.resolve();
    laedt = true;
    return fetch('/api/foto?lag=1', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      laedt = false;
      if (!j || !j.lag) return;
      var neuSt = j.st + '|' + j.lag.length;
      var warD = D === daten; daten = j; if (warD) D = daten;
      cacheSchreib('lp-lag-cache', j); vorladAlle();
      if (neuSt !== st) { st = neuSt; leiste(); if (voll && !voll.hidden) malen(true); ladenHL(); try { if (window.Chronik && Chronik.vorschau) Chronik.vorschau(); } catch (e) {} }
    }).catch(function () { laedt = false; });
  }
  function ladenHL() {
    return fetch('/api/foto?hl=1', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.hl) return;
      var warD = D === hlDaten; hlDaten = { lag: j.hl.slice().reverse(), reaktionen: j.reaktionen || [], kommentare: j.kommentare || [] }; if (warD) D = hlDaten;
      cacheSchreib('lp-hl-cache', hlDaten);
      if (j.st !== hlSt) { hlSt = j.st; leiste(); }
    }).catch(function () {});
  }
  function zeigHL() {
    ladenHL().then(function () {
      if (!hlDaten.lag.length) return; D = hlDaten; folge = hlDaten.lag.slice(); pos = 0;
      var gs = gsehn(); for (var i = 0; i < folge.length; i++) if (gs.indexOf(folge[i].id) < 0) { pos = i; break; }   // bei da erstn ungelesnen weida
      offn();
    });
  }

  // ---- Neue Story: oans oder mehrere Fotos (bis 10, wia bei Instagram), jeds werd a eigne Story in da Reih
  // Neie Story: eigner Editor wia bei Instagram (storyedit.js), statt glei d'iPhone-Fotoauswahl (Steffen, 28.12.2026)
  // opt: { chip, titel, wo: true (bleibt fürs Album „Wo gspuit werd“), danach: Funktion statt Story ozoagn, zu }
  function neu(opt) {
    opt = opt || {};
    if (!window.StoryEdit) return;
    if (window.LagVorNeu && !LagVorNeu(function () { neu(opt); })) return;   // Hossingen: Hinweis vor der ersten Gschicht
    StoryEdit.oeffnen(function (seitn, text, status) {
      return new Promise(function (fertig) {
        if (!seitn.length) { fertig('Do isch nix zum Teila.'); return; }
        var ids = [], fehl = '';
        (function hoch(i) {
          if (i >= seitn.length) {
            if (!ids.length) { fertig(fehl || 'Hot ned klappt.'); return; }
            ids.forEach(merk);
            try { if (window.Sfx && Sfx.play) Sfx.play('plopp', .6); } catch (e) {}
            if (fehl && window.Rueck && Rueck.toast) Rueck.toast(fehl);
            st = null;
            if (opt.danach) { laden(); woSt = null; ladenWo(); opt.danach(); } else laden().then(function () { zeigPerson(ich()); });
            fertig(true); return;
          }
          status(seitn.length > 1 ? 'Lädt hoch: ' + (i + 1) + ' von ' + seitn.length + ' …' : 'Lädt hoch …');
          var sx = seitn[i], extra = { text: i === 0 ? text : '' };
          if (opt.wo) extra.wo = 1;
          if (sx.frage) { extra.frage = sx.frage; extra.opt = sx.opt; extra.upos = sx.upos; }
          if (sx.mit) extra.mit = sx.mit;
          if (sx.stick) extra.stick = sx.stick;
          if (sx.ton) extra.ton = sx.ton;
          if (opt.vo && i === 0) extra.vo = opt.vo;
          var schick = function () {
            return Foto.schick('lag', sx.bild, extra).then(function (r) {
              if (r && r.ok) ids.push(r.id); else fehl = (r && r.error) || 'Ois hot ned klappt.';
              hoch(i + 1);
            });
          };
          // 🎥 Video: zerst as Video (R2), dann de Gschicht mit'm Standbild
          if (sx.vid && window.Filmen) {
            status('Lädt as Video hoch …');
            Filmen.hoch(sx.vid, sx.ueber).then(function (vid) { extra.video = vid; status('Fast fertig …'); schick(); },
              function (e) { fehl = (e && e.message) || 'Des Video hot ned klappt.'; hoch(i + 1); });
          } else schick();
        })(0);
      });
    }, { chip: opt.chip, titel: opt.titel, zu: opt.zu, bild: opt.bild, mark: opt.mark });
  }
  // „Wo gspuit werd“ (Storys mit wo = hl 2, bleibn fürs Familienalbum)
  var woDaten = { lag: [], reaktionen: [], kommentare: [] }, woSt = null;
  function ladenWo() {
    return fetch('/api/foto?wo=1', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.hl) return;
      var warD = D === woDaten; woDaten = { lag: j.hl.slice().reverse(), reaktionen: j.reaktionen || [], kommentare: j.kommentare || [] }; if (warD) D = woDaten;
      woSt = j.st;
    }).catch(function () {});
  }
  function zeigWo() { ladenWo().then(function () { if (!woDaten.lag.length) return; D = woDaten; folge = woDaten.lag.slice(); pos = 0; offn(); }); }

  // ---- Vollbild
  function folgeAb(name) {
    var l = leute(), i = 0;
    l.forEach(function (p, k) { if (p.name === name) i = k; });
    // Wia bei Instagram (Steffen, 28.12.2026): nach da Person glei mit da nächstn in da Leistn weida, aa wenn's scho gsehn is,
    // jede ab ihra erstn ungsehnen Story; de eigne kimmt bloß, wenn ma's selber otippt hod; am End is Schluss (koa Kreisl).
    var f = [], gs = gsehn();
    l.slice(i).forEach(function (p) {
      if (p.name !== name && p.mei) return;
      var ab = 0;
      if (p.name !== name) for (var k = 0; k < p.l.length; k++) if (gs.indexOf(p.l[k].id) < 0) { ab = k; break; }
      f = f.concat(p.l.slice(ab));
    });
    return f;
  }
  function zeigPerson(name) {
    D = daten; folge = folgeAb(name); if (!folge.length) return;
    // bei da Person mit da ersten no ned gsehnen anfanga
    var gs = gsehn(); pos = 0;
    for (var i = 0; i < folge.length; i++) { if (gn(folge[i]) !== name) break; if (gs.indexOf(folge[i].id) < 0) { pos = i; break; } }
    offn();
  }
  function zeig(id, spuin) {   // spuin = glei laffa lassn (vo „Antwort auf …“), sonst pausiert mit Reaktionen
    laden().then(function () {
      var x = daten.lag.filter(function (y) { return y.id === +id; })[0];
      if (!x) {
        // vielleicht a Highlight
        return ladenHL().then(function () {
          var h = hlDaten.lag.filter(function (y) { return y.id === +id; })[0];
          if (!h) { if (window.Rueck && Rueck.toast) Rueck.toast('Die Gschicht isch scho rum.'); return; }
          D = hlDaten; folge = hlDaten.lag.slice(); pos = folge.indexOf(h); offn(!spuin);
        });
      }
      D = daten; folge = daten.lag.filter(function (y) { return y.name === x.name; }); pos = folge.indexOf(x); offn(!spuin);
    });
  }
  function offn(mitPanel) {
    if (!voll) {
      voll = document.createElement('div'); voll.className = 'lg-voll';
      voll.innerHTML = '<div class="lg-bars"></div><div class="lg-top"><span class="lg-wer"></span><span class="lg-topk"><button type="button" class="lg-ton" aria-label="Ton" hidden>🔊</button><button type="button" class="lg-dots" aria-label="Mehr">⋯</button><button type="button" class="lg-zu" aria-label="Zu">✕</button><span class="lg-menue" hidden><button type="button" class="lg-mi lg-mi-dl" data-dl="1">⬇️ Bild speichern</button><button type="button" class="lg-mi" data-edit="1">✏️ Bearbeita</button><button type="button" class="lg-mi" data-weg="1">🗑 Gschicht lösche</button><button type="button" class="lg-mi" data-meld="1">⚠️ Gschicht melde</button></span></span></div>' +
        '<div class="lg-hg"></div><div class="lg-bild"><img alt=""><video class="lg-vid" playsinline preload="auto" hidden></video><img class="lg-vo" alt="" hidden><div class="lg-umf" hidden></div><div class="lg-stk"></div><button type="button" class="lg-auf" hidden></button><div class="lg-tl" data-nav="-1"></div><div class="lg-tr" data-nav="1"></div></div>' +
        '<p class="lg-cap"></p><div class="lg-unten"></div>';
      document.body.appendChild(voll);
      voll.addEventListener('click', klick);
      voll.addEventListener('submit', function (e) { e.preventDefault(); schreib(); });
      voll.addEventListener('focusin', function (e) { if (e.target.matches('input')) pause = true; });
      voll.addEventListener('pointerdown', function (e) { if (e.target.closest('.lg-unten')) pause = true; var b = e.target.closest('[data-sp]'); if (b) b._pd = Date.now(); });
      voll.addEventListener('pointerup', function (e) { spPointer(e, function (id) { var xx = folge[pos]; if (xx) tonKomm(xx, id); }); });
      // Runterwischn = zua (Steffen, 28.12.2026), wia bei Instagram: Bild geht mit'm Finger mit, ab 110 px zua, sonst zruck
      var wy = null, wx = 0, wd = 0, wh = 0, wq = 0, wAlt = false, wUnten = false, wT = [];
      voll.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1 || e.target.closest('input, textarea, .lg-umf, .lg-komm, .lg-menue, .lg-topk, .ia-rg')) { wy = null; return; }
        wy = e.touches[0].clientY; wx = e.touches[0].clientX; wd = 0; wh = 0; wq = 0; wAlt = pause; wUnten = !!e.target.closest('.lg-unten');
        wT = [[e.timeStamp, wy]];
      }, { passive: true });
      voll.addEventListener('touchmove', function (e) {
        if (wy === null) return;
        var dy = e.touches[0].clientY - wy, dx = e.touches[0].clientX - wx;
        // Seitlich wischn = nächste bzw. vorige Person, wia bei Instagram (Steffen, 29.12.2026)
        if (wq) { wq = dx || .1; voll.style.transform = 'translate3d(' + dx + 'px,0,0)'; return; }
        if (!wd && !wh && Math.abs(dx) > Math.abs(dy)) {
          if (wUnten) { wy = null; return; }
          if (Math.abs(dx) < 12) return;
          wq = dx; pause = true; clearTimeout(hT); voll.style.transition = 'none'; voll.style.transform = 'translate3d(' + dx + 'px,0,0)'; return;
        }
        // Hochwischn = Reaktionen (Steffen, 28.12.2026: „wie bei Instagram“)
        if (dy < -6 && !wd) {
          if (!wh && folge[pos]) { pause = true; rkOffn(rkLag(folge[pos]), true); }
          wh = dy; rkZieh(-dy); wT.push([e.timeStamp, e.touches[0].clientY]); if (wT.length > 5) wT.shift(); return;
        }
        if (dy > 8 && !wh && !wUnten) { wd = dy; pause = true; voll.style.transition = 'none'; voll.style.transform = 'translateY(' + dy + 'px) scale(' + Math.max(.85, 1 - dy / 1500) + ')'; voll.style.borderRadius = '18px'; }
      }, { passive: true });
      function wEnd() {
        if (wy === null) return; wy = null;
        if (wq) {
          var q = wq; wq = 0; gwischt = Date.now();
          voll.style.transition = 'transform .17s ease-out';
          if (Math.abs(q) > 70) {
            voll.style.transform = 'translate3d(' + (q < 0 ? '-' : '') + '100%,0,0)';
            setTimeout(function () {
              voll.style.transition = 'none'; voll.style.transform = 'translate3d(' + (q < 0 ? '' : '-') + '35%,0,0)';
              pause = false; personWechsel(q < 0 ? 1 : -1);
              requestAnimationFrame(function () { requestAnimationFrame(function () { voll.style.transition = 'transform .2s ease-out'; voll.style.transform = ''; setTimeout(function () { voll.style.transition = ''; }, 260); }); });
            }, 160);
          } else { voll.style.transform = ''; pause = wAlt; setTimeout(function () { voll.style.transition = ''; }, 200); }
          return;
        }
        if (wh) {
          gwischt = Date.now();
          var a0 = wT[0], a1 = wT[wT.length - 1], v = a0 && a1 && a1[0] > a0[0] ? (a0[1] - a1[1]) / (a1[0] - a0[0]) : 0;
          if (!rkZiehEnde(-wh, v)) pause = wAlt;
          wh = 0; return;
        }
        if (!wd) return;
        gwischt = Date.now();
        voll.style.transition = 'transform .2s ease-out';
        if (wd > 110) { voll.style.transform = 'translateY(100%)'; setTimeout(function () { zua(); }, 180); }
        else { voll.style.transform = ''; voll.style.borderRadius = ''; pause = wAlt; }
      }
      voll.addEventListener('touchend', wEnd); voll.addEventListener('touchcancel', wEnd);
      // 🎚️ Schieberegler (Steffen, 29.12.2026): Finger auf'm Regler schiabt, Loslassn schickt den Wert (Reaktion s0 … s100)
      function rgWert(e) { var b = rg.bahn.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(100, (e.clientX - b.left) / (b.width || 1) * 100))); }
      function rgZeig(w) { rg.k.style.left = w + '%'; rg.v.style.width = w + '%'; rg.k.style.fontSize = (1.4 + w / 100 * .9) + 'em'; }
      voll.addEventListener('pointerdown', function (e) {
        var el = e.target.closest('.ia-rg.geht'); if (!el) return;
        rg = { el: el, bahn: el.querySelector('.ia-rg-bahn'), k: el.querySelector('.ia-rg-k'), v: el.querySelector('.ia-rg-voll'), id: e.pointerId, w: 0 };
        pause = true; try { el.setPointerCapture(e.pointerId); } catch (x) {}
        rg.w = rgWert(e); rgZeig(rg.w); e.preventDefault(); e.stopPropagation();
      });
      voll.addEventListener('pointermove', function (e) { if (!rg || e.pointerId !== rg.id) return; rg.w = rgWert(e); rgZeig(rg.w); });
      function rgEnd(e) {
        if (!rg || e.pointerId !== rg.id) return;
        var w = rg.w, x = folge[pos]; rg = null; gwischt = Date.now();
        if (!x) return;
        var me = ich(); if (!norm(me)) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
        tap();
        D.reaktionen = D.reaktionen.filter(function (q) { return !(q[1] === -x.id && /^s\d+$/.test(q[2]) && norm(q[3]) === norm(me)); });
        D.reaktionen.push([0, -x.id, 's' + w, me, Math.floor(Date.now() / 1000)]); malen(true);
        post('/api/reaktion', { eintrag: -x.id, was: 's' + w, an: 1 }).then(function (r) {
          if (r && r.liste) { D.reaktionen = D.reaktionen.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
          else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
        });
        setTimeout(function () { pause = false; }, 900);
      }
      voll.addEventListener('pointerup', rgEnd); voll.addEventListener('pointercancel', rgEnd);
      // Finger drauf haltn = Pause, wia bei Instagram (Steffen, 28.12.2026); Loslassn blättert ned weida
      var hT = 0, hAlt = false, ghalten = false;
      voll.addEventListener('pointerdown', function (e) {
        if (!e.target.closest('.lg-bild') || e.target.closest('.lg-umf, button, .lg-sd')) return;
        hAlt = pause; clearTimeout(hT);
        hT = setTimeout(function () { ghalten = true; pause = true; voll.classList.add('lg-halt'); }, 220);
      });
      function hEnd() {
        clearTimeout(hT); if (!ghalten) return;
        ghalten = false; voll.classList.remove('lg-halt'); gwischt = Date.now();
        if (!voll.style.transform) pause = hAlt;
      }
      voll.addEventListener('pointerup', hEnd); voll.addEventListener('pointercancel', hEnd);
      voll.addEventListener('contextmenu', function (e) { if (e.target.closest('.lg-bild')) e.preventDefault(); });
      document.addEventListener('keydown', function (e) { if (voll && !voll.hidden && e.key === 'Escape') zua(); });
      window.addEventListener('resize', function () { if (!voll || voll.hidden) return; var im = voll.querySelector('.lg-bild img'), x = folge[pos]; if (im && x && im.naturalWidth) groesse(im, x.breit || im.naturalWidth, x.hoch || im.naturalHeight); umfPlatz();  stickMalen(folge[pos]); });
    }
    voll.hidden = false; document.body.classList.add('lg-offen'); farbe(true);
    if (window.TonAuf) { TonAuf.frei(); musiFrei(); }   // im Tipp: danach derf da Ton am iPhone aa ohne Tipp spuin
    if (window.Sfx && Sfx.musik) Sfx.musik(false);
    pause = !!mitPanel; malen();
  }
  // Safari (iOS 26) färbt Status- und Werkzeugleistn nach theme-color und Seitnhintergrund: solang de Lag offn is dunkel, sonst grün
  var altFarbe = null, gwischt = 0, mAlt = false;
  function farbe(dunkel) {
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) {
      if (altFarbe === null) altFarbe = m.getAttribute('content');
      // ois neis Element eihänga: de Home-Bildschirm-App schaut sonst ned hi (Steffen 28.12.2026: Leistn bleibt grün)
      var n = document.createElement('meta'); n.name = 'theme-color'; n.content = dunkel ? '#111111' : altFarbe;
      m.parentNode.replaceChild(n, m);
    }
    document.documentElement.style.background = dunkel ? '#111' : ''; document.body.style.background = dunkel ? '#111' : '';
  }
  function zua() {
    if (!voll) return;
    if (rkQ && rkQ.art === 'lag') rkZua();
    if (window.TonAuf) TonAuf.stopp(); musiAus(); tonIs = ''; musHinweis(false);
    vidStopp();
    voll.hidden = true; voll.style.transform = voll.style.transition = voll.style.borderRadius = ''; document.body.classList.remove('lg-offen'); farbe(false); cancelAnimationFrame(raf); leiste();
    var m = $('map'); if (window.Sfx && Sfx.musik && m && m.classList.contains('active')) Sfx.musik(true);
  }
  // Seitlich wischn: ganze Person weida (d = 1) oder zruck (d = -1); Highlights blättern Story für Story
  function personWechsel(d) {
    var x = folge[pos]; if (!x) return;
    if (D !== daten) { geh(d); return; }
    var g = gn(x);
    if (d > 0) {
      var i = pos; while (i < folge.length && gn(folge[i]) === g) i++;
      if (i < folge.length) { pos = i; pause = false; malen(); return; }
      // Folge z'End (z. B. über an Link aufgmacht): de nächste Person aus da Leistn, ab ihra erstn ungsehna
      var l1 = leute(), k1 = -1, gs1 = gsehn(); l1.forEach(function (p, n) { if (p.name === g) k1 = n; });
      for (var n1 = k1 + 1; n1 < l1.length; n1++) {
        if (l1[n1].mei) continue;
        folge = folgeAb(l1[n1].name); pos = 0;
        for (var z = 0; z < folge.length && gn(folge[z]) === l1[n1].name; z++) if (gs1.indexOf(folge[z].id) < 0) { pos = z; break; }
        pause = false; malen(); return;
      }
      zua(); return;
    }
    // zruck: zerst innerhalb vo da Folge, sonst de Person davor in da Leistn (ohne de eigne)
    var j = pos; while (j > 0 && gn(folge[j - 1]) === g) j--;
    if (j > 0) { var g2 = gn(folge[j - 1]); while (j > 0 && gn(folge[j - 1]) === g2) j--; pos = j; pause = false; malen(); return; }
    var l = leute(), k = -1; l.forEach(function (p, n) { if (p.name === g) k = n; });
    for (var n = k - 1; n >= 0; n--) {
      if (l[n].mei) continue;
      folge = folgeAb(l[n].name); pos = 0; pause = false; malen(); return;
    }
    pos = j; pause = false; malen();
  }
  function geh(d) {
    var n = pos + d;
    if (n < 0) n = 0;
    if (n >= folge.length) { zua(); return; }
    pos = n; pause = false; malen();
  }
  function reakt(id) {
    var m = {}, mein = {}, me = norm(ich());
    D.reaktionen.forEach(function (r) { if (r[1] !== -id) return; (m[r[2]] = m[r[2]] || []).push(r[3]); if (norm(r[3]) === me) mein[r[2]] = 1; });
    return { m: m, mein: mein };
  }
  function malen(nurUnten) {
    var x = folge[pos]; if (!x || !voll) return;
    // abglaffa oder glöscht?
    if (!D.lag.some(function (y) { return y.id === x.id; })) { folge.splice(pos, 1); if (!folge.length) { zua(); return; } if (pos >= folge.length) pos = folge.length - 1; x = folge[pos]; nurUnten = false; }
    var meins = norm(x.name) === norm(ich());
    if (!nurUnten) {
      merk(x.id);
      var vonIhm = D === hlDaten ? folge : folge.filter(function (y) { return gn(y) === gn(x); }), k = vonIhm.indexOf(x);
      voll.querySelector('.lg-bars').innerHTML = vonIhm.map(function (y, i) { return '<i><b style="width:' + (i < k ? 100 : 0) + '%"></b></i>'; }).join('');
      voll.querySelector('.lg-menue').hidden = true; voll.querySelector('[data-weg]').hidden = !meins; voll.querySelector('[data-edit]').hidden = !meins || !window.LagBearbeiten; voll.querySelector('[data-meld]').hidden = meins || !window.LagMelden;   // ⋯ für olle (Bild speichern), Löschn nur bei da eignen
      var mitT = (x.mit || []).map(function (m) { return norm(m) === norm(ich()) ? 'dir' : vorn(m); });
      voll.querySelector('.lg-wer').setAttribute('data-wer', x.name);
      voll.querySelector('.lg-wer').innerHTML = kopf(x.name, 'lg-wk') + '<b>' + esc(meins ? 'Du' : x.name) + '</b>' + (mitT.length ? '<em class="lg-mit">mit ' + esc(mitT.join(', ')) + '</em>' : '') + '<small>' + (D === hlDaten ? '⭐ ' + datum(x.zeit) : vor(x.zeit)) + (x.bearb ? ' · bearbeitet' : '') + '</small>';
      voll.querySelector('.lg-auf').innerHTML = x.antwort ? '↩️ Antwort auf ' + esc(aufWen(x.antwort)) + ' ›' : '';
      voll.querySelector('.lg-auf').setAttribute('data-auf', x.antwort || '');
      voll.querySelector('.lg-auf').hidden = !x.antwort;
      // „Gsehn vo …“: andere melden si oamoi pro Story, da Besitzer holt si de Liste
      if (!meins && ich()) gsehnMelden(x.id);
      if (meins) holGsehn(x.id);
      // erst de kloane Vorschau (sofort do), dann as große Bild drüber; dahinter des Bild groß und verschwomma statt schwarz
      var im = voll.querySelector('.lg-bild img'), kl = '/api/foto?bild=' + x.id + '&klein=1', gr = '/api/foto?bild=' + x.id, id0 = x.id;
      voll.querySelector('.lg-hg').style.backgroundImage = 'url("' + kl + '")';
      im.style.visibility = ''; im.onerror = function () {
        // Vorschau ged ned (z. B. Netz weg): oamoi mit frischer Adress probiern, dann as Bild ausblendn statt am Fragezeichen
        if (!im.dataset.nomoi) { im.dataset.nomoi = '1'; im.src = gr + '&t=' + Date.now(); } else im.style.visibility = 'hidden';
      };
      delete im.dataset.nomoi;
      // Glei in voller Größ (aus breit/hoch, sonst aus da Vorschau), damit de kloane Vorschau ned kloa dasteht und dann aufspringt
      im.style.width = im.style.height = '';
      if (x.breit && x.hoch) groesse(im, x.breit, x.hoch);
      im.onload = function () { if (im.naturalWidth) groesse(im, x.breit || im.naturalWidth, x.hoch || im.naturalHeight); umfPlatz(); stickMalen(folge[pos]); };
      var g = vorGladn[id0 + 'g'] || new Image(); vorGladn[id0 + 'g'] = g;
      if (g.src && g.complete && g.naturalWidth) im.src = gr;   // scho vorglodn: glei scharf, ohne Vorschau
      else { im.src = kl; var auf = function () { if (folge[pos] && folge[pos].id === id0 && g.naturalWidth) im.src = gr; }; g.addEventListener('load', auf, { once: true }); if (!g.src) g.src = gr; }
      dz = DAUER; vidStart(x); tonStart(x);
      voll.querySelector('.lg-cap').textContent = x.text || '';
      voll.querySelector('.lg-cap').hidden = !x.text;
      t0 = performance.now(); cancelAnimationFrame(raf); lauf();
      // nächsts Bild vorladen
      [folge[pos + 1], folge[pos + 2]].forEach(function (n) { if (n) vorlad(n.id, true); });
    }
    var r = reakt(x.id), u = voll.querySelector('.lg-unten'), alt = u.querySelector('input'), txt = alt ? alt.value : '', fok = alt && document.activeElement === alt;
    var komm = D.kommentare.filter(function (c) { return c[1] === -x.id; });
    var h = '';
    if (meins) {
      var wer = [];
      Object.keys(r.m).forEach(function (w) { var e = EMO_ALLE.filter(function (q) { return q[0] === w; })[0]; if (e) wer.push(e[1] + ' ' + r.m[w].map(vorn).join(', ')); });
      var gv = gsehnVo[x.id] && gsehnVo[x.id].l || [];
      h += '<div class="lg-mein"><span>' + (wer.length ? esc(wer.join(' · ')) : 'No koi Reaktion') +
        '<small class="lg-gsehn-vo">👀 ' + (gv.length ? 'Gseha von ' + esc(gv.map(function (g) { return vorn(g[0]); }).join(', ')) : 'No hot\'s koiner gseha') + '</small></span>' +
        '<span class="lg-mein-kn"><button type="button" class="lg-weg lg-hlk' + (x.hl == 1 ? ' an' : '') + '" data-hl="' + x.id + '">' + (x.hl == 1 ? '⭐ Highlight' : '☆ Highlight') + '</button>' + '</span></div>';   // Löschn steht im ⋯-Menü obn (Steffen, 28.12.2026)
    } else {
      h += '<div class="lg-emo">' + EMO.map(function (e) {
        var n = (r.m[e[0]] || []).length;
        return '<button type="button" class="lg-e' + (r.mein[e[0]] ? ' an' : '') + '" data-e="' + e[0] + '">' + e[1] + (n ? '<small>' + n + '</small>' : '') + '</button>';
      }).join('') + '</div>';
    }
    if (komm.length) h += '<div class="lg-komm">' + komm.slice(-3).map(function (c) {
      return '<p><b>' + esc(vorn(c[2])) + '</b> ' + (c[6] ? tonKnopf(c[6]) : c[7] && window.Antwort ? Antwort.html(c[7], c[3]) : esc(c[3])) + (norm(c[2]) === norm(ich()) ? ' <button type="button" class="lg-kweg" data-kweg="' + c[0] + '" aria-label="Löschn">×</button>' : '') + '</p>';
    }).join('') + (komm.length > 3 ? '<p class="lg-mehr">+ ' + (komm.length - 3) + ' weitere</p>' : '') + '</div>';
    // ➕ Zu meiner Gschicht dazua (Steffen, 29.12.2026): wer markiert is, ko de Gschicht in sei eigne übernehma
    if (!meins && ich() && (x.mit || []).some(function (m) { return norm(m) === norm(ich()); })) h += '<button type="button" class="lg-repost" data-repost="' + x.id + '">➕ Zu meiner Gschicht dazu</button>';
    if (ich()) h += '<form class="lg-form">' + (meins ? '' : '<button type="button" class="lg-fotoantw" data-fa="' + x.id + '" aria-label="Mit am Foto antworta">📷</button>') +
      (window.TonAuf && TonAuf.kann() ? '<button type="button" class="lg-mik" data-sp="lg" aria-label="Sprachnachricht">🎙️</button>' : '') +
      (window.Antwort ? '<button type="button" class="lg-mik lg-aw" data-aw="lg" aria-label="Mit Spruch oder GIF antworta">＋</button>' : '') +
      '<input type="text" maxlength="120" placeholder="' + (meins ? 'Antwort schreiba …' : 'Schreib ebbes an ' + esc(vorn(x.name)) + ' …') + '" enterkeyhint="send"><button type="submit" aria-label="Schicka">➤</button></form>';
    var nR = r ? Object.keys(r.m).reduce(function (s2, w) { return s2 + (/^(u[0-3]|s\d+)$/.test(w) ? 0 : r.m[w].length); }, 0) : 0;
    h = '<button type="button" class="lg-hoch" data-hoch="1">︿ ' + (meins ? 'Wer hot\'s gsehn' + (nR + komm.length ? ' · ' + (nR + komm.length) + ' Reaktion' + (nR + komm.length === 1 ? '' : 'en') : '') : 'Reagiera') + '</button>' + h;
    u.innerHTML = h;
    umfrage(x, r, meins);
    stickMalen(x);
    if (rkEl && !rkEl.hidden && rkQ && rkQ.art === 'lag') rkMal();
    var neuI = u.querySelector('input');
    if (neuI && txt) neuI.value = txt;
    if (neuI && fok) neuI.focus();
  }
  // ---- Story-Extras: Gsehn vo, Umfrage, Antwort per Foto
  function datum(s) { var d = new Date(s * 1000); return d.getDate() + '.' + (d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2); }
  function aufWen(id) {
    var y = daten.lag.concat(hlDaten.lag).filter(function (q) { return q.id === id; })[0];
    return y ? (norm(y.name) === norm(ich()) ? 'dei Gschicht' : vorn(y.name) + 's Gschicht') : 'a Gschicht';
  }
  function gsehnMelden(id) {
    var g; try { g = JSON.parse(localStorage.getItem(K_GM) || '[]'); } catch (e) { g = []; }
    var k = norm(ich()) + ':' + id; if (g.indexOf(k) >= 0) return;
    g.push(k); try { localStorage.setItem(K_GM, JSON.stringify(g.slice(-400))); } catch (e) {}
    post('/api/foto', { gsehn: id });
  }
  function holGsehn(id) {
    var c = gsehnVo[id]; if (c && Date.now() - c.t < 30000) return;
    gsehnVo[id] = { t: Date.now(), l: c ? c.l : [] };
    fetch('/api/foto?gsehn=' + id, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.liste) return; gsehnVo[id].l = j.liste;
      if (folge[pos] && folge[pos].id === id) malen(true);
    }).catch(function () {});
  }
  function umfrage(x, r, meins) {
    var el = voll.querySelector('.lg-umf'); if (!el) return;
    var opt = []; try { opt = JSON.parse(x.opt || '[]'); } catch (e) {}
    if (!x.frage || opt.length < 2) { el.hidden = true; el.innerHTML = ''; return; }
    var l = opt.map(function (o, i) { return r.m['u' + i] || []; }), n = l.reduce(function (s, q) { return s + q.length; }, 0), mein = '';
    opt.forEach(function (o, i) { if (r.mein['u' + i]) mein = 'u' + i; });
    var zoag = meins || !!mein;
    el.hidden = false;
    el.innerHTML = '<p class="lg-umf-f">' + esc(x.frage) + '</p>' + l.map(function (q, i) {
      var p = n ? Math.round(q.length / n * 100) : 0, k = 'u' + i;
      return '<button type="button" class="lg-umf-o' + (mein === k ? ' an' : '') + '"' + (meins ? ' disabled' : ' data-u="' + k + '"') + '>' +
        (zoag ? '<i style="width:' + p + '%"></i>' : '') + '<span>' + esc(opt[i]) + '</span>' + (zoag ? '<b>' + p + ' %</b>' : '') + '</button>' +
        (meins && q.length ? '<small class="lg-umf-wer">' + esc(q.map(vorn).join(', ')) + '</small>' : '');
    }).join('') + '<small class="lg-umf-n">' + (n === 1 ? '1 Stimm' : n + ' Stimmen') + '</small>';
    umfPlatz();
  }
  // Umfrage dort, wo s'da Ersteller im Editor highschobn hod (upos "x,y" relativ zum Bild)
  function groesse(im, w, h) {
    var b = im.parentNode, bw = b.clientWidth, bh = b.clientHeight; if (!bw || !bh || !w || !h) return;
    var f = Math.min(bw / w, bh / h); im.style.width = Math.round(w * f) + 'px'; im.style.height = Math.round(h * f) + 'px';
  }
  // Vorladn: kloane Vorschau vo olle Storys, as große Bild vo da erstn ungsehna pro Person (landt im Speicher lp-fotos vom Service Worker)
  var vorGladn = {};
  function vorlad(id, gross) {
    var k = id + (gross ? 'g' : 'k'); if (vorGladn[k]) return;
    var i = new Image(); i.decoding = 'async'; i.src = '/api/foto?bild=' + id + (gross ? '' : '&klein=1'); vorGladn[k] = i;
  }
  function vorladAlle() {
    var l = (daten.lag || []).slice(), erste = {}, gs = gsehn();
    var los = function () {
      l.forEach(function (x) { vorlad(x.id, false); });
      // as große Bild, mit dem jede Person anfangt (erste ungsehne, sonst de erste), aa de eignen (Steffen 28.12.2026: „zu Beginn verpixelt“)
      l.forEach(function (x) { var n = norm(x.name); if (!erste[n] && gs.indexOf(x.id) < 0) { erste[n] = 1; vorlad(x.id, true); } });
      l.forEach(function (x) { var n = norm(x.name); if (!erste[n]) { erste[n] = 1; vorlad(x.id, true); } });
      var h = (hlDaten.lag || []).filter(function (x) { return gs.indexOf(x.id) < 0; })[0] || (hlDaten.lag || [])[0];
      if (h) vorlad(h.id, true);
    };
    if (window.requestIdleCallback) requestIdleCallback(los, { timeout: 2000 }); else setTimeout(los, 300);
  }
  function umfPlatz() {
    vidPlatz();
    var x = folge[pos], el = voll && voll.querySelector('.lg-umf'), im = voll && voll.querySelector('.lg-bild img');
    if (!el || !im || !x) return;
    var p = String(x.upos || '').split(',').map(Number);
    if (p.length !== 2 || isNaN(p[0]) || !im.offsetWidth) { el.style.left = el.style.top = el.style.width = el.style.bottom = el.style.transform = ''; return; }
    var w = Math.max(200, Math.min(320, im.offsetWidth * .74));
    el.style.width = w + 'px'; el.style.bottom = 'auto'; el.style.transform = 'translate(-50%,-50%)';
    el.style.left = Math.min(im.offsetLeft + im.offsetWidth - w / 2, Math.max(im.offsetLeft + w / 2, im.offsetLeft + p[0] * im.offsetWidth)) + 'px';
    el.style.top = (im.offsetTop + p[1] * im.offsetHeight) + 'px';
  }
  function stimm(x, k) {
    pause = true; tap();
    var me = ich(), an = !D.reaktionen.some(function (q) { return q[1] === -x.id && q[2] === k && norm(q[3]) === norm(me); });
    D.reaktionen = D.reaktionen.filter(function (q) { return !(q[1] === -x.id && /^u[0-3]$/.test(q[2]) && norm(q[3]) === norm(me)); });
    if (an) D.reaktionen.push([0, -x.id, k, me, Math.floor(Date.now() / 1000)]);
    malen(true);
    post('/api/reaktion', { eintrag: -x.id, was: k, an: an ? 1 : 0 }).then(function (r) {
      if (r && r.liste) { D.reaktionen = D.reaktionen.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
      else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
    });
  }
  function fotoAntwort(x) {
    if (!window.Foto) return;
    var i = voll.querySelector('.lg-form input'), text = i ? i.value.trim() : '';
    Foto.waehl(false).then(function (files) {
      if (!files || !files.length) return;
      if (window.Rueck && Rueck.toast) Rueck.toast('📷 Dei Antwort wird gschickt …');
      Foto.klein(files[0]).then(function (b) { return Foto.schick('lag', b, { text: text, antwort: x.id }); }).then(function (r) {
        if (r && r.ok) { if (i) i.value = ''; merk(r.id); if (window.Rueck && Rueck.toast) Rueck.toast('📷 Antwort isch drin, ' + vorn(x.name) + ' kriegt Bescheid!'); st = null; laden(); }
        else if (window.Rueck && Rueck.toast) Rueck.toast((r && r.error) || 'Hot ned klappt.');
      }).catch(function () { if (window.Rueck && Rueck.toast) Rueck.toast('Des Foto kann i ned lesa.'); });
    });
  }
  // ---- 🎵 Ton, Sticker zum Antippn, Sprachnachrichtn, Weiterteiln (Steffen, 29.12.2026)
  function tonAn(v) { if (v === undefined) { try { return localStorage.getItem('lp-lag-ton') !== '0'; } catch (e) { return true; } } try { localStorage.setItem('lp-lag-ton', v ? '1' : '0'); } catch (e) {} }
  function tonKnopfObn(x) { var b = voll && voll.querySelector('.lg-ton'); if (!b) return; b.hidden = !(x && (x.ton || x.video)); b.textContent = tonAn() ? '🔊' : '🔇'; }
  // 🎥 Video-Gschichtn (filmen.js, video.js): oa Video-Element für olle, damit iOS nach'm erstn Tipp aa mit Ton weiterspuit
  var vidFehl = false;
  function vidEl() { return voll && voll.querySelector('.lg-vid'); }
  function vidStopp() {
    var v = vidEl(), o = voll && voll.querySelector('.lg-vo'); if (!v) return;
    v.pause(); v.hidden = true; v.removeAttribute('src'); v.removeAttribute('poster'); v.dataset.id = ''; try { v.load(); } catch (e) {}
    if (o) { o.hidden = true; o.removeAttribute('src'); }
  }
  function vidPlatz() {
    var im = voll && voll.querySelector('.lg-bild img'); if (!im) return;
    [vidEl(), voll.querySelector('.lg-vo')].forEach(function (el) {
      if (!el) return; el.style.left = im.offsetLeft + 'px'; el.style.top = im.offsetTop + 'px'; el.style.width = im.offsetWidth + 'px'; el.style.height = im.offsetHeight + 'px';
    });
  }
  function vidStart(x) {
    var v = vidEl(), o = voll.querySelector('.lg-vo');
    if (!x || !x.video) { if (v && v.dataset.id) vidStopp(); return; }
    vidFehl = false; dz = Math.max(2000, (+x.vdauer || 7) * 1000);
    v.onerror = function () { vidFehl = true; v.hidden = true; };
    v.muted = !tonAn(); v.hidden = false;
    if (v.dataset.id !== String(x.video)) { v.poster = '/api/foto?bild=' + x.id; v.src = '/api/video?id=' + x.video; v.dataset.id = String(x.video); }
    try { v.currentTime = 0; } catch (e) {}
    var pr = v.play(); if (pr && pr.catch) pr.catch(function () { if (!v.muted) { v.muted = true; tonKnopfObn(x); var b = voll.querySelector('.lg-ton'); if (b) b.textContent = '🔇'; } v.play().catch(function () {}); });
    o.hidden = !x.vueber; if (x.vueber) o.src = '/api/video?ueber=' + x.video; else o.removeAttribute('src');
    vidPlatz();
  }
  function tonStart(x) {
    tonKnopfObn(x);
    if (!window.TonAuf) return;
    var t = x && x.ton && tonAn() ? x.ton : '';
    if (!t) { if (tonIs) { TonAuf.stopp(); musiAus(); tonIs = ''; } return; }
    if (tonIs === t + '#' + x.id) return;
    var mark = tonIs = t + '#' + x.id;
    var alle = t.split('|'), istM = function (q) { return /^(musik\/|blasmusik$)/.test(q); };
    var mu = alle.filter(istM)[0], l = alle.filter(function (q) { return !istM(q); });
    // Musi lafft über a eigns <audio> in da Schleifn, leis, wenn Sätz drüber kemma (Steffen, 29.12.2026: „Mach Musi und Sätze zusammen“)
    if (mu) musiSpui(mu, l.length ? .32 : .7); else musiAus();
    if (!l.length) return;
    // Sätz, Gräusch, Aufnahmen: oans nachm andern (Steffen, 29.12.2026, „mehrere Audios nacheinander“, "a|b|c").
    // De Gschicht bleibt so lang stehn, bis olle aus san (höchstens 30 s)
    var i = 0, id0 = x.id, t0s = performance.now();
    (function nexts() {
      if (tonIs !== mark || i >= l.length) return;
      var a = TonAuf.spui(l[i++], { vol: 1, ende: function (abbruch) { if (!abbruch) setTimeout(nexts, 250); } });
      if (!a) { nexts(); return; }
      var meta = function () {
        if (tonIs === mark && folge[pos] && folge[pos].id === id0 && isFinite(a.duration) && a.duration > 0)
          dz = Math.min(30000, Math.max(DAUER, dz, performance.now() - t0s + (a.duration - (a.currentTime || 0)) * 1000 + 250 * (l.length - i) + 700));
      };
      if (a.readyState >= 1) meta(); else a.addEventListener('loadedmetadata', meta, { once: true });
    })();
  }
  var musEl = null;
  function musiEl() { if (!musEl) { musEl = new Audio(); musEl.loop = true; musEl.preload = 'auto'; musEl.setAttribute('playsinline', ''); } return musEl; }
  // Im Tipp freischalta (iPhone): a stille WAV wirklich abspiela und erst danach anhalta. Früher play() ohne Quelle und glei pause(), des verwirft iOS.
  function musiFrei() {
    var a = musiEl(); if (a._frei || a.getAttribute('src')) return; a._frei = 1;
    try {
      a.src = window.TonAuf && TonAuf.stille ? TonAuf.stille() : ''; a.muted = true;
      var p = a.play();
      var fertig = function () { if (a.getAttribute('src') === (TonAuf.stille && TonAuf.stille())) { try { a.pause(); } catch (e) {} } a.muted = false; };
      if (p && p.then) p.then(fertig, function () { a._frei = 0; a.muted = false; }); else fertig();
    } catch (e) { a._frei = 0; a.muted = false; }
  }
  function musiSpui(t, vol) {
    if (window.HsTon && !HsTon.musik) { musiAus(); return; }   // Einstellung „🎺 Musik“ (oder da Ton) isch aus
    var a = musiEl(), u = window.TonAuf ? TonAuf.url(t) : ''; if (!u) return;
    try { if (window.Sfx && Sfx.sitzung) Sfx.sitzung(); } catch (e) {}   // iPhone: trotz Lautlos-Schalter
    a._frei = 1; a.muted = false; a.volume = vol;
    if (a.getAttribute('src') !== u) { a.src = u; try { a.currentTime = 0; } catch (e) {} }
    var p = a.play(); if (p && p.catch) p.catch(function () {});
  }
  function musiAus() { if (musEl) try { musEl.pause(); } catch (e) {} }
  // Musik in de Einstellunga aus, aber 🔊 tippt: Hinweis mit „Ischalta“ statt stumm bleiba
  function hatMusi(x) { return /(^|\|)(musik\/|blasmusik($|\|))/.test(String(x && x.ton || '')); }
  var musHT = 0;
  function musHinweis(an) {
    if (!voll) return; var h = voll.querySelector('.lg-mushw');
    if (!an) { if (h) h.remove(); return; }
    if (!h) { h = document.createElement('div'); h.className = 'lg-mushw'; h.innerHTML = '<span>🎺 Musik isch in de Einstellunga aus</span><button type="button" class="lg-musei">Ischalta</button>'; voll.appendChild(h); }
    clearTimeout(musHT); musHT = setTimeout(function () { musHinweis(false); }, 6000);
  }
  addEventListener('hs-musik', function () { if (window.HsTon && !HsTon.musik) musiAus(); });
  function tonKnopf(id) { return '<button type="button" class="lg-tonk" data-tonk="' + id + '">▶ 🎙️ Sprachnachricht</button>'; }
  function kommSpui(b) {
    if (!window.TonAuf) return;
    var id = b.getAttribute('data-tonk'), t = 't:' + id; pause = true; tap();
    if (TonAuf.spielt() === t) { TonAuf.stopp(); return; }
    tonIs = ''; musiAus(); TonAuf.frei();
    [].forEach.call(document.querySelectorAll('[data-tonk]'), function (q) { q.classList.remove('spielt'); });
    b.classList.add('spielt'); b.firstChild && (b.textContent = '❚❚ 🎙️ Sprachnachricht');
    TonAuf.spui(t, { ende: function () { [].forEach.call(document.querySelectorAll('[data-tonk="' + id + '"]'), function (q) { q.classList.remove('spielt'); q.textContent = '▶ 🎙️ Sprachnachricht'; }); } });
  }
  var spRec = null;
  function sprachAntwort(b, fertig) {
    if (!window.TonAuf) return;
    if (!norm(ich())) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
    pause = true;
    if (!spRec) {
      if (b._los) return; b._los = 1; TonAuf.stopp(); musiAus(); tonIs = ''; b.textContent = '…';
      // Wachhund (Steffen, 29.12.2026: „Tonaufnahme geht nicht“): antwort's Mikro ned, gibt da Knopf nach 8 s wieder frei
      var wh = setTimeout(function () { if (b._los) { b._los = 0; b.textContent = '🎙️'; if (window.Rueck && Rueck.toast) Rueck.toast('S Mikrofon antwort ned. Schau, ob\'s in de Einstellungen erlaubt isch, und probier\'s nomol.'); } }, 8000);
      TonAuf.start({ tick: function (s2) { if (spRec && spRec.b) spRec.b.textContent = '■ ' + Math.floor(s2) + ' s'; } }).then(function (c) {
        clearTimeout(wh); if (!b._los) { c.weg(); return; }
        b._los = 0; spRec = { c: c, b: b, t0: Date.now() }; b.classList.add('an'); b.textContent = '■ 0 s'; tap();
      }, function (e) { clearTimeout(wh); b._los = 0; b.textContent = '🎙️'; if (window.Rueck && Rueck.toast) Rueck.toast(e.message); });
      return;
    }
    var r0 = spRec; spRec = null; r0.b.classList.remove('an'); r0.b.textContent = '…';
    r0.c.stopp().then(function (a) { return TonAuf.hoch(a); }).then(function (id) {
      r0.b.textContent = '🎙️'; tap(); fertig(id);
      if (window.Rueck && Rueck.toast) Rueck.toast('✓ Sprachnachricht gschickt');
    }, function (e) { r0.b.textContent = '🎙️'; if (window.Rueck && Rueck.toast) Rueck.toast(e.message); });
  }
  function tonKomm(x, id) {
    D.kommentare.push([0, -x.id, ich(), '🎙️ Sprachnachricht', Math.floor(Date.now() / 1000), [], id]); malen(true);
    post('/api/kommentar', { eintrag: -x.id, text: '', ton: id }).then(function (r) {
      if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
      else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
    });
  }
  function anhKomm(x, a) {
    if (!norm(ich())) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
    D.kommentare.push([0, -x.id, ich(), a.text || '🎞️ GIF', Math.floor(Date.now() / 1000), [], 0, a.anh]); malen(true);
    post('/api/kommentar', { eintrag: -x.id, text: a.text || '', anh: a.anh }).then(function (r) {
      if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); if (window.Rueck && Rueck.toast) Rueck.toast('✓ An ' + vorn(x.name) + ' gschickt'); }
      else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
    });
  }
  // 🎙️ startet scho beim Loslassn vom Finger (pointerup), ned erst beim Klick (Steffen, 29.12.2026: „Mikro Button ist tot“ am iPhone,
  // am Computer ging's); da Klick danach werd ignoriert. Nomoi tippn = stopp und schicka.
  function spSchoGmacht(b) { return b._pu && Date.now() - b._pu < 900; }
  function spPointer(e, fertig) {
    var b = e.target.closest('[data-sp]'); if (!b || e.pointerType === 'mouse') return;
    if (spSchoGmacht(b)) return;
    b._pu = Date.now();
    var lang = b._pd && Date.now() - b._pd > 700;
    if (spRec && spRec.b === b && !lang && spRec.t0 && Date.now() - spRec.t0 < 700) return;   // grad erst gstartet
    try { sprachAntwort(b, fertig); } catch (er) { b._los = 0; b.textContent = '🎙️'; if (window.Rueck && Rueck.toast) Rueck.toast('🎙️ ' + (er && er.message || 'goht ned')); }
  }
  function erinnert(id) { try { return (JSON.parse(localStorage.getItem('lp-erinner') || '[]') || []).indexOf(id) >= 0; } catch (e) { return false; } }
  function stickInfo(d, x) {
    var meins = norm(x.name) === norm(ich()), v = { meins: meins };
    if (d.k === 'regler') {
      var l = D.reaktionen.filter(function (q) { return q[1] === -x.id && /^s\d+$/.test(q[2]); }), me = norm(ich());
      v.wer = l.map(function (q) { return [vorn(q[3]), +q[2].slice(1)]; });
      v.n = l.length; v.schnitt = l.length ? Math.round(v.wer.reduce(function (a, q) { return a + q[1]; }, 0) / l.length) : null;
      l.forEach(function (q) { if (norm(q[3]) === me) v.wert = +q[2].slice(1); });
    }
    if (d.k === 'count') v.erinnert = erinnert(x.id);
    if (d.k === 'sprach' && window.TonAuf) v.spielt = TonAuf.spielt() === 't:' + d.ton;
    return v;
  }
  function stickMalen(x) {
    var c = voll && voll.querySelector('.lg-stk'), im = voll && voll.querySelector('.lg-bild img');
    if (!c) return;
    if (!x || !x.stick || !x.stick.length || !window.Stick) { if (c.innerHTML) c.innerHTML = ''; return; }
    if (rg) return;   // ned mittn im Schiabn neu baun
    var fw = im.offsetWidth, fh = im.offsetHeight; if (!fw || !fh) return;
    c.innerHTML = x.stick.map(function (d, i) { return '<div class="lg-sd' + (d.k === 'gif' ? ' lg-sdg' : '') + '" data-si="' + i + '">' + Stick.html(d, fw, stickInfo(d, x)) + '</div>'; }).join('');
    [].forEach.call(c.children, function (el) {
      var d = x.stick[+el.getAttribute('data-si')];
      el.style.left = (im.offsetLeft + d.x * fw) + 'px'; el.style.top = (im.offsetTop + d.y * fh) + 'px';
      // ±3,2 kimmt nur vom altn Abschneidn am Server (Steffen, 29.12.2026: Schieberegler am Kopf), echte Winkl san höchstens ±3,14: dann grad hinstelln
      var rr = Math.abs(d.r || 0) > 3.16 ? 0 : (d.r || 0);
      el.style.transform = 'translate(-50%,-50%) rotate(' + rr + 'rad) scale(' + (d.s || 1) + ')';
    });
  }
  var ctZ = 0;
  function ctTick() {
    var n = performance.now(); if (n - ctZ < 250) return; ctZ = n;
    var l = voll && voll.querySelectorAll('.ia-ct-z'); if (!l || !l.length || !window.Stick) return;
    [].forEach.call(l, function (el) { var t = Stick.rest(+el.getAttribute('data-ziel')); if (el.textContent !== t) el.textContent = t; });
  }
  function stickTipp(sd, t) {
    var x = folge[pos]; if (!x || !x.stick) return;
    var d = x.stick[+sd.getAttribute('data-si')]; if (!d) return;
    if (d.k === 'ort' && window.Ort) { tap(); pause = true; Ort.karte({ name: d.name, lat: d.lat, lon: d.lon }); return; }
    if (d.k === 'sprach' && window.TonAuf) {
      tap(); var tt = 't:' + d.ton;
      if (TonAuf.spielt() === tt) { TonAuf.stopp(); pause = false; stickMalen(x); return; }
      tonIs = ''; musiAus(); pause = true; TonAuf.frei();
      TonAuf.spui(tt, { ende: function () { pause = false; if (folge[pos] === x) stickMalen(x); } });
      stickMalen(x); return;
    }
    if (d.k === 'count' && t.closest('[data-erinner]')) {
      if (!norm(ich())) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
      tap(); pause = true;
      var l; try { l = JSON.parse(localStorage.getItem('lp-erinner') || '[]') || []; } catch (e) { l = []; }
      var an = l.indexOf(x.id) < 0;
      l = l.filter(function (q) { return q !== x.id; }); if (an) l.push(x.id);
      try { localStorage.setItem('lp-erinner', JSON.stringify(l.slice(-100))); } catch (e) {}
      stickMalen(x);
      post('/api/foto', { erinner: x.id, an: an ? 1 : 0 }).then(function (r) { if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error); });
      if (an && window.Rueck && Rueck.toast) Rueck.toast('🔔 I sag dr Bscheid, wenn\'s so weit isch' + (window.Notification && Notification.permission !== 'granted' ? ' (schalt d\'Nachrichta ei: dei Kopf oba rechts)' : '') + '.');
    }
  }
  function weiterteiln(id) {
    var x = folge.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    pause = true; tap();
    if (window.Rueck && Rueck.toast) Rueck.toast('Lädt …');
    fetch('/api/foto?bild=' + id).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (bl) {
      zua();
      neu({ bild: bl, chip: '↪️ vo ' + vorn(x.name), vo: id, titel: '➕ Zu deiner Gschicht' });
    }).catch(function () { if (window.Rueck && Rueck.toast) Rueck.toast('Des Bild kann i grad ned hola.'); });
  }
  function lauf() {
    raf = requestAnimationFrame(function () {
      if (!voll || voll.hidden) return;
      if (rkQ && rkQ.art === 'lag') pause = true;   // Blatt offn = Pause
      var b = voll.querySelectorAll('.lg-bars b'), x = folge[pos], vonIhm = D === hlDaten ? folge : folge.filter(function (y) { return gn(y) === gn(x); }), k = vonIhm.indexOf(x);
      ctTick();
      var v = x && x.video && !vidFehl ? vidEl() : null;
      if (v) {
        // Video: da Balkn folgt'm Video (wart aa, wenn's no lädt), Pause = Video steht
        if (pause) { if (!v.paused) v.pause(); lauf(); return; }
        if (v.paused && !v.ended && v.readyState >= 2) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
        var dv = v.duration, fv = v.ended ? 1 : (isFinite(dv) && dv > 0 ? v.currentTime / dv : 0);
        if (b[k]) b[k].style.width = (Math.min(1, fv) * 100) + '%';
        t0 = performance.now() - fv * dz;   // falls's Video spaada ausfallt, macht da Balkn mit da Zeit weida
        if (fv >= 1) { geh(1); return; }
        lauf(); return;
      }
      if (pause) { t0 = performance.now() - (parseFloat(b[k] && b[k].style.width) || 0) / 100 * dz; lauf(); return; }
      var f = Math.min(1, (performance.now() - t0) / dz);
      if (b[k]) b[k].style.width = (f * 100) + '%';
      if (f >= 1) { geh(1); return; }
      lauf();
    });
  }
  function post(url, body) {
    body.name = ich(); body.dev = window.Foto ? Foto.geraet() : '';
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { error: 'Koi Netz.' }; });
  }
  function klick(e) {
    var t = e.target;
    if (Date.now() - gwischt < 400) return;   // nach'm Wischn ned glei weidablättern
    if (t.closest('.lg-zu')) { zua(); return; }
    // Kopf oder Nam obn antippn = Profilseitn (Steffen, 29.12.2026, Punkt 8)
    var pw = t.closest('.lg-wer .lg-wk, .lg-wer b');
    if (pw && window.Profil) { var pn = voll.querySelector('.lg-wer').getAttribute('data-wer'); zua(); setTimeout(function () { Profil.zeig(pn); }, 60); return; }
    var mn = voll.querySelector('.lg-menue');
    if (t.closest('.lg-dots')) {
      tap(); mn.hidden = !mn.hidden;
      if (!mn.hidden) { mAlt = pause; pause = true; var xx = folge[pos]; if (xx && window.Foto && Foto.vorhol) Foto.vorhol('/api/foto?bild=' + xx.id); } else pause = mAlt;
      return;
    }
    if (!mn.hidden && !t.closest('.lg-menue')) { mn.hidden = true; pause = mAlt; return; }   // Menü zua, sonst nix
    // Steffen, 29.12.2026: „Antwort auf dei Gschicht“ antippn = zur Original-Gschicht
    var auf = t.closest('[data-auf]');
    if (auf && +auf.getAttribute('data-auf')) { tap(); zeig(+auf.getAttribute('data-auf'), true); return; }
    if (t.closest('.lg-musei')) { if (window.hsMusikEi) hsMusikEi(); musHinweis(false); tonIs = ''; if (folge[pos]) tonStart(folge[pos]); return; }
    if (t.closest('.lg-ton') && folge[pos] && hatMusi(folge[pos]) && window.HsTon && !HsTon.musik) { tap(); tonAn(true); tonIs = ''; tonStart(folge[pos]); tonKnopfObn(folge[pos]); musHinweis(true); return; }
    if (t.closest('.lg-ton')) { tap(); tonAn(!tonAn()); var x0 = folge[pos], vv = vidEl(); if (vv) vv.muted = !tonAn(); if (tonAn() && x0) { tonIs = ''; tonStart(x0); } else if (window.TonAuf) { TonAuf.stopp(); musiAus(); tonIs = ''; } tonKnopfObn(x0); return; }
    var tk = t.closest('[data-tonk]');
    if (tk) { kommSpui(tk); return; }
    var sp = t.closest('[data-sp]');
    if (sp) { if (!spSchoGmacht(sp)) sprachAntwort(sp, function (id) { var xx = folge[pos]; if (xx) tonKomm(xx, id); }); return; }
    var awt = t.closest('[data-awt]');
    if (awt && window.Antwort) { pause = true; Antwort.spui(awt); return; }
    var aw = t.closest('[data-aw]');
    if (aw && window.Antwort) { var xa = folge[pos]; if (!xa) return; pause = true; tap(); Antwort.waehl({ an: vorn(xa.name) }, function (a) { anhKomm(xa, a); }); return; }
    var sd = t.closest('.lg-sd');
    if (sd) { stickTipp(sd, t); return; }
    var rp = t.closest('[data-repost]');
    if (rp) { weiterteiln(+rp.getAttribute('data-repost')); return; }
    var nav = t.closest('[data-nav]');
    if (nav) { tap(); geh(+nav.getAttribute('data-nav')); return; }
    var x = folge[pos]; if (!x) return;
    if (t.closest('[data-hoch]') || t.closest('.lg-mein > span:first-child')) { pause = true; rkOffn(rkLag(x)); return; }
    var em = t.closest('[data-e]');
    if (em) {
      var w = em.getAttribute('data-e'), an = !em.classList.contains('an');
      pause = true; tap();
      // sofort zoagn, dann schicka
      if (an) D.reaktionen.push([0, -x.id, w, ich(), Math.floor(Date.now() / 1000)]); else D.reaktionen = D.reaktionen.filter(function (r) { return !(r[1] === -x.id && r[2] === w && norm(r[3]) === norm(ich())); });
      malen(true);
      if (an) try { if (window.Sfx && Sfx.play) Sfx.play(w === 'lach' ? 'gerti_lacht' : 'plopp', .5); } catch (er) {}
      post('/api/reaktion', { eintrag: -x.id, was: w, an: an ? 1 : 0 }).then(function (r) {
        if (r && r.liste) { D.reaktionen = D.reaktionen.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
      });
      return;
    }
    var um = t.closest('[data-u]');
    if (um) { stimm(x, um.getAttribute('data-u')); return; }
    var hk = t.closest('[data-hl]');
    if (hk) {
      pause = true; tap(); var an2 = x.hl != 1;
      post('/api/foto', { hl: x.id, an: an2 ? 1 : 0 }).then(function (r) {
        if (r && r.ok) { x.hl = an2 ? 1 : null; malen(true); if (window.Rueck && Rueck.toast) Rueck.toast(an2 ? '⭐ Isch jetzt a Highlight und bleibt' : 'Koi Highlight meh'); hlSt = null; ladenHL(); }
        else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
      });
      return;
    }
    var fa = t.closest('[data-fa]');
    if (fa) { pause = true; fotoAntwort(x); return; }
    // Bild speichern (Steffen, 28.12.2026): am iPhone übers Teiln-Blatt („Bild sichern“), sonst als Download
    if (t.closest('[data-dl]')) {
      mn.hidden = true; pause = true; tap();
      if (window.Foto && Foto.speichern) Foto.speichern('/api/foto?bild=' + x.id, 'hossingen-' + vorn(x.name).toLowerCase() + '-' + x.id + '.jpg').then(function (r) {
        if (r === 'fehl' && window.Rueck && Rueck.toast) Rueck.toast('Speichera hot ned klappt.');
        pause = mAlt;
      });
      return;
    }
    // Hossingen: fremde Gschicht an den Betreiber melden (Mail, Löschen auf der Admin-Seite)
    if (t.closest('[data-meld]')) { mn.hidden = true; pause = true; window.LagMelden(x.id, function () { pause = mAlt; }); return; }
    if (t.closest('[data-edit]')) {   // Hossingen: eigene Gschicht nachträglich korrigieren (Bildunterschrift, Umfrage, Sticker-Texte)
      mn.hidden = true; pause = true;
      var nst = (D.reaktionen || []).filter(function (q) { return q[1] === -x.id && /^u[0-3]$/.test(q[2]); }).length;
      window.LagBearbeiten(x, nst, function (neu) { pause = mAlt; if (neu) { for (var k in neu) x[k] = neu[k]; x.bearb = 1; st = null; hlSt = null; malen(); laden(); } });
      return;
    }
    var wg = t.closest('[data-weg]');
    if (wg) {
      pause = true; mn.hidden = true;
      Frag.ja('Dei Gschicht lösche?', { ja: 'Lösche', rot: true }).then(function (ok) {
        if (!ok) { pause = mAlt; return; }
        Foto.weg(x.id).then(function () { D.lag = D.lag.filter(function (y) { return y.id !== x.id; }); if (D !== daten) daten.lag = daten.lag.filter(function (y) { return y.id !== x.id; }); st = null; hlSt = null; malen(); laden(); });
      });
      return;
    }
    var kw = t.closest('[data-kweg]');
    if (kw) {
      pause = true;
      var id = +kw.getAttribute('data-kweg');
      Frag.ja('Dein Kommentar lösche?', { ja: 'Lösche', rot: true }).then(function (ok) { if (ok) post('/api/kommentar', { weg: id }).then(function (r) { if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); } }); });
    }
  }
  function schreib() {
    var x = folge[pos], i = voll && voll.querySelector('.lg-form input'); if (!x || !i) return;
    var text = i.value.trim(); if (!text) return;
    i.value = ''; pause = true;
    D.kommentare.push([0, -x.id, ich(), text, Math.floor(Date.now() / 1000)]); malen(true);
    post('/api/kommentar', { eintrag: -x.id, text: text }).then(function (r) {
      if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
      else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
    });
  }

  // ---- Hochwischn = Reaktions-Blatt wia bei Instagram (Steffen, 28.12.2026, „A“): bei fremde Storys und Park-News
  // große Emojis, Sprüch und Antwortfeld, bei de eignen d'Liste, wer's gsehn und wia reagiert oder wos gschriebn hod.
  var SPR = [['sauber', 'Sauber!'], ['respekt', 'Respekt, Kerle!'], ['kannaa', 'Des kann i au!'], ['glueck', 'Glück ghet!'], ['revanche', 'Revanche!'], ['wahnsinn', 'Heilandsack!'], ['wart', 'Wart no, i krieg di!'], ['pfundig', 'Subber!'], ['schee', 'Isch des schee!'], ['glaab', 'Des glaub i ned!'], ['hammer', 'Hammer!'], ['gfreit', 'Freit mi!'], ['neid', 'Do wär i gern dabei!'], ['aufpassn', 'Pass uff di uff!']];   // Hossingen: schwäbisch, gleiche Schlüssel wie der Server (gschichtn.js)
  var EMO5 = [['applaus', '👏'], ['lach', '😂'], ['feuer', '🔥'], ['staun', '😮']];
  // 6 neie Emojis (Steffen, 29.12.2026, „C“): im Reaktions-Blatt olle, unten im Vollbild bleibn de 4
  var EMO_NEU = [['liab', '❤️'], ['verliebt', '😍'], ['party', '🥳'], ['affe', '🙈'], ['traurig', '😢'], ['prost', '🍻']], EMO_ALLE = EMO.concat(EMO_NEU), EMO5_ALLE = EMO5.concat(EMO_NEU);
  var rkEl = null, rkQ = null;
  function rkSpr(w) { for (var i = 0; i < SPR.length; i++) if (SPR[i][0] === w) return SPR[i][1]; return ''; }
  function rkEm(w) { var l = EMO5_ALLE; for (var i = 0; i < l.length; i++) if (l[i][0] === w) return l[i][1]; return ''; }
  // Quelle Story: Daten aus D (Reaktionen [id, eintrag, was, name], Kommentare [id, eintrag, name, text, zeit], eintrag = -id)
  function rkLag(x) {
    return {
      art: 'lag', id: x.id, name: x.name, emo: EMO_ALLE, spr: true,
      daten: function () {
        return { r: D.reaktionen.filter(function (q) { return q[1] === -x.id && !/^(u[0-3]|s\d+)$/.test(q[2]); }).map(function (q) { return [q[2], q[3], q[4] || 0]; }),
          k: D.kommentare.filter(function (c) { return c[1] === -x.id; }).map(function (c) { return [c[0], c[2], c[3], c[4] || 0, c[5] || [], c[6] || 0, c[7] || '']; }),
          g: (gsehnVo[x.id] && gsehnVo[x.id].l || []).map(function (g) { return g[0]; }) };
      },
      setz: function (w) {
        var me = ich(), da = D.reaktionen.some(function (q) { return q[1] === -x.id && q[2] === w && norm(q[3]) === norm(me); }), an = !da;
        if (an && rkSpr(w)) D.reaktionen = D.reaktionen.filter(function (q) { return !(q[1] === -x.id && rkSpr(q[2]) && norm(q[3]) === norm(me)); });
        if (an) D.reaktionen.push([0, -x.id, w, me, Math.floor(Date.now() / 1000)]); else D.reaktionen = D.reaktionen.filter(function (q) { return !(q[1] === -x.id && q[2] === w && norm(q[3]) === norm(me)); });
        malen(true);
        post('/api/reaktion', { eintrag: -x.id, was: w, an: an ? 1 : 0 }).then(function (r) {
          if (r && r.liste) { D.reaktionen = D.reaktionen.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
          else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
        });
        return an;
      },
      schreib: function (text) {
        D.kommentare.push([0, -x.id, ich(), text, Math.floor(Date.now() / 1000)]); malen(true);
        post('/api/kommentar', { eintrag: -x.id, text: text }).then(function (r) {
          if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
          else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
        });
      },
      ton: function (id) { tonKomm(x, id); },
      anh: function (a) { anhKomm(x, a); },
      kweg: function (id) {
        post('/api/kommentar', { weg: id }).then(function (r) { if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); } });
      },
      herz: function (kid, an) {
        var me = ich();
        D.kommentare.forEach(function (c) { if (c[0] === kid) { var l = (c[5] || []).filter(function (n) { return norm(n) !== norm(me); }); if (an) l.push(me); c[5] = l; } });
        malen(true);
        post('/api/kommentar', { herz: kid, an: an }).then(function (r) {
          if (r && r.liste) { D.kommentare = D.kommentare.filter(function (q) { return q[1] !== -x.id; }).concat(r.liste); malen(true); }
          else if (r && r.error && window.Rueck && Rueck.toast) Rueck.toast(r.error);
        });
      }
    };
  }
  // Quelle Park-News: Reaktionen laffa über d'Chronik (gleicher Eintrag wia im Feed „Wos is los“)
  function rkPn(x) {
    return {
      art: 'pn', id: x.id, name: x.name, emo: EMO5_ALLE, spr: true,
      daten: function () { var d = window.Chronik && Chronik.rx ? Chronik.rx(x.id) : { r: [], k: [] }; d.g = null; return d; },
      setz: function (w) {
        var me = ich(), d = this.daten(), an = !d.r.some(function (q) { return q[0] === w && norm(q[1]) === norm(me); });
        if (window.Chronik && Chronik.reagier) Chronik.reagier(x.id, x.name, w);
        return an;
      },
      schreib: function (text) { if (window.Chronik && Chronik.kommentier) Chronik.kommentier(x.id, x.name, text); },
      herz: function (kid, an) { if (window.Chronik && Chronik.herz) Chronik.herz(x.id, x.name, kid, an); },
      kweg: function (id) { if (window.Chronik && Chronik.kommWeg) Chronik.kommWeg(x.id, x.name, id); }
    };
  }
  if (window.Chronik) Chronik.onRx = function () { if (rkQ && rkQ.art === 'pn' && rkEl && !rkEl.hidden) rkMal(); };
  function rkOffn(q, zieh) {
    rkQ = q;
    if (!rkEl) {
      rkEl = document.createElement('div'); rkEl.className = 'rk-blatt'; rkEl.hidden = true;
      rkEl.innerHTML = '<div class="rk-hg"></div><div class="rk-karte"><div class="rk-kopf"><i class="rk-griff"></i><button type="button" class="rk-zu" aria-label="Zu">✕</button></div><div class="rk-inhalt"></div></div>';
      document.body.appendChild(rkEl);
      rkEl.addEventListener('click', rkKlick);
      rkEl.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-sp]'); if (b) b._pd = Date.now(); });
      rkEl.addEventListener('pointerup', function (e) { if (rkQ && rkQ.ton) spPointer(e, function (id) { if (rkQ && rkQ.ton) rkQ.ton(id); }); });
      rkEl.addEventListener('submit', function (e) {
        e.preventDefault();
        var i = rkEl.querySelector('.rk-form input'), t = i ? i.value.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
        if (!rkQ) return;
        if (!t) {   // Steffen, 29.12.2026: „Senden klappt ned, hab Pfundig ausgwählt“: Sprüch und Emojis gehn scho beim Antippn raus
          var gw = Array.prototype.map.call(rkEl.querySelectorAll('.rk-s.an, .rk-e.an'), function (b) { return b.textContent.replace(/\d+$/, '').trim(); });
          if (gw.length && window.Rueck && Rueck.toast) Rueck.toast('✓ ' + gw.join(' ') + ' isch scho bei ' + vorn(rkQ.name));
          else if (i) i.focus();
          return;
        }
        if (!norm(ich())) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
        i.value = ''; tap(); rkQ.schreib(t);
      });
      // Runterwischn = zua, aa obn auf'm dunkln Teil (Steffen, 28.12.2026: „von der oberen Hälfte nach unten wischen schließt nicht“).
      // Bewegt wird bloß transform, oamoi pro Bild (requestAnimationFrame), sonst ruckelt's am iPhone.
      var y0 = null, dy = 0, an = false, lT = [], raf = 0, k = rkEl.querySelector('.rk-karte'), inh = rkEl.querySelector('.rk-inhalt'), hg = rkEl.querySelector('.rk-hg');
      function malZ() { raf = 0; k.style.transform = 'translate3d(0,' + dy + 'px,0)'; hg.style.opacity = String(Math.max(.15, 1 - dy / 450)); }
      rkEl.addEventListener('touchstart', function (e) {
        y0 = null;
        if (e.touches.length !== 1 || !rkEl.classList.contains('rk-da') || e.target.closest('input, textarea')) return;
        if (inh.contains(e.target) && inh.scrollTop > 0) return;
        y0 = e.touches[0].clientY; dy = 0; an = false; lT = [[e.timeStamp, y0]];
      }, { passive: true });
      rkEl.addEventListener('touchmove', function (e) {
        if (y0 === null) return;
        var d = e.touches[0].clientY - y0;
        if (!an) { if (d < -6) { y0 = null; return; } if (d < 6) return; an = true; y0 += 6; k.style.transition = 'none'; hg.style.transition = 'none'; }
        dy = Math.max(0, e.touches[0].clientY - y0);
        lT.push([e.timeStamp, e.touches[0].clientY]); if (lT.length > 5) lT.shift();
        if (e.cancelable) e.preventDefault();   // sonst federt d'Liste mit
        if (!raf) raf = requestAnimationFrame(malZ);
      }, { passive: false });
      function ende() {
        if (y0 === null) return; y0 = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        if (!an) return; an = false;
        var a = lT[0], b = lT[lT.length - 1], v = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
        gwischt = Date.now();
        k.style.transition = ''; hg.style.transition = ''; hg.style.opacity = '';
        if (dy > 90 || (dy > 25 && v > .45)) rkZua(); else k.style.transform = '';
        dy = 0;
      }
      rkEl.addEventListener('touchend', ende); rkEl.addEventListener('touchcancel', ende);
    }
    rkMal();
    rkEl.hidden = false;
    var k2 = rkEl.querySelector('.rk-karte'); k2.style.transform = '';
    if (zieh) { rkEl.classList.add('rk-zieh'); k2.style.transition = 'none'; return; }   // folgt dann'm Finger (rkZieh)
    requestAnimationFrame(function () { rkEl.classList.add('rk-da'); });
    tap();
  }
  // Hochwischn wia bei Instagram: as Blatt kimmt glei mit'm Finger mit, Loslassn entscheidt (Steffen, 28.12.2026: „fühlt sich sperrig an“)
  // Höhe nur oamoi messn und oamoi pro Bild maln (vorher bei jeder Fingerbewegung neu gmessn = Ruckeln)
  var rzH = 0, rzD = 0, rzRaf = 0;
  function rzMal() {
    rzRaf = 0; if (!rkEl || rkEl.hidden) return;
    rkEl.querySelector('.rk-karte').style.transform = 'translate3d(0,' + Math.max(0, rzH - rzD * 1.15) + 'px,0)';
    rkEl.querySelector('.rk-hg').style.opacity = String(Math.min(1, rzD / rzH));
  }
  function rkZieh(d) {
    if (!rkEl || rkEl.hidden) return;
    if (!rzH) rzH = rkEl.querySelector('.rk-karte').offsetHeight || 400;
    rzD = d; if (!rzRaf) rzRaf = requestAnimationFrame(rzMal);
  }
  function rkZiehEnde(d, v) {
    if (!rkEl || rkEl.hidden) return false;
    var k = rkEl.querySelector('.rk-karte'), hg = rkEl.querySelector('.rk-hg');
    if (rzRaf) { cancelAnimationFrame(rzRaf); rzRaf = 0; } rzH = 0;
    rkEl.classList.remove('rk-zieh');
    k.style.transition = ''; hg.style.opacity = '';
    if (d > 45 || v > .35) { rkEl.classList.add('rk-da'); k.style.transform = ''; tap(); return true; }
    k.style.transform = '';
    var q = rkQ; rkQ = null;
    setTimeout(function () { if (!rkQ) rkEl.hidden = true; }, 220);
    if (q && q.art === 'pn') pnPause = false; else if (q) pause = false;
    return false;
  }
  function rkZua() {
    if (!rkEl || rkEl.hidden) return;
    var i = rkEl.querySelector('input'); if (i) i.blur();
    rkEl.classList.remove('rk-da');
    setTimeout(function () { rkEl.hidden = true; rkEl.querySelector('.rk-karte').style.transform = ''; }, 200);
    var q = rkQ; rkQ = null;
    if (q && q.art === 'pn') pnPause = false; else if (q) pause = false;
  }
  function rkMal() {
    if (!rkEl || !rkQ) return;
    var q = rkQ, d = q.daten(), me = norm(ich()), meins = norm(q.name) === me, inh = rkEl.querySelector('.rk-inhalt');
    var alt = inh.querySelector('.rk-form input'), txt = alt ? alt.value : '', fok = alt && document.activeElement === alt;
    // Reaktionen (Emoji, Spruch) kompakt pro Person, Kommentare darunter in da Reihenfolge, wia's gschriebn worn san
    // (Steffen, 28.12.2026: „chronologisch, ned nach Autor gruppiert“)
    var leit = {}, reih = [];
    function p(n) { var k = norm(n); if (!leit[k]) { leit[k] = { n: n, e: [], s: '', g: false, t: 0 }; reih.push(k); } return leit[k]; }
    (d.g || []).forEach(function (n) { p(n).g = true; });
    d.r.forEach(function (r) { var o = p(r[1]); o.t = Math.max(o.t, r[2] || 0); if (rkSpr(r[0])) o.s = rkSpr(r[0]); else if (rkEm(r[0])) o.e.push(rkEm(r[0])); });
    var h = '';
    if (!meins) {
      var zahl = {}, mein = {};
      d.r.forEach(function (r) { zahl[r[0]] = (zahl[r[0]] || 0) + 1; if (norm(r[1]) === me) mein[r[0]] = 1; });
      h += '<p class="rk-tit">Wie gfällt\'s dir?</p><div class="rk-emo">' + q.emo.map(function (e) {
        return '<button type="button" class="rk-e' + (mein[e[0]] ? ' an' : '') + '" data-rk="' + e[0] + '"><span>' + e[1] + '</span>' + (zahl[e[0]] ? '<small>' + zahl[e[0]] + '</small>' : '') + '</button>';
      }).join('') + '</div>';
      if (q.spr) h += '<div class="rk-spr">' + SPR.map(function (s) { return '<button type="button" class="rk-s' + (mein[s[0]] ? ' an' : '') + '" data-rk="' + s[0] + '">' + esc(s[1]) + '</button>'; }).join('') + '</div>';
    }
    var form = !ich() ? '' : '<form class="rk-form">' + (q.ton && window.TonAuf && TonAuf.kann() ? '<button type="button" class="rk-mik lg-mik" data-sp="rk" aria-label="Sprachnachricht">🎙️</button>' : '') +
      (q.anh && window.Antwort ? '<button type="button" class="rk-mik lg-mik lg-aw" data-aw="rk" aria-label="Mit Spruch oder GIF antworta">＋</button>' : '') + '<input type="text" maxlength="120" placeholder="' + (meins ? 'Antwort schreiba …' : 'Schreib was an ' + esc(vorn(q.name)) + ' …') + '" enterkeyhint="send"><button type="submit" aria-label="Schicka">➤</button></form>';
    if (!meins) h += form;   // bei de eignen steht's Feld ganz unten
    // Reaktionen: bei da eignen olle, de's gsehn oder reagiert ham; bei fremde nur de mit Reaktion
    var rx = reih.filter(function (k) { var o = leit[k]; return k !== me && (o.e.length || o.s || (meins && o.g)); });
    if (meins && d.g) h += '<p class="rk-tit rk-tit2">👀 Gseha von ' + rx.length + '</p>';
    else if (rx.length) h += '<p class="rk-tit rk-tit2">Reaktionen</p>';
    if (rx.length) h += '<div class="rk-rx">' + rx.map(function (k) {
      var o = leit[k];
      return '<span class="rk-chip">' + kopf(o.n, 'rk-k2') + '<b>' + esc(vorn(o.n)) + '</b>' + (o.e.length ? '<i>' + o.e.join('') + '</i>' : '') + (o.s ? '<em>„' + esc(o.s) + '“</em>' : '') + (o.t ? '<small class="rk-zt">' + vor(o.t) + '</small>' : '') + '</span>';
    }).join('') + '</div>';
    else if (meins) h += '<p class="rk-leer">' + (d.g ? 'No hot\'s koiner gseha.' : 'No hot koiner reagiert.') + '</p>';
    var ks = d.k.slice().sort(function (a, b) { return (a[3] || 9e12) - (b[3] || 9e12) || ((a[0] > 0 ? a[0] : 9e12) - (b[0] > 0 ? b[0] : 9e12)); });
    if (ks.length) {
      h += '<p class="rk-tit rk-tit2">💬 Kommentare</p><ul class="rk-liste">' + ks.map(function (c) {
        var ich2 = norm(c[1]) === me;
        var hz = c[4] || [], hab = hz.some(function (n) { return norm(n) === me; });
        return '<li data-rkk="' + c[0] + '">' + kopf(c[1], 'rk-k') + '<div class="rk-wer"><b>' + esc(ich2 ? 'Du' : vorn(c[1])) + (c[3] ? ' <small>' + vor(c[3]) + '</small>' : '') + '</b>' +
          '<span class="rk-kt">' + (c[5] ? tonKnopf(c[5]) : c[6] && window.Antwort ? Antwort.html(c[6], c[2]) : esc(c[2])) + (ich2 && c[0] > 0 ? ' <button type="button" class="rk-kweg" data-rkweg="' + c[0] + '" aria-label="Löschn">×</button>' : '') + '</span>' +
          (hz.length ? '<span class="rk-hzwer">❤️ ' + esc(hz.map(function (n) { return norm(n) === me ? 'Du' : vorn(n); }).join(', ')) + '</span>' : '') + '</div>' +
          (c[0] > 0 ? '<button type="button" class="rk-herz' + (hab ? ' an' : '') + '" data-rkherz="' + c[0] + '" aria-label="' + (hab ? 'Herz weg' : 'Gfoit ma') + '"><svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.3C1 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.3 5.3 3.2 1.7-1.9 3.1-3.2 5.3-3.2 3.7 0 5.7 3.9 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>' + (hz.length ? '<small>' + hz.length + '</small>' : '') + '</button>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    if (meins) h += '<div class="rk-unten">' + form + '</div>';
    inh.innerHTML = h;
    var ni = inh.querySelector('.rk-form input');
    if (ni && txt) ni.value = txt;
    if (ni && fok) ni.focus();
  }
  // ❤️ für an Kommentar wia bei Instagram (Steffen, 28.12.2026): Herzerl rechts antippn oder Kommentar zwoamoi antippn
  function rkHerz(kid, b, nurAn) {
    if (!rkQ || !rkQ.herz || !(kid > 0)) return;
    if (!norm(ich())) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
    var me = norm(ich()), c = rkQ.daten().k.filter(function (q) { return q[0] === kid; })[0]; if (!c) return;
    var hab = (c[4] || []).some(function (n) { return norm(n) === me; });
    if (nurAn && hab) { rkHupf(kid); return; }
    rkQ.herz(kid, !hab);
    if (!hab) { try { if (window.Sfx && Sfx.play) Sfx.play('plopp', .4); } catch (er) {} rkHupf(kid); } else tap();
    if (rkQ.art !== 'lag') rkMal();
  }
  function rkHupf(kid) {
    var b = rkEl && rkEl.querySelector('[data-rkherz="' + kid + '"]'); if (!b) return;
    b.classList.remove('rk-hupf'); void b.offsetWidth; b.classList.add('rk-hupf');
  }
  var rkTap = { id: 0, t: 0 };
  function rkKlick(e) {
    var t = e.target;
    if (t.closest('.rk-zu') || t.classList.contains('rk-hg')) { rkZua(); return; }
    if (!rkQ) return;
    var kl = t.closest('li[data-rkk]');
    if (kl && !t.closest('button')) {   // zwoamoi antippn = ❤️
      var kid = +kl.getAttribute('data-rkk'), n = Date.now();
      if (rkTap.id === kid && n - rkTap.t < 380) { rkTap.id = 0; rkHerz(kid, null, true); } else rkTap = { id: kid, t: n };
      return;
    }
    var b = t.closest('[data-rk]');
    if (b) {
      if (!norm(ich())) { if (window.Rueck && Rueck.toast) Rueck.toast('Sag zerscht, wer du bisch!'); return; }
      var w = b.getAttribute('data-rk'), an = rkQ.setz(w);
      if (an) {
        if (rkQ.name && window.Rueck && Rueck.toast) Rueck.toast('✓ An ' + vorn(rkQ.name) + ' gschickt');
        try { if (window.Sfx && Sfx.play) Sfx.play(w === 'lach' ? 'gerti_lacht' : w === 'buh' ? 'tuba_fail' : w === 'prost' ? 'menge_prost' : w === 'party' ? 'tusch' : 'plopp', .5); } catch (er) {}
        b.classList.remove('rk-hupf'); void b.offsetWidth; b.classList.add('rk-hupf');
      } else tap();
      rkMal();
      return;
    }
    var tk = t.closest('[data-tonk]');
    if (tk) { kommSpui(tk); return; }
    var sp = t.closest('[data-sp]');
    if (sp) { if (rkQ && rkQ.ton && !spSchoGmacht(sp)) sprachAntwort(sp, function (id) { if (rkQ && rkQ.ton) rkQ.ton(id); }); return; }
    var awt2 = t.closest('[data-awt]');
    if (awt2 && window.Antwort) { Antwort.spui(awt2); return; }
    var aw2 = t.closest('[data-aw]');
    if (aw2 && window.Antwort && rkQ && rkQ.anh) { var q2 = rkQ; tap(); Antwort.waehl({ an: vorn(q2.name) }, function (a) { if (q2.anh) q2.anh(a); }); return; }
    var hb = t.closest('[data-rkherz]');
    if (hb) { rkHerz(+hb.getAttribute('data-rkherz'), hb); return; }
    var kw = t.closest('[data-rkweg]');
    if (kw) { var kid = +kw.getAttribute('data-rkweg'); Frag.ja('Dein Kommentar lösche?', { ja: 'Lösche', rot: true }).then(function (ok) { if (ok && rkQ) rkQ.kweg(kid); }); }
  }

  // ---- 🏆 Park-News (Steffen, 28.12.2026, „C“: B jetzt, Storys im Nam vom Spieler eventuell später):
  // eigner Kreis in da Story-Leistn mit de bsondern Leistungen vo de letztn 7 Tag (Familienrekord, Überholn, erste 3 Sterne, ois Erste gspuit).
  // Kimmt ganz aus da Chronik (koa Server, koa Foto), oa Kartn pro Leistung, gsehn = höchste id in lp-pn-gsehn.
  var K_PN = 'lp-pn-gsehn', pnF = [], pnI = 0, pnT = 0, pnPause = false, pnEl = null, pnStand = '', pnGwischt = 0;
  function pnListe() {
    if (!window.Chronik || !Chronik.daten || !Chronik.art) return [];
    var grenz = Date.now() - 7 * 864e5, l = [];
    (Chronik.daten() || []).forEach(function (r) {
      var a = Chronik.art(r), d = Chronik.zeit(r.at);
      if (a.wichtig && d.getTime() >= grenz) l.push({ id: r.id, name: r.name, game: r.game, punkte: r.points, e: a.e, t: a.t, ueber: a.ueber, d: d });
    });
    // 🏅 Sieger vom Spiel da Woch (woche.js), 7 Tag lang
    var w = window.Woche && Woche.vorher && Woche.vorher();
    if (w && w.id && Date.now() - w.bis < 7 * 864e5 && !l.some(function (x) { return x.id === w.id; })) {
      var sp = (window.ParkMap && ParkMap.SPOTS || []).filter(function (s) { return s.id === w.game; })[0];
      l.push({ id: w.id, name: w.name, game: w.game, punkte: w.points, e: '🏅', d: new Date(w.bis),
        t: '<b>' + esc(w.name) + '</b> hot ’s Spiel der Woche gwonna: <b>' + esc(sp ? sp.name : w.game) + '</b> mit ' + w.points + '!' });
    }
    return l.sort(function (a, b) { return a.id - b.id; }).slice(-15);   // ältaste zerst, wia bei Storys
  }
  function pnNeu(l) { var g = +(localStorage.getItem(K_PN) || 0); return l.some(function (x) { return x.id > g; }); }
  function pnZeig() {
    pnF = pnListe(); if (!pnF.length) return;
    var g = +(localStorage.getItem(K_PN) || 0); pnI = 0;
    for (var i = 0; i < pnF.length; i++) if (pnF[i].id > g) { pnI = i; break; }
    if (!pnEl) {
      pnEl = document.createElement('div'); pnEl.className = 'pn-voll'; document.body.appendChild(pnEl);
      pnEl.addEventListener('click', function (e) {
        var t = e.target;
        if (Date.now() - pnGwischt < 400) return;   // nach'm Haltn oder Wischn ned weidablättern
        if (t.closest('.pn-zu')) { pnZua(); return; }
        if (t.closest('[data-pnfeed]')) { var fid = +t.closest('[data-pnfeed]').getAttribute('data-pnfeed'); pnZua(); Chronik.feed(fid); return; }
        if (t.closest('[data-pnhoch]')) { pnPause = true; rkOffn(rkPn(pnF[pnI])); return; }
        var sp = t.closest('[data-pnsp]');
        if (sp) { var id = sp.getAttribute('data-pnsp'); pnZua(); if (window.Chronik && Chronik.oeffneSpiel) Chronik.oeffneSpiel(id); return; }
        tap(); pnGeh(e.clientX < innerWidth * .33 ? -1 : 1);
      });
      // Haltn = Pause (Balkn und Kopf blendn aus), Runterwischn = zua, wia bei de Storys (Steffen, 28.12.2026)
      var hT = 0, ghalten = false, y0 = null, wd = 0, wh = 0, pT = [];
      pnEl.addEventListener('pointerdown', function (e) {
        if (e.target.closest('button:not([data-pnhoch])')) return;
        y0 = e.clientY; wd = 0; ghalten = false; clearTimeout(hT); pT = [[e.timeStamp, e.clientY]];
        hT = setTimeout(function () { ghalten = true; pnPause = true; pnEl.classList.add('pn-halt'); }, 220);
      });
      pnEl.addEventListener('pointermove', function (e) {
        if (y0 == null) return;
        if (e.clientY - y0 < -8 && !wd) {
          clearTimeout(hT); pnEl.classList.remove('pn-halt');
          if (!wh && pnF[pnI]) { pnPause = true; rkOffn(rkPn(pnF[pnI]), true); }
          wh = e.clientY - y0; rkZieh(-wh); pT.push([e.timeStamp, e.clientY]); if (pT.length > 5) pT.shift(); return;
        }
        wd = Math.max(0, e.clientY - y0);
        if (wd > 12) { clearTimeout(hT); pnPause = true; pnEl.style.transition = 'none'; pnEl.style.transform = 'translateY(' + wd + 'px)'; pnEl.style.opacity = String(Math.max(.4, 1 - wd / 600)); }
      });
      function pEnd() {
        clearTimeout(hT);
        if (y0 == null) return;
        y0 = null;
        if (wh) {
          pnGwischt = Date.now(); var h0 = wh; wh = 0; ghalten = false;
          var a0 = pT[0], a1 = pT[pT.length - 1], v = a0 && a1 && a1[0] > a0[0] ? (a0[1] - a1[1]) / (a1[0] - a0[0]) : 0;
          rkZiehEnde(-h0, v); return;
        }
        if (wd > 12) {
          pnGwischt = Date.now(); pnEl.style.transition = 'transform .18s, opacity .18s';
          if (wd > 110) { pnEl.style.transform = 'translateY(100%)'; setTimeout(function () { pnZua(); pnEl.style.transform = ''; pnEl.style.opacity = ''; pnEl.style.transition = ''; }, 180); }
          else { pnEl.style.transform = ''; pnEl.style.opacity = ''; pnPause = false; }
        } else if (ghalten) { pnGwischt = Date.now(); pnEl.classList.remove('pn-halt'); pnPause = false; }
        ghalten = false; wd = 0;
      }
      pnEl.addEventListener('pointerup', pEnd);
      pnEl.addEventListener('pointercancel', pEnd);
      pnEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      document.addEventListener('keydown', function (e) { if (pnEl && !pnEl.hidden && e.key === 'Escape') pnZua(); });
    }
    pnEl.hidden = false; pnMal();
    clearInterval(pnT); var t0 = Date.now(), DAUER = 6000;
    pnT = setInterval(function () {
      if (pnPause) { t0 += 100; return; }
      var b = pnEl.querySelector('.pn-bars i:nth-child(' + (pnI + 1) + ') b'), f = Math.min(1, (Date.now() - t0) / DAUER);
      if (b) b.style.width = (f * 100) + '%';
      if (f >= 1) { t0 = Date.now(); pnGeh(1); }
    }, 100);
    pnEl._t0 = function () { t0 = Date.now(); };
  }
  function pnGeh(d) {
    var n = pnI + d;
    if (n >= pnF.length) { pnZua(); return; }
    pnI = Math.max(0, n); if (pnEl._t0) pnEl._t0(); pnMal();
  }
  function pnMal() {
    var x = pnF[pnI]; if (!x) return;
    var g = +(localStorage.getItem(K_PN) || 0); if (x.id > g) try { localStorage.setItem(K_PN, String(x.id)); } catch (e) {}
    var me = norm(ich()), s = (window.ParkMap ? ParkMap.SPOTS : []).filter(function (y) { return y.id === x.game; })[0];
    var zr = x.ueber && norm(x.ueber) === me && norm(x.name) !== me;
    var ic = s && s.img ? '<img src="' + esc(s.img) + '" alt="">' : '<span>' + esc((s && s.e) || '🎮') + '</span>';
    pnEl.innerHTML = '<div class="pn-bars">' + pnF.map(function (y, i) { return '<i><b style="width:' + (i < pnI ? 100 : 0) + '%"></b></i>'; }).join('') + '</div>' +
      '<div class="pn-top"><b>🏆 Dorf-News</b><small>' + vor(Math.floor(x.d.getTime() / 1000)) + '</small><button type="button" class="pn-zu" aria-label="Zu">✕</button></div>' +
      '<div class="pn-karte"><div class="pn-kopf">' + kopf(x.name, 'pn-k') + '<i>' + x.e + '</i></div>' +
      '<p class="pn-t">' + x.t + '</p>' +
      (x.game ? '<div class="pn-sp"><span class="pn-ic">' + ic + '</span><span>' + esc(s ? s.name : x.game) + '</span></div>' : '') +
      (s && s.active !== false ? '<button type="button" class="btn pn-los" data-pnsp="' + esc(x.game) + '">' + (zr ? '⚔️ Zruckhola!' : '▶ Spiela') + '</button>' : '') +
      '</div>' + pnGriff(x);
    leiste();
  }
  function pnGriff(x) {
    var d = window.Chronik && Chronik.rx ? Chronik.rx(x.id) : { r: [], k: [] }, n = d.r.length + d.k.length, meins = norm(x.name) === norm(ich());
    return '<button type="button" class="lg-hoch pn-hoch" data-pnhoch="1">︿ ' + (meins ? (n ? n + ' Reaktion' + (n === 1 ? '' : 'en') : 'Wer hot reagiert') : 'Reagiera' + (n ? ' · ' + n : '')) + '</button>';
  }
  function pnZua() {
    if (rkQ && rkQ.art === 'pn') rkZua(); clearInterval(pnT); pnPause = false; if (pnEl) { pnEl.hidden = true; pnEl.classList.remove('pn-halt'); } leiste(); }
  // Chronik kimmt erst nach'm Start: Leistn nachziehn, sobald si wos ändert
  setInterval(function () {
    var l = pnListe(), k = l.length + ':' + (l.length ? l[l.length - 1].id : 0);
    if (k !== pnStand) { pnStand = k; leiste(); }
  }, 5000);

  // ---- Start: Leistn baun, regelmäßig nachschaun (nur auf dr Startseit)
  function aufStart() { return (window.LagAufStart ? LagAufStart() : false) && !document.hidden; }   // Hossingen: Startseite = Menü (index.html)
  function start() {
    leiste(); laden(); ladenHL(); ladenWo();
    setInterval(function () { if (aufStart() || (voll && !voll.hidden)) laden(); }, 45000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(laden, 600); });
    // Push-Klick bzw. Link /?lag=<id>
    try {
      var u = new URL(location.href), q = u.searchParams.get('lag');
      if (q) { u.searchParams.delete('lag'); history.replaceState(null, '', u.pathname + u.search + u.hash); setTimeout(function () { zeig(q); }, 1500); }
    } catch (e) {}
    // Nam gändert („Ned du?“): Leistn nei
    var alterNam = ich(); setInterval(function () { var n = ich(); if (n !== alterNam) { alterNam = n; leiste(); } }, 3000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  return { leiste: leiste, laden: laden, zeig: zeig, neu: neu, highlights: zeigHL, wo: zeigWo, ladenWo: ladenWo, _daten: function () { return daten; }, _hl: function () { return hlDaten; }, _wo: function () { return woDaten; }, _pn: function () { return pnListe(); } };
})();
