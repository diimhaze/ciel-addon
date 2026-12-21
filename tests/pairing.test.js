import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../auth/worker.js';
import { b64, hash, verify } from '../shared/auth.js';

// Exercise the Worker SQL against SQLite with the D1 methods it uses.
class TestD1 {
  constructor() {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(readFileSync(new URL('../auth/schema.sql', import.meta.url), 'utf8'));
  }
  prepare(sql) {
    let args = [];
    const db = this.db;
    return {
      bind(...values) { args = values; return this; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      run() { return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; },
    };
  }
  async batch(statements) {
    this.db.exec('BEGIN');
    try {
      const result = statements.map(s => s.run());
      this.db.exec('COMMIT');
      return result;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
}

test('pair once, refresh with the same key, verify a host proof and reject revoked devices', async () => {
  const issuer = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const env = { DB: new TestD1(), SIGNING_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', issuer.privateKey)) };
  const device = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', device.publicKey);
  const publicKey = { kty, crv, x, y };
  const code = 'ABCDE12345ABCDE12345ABCDE';
  env.DB.db.prepare('INSERT INTO pairing_codes VALUES (?, ?)').run(await hash(code), Date.now() + 60000);
  const call = (path, body) => worker.fetch(new Request('https://addon-auth.ciel.party' + path, body ? {
    method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
  } : {}), env);
  async function signedChallenge() {
    const { challenge } = await (await call('/v1/challenge')).json();
    const signature = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, device.privateKey,
      new TextEncoder().encode('ciel-pair-session/v1\n' + challenge)));
    return { challenge, publicKey, signature };
  }
  try {
    const pairing = { ...await signedChallenge(), code };
    const paired = await call('/v1/pair', pairing);
    assert.equal(paired.status, 200);
    const { token } = await paired.json();
    assert.equal((await call('/v1/pair', pairing)).status, 401);
    assert.equal((await call('/v1/pair', { ...await signedChallenge(), code })).status, 401);
    assert.equal((await call('/v1/session', await signedChallenge())).status, 200);
    const timestamp = Date.now();
    const proof = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, device.privateKey,
      new TextEncoder().encode(`ciel-addon-proof/v1\nhires.ciel.party\n${timestamp}\n${await hash(token)}`)));
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => call('/.well-known/jwks.json');
    try {
      const headers = { 'X-Ciel-Token': token, 'X-Ciel-Proof': `v1.${timestamp}.${proof}` };
      assert.equal(await verify(new Request('https://hires.ciel.party/search', { headers })), null);
      assert.equal(await verify(new Request('https://flaclo.ciel.party/search', { headers })), 'invalid_proof');
    } finally { globalThis.fetch = originalFetch; }
    env.DB.db.prepare('UPDATE devices SET revoked = 1').run();
    assert.equal((await call('/v1/session', await signedChallenge())).status, 401);
  } finally { env.DB.db.close(); }
});
