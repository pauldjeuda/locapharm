import { createHash } from 'node:crypto';

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const stable = (o) => JSON.stringify(o, null, 0);

/** Construit les fichiers publiés : un par ville (nom avec empreinte), gardes, fériés, urgences + manifeste. */
export function buildPublication({ pharmacies, duty, holidays, emergency, app, generatedAt, version }) {
  const files = [];
  const add = (base, obj) => {
    const body = Buffer.from(stable(obj));
    const hash = sha256(body);
    files.push({ name: `${base}.${hash.slice(0, 8)}.json`, body, sha: hash });
  };
  for (const city of ['douala', 'yaounde']) {
    add(city, { city, pharmacies: pharmacies.filter((p) => p.city === city) });
  }
  add('duty', duty);
  add('holidays', holidays);
  add('emergency', emergency);
  const manifest = {
    schema: 1,
    version,
    generatedAt,
    files: files.map((f) => ({ path: f.name, sha256: f.sha, bytes: f.body.length })),
    app,
  };
  return { files, manifest };
}
