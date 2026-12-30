/* Eigne Rückfragn statt de iPhone-Standard-Dialoge (Steffen, 29.12.2026: „Generell nie Standard Dialoge verwenden“).
   Kein confirm(), alert() oder prompt() mehr im Spui.
   Frag.ja('Story verwerfa?', { ja: 'Verwerfa', na: 'Weida bearbeitn', rot: true }) → Promise<true|false>
   Frag.info('Ging ned.')                                                          → Promise
   Frag.text('Familienwort?', { wert: '', ok: 'Passt' })                              → Promise<Text|null> */
var Frag = (function () {
  var CSS = '.fr-hg{position:fixed;inset:0;z-index:9950;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:24px;' +
    'opacity:0;transition:opacity .15s;-webkit-tap-highlight-color:transparent}.fr-hg.da{opacity:1}' +
    '.fr-k{width:100%;max-width:330px;background:#fff8ea;border:3px solid #2b1d12;border-radius:22px;box-shadow:0 8px 0 rgba(0,0,0,.25);padding:20px 18px 16px;' +
    'transform:scale(.94);transition:transform .15s;font-family:Nunito,system-ui,sans-serif;color:#2b1d12}.fr-hg.da .fr-k{transform:none}' +
    '.fr-k p{margin:0 0 16px;font-weight:900;font-size:18px;line-height:1.3;text-align:center}' +
    '.fr-k small{display:block;margin:-8px 0 16px;font-weight:700;font-size:14px;text-align:center;opacity:.75}' +
    '.fr-k input{display:block;width:100%;box-sizing:border-box;height:44px;border:2.5px solid #2b1d12;border-radius:12px;padding:0 12px;font:700 16px Nunito,system-ui,sans-serif;margin:0 0 14px;background:#fff;color:#2b1d12}' +
    '.fr-kn{display:flex;gap:10px}.fr-kn button{flex:1;height:48px;border:2.5px solid #2b1d12;border-radius:14px;font:900 16px Nunito,system-ui,sans-serif;background:#fff;color:#2b1d12}' +
    '.fr-kn .fr-ja{background:#ffd23c}.fr-kn .fr-ja.rot{background:#e2483d;color:#fff}';
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stil() { if (document.getElementById('frStil')) return; var s = document.createElement('style'); s.id = 'frStil'; s.textContent = CSS; document.head.appendChild(s); }
  function zeig(txt, o, art) {
    o = o || {}; stil();
    return new Promise(function (fertig) {
      var hg = document.createElement('div'); hg.className = 'fr-hg';
      hg.innerHTML = '<div class="fr-k" role="dialog" aria-modal="true"><p>' + esc(txt) + '</p>' + (o.klein ? '<small>' + esc(o.klein) + '</small>' : '') +
        (art === 'text' ? '<input type="text" maxlength="' + (o.max || 60) + '">' : '') +
        '<div class="fr-kn">' + (art === 'info' ? '' : '<button type="button" class="fr-na">' + esc(o.na || 'Noi') + '</button>') +
        '<button type="button" class="fr-ja' + (o.rot ? ' rot' : '') + '">' + esc(o.ja || o.ok || (art === 'info' ? 'Passt' : 'Ja')) + '</button></div></div>';
      document.body.appendChild(hg);
      var inp = hg.querySelector('input'); if (inp) { inp.value = o.wert || ''; setTimeout(function () { inp.focus(); }, 30); }
      requestAnimationFrame(function () { hg.classList.add('da'); });
      var weg = false;
      function zu(w) {
        if (weg) return; weg = true; hg.classList.remove('da');
        setTimeout(function () { hg.remove(); }, 160);
        fertig(art === 'text' ? (w ? inp.value.trim() : null) : art === 'info' ? undefined : !!w);
      }
      // pointerup, weil da Klick am iPhone in Blättern ned immer ankimmt
      hg.addEventListener('pointerup', function (e) {
        if (e.target.closest('.fr-ja')) zu(true);
        else if (e.target.closest('.fr-na') || e.target === hg) zu(false);
      });
      hg.addEventListener('click', function (e) { e.stopPropagation(); });
      if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') zu(true); });
      document.addEventListener('keydown', function esc2(e) { if (weg) { document.removeEventListener('keydown', esc2); return; } if (e.key === 'Escape') zu(false); });
    });
  }
  return {
    ja: function (t, o) { return zeig(t, o, 'ja'); },
    info: function (t, o) { return zeig(t, o, 'info'); },
    text: function (t, o) { return zeig(t, o, 'text'); }
  };
})();
