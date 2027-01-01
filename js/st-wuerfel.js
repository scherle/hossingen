/* Stammtisch (aus Loidl Park, für Hossingen auf Schwäbisch): Würfl für Mäxle, Schocken und Wirtshaus-Würfln (Steffen, 31.12.2026).
   Gmoite Würfl img/st/wuerfel-1…6.png; solang de ned gladn san, zoagt da Code Punkte (nur Ersatz).
   StWuerfel.html(werte, { gehalten: [bool], roll: true, klein: true, data: 'i' }) → HTML-Reihe,
   StWuerfel.wurf(n) → [1..6], StWuerfel.vorlad(). */
var StWuerfel = (function () {
  var PUNKT = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var bild = false, glad = false;
  function vorlad() {
    if (glad || typeof Image === 'undefined') return;
    glad = true;
    ['brett.png', 'becher.png', 'zettl.jpg', 'tisch.jpg'].forEach(function (f) { var im = new Image(); im.src = 'bild/st/' + f; });   // Tisch-Sachn glei mitladn
    var n = 0;
    for (var i = 1; i <= 6; i++) {
      var im = new Image();
      im.onload = function () { if (++n === 6) { bild = true; [].forEach.call(document.querySelectorAll('.sw-reihe'), function (r) { r.classList.add('sw-bild'); }); } };
      im.src = 'bild/st/wuerfel-' + i + '.png';
    }
  }
  function wurf(n) { var r = []; for (var i = 0; i < n; i++) r.push(1 + Math.floor(Math.random() * 6)); return r; }
  function einer(w, i, o) {
    var p = '';
    if (w) for (var k = 0; k < 9; k++) p += '<i' + (PUNKT[w].indexOf(k) >= 0 ? ' class="an"' : '') + '></i>';
    var dreh = o.roll ? (Math.random() * 40 - 20).toFixed(0) : 0;
    return '<button type="button" class="sw-w' + (w ? ' sw-' + w : ' sw-leer') + (o.gehalten && o.gehalten[i] ? ' sw-halt' : '') + (o.roll ? ' sw-roll' : '') + '"' +
      ' data-wi="' + i + '" style="--sw-d:' + dreh + 'deg;--sw-v:' + (i * 60) + 'ms"' + (o.aus ? ' disabled' : '') + ' aria-label="' + (w ? 'Würfl ' + w : 'Würfl') + '">' +
      '<span class="sw-p">' + p + '</span></button>';
  }
  function html(werte, o) {
    o = o || {};
    vorlad();
    return '<div class="sw-reihe' + (bild ? ' sw-bild' : '') + (o.klein ? ' sw-klein' : '') + '">' + werte.map(function (w, i) { return einer(w, i, o); }).join('') + '</div>';
  }
  return { html: html, wurf: wurf, vorlad: vorlad };
})();
