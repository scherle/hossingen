// Mailversand über SMTP (Strato: smtp.strato.de, Port 465, TLS). Zugangsdaten nur als Cloudflare-Secrets:
// SMTP_USER (z. B. feedback@hossingen.com), SMTP_PASS. Optional: FEEDBACK_AN, SMTP_HOST, SMTP_PORT.
import {connect} from 'cloudflare:sockets';

const b64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t)));
const b64Zeilen = t => b64(t).replace(/.{1,76}/g, z => z + '\r\n');

export async function mailSenden(env, betreff, text, anhang = null) {
  if (!env.SMTP_USER || !env.SMTP_PASS) return false;
  const host = env.SMTP_HOST || 'smtp.strato.de', port = +(env.SMTP_PORT || 465), an = env.FEEDBACK_AN || env.SMTP_USER;
  const sock = connect({hostname: host, port}, {secureTransport: port === 465 ? 'on' : 'off'});
  const w = sock.writable.getWriter(), r = sock.readable.getReader(), dec = new TextDecoder(); let puffer = '';
  const antwort = async () => { // liest eine (auch mehrzeilige) SMTP-Antwort und gibt den Code zurück
    for (;;) {
      const zeilen = puffer.split('\r\n'); for (let i = 0; i < zeilen.length - 1; i++) if (/^\d{3} /.test(zeilen[i])) { puffer = zeilen.slice(i + 1).join('\r\n'); return +zeilen[i].slice(0, 3); }
      const {value, done} = await r.read(); if (done) throw new Error('SMTP-Verbindung zu'); puffer += dec.decode(value, {stream: true});
    }
  };
  const sag = async (zeile, ok) => { await w.write(new TextEncoder().encode(zeile + '\r\n')); const c = await antwort(); if (!ok.includes(c)) throw new Error(`SMTP ${c} auf ${zeile.split(' ')[0]}`); };
  try {
    if (await antwort() !== 220) throw new Error('SMTP-Begrüßung');
    await sag('EHLO hossingen.com', [250]);
    await sag('AUTH LOGIN', [334]); await sag(b64(env.SMTP_USER), [334]); await sag(b64(env.SMTP_PASS), [235]);
    await sag(`MAIL FROM:<${env.SMTP_USER}>`, [250]); await sag(`RCPT TO:<${an}>`, [250, 251]); await sag('DATA', [354]);
    const kopf = [`From: Hossingen Feedback <${env.SMTP_USER}>`, `To: <${an}>`, `Subject: =?UTF-8?B?${b64(betreff)}?=`, `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@hossingen.com>`, 'MIME-Version: 1.0'];
    let rumpf;
    if (anhang) { // mit Anhang: multipart/mixed aus Text und Bild
      const grenze = 'hossingen-' + crypto.randomUUID();
      kopf.push(`Content-Type: multipart/mixed; boundary="${grenze}"`);
      rumpf = [`--${grenze}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64Zeilen(text),
        `--${grenze}`, `Content-Type: ${anhang.typ}; name="${anhang.name}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${anhang.name}"`, '',
        anhang.base64.replace(/.{1,76}/g, z => z + '\r\n'), `--${grenze}--`, ''].join('\r\n');
    } else { kopf.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64'); rumpf = b64Zeilen(text); }
    await sag(kopf.join('\r\n') + '\r\n\r\n' + rumpf + '.', [250]);
    await w.write(new TextEncoder().encode('QUIT\r\n')).catch(() => {});
    return true;
  } catch (e) { console.log('Mail fehlgeschlagen:', e.message); return false; }
  finally { try { await sock.close(); } catch (e) {} }
}
