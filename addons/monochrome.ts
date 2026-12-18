import { InstancePool } from '../upstream/monochrome/src/pool/instancePool.js';
import { fetchFromPool } from '../upstream/monochrome/src/pool/fetchFromPool.js';
import { mapHiFiTrackToAddon } from '../upstream/monochrome/src/transforms/trackMapper.js';
import { decodeStreamManifest } from '../upstream/monochrome/src/transforms/manifestDecoder.js';
import { protect, json } from '../shared/worker.js';
import { providerBase, providerJson, providerTracks } from '../shared/monochrome-provider.js';
import { encodeTrack, decodeTrack, bounded, findMatchingStream } from '../shared/hires-routing.js';
import { arcod } from '../upstream/hires/lib/providers/arcod.js';
import { pencari } from '../upstream/hires/lib/providers/pencari.js';
import { createFlacloFallback } from '../shared/flaclo-fallback.js';
const pool = new InstancePool();
function mapTrack(item:any) {
  const track=mapHiFiTrackToAddon(item);
  return {...track,id:encodeTrack({...track,id:'mono:'+track.id})};
}
export default protect('monochrome',async (request,env) => {
  const url = new URL(request.url);
  let base: URL;
  try { base=providerBase(env.MONOCHROME_BASE_URL); }
  catch { return json({error:'invalid_provider_configuration'},503); }
  if (url.pathname === '/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0,200);
    if (!q) return json({tracks:[]});
    try {
      let tracks:any[];
      try { tracks=await providerTracks(base,q); }
      catch (error) {
        if (env.MONOCHROME_BASE_URL) throw error;
        tracks=await providerTracks(providerBase('https://tracks.monochrome.st'),q);
      }
      return json({tracks:tracks.filter((t:any)=>t.id || t.trackId).slice(0,15).map(mapTrack)});
    } catch {}
    try {
      const result:any=await bounded(fetchFromPool(pool,'/search/?s='+encodeURIComponent(q)),4000);
      if (result) return json({tracks:(result.data?.data?.items || result.data?.items || []).slice(0,15).map(mapTrack)});
    } catch { /* Try the bound fallback service. */ }
    if (env.FLACLO) {
      const result:any=await bounded(createFlacloFallback(env.FLACLO).search(q),10000);
      if (result?.tracks?.length) return json({tracks:result.tracks.slice(0,15).map((t:any)=>({
        ...t,source:'FLAClo',id:encodeTrack(t)
      }))});
    }
    return json({error:'providers_unavailable'},503);
  }
  if (url.pathname.startsWith('/stream/')) {
    const raw=decodeURIComponent(url.pathname.slice(8));
    const track=decodeTrack(raw);
    if (track?.id.startsWith('flaclo:') && env.FLACLO) {
      const stream=await bounded(createFlacloFallback(env.FLACLO).resolve(track.id),20000);
      return stream ? json(stream) : json({error:'upstream_unavailable'},502);
    }
    const id=track?.id.startsWith('mono:') ? track.id.slice(5) : raw;
    if (!/^\d+$/.test(id)) return json({error:'not_found'},404);
    const requested=(url.searchParams.get('quality') || '').toUpperCase();
    const quality = ['LOSSLESS','HIGH','LOW'].includes(requested) ? requested : 'LOSSLESS';
    try {
      let data:any;
      try { data=await providerJson(base,'/track/',{id,quality}); }
      catch { data=(await bounded(fetchFromPool(pool,'/track/?id='+id+'&quality='+quality),7000))?.data; }
      const t=data?.data || data;
      const manifest=JSON.parse(atob(t.manifest));
      if (!manifest.encryptionType || manifest.encryptionType === 'NONE') {
        const decoded=decodeStreamManifest(t.manifest,t.manifestMimeType || '',quality);
        if (decoded.stream?.url.startsWith('https://')) return json(decoded.stream);
      }
    } catch { /* Try the same recording on the fallback providers. */ }
    const diagnostics={};
    const sources=[arcod,pencari,...(env.FLACLO ? [createFlacloFallback(env.FLACLO)] : [])];
    const fallback=track?.id.startsWith('mono:') ? await findMatchingStream(track,quality,sources,diagnostics) : null;
    return fallback ? json(fallback) : json({error:'upstream_unavailable',fallback:diagnostics},502);
  }
  return json({error:'not_found'},404);
});
