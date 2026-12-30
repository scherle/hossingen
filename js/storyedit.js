/* Story-Editor wia bei Instagram (Steffen, 28.12.2026): erst Auswahl (Foto, Text, Umfrage), dann Vollbild mit
   Werkzeugn: Aa = Text, 😀 = Sticker (Köpf, Emoji, Sprüch, Uhrzeit), 🗳️ = Umfrage (2–4 Antwortn), 🎨 = Hintergrund.
   Ois lasst si mit am Finger verschiebn, mit zwoa Fingern größer/kloana macha und drahn, auf'n 🗑 ziehgn = weg.
   Text und Sticker werdn beim Teiln ins Bild gmoit, d'Umfrage bleibt antippbar und merkt si ihrn Platz (upos "x,y").
   StoryEdit.oeffnen(schick): schick(seitn, text, status) → Promise<true|Fehlertext>,
   seitn = [{ bild: {daten, klein, breit, hoch}, frage, opt, upos, mit }]  (mit = markierte Nama vo dera Seitn) */
var StoryEdit = (function () {
  var VERL = [['#ff9a3c', '#ff3c6e'], ['#3cc4ff', '#6a3cff'], ['#7ed957', '#159e7a'], ['#ffd23c', '#ff7a00'], ['#3a2a1c', '#8a5a34'], ['#ff7eb6', '#7e5cff']];
  var TF = ['#ffffff', '#2b1d12', '#ffd23c', '#ff3c6e', '#3cc4ff', '#7ed957', '#ff9a3c'];
  var KOEPFE = [];   // Hossingen: keine gemalten Köpfe (Loidl: Familie), Reihe „Leit“ fällt weg
  var EMOJI = ['❤️', '😂', '🔥', '🎉', '👏', '😍', '🥳', '😴', '🍺', '🥨', '🎆', '🍰', '☕', '🎄', '☀️', '❄️', '🌧️', '🐶', '🐔', '🐱', '🐟', '🚜', '⭐', '👑', '🏆', '💪', '🙈'];
  var SPRUCH = ['Grüß Gott!', 'Prost!', 'I bin do!', 'Ade!', 'Sauber!', 'Mahlzeit!', 'Guat Nacht!', 'Hossingen', 'Heilandsack!'];
  // Hossingen „Leit“: keine gemalten Köpfe, sondern die Profilbilder (sonst Buchstabe) der zuletzt aktiven Hossinger aus index.html (hsLeitAktiv)
  function leit() { try { return window.hsLeitAktiv ? hsLeitAktiv() : []; } catch (e) { return []; } }
  function pimg(u) { if (!bilder[u]) { bilder[u] = new Image(); bilder[u].src = u; } return bilder[u]; }
  function pbBuch(n) { return esc(String(n || '?').trim().slice(0, 1).toUpperCase()); }
  // Markiern (Steffen, 29.12.2026): „@Kaddl“-Sticker, de Gschicht taucht dann aa in Kaddls Kreis auf und sie kriagt Bescheid
  // Hossingen: Markieren mit den Namen, die im Dorf grad vorkommen (Bestenlisten, Feed, Gschichtn), dazu Name eintippen
  function marks() { try { return window.hsLeute ? hsLeute() : []; } catch (e) { return []; } }
  function ichNam() { return window.hsIch ? String(hsIch() || '').trim() : ''; }   // Hossingen: Spielername aus index.html
  // Chip-Stil (Tags und Sprüch): antippn wechselt durch (Steffen, 29.12.2026: „Tag antippen damit sich die Farbe und das Styling ändert“)
  // [Hintergrund, Schrift, Rand] – null = koa Hintergrund bzw. koa Rand (dann mit Schattn)
  function chipStil(d) {
    var f = d.mk ? '#1d6fe0' : '#2b1d12';
    return [['#fff', f, f], [f, '#fff', '#fff'], ['rgba(0,0,0,.55)', '#fff', null], [null, '#fff', null], ['#ffd23c', '#2b1d12', '#2b1d12'], ['#ff3c6e', '#fff', null]][(d.st || 0) % 6];
  }
  function markiert(p) { var l = []; p.deko.forEach(function (d) { if (d.mk && l.indexOf(d.mk) < 0) l.push(d.mk); }); return l; }
  var F_TEXT = .075, F_EMO = .17, F_KOPF = .24, F_CHIP = .058;
  var root = null, seitn = [], cur = 0, schick = null, fw = 0, fh = 0, bilder = {}, offn = false;
  function $(s) { return root.querySelector(s); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tap() { try { if (window.Sfx && Sfx.tap) Sfx.tap(); } catch (e) {} }
  function kimg(k) { if (!bilder[k]) { bilder[k] = new Image(); bilder[k].src = 'img/kopf/' + k + '.png'; } return bilder[k]; }

  // ---- Grundgerüst
  function bau() {
    root = document.createElement('div'); root.className = 'se'; root.hidden = true;
    root.innerHTML =
      '<div class="se-start"><button type="button" class="se-x" data-a="zua" aria-label="Zu">✕</button>' +
      '<h2>Dei Gschicht</h2><p>Was magsch zeiga?</p>' +
      '<button type="button" class="se-wahl" data-a="foto"><b>📷</b><span>Foto<small>Kamera oder aus deine Fotos, bis 10</small></span></button>' +
      '<button type="button" class="se-wahl se-wvid" data-a="video" hidden><b>🎥</b><span>Video<small>Haltn zum Filma, bis 15 s, oder aus deine Videos</small></span></button>' +
      '<button type="button" class="se-wahl" data-a="text"><b>Aa</b><span>Text<small>auf buntem Hintergrund</small></span></button>' +
      '<button type="button" class="se-wahl" data-a="umf"><b>🗳️</b><span>Umfrage<small>Frag ganz Hossingen, bis 4 Antworta</small></span></button>' +
      '<p class="se-stat se-stat0" aria-live="polite"></p></div>' +
      '<div class="se-ed" hidden><div class="se-obn"><button type="button" class="se-x" data-a="zua" aria-label="Zu">✕</button>' +
      '<span class="se-werkz"><button type="button" data-a="farb" class="se-farbk" aria-label="Hintergrund">🎨</button>' +
      '<button type="button" data-a="aa" aria-label="Text">Aa</button><button type="button" data-a="stick" aria-label="Sticker">😀</button><button type="button" data-a="mark" aria-label="Leit markiera">@</button>' +
      '<button type="button" data-a="umfk" aria-label="Umfrage">🗳️</button><button type="button" data-a="ton" aria-label="Ton und Musi">🎵</button></span></div>' +
      '<div class="se-buehne"><div class="se-frame"><img alt=""><video class="se-vid" playsinline muted loop hidden></video><div class="se-lage"></div><button type="button" class="se-tonz" data-a="ton" hidden></button></div></div>' +
      '<div class="se-mull" hidden>🗑</div>' +
      '<div class="se-daum"></div>' +
      '<p class="se-stat" aria-live="polite"></p>' +
      '<div class="se-unt"><input type="text" class="se-cap" maxlength="100" placeholder="Ebbes dazu schreiba? (goht au ohne)" enterkeyhint="done">' +
      '<button type="button" class="se-teil" data-a="teil">Teila ➤</button></div></div>' +
      '<div class="se-panel" hidden></div>';
    document.body.appendChild(root);
    root.addEventListener('click', klick);
    var fr = $('.se-frame');
    fr.addEventListener('pointerdown', ptrDown);
    fr.addEventListener('pointermove', ptrMove);
    fr.addEventListener('pointerup', ptrUp);
    fr.addEventListener('pointercancel', ptrUp);
    window.addEventListener('resize', function () { if (offn && !$('.se-ed').hidden) lay(); });
    $('.se-cap').addEventListener('keydown', function (e) { if (e.key === 'Enter') this.blur(); });
  }
  var altFarbe = null;
  function dunkel(an) {
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) { if (altFarbe === null) altFarbe = m.getAttribute('content'); m.setAttribute('content', an ? '#111111' : altFarbe); }
    document.documentElement.style.background = an ? '#111' : ''; document.body.style.background = an ? '#111' : '';
  }
  // opt (Steffen, 28.12.2026, „Wo spuist grad?“): chip = Sticker, der aufs erste Bild kimmt, titel = Überschrift, zu = wird beim Zuamacha gruafa
  var OPT = {};
  function oeffnen(cb, opt) {
    if (!root) bau();
    schick = cb; seitn = []; cur = 0; offn = true; OPT = opt || {};
    root.hidden = false; $('.se-start').hidden = false; $('.se-ed').hidden = true; $('.se-panel').hidden = true;
    $('.se-stat0').textContent = ''; $('.se-cap').value = '';
    // Nach'm erstn Teiln blieb da Knopf gsperrt, de zwoate Story in da Sitzung ging nimmer (Steffen, 29.12.2026)
    $('.se-teil').disabled = false; $('.se-ed .se-stat').textContent = '';
    $('.se-start h2').textContent = OPT.titel || 'Dei Story';
    // 🎥 Video nur, wenn da Speicher (R2) eigricht is
    $('.se-wvid').hidden = true;
    if (window.Filmen && !OPT.bild) Filmen.an().then(function (a) { if (offn) $('.se-wvid').hidden = !a; });
    document.body.classList.add('se-offen'); dunkel(true);
    // fertigs Buid (z. B. Rekord-Story aus teilen.js): glei in'n Editor, ohne Auswahl
    if (OPT.bild && window.Foto) {
      $('.se-stat0').textContent = 'Lädt …';
      Foto.klein(OPT.bild).then(function (b) { $('.se-stat0').textContent = ''; seitn = [neueSeite(b, null)]; cur = 0; editor(); }, function () { $('.se-stat0').textContent = 'Des Bild kann i ned lesa.'; });
    }
  }
  function vidAus() {
    var v = root && $('.se-vid'); if (!v) return;
    v.pause(); v.hidden = true; if (v._url) { try { URL.revokeObjectURL(v._url); } catch (e) {} v._url = null; } v._p = null; v.removeAttribute('src'); try { v.load(); } catch (e) {}
  }
  function zua() {
    vidAus();
    if (window.TonAuf) TonAuf.stopp();
    var pn = root && $('.se-panel'); if (pn && pn._rec) { pn._rec.weg(); pn._rec = null; }
    offn = false; root.hidden = true; document.body.classList.remove('se-offen'); dunkel(false);
    var z = OPT.zu; OPT = {}; if (z) try { z(); } catch (e) {}
  }
  function seite() { return seitn[cur]; }

  // ---- Auswahl
  function mitFotos() {
    if (!window.Foto) return;
    Foto.waehl(true).then(function (files) {
      if (!files.length) return;
      files = files.slice(0, 10);
      var st = $('.se-stat0'), neu = [];
      (function nxt(i) {
        if (i >= files.length) {
          if (!neu.length) { st.textContent = 'Die Fotos kann i ned lesa.'; return; }
          st.textContent = ''; seitn = neu; cur = 0; editor(); return;
        }
        st.textContent = files.length > 1 ? 'Bereit mach Foto ' + (i + 1) + ' vo ' + files.length + ' …' : 'Lädt …';
        Foto.klein(files[i]).then(function (b) { neu.push(neueSeite(b, null)); nxt(i + 1); }).catch(function () { nxt(i + 1); });
      })(0);
    });
  }
  function neueSeite(bild, farbe) {
    var p = { bild: bild, farbe: farbe, deko: [], umf: null, img: new Image() };
    if (bild) p.img.src = bild.daten; else malFarbe(p);
    return p;
  }
  function farbBild(i) {
    var c = document.createElement('canvas'); c.width = 720; c.height = 1280;
    var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 720, 1280);
    g.addColorStop(0, VERL[i][0]); g.addColorStop(1, VERL[i][1]); x.fillStyle = g; x.fillRect(0, 0, 720, 1280);
    return c;
  }
  function malFarbe(p) { p.img.src = farbBild(p.farbe).toDataURL('image/jpeg', .9); }

  // ---- Editor
  function editor() {
    $('.se-start').hidden = true; $('.se-ed').hidden = false; $('.se-stat').textContent = '';
    if (OPT.chip && seitn[0] && !seitn[0].chipDa) { seitn[0].chipDa = 1; seitn[0].deko.push({ typ: 'chip', t: OPT.chip, x: .5, y: .16, s: 1.15, r: -.05 }); }
    // vorab markiert (z. B. Geburtstag: OPT.mark = ['Claudia'])
    if (OPT.mark && seitn[0] && !seitn[0].markDa) { seitn[0].markDa = 1; OPT.mark.forEach(function (m, k) { seitn[0].deko.push({ typ: 'chip', mk: m, t: '@' + m.split(' ').pop(), x: .5 + ((k % 3) - 1) * .16, y: .84 - (k % 3) * .07, s: 1, r: -.04 }); }); }
    zeigSeite();
  }
  function zeigSeite() {
    var p = seite(), im = $('.se-frame img');
    $('.se-farbk').hidden = p.farbe == null;
    // Video-Seitn: as Video lafft stumm im Rahmen, Ton hod's sei eigns
    var v = $('.se-vid'), tk = root.querySelector('.se-werkz [data-a="ton"]');
    if (tk) tk.hidden = !!p.video;
    if (p.video) {
      if (v._p !== p) { vidAus(); v._url = URL.createObjectURL(p.video.blob); v.src = v._url; v._p = p; }
      v.hidden = false; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
    } else if (!v.hidden) vidAus();
    var fertig = function () { lay(); };
    if (im.src !== p.img.src) { im.onload = fertig; im.src = p.img.src; if (im.complete) fertig(); } else fertig();
    daumen();
  }
  function lay() {
    var p = seite(), b = $('.se-buehne'), im = $('.se-frame img');
    var w = p.img.naturalWidth || im.naturalWidth || 720, h = p.img.naturalHeight || im.naturalHeight || 1280;
    var aw = b.clientWidth - 12, ah = b.clientHeight - 12, k = Math.min(aw / w, ah / h);
    fw = Math.round(w * k); fh = Math.round(h * k);
    var fr = $('.se-frame'); fr.style.width = fw + 'px'; fr.style.height = fh + 'px';
    male();
  }
  function daumen() {
    var d = $('.se-daum');
    if (seitn.length < 2) { d.innerHTML = ''; d.hidden = true; return; }
    d.hidden = false;
    d.innerHTML = seitn.map(function (p, i) {
      return '<button type="button" class="se-dm' + (i === cur ? ' an' : '') + '" data-a="seite" data-i="' + i + '"><img src="' + (p.bild ? p.bild.klein : p.img.src) + '" alt="">' +
        ((p.deko.length || p.umf) ? '<i>✎</i>' : '') + '</button>';
    }).join('');
  }
  function stilDeko(el, d) {
    el.style.left = (d.x * fw) + 'px'; el.style.top = (d.y * fh) + 'px';
    el.style.transform = 'translate(-50%,-50%) rotate(' + (d.r || 0) + 'rad) scale(' + (d.s || 1) + ')';
  }
  function dekoHtml(d) {
    if (d.typ === 'ia') return window.Stick ? Stick.html(d, fw, d.k === 'sprach' && window.TonAuf && TonAuf.spielt() === tonQuelle(d) ? { spielt: 1 } : undefined) : '';
    if (d.typ === 'text') {
      var f = TF[d.f], hell = d.f !== 1;
      return d.t.split('\n').map(function (z) {
        var st = 'font-size:' + (F_TEXT * fw) + 'px;color:' + (d.box ? (d.f === 0 ? '#2b1d12' : '#fff') : f) + ';' +
          (d.box ? 'background:' + (d.f === 0 ? '#fff' : f) + ';' : (hell ? 'text-shadow:0 1px 4px rgba(0,0,0,.55);' : ''));
        return '<span class="se-tl' + (d.box ? ' bx' : '') + '" style="' + st + '">' + (esc(z) || '&nbsp;') + '</span>';
      }).join('');
    }
    if (d.typ === 'emo') return '<span class="se-emo" style="font-size:' + (F_EMO * fw) + 'px">' + d.t + '</span>';
    if (d.typ === 'kopf') return '<img class="se-kopf" src="img/kopf/' + d.t + '.png" alt="" style="width:' + (F_KOPF * fw) + 'px;height:' + (F_KOPF * fw) + 'px">';
    if (d.typ === 'pb') return d.u ? '<img class="se-kopf" src="' + esc(d.u) + '" alt="" style="width:' + (F_KOPF * fw) + 'px;height:' + (F_KOPF * fw) + 'px">'
      : '<span class="se-kopf se-kopfb" style="width:' + (F_KOPF * fw) + 'px;height:' + (F_KOPF * fw) + 'px;font-size:' + (F_KOPF * fw * .5) + 'px">' + pbBuch(d.t) + '</span>';
    var cs = chipStil(d);
    return '<span class="se-chip" style="font-size:' + (F_CHIP * fw) + 'px;background:' + (cs[0] || 'transparent') + ';color:' + cs[1] + ';border-color:' + (cs[2] || 'transparent') + (cs[0] ? '' : ';text-shadow:0 1px 5px rgba(0,0,0,.7)') + '">' + esc(d.t) + '</span>';
  }
  function umfHtml(u, mitStimm) {
    return '<p class="lg-umf-f">' + esc(u.frage || 'Deine Frag …') + '</p>' + u.opt.map(function (o) {
      return '<span class="lg-umf-o"><span>' + esc(o || '…') + '</span></span>';
    }).join('');
  }
  function male() {
    var p = seite(), l = $('.se-lage');
    l.innerHTML = p.deko.map(function (d, i) { return '<div class="se-d" data-i="' + i + '">' + dekoHtml(d) + '</div>'; }).join('') +
      (p.umf ? '<div class="se-d se-u lg-umf" data-i="u" style="width:' + Math.max(200, Math.min(320, fw * .74)) + 'px">' + umfHtml(p.umf) + '</div>' : '');
    [].forEach.call(l.children, function (el) { var i = el.getAttribute('data-i'); stilDeko(el, i === 'u' ? p.umf : p.deko[+i]); });
    var tz = $('.se-tonz'); tz.hidden = !p.ton; tz.textContent = p.ton ? '🎵 ' + tonNamListe(p.ton) + '  ✕' : '';
    var tk = root.querySelector('.se-werkz [data-a="ton"]'); if (tk) tk.classList.toggle('an', !!p.ton);
  }
  function dekoVon(i) { var p = seite(); return i === 'u' ? p.umf : p.deko[+i]; }

  // ---- Verschiebn, zoomen, drahn
  var ptr = {}, akt = null, basis = null, zwoa = null, t0 = 0, weit = 0, wegDa = false;
  // Drehung immer zwischn -π und π (Steffen, 29.12.2026: da Schieberegler stand im Vollbild am Kopf, weil da Winkl über a Umdrehung gwachsn is)
  function winkl(r) { r = +r || 0; return r - 2 * Math.PI * Math.round(r / (2 * Math.PI)); }
  function pts() { return Object.keys(ptr).map(function (k) { return ptr[k]; }); }
  function ptrDown(e) {
    var el = e.target.closest('.se-d');
    if (!akt && !el) return;
    if (!akt) { akt = el.getAttribute('data-i'); t0 = Date.now(); weit = 0; }
    try { this.setPointerCapture(e.pointerId); } catch (x) {}
    ptr[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
    neuBasis(); e.preventDefault();
  }
  function neuBasis() {
    var d = dekoVon(akt), p = pts(); if (!d) return;
    basis = { x: d.x, y: d.y, s: d.s, r: d.r, px: p[0].x, py: p[0].y };
    zwoa = p.length >= 2 ? { dist: Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) || 1, ang: Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x), mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2 } : null;
  }
  function ptrMove(e) {
    if (!akt || !ptr[e.pointerId]) return;
    var q = ptr[e.pointerId]; q.x = e.clientX; q.y = e.clientY;
    weit = Math.max(weit, Math.hypot(q.x - q.x0, q.y - q.y0));
    var d = dekoVon(akt), p = pts(); if (!d) return;
    if (p.length >= 2 && zwoa) {
      var dist = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), ang = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
      var mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
      d.x = Math.min(1, Math.max(0, basis.x + (mx - zwoa.mx) / fw)); d.y = Math.min(1, Math.max(0, basis.y + (my - zwoa.my) / fh));
      if (akt !== 'u') { d.s = Math.min(6, Math.max(.3, basis.s * dist / zwoa.dist)); d.r = winkl(basis.r + ang - zwoa.ang); }
    } else {
      d.x = Math.min(1, Math.max(0, basis.x + (q.x - basis.px) / fw)); d.y = Math.min(1, Math.max(0, basis.y + (q.y - basis.py) / fh));
    }
    if (weit > 6) { var m = $('.se-mull'); m.hidden = false; var r = m.getBoundingClientRect(); wegDa = Math.hypot(q.x - (r.left + r.width / 2), q.y - (r.top + r.height / 2)) < 56; m.classList.toggle('an', wegDa); }
    var el = $('.se-lage [data-i="' + akt + '"]'); if (el) { stilDeko(el, d); el.classList.toggle('se-weg', wegDa); }
  }
  function ptrUp(e) {
    if (!ptr[e.pointerId]) return;
    delete ptr[e.pointerId];
    if (pts().length) { neuBasis(); return; }
    var i = akt, kurz = weit < 7 && Date.now() - t0 < 400, p = seite();
    akt = null; $('.se-mull').hidden = true;
    if (wegDa) { wegDa = false; if (i === 'u') p.umf = null; else p.deko.splice(+i, 1); tap(); male(); daumen(); return; }
    if (kurz) { if (i === 'u') umfPanel(); else if (p.deko[+i] && p.deko[+i].typ === 'text') textPanel(+i);
      else if (p.deko[+i] && p.deko[+i].typ === 'chip') { p.deko[+i].st = ((p.deko[+i].st || 0) + 1) % 6; tap(); male(); }
      else if (p.deko[+i] && p.deko[+i].typ === 'ia') iaTipp(+i, e); }
  }

  // ---- Panels
  function panel(h, kl) { var pn = $('.se-panel'); pn.className = 'se-panel ' + (kl || ''); pn.innerHTML = h; pn.hidden = false; return pn; }
  function panelZua() { var pn = $('.se-panel'); if (pn._rec) { pn._rec.weg(); pn._rec = null; } pn.hidden = true; pn.innerHTML = ''; if (window.TonAuf) TonAuf.stopp(); }
  function textPanel(i) {
    var p = seite(), d = i != null ? p.deko[i] : { typ: 'text', t: '', f: 0, box: 0, x: .5, y: .4, s: 1, r: 0 };
    var pn = panel('<div class="se-pkopf"><b>Aa Text</b><button type="button" class="se-fertig" data-a="tfertig">Fertig</button></div>' +
      '<textarea class="se-ta" maxlength="120" rows="3" placeholder="Schreib ebbes …"></textarea>' +
      '<div class="se-tf"><button type="button" class="se-box" data-a="box" aria-label="Kastl">' + (d.box ? 'A▣' : 'A▢') + '</button>' + TF.map(function (c, k) { return '<button type="button" data-a="tf" data-k="' + k + '" class="' + (k === d.f ? 'an' : '') + '" style="background:' + c + '" aria-label="Farb"></button>'; }).join('') + '</div>', 'se-ptext');
    var ta = pn.querySelector('.se-ta'); ta.value = d.t;
    pn._d = d; pn._i = i; stilTa(); setTimeout(function () { ta.focus(); }, 30);
  }
  function stilTa() {
    var pn = $('.se-panel'), d = pn._d, ta = pn.querySelector('.se-ta'); if (!ta) return;
    ta.style.color = d.box ? (d.f === 0 ? '#2b1d12' : '#fff') : TF[d.f];
    ta.style.background = d.box ? (d.f === 0 ? '#fff' : TF[d.f]) : 'transparent';
    pn.querySelector('.se-box').textContent = d.box ? 'A▣' : 'A▢';
    [].forEach.call(pn.querySelectorAll('.se-tf button'), function (b) { b.classList.toggle('an', +b.getAttribute('data-k') === d.f); });
  }
  function textFertig() {
    var pn = $('.se-panel'), d = pn._d, t = pn.querySelector('.se-ta').value.replace(/\s+$/, '').slice(0, 120), p = seite();
    d.t = t;
    if (pn._i != null) { if (!t) p.deko.splice(pn._i, 1); }
    else if (t) p.deko.push(d);
    panelZua(); male(); daumen();
  }
  // GIF-Sticker vo GIPHY (Steffen, 29.12.2026): nur, wenn da Server an Schlüssel hod (GIPHY_KEY)
  var gifAn = false;
  try { fetch('/api/giphy?an=1').then(function (r) { return r.json(); }).then(function (j) { gifAn = !!(j && j.an); }).catch(function () {}); } catch (e) {}
  function gifPanel() {
    var pn = panel('<div class="se-pkopf"><b>🎞️ GIF</b><button type="button" class="se-fertig" data-a="pzua">Zu</button></div>' +
      '<div class="se-gkopf"><input type="search" class="fo-feld se-gq" placeholder="Suach, z. B. Prost, Hund, Party" enterkeyhint="search"><span class="se-gart"><button type="button" data-a="gart" data-t="" class="an">Sticker</button><button type="button" data-a="gart" data-t="gif">GIFs</button></span></div>' +
      '<div class="se-ggrid"></div><p class="se-gpow">Powered by GIPHY</p>', 'se-pgif');
    pn._art = ''; var t = 0, nr = 0, q = pn.querySelector('.se-gq');
    pn._such = function () {
      var mein = ++nr, g = pn.querySelector('.se-ggrid');
      g.innerHTML = '<p class="se-uhin">Lädt …</p>';
      fetch('/api/giphy?' + (q.value.trim() ? 'q=' + encodeURIComponent(q.value.trim()) + '&' : '') + (pn._art ? 'art=gif' : '')).then(function (r) { return r.json(); }).then(function (j) {
        if (mein !== nr) return;
        if (!j || !j.l) { g.innerHTML = '<p class="se-uhin fehl">' + esc((j && j.error) || 'Goht grad ned.') + '</p>'; return; }
        if (!j.l.length) { g.innerHTML = '<p class="se-uhin">Nix gfundn.</p>'; return; }
        g.innerHTML = j.l.map(function (x) { return '<button type="button" data-a="gw" data-id="' + esc(x[0]) + '" data-w="' + x[1] + '" data-h="' + x[2] + '"><img src="/api/giphy?bild=' + encodeURIComponent(x[0]) + '" alt="" loading="lazy"></button>'; }).join('');
      }).catch(function () { if (mein === nr) g.innerHTML = '<p class="se-uhin fehl">Koi Netz?</p>'; });
    };
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(pn._such, 500); });
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); pn._such(); q.blur(); } });
    pn._such();
  }
  function stickPanel() {
    var h = '<div class="se-pkopf"><b>Sticker</b><button type="button" class="se-fertig" data-a="pzua">Zu</button></div><div class="se-sgrid">' +
      (function () { var l = leit(); return l.length ? '<p>Leit</p><div class="se-sreihe se-sleit">' + l.map(function (x) { return '<button type="button" data-a="st" data-typ="pb" data-t="' + esc(x.n) + '" data-u="' + esc(x.u || '') + '" aria-label="' + esc(x.n) + '">' + (x.u ? '<img src="' + esc(x.u) + '" alt="">' : '<span class="se-pbb">' + pbBuch(x.n) + '</span>') + '<small>' + esc(x.n) + '</small></button>'; }).join('') + '</div>' : ''; })() +
      (KOEPFE.length ? '<p>Leut</p><div class="se-sreihe">' : '<div hidden>') + KOEPFE.map(function (k) { return '<button type="button" data-a="st" data-typ="kopf" data-t="' + k + '"><img src="img/kopf/' + k + '.png" alt="' + k + '"></button>'; }).join('') + '</div>' +
      '<p>Sprüch</p><div class="se-sreihe se-schips"><button type="button" data-a="st" data-typ="chip" data-t="zeit">🕑 ' + uhr() + '</button>' +
      SPRUCH.map(function (s) { return '<button type="button" data-a="st" data-typ="chip" data-t="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' +
      (window.Stick ? '<p>Zum Antippa</p>' : '') + '<div class="se-sreihe se-sia"' + (window.Stick ? '' : ' hidden') + '>' +
      (window.Ort ? '<button type="button" data-a="ia" data-k="ort"><b>📍</b>Standort</button>' : '') +
      (window.TonAuf && TonAuf.kann() ? '<button type="button" data-a="ia" data-k="sprach"><b>🎙️</b>Sprachnachricht</button>' : '') +
      '<button type="button" data-a="ia" data-k="regler"><b>🎚️</b>Schieberegler</button><button type="button" data-a="ia" data-k="count"><b>⏳</b>Countdown</button>' +
      (gifAn ? '<button type="button" data-a="ia" data-k="gif"><b>🎞️</b>GIF</button>' : '') + '</div>' +
      '<p>Emoji</p><div class="se-sreihe se-semo">' + EMOJI.map(function (s) { return '<button type="button" data-a="st" data-typ="emo" data-t="' + s + '">' + s + '</button>'; }).join('') + '</div></div>';
    panel(h, 'se-pstick');
  }
  function markPanel() {
    var p = seite(), hab = markiert(p), me = ichNam().toLowerCase();
    var l = marks().filter(function (n) { return n.toLowerCase() !== me; });
    hab.forEach(function (n) { if (l.indexOf(n) < 0) l.unshift(n); });
    var h = '<div class="se-pkopf"><b>Wer isch dabei?</b><button type="button" class="se-fertig" data-a="pzua">Fertig</button></div>' +
      '<p class="se-uhin">D’ Gschicht taucht dann au in ihrem Kreis auf und sie kriagat Bscheid.</p>' +
      '<div class="se-mneu"><input type="text" class="fo-feld se-mfeld" maxlength="24" placeholder="Name eitippa …" enterkeyhint="done"><button type="button" class="se-fertig" data-a="mkneu">＋</button></div><div class="se-mgrid">' +
      l.slice(0, 40).map(function (n) {
        return '<button type="button" data-a="mk" data-t="' + esc(n) + '" class="' + (hab.indexOf(n) >= 0 ? 'an' : '') + '"><span class="se-mini">' + esc(n.charAt(0).toUpperCase()) + '</span><span>' + esc(n) + '</span></button>';
      }).join('') + '</div>';
    panel(h, 'se-pmark');
  }
  function markUm(name, b) {
    var p = seite(), i = -1;
    p.deko.forEach(function (d, k) { if (d.mk === name) i = k; });
    if (i >= 0) { p.deko = p.deko.filter(function (d) { return d.mk !== name; }); b.classList.remove('an'); }
    else { var n = p.deko.length; p.deko.push({ typ: 'chip', mk: name, t: '@' + name, x: .5 + ((n % 3) - 1) * .16, y: .13 + (n % 4) * .075, s: 1, r: -.04 }); b.classList.add('an'); }
    male(); daumen(); tap();
  }
  function uhr() { var d = new Date(); return d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
  function stickNeu(typ, t, u) {
    var p = seite(), n = p.deko.length;
    if (typ === 'kopf') kimg(t);
    if (typ === 'pb') { if (u) pimg(u); p.deko.push({ typ: 'pb', t: t, u: u || '', mk: t, x: .5 + ((n % 3) - 1) * .12, y: .35 + (n % 4) * .08, s: 1, r: 0 }); panelZua(); male(); daumen(); tap(); return; }   // Kopf als Sticker und Person markiert
    p.deko.push({ typ: typ, t: t === 'zeit' ? '🕑 ' + uhr() : t, x: .5 + ((n % 3) - 1) * .12, y: .35 + (n % 4) * .08, s: 1, r: typ === 'chip' ? -.07 : 0 });
    panelZua(); male(); daumen(); tap();
  }
  function umfPanel() {
    var p = seite(), u = p.umf || { frage: '', opt: ['', ''], x: .5, y: .72 };
    // Steffen, 28.12.2026 („Hier bleibe ich stecken“): Beispiele sahn aus wia eitragne Antwortn und ohne Eitragn kam ma ned raus.
    // Jetzt: „z. B.“ vor de Beispiele, immer a Knopf zum Weglassn, und Fertig ohne irgendwos schließt oafach.
    var pn = panel('<div class="se-pkopf">' + (p.umf ? '<button type="button" class="se-box" data-a="uweg">🗑 Weg</button>' : '<button type="button" class="se-box" data-a="uohne">✕ Ohne Umfrage</button>') +
      '<button type="button" class="se-fertig" data-a="ufertig">Fertig</button></div>' +
      '<input type="text" class="fo-feld se-ufr" maxlength="60" placeholder="Frag, z. B. „Was essa mr heit?“">' +
      '<div class="se-uopt"></div><button type="button" class="chip se-uplus" data-a="uplus">+ Antwort</button>' +
      '<p class="se-uhin">Die Umfrag kannsch danach im Bild naschieba.</p>', 'se-pumf');
    pn._u = { frage: u.frage, opt: u.opt.slice(), x: u.x, y: u.y };
    pn.querySelector('.se-ufr').value = u.frage;
    uOpt(); setTimeout(function () { pn.querySelector('.se-ufr').focus(); }, 30);
  }
  function uLesen() {
    var pn = $('.se-panel'), u = pn._u; if (!u) return;
    u.frage = pn.querySelector('.se-ufr').value;
    [].forEach.call(pn.querySelectorAll('.se-uopt input'), function (inp, k) { u.opt[k] = inp.value; });
  }
  function uOpt() {
    var pn = $('.se-panel'), u = pn._u, BSP = ['Pizza', 'Schnitzl', 'Curry', 'Brotzeit'];
    pn.querySelector('.se-uopt').innerHTML = u.opt.map(function (o, k) {
      return '<span class="se-uo"><input type="text" class="fo-feld" maxlength="24" placeholder="z. B. ' + BSP[k] + '" value="' + esc(o) + '">' +
        (k > 1 ? '<button type="button" data-a="uminus" data-k="' + k + '" aria-label="Weg">×</button>' : '') + '</span>';
    }).join('');
    pn.querySelector('.se-uplus').hidden = u.opt.length >= 4;
  }
  function umfFertig() {
    uLesen();
    var pn = $('.se-panel'), u = pn._u, p = seite();
    u.frage = u.frage.trim(); u.opt = u.opt.map(function (o) { return o.trim(); });
    var voll = u.opt.filter(Boolean);
    if (!u.frage && !voll.length) { panelZua(); male(); daumen(); return; }   // nix eitragn = koa Umfrage, oafach zua
    if (!u.frage || voll.length < 2) { pn.querySelector('.se-uhin').textContent = 'Frag und mindeschtens zwoi Antworta eitraga.'; pn.querySelector('.se-uhin').classList.add('fehl'); return; }
    u.opt = voll; p.umf = u; panelZua(); male(); daumen();
  }

  // ---- Klicks
  function klick(e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'), pn = $('.se-panel');
    if (a === 'zua') { tap(); if (!$('.se-ed').hidden && seitn.length) { Frag.ja('Gschicht verwerfa?', { klein: 'Was du gmacht hosch, isch dann weg.', ja: 'Verwerfa', na: 'Weiter macha', rot: true }).then(function (ok) { if (ok) zua(); }); return; } zua(); return; }
    if (a === 'foto') { tap(); mitFotos(); return; }
    if (a === 'video' && window.Filmen) {
      tap();
      Filmen.oeffnen(function (v) { if (!offn) return; var p = neueSeite(v.bild, null); p.video = v; seitn = [p]; cur = 0; editor(); });
      return;
    }
    if (a === 'text') { tap(); seitn = [neueSeite(null, 0)]; cur = 0; editor(); textPanel(); return; }
    if (a === 'umf') { tap(); seitn = [neueSeite(null, 1)]; cur = 0; editor(); umfPanel(); return; }
    if (a === 'farb') { tap(); var p = seite(); p.farbe = (p.farbe + 1) % VERL.length; malFarbe(p); zeigSeite(); return; }
    if (a === 'aa') { tap(); textPanel(); return; }
    if (a === 'stick') { tap(); stickPanel(); return; }
    if (a === 'mark') { tap(); markPanel(); return; }
    if (a === 'mk') { markUm(b.getAttribute('data-t'), b); return; }
    if (a === 'mkneu') { var mf = root.querySelector('.se-mfeld'), mn = mf ? mf.value.replace(/[<>"]/g, '').trim().slice(0, 24) : ''; if (!mn || mn.toLowerCase() === ichNam().toLowerCase()) return; if (markiert(seite()).indexOf(mn) < 0) markUm(mn, b); markPanel(); return; }   // Hossingen: freier Name
    if (a === 'umfk') { tap(); umfPanel(); return; }
    if (a === 'seite') { tap(); cur = +b.getAttribute('data-i'); zeigSeite(); return; }
    if (a === 'pzua') { panelZua(); return; }
    if (a === 'tfertig') { textFertig(); return; }
    if (a === 'tf') { pn._d.f = +b.getAttribute('data-k'); stilTa(); pn.querySelector('.se-ta').focus(); return; }
    if (a === 'box') { if (pn._d) { pn._d.box = pn._d.box ? 0 : 1; stilTa(); pn.querySelector('.se-ta').focus(); } else if (pn._u) { seite().umf = null; panelZua(); male(); daumen(); } return; }
    if (a === 'uweg' || a === 'uohne') { seite().umf = null; panelZua(); male(); daumen(); return; }
    if (a === 'st') { stickNeu(b.getAttribute('data-typ'), b.getAttribute('data-t'), b.getAttribute('data-u')); return; }
    if (a === 'uplus') { uLesen(); if (pn._u.opt.length < 4) pn._u.opt.push(''); uOpt(); var ins = pn.querySelectorAll('.se-uopt input'); ins[ins.length - 1].focus(); return; }
    if (a === 'uminus') { uLesen(); pn._u.opt.splice(+b.getAttribute('data-k'), 1); uOpt(); return; }
    if (a === 'ufertig') { umfFertig(); return; }
    if (a === 'teil') { teiln(); return; }
    if (a === 'ia') { iaNeu(b.getAttribute('data-k')); return; }
    if (a === 'gart') { pn._art = b.getAttribute('data-t'); [].forEach.call(pn.querySelectorAll('[data-a="gart"]'), function (q) { q.classList.toggle('an', q === b); }); pn._such(); return; }
    if (a === 'gw') { seite().deko.push({ typ: 'ia', k: 'gif', id: b.getAttribute('data-id'), w: +b.getAttribute('data-w') || 200, h: +b.getAttribute('data-h') || 200, x: .5, y: .45, s: 1, r: 0 }); tap(); panelZua(); male(); daumen(); return; }
    if (a === 'iaweg') { var pq = $('.se-panel'); if (pq._i != null) seite().deko.splice(pq._i, 1); panelZua(); male(); daumen(); return; }
    if (a === 'rec') { aufnahm(b); return; }
    if (a === 'rgemo') { pn._d.emo = b.getAttribute('data-t'); [].forEach.call(pn.querySelectorAll('[data-a="rgemo"]'), function (q) { q.classList.toggle('an', q === b); }); return; }
    if (a === 'rgfertig') { iaFertig('regler'); return; }
    if (a === 'ctfertig') { iaFertig('count'); return; }
    if (a === 'ton') { tap(); if (b.classList.contains('se-tonz') && e.target === b && e.offsetX > b.offsetWidth - 34) { seite().ton = null; male(); return; } tonPanel(); return; }
    if (a === 'tw') { tonWahl(b.getAttribute('data-t'), b); return; }
    if (a === 'tonweg') { seite().ton = null; if (window.TonAuf) TonAuf.stopp(); panelZua(); male(); return; }
  }

  // ---- Ins Bild moin und teiln
  function rund(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
  function zeichne(x, d) {
    var FONT = 'Nunito, system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (d.typ === 'text') {
      var fs = F_TEXT * fw, lh = fs * 1.32, z = d.t.split('\n'), h0 = -(z.length - 1) * lh / 2;
      x.font = '900 ' + fs + 'px ' + FONT;
      z.forEach(function (t, k) {
        var y = h0 + k * lh, w = x.measureText(t).width;
        if (d.box && t) { x.fillStyle = d.f === 0 ? '#fff' : TF[d.f]; rund(x, -w / 2 - fs * .35, y - lh / 2, w + fs * .7, lh, fs * .3); x.fill(); }
        x.save();
        if (!d.box && d.f !== 1) { x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = fs * .18; x.shadowOffsetY = fs * .04; }
        x.fillStyle = d.box ? (d.f === 0 ? '#2b1d12' : '#fff') : TF[d.f]; x.fillText(t, 0, y + fs * .04); x.restore();
      });
    } else if (d.typ === 'emo') {
      x.font = (F_EMO * fw) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.fillText(d.t, 0, 0);
    } else if (d.typ === 'pb') {
      var rp = F_KOPF * fw / 2, ip = d.u ? pimg(d.u) : null;
      x.save(); x.beginPath(); x.arc(0, 0, rp, 0, Math.PI * 2); x.fillStyle = '#fff0c8'; x.fill(); x.clip();
      if (ip && ip.complete && ip.naturalWidth) x.drawImage(ip, -rp, -rp, rp * 2, rp * 2);
      else { x.fillStyle = '#2f6b3a'; x.font = '900 ' + (rp * 1.05) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(d.t || '?').trim().slice(0, 1).toUpperCase(), 0, rp * .06); }
      x.restore(); x.beginPath(); x.arc(0, 0, rp, 0, Math.PI * 2); x.lineWidth = rp * .1; x.strokeStyle = '#fff'; x.stroke();
    } else if (d.typ === 'kopf') {
      var r = F_KOPF * fw / 2, im = kimg(d.t);
      x.save(); x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fillStyle = '#fff0c8'; x.fill(); x.clip();
      if (im.complete && im.naturalWidth) x.drawImage(im, -r, -r, r * 2, r * 2); x.restore();
      x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.lineWidth = r * .1; x.strokeStyle = '#fff'; x.stroke();
    } else {
      var f = F_CHIP * fw; x.font = '900 ' + f + 'px ' + FONT;
      var w2 = x.measureText(d.t).width + f * 1.2, h2 = f * 1.7;
      var cs = chipStil(d);
      rund(x, -w2 / 2, -h2 / 2, w2, h2, f * .45);
      if (cs[0]) { x.fillStyle = cs[0]; x.fill(); }
      if (cs[2]) { x.lineWidth = f * .13; x.strokeStyle = cs[2]; x.stroke(); }
      if (!cs[0]) { x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = f * .35; x.shadowOffsetY = f * .05; }
      x.fillStyle = cs[1]; x.fillText(d.t, 0, f * .05);
    }
  }
  function render(p, i) {
    return new Promise(function (ok) {
      var dk = p.deko.filter(function (d) { return d.typ !== 'ia'; });   // Sticker zum Antippn bleibn draußn (foto.stick)
      if (!dk.length && p.bild) { ok(p.bild); return; }
      var W = p.img.naturalWidth || 720, H = p.img.naturalHeight || 1280, c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d'); x.drawImage(p.img, 0, 0, W, H);
      // Maße vom Editor-Rahmn der jeweilign Seitn (ned vo da grad zoagtn)
      var k0 = Math.min((($('.se-buehne').clientWidth - 12) / W), (($('.se-buehne').clientHeight - 12) / H)), fw0 = fw;
      fw = Math.round(W * k0); var k = W / fw;
      var mal = function (cx) { dk.forEach(function (d) { cx.save(); cx.translate(d.x * W, d.y * H); cx.rotate(d.r); cx.scale(d.s * k, d.s * k); zeichne(cx, d); cx.restore(); }); };
      mal(x);
      // Video: Text und Sticker zusätzlich ois durchsichtigs PNG, des im Vollbild übers Video glegt werd
      var c2 = null; if (p.video) { c2 = document.createElement('canvas'); c2.width = W; c2.height = H; mal(c2.getContext('2d')); }
      fw = fw0;
      c.toBlob(function (bl) {
        Foto.klein(bl).then(function (b) {
          if (!c2) { ok(b); return; }
          c2.toBlob(function (png) { p.ueber = png || null; ok(b); }, 'image/png');
        }).catch(function () { ok(null); });
      }, 'image/jpeg', .92);
    });
  }
  // ---- Sticker zum Antippn (stick.js)
  var MUSI = [['musik/fest', '🎪 Festplatz'], ['musik/wirtshaus', '🍺 Wirtshaus'], ['musik/stube', '🏠 Stube'], ['musik/wiese', '🌼 Wiese'], ['musik/wald', '🌲 Wald'],
    ['musik/winter', '❄️ Winter'], ['musik/nacht', '🌙 Nacht'], ['musik/wasser', '💧 Bach'], ['musik/stall', '🐄 Stall'], ['musik/halle', '🏟️ Halle']];
  function leitTon() { try { return window.Soundboard && Soundboard.test && Soundboard.test.leute ? Soundboard.test.leute() : []; } catch (e) { return []; } }
  function tiereTon() { try { return window.Soundboard && Soundboard.test && Soundboard.test.tiere ? Soundboard.test.tiere() : []; } catch (e) { return []; } }
  // Mehrere Tön nachanand (Steffen, 29.12.2026): p.ton = "a|b|c", höchstens 6, dazua oa Musi, de leis drunter lafft
  var TON_MAX = 6;
  function istMusi(t) { return /^musik\//.test(t); }
  function tonListe(p) { return p && p.ton ? String(p.ton).split('|').filter(Boolean) : []; }
  function tonNr(p, k) {
    var l = tonListe(p); if (l.indexOf(k) < 0) return '';
    if (istMusi(k)) return '<i class="se-tnr">♪</i>';
    return '<i class="se-tnr">' + (l.filter(function (q) { return !istMusi(q); }).indexOf(k) + 1) + '</i>';
  }
  function tonNamListe(t) {
    var l = String(t || '').split('|').filter(Boolean), m = l.filter(istMusi)[0], r = l.filter(function (q) { return !istMusi(q); });
    var s = r.length > 1 ? r.length + ' Tön: ' + r.map(tonNam).join(' → ') : r.length ? tonNam(r[0]) : '';
    return m ? tonNam(m) + (s ? ' + ' + s : '') : s;
  }
  function tonNam(t) {
    if (/^t:/.test(t)) return '🎙️ Dei Aufnahm';
    var m = MUSI.filter(function (q) { return q[0] === t; })[0]; if (m) return m[1];
    var g = tiereTon().filter(function (q) { return 'sfx/' + q[0] === t; })[0]; if (g) return g[1] + ' ' + g[2];
    var n = '';
    leitTon().forEach(function (p) { p.saetze.forEach(function (q) { if (q.q === 'audio/' + t + '.mp3') n = p.wer.split(' ').pop() + ': „' + q.t + '“'; }); });
    return n || 'Ton';
  }
  function tonPanel() {
    var p = seite(), h = '<div class="se-pkopf"><b>🎵 Ton dazu</b><button type="button" class="se-fertig" data-a="pzua">Fertig</button></div>' +
      '<p class="se-uhin">Antippa = dazu und probehöra, nomol = weg. Bis zu ' + TON_MAX + ' Gräusch oder Aufnahma spielat nacheinander (Nummer = Reihafolg). Oi Stimmung lauft leis drunter.</p><div class="se-tgrid">';
    if (window.TonAuf && TonAuf.kann()) h += '<button type="button" class="se-rec" data-a="rec" data-ziel="ton"><b>●</b><span>Selber ebbes aufnehma</span></button><p class="se-recst"></p>';
    var lt = leitTon();
    if (lt.length) h += '<p>🗣️ Stimmen aus\'m Dorf</p>' + lt.map(function (q) {
      return '<div class="se-tp"><img src="' + q.kopf + '" alt=""><div>' + q.saetze.map(function (z) { var k = z.q.replace(/^audio\//, '').replace(/\.mp3$/, ''); return '<button type="button" data-a="tw" data-t="' + esc(k) + '"' + (tonNr(p, k) ? ' class="an"' : '') + '>' + tonNr(p, k) + esc(z.t) + '</button>'; }).join('') + '</div></div>';
    }).join('');
    h += '<p>🎶 Stimmung</p><div class="se-sreihe se-tw">' + MUSI.map(function (q) { return '<button type="button" data-a="tw" data-t="' + q[0] + '"' + (tonNr(p, q[0]) ? ' class="an"' : '') + '>' + tonNr(p, q[0]) + esc(q[1]) + '</button>'; }).join('') + '</div>';
    var ti = tiereTon();
    if (ti.length) h += '<p>🐄 Gräusch</p><div class="se-sreihe se-tw">' + ti.map(function (q) { var k = 'sfx/' + q[0]; return '<button type="button" data-a="tw" data-t="' + k + '"' + (tonNr(p, k) ? ' class="an"' : '') + '>' + tonNr(p, k) + q[1] + ' ' + esc(q[2]) + '</button>'; }).join('') + '</div>';
    h += '</div>' + (p.ton ? '<button type="button" class="se-uweg" data-a="tonweg">✕ Ohne Ton</button>' : '');
    panel(h, 'se-pton');
  }
  function tonWahl(t, b) {
    var p = seite(), pn = $('.se-panel'), l = tonListe(p), i = l.indexOf(t);
    tap();
    if (istMusi(t)) {
      // Musi: oane, steht vorn; nomoi antippn = weg; Sätz bleibn
      var rest = l.filter(function (q) { return !istMusi(q); });
      if (i >= 0) { p.ton = rest.length ? rest.join('|') : null; if (window.TonAuf && TonAuf.spielt() === t) TonAuf.stopp(); }
      else { p.ton = [t].concat(rest).join('|'); if (window.TonAuf) { TonAuf.frei(); TonAuf.spui(t, { vol: .9 }); } }
    } else if (i >= 0) {
      l.splice(i, 1); p.ton = l.length ? l.join('|') : null;
      if (window.TonAuf && TonAuf.spielt() === t) TonAuf.stopp();
    } else {
      if (l.filter(function (q) { return !istMusi(q); }).length >= TON_MAX) { var st = pn.querySelector('.se-uhin'); if (st) st.textContent = 'Mehr wie ' + TON_MAX + ' ganget ned. Nimm erst ois weg (nomol antippa).'; return; }
      l.push(t); p.ton = l.join('|');
      if (window.TonAuf) { TonAuf.frei(); TonAuf.spui(t, { vol: .9 }); }
    }
    tonPanelNeu();
    male();
  }
  // Nummern und ✕ im offnen Feld auffrischn, ohne dass's nach obn springt
  function tonPanelNeu() {
    var p = seite(), pn = $('.se-panel'); if (!pn) return;
    [].forEach.call(pn.querySelectorAll('[data-a="tw"]'), function (q) {
      var k = q.getAttribute('data-t'), alt = q.querySelector('.se-tnr'); if (alt) alt.remove();
      var nr = tonNr(p, k); q.classList.toggle('an', !!nr); if (nr) q.insertAdjacentHTML('afterbegin', nr);
    });
    var w = pn.querySelector('.se-uweg');
    if (p.ton && !w) pn.insertAdjacentHTML('beforeend', '<button type="button" class="se-uweg" data-a="tonweg">✕ Ohne Ton</button>');
    if (!p.ton && w) w.remove();
  }
  function aufnahm(b) {
    var pn = $('.se-panel'), st = pn.querySelector('.se-recst'), ziel = b.getAttribute('data-ziel') || 'stick';
    if (!window.TonAuf) return;
    if (!pn._rec) {
      if (pn._recLos) return; pn._recLos = 1;
      st.textContent = '';
      TonAuf.start({ tick: function (s, max) { var sp = b.querySelector('span'); if (sp) sp.textContent = 'Stopp · ' + Math.floor(s) + ' s (höchstens ' + max + ')'; } }).then(function (c) {
        pn._recLos = 0; if ($('.se-panel') !== pn || pn.hidden) { c.weg(); return; }
        pn._rec = c; b.classList.add('an'); b.querySelector('b').textContent = '■';
      }, function (e) { pn._recLos = 0; st.textContent = e.message; });
      return;
    }
    var c = pn._rec; pn._rec = null; b.classList.remove('an'); b.querySelector('b').textContent = '●'; b.querySelector('span').textContent = 'Lädt hoch …'; b.disabled = true;
    c.stopp().then(function (aufn) {
      return TonAuf.hoch(aufn).then(function (id) {
        var p = seite();
        if (ziel === 'ton') { var l = tonListe(p), lm = l.filter(istMusi), lr = l.filter(function (q) { return !istMusi(q); }).slice(0, TON_MAX - 1); lr.push('t:' + id); p.ton = lm.concat(lr).join('|'); }
        else { try { tonBlob[id] = URL.createObjectURL(aufn.blob); } catch (e) {} p.deko.push({ typ: 'ia', k: 'sprach', ton: id, d: Math.round(aufn.dauer), x: .5, y: .72, s: 1, r: 0 }); }
        tap(); panelZua(); male(); daumen();
      });
    }).catch(function (e) { b.disabled = false; b.querySelector('span').textContent = 'Nomol aufnehma'; st.textContent = e.message; });
  }
  var RG_EMO = ['😍', '🔥', '😂', '🍺', '❤️', '🥵', '😋', '👀', '🎉', '😱'];
  function z2(n) { return ('0' + n).slice(-2); }
  function lokal(ms) { var d = new Date(ms); return d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate()) + 'T' + z2(d.getHours()) + ':' + z2(d.getMinutes()); }
  function reglerPanel(i) {
    var p = seite(), d = i != null ? p.deko[i] : { typ: 'ia', k: 'regler', frage: '', emo: '😍', x: .5, y: .62, s: 1, r: 0 };
    var pn = panel('<div class="se-pkopf"><b>🎚️ Schieberegler</b><button type="button" class="se-fertig" data-a="rgfertig">Fertig</button></div>' +
      '<input type="text" class="se-uf fo-feld" maxlength="50" placeholder="z. B. Wie guat sieht des aus?">' +
      '<div class="se-sreihe se-semo">' + RG_EMO.map(function (q) { return '<button type="button" data-a="rgemo" data-t="' + q + '"' + (q === d.emo ? ' class="an"' : '') + '>' + q + '</button>'; }).join('') + '</div>' +
      (i != null ? '<button type="button" class="se-uweg" data-a="iaweg">✕ Regler weg</button>' : ''), 'se-pia');
    pn._d = d; pn._i = i; pn.querySelector('.se-uf').value = d.frage || '';
    setTimeout(function () { pn.querySelector('.se-uf').focus(); }, 30);
  }
  function countPanel(i) {
    var p = seite(), morgen = new Date(); morgen.setDate(morgen.getDate() + 1); morgen.setHours(20, 0, 0, 0);
    var d = i != null ? p.deko[i] : { typ: 'ia', k: 'count', titel: '', ziel: morgen.getTime(), x: .5, y: .36, s: 1, r: 0 };
    var pn = panel('<div class="se-pkopf"><b>⏳ Countdown</b><button type="button" class="se-fertig" data-a="ctfertig">Fertig</button></div>' +
      '<input type="text" class="se-uf fo-feld" maxlength="30" placeholder="z. B. Silvester! 🎆">' +
      '<label class="se-ctl">Wann?<input type="datetime-local" class="se-ct fo-feld"></label>' +
      '<p class="se-uhin">Wer „🔔 Erinner mi“ drückt, kriagt a Nachricht, wenn\'s so weit isch.</p>' +
      (i != null ? '<button type="button" class="se-uweg" data-a="iaweg">✕ Countdown weg</button>' : ''), 'se-pia');
    pn._d = d; pn._i = i; pn.querySelector('.se-uf').value = d.titel || ''; pn.querySelector('.se-ct').value = lokal(d.ziel);
  }
  function iaFertig(k) {
    var pn = $('.se-panel'), d = pn._d, p = seite();
    if (k === 'regler') d.frage = pn.querySelector('.se-uf').value.trim().slice(0, 50);
    if (k === 'count') {
      d.titel = pn.querySelector('.se-uf').value.trim().slice(0, 30) || 'Countdown';
      var z = new Date(pn.querySelector('.se-ct').value).getTime();
      if (!isFinite(z) || z < Date.now() + 60000) { pn.querySelector('.se-uhin').textContent = 'Nimm a Zeit in da Zukunft.'; return; }
      d.ziel = z;
    }
    if (pn._i == null) p.deko.push(d);
    tap(); panelZua(); male(); daumen();
  }
  function iaNeu(k) {
    if (k === 'regler') { tap(); reglerPanel(); return; }
    if (k === 'gif') { tap(); gifPanel(); return; }
    if (k === 'count') { tap(); countPanel(); return; }
    if (k === 'sprach') {
      tap();
      panel('<div class="se-pkopf"><b>🎙️ Sprachnachricht</b><button type="button" class="se-fertig" data-a="pzua">Zu</button></div>' +
        '<p class="se-uhin">Antippa, schwätza, nomol antippa. Höchstens 30 Sekunda. Wer\'s aschaut, tippt drauf und hört\'s.</p>' +
        '<button type="button" class="se-rec" data-a="rec" data-ziel="stick"><b>●</b><span>Aufnehma</span></button><p class="se-recst"></p>', 'se-pia');
      return;
    }
    if (k === 'ort' && window.Ort) {
      tap(); panelZua();
      Ort.waehl(function (o) {
        var p = seite(); if (!p || !o) return;
        p.deko.push({ typ: 'ia', k: 'ort', name: o.name, lat: o.lat, lon: o.lon, x: .5, y: .26, s: 1, r: -.04, st: 0 });
        male(); daumen();
      }, {});
    }
  }
  // frisch aufgnommne Sprachnachrichtn spuin direkt vom Handy (ohne Netz), sonst übern Server
  var tonBlob = {};
  function tonQuelle(d) { return tonBlob[d.ton] || 't:' + d.ton; }
  function iaTipp(i, e) {
    var p = seite(), d = p.deko[i]; if (!d) return;
    if (d.k === 'ort') { d.st = ((d.st || 0) + 1) % 6; tap(); male(); return; }
    if (d.k === 'regler') { reglerPanel(i); return; }
    if (d.k === 'count') { countPanel(i); return; }
    if (d.k === 'sprach' && window.TonAuf) {
      // Steffen, 29.12.2026: vorn (▶) antippn = vorhörn, auf da Spur antippn = anderer Stil
      var hit = e && document.elementFromPoint(e.clientX, e.clientY), vorn = hit && hit.closest && hit.closest('.ia-sp-p');
      if (!vorn && hit && hit.closest && hit.closest('.ia-sp')) { d.st = ((d.st || 0) + 1) % 6; tap(); male(); return; }
      var q = tonQuelle(d);
      if (TonAuf.spielt() === q) { TonAuf.stopp(); male(); return; }
      TonAuf.spui(q, { ende: function () { male(); } }); male();
    }
  }
  function teiln() {
    var k = $('.se-teil'), st = $('.se-stat'); if (k.disabled) return;
    k.disabled = true; st.textContent = 'Mach fertig …';
    // Wachhund: nach 90 s wieder freigebn, nia ewig hänga (Steffen, 28.12.2026: „bleib hier hängen und kann ned teiln“)
    var mitVid = seitn.some(function (p) { return p.video; });
    var fertig = false, wh = setTimeout(function () { if (!fertig) { k.disabled = false; st.textContent = 'Hot z\'lang dauert. Tipp nomol auf Teila.'; } }, mitVid ? 300000 : 90000);
    seitn.forEach(function (p) { p.ueber = null; });
    var aus = [], text = $('.se-cap').value.trim();
    var wart = [].concat.apply([], seitn.map(function (p) { return p.deko.filter(function (d) { return d.typ === 'kopf' || (d.typ === 'pb' && d.u); }).map(function (d) { var im = d.typ === 'pb' ? pimg(d.u) : kimg(d.t); return im.complete ? null : new Promise(function (ok) { im.onload = im.onerror = ok; }); }); })).filter(Boolean);
    var schrift = document.fonts && document.fonts.load ? document.fonts.load('900 20px Nunito') : Promise.resolve();
    Promise.all(wart.concat([schrift])).then(function () {
      (function nxt(i) {
        if (i >= seitn.length) {
          schick(aus, text, function (t) { st.textContent = t; }).then(function (r) {
            fertig = true; clearTimeout(wh);
            if (r === true) { st.textContent = ''; k.disabled = false; zua(); return; }
            k.disabled = false; st.textContent = r || 'Hot ned klappt.';
          });
          return;
        }
        var p = seitn[i];
        render(p, i).then(function (b) {
          if (b) {
            var s = { bild: b };
            if (p.umf) { s.frage = p.umf.frage; s.opt = p.umf.opt; s.upos = p.umf.x.toFixed(3) + ',' + p.umf.y.toFixed(3); }
            var mk = markiert(p); if (mk.length) s.mit = mk;
            var ia = p.deko.filter(function (d) { return d.typ === 'ia'; }).map(function (d) { var o = {}; for (var q in d) if (q !== 'typ') o[q] = d[q]; o.r = winkl(o.r); return o; });
            if (ia.length) s.stick = ia;
            if (p.ton && !p.video) s.ton = p.ton;
            if (p.video) { s.vid = p.video; if (p.ueber) s.ueber = p.ueber; }
            aus.push(s);
          }
          nxt(i + 1);
        });
      })(0);
    });
  }
  return { oeffnen: oeffnen, zua: zua, test: { seitn: function () { return seitn; } } };
})();
