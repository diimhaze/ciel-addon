import upstream from '../upstream/loless/src/adapters/worker.js';
import { protect, json } from '../shared/worker.js';
import { encodeTrack, decodeTrack, bounded, findMatchingStream } from '../shared/hires-routing.js';
import { createFlacloFallback } from '../shared/flaclo-fallback.js';
import { probeFlac } from '../shared/audio-probe.js';
import { arcod } from '../upstream/hires/lib/providers/arcod.js';
import { pencari } from '../upstream/hires/lib/providers/pencari.js';
export default protect('loless',async (request,env) => {
  const url=new URL(request.url);
  const config={
    ...env, SECRET_ID:env.TRACK_ID_SECRET, PROVIDER_MODE:'multi'
  };
  const quality=(url.searchParams.get('quality') || 'LOSSLESS').toUpperCase();
  if (!['LOSSLESS','HIGH','LOW'].includes(quality)) return json({error:'invalid_quality'},400);
  if (url.pathname.startsWith('/stream/')) {
    const raw=decodeURIComponent(url.pathname.slice(8));
    const track=decodeTrack(raw);
    if (track?.id.startsWith('flaclo:') && env.FLACLO) {
      const stream=await bounded(createFlacloFallback(env.FLACLO).resolve(track.id),20000);
      return stream ? json(stream) : json({error:'upstream_unavailable'},502);
    }
    if (track?.id.startsWith('loless:')) {
      const nativeUrl=new URL('/stream/'+track.id.slice(7),url);
      nativeUrl.search=url.search;
      const response=await bounded(upstream.fetch(new Request(nativeUrl),config),12000);
      if (response?.ok) {
        const stream:any=await response.json();
        const lossless=quality==='LOSSLESS';
        if (stream.url && (!lossless || await probeFlac(stream.url))) return json(stream);
      }
      const diagnostics={};
      const sources=[arcod,pencari,...(env.FLACLO ? [createFlacloFallback(env.FLACLO)] : [])];
      const fallback=await findMatchingStream(track,'LOSSLESS',sources,diagnostics);
      return fallback ? json(fallback) : json({error:'upstream_unavailable',fallback:diagnostics},502);
    }
  }
  const response=await upstream.fetch(request,config);
  let emptySearch:any;
  if (response.ok && url.pathname==='/search') {
    const data:any=await response.json();
    emptySearch=data;
    if (data.tracks?.length) return json({...data,tracks:data.tracks.map((track:any)=>({...track,id:encodeTrack({...track,id:'loless:'+track.id})}))});
    if (!env.FLACLO) return json(data);
  }
  if ((emptySearch || response.status>=500 || (response.status===400 && !url.searchParams.has('quality'))) &&
      url.pathname==='/search' && url.searchParams.get('q')?.trim() && env.FLACLO) {
    const result:any=await bounded(createFlacloFallback(env.FLACLO).search(url.searchParams.get('q')!.slice(0,200)),10000);
    if (result?.tracks?.length) return json({tracks:result.tracks.map((track:any)=>({
      ...track,source:'FLAClo',id:encodeTrack(track)
    }))});
    if (emptySearch) return json(emptySearch);
  }
  if (response.status === 400 && url.pathname === '/search' && url.searchParams.get('q')?.trim()
      && !url.searchParams.has('quality')) return json({error:'upstream_unavailable'},502);
  return response;
},{checkValidLossless:true});
