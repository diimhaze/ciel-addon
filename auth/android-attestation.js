import {AsnConvert} from '@peculiar/asn1-schema';
import {NonStandardKeyDescription,AttestationApplicationId,id_ce_keyDescription} from '@peculiar/asn1-android';
import {fromBER} from 'asn1js';
import {Certificate,CertificateChainValidationEngine} from 'pkijs';
import googleRoots from './android-roots.json' with {type:'json'};

// SHA-256 of the production signing certificate in the Ciel 2.0.2 phone and TV APKs.
const CIEL_SIGNER='1301f862d74b7db492366c90379348dd0353700fac7a5ae0ff44ecc531f59988';
const PACKAGES=new Set(['app.ciel.haze','app.ciel.haze.tv']);
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const pemBytes=s=>bytes(s.replace(/-----[^-]+-----|\s/g,''));
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const equal=(a,b)=>hex(a)===hex(b);
function certificate(raw) {
  const parsed=fromBER(raw);
  if (parsed.offset!==raw.byteLength) throw Error('Invalid certificate');
  return new Certificate({schema:parsed.result});
}
const roots=googleRoots.map(pem=>certificate(pemBytes(pem)));
let revocations, checkedAt=0;
async function revoked() {
  if (revocations && Date.now()-checkedAt<300000) return revocations;
  const response=await fetch('https://android.googleapis.com/attestation/status',{signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw Error('Attestation revocation service unavailable');
  const data=await response.json();
  if (!data.entries || typeof data.entries!=='object') throw Error('Invalid revocation list');
  revocations=data.entries; checkedAt=Date.now();
  return revocations;
}
const extensions=cert=>(cert.extensions || []).filter(e=>e.extnID===id_ce_keyDescription);

// Strictly accepts a hardware-backed leaf, an approved app signer and a Google-rooted path.
export async function verifyAndroidAttestation(chain,challenge,jwk,options={}) {
  if (!Array.isArray(chain) || chain.length<2 || chain.length>8 ||
      chain.some(s=>typeof s!=='string' || s.length>16000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s))) throw Error('Invalid chain');
  const certs=chain.map(s=>certificate(bytes(s)));
  const trusted=options.roots || roots;
  const fingerprint=c=>hex(c.toSchema().toBER(false));
  const last=certs.at(-1);
  const root=trusted.find(r=>fingerprint(r)===fingerprint(last) || last.issuer.isEqual(r.subject));
  if (!root) throw Error('Untrusted root');
  if (fingerprint(root)!==fingerprint(last)) certs.push(root);
  if (certs.slice(1).some(c=>extensions(c).length) || extensions(certs[0]).length!==1) throw Error('Invalid attestation extension');
  for (let i=0;i<certs.length-1;i++) {
    if (!certs[i].issuer.isEqual(certs[i+1].subject) || !await certs[i].verify(certs[i+1])) throw Error('Invalid certificate signature');
  }
  const result=await new CertificateChainValidationEngine({trustedCerts:[root],certs,checkDate:new Date()}).verify();
  if (!result.result) throw Error('Invalid certificate path');
  const statuses=options.revocations || await revoked();
  for (const cert of certs) {
    const serial=hex(cert.serialNumber.valueBlock.valueHexView).replace(/^0+/,'') || '0';
    if (statuses[serial]) throw Error('Revoked certificate');
  }
  const leaf=certs[0];
  const key=await crypto.subtle.importKey('spki',leaf.subjectPublicKeyInfo.toSchema().toBER(false),
    {name:'ECDSA',namedCurve:'P-256'},true,['verify']);
  const actual=await crypto.subtle.exportKey('jwk',key);
  if (actual.x!==jwk.x || actual.y!==jwk.y || jwk.crv!=='P-256' || jwk.kty!=='EC') throw Error('Key mismatch');
  const desc=AsnConvert.parse(extensions(leaf)[0].extnValue.valueBlock.valueHexView,NonStandardKeyDescription);
  if (![1,2].includes(desc.attestationSecurityLevel) || ![1,2].includes(desc.keymasterSecurityLevel) ||
      !equal(desc.attestationChallenge.buffer,new TextEncoder().encode(challenge))) throw Error('Invalid hardware attestation');
  const hardware=desc.teeEnforced, software=desc.softwareEnforced;
  const trust=hardware.findProperty('rootOfTrust');
  if (!trust?.deviceLocked || trust.verifiedBootState!==0 || hardware.findProperty('origin')!==0) throw Error('Untrusted device state');
  const ids=software.filter(x=>x.attestationApplicationId!==undefined);
  if (ids.length!==1 || hardware.findProperty('allApplications')!==undefined) throw Error('Invalid app identity');
  const app=AsnConvert.parse(ids[0].attestationApplicationId.buffer,AttestationApplicationId);
  const packages=app.packageInfos.map(p=>new TextDecoder().decode(p.packageName));
  if (packages.length!==1 || !PACKAGES.has(packages[0]) || app.signatureDigests.length!==1 ||
      hex(app.signatureDigests[0])!==CIEL_SIGNER) throw Error('Unapproved Ciel build');
  return true;
}
