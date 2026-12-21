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
const hosts=['flachires','signature','monochrome','hires','flaclo','trueloss','selfflac','loless','flawwless'];
const checkMedia=Boolean(process.env.CIEL_TEST_MEDIA || process.env.CIEL_TEST_LOSSLESS);
const checkStream=Boolean(process.env.CIEL_TEST_STREAM || checkMedia);
const search=Boolean(process.env.CIEL_TEST_SEARCH || checkStream);
const quality=process.env.CIEL_TEST_QUALITY ? '&quality='+encodeURIComponent(process.env.CIEL_TEST_QUALITY) : '';
const selected=process.env.CIEL_TEST_NAMES?.split(',').map(name=>name.trim());
if (selected?.some(name=>!hosts.includes(name))) throw Error('Unknown CIEL_TEST_NAMES entry');
for (const name of hosts) {
  if (selected && !selected.includes(name)) continue;
  try {
  const host=name+'.ciel.party', ts=Date.now();
  const proof=sign('sha256',Buffer.from('ciel-addon-proof/v1\n'+host+'\n'+ts+'\n'+hash(token)),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  // An optional override helps diagnose local DNS propagation without changing TLS hostnames.
  const get=path=>new Promise((resolve,reject)=>{
    const ip=process.env.CIEL_CLOUDFLARE_IP;
    const lookup=ip ? (_h,o,cb)=>o.all?cb(null,[{address:ip,family:4}]):cb(null,ip,4) : undefined;
    const req=https.get({hostname:host,path,timeout:45000,lookup,
      headers:{'X-Ciel-Token':token,'X-Ciel-Proof':'v1.'+ts+'.'+proof}},res=>{
      let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body}));
    });req.on('timeout',()=>req.destroy(Error('timeout')));req.on('error',reject);
  });
  if (name==='signature' && search) {
    const health=await get('/v1/health');
    if (health.status!==200) throw Error('Signature health HTTP '+health.status);
  }
  const path=search ? (name==='signature'?'/v1/signatures?artist=Michael%20Jackson':'/search?q='+encodeURIComponent(process.env.CIEL_TEST_QUERY || 'Radiohead')+quality) : '/nonexistent';
  const r=await get(path);
  const body=r.body;
  let count;
  try { count=JSON.parse(body).tracks?.length; } catch {}
  if (name==='signature' && search) {
    let signatures;
    try { signatures=JSON.parse(body).signatures; } catch {}
    if (!Array.isArray(signatures) || !signatures.some(s=>s.asset?.url?.startsWith('https://'))) process.exitCode=1;
    else console.log(name,'signatures',signatures.length);
  }
  console.log(name,r.status,body.includes('ciel_auth')?'AUTH REJECTED':'authenticated',count===undefined?'':'tracks='+count);
  if (r.status >= 400 && search) console.log('Search unavailable:', r.status);
  if (checkStream && name !== 'signature' && !(count > 0)) process.exitCode=1;
  if (checkStream && count > 0) {
    const track=JSON.parse(body).tracks[0];
    const stream=await get('/stream/'+encodeURIComponent(track.id)+(quality?'?'+quality.slice(1):''));
    let mediaUrl, streamError, fallback, codec;
    try { const payload=JSON.parse(stream.body); mediaUrl=payload.url; streamError=payload.error; fallback=payload.fallback; codec=payload.codec || payload.format; } catch {}
    const playable=typeof mediaUrl === 'string' && mediaUrl.startsWith('https://');
    console.log(name,'stream',stream.status,playable?'HTTPS URL':`no HTTPS URL${streamError?' ('+streamError+')':''}`);
    if (!playable && fallback) console.log(name,'fallback',JSON.stringify(fallback));
    if (stream.status !== 200 || !playable) process.exitCode=1;
    if (playable && checkMedia) {
      try {
        const media=await fetch(mediaUrl,{headers:{range:'bytes=0-1023'},signal:AbortSignal.timeout(20000)});
        const type=media.headers.get('content-type') || '';
        const reader=media.body?.getReader();
        const prefix=[];
        while (reader && prefix.length < 4) {
          const {value,done}=await reader.read();
          if (done) break;
          prefix.push(...value.slice(0,4-prefix.length));
        }
        await reader?.cancel();
        const flac=String.fromCharCode(...prefix)==='fLaC';
        console.log(name,'media',media.status,type,flac?'FLAC bytes':'');
        if (![200,206].includes(media.status) || (!flac && !/^audio\//i.test(type)) ||
            ((codec?.toLowerCase()==='flac' || process.env.CIEL_TEST_LOSSLESS) && !flac)) process.exitCode=1;
      } catch (error) {
        console.error(name,'media failed:',error.message);
        process.exitCode=1;
      }
    }
  }
  if (body.includes('ciel_auth') || [401,403,503].includes(r.status) || (search && r.status >= 400)) process.exitCode=1;
  } catch (error) {
    console.error(name,'request failed:',error.message);
    process.exitCode=1;
  }
}
