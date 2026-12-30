/* Antwortn mit unsre eignen Sprüch oder am GIF (Steffen, 29.12.2026: „Bau als Antworten auch die Tonaufnahmen von uns ein“,
   „Kommentare nicht nur mit unseren Tonaufnahmen sondern auch mit giphy antworten“).
   Antwort.waehl({an}, cb)  → Blatt mit zwoa Reitern: 🔊 Sätz/Gräusch aus'm Soundboard (antippn = vorhörn, ➤ schickt) und 🎞️ GIF (antippn = schickt)
                              cb({ anh: 'stimme/thomas-3' | 'sfx/fred_oha' | 'gif:<id>:<w>:<h>', text })
   Antwort.html(anh, text)  → HTML für'n Kommentar (▶-Knopf bzw. GIF-Bild), Antwort.spui(knopf) spuit an Spruch.
   Server: Spalte kommentar.anh (anhSauber in functions/api/kommentar.js). GIFs kemma über unsern Server (giphy.js). */
/* Hossingen: übernommen aus Loidl Park, Reiter „🔊 Gräusch“ (bild/sfx), GIF nur wenn der Server es anbietet (GIPHY-Schlüssel). */
var Antwort = (function () {
  var gifP = null, el = null, cb = null, wahl = null, gifNr = 0, gifT = 0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function gifAn() {
    if (!gifP) gifP = fetch('/api/giphy?an=1').then(function (r) { return r.json(); }).then(function (j) { return !!(j && j.an); }).catch(function () { gifP = null; return false; });
    return gifP;
  }
  function leute() { try { return window.Soundboard && Soundboard.test && Soundboard.test.leute ? Soundboard.test.leute() : []; } catch (e) { return []; } }
  function tiere() { try { return window.Soundboard && Soundboard.test && Soundboard.test.tiere ? Soundboard.test.tiere() : []; } catch (e) { return []; } }
  function tap() { try { if (window.Sfx && Sfx.klack) Sfx.klack(); } catch (e) {} }
  function stopp() { if (window.TonAuf) TonAuf.stopp(); }

  function tonListe() {
    var h = '', l = leute();
    l.forEach(function (p) {
      var vn = String(p.wer || '').split(' ').pop();
      h += '<div class="aw-p"><img src="' + esc(p.kopf) + '" alt=""><div><b>' + esc(p.wer) + '</b><span>' + p.saetze.map(function (z) {
        var k = String(z.q).replace(/^audio\//, '').replace(/\.mp3$/, '');
        return '<button type="button" data-awk="' + esc(k) + '" data-awtx="' + esc('🔊 ' + vn + ': „' + z.t + '“') + '">' + esc(z.t) + '</button>';
      }).join('') + '</span></div></div>';
    });
    var ti = tiere();
    if (ti.length) h += '<div class="aw-p aw-tier"><span class="aw-tk">🐄</span><div><b>Gräusch</b><span>' + ti.map(function (q) {
      return '<button type="button" data-awk="sfx/' + esc(q[0]) + '" data-awtx="' + esc('🔊 ' + q[1] + ' ' + q[2]) + '">' + esc(q[1] + ' ' + q[2]) + '</button>';
    }).join('') + '</span></div></div>';
    return h || '<p class="aw-hin">No koine Gräusch do.</p>';
  }
  function gifSuach() {
    var g = el.querySelector('.aw-ggrid'), q = el.querySelector('.aw-gq'), mein = ++gifNr;
    g.innerHTML = '<p class="aw-hin">Lädt …</p>';
    fetch('/api/giphy?' + (q.value.trim() ? 'q=' + encodeURIComponent(q.value.trim()) + '&' : '') + 'art=gif').then(function (r) { return r.json(); }).then(function (j) {
      if (mein !== gifNr) return;
      if (!j || !j.l) { g.innerHTML = '<p class="aw-hin">' + esc((j && j.error) || 'Goht grad ned.') + '</p>'; return; }
      if (!j.l.length) { g.innerHTML = '<p class="aw-hin">Nix gfunda.</p>'; return; }
      g.innerHTML = j.l.map(function (x) { return '<button type="button" data-awg="' + esc(x[0]) + '" data-w="' + (+x[1] || 200) + '" data-h="' + (+x[2] || 200) + '"><img src="/api/giphy?bild=' + encodeURIComponent(x[0]) + '" alt="" loading="lazy"></button>'; }).join('');
    }).catch(function () { if (mein === gifNr) g.innerHTML = '<p class="aw-hin">Koi Netz?</p>'; });
  }
  function reiter(t) {
    [].forEach.call(el.querySelectorAll('[data-awr]'), function (b) { b.classList.toggle('an', b.getAttribute('data-awr') === t); });
    el.querySelector('.aw-ton').hidden = t !== 'ton'; el.querySelector('.aw-gif').hidden = t !== 'gif';
    el.querySelector('.aw-fuss').hidden = t !== 'ton';
    if (t === 'gif' && !el.querySelector('.aw-ggrid').innerHTML) gifSuach();
    if (t !== 'ton') stopp();
  }
  function zua() { if (!el || el.hidden) return; stopp(); el.classList.remove('aw-da'); setTimeout(function () { el.hidden = true; }, 180); cb = null; }
  function schick(a) { var c = cb; zua(); tap(); if (c) c(a); }
  function bau() {
    el = document.createElement('div'); el.className = 'aw'; el.hidden = true;
    el.innerHTML = '<div class="aw-hg"></div><div class="aw-karte"><div class="aw-kopf"><b class="aw-tit"></b><button type="button" class="aw-zu" aria-label="Zu">✕</button></div>' +
      '<div class="aw-reiter"><button type="button" data-awr="ton" class="an">🔊 Gräusch</button><button type="button" data-awr="gif" hidden>🎞️ GIF</button></div>' +
      '<div class="aw-ton"></div><div class="aw-gif" hidden><input type="search" class="aw-gq" placeholder="Such, z. B. Prost, Bravo, Hund" enterkeyhint="search"><div class="aw-ggrid"></div><p class="aw-pow">Powered by GIPHY</p></div>' +
      '<div class="aw-fuss"><button type="button" class="aw-schick" disabled>➤ Schicka</button></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('.aw-zu') || t.classList.contains('aw-hg')) { zua(); return; }
      var r = t.closest('[data-awr]'); if (r) { tap(); reiter(r.getAttribute('data-awr')); return; }
      var k = t.closest('[data-awk]');
      if (k) {
        var src = k.getAttribute('data-awk');
        [].forEach.call(el.querySelectorAll('[data-awk]'), function (b) { b.classList.toggle('an', b === k); });
        wahl = { anh: src, text: k.getAttribute('data-awtx').slice(0, 120) };
        var s = el.querySelector('.aw-schick'); s.disabled = false; s.textContent = '➤ ' + k.textContent.slice(0, 28) + ' schicka';
        if (window.TonAuf) { TonAuf.frei(); TonAuf.spui(src, { vol: .9 }); }
        return;
      }
      if (t.closest('.aw-schick') && wahl) { schick(wahl); return; }
      var g = t.closest('[data-awg]');
      if (g) schick({ anh: 'gif:' + g.getAttribute('data-awg') + ':' + g.getAttribute('data-w') + ':' + g.getAttribute('data-h'), text: '' });
    });
    var q = el.querySelector('.aw-gq');
    q.addEventListener('input', function () { clearTimeout(gifT); gifT = setTimeout(gifSuach, 500); });
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(gifT); gifSuach(); q.blur(); } });
    // runterwischn = zua
    var y0 = null, dy = 0, ka = el.querySelector('.aw-karte');
    ka.addEventListener('touchstart', function (e) { var l = e.target.closest('.aw-ton, .aw-ggrid'); y0 = (l && l.scrollTop > 0) || e.target.closest('input') ? null : e.touches[0].clientY; dy = 0; }, { passive: true });
    ka.addEventListener('touchmove', function (e) { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { ka.style.transition = 'none'; ka.style.transform = 'translate3d(0,' + dy + 'px,0)'; } }, { passive: true });
    ka.addEventListener('touchend', function () { if (y0 === null) return; y0 = null; ka.style.transition = ''; ka.style.transform = ''; if (dy > 90) zua(); });
  }
  function waehl(opt, fertig) {
    opt = opt || {};
    if (!el) bau();
    cb = fertig; wahl = null;
    el.querySelector('.aw-tit').textContent = opt.an ? 'Antwort an ' + opt.an : 'Antwort';
    el.querySelector('.aw-ton').innerHTML = tonListe();
    var s = el.querySelector('.aw-schick'); s.disabled = true; s.textContent = '➤ Schicka';
    reiter('ton');
    gifAn().then(function (an) { el.querySelector('[data-awr="gif"]').hidden = !an; });
    el.hidden = false; requestAnimationFrame(function () { el.classList.add('aw-da'); });
  }
  function html(anh, text) {
    anh = String(anh || '');
    var m = /^gif:([A-Za-z0-9]+):(\d+):(\d+)$/.exec(anh);
    if (m) return '<img class="aw-kgif" src="/api/giphy?bild=' + m[1] + '" alt="GIF" style="aspect-ratio:' + m[2] + '/' + m[3] + '" loading="lazy">';
    if (/^(stimme|sfx|musik)\//.test(anh)) return '<button type="button" class="aw-kton" data-awt="' + esc(anh) + '">▶ ' + esc(String(text || '').replace(/^🔊\s*/, '')) + '</button>';
    return esc(text);
  }
  function spui(b) {
    if (!window.TonAuf || !b) return;
    var src = b.getAttribute('data-awt'); tap();
    if (TonAuf.spielt() === src) { TonAuf.stopp(); return; }
    TonAuf.frei();
    [].forEach.call(document.querySelectorAll('.aw-kton.spielt'), function (q) { q.classList.remove('spielt'); });
    b.classList.add('spielt');
    TonAuf.spui(src, { vol: .95, ende: function () { b.classList.remove('spielt'); } });
  }
  return { waehl: waehl, html: html, spui: spui, gifAn: gifAn };
})();
