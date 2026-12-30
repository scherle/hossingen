/* 🎆 Silvester live in Hossingen (31.12.2026 0:00 bis 1.1.2027 23:59 deutscher Zeit, danach verschwindet alles von selbst)
   - Countdown-Karte oben auf der Startseite (index.html: <div id="silvSlot"> mit Silv.html()), ab 1.1. „A guats Neus 2027!“ mit „Erschter im neia Johr“
   - um 0:00 auf allen offenen Handys gleichzeitig Vollbild-Feuerwerk (Uhr mit Server abgeglichen: GET /api/silvester → jetzt)
   - „📸 A guats Neus wünscha“: festliches Bild (1080×1920) als eigene Gschicht oder zum Teilen
   Testen: ?silvester=test (Uhr startet 31.12. 23:59:45), ?silvester=test&svt=2027-01-01T00:20:00%2B01:00 (beliebige Startzeit)
   Braucht aus index.html: window.HS (Name, Ton, api, sfx, Spiel öffnen …), window.Foto, window.Frag, window.Lag */
(function () {
  const NEU = Date.UTC(2026, 11, 31, 23), AB = Date.UTC(2026, 11, 30, 23), BIS = Date.UTC(2027, 0, 1, 23), FW_BIS = NEU + 3600e3;
  const q = new URLSearchParams(location.search), TEST = q.get('silvester') === 'test';
  let off = 0, syncT = 0, liste = null, listeT = 0, fwGesehen = false, cdZu = false, fwEl = null, phase = '';
  if (TEST) { const t = Date.parse(q.get('svt') || ''); off = (isNaN(t) ? NEU - 15000 : t) - Date.now(); }
  try { if (!TEST && localStorage.getItem('hossingen-silv-fw') === '2027') fwGesehen = true; } catch (e) {}
  const jetzt = () => Date.now() + off;
  const aktiv = () => { const t = jetzt(); return TEST || (t >= AB && t < BIS); };
  const H = () => window.HS || {};
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const zz = n => String(n).padStart(2, '0');
  const uhr = ms => new Date(ms).toLocaleTimeString('de-DE', {timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', second: '2-digit'});

  /* ---------- Server-Uhr: alle Handys zünden gleichzeitig ---------- */
  async function abgleich() { // bis zu 3 Messungen, die mit der kürzesten Laufzeit zählt
    if (TEST || !H().apiOk || !H().apiOk()) return; syncT = Date.now(); let best = null;
    for (let i = 0; i < 3; i++) {
      try { const t0 = Date.now(), r = await fetch('/api/silvester?t=' + t0, {cache: 'no-store'}), d = r.ok ? await r.json() : null, t1 = Date.now(); if (!d) break;
        if (typeof d.jetzt === 'number' && (!best || t1 - t0 < best.rtt)) best = {rtt: t1 - t0, off: d.jetzt - (t0 + t1) / 2};
        if (i === 0 && Array.isArray(d.liste)) { liste = d.liste; listeT = Date.now(); karteNeu(); } } catch (e) { break; }
      if (best && best.rtt < 150) break; await new Promise(ok => setTimeout(ok, 400));
    }
    if (best && best.rtt < 5000) off = best.off;
  }
  async function listeLaden() {
    if (TEST) { liste = liste || []; return; } if (!H().apiOk || !H().apiOk()) return; listeT = Date.now();
    try { const r = await fetch('/api/silvester', {cache: 'no-store'}); if (!r.ok) return; const d = await r.json(); if (Array.isArray(d.liste)) { liste = d.liste; karteNeu(); } } catch (e) {}
  }

  /* ---------- Karte auf der Startseite ---------- */
  function rest() { const s = Math.max(0, Math.ceil((NEU - jetzt()) / 1000)); return s; }
  function uhrTxt(s) { return `${zz(Math.floor(s / 3600))}:${zz(Math.floor(s % 3600 / 60))}:${zz(s % 60)}`; }
  function phaseJetzt() { const t = jetzt(); return t >= NEU ? 'neu' : NEU - t <= 60000 ? 'letzt' : 'vor'; }
  function zeile(x, i) {
    const ich = H().geraetId ? H().geraetId().slice(-8) : '', du = x.g === ich, sp = x.titel && x.titel !== x.spiel ? x.titel : (H().spielName ? H().spielName(x.spiel) : x.spiel);
    return `<li class="sv-z${du ? ' ich' : ''}"><span class="sv-m">${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'}</span><span class="sv-av">${H().pbKopf ? H().pbKopf(x.name || '?', x.g) : esc((x.name || '?')[0])}</span>`
      + `<span class="sv-n"><b>${du ? 'Du' : esc(x.name)}</b><small>${esc(sp)}</small></span><span class="sv-t">${uhr(x.zeit)}</span></li>`;
  }
  function html() {
    if (!aktiv()) return ''; phase = phaseJetzt();
    const kn = `<div class="sv-kn"><button type="button" class="sv-b sv-spiel">🚀 Feuerwerk-Spiel</button><button type="button" class="sv-b sv-wunsch">📸 A guats Neus wünscha</button></div>`;
    if (phase === 'vor') return `<div class="sv-k"><div class="sv-kopf">🎆 Silvester in Hossingen</div><div class="sv-uhr">No <b class="sv-zeit">${uhrTxt(rest())}</b> bis 2027</div>${kn}</div>`;
    if (phase === 'letzt') return `<div class="sv-k sv-letzt"><div class="sv-kopf">🎆 Glei isch 2027!</div><div class="sv-gross sv-zeit">${rest()}</div>${kn}</div>`;
    if (!liste && Date.now() - listeT > 5000) listeLaden();
    const l = liste || [];
    return `<div class="sv-k sv-neu"><div class="sv-kopf">🎉 A guats Neus 2027!</div><p class="sv-unter">🏅 Erschter im neia Johr</p>`
      + (l.length ? `<ol class="sv-liste">${l.map(zeile).join('')}</ol>` : `<p class="sv-leer">${liste ? 'No koiner! Spiel a Runde und sei dr Erschte im Johr 2027.' : 'Lädt …'}</p>`)
      + `<div class="sv-kn"><button type="button" class="sv-b sv-wunsch">📸 A guats Neus wünscha</button><button type="button" class="sv-b sv-spiel">🚀 Feuerwerk-Spiel</button></div>`
      + `<button type="button" class="sv-nomol">🎆 Feuerwerk nomol aschaua</button></div>`;
  }
  function karteNeu() { const s = document.getElementById('silvSlot'); if (s) s.innerHTML = html(); }
  function karteTick() {
    const s = document.getElementById('silvSlot'); if (!s) return;
    if (!aktiv()) { if (s.innerHTML) s.innerHTML = ''; return; }
    if (!s.innerHTML || phaseJetzt() !== phase) return karteNeu();
    const z = s.querySelector('.sv-zeit'); if (z) { const t = phase === 'letzt' ? String(rest()) : uhrTxt(rest()); if (z.textContent !== t) z.textContent = t; }
    if (phase === 'neu' && Date.now() - listeT > 30000 && !document.hidden) listeLaden();
  }

  /* ---------- Vollbild: Countdown 10 … 1, dann Feuerwerk ---------- */
  const FARBEN = ['#f2c14e', '#ffdf7a', '#ff5a4e', '#ff8fd0', '#59d0ff', '#7dff8a', '#ffffff', '#c58bff'];
  let cv, cx, W = 0, Hh = 0, dpr = 1, raketen = [], funken = [], t0 = 0, naechste = 0, raf = 0, fwModus = '';
  function vollAuf(modus) {
    if (!fwEl) {
      fwEl = document.createElement('div'); fwEl.id = 'svFw'; fwEl.hidden = true;
      fwEl.innerHTML = '<canvas></canvas><button type="button" class="sv-zu" aria-label="Schließen">✕</button><div class="sv-mitte"><div class="sv-cd" aria-live="assertive"></div><h2 class="sv-gruss"></h2><button type="button" class="sv-b sv-wunsch sv-fwwunsch">📸 A guats Neus wünscha</button><small class="sv-hinweis">Antippa schließt</small></div>';
      document.body.append(fwEl); cv = fwEl.querySelector('canvas'); cx = cv.getContext('2d');
      fwEl.addEventListener('click', e => { if (e.target.closest('.sv-wunsch')) return; vollZu(); });
      let y0 = null; fwEl.addEventListener('touchstart', e => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, {passive: true});
      fwEl.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 110) vollZu(); y0 = null; });
      addEventListener('resize', groesse);
    }
    fwModus = modus; fwEl.className = modus === 'cd' ? 'sv-cdmodus' : 'sv-fwmodus'; fwEl.hidden = false; groesse();
    fwEl.querySelector('.sv-gruss').innerHTML = modus === 'cd' ? 'Glei isch 2027 …' : 'A guats Neus 2027,<br>Hossingen!';
    fwEl.querySelector('.sv-cd').textContent = modus === 'cd' ? String(Math.max(1, rest())) : '';
    if (modus === 'fw') { raketen = []; funken = []; t0 = performance.now(); naechste = 0; for (let i = 0; i < 4; i++) rakete(true); ton('feuerwerk_gross', .9); try { navigator.vibrate?.([80, 60, 120]); } catch (e) {} }
    if (!raf) raf = requestAnimationFrame(malen);
  }
  function vollZu() {
    if (!fwEl || fwEl.hidden) return; if (fwModus === 'cd') cdZu = true; fwEl.hidden = true; cancelAnimationFrame(raf); raf = 0; raketen = []; funken = [];
  }
  function groesse() { if (!cv) return; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; Hh = innerHeight; cv.width = W * dpr; cv.height = Hh * dpr; cv.style.width = W + 'px'; cv.style.height = Hh + 'px'; }
  function ton(n, v) { try { const h = H(); if (h.ton && h.sfx) h.sfx(n, v); } catch (e) {} }
  function rakete(sofort) {
    const x = W * (.12 + Math.random() * .76), ziel = Hh * (.12 + Math.random() * .38);
    raketen.push({x, y: sofort ? Hh * (.45 + Math.random() * .2) : Hh + 10, vx: (Math.random() - .5) * 60, vy: -(Math.sqrt(2 * 380 * Math.max(40, (sofort ? Hh * .5 : Hh) - ziel))), ziel, f: FARBEN[Math.random() * FARBEN.length | 0], gross: Math.random() < .25});
    if (!sofort && Math.random() < .5) ton('rakete_start', .35);
  }
  function knall(r) {
    const n = Math.min(r.gross ? 140 : 90, 1400 - funken.length), f2 = Math.random() < .4 ? FARBEN[Math.random() * FARBEN.length | 0] : r.f;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (r.gross ? 170 : 120) * (.35 + Math.random() * .75);
      funken.push({x: r.x, y: r.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 1, ab: .45 + Math.random() * .5, f: i % 3 ? r.f : f2, g: 1.6 + Math.random() * 1.6}); }
    ton(r.gross ? 'feuerwerk_gross' : 'feuerwerk_knall', r.gross ? .85 : .6);
  }
  let tAlt = 0;
  function malen(t) {
    raf = requestAnimationFrame(malen); const dt = Math.min(.05, tAlt ? (t - tAlt) / 1000 : .016); tAlt = t;
    if (fwModus === 'cd') { const s = rest(), el = fwEl.querySelector('.sv-cd'); if (s <= 0) { fwStart(); return; } if (el.textContent !== String(s)) { el.textContent = s; el.classList.remove('puls'); void el.offsetWidth; el.classList.add('puls'); ton('kirchenglocke', s <= 3 ? .5 : .25); } }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = 'rgba(6,14,34,.22)'; cx.fillRect(0, 0, W, Hh);
    if (fwModus !== 'fw') return;
    const lauf = (t - t0) / 1000;
    if (lauf < 18 && t > naechste) { rakete(false); if (Math.random() < .3) rakete(false); naechste = t + 260 + Math.random() * 420; }
    if (lauf > 21) { vollZu(); return; }
    cx.globalCompositeOperation = 'lighter';
    for (let i = raketen.length - 1; i >= 0; i--) { const r = raketen[i]; r.vy += 380 * dt; r.x += r.vx * dt; r.y += r.vy * dt;
      cx.fillStyle = '#ffe9b0'; cx.fillRect(r.x - 1.5, r.y - 1.5, 3, 5);
      if (r.vy >= -30 || r.y <= r.ziel) { knall(r); raketen.splice(i, 1); } }
    for (let i = funken.length - 1; i >= 0; i--) { const p = funken[i]; p.vy += 60 * p.g * dt; p.vx *= .985; p.vy *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt * p.ab;
      if (p.l <= 0) { funken.splice(i, 1); continue; } cx.globalAlpha = Math.min(1, p.l * 1.4); cx.fillStyle = p.f; cx.fillRect(p.x - 1.6, p.y - 1.6, 3.2, 3.2); }
    cx.globalAlpha = 1;
  }
  function fwStart() {
    fwGesehen = true; if (!TEST) try { localStorage.setItem('hossingen-silv-fw', '2027'); } catch (e) {}
    vollAuf('fw'); karteNeu();
  }

  /* ---------- Uhr: prüft, wann Countdown und Feuerwerk dran sind ---------- */
  function tick() {
    const t = jetzt(), r = NEU - t;
    karteTick();
    if (aktiv()) {
      if (!TEST && H().apiOk && (r > 0 && r < 200000 && Date.now() - syncT > 90000)) abgleich(); // kurz vor Mitternacht nochmal abgleichen
      if (r > 0 && r < 70000 && H().sfxLade) ['feuerwerk_gross', 'feuerwerk_knall', 'rakete_start', 'kirchenglocke'].forEach(n => { try { H().sfxLade(n); } catch (e) {} });
      if (!document.hidden && !fwGesehen) {
        if (r > 0 && r <= 10500 && !cdZu && (!fwEl || fwEl.hidden)) vollAuf('cd');
        else if (r <= 0 && t < FW_BIS && (!fwEl || fwEl.hidden || fwModus === 'cd')) fwStart();
      }
    }
    setTimeout(tick, r > 0 && r < 15000 ? 100 : 500);
  }

  /* ---------- 📸 A guats Neus wünscha: Bild 1080×1920 ---------- */
  function ladeBild(u) { return new Promise(ok => { if (!u) return ok(null); const i = new Image(); const z = setTimeout(() => ok(null), 3000); i.onload = () => { clearTimeout(z); ok(i); }; i.onerror = () => { clearTimeout(z); ok(null); }; i.src = u; }); }
  async function bild() {
    const name = (H().name || '').trim(), u = name && window.pbUrl ? window.pbUrl(name) : '', pb = await ladeBild(u), FN = "'Grenze Gotisch', Georgia, serif";
    try { await document.fonts?.load?.(`120px 'Grenze Gotisch'`); } catch (e) {}
    const W = 1080, H2 = 1920, c = document.createElement('canvas'); c.width = W; c.height = H2; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H2); g.addColorStop(0, '#050d24'); g.addColorStop(.55, '#16295a'); g.addColorStop(1, '#3a2350'); x.fillStyle = g; x.fillRect(0, 0, W, H2);
    let s = 7; const zf = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; // fester Zufall: jedes Bild gleich schön
    for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(255,245,220,${.2 + zf() * .6})`; x.beginPath(); x.arc(zf() * W, zf() * H2 * .7, 1.5 + zf() * 3, 0, 6.3); x.fill(); }
    x.globalCompositeOperation = 'lighter';
    [[230, 330, 210, '#f2c14e'], [850, 260, 180, '#ff5a4e'], [560, 520, 150, '#59d0ff'], [170, 760, 130, '#7dff8a'], [900, 720, 150, '#ff8fd0'], [560, 180, 110, '#ffffff']].forEach(([cx0, cy0, rr, f]) => {
      for (let k = 0; k < 64; k++) { const a = k / 64 * 6.283, l = rr * (.75 + zf() * .3);
        for (let j = 1; j <= 7; j++) { const d = l * j / 7; x.globalAlpha = .25 + j / 9; x.fillStyle = f; x.beginPath(); x.arc(cx0 + Math.cos(a) * d, cy0 + Math.sin(a) * d + j * j * .9, j === 7 ? 5 : 3, 0, 6.3); x.fill(); } } });
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    // Dorf-Silhouette mit Kirchturm
    x.fillStyle = '#050a18'; x.beginPath(); x.moveTo(0, H2); x.lineTo(0, 1690);
    [[0, 1690], [90, 1650], [160, 1690], [230, 1640], [320, 1680], [400, 1620], [430, 1620], [430, 1470], [470, 1380], [510, 1470], [510, 1620], [600, 1660], [690, 1610], [780, 1665], [870, 1630], [960, 1675], [1080, 1640]].forEach(([a, b]) => x.lineTo(a, b));
    x.lineTo(W, H2); x.closePath(); x.fill();
    x.fillStyle = '#f2c14e'; [[110, 1700], [255, 1690], [345, 1715], [620, 1705], [720, 1680], [890, 1690], [455, 1520]].forEach(([a, b]) => x.fillRect(a, b, 22, 26));
    const txt = (t, py, size, fill, font = FN, w = '') => { x.textAlign = 'center'; x.font = `${w}${size}px ${font}`; while (x.measureText(t).width > W - 120 && size > 24) { size -= 2; x.font = `${w}${size}px ${font}`; } x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 18; x.fillStyle = fill; x.fillText(t, W / 2, py); x.shadowBlur = 0; };
    txt('A guats Neus', 900, 150, '#f2c14e'); txt('2027', 1130, 260, '#ffdf7a'); txt('aus Hossingen', 1240, 84, '#fff6e2');
    let ny = 1400;
    if (pb) { const R = 95, mx = W / 2, my = 1385; x.save(); x.beginPath(); x.arc(mx, my, R, 0, 6.3); x.clip(); const k = Math.max(2 * R / pb.width, 2 * R / pb.height); x.drawImage(pb, mx - pb.width * k / 2, my - pb.height * k / 2, pb.width * k, pb.height * k); x.restore();
      x.lineWidth = 10; x.strokeStyle = '#f2c14e'; x.beginPath(); x.arc(mx, my, R, 0, 6.3); x.stroke(); ny = 1555; }
    if (name) txt('wünscht ' + name, ny, 76, '#ffffff', 'Nunito, sans-serif', '800 ');
    txt('hossingen.com', H2 - 70, 50, '#fff6e2', 'Nunito, sans-serif', '700 ');
    return new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', .9));
  }
  let wuEl = null, wuBlob = null;
  async function wunsch() {
    try { H().initAudio && H().initAudio(); } catch (e) {}
    if (!wuEl) { wuEl = document.createElement('div'); wuEl.id = 'svWu'; wuEl.hidden = true;
      wuEl.innerHTML = '<div class="sv-wbox"><button type="button" class="sv-zu" aria-label="Schließen">✕</button><h3>📸 A guats Neus wünscha</h3><div class="sv-wbild">Lädt …</div><div class="sv-wkn"><button type="button" class="sv-b sv-post">📸 Als Gschicht posta</button><button type="button" class="sv-b sv-teil">📤 Teila</button></div></div>';
      document.body.append(wuEl);
      wuEl.addEventListener('click', e => { if (e.target === wuEl || e.target.closest('.sv-zu')) return wuZu(); if (e.target.closest('.sv-post')) return posten(e.target.closest('.sv-post')); if (e.target.closest('.sv-teil')) return teilen(e.target.closest('.sv-teil')); });
      let y0 = null; wuEl.addEventListener('touchstart', e => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, {passive: true});
      wuEl.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 110 && !e.target.closest('button')) wuZu(); y0 = null; }); }
    if (fwEl && !fwEl.hidden) vollZu();
    const post = wuEl.querySelector('.sv-post'); post.hidden = !(H().apiOk && H().apiOk() && window.Foto); post.disabled = false; post.textContent = '📸 Als Gschicht posta';
    wuEl.querySelector('.sv-wbild').textContent = 'Lädt …'; wuEl.hidden = false;
    wuBlob = await bild(); const u = URL.createObjectURL(wuBlob); wuEl.querySelector('.sv-wbild').innerHTML = `<img src="${u}" alt="A guats Neus 2027 aus Hossingen">`;
  }
  function wuZu() { if (wuEl) wuEl.hidden = true; }
  async function posten(btn) {
    if (btn.disabled || !wuBlob) return; const name = H().name; if (!name) { H().pop && H().pop('Erst an Nama eingeba, dann kannsch posta'); return; }
    const ok = window.Frag ? await Frag.ja('A guats Neus als Gschicht posta?', {klein: 'Alle im Dorf sehet des Bild in deiner Gschicht.', ja: 'Posta', na: 'Lieber ned'}) : true; if (!ok) return;
    btn.disabled = true; btn.textContent = 'Lädt hoch …';
    try { const b = await Foto.klein(new File([wuBlob], 'hossingen-2027.jpg', {type: 'image/jpeg'})), r = await Foto.schick('lag', b, {text: 'A guats Neus 2027! 🎆'});
      if (!r || !r.ok) throw new Error(r && r.error || 'Hot ned klappt.');
      btn.textContent = '✅ Isch in deiner Gschicht!'; if (window.Lag) Lag.laden().then(() => Lag.leiste()).catch(() => {}); }
    catch (e) { btn.disabled = false; btn.textContent = '📸 Als Gschicht posta'; H().pop && H().pop(e.message || 'Hot ned klappt. Bisch online?'); }
  }
  async function teilen(btn) {
    if (!wuBlob) return; const f = new File([wuBlob], 'hossingen-2027.jpg', {type: 'image/jpeg'}), text = 'A guats Neus 2027 aus Hossingen! 🎆 👉 https://hossingen.com';
    try { if (navigator.canShare?.({files: [f]})) await navigator.share({files: [f], text}); else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); } } catch (e) {}
  }

  /* ---------- Knöpfe ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('.sv-b, .sv-nomol'); if (!b || b.closest('#svWu')) return;
    if (b.classList.contains('sv-wunsch')) { e.stopPropagation(); wunsch(); return; }
    if (b.classList.contains('sv-spiel')) { try { H().initAudio && H().initAudio(); } catch (x) {} H().spiel && H().spiel('silvester'); return; }
    if (b.classList.contains('sv-nomol')) { try { H().initAudio && H().initAudio(); } catch (x) {} vollAuf('fw'); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && aktiv() && !TEST && Date.now() - syncT > 60000) abgleich(); });

  const st = document.createElement('style');
  st.textContent = `
