import { verify, b64, unb64 } from '../shared/auth.js';
import { manifest, json } from '../shared/worker.js';
import { detectAudioFormat } from '../shared/audio-probe.js';
import { selfFlacHostname } from '../shared/selfflac-host.js';
import { landing, selfFlacSetup } from '../shared/landing.js';
const enc = new TextEncoder();
async function mediaKey(env) {
  if (!env.MEDIA_KEY) throw Error('not configured');
  return crypto.subtle.importKey('raw',unb64(env.MEDIA_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function signedMedia(id,env) {
  const expires=Date.now()+2*3600000, message=id+'.'+expires;
  return '/media/'+encodeURIComponent(id)+'?exp='+expires+'&sig='+b64(await crypto.subtle.sign('HMAC',await mediaKey(env),enc.encode(message)));
}
async function upstream(path, params, env, range) {
  if (!env.SERVER_URL || !env.SERVER_USER || !env.SERVER_PASSWORD) throw Error('not configured');
  const base=new URL(env.SERVER_URL);
  if (base.protocol !== 'https:' || base.username || base.password) throw Error('HTTPS server required');
  const salt=b64(crypto.getRandomValues(new Uint8Array(16)));
  const {createHash} = await import('node:crypto');
  const token=createHash('md5').update(env.SERVER_PASSWORD+salt).digest('hex');
  const url=new URL(base.href.replace(/\/$/,'')+'/rest/'+path+'.view');
  for (const [k,v] of Object.entries({...params,u:env.SERVER_USER,t:token,s:salt,v:'1.16.1',c:'Ciel',f:'json'})) url.searchParams.set(k,String(v));
  return fetch(url,{headers:range?{range}:{},redirect:'error',signal:AbortSignal.timeout(15000)});
}
function serverBase(env) {
  const base=new URL(env.SERVER_URL);
  if (base.protocol !== 'https:' || base.username || base.password) throw Error('HTTPS server required');
  return base.href.replace(/\/$/,'');
}
async function mediaServer(path, params, env, range) {
  const base=serverBase(env), type=env.SERVER_TYPE || 'subsonic';
  const headers={...(range?{range}:{}),...(type==='jellyfin'?{'X-Emby-Token':env.SERVER_PASSWORD}:{'X-Plex-Token':env.SERVER_PASSWORD,'Accept':'application/json'})};
  const url=new URL(base+path);
  for (const [k,v] of Object.entries(params)) url.searchParams.set(k,String(v));
  return fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
}
async function searchLibrary(q,env) {
  const type=env.SERVER_TYPE || 'subsonic';
  if (type==='jellyfin') {
    const r=await mediaServer('/Items',{SearchTerm:q,IncludeItemTypes:'Audio',Recursive:'true',Fields:'MediaSources,Path',Limit:30},env);
    if (!r.ok) throw Error('server unavailable');
    return ((await r.json()).Items || []).map(t=>({id:t.Id,title:t.Name,artist:(t.Artists || []).join(', '),album:t.Album || '',duration:(t.RunTimeTicks || 0)/10000000,format:t.MediaSources?.[0]?.Container}));
  }
  if (type==='plex') {
    const r=await mediaServer('/library/search',{query:q,type:10,limit:30},env);
    if (!r.ok) throw Error('server unavailable');
    return ((await r.json()).MediaContainer?.Metadata || []).filter(t=>t.type==='track').map(t=>({id:t.ratingKey,title:t.title,artist:t.grandparentTitle || '',album:t.parentTitle || '',duration:(t.duration || 0)/1000,format:t.Media?.[0]?.audioCodec}));
  }
  if (type!=='subsonic') throw Error('unknown server type');
  const r=await upstream('search3',{query:q,songCount:30,artistCount:0,albumCount:0},env);
  const data=(await r.json())['subsonic-response'];
  if (data?.status !== 'ok') throw Error('server unavailable');
  return (data.searchResult3?.song || []).map(t=>({id:String(t.id),title:t.title,artist:t.artist,album:t.album,duration:t.duration,format:t.suffix}));
}
async function streamLibrary(id,env,range) {
  const type=env.SERVER_TYPE || 'subsonic';
  if (type==='jellyfin') return mediaServer('/Audio/'+id+'/stream',{static:'true'},env,range);
  if (type==='plex') {
    const r=await mediaServer('/library/metadata/'+id,{},env);
    if (!r.ok) throw Error('track unavailable');
    const key=(await r.json()).MediaContainer?.Metadata?.[0]?.Media?.[0]?.Part?.[0]?.key;
    if (typeof key!=='string' || !/^\/library\/parts\/[A-Za-z0-9/_.,-]+$/.test(key) || key.includes('..')) throw Error('invalid part');
    return mediaServer(key,{},env,range);
  }
  if (type!=='subsonic') throw Error('unknown server type');
  return upstream('stream',{id,format:'raw'},env,range);
}
export default {async fetch(request,env) {
  const u=new URL(request.url);
  let hostname;
  try { hostname=selfFlacHostname(env.SELFFLAC_HOSTNAME); } catch { return json({error:'invalid_configuration'},503); }
  if (u.hostname !== hostname || request.method !== 'GET') return json({error:'not_found'},404);
  if (u.pathname === '/') return landing('selfflac');
  if (u.pathname === '/setup' || u.pathname === '/setup/') return selfFlacSetup();
  if (u.pathname === '/manifest.json') return json(manifest('selfflac'));
  try {
    if (u.pathname.startsWith('/media/')) {
      const id=decodeURIComponent(u.pathname.slice(7)), exp=Number(u.searchParams.get('exp')), sig=u.searchParams.get('sig');
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !sig || !Number.isSafeInteger(exp) || exp<Date.now() || exp>Date.now()+7200000) return json({error:'forbidden'},403);
      if (!await crypto.subtle.verify('HMAC',await mediaKey(env),unb64(sig),enc.encode(id+'.'+exp))) return json({error:'forbidden'},403);
      const r=await streamLibrary(id,env,request.headers.get('range'));
      const headers=new Headers(r.headers);
      for (const name of ['set-cookie','location','www-authenticate']) headers.delete(name);
      headers.set('cache-control','no-store');
      return new Response(r.body,{status:r.status,headers});
    }
    const denied=await verify(request);
    if (denied) return new Response(JSON.stringify({error:'ciel_auth',code:denied}),{status:denied==='unavailable'?503:401,headers:{'content-type':'application/json','www-authenticate':`Ciel error="${denied}"`,'cache-control':'no-store'}});
    if (u.pathname === '/search') {
      return json({tracks:await searchLibrary((u.searchParams.get('q') || '').slice(0,200),env)});
    }
    if (u.pathname.startsWith('/stream/')) {
      const id=decodeURIComponent(u.pathname.slice(8));
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return json({error:'not_found'},404);
      const probe=await streamLibrary(id,env,'bytes=0-11');
      const reader=probe.body?.getReader(), prefix=[];
      if (![200,206].includes(probe.status) || !reader) {
        await reader?.cancel();
        return json({error:'server_stream_unavailable'},503);
      }
      while (prefix.length<12) {
        const {value,done}=await reader.read();
        if (done) break;
        prefix.push(...value.slice(0,12-prefix.length));
      }
      await reader.cancel();
      const format=detectAudioFormat(Uint8Array.from(prefix));
      if (!format && !/^audio\//i.test(probe.headers.get('content-type') || '')) return json({error:'invalid_server_audio'},503);
      return json({url:u.origin+await signedMedia(id,env),...(format?{codec:format,container:format}:{}),manifest:'none',encrypted:false});
    }
    return json({error:'not_found'},404);
  } catch {return json({error:'server_not_configured_or_unavailable'},503);}
}};

export { searchLibrary, streamLibrary };
