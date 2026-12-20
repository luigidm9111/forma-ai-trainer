// Dependency-free Web Push: VAPID (RFC 8292, ES256) + aes128gcm encryption (RFC 8188/8291) using node:crypto.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(s, 'base64url');
const FILE = () => process.env.VAPID_FILE || path.join(path.dirname(process.env.DB || path.join(import.meta.dirname, 'data', 'forma.db')), 'forma-vapid.json');
const SUBJECT = () => process.env.VAPID_SUBJECT || 'mailto:admin@example.invalid';

// Allow only genuine browser push services to prevent SSRF via fake subscriptions.
export const okEndpoint = u => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && !x.port &&
      /(^|\.)(fcm\.googleapis\.com|web\.push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname) &&
      u.length < 600;
  } catch { return false; }
};

let K;
export function vapid() {
  if (K) return K;
  const f = FILE();
  if (fs.existsSync(f)) K = JSON.parse(fs.readFileSync(f, 'utf8'));
  else {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    K = { priv: privateKey.export({ format: 'jwk' }).d, pub: b64u(publicKey.export({ format: 'der', type: 'spki' }).subarray(-65)) };
    fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
    fs.writeFileSync(f, JSON.stringify(K), { mode: 0o600 });
  }
  return K;
}

const jwt = aud => {
  const k = vapid();
  const h = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const c = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT() }));
  const key = crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: k.priv, x: b64u(unb64u(k.pub).subarray(1, 33)), y: b64u(unb64u(k.pub).subarray(33)) },
    format: 'jwk'
  });
  return h + '.' + c + '.' + b64u(crypto.sign('sha256', Buffer.from(h + '.' + c), { key, dsaEncoding: 'ieee-p1363' }));
};

const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));

export function encrypt(payload, p256dh, auth, eph) {
  const ua = unb64u(p256dh), as = unb64u(auth), e = eph || crypto.createECDH('prime256v1');
  if (!eph) e.generateKeys();
  const asPub = e.getPublicKey(), secret = e.computeSecret(ua), salt = crypto.randomBytes(16);
  const ikm = hkdf(as, secret, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const hdr = Buffer.alloc(21);
  salt.copy(hdr); hdr.writeUInt32BE(4096, 16); hdr[20] = 65;
  return Buffer.concat([hdr, asPub, ct]);
}

export async function send(sub, payload) {
  if (!okEndpoint(sub.endpoint)) return 400;
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: '43200',
      urgency: 'normal',
      authorization: 'vapid t=' + jwt(new URL(sub.endpoint).origin) + ', k=' + vapid().pub
    },
    body: encrypt(JSON.stringify(payload), sub.p256dh, sub.auth),
    signal: AbortSignal.timeout(10000)
  });
  return r.status;
}
