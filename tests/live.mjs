import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import https from 'node:https';
const issuer='https://addon-auth.ciel.party', code=process.env.CIEL_TEST_CODE;
if (!code) throw Error('CIEL_TEST_CODE is required');
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});
const {kty,crv,x,y}=publicKey.export({format:'jwk'});
const hash=s=>createHash('sha256').update(s).digest('base64url');
async function session(path,extra={}) {
  const {challenge}=await (await fetch(issuer+'/v1/challenge')).json();
  const signature=sign('sha256',Buffer.from('ciel-pair-session/v1\n'+challenge),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const r=await fetch(issuer+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challenge,publicKey:{kty,crv,x,y},signature,...extra})});
  if (!r.ok) throw Error('Session failed '+r.status+' '+await r.text());
  return r.json();
}
const {token}=await session('/v1/pair',{code});
console.log('Test device id:',hash(JSON.stringify({kty,crv,x,y})));
await session('/v1/session');
const hosts=['flachires','signature','monochrome','hires','flaclo','trueloss','selfflac','loless'];
for (const name of hosts) {
  if (process.env.CIEL_TEST_NAMES && !process.env.CIEL_TEST_NAMES.split(',').includes(name)) continue;
  const host=name+'.ciel.party', ts=Date.now();
  const proof=sign('sha256',Buffer.from('ciel-addon-proof/v1\n'+host+'\n'+ts+'\n'+hash(token)),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  // Resolve the new Cloudflare custom domains directly while local DNS caches expire.
  const get=path=>new Promise((resolve,reject)=>{
    const req=https.get({hostname:host,path,timeout:45000,lookup:(_h,o,cb)=>o.all?cb(null,[{address:'104.21.4.32',family:4}]):cb(null,'104.21.4.32',4),
      headers:{'X-Ciel-Token':token,'X-Ciel-Proof':'v1.'+ts+'.'+proof}},res=>{
      let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body}));
    });req.on('timeout',()=>req.destroy(Error('timeout')));req.on('error',reject);
  });
  const path=process.env.CIEL_TEST_SEARCH ? (name==='signature'?'/v1/health':'/search?q=Radiohead') : '/nonexistent';
  const r=await get(path);
  const body=r.body;
  let count;
  try { count=JSON.parse(body).tracks?.length; } catch {}
  console.log(name,r.status,body.includes('ciel_auth')?'AUTH REJECTED':'authenticated',count===undefined?'':'tracks='+count);
  if (r.status >= 400 && process.env.CIEL_TEST_SEARCH) console.log('Search unavailable:', r.status);
  if (process.env.CIEL_TEST_STREAM && count > 0) {
    const track=JSON.parse(body).tracks[0];
    const stream=await get('/stream/'+encodeURIComponent(track.id));
    let playable=false;
    try { playable=JSON.parse(stream.body).url?.startsWith('https://') === true; } catch {}
    console.log(name,'stream',stream.status,playable?'HTTPS URL':'no HTTPS URL');
  }
  if (body.includes('ciel_auth') || (process.env.CIEL_TEST_SEARCH && r.status >= 400)) process.exitCode=1;
}
