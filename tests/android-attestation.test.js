import test from 'node:test';
import assert from 'node:assert/strict';
import {fromBER} from 'asn1js';
import {Certificate} from 'pkijs';
import fixture from './android-attestation-fixture.json' with {type:'json'};
import {verifyAndroidAttestation} from '../auth/android-attestation.js';

// The fixture uses a synthetic test CA. Production trusts only the pinned Google roots.
const root=new Certificate({schema:fromBER(Uint8Array.from(atob(fixture.chain[1]),c=>c.charCodeAt(0))).result});
const options={roots:[root],revocations:{}};

test('accepts a matching hardware attestation rooted in the test CA',async()=>{
  assert.equal(await verifyAndroidAttestation(fixture.chain,fixture.challenge,fixture.jwk,options),true);
  assert.equal(await verifyAndroidAttestation([fixture.chain[0],fixture.chain[1]],fixture.challenge,fixture.jwk,options),true);
});

test('rejects untrusted, revoked, mismatched and replayed attestations',async()=>{
  await assert.rejects(verifyAndroidAttestation(fixture.chain,fixture.challenge,fixture.jwk));
  await assert.rejects(verifyAndroidAttestation(fixture.chain,fixture.challenge,fixture.jwk,{roots:[root],revocations:{'2':{status:'REVOKED'}}}));
  await assert.rejects(verifyAndroidAttestation(fixture.chain,'B'.repeat(43),fixture.jwk,options));
  await assert.rejects(verifyAndroidAttestation(fixture.chain,fixture.challenge,{...fixture.jwk,x:'A'.repeat(43)},options));
  const altered=Uint8Array.from(atob(fixture.chain[0]),c=>c.charCodeAt(0)); altered[altered.length-1]^=1;
  const changed=btoa(String.fromCharCode(...altered));
  await assert.rejects(verifyAndroidAttestation([changed,fixture.chain[1]],fixture.challenge,fixture.jwk,options));
});
