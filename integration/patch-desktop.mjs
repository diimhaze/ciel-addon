import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root=process.argv[2];
if (!root) throw Error('Pass a clean Ciel Desktop checkout');
async function edit(path, fn) {
  const file=join(root,path), raw=await readFile(file,'utf8'), nl=raw.includes('\r\n')?'\r\n':'\n';
  await writeFile(file,fn(raw.replace(/\r\n/g,'\n')).replace(/\n/g,nl));
}
function replace(s,a,b) {
  if (!s.includes(a)) throw Error('Missing expected text: '+a.slice(0,80));
  return s.replace(a,b);
}
await edit('desktop/src/addons.ts',s=>{
  s=replace(s,"const AUTH_URL = (process.env.CIEL_ADDON_AUTH_URL || __ADDON_AUTH_URL__).trim()",
    "const AUTH_URL = (process.env.CIEL_PAIR_AUTH_URL || 'https://addon-auth.ciel.party').trim()");
  s=replace(s,'  sources?: Sealed;','  sources?: Sealed;\n  pairedKey?: Sealed;');
  const start=s.indexOf('async function attest(): Promise<Session> {');
  const end=s.indexOf('/** Lowercase, no port',start);
  if(start<0||end<0) throw Error('attest section missing');
  const body=`async function attest(): Promise<Session> {
  const saved = readStore().pairedKey;
  let pem = unseal(saved);
  const paired = !!(saved?.sealed && pem);
  if (!paired) {
    if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
      throw new AttestRefused('Enable the OS keychain before pairing this computer');
    }
    const code = (process.env.CIEL_ADDON_PAIR_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 25) throw new AttestRefused('Launch Ciel with CIEL_ADDON_PAIR_CODE set to your one-time pairing code');
    pem = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({type:'pkcs8',format:'pem'}) as string;
  }
  const key = crypto.createPrivateKey(pem!);
  const {kty,crv,x,y} = crypto.createPublicKey(key).export({format:'jwk'});
  const started = Date.now();
  const challenge = await service('/v1/challenge') as {challenge:string;serverTime:number};
  clockOffsetMs = challenge.serverTime - (started + Date.now()) / 2;
  const signature = crypto.sign('sha256', Buffer.from('ciel-pair-session/v1\\n'+challenge.challenge),
    {key,dsaEncoding:'ieee-p1363'});
  let answer: {token:string;expiresAt:number};
  try {
    answer = await service(paired ? '/v1/session' : '/v1/pair', {
      method:'POST',
      body:JSON.stringify({challenge:challenge.challenge,publicKey:{kty,crv,x,y},signature:b64url(signature),
        ...(!paired ? {code:(process.env.CIEL_ADDON_PAIR_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '')} : {})}),
    }) as typeof answer;
  } catch (error) {
    if (paired && error instanceof AttestRefused) {
      writeStore({pairedKey:undefined});
      throw new AttestRefused('This device must be paired again with a new code');
    }
    throw error;
  }
  if (!paired) writeStore({pairedKey:seal(pem!)});
  return {token:answer.token,expiresAtMs:answer.expiresAt,key,tokenHash:b64url(sha256(answer.token))};
}

`;
  s=s.slice(0,start)+body+s.slice(end);
  s=replace(s,"        credentials: 'omit',\n        // A cold-caching", "        credentials: 'omit',\n        redirect: auth ? 'error' : 'follow',\n        // A cold-caching");
  return s;
});
await edit('app/src/data/artistSignature.ts',s=>{
  const start=s.indexOf('/** `true` when `GET base/v1/health`');
  if(start<0) throw Error('signature section missing');
  const helper=`async function signatureGet(url: string): Promise<string | null> {
  if (new URL(url).origin !== 'https://signature.ciel.party') return lyricsGet(url,{patient:true});
  const bridge=getBridge();
  if (!bridge) return null;
  try {
    const response=await bridge.call('addon.fetch',{url,auth:true},{timeoutMs:15000});
    return response.status >= 200 && response.status < 300 ? response.body : null;
  } catch { return null; }
}

`;
  s=s.slice(0,start)+helper+s.slice(start);
  s=replace(s,'lyricsGet(\u0060\u0024{base}/v1/health\u0060, { patient: true })','signatureGet(\u0060\u0024{base}/v1/health\u0060)');
  s=replace(s,'lyricsGet(\u0060\u0024{base}/v1/signatures?artist=\u0024{encodeURIComponent(artistName.trim())}\u0060, {\n    patient: true,\n  })',
    'signatureGet(\u0060\u0024{base}/v1/signatures?artist=\u0024{encodeURIComponent(artistName.trim())}\u0060)');
  s=replace(s,"      enabled: false,\n      apiUrl: '',","      enabled: true,\n      apiUrl: 'https://signature.ciel.party',");
  return s;
});
