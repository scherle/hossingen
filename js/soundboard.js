/* 🔊 Soundboard wie in Loidl Park (dort public/js/soundboard.js), auf Hossingen angepasst.
   Der 🔊-Knopf oben links auf der Startseite öffnet es (vorher schaltete er nur den Ton um).
   Oben die Schalter Ton und Musik (gekoppelt wie in den Einstellungen), darunter Kacheln:
   freigegebene Aufnahmen aus „Deine Sätze“ (gsprochen von …), Tobis Geschichten-Sätze, Geräusche aus bild/sfx.
   Antippen spielt sofort, nochmal tippen stoppt. 🎲 Zufall darf sich überlagern (wie in Loidl).
   Abgespielt wird über ein <audio>-Element, unabhängig vom Ton-Schalter, weil man es ja extra drückt.
   Braucht aus index.html: overlay, sheetWunsch, setSound, setMusik, initAudio und window.HsTon. */
var Soundboard = (function () {
  'use strict';
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function T() { return window.HsTon || { an: true, musik: true }; }

  var GRAEUSCH = [
    ['bellen', '🐕', 'Dr Hond bellt'], ['muh', '🐄', 'D’ Kuah'], ['maeh', '🐑', 'S’ Schof'], ['quieken', '🐷', 'D’ Sau quiekt'],
    ['wiehern', '🐴', 'S’ Ross wiehert'], ['pferd', '🐎', 'Galopp'], ['fluegel', '🦇', 'Fledermäus'], ['summen', '🪲', 'Maikäfer'],
    ['feuerwerk_gross', '🎆', 'Feuerwerk'], ['feuerwerk_knall', '💥', 'Böller'], ['rakete_start', '🚀', 'Rakete'],
    ['fass', '🛢️', 'S’ Fass rollt'], ['kegel', '🎳', 'Alle Neune'], ['ball_tor', '⚽', 'Toor!'], ['pfiff', '📣', 'Pfiff vom Schiri'],
    ['jubel', '🙌', 'Jubel'], ['aww', '😩', 'Ohhh …'], ['lachen', '😂', 'Lacha'], ['kichern', '🤭', 'Kichera'], ['autsch', '🤕', 'Autsch'],
    ['kirchenglocke', '⛪', 'Kirchaglock'], ['glocke', '🔔', 'Glöckle'], ['kutsche', '🛞', 'D’ Kutsch'], ['schlitten', '🛷', 'Schlitta'],
    ['trinken', '🍺', 'Gluck, gluck'], ['klirren', '🥂', 'Gläser klirra'], ['platsch', '💦', 'Platsch'], ['zauber', '✨', 'Hexerei'],
    ['schwert', '⚔️', 'Schwert'], ['axt', '🪓', 'Holz hacka'], ['bagger', '🚜', 'Bagger'], ['frittieren', '🍟', 'Pommes brutzla'], ['blubbern', '🫧', 'Blubb']
  ];

  function spieler() { // [{wer, l: [{q, t}]}] nach Name gruppiert, Tobis Sätze nicht hier
    var S = window.Stimme; if (!S || !S.liste) return [];
    var g = {}, reihe = [];
    S.liste().forEach(function (x) {
      if (/^tobi/.test(x[1])) return;
      var t = S.textVon(x[1]); if (!t) return;
      var w = String(x[2] || 'Unbekannt'); if (!g[w]) { g[w] = []; reihe.push(w); }
      g[w].push({ q: S.tonUrl(x[0]), t: t });
    });
    reihe.sort(function (a, b) { return a.localeCompare(b, 'de'); });
    return reihe.map(function (w) { return { wer: w, l: g[w] }; });
  }
  function tobi() { // Tobis Geschichte: freigegebene Aufnahme, sonst die alte Datei (tobi1–9)
    return (window.STORY_SAETZE || []).map(function (x) {
      var n = +String(x[0]).slice(4), q = (window.Stimme && Stimme.tobi(n)) || (n <= 9 ? 'bild/tobi/tobi' + n + '.mp3' : '');
      var t = x[1].length > 58 ? x[1].slice(0, 55).replace(/\s+\S*$/, '') + ' …' : x[1];
      return q ? { q: q, t: t } : null;
    }).filter(Boolean);
  }

  // ---- Abspielen: eins auf einmal, nochmal drücken = Stopp
  var au = null, spieltQ = '', wach = 0;
  function markier() {
    Array.prototype.forEach.call(document.querySelectorAll('.sb-wrap [data-q]'), function (b) { b.classList.toggle('sb-spielt', b.getAttribute('data-q') === spieltQ); });
  }
  function sitzung() { try { if (window.Sfx && Sfx.sitzung) Sfx.sitzung(); } catch (e) {} }
  function stopp() {
    if (au) { try { au.pause(); } catch (e) {} au.onended = au.onerror = null; }
    au = null; spieltQ = ''; markier();
  }
  function wachen() { // Blatt anders zu (✕, Runterziehen): Ruhe und Musik zurück
    clearInterval(wach); wach = setInterval(function () { if (!document.querySelector('.sb-wrap')) { clearInterval(wach); stopp(); zufStopp(); still(false); } }, 500);
  }
  function spui(q) {
    if (spieltQ === q) { stopp(); return; }
    stopp(); sitzung();
    var a = au = new Audio(q); a.setAttribute('playsinline', ''); spieltQ = q; markier();
    a.onended = a.onerror = function () { if (au === a) { au = null; spieltQ = ''; markier(); } };
    var p = a.play(); if (p && p.catch) p.catch(function () { if (au === a) { au = null; spieltQ = ''; markier(); } });
  }
  var zuf = [];
  function zufall() {
    var alle = Array.prototype.map.call(document.querySelectorAll('.sb-wrap .sb-knopf[data-q]'), function (b) { return b.getAttribute('data-q'); });
    if (!alle.length) return;
    sitzung();
    var q = alle[Math.floor(Math.random() * alle.length)], a = new Audio(q);
    zuf.push(a); if (zuf.length > 6) { try { zuf.shift().pause(); } catch (e) {} }
    a.onended = a.onerror = function () { zuf = zuf.filter(function (x) { return x !== a; }); };
    var p = a.play(); if (p && p.catch) p.catch(function () {});
    var b = document.querySelector('.sb-wrap [data-q="' + q + '"]');
    if (b) { b.classList.add('sb-blitz'); setTimeout(function () { b.classList.remove('sb-blitz'); }, 900); if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }
  function zufStopp() { zuf.forEach(function (a) { try { a.pause(); } catch (e) {} }); zuf = []; }
  function still(an) { try { if (T().still) T().still(an); } catch (e) {} }   // Hintergrundmusik aus, solang das Blatt offen ist (wie in Loidl)

  // ---- Blatt
  var filter = '', zurueck = null;
  function schalter() {
    var on = !!T().an, mus = !!T().musik;
    var sw = function (a) { return '<span class="mn-sw' + (a ? ' an' : '') + '"><i></i></span>'; };
    return '<div class="mn-gr sb-schalter">' +
      '<button type="button" class="mn-z" data-sb="ton" role="switch" aria-checked="' + on + '"><span class="mn-ic">' + (on ? '🔊' : '🔇') + '</span><span class="mn-t">Ton im Spiel<small>' + (on ? 'Gräusch und Stimma san a' : 'Isch aus') + '</small></span>' + sw(on) + '</button>' +
      '<button type="button" class="mn-z" data-sb="musi" role="switch" aria-checked="' + mus + '"><span class="mn-ic">🎺</span><span class="mn-t">Musik' + (on ? '' : '<small>Erst da Ton eischalta</small>') + '</span>' + sw(mus) + '</button></div>';
  }
  function kachel(q, ic, t, kl) { return '<button type="button" class="sb-knopf' + (kl ? ' ' + kl : '') + '" data-q="' + esc(q) + '"><span class="sb-ic" aria-hidden="true">' + ic + '</span><span class="sb-t">' + t + '</span></button>'; }
  function inhalt() {
    var L = spieler(), tb = tobi(), h = '<div class="sb-filter">';
    var chip = function (f, t) { return '<button type="button" class="sb-f' + (filter === f ? ' an' : '') + '" data-f="' + f + '">' + t + '</button>'; };
    h += chip('', 'Alle') + chip('leit', '🎙️ Hossinger') + (tb.length ? chip('tobi', '📜 Tobi') : '') + chip('sfx', '🐾 Gräusch') + '</div>';
    if (!filter || filter === 'leit') {
      if (L.length) L.forEach(function (p) {
        h += '<h3 class="sb-wer">🎙️ gsprochen von ' + esc(p.wer) + '</h3><div class="sb-grid">';
        p.l.forEach(function (s) { h += kachel(s.q, '▶️', '„' + esc(s.t) + '“'); });
        h += '</div>';
      });
      else if (filter === 'leit') h += '<p class="sb-leer">No koine freigegebena Aufnahma. Sei du dr Erste!</p>';
    }
    if ((!filter || filter === 'tobi') && tb.length) {
      h += '<h3 class="sb-wer">📜 Tobi erzählt d’ Gschicht</h3><div class="sb-grid sb-grid1">';
      tb.forEach(function (s) { h += kachel(s.q, '📜', esc(s.t), 'sb-lang'); });
      h += '</div>';
    }
    if (!filter || filter === 'sfx') {
      h += '<h3 class="sb-wer">🐾 Viecher und Gräusch</h3><div class="sb-grid">';
      GRAEUSCH.forEach(function (x) { h += kachel('bild/sfx/' + x[0] + '.mp3', x[1], esc(x[2]), 'sb-tier'); });
      h += '</div>';
    }
    if (window.Stimme && Stimme.oeffnen) h += '<button type="button" class="sb-aufn" data-sb="auf"><span class="sb-ic" aria-hidden="true">🎙️</span><span class="sb-t"><b>Dei Satz fehlt? Glei selber aufnehma</b><small>Goht direkt zu „Deine Sätze“</small></span><span class="sb-go" aria-hidden="true">›</span></button>';
    var el = document.querySelector('.sb-inhalt'); if (el) { el.innerHTML = h; markier(); }
  }
  function schalterNeu() { var s = document.querySelector('.sb-wrap .sb-schalter'); if (s) s.outerHTML = schalter(); }
  function zua() { clearInterval(wach); stopp(); zufStopp(); still(false); var z = zurueck; zurueck = null; if (z) z(); }
  function oeffnen(zurueckF) {
    zurueck = zurueckF || (typeof menu === 'function' ? menu : null);
    if (window.Stimme && Stimme.holFrei) { var p = Stimme.holFrei(); if (p && p.then) p.then(function () { if (document.querySelector('.sb-wrap')) inhalt(); }); }
    sheetWunsch = Date.now();
    overlay('<div class="sb-wrap"><h2>🔊 Soundboard</h2><button type="button" class="sb-zuf" data-sb="zuf">🎲 Zufall abspiela</button>' + schalter() + '<div class="sb-inhalt"></div></div>',
      [{ t: 'Zruck', f: zua }]);
    still(true); inhalt(); wachen();
    document.querySelector('.sb-wrap').addEventListener('click', function (e) {
      var f = e.target.closest('[data-f]'); if (f) { filter = f.getAttribute('data-f'); inhalt(); return; }
      var s = e.target.closest('[data-sb]');
      if (s) {
        var k = s.getAttribute('data-sb');
        if (k === 'ton') { if (typeof initAudio === 'function') initAudio(); setSound(!T().an); still(true); schalterNeu(); return; }
        if (k === 'musi') { if (typeof initAudio === 'function') initAudio(); setMusik(!T().musik); still(true); schalterNeu(); return; }
        if (k === 'zuf') { zufall(); return; }
        if (k === 'auf') { clearInterval(wach); stopp(); zufStopp(); still(false); var z = zurueck; Stimme.oeffnen(function () { oeffnen(z); }); return; }
      }
      var b = e.target.closest('[data-q]'); if (b) spui(b.getAttribute('data-q'));
    });
  }
  if (!document.querySelector('link[href*="css/soundboard.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/soundboard.css?v=2'; document.head.appendChild(l); }
  return { oeffnen: oeffnen, zua: zua, test: { spieler: spieler, tobi: tobi, graeusch: function () { return GRAEUSCH; } } };
})();
