import { ISSUER, AUDIENCE, b64, unb64, hash } from '../shared/auth.js';
import {verifyAndroidAttestation} from './android-attestation.js';
const enc = new TextEncoder();
const json = (data, status=200) => Response.json(data, {status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
let signing;
async function signer(env) {
  if (!signing) {
    const jwk = JSON.parse(env.SIGNING_JWK);
    const key = await crypto.subtle.importKey('jwk', jwk, 'Ed25519', false, ['sign']);
    const kid = (await hash(jwk.x)).slice(0,16);
    signing = {key,kid,publicKey:{kty:'OKP',crv:'Ed25519',x:jwk.x,alg:'EdDSA',use:'sig',kid}};
  }
  return signing;
}
function publicKey(j) {
  if (!j || j.kty !== 'EC' || j.crv !== 'P-256' || typeof j.x !== 'string' || typeof j.y !== 'string') throw Error('invalid key');
  if (unb64(j.x).length !== 32 || unb64(j.y).length !== 32 || j.d) throw Error('invalid key');
  return {kty:'EC',crv:'P-256',x:j.x,y:j.y};
}
async function verifyChallenge(body) {
  const jwk = publicKey(body.publicKey);
  if (typeof body.challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.challenge)) throw Error('invalid challenge');
  const key = await crypto.subtle.importKey('jwk', jwk, {name:'ECDSA',namedCurve:'P-256'}, false, ['verify']);
  const sig = unb64(body.signature);
  if (sig.length !== 64 || !await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'}, key, sig,
    enc.encode('ciel-pair-session/v1\n'+body.challenge))) throw Error('invalid signature');
  return {jwk, id:await hash(JSON.stringify(jwk))};
}
async function issue(env, jwk, id) {
  const {key,kid} = await signer(env), now = Math.floor(Date.now()/1000);
  const header = b64(enc.encode(JSON.stringify({alg:'EdDSA',typ:'JWT',kid})));
  const payload = b64(enc.encode(JSON.stringify({iss:ISSUER,aud:AUDIENCE,sub:id,iat:now,exp:now+3600,sl:'paired',cnf:{jwk}})));
  const unsigned = header+'.'+payload;
  const sig = b64(await crypto.subtle.sign('Ed25519', key, enc.encode(unsigned)));
  return json({token:unsigned+'.'+sig,expiresAt:(now+3600)*1000,serverTime:Date.now()});
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url), now = Date.now();
    if (url.hostname !== 'addon-auth.ciel.party') return json({error:'not_found'},404);
    try {
      if (request.method === 'GET' && url.pathname === '/.well-known/jwks.json') {
        const {publicKey} = await signer(env);
        return json({keys:[publicKey]});
      }
      if (request.method === 'GET' && url.pathname === '/v1/challenge') {
        const challenge = b64(crypto.getRandomValues(new Uint8Array(32)));
        await env.DB.batch([
          env.DB.prepare('DELETE FROM challenges WHERE expires < ?').bind(now),
          env.DB.prepare('INSERT INTO challenges VALUES (?,?)').bind(challenge,now+120000),
        ]);
        return json({challenge,serverTime:now});
      }
      if (request.method !== 'POST' || !['/v1/pair','/v1/session','/v1/attest-android'].includes(url.pathname)) return json({error:'not_found'},404);
      const limit=url.pathname==='/v1/attest-android' ? 80000 : 4096;
      if (Number(request.headers.get('content-length') || 0) > limit) return json({error:'bad_request'},413);
      const raw = await request.text();
      if (raw.length > limit) return json({error:'bad_request'},413);
      const body = JSON.parse(raw);
      const {jwk,id} = await verifyChallenge(body);
      const challenge = await env.DB.prepare('DELETE FROM challenges WHERE challenge = ? AND expires > ? RETURNING challenge').bind(body.challenge,now).first();
      if (!challenge) return json({error:'invalid_challenge',message:'Request a new challenge'},401);
      if (url.pathname === '/v1/attest-android') {
        try { await verifyAndroidAttestation(body.certificateChain,body.challenge,jwk); }
        catch { return json({error:'attestation_failed',message:'This device could not verify the Ciel app'},401); }
        await env.DB.prepare('INSERT OR IGNORE INTO devices (id,jwk,created) VALUES (?,?,?)').bind(id,JSON.stringify(jwk),now).run();
        const device=await env.DB.prepare('SELECT id FROM devices WHERE id = ? AND revoked = 0').bind(id).first();
        if (!device) return json({error:'unpaired',message:'This device is not authorized'},401);
      } else if (url.pathname === '/v1/pair') {
        if (typeof body.code !== 'string' || !/^[A-Z0-9]{25}$/.test(body.code)) return json({error:'invalid_code',message:'Enter a valid pairing code'},401);
        const codeHash = await hash(body.code);
        const result = await env.DB.batch([
          env.DB.prepare('INSERT INTO devices (id,jwk,created) SELECT ?,?,? FROM pairing_codes WHERE hash = ? AND expires > ?').bind(id,JSON.stringify(jwk),now,codeHash,now),
          env.DB.prepare('DELETE FROM pairing_codes WHERE hash = ? AND expires > ? AND EXISTS (SELECT 1 FROM devices WHERE id = ?)').bind(codeHash,now,id),
        ]);
        if (!result[0].meta.changes) return json({error:'invalid_code',message:'Pairing code is invalid or expired'},401);
      } else {
        const device = await env.DB.prepare('SELECT id FROM devices WHERE id = ? AND revoked = 0').bind(id).first();
        if (!device) return json({error:'unpaired',message:'Pair this device with a code first'},401);
      }
      return await issue(env,jwk,id);
    } catch {
      return json({error:'invalid_request',message:'Could not verify the request'},400);
    }
  }
};
