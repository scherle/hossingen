/* Echte Fotos schicka (Steffen, 26.12.2026). Gmeinsam für „Aktuelle Lag“ (lag.js), den Foto-Briefkasten und
   „Des is echt passiert“ (Foto zu am Spui, Steffen gibt's frei). Server: functions/api/foto.js.
   - Foto.waehl(mehrere) → Promise<File[]>     Dateiauswahl (am Handy: Kamera oder Fotos)
   - Foto.klein(file)    → Promise<{ daten, klein, breit, hoch }>  max. 1280 px (Briefkasten 1600), JPEG neu kodiert: GPS und Metadaten san weg
   - Foto.schick(art, bild, extra) → Promise<{ ok, id } | { error }>
   - Foto.briefkasten()  Blatt „📷 Foto-Briefkasten“ (Kachel auf dr Startseit)
   - Foto.echt(spiel)    Blatt „Echts Foto dazua“ (Knopf nach'm Spui, siehe echt.js) */
var Foto = (function () {
  var V = (function () { try { return (document.currentScript.src.split('?v=')[1] || '').split('&')[0]; } catch (e) { return ''; } })();
  var FAMILIE = ['Oma Gerti', 'Opa Fred', 'Claudia', 'Stefan', 'Jules', 'Steffen', 'Thomas', 'Kaddl', 'Maria', 'Andi', 'Roman', 'Alex', 'Diana'];
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tap() { try { if (window.Sfx && Sfx.tap) Sfx.tap(); } catch (e) {} }
  // Hossingen: freier Spielername und Geräte-Id aus index.html statt Familienliste (Anpassung beim Übernehmen aus Loidl Park)
  function ich() { return window.hsIch ? String(hsIch() || '').trim() : ''; }
  function ichLoidl() {
    var n = ''; try { n = localStorage.getItem('lp-name') || ''; } catch (e) {}
    if (n.charAt(0) === '"') { try { n = JSON.parse(n); } catch (e) {} }
    n = String(n || '').trim();
    var k = n.toLocaleLowerCase('de-DE');
    return FAMILIE.filter(function (f) { return f.toLocaleLowerCase('de-DE') === k; })[0] || '';
  }
  function geraet() { return typeof geraetId === 'function' ? geraetId() : ''; }
  function geraetLoidl() {
    var k = 'lp-geraet', v = '';
    try { v = localStorage.getItem(k) || ''; if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(k, v); } } catch (e) { v = 'x' + Math.random().toString(36).slice(2); }
    return v;
  }
  if (!document.querySelector('link[href*="css/foto.css"]')) {
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/foto.css' + (V ? '?v=' + V : ''); document.head.appendChild(l);
  }

  // ---- Auswahl und Verkleinern
  function waehl(mehrere) {
    return new Promise(function (ok) {
      var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (mehrere) i.multiple = true;
      i.style.position = 'fixed'; i.style.left = '-999px'; document.body.appendChild(i);
      i.addEventListener('change', function () { var f = [].slice.call(i.files || []); i.remove(); ok(f); });
      i.click();
    });
  }
  function bitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return img(file); });
    }
    return img(file);
  }
  function img(file) {
    return new Promise(function (ok, nein) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { ok(im); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); };
      im.onerror = function () { URL.revokeObjectURL(u); nein(new Error('Des Foto kann i ned lesa.')); };
      im.src = u;
    });
  }
  function zeichne(b, max, q, grenze) {
    var w = b.width || b.naturalWidth, h = b.height || b.naturalHeight, f = Math.min(1, max / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    var d = c.toDataURL('image/jpeg', q);
    while (grenze && d.length > grenze && q > .4) { q -= .08; d = c.toDataURL('image/jpeg', q); }
    return { d: d, w: c.width, h: c.height };
  }
  // gross = Briefkasten (Vorlage zum Malen, 1600 px). Sonst handyschlank: 1280 px, ca. 150–300 KB, lädt sauschnell.
  function klein(file, gross) {
    return bitmap(file).then(function (b) {
      var g = gross ? zeichne(b, 1600, .82, 900000) : zeichne(b, 1280, .76, 420000);
      if (g.d.length > 900000) g = zeichne(b, 1080, .68, 420000);
      var k = zeichne(b, 360, .7, 58000);
      if (b.close) try { b.close(); } catch (e) {}
      return { daten: g.d, klein: k.d, breit: g.w, hoch: g.h };
    });
  }
  function schick(art, bild, extra) {
    var b = { art: art, daten: bild.daten, klein: bild.klein, breit: bild.breit, hoch: bild.hoch, name: ich(), dev: geraet() };
    for (var k in (extra || {})) b[k] = extra[k];
    // höchstens 60 s, dann Fehler statt ewig hänga (Steffen, 28.12.2026)
    var ab = window.AbortController ? new AbortController() : null, tm = ab ? setTimeout(function () { ab.abort(); }, 60000) : 0;
    return fetch('/api/foto', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal: ab ? ab.signal : undefined })
      .then(function (r) { clearTimeout(tm); return r.json().catch(function () { return { error: 'Server sagt ' + r.status }; }); })
      .catch(function (e) { clearTimeout(tm); return { error: e && e.name === 'AbortError' ? 'Hot z\'lang dauert (schwachs Netz?). Probier\'s nomol.' : 'Koi Netz. Probier\'s nomol.' }; });
  }
  // ---- Bild speichern (Steffen, 28.12.2026: „Download Funktion“). Vorholn, damit's Teiln-Blatt no im Tipp aufgeht (iOS braucht des).
  var vorrat = {};
  function vorhol(url) {
    if (!vorrat[url]) vorrat[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('weg'); return r.blob(); }).then(function (b) { vorrat[url].b = b; return b; });
    vorrat[url].catch(function () { delete vorrat[url]; });
    return vorrat[url];
  }
  function speichern(url, nam) {
    function los(bl) {
      var f = null; try { f = new File([bl], nam, { type: bl.type || 'image/jpeg' }); } catch (e) {}
      if (f && navigator.canShare && navigator.share && navigator.canShare({ files: [f] }))
        return navigator.share({ files: [f] }).then(function () { return 'ok'; }, function (e) { return e && e.name === 'AbortError' ? 'ab' : anker(bl); });
      return Promise.resolve(anker(bl));
    }
    function anker(bl) {
      var u = URL.createObjectURL(bl), a = document.createElement('a'); a.href = u; a.download = nam; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); return 'ok';
    }
    var v = vorrat[url];
    if (v && v.b) return los(v.b);   // scho do: glei im selben Tipp
    return vorhol(url).then(los).catch(function () { return 'fehl'; });
  }
  function weg(id) {
    return fetch('/api/foto', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ weg: id, name: ich(), dev: geraet() }) })
      .then(function (r) { return r.json(); }).catch(function () { return { error: 'Koi Netz.' }; });
  }

  // ---- Blatt-Gerüst
  function blatt(id, titel) {
    var sh = $(id); if (sh) return sh;
    sh = document.createElement('div'); sh.id = id; sh.className = 'sheet fo-sheet'; sh.hidden = true;
    sh.innerHTML = '<div class="card fo-card"><h2>' + titel + '</h2><div class="fo-inhalt"></div></div>';
    sh.addEventListener('click', function (e) { if (e.target === sh) zua(sh); });
    document.body.appendChild(sh);
    return sh;
  }
  function zua(sh) { sh.hidden = true; }
  function koaNam(sh) {
    sh.querySelector('.fo-inhalt').innerHTML = '<p class="fo-txt">Fotos schicka goht nur mit am Familiennam. Tipp auf dr Startseit auf „Ned du?“ und such di aus.</p><div class="row"><button type="button" class="btn fo-zu">Zruck</button></div>';
    sh.querySelector('.fo-zu').onclick = function () { zua(sh); };
  }

  // ---- Foto-Briefkasten: Vorlagen, damit da Park echter werd (kimmt nia selber ins Spui)
  var WAS = [['ort', '🏡', 'Ort'], ['leit', '🧑', 'Leit'], ['viech', '🐾', 'Viech'], ['sach', '🧺', 'Sach']];
  function spieleOpt() {
    var l = (window.ParkMap ? ParkMap.SPOTS : []).slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });
    return '<option value="">– zu koim bestimmta Spiel –</option>' + l.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
  }
  function briefkasten() {
    var sh = blatt('foBrief', '📷 Foto-Briefkasten'); document.body.appendChild(sh); sh.hidden = false;
    if (!ich()) { koaNam(sh); return; }
    var was = 'ort';
    sh.querySelector('.fo-inhalt').innerHTML =
      '<p class="fo-txt">Schick echte Fotos vom Hof, von de Leut und Viecher. Dann wird ’s Dorf nachgmalt und schaut echter aus. <b>D\'Fotos selber sieht koiner im Spiel.</b></p>' +
      '<div class="fo-was">' + WAS.map(function (w) { return '<button type="button" class="chip fo-w' + (w[0] === was ? ' an' : '') + '" data-w="' + w[0] + '">' + w[1] + ' ' + w[2] + '</button>'; }).join('') + '</div>' +
      '<input type="text" class="fo-feld" id="foBriefTxt" maxlength="200" placeholder="Wos is drauf? Z. B. „Da Saunaofen vo vorn“" enterkeyhint="done">' +
      '<select class="fo-feld" id="foBriefSp">' + spieleOpt() + '</select>' +
      '<div class="row"><button type="button" class="btn" id="foBriefLos">📷 Fotos aussuacha</button></div>' +
      '<p class="fo-stat" id="foBriefStat" aria-live="polite"></p>' +
      '<h3 class="fo-h3">Deine gschicktn Fotos</h3><div class="fo-meine" id="foBriefMeine"><p class="fo-mut">Lädt …</p></div>' +
      '<div class="row"><button type="button" class="btn ghost fo-zu">Zruck</button></div>';
    sh.querySelector('.fo-zu').onclick = function () { zua(sh); };
    sh.querySelectorAll('.fo-w').forEach(function (b) { b.onclick = function () { tap(); was = b.getAttribute('data-w'); sh.querySelectorAll('.fo-w').forEach(function (x) { x.classList.toggle('an', x === b); }); }; });
    $('foBriefLos').onclick = function () {
      tap();
      waehl(true).then(function (files) {
        if (!files.length) return;
        var st = $('foBriefStat'), n = 0, fehl = '', knopf = $('foBriefLos'); knopf.disabled = true;
        var text = $('foBriefTxt').value, spiel = $('foBriefSp').value;
        (function nxt(i) {
          if (i >= files.length) {
            knopf.disabled = false;
            st.textContent = fehl ? fehl : (n === 1 ? '✓ Foto isch do. Vergelt\'s Gott!' : '✓ ' + n + ' Fotos send do. Vergelt\'s Gott!');
            meine('foBriefMeine', 'brief'); return;
          }
          st.textContent = 'Schick Foto ' + (i + 1) + ' vo ' + files.length + ' …';
          klein(files[i], true).then(function (b) { return schick('brief', b, { was: was, text: text, spiel: spiel }); })
            .then(function (r) { if (r && r.ok) n++; else fehl = (r && r.error) || 'Hot ned klappt.'; nxt(i + 1); })
            .catch(function (e) { fehl = e.message || 'Des Foto kann i ned lesa.'; nxt(i + 1); });
        })(0);
      });
    };
    meine('foBriefMeine', 'brief');
  }
  var STATUS = { neu: '⏳ wart auf Steffen', ok: '✓ isch drin', nein: '✗ passt ned' };
  function meine(ziel, art) {
    fetch('/api/foto?meine=' + encodeURIComponent(ich()) + '&dev=' + encodeURIComponent(geraet()), { cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(function (j) {
        var el = $(ziel); if (!el) return;
        var l = (j.liste || []).filter(function (f) { return f.art === art; });
        el.innerHTML = l.length ? l.map(function (f) {
          return '<div class="fo-m"><img src="/api/foto?bild=' + f.id + '&klein=1" alt="" loading="lazy">' +
            (art === 'echt' ? '<span class="fo-ms fo-' + esc(f.status) + '">' + (STATUS[f.status] || '') + '</span>' : '') +
            '<button type="button" class="fo-mweg" data-weg="' + f.id + '" aria-label="Löschn">×</button></div>';
        }).join('') : '<p class="fo-mut">No koine.</p>';
        el.onclick = function (e) {
          var b = e.target.closest('[data-weg]'); if (!b) return;
          Frag.ja('Des Foto wieder löschn?', { ja: 'Löschn', rot: true }).then(function (ok) {
            if (!ok) return; b.disabled = true;
            weg(+b.getAttribute('data-weg')).then(function () { meine(ziel, art); });
          });
        };
      }).catch(function () { var el = $(ziel); if (el) el.innerHTML = '<p class="fo-mut">Grad koi Netz.</p>'; });
  }

  // ---- „Des is echt passiert“: Foto zu am Spui einschicka, Steffen gibt's frei
  function echt(spiel, name) {
    var sh = blatt('foEcht', '📷 Echts Foto dazu'); document.body.appendChild(sh); sh.hidden = false;
    if (!ich()) { koaNam(sh); return; }
    var bild = null;
    sh.querySelector('.fo-inhalt').innerHTML =
      '<p class="fo-txt">Hosch a echts Foto, des zu <b>' + esc(name || spiel) + '</b> passt? Steffen guckt\'s a, dann sieht\'s jeder nach\'m Spiel unter „📷 Des isch echt passiert“.</p>' +
      '<div class="fo-vor" id="foEchtVor"><button type="button" class="btn ghost" id="foEchtWahl">📷 Foto aussuacha</button></div>' +
      '<input type="text" class="fo-feld" id="foEchtTxt" maxlength="200" placeholder="Wos is do passiert?" enterkeyhint="done">' +
      '<p class="fo-hinweis">Bitte koine fremden Leut, koi Autokennzeichen und koi Hausnummer drauf.</p>' +
      '<p class="fo-stat" id="foEchtStat" aria-live="polite"></p>' +
      '<div class="row"><button type="button" class="btn ghost fo-zu">Zruck</button><button type="button" class="btn" id="foEchtLos" disabled>Schicka</button></div>' +
      '<h3 class="fo-h3">Deine eingschicktn</h3><div class="fo-meine" id="foEchtMeine"></div>';
    sh.querySelector('.fo-zu').onclick = function () { zua(sh); };
    function wahl() {
      tap();
      waehl(false).then(function (f) {
        if (!f.length) return;
        $('foEchtStat').textContent = 'Lädt …';
        klein(f[0]).then(function (b) {
          bild = b; $('foEchtStat').textContent = '';
          $('foEchtVor').innerHTML = '<img src="' + b.klein + '" alt=""><button type="button" class="chip fo-anders" id="foEchtWahl">Anders</button>';
          $('foEchtWahl').onclick = wahl; $('foEchtLos').disabled = false;
        }).catch(function (e) { $('foEchtStat').textContent = e.message; });
      });
    }
    $('foEchtWahl').onclick = wahl;
    $('foEchtLos').onclick = function () {
      if (!bild) return;
      var b = $('foEchtLos'); b.disabled = true; $('foEchtStat').textContent = 'Schickt …';
      schick('echt', bild, { spiel: spiel, text: $('foEchtTxt').value }).then(function (r) {
        if (r && r.ok) {
          $('foEchtStat').textContent = '✓ Is do! Sobald\'s dr Steffen freigibt, isch\'s im Spiel.';
          bild = null; $('foEchtVor').innerHTML = '<button type="button" class="btn ghost" id="foEchtWahl">📷 No ois</button>'; $('foEchtWahl').onclick = wahl;
          $('foEchtTxt').value = ''; meine('foEchtMeine', 'echt');
        } else { b.disabled = false; $('foEchtStat').textContent = (r && r.error) || 'Hot ned klappt.'; }
      });
    };
    meine('foEchtMeine', 'echt');
  }

  // ---- Kachel „📷 Foto-Briefkasten“ nach'm Soundboard
  function kachel() {
    var t = $('tileBrief'), box = $('homeMit'), nach = box ? null : ($('tileSound') || $('tileZufall'));
    if (!box && (!nach || !nach.parentNode)) return;
    if (!t) {
      t = document.createElement('button'); t.type = 'button'; t.id = 'tileBrief'; t.className = 'tile tile-party tile-brief';
      t.innerHTML = '<span class="tile-ic">📷</span><span class="tile-t">Foto-Briefkasten<small>Schick echte Fotos, dann wird ’s Dorf echter</small></span><span class="tile-go" aria-hidden="true">›</span>';
      t.addEventListener('click', function () { tap(); briefkasten(); });
    }
    if (box) { var fb = $('btnFb'); if (fb && fb.parentNode === box) { if (t.nextElementSibling !== fb) box.insertBefore(t, fb); } else if (t.parentNode !== box || t.nextElementSibling) box.appendChild(t); }
    else if (t.previousElementSibling !== nach) nach.parentNode.insertBefore(t, nach.nextSibling);
  }
  function start() {
    kachel();
    var n = 0, iv = setInterval(function () { kachel(); if (++n > 20) clearInterval(iv); }, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  return { waehl: waehl, klein: klein, schick: schick, weg: weg, speichern: speichern, vorhol: vorhol, ich: ich, geraet: geraet, briefkasten: briefkasten, echt: echt, esc: esc };
})();
