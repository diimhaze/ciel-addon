import test from 'node:test';
import assert from 'node:assert/strict';
import {verify,hash,b64} from '../shared/auth.js';
const enc=new TextEncoder();
test('rejects missing and malformed credentials',async()=>{
  assert.equal(await verify(new Request('https://hires.ciel.party/search')),'missing');
  assert.equal(await verify(new Request('https://hires.ciel.party/search',{headers:{'X-Ciel-Token':'bad','X-Ciel-Proof':'bad'}})),'invalid_token');
});
test('validates signed tokens and host-bound proofs',async()=>{
  const issuer=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
  const pub=await crypto.subtle.exportKey('jwk',issuer.publicKey);
  const device=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const {kty,crv,x,y}=await crypto.subtle.exportKey('jwk',device.publicKey);
  const encode=o=>b64(enc.encode(JSON.stringify(o)));
  const now=Math.floor(Date.now()/1000);
  const payload=encode({iss:'https://addon-auth.ciel.party',aud:'ciel-addons',sl:'paired',iat:now,exp:now+3600,cnf:{jwk:{kty,crv,x,y}}});
  const header=encode({alg:'EdDSA',kid:'test'});
  const unsigned=header+'.'+payload;
  const token=unsigned+'.'+b64(await crypto.subtle.sign('Ed25519',issuer.privateKey,enc.encode(unsigned)));
  const ts=Date.now();
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},device.privateKey,enc.encode('ciel-addon-proof/v1\nhires.ciel.party\n'+ts+'\n'+await hash(token)));
  const headers={'X-Ciel-Token':token,'X-Ciel-Proof':'v1.'+ts+'.'+b64(sig)};
  const original=globalThis.fetch;
  globalThis.fetch=async()=>Response.json({keys:[{...pub,kid:'test'}]});
  try {
    assert.equal(await verify(new Request('https://hires.ciel.party/search',{headers})),null);
    assert.equal(await verify(new Request('https://flaclo.ciel.party/search',{headers})),'invalid_proof');
  } finally {globalThis.fetch=original;}
});
