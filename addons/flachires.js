import { createHash } from 'node:crypto';
import { protect, json } from '../shared/worker.js';
import { encodeTrack, decodeTrack, bounded } from '../shared/hires-routing.js';
import { createFlacloFallback } from '../shared/flaclo-fallback.js';
const md5 = s => createHash('md5').update(s).digest('hex');
async function qobuz(path, params, env) {
  if (!env.QOBUZ_APP_ID || !env.QOBUZ_USER_TOKEN) throw Error('not configured');
  const url = new URL('https://www.qobuz.com/api.json/0.2/'+path);
  for (const [k,v] of Object.entries({...params,app_id:env.QOBUZ_APP_ID})) url.searchParams.set(k,String(v));
  const r = await fetch(url,{headers:{'X-App-Id':env.QOBUZ_APP_ID,'X-User-Auth-Token':env.QOBUZ_USER_TOKEN},signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw Error('provider unavailable');
  return r.json();
}
async function tidal(path, params, env) {
  if (!env.TIDAL_ACCESS_TOKEN) throw Error('not configured');
  const url = new URL('https://api.tidal.com/v1/'+path);
  for (const [k,v] of Object.entries({...params,countryCode:env.TIDAL_COUNTRY || 'US'})) url.searchParams.set(k,String(v));
  const r = await fetch(url,{headers:{Authorization:'Bearer '+env.TIDAL_ACCESS_TOKEN},signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw Error('provider unavailable');
  return r.json();
}
export default protect('flachires',async (request,env) => {
  const u = new URL(request.url);
  if (u.pathname === '/search') {
    const q = (u.searchParams.get('q') || '').slice(0,200);
    if (!q) return json({tracks:[]});
    const [a,b] = await Promise.allSettled([qobuz('track/search',{query:q,limit:25},env),tidal('search/tracks',{query:q,limit:25},env)]);
    const rows = [];
    if (a.status === 'fulfilled') for (const t of a.value.tracks?.items || []) {
      if (t.id && t.title && t.streamable !== false) rows.push({id:'qobuz:'+t.id,title:t.title,artist:t.performer?.name || t.album?.artist?.name || '',album:t.album?.title || '',duration:t.duration,artworkURL:t.album?.image?.large,format:'flac',audioQuality:t.hires?'HI_RES_LOSSLESS':'LOSSLESS'});
    }
    if (b.status === 'fulfilled') for (const t of b.value.items || []) {
      if (t.id && t.title) rows.push({id:'tidal:'+t.id,title:t.title,artist:(t.artists || []).map(a=>a.name).join(', '),album:t.album?.title || '',duration:t.duration,artworkURL:t.album?.cover?'https://resources.tidal.com/images/'+t.album.cover.replace(/-/g,'/')+'/640x640.jpg':null,format:'flac',audioQuality:t.audioQuality || 'LOSSLESS'});
    }
    if (a.status==='rejected' && b.status==='rejected') {
      const fallback=env.FLACLO && await bounded(createFlacloFallback(env.FLACLO).search(q),10000);
      if (fallback?.tracks?.length) return json({tracks:fallback.tracks.map(t=>({...t,source:'FLAClo',id:encodeTrack(t)}))});
      return json({error:'providers_not_configured_or_unavailable'},503);
    }
    return json({tracks:rows});
  }
  if (u.pathname.startsWith('/stream/')) {
    const track=decodeTrack(decodeURIComponent(u.pathname.slice(8)));
    if (track?.id.startsWith('flaclo:') && env.FLACLO) {
      const stream=await bounded(createFlacloFallback(env.FLACLO).resolve(track.id),20000);
      return stream ? json(stream) : json({error:'upstream_unavailable'},502);
    }
  }
  const m = /^\/stream\/(qobuz|tidal):(\d+)$/.exec(decodeURIComponent(u.pathname));
  if (m?.[1] === 'qobuz' && env.QOBUZ_APP_SECRET) {
    const id=m[2], ts=String(Math.floor(Date.now()/1000));
    for (const format of [27,7,6]) {
      try {
        const sig=md5('trackgetFileUrlformat_id'+format+'intentstreamtrack_id'+id+ts+env.QOBUZ_APP_SECRET);
        const r=await qobuz('track/getFileUrl',{track_id:id,format_id:format,intent:'stream',request_ts:ts,request_sig:sig},env);
        if (r.url?.startsWith('https://') && !r.restrictions?.length) return json({url:r.url,codec:'flac',container:'flac',manifest:'none',encrypted:false,bitDepth:r.bit_depth,sampleRate:r.sampling_rate ? r.sampling_rate*1000 : undefined});
      } catch {}
    }
  }
  if (m?.[1] === 'tidal') {
    const r=await tidal('tracks/'+m[2]+'/playbackinfopostpaywall',{playbackmode:'STREAM',assetpresentation:'FULL',audioquality:'HI_RES_LOSSLESS'},env);
    const manifest=JSON.parse(atob(r.manifest));
    if (manifest.encryptionType === 'NONE' && manifest.urls?.[0]?.startsWith('https://')) return json({url:manifest.urls[0],codec:'flac',container:'flac',manifest:'none',encrypted:false,bitDepth:r.bitDepth,sampleRate:r.sampleRate});
  }
  return json({error:'not_found'},404);
});
