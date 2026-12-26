import { gcm } from '@noble/ciphers/aes.js';
import { hmac } from '@noble/hashes/hmac.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

/** Encryption and keyed hashing. One master key, separate derived keys per purpose. */
export class Vault {
  private enc: Uint8Array;
  private mac: Uint8Array;
  constructor(masterHex: string) {
    if (!/^[0-9a-f]{64}$/i.test(masterHex)) throw new Error('AVALAN_KEY must be 64 hex characters (32 bytes)');
    const m = hexToBytes(masterHex);
    this.enc = hkdf(sha256, m, undefined, utf8ToBytes('avalan/encrypt'), 32);
    this.mac = hkdf(sha256, m, undefined, utf8ToBytes('avalan/lookup'), 32);
  }
  seal(text: string) {
    const nonce = randomBytes(12);
    return bytesToHex(nonce) + bytesToHex(gcm(this.enc, nonce).encrypt(utf8ToBytes(text)));
  }
  open(sealed: string) {
    return new TextDecoder().decode(gcm(this.enc, hexToBytes(sealed.slice(0, 24))).decrypt(hexToBytes(sealed.slice(24))));
  }
  /** Keyed hash for looking up a secret without storing it. */
  digest(text: string) { return bytesToHex(hmac(sha256, this.mac, utf8ToBytes(text))); }
}

/** n uniformly random decimal digits (rejection sampling, so no modulo bias). */
export function randomDigits(n: number) {
  let out = '';
  while (out.length < n) for (const b of randomBytes(n)) if (b < 250 && out.length < n) out += b % 10;
  return out;
}

const kdf = (pw: string, salt: Uint8Array) => scrypt(utf8ToBytes(pw.normalize('NFKC')), salt, { N: 2 ** 14, r: 8, p: 1, dkLen: 32 });
export function hashPassword(pw: string) { const s = randomBytes(16); return `${bytesToHex(s)}:${bytesToHex(kdf(pw, s))}`; }
export function checkPassword(pw: string, stored: string) {
  const [s = '', h = ''] = stored.split(':');
  const a = kdf(pw, hexToBytes(s)), b = hexToBytes(h);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ (b[i] ?? 0);
  return diff === 0;
}
