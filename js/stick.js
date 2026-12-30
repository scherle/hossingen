/* Hossingen: übernommen aus Loidl Park (ohne Standort und GIF), Texte schwäbisch.
   Sticker zum Antippn auf Gschichtn (Steffen, 29.12.2026): 📍 Standort, 🎙️ Sprachnachricht, 🎚️ Schieberegler, ⏳ Countdown.
   Werdn ned ins Bild gmoit, sondern liegn in foto.stick und werdn im Editor (storyedit.js) und im Vollbild (lag.js) gleich
   zoagt. Größn hängen an da Bildbreitn fw, damit's im Editor und am Handy vom Zuaschauer gleich groß wirkt.
   Stick.html(d, fw, v)  v = Infos fürs Vollbild (optional): { meins, wert, schnitt, n, wer: [[Nam, Wert]], erinnert, spielt } */
var Stick = (function () {
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // de 6 Stile wia bei de Spruch- und @-Sticker (antippn im Editor wechselt)
  function chipStil(d) {
    var f = d.mk ? '#1d6fe0' : d.k === 'ort' ? '#e2483d' : '#2b1d12';
    return [['#fff', f, f], [f, '#fff', '#fff'], ['rgba(0,0,0,.55)', '#fff', null], [null, '#fff', null], ['#ffd23c', '#2b1d12', '#2b1d12'], ['#ff3c6e', '#fff', null]][(d.st || 0) % 6];
  }
  // [Grund, Farb vom Knopf und da Spur, Schrift, Zeichn im Knopf]
  var SP_STIL = [['#fff', '#7c3cff', '#2b1d12', '#fff'], ['#7c3cff', '#fff', '#fff', '#7c3cff'], ['rgba(0,0,0,.55)', '#fff', '#fff', '#2b1d12'],
    ['transparent', '#fff', '#fff', '#7c3cff'], ['#ffd23c', '#2b1d12', '#2b1d12', '#ffd23c'], ['#ff3c6e', '#fff', '#fff', '#ff3c6e']];
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function zwoa(n) { return ('0' + n).slice(-2); }
  function rest(ziel) {
    var d = Math.floor((ziel - Date.now()) / 1000);
    if (d <= 0) return '🎉 Jetzt!';
    var t = Math.floor(d / 86400), h = Math.floor(d % 86400 / 3600), m = Math.floor(d % 3600 / 60), s = d % 60;
    return (t ? t + (t === 1 ? ' Tag ' : ' Tag ') : '') + zwoa(h) + ':' + zwoa(m) + ':' + zwoa(s);
  }
  var WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  function datum(ziel) { var d = new Date(ziel); return WT[d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '. · ' + d.getHours() + ':' + zwoa(d.getMinutes()); }
  function wellen(seed) {
    var h = '', x = (seed || 7) * 9301 + 49297;
    for (var i = 0; i < 18; i++) { x = (x * 9301 + 49297) % 233280; h += '<i style="height:' + (28 + Math.round(x / 233280 * 72)) + '%"></i>'; }
    return h;
  }
  function html(d, fw, v) {
    if (d.k === 'ort') {
      var cs = chipStil(d);
      return '<span class="se-chip ia-ort" style="font-size:' + (.058 * fw) + 'px;background:' + (cs[0] || 'transparent') + ';color:' + cs[1] + ';border-color:' + (cs[2] || 'transparent') + (cs[0] ? '' : ';text-shadow:0 1px 5px rgba(0,0,0,.7)') + '">📍 ' + esc(d.name) + '</span>';
    }
    if (d.k === 'sprach') {
      // 6 Stile, im Editor auf da Spur antippn wechselt (Steffen, 29.12.2026); vorn antippn = vorhörn
      var ss = SP_STIL[(d.st || 0) % 6], kp = 'background:' + ss[1] + ';color:' + ss[3];
      return '<span class="ia-sp' + (v && v.spielt ? ' spielt' : '') + '" style="font-size:' + (.05 * fw) + 'px;background:' + ss[0] + ';color:' + ss[2] + (ss[0] === 'transparent' ? ';box-shadow:none;text-shadow:0 1px 5px rgba(0,0,0,.7)' : '') + '">' +
        '<b class="ia-sp-p" style="' + kp + '">' + (v && v.spielt ? '❚❚' : '▶') + '</b><span class="ia-sp-w" style="color:' + ss[1] + '">' + wellen(d.ton) + '</span><small>' + mmss(d.d) + '</small></span>';
    }
    if (d.k === 'regler') {
      // da Besitzer schiabt aa mit (Steffen, 29.12.2026, „B“): Knopf auf seim Wert, sonst auf'm Durchschnitt
      var w = v ? (v.wert != null ? v.wert : v.meins ? (v.schnitt == null ? 50 : v.schnitt) : 12) : 35, info = '';
      if (v && v.meins) info = v.n ? 'Ø ' + v.schnitt + ' % · ' + (v.n === 1 ? '1 Stimm' : v.n + ' Stimma') + '<br>' + esc(v.wer.map(function (q) { return q[0] + ' ' + q[1]; }).join(', ')) + (v.wert == null ? '<br>Schieb au mit!' : '') : 'No hot koiner gschoba · schieb au mit!';
      else if (v && v.wert != null) info = 'Du: ' + v.wert + ' %' + (v.n > 1 ? ' · Ø ' + v.schnitt + ' %' : '');
      else if (v) info = 'Schieb mi!';
      return '<div class="ia-rg' + (v ? ' geht' : '') + '" style="width:' + (.64 * fw) + 'px;font-size:' + (.044 * fw) + 'px">' + (d.frage ? '<p>' + esc(d.frage) + '</p>' : '') +
        '<div class="ia-rg-bahn"><i class="ia-rg-voll" style="width:' + w + '%"></i>' + (v && v.wert != null && v.n > 1 ? '<i class="ia-rg-avg" style="left:' + v.schnitt + '%"></i>' : '') +
        '<span class="ia-rg-k" style="left:' + w + '%">' + esc(d.emo || '😍') + '</span></div>' + (info ? '<small>' + info + '</small>' : '') + '</div>';
    }
    if (d.k === 'gif') {
      var gw = .42 * fw;
      return '<img class="ia-gif" src="/api/giphy?bild=' + encodeURIComponent(d.id) + '" alt="" draggable="false" style="width:' + gw + 'px;height:' + (gw * (d.h || 1) / (d.w || 1)) + 'px">';
    }
    if (d.k === 'count') {
      var knopf = !v ? '<span class="ia-ct-b">🔔 Erinner mi</span>' : (!v.meins && d.ziel > Date.now() ? '<button type="button" class="ia-ct-b' + (v.erinnert ? ' an' : '') + '" data-erinner="1">' + (v.erinnert ? '✓ I sag dr Bscheid' : '🔔 Erinner mi') + '</button>' : '');
      return '<div class="ia-ct" style="width:' + (.6 * fw) + 'px;font-size:' + (.045 * fw) + 'px"><p>' + esc(d.titel || 'Countdown') + '</p><b class="ia-ct-z" data-ziel="' + d.ziel + '">' + rest(d.ziel) + '</b><small>' + datum(d.ziel) + '</small>' + knopf + '</div>';
    }
    return '';
  }
  return { html: html, rest: rest, datum: datum, chipStil: chipStil, mmss: mmss };
})();
