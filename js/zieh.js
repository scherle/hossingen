/* Runterziehn = aktualisiern (Steffen, 29.12.2026), wia bei Instagram.
   Auf da Startseitn (#map) ganz obn runterziehn: ab 80 px dreht si da Kreis voll, Loslassn lädt de Seitn neu.
   Am iPhone federt #map selba (scrollTop wird negativ), sonst zählt da Finger. Ned, wenn a Blatt offn is. */
(function () {
  // Hossingen: Startseite = die Menü-Karte in #ov mit Klasse startseite (Anpassung beim Übernehmen aus Loidl Park)
  var map = document.querySelector('#ov > .card:not(.sheet)'); if (!map) return;
  var SCHWELLE = 80, y0 = null, max = 0, laed = false, fy = 0, raf = 0;
  var el = document.createElement('div'); el.className = 'zieh'; el.innerHTML = '<span><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg></span>'; document.body.appendChild(el);
  function blattOffn() {
    var l = document.querySelectorAll('.sheet, .lg-voll, .rk-blatt, .pn-voll, .se-voll, .se, .fr-hg');
    for (var i = 0; i < l.length; i++) if (!l[i].hidden && getComputedStyle(l[i]).display !== 'none') return true;
    return false;
  }
  function zeig(d) {
    if (laed) return;
    var p = Math.min(1, d / SCHWELLE);
    el.style.opacity = d > 8 ? String(Math.min(1, d / 40)) : '0';
    el.style.transform = 'translate3d(-50%,' + Math.min(d * .5, 46) + 'px,0)';
    el.firstChild.style.transform = 'rotate(' + Math.round(p * 300) + 'deg)';
    el.classList.toggle('voll', p >= 1);
  }
  map.addEventListener('touchstart', function (e) {
    if (laed || e.touches.length !== 1 || map.scrollTop > 2 || !map.classList.contains('startseite') || document.getElementById('ov').classList.contains('hide') || blattOffn()) { y0 = null; return; }
    if (e.target.closest('input, textarea, .lag-leiste, .lg-leiste, svg.map')) { y0 = null; return; }
    y0 = e.touches[0].clientY; max = 0; fy = 0;
  }, { passive: true });
  // Finger und Federn vom iPhone (scrollTop < 0) gebn zwoa Werte: früher hod jeds Ereignis selba gmoit, de Werte ham si abgwechslt
  // und da Pfeil hod gruckelt (Steffen, 29.12.2026). Jetzt oa Wert, höchstens oamoi pro Bild gmoit.
  function wert() { return Math.max(-map.scrollTop, fy * .5); }
  function plan() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; if (y0 === null) return; var d = wert(); max = Math.max(max, d); zeig(d); }); }
  map.addEventListener('touchmove', function (e) {
    if (y0 === null) return;
    fy = e.touches[0].clientY - y0;
    if (map.scrollTop > 2 && wert() <= 0) { y0 = null; zeig(0); return; }
    plan();
  }, { passive: true });
  map.addEventListener('scroll', function () { if (y0 !== null && map.scrollTop < 0) plan(); }, { passive: true });
  function ende() {
    if (y0 === null) return; y0 = null;
    if (max >= SCHWELLE && !laed) {
      laed = true; el.classList.add('laed'); el.style.opacity = '1'; el.style.transform = 'translate3d(-50%,40px,0)';
      try { if (window.Sfx && Sfx.tap) Sfx.tap(); } catch (er) {}
      setTimeout(function () { location.reload(); }, 350);
    } else zeig(0);
    max = 0;
  }
  map.addEventListener('touchend', ende); map.addEventListener('touchcancel', ende);
})();
