/* Ton für Gschichtn (Steffen, 29.12.2026: „Musik und Tonaufnahmen für Stories … vor allem de Aufnahmen vo de Spieler“,
   Sprachnachricht „ned nur ois Antwort, sondern aa ois Sticker auf a Gschicht“).
   TonAuf.start({tick})  → Promise<Aufnahm-Steuerung> { stopp() → Promise<{blob, mime, dauer}>, weg() }   (höchstens 30 s)
   TonAuf.hoch(aufnahm)  → Promise<id>   (POST /api/ton, nur Familiennama)
   TonAuf.spui(src, {loop, ende, vol}) / TonAuf.stopp() / TonAuf.frei()   Oa <audio> für olles: geht aa auf lautlos,
   nach'm erstn Tipp (frei()) derf's am iPhone aa ohne Tipp weiderspuin.
   Echte Stimmen vo da Familie, nix nachgmacht (KI-Stimmen san tabu). */
/* Hossingen: übernommen aus Loidl Park. Gräusch liegen in bild/sfx/, „Musi“ sind die Stimmungs-Töne (bild/sfx/amb_*.mp3). */
var TonAuf = (function () {
  var MAX = 30;
  function ichNam() { return window.hsIch ? String(hsIch() || '').trim() : ''; }
  function mime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var l = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < l.length; i++) if (MediaRecorder.isTypeSupported(l[i])) return l[i];
    return '';
  }
  function kann() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  function mikAus() { try { return localStorage.getItem('hossingen-mik-aus') === '1'; } catch (e) { return false; } }
  function sfxMik(an) { try { if (window.Sfx && Sfx.mik) Sfx.mik(an); } catch (e) {} }

  function start(opt) {
    opt = opt || {};
    if (!kann()) return Promise.reject(new Error('Des Handy kann do leider ned aufnehma.'));
    if (mikAus()) return Promise.reject(new Error('🎙️ S Mikrofon isch aus. Eischalta: dei Kopf oba rechts → Mikrofon.'));
    stopp();
    sfxMik(true);   // iOS: Audio-Sitzung auf play-and-record, sonst InvalidStateError
    return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (stream) {
      var m = mime(), mr;
      try { mr = new MediaRecorder(stream, m ? { mimeType: m, audioBitsPerSecond: 48000 } : undefined); } catch (e) { mr = new MediaRecorder(stream); }
      var teile = [], t0 = Date.now(), weg = false, uhr, fertig, stopT = 0;
      var p = new Promise(function (ok) { fertig = ok; });
      mr.ondataavailable = function (e) { if (e.data && e.data.size) teile.push(e.data); };
      mr.onstop = function () {
        clearInterval(uhr); stream.getTracks().forEach(function (t) { t.stop(); }); sfxMik(false);
        var mt = (mr.mimeType || m || 'audio/mp4').split(';')[0];
        fertig(weg ? null : { blob: new Blob(teile, { type: mt }), mime: mt, dauer: (Date.now() - t0) / 1000 });
      };
      mr.start(250);
      function stop(sofort) { if (stopT) return p; clearInterval(uhr); stopT = setTimeout(function () { try { if (mr.state !== 'inactive') mr.stop(); } catch (e) {} }, sofort ? 0 : 400); return p; }   // 0,4 s Nachlauf, sonst fehlt's Wortende
      uhr = setInterval(function () { var s = (Date.now() - t0) / 1000; if (opt.tick) opt.tick(s, MAX); if (s >= MAX) stop(true); }, 200);
      return { stopp: function () { return stop(); }, weg: function () { weg = true; return stop(true); } };
    }, function (e) {
      sfxMik(false);
      throw new Error(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'Ohne Mikrofon goht\'s ned. Erlaub\'s: Einstellungen → Apps → Safari → Mikrofon.' : 'S Mikrofon goht grad ned' + (e && e.name ? ' (' + e.name + ')' : '') + '. Probier\'s glei nomol.');
    });
  }
  function hoch(a) {
    if (!a || !a.blob) return Promise.reject(new Error('Do isch nix aufgnomma.'));
    if (a.dauer < .7) return Promise.reject(new Error('Z\'kurz. Sag a bissle meh.'));
    if (a.blob.size > 300 * 1024) return Promise.reject(new Error('Z\'lang. Höchstens ca. 30 Sekunda.'));
    return new Promise(function (ok, nein) { var f = new FileReader(); f.onload = function () { ok(String(f.result).replace(/^data:[^,]*,/, '')); }; f.onerror = nein; f.readAsDataURL(a.blob); })
      .then(function (b64) {
        return fetch('/api/ton', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: ichNam(), dev: window.Foto ? Foto.geraet() : '', mime: a.mime, daten: b64 }) });
      })
      .then(function (r) { return r.json(); }, function () { throw new Error('Koi Netz.'); })
      .then(function (j) { if (!j || !j.id) throw new Error((j && j.error) || 'Hot ned klappt.'); return j.id; });
  }

  // ---- Abspuin
  var au = null, jetzt = '', ende = null, stille = null;
  function el() {
    if (!au) {
      au = new Audio(); au.preload = 'auto';
      au.addEventListener('ended', function () { if (au.loop) return; var c = ende; jetzt = ''; ende = null; if (c) c(); });
      au.addEventListener('error', function () { var c = ende; jetzt = ''; ende = null; if (c) c(true); });
    }
    return au;
  }
  // a kurze stille WAV, damit des <audio> beim erstn Tipp freigschoitn is (iPhone)
  function stilleUrl() {
    if (stille) return stille;
    var n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = function (o, t) { for (var i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    for (var i = 0; i < n; i++) b[44 + i] = 128;
    stille = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    return stille;
  }
  var freiDa = false;
  function frei() {
    if (freiDa) return; freiDa = true;
    var a = el(); if (jetzt) return;
    try { a.src = stilleUrl(); var p = a.play(); if (p && p.catch) p.catch(function () { freiDa = false; }); } catch (e) { freiDa = false; }
  }
  function url(t) {
    if (!t) return '';
    if (/^blob:/.test(t)) return t;
    if (/^t:\d+$/.test(t)) return '/api/ton?id=' + t.slice(2);
    if (/^\d+$/.test(String(t))) return '/api/ton?id=' + t;
    var m = /^musik\/([a-z]+)$/.exec(t); if (m) return 'bild/sfx/amb_' + m[1] + '.mp3';
    return /^sfx\//.test(t) ? 'bild/' + t + '.mp3' : '';
  }
  function spui(t, opt) {
    opt = opt || {};
    var a = el(), u = url(t); if (!u) return null;
    var c = ende; ende = null; if (c && jetzt) c(true);
    jetzt = t; ende = opt.ende || null;
    a.loop = !!opt.loop; a.volume = opt.vol == null ? 1 : opt.vol;
    if (a.getAttribute('src') !== u) a.src = u;
    try { a.currentTime = 0; } catch (e) {}
    var p = a.play(); if (p && p.catch) p.catch(function () { if (jetzt === t) { jetzt = ''; var c2 = ende; ende = null; if (c2) c2(true); } });
    return a;
  }
  function stopp() { if (!au) return; var c = ende; ende = null; jetzt = ''; try { au.pause(); } catch (e) {} if (c) c(true); }
  return { start: start, hoch: hoch, kann: kann, spui: spui, stopp: stopp, frei: frei, url: url, stille: stilleUrl,
    spielt: function () { return jetzt; }, el: function () { return el(); }, MAX: MAX };
})();