#silvSlot:empty{display:none}
.sv-k{position:relative;margin:0 0 12px;padding:12px 14px 12px;border:2.5px solid #2c2418;border-radius:18px;box-shadow:0 3px 0 #2c2418;color:#fff6e2;text-align:center;overflow:hidden;
  background:radial-gradient(circle at 15% 20%,rgba(242,193,78,.35) 0 2px,transparent 3px),radial-gradient(circle at 80% 30%,rgba(255,255,255,.5) 0 1.5px,transparent 2.5px),radial-gradient(circle at 60% 12%,rgba(255,223,122,.5) 0 1.5px,transparent 2.5px),linear-gradient(160deg,#0b1a3d,#1d3270 70%,#3a2a5c)}
.sv-kopf{font:400 clamp(24px,7.2vw,30px)/1.1 'Grenze Gotisch',Georgia,serif;color:#f2c14e;text-shadow:0 2px 0 #0006;margin:0 0 4px}
.sv-uhr{font:400 clamp(20px,6vw,25px)/1.25 'Grenze Gotisch',Georgia,serif}.sv-uhr b{font:800 clamp(24px,7.6vw,32px)/1.1 Nunito,sans-serif;color:#ffdf7a;font-variant-numeric:tabular-nums;letter-spacing:.5px;display:inline-block;min-width:5.2em}
.sv-gross{font:900 74px/1 Nunito,sans-serif;color:#ffdf7a;text-shadow:0 0 18px #f2c14e88;font-variant-numeric:tabular-nums;margin:2px 0 4px}
.sv-kn{display:flex;gap:8px;margin-top:10px}.sv-kn .sv-b{flex:1 1 0;min-width:0}
.sv-b{padding:9px 8px;border:2.5px solid #2c2418;border-radius:13px;background:#f2c14e;color:#2c2418;font:800 14px/1.15 Nunito,sans-serif;box-shadow:0 3px 0 #2c2418;cursor:pointer}
.sv-b:active{transform:translateY(2px);box-shadow:0 1px 0 #2c2418}.sv-b.sv-wunsch{background:#fff6e2}
.sv-unter{margin:0 0 6px;font:800 14px/1.2 Nunito,sans-serif;color:#ffdf7a}.sv-leer{margin:4px 0 0;font:700 14px/1.35 Nunito,sans-serif}
.sv-liste{list-style:none;margin:0;padding:0;text-align:left}.sv-z{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:10px}.sv-z+.sv-z{border-top:1px solid #ffffff22}.sv-z.ich{background:#f2c14e33}
.sv-m{flex:0 0 26px;text-align:center;font:800 15px Nunito,sans-serif}.sv-av{flex:0 0 30px;height:30px;border-radius:50%;background:#fff6e2;color:#2c2418;display:grid;place-items:center;font:800 14px Nunito,sans-serif;overflow:hidden}.sv-av img{width:100%;height:100%;object-fit:cover}
.sv-n{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;font:14px/1.2 Nunito,sans-serif}.sv-n b,.sv-n small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sv-n small{opacity:.8;font-size:12px}
.sv-t{flex:0 0 auto;font:800 13px Nunito,sans-serif;color:#ffdf7a;font-variant-numeric:tabular-nums}
.sv-nomol{margin-top:8px;background:none;border:0;color:#fff6e2;font:700 13px Nunito,sans-serif;text-decoration:underline;cursor:pointer}
#svFw{position:fixed;inset:0;z-index:9900;background:#060e22;touch-action:none;user-select:none}#svFw canvas{position:absolute;inset:0;display:block}
#svFw .sv-zu,#svWu .sv-zu{position:absolute;top:calc(10px + env(safe-area-inset-top));right:12px;width:42px;height:42px;border-radius:50%;border:2px solid #fff6e2;background:#0008;color:#fff;font:800 20px Nunito,sans-serif;z-index:2;cursor:pointer}
#svFw .sv-mitte{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;pointer-events:none}
#svFw .sv-mitte .sv-b{pointer-events:auto}
.sv-cd{font:900 min(48vw,260px)/1 Nunito,sans-serif;color:#ffdf7a;text-shadow:0 0 40px #f2c14e}.sv-cd.puls{animation:svPuls .9s ease-out}.sv-cd:empty{display:none}
@keyframes svPuls{0%{transform:scale(1.5);opacity:.2}30%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.85}}
.sv-gruss{margin:0;font:400 clamp(34px,11vw,64px)/1.1 'Grenze Gotisch',Georgia,serif;color:#f2c14e;text-shadow:0 3px 14px #000c}
.sv-fwmodus .sv-gruss{animation:svRein 1.2s ease-out}@keyframes svRein{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
.sv-cdmodus .sv-fwwunsch,.sv-cdmodus .sv-hinweis{display:none}.sv-hinweis{color:#fff6e2aa;font:700 13px Nunito,sans-serif}
#svWu{position:fixed;inset:0;z-index:9920;background:#000b;display:flex;align-items:center;justify-content:center;padding:12px}
.sv-wbox{position:relative;width:min(100%,420px);max-height:100%;overflow:auto;background:#0b1a3d;border:2.5px solid #f2c14e;border-radius:20px;padding:14px;color:#fff6e2;text-align:center}
.sv-wbox h3{margin:4px 48px 10px;font:400 26px/1.1 'Grenze Gotisch',Georgia,serif;color:#f2c14e}.sv-wbox .sv-zu{top:8px;right:8px}
.sv-wbild{min-height:120px;display:grid;place-items:center;font:700 15px Nunito,sans-serif}.sv-wbild img{display:block;width:100%;max-height:58vh;object-fit:contain;border-radius:12px}
.sv-wkn{display:flex;gap:8px;margin-top:12px}.sv-wkn .sv-b{flex:1 1 0;min-width:0}.sv-wkn .sv-b[hidden]{display:none}`;
  document.head.append(st);

  window.Silv = {html, aktiv, jetzt, wunsch, feuerwerk: () => vollAuf('fw'), _test: {get off() { return off; }, NEU}};
  if (!TEST && Date.now() + 3 * 3600e3 >= AB && Date.now() < BIS + 3600e3) setTimeout(abgleich, 2500); // erst wenn die Seite geladen ist, sonst misst die Laufzeit falsch
  setTimeout(tick, 300);
})();
