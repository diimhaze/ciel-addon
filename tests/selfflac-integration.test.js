import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../addons/selfflac.js';
import { b64, hash } from '../shared/auth.js';

test('paired clients can search and play signed media on a custom host', async () => {
  const enc = new TextEncoder();
  const encode = value => b64(enc.encode(JSON.stringify(value)));
  const issuer = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const pub = await crypto.subtle.exportKey('jwk', issuer.publicKey);
  const device = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', device.publicKey);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = encode({ alg: 'EdDSA', kid: 'test' }) + '.' + encode({
    iss: 'https://addon-auth.ciel.party', aud: 'ciel-addons', sl: 'paired',
    iat: now, exp: now + 3600, cnf: { jwk: { kty, crv, x, y } },
  });
  const token = unsigned + '.' + b64(await crypto.subtle.sign('Ed25519', issuer.privateKey, enc.encode(unsigned)));
  const ts = Date.now();
  const proof = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, device.privateKey,
    enc.encode(`ciel-addon-proof/v1\nself.example.org\n${ts}\n${await hash(token)}`));
  const headers = { 'X-Ciel-Token': token, 'X-Ciel-Proof': `v1.${ts}.${b64(proof)}` };
  const env = { SELFFLAC_HOSTNAME: 'self.example.org', SERVER_TYPE: 'jellyfin',
    SERVER_URL: 'https://music.example.org', SERVER_PASSWORD: 'test-token',
    MEDIA_KEY: b64(crypto.getRandomValues(new Uint8Array(32))) };
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input, options) => {
      const url = new URL(input);
      if (url.origin === 'https://addon-auth.ciel.party') {
        assert.equal(url.pathname, '/.well-known/jwks.json');
        return Response.json({ keys: [{ ...pub, kid: 'test' }] });
      }
      assert.equal(url.origin, 'https://music.example.org');
      assert.equal(options.headers['X-Emby-Token'], 'test-token');
      if (url.pathname === '/Items') return Response.json({ Items: [{ Id: '1', Name: 'Song', Artists: ['Artist'] }] });
      assert.equal(url.pathname, '/Audio/1/stream');
      assert.match(options.headers.range, /^bytes=/);
      return new Response('fLaCtest audio', { status: 206, headers: { 'content-type': 'audio/flac' } });
    };
    const run = (url, extraHeaders = {}) => worker.fetch(new Request(url, { headers: extraHeaders }), env);
    const base = 'https://self.example.org';
    assert.equal((await run(base + '/search?q=Song')).status, 401);
    assert.equal((await run('https://other.example.org/search', headers)).status, 404);
    const search = await run(base + '/search?q=Song', headers);
    assert.equal((await search.json()).tracks[0].title, 'Song');
    const stream = await (await run(base + '/stream/1', headers)).json();
    assert.equal(stream.codec, 'flac');
    const media = await run(stream.url, { range: 'bytes=0-13' });
    assert.equal(media.status, 206);
    assert.equal(await media.text(), 'fLaCtest audio');
    const tampered = new URL(stream.url);
    tampered.pathname = '/media/2';
    assert.equal((await run(tampered)).status, 403);
  } finally { globalThis.fetch = original; }
});
