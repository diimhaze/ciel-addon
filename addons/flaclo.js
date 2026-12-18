import upstream from '../upstream/flaclo/src/index.js';
import { guard, b64, unb64 } from '../shared/auth.js';
import { manifest, json } from '../shared/worker.js';
import { landing, setupPage } from '../shared/landing.js';
const enc=new TextEncoder();
async function key(env) {
  if (!env.MEDIA_KEY) throw Error('media key missing');
  return crypto.subtle.importKey('raw',unb64(env.MEDIA_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
function message(url,exp) { return enc.encode(url.hostname+url.pathname+url.search+'\n'+exp); }
async function handleFlaclo(request,env,ctx,internal=false) {
  const url=new URL(request.url);
  if (url.hostname !== 'flaclo.ciel.party') return json({error:'not_found'},404);
  try {
    if (url.pathname.startsWith('/play/pm/') && ['GET','HEAD'].includes(request.method)) {
      const exp=Number(url.searchParams.get('ciel_exp')), sig=url.searchParams.get('ciel_sig');
      url.searchParams.delete('ciel_exp'); url.searchParams.delete('ciel_sig');
      if (!sig || !Number.isSafeInteger(exp) || exp<Date.now() || exp>Date.now()+7200000 ||
          !await crypto.subtle.verify('HMAC',await key(env),unb64(sig),message(url,exp))) return json({error:'forbidden'},403);
      return upstream.fetch(new Request(url,request),env,ctx);
    }
    if (request.method !== 'GET') return json({error:'method_not_allowed'},405);
    if (!internal && url.pathname === '/') return landing('flaclo');
    if (!internal && (url.pathname === '/setup' || url.pathname === '/setup/')) return setupPage('flaclo');
    if (url.pathname === '/manifest.json') return json(manifest('flaclo',{
  settings:[{key:'quality',default:'auto',options:[
    {value:'auto',label:'Auto'},{value:'lossless',label:'Lossless'},
    {value:'hires',label:'Hi-Res'},{value:'strict',label:'Strict FLAC'}]}]
    }));
    if (internal && url.pathname !== '/search' && !url.pathname.startsWith('/stream/')) return json({error:'not_found'},404);
    const denied=internal ? null : await guard(request);
    if (denied) return denied;
    if (url.pathname !== '/search' && !url.pathname.startsWith('/stream/')) return json({error:'not_found'},404);
    const response=await upstream.fetch(request,env,ctx);
    if (!response.ok || !url.pathname.startsWith('/stream/')) return response;
    const data=await response.json();
    if (typeof data.url === 'string') {
      const media=new URL(data.url,url);
      if (media.origin===url.origin && media.pathname.startsWith('/play/pm/')) {
        const exp=Date.now()+7200000;
        const sig=b64(await crypto.subtle.sign('HMAC',await key(env),message(media,exp)));
        media.searchParams.set('ciel_exp',String(exp)); media.searchParams.set('ciel_sig',sig);
        data.url=media.toString();
      }
    }
    return json(data);
  } catch { return json({error:'upstream_unavailable'},502); }
}

export const handleFlacloInternal = (request,env,ctx) => handleFlaclo(request,env,ctx,true);
export default {fetch:(request,env,ctx)=>handleFlaclo(request,env,ctx)};
