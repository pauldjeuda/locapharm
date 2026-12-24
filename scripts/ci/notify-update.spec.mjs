import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildMessage, notify, signJwt } from './notify-update.mjs';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  project_id: 'projet-test',
  client_email: 'test@example.invalid',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

describe('annonce de mise à jour', () => {
  it('message : bon sujet, bon canal, ouvre la mise à jour', () => {
    const { message } = buildMessage('fr', '1.2.0', 42);
    expect(message.topic).toBe('maj-android-fr');
    expect(message.data).toEqual({ lp: 'update', build: '42' });
    expect(message.notification.body).toContain('1.2.0');
    expect(message.android.notification.channel_id).toBe('maj');
  });
  it('jeton signé et vérifiable', () => {
    const [h, c, s] = signJwt(account, 1000).split('.');
    expect(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, s, 'base64url')).toBe(true);
    expect(JSON.parse(Buffer.from(c, 'base64url'))).toMatchObject({ iss: 'test@example.invalid', exp: 1600 });
  });
  it('un envoi par langue, au bon projet', async () => {
    const calls = [];
    await notify(account, '1.2.0', 42, async (url, o) => {
      calls.push([url, o]);
      return { ok: true, json: async () => ({ access_token: 'jeton' }) };
    });
    expect(calls).toHaveLength(3);
    expect(calls[1][0]).toBe('https://fcm.googleapis.com/v1/projects/projet-test/messages:send');
    expect(calls[1][1].headers.Authorization).toBe('Bearer jeton');
    expect(calls.slice(1).map((c) => JSON.parse(c[1].body).message.topic)).toEqual([
      'maj-android-fr',
      'maj-android-en',
    ]);
  });
  it('refus de Google : erreur claire', async () => {
    await expect(notify(account, '1', 1, async () => ({ ok: false, status: 401 }))).rejects.toThrow('401');
  });
});
