// Web Push (RFC 8291 aes128gcm + VAPID RFC 8292) mit WebCrypto, ohne Bibliotheken.
const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const cat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0), o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }
export async function verschluesseln(text, p256dh, auth, test) {
  const ua = unb64u(p256dh), geheim = unb64u(auth);
  const as = test?.as || await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: uaKey}, as.privateKey, 256));
  const prkKey = await hmac(geheim, ecdh), ikm = await hmac(prkKey, cat(enc.encode('WebPush: info\0'), ua, asPub, new Uint8Array([1])));
  const salt = test?.salt || crypto.getRandomValues(new Uint8Array(16)), prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, k, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), asPub, ct); // rs = 4096
}
async function vapidJwt(aud, env) {
  const jwk = JSON.parse(env.VAPID_PRIVATE), key = await crypto.subtle.importKey('jwk', jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
  const kopf = b64u(enc.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'}))), inhalt = b64u(enc.encode(JSON.stringify({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:feedback@hossingen.com'})));
  const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(`${kopf}.${inhalt}`));
  return `${kopf}.${inhalt}.${b64u(sig)}`;
}
// Schickt eine Nachricht; gibt den HTTP-Status zurück (404/410 = Abo abgelaufen)
export async function pushSenden(abo, nachricht, env) {
  if (!env.VAPID_PRIVATE || !env.VAPID_PUBLIC) return 0;
  const body = await verschluesseln(JSON.stringify(nachricht), abo.p256dh, abo.auth), aud = new URL(abo.endpoint).origin;
  const r = await fetch(abo.endpoint, {method: 'POST', body, headers: {'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal',
    Authorization: `vapid t=${await vapidJwt(aud, env)}, k=${env.VAPID_PUBLIC}`}}).catch(() => null);
  return r ? r.status : 0;
}
export {b64u};
