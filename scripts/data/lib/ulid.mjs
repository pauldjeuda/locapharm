import { randomBytes } from 'node:crypto';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** ULID (26 caractères, triable). Attribué une seule fois par fiche, jamais réutilisé. */
export function ulid(now = Date.now(), rnd = randomBytes(10)) {
  let t = now;
  let time = '';
  for (let i = 0; i < 10; i++) {
    time = ALPHABET[t % 32] + time;
    t = Math.floor(t / 32);
  }
  let rand = '';
  for (let i = 0; i < 16; i++) rand += ALPHABET[rnd[i % rnd.length] % 32];
  return time + rand;
}
