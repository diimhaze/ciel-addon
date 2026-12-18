import { InstancePool } from '../upstream/monochrome/src/pool/instancePool.js';
import { fetchFromPool } from '../upstream/monochrome/src/pool/fetchFromPool.js';
import { mapHiFiTrackToAddon } from '../upstream/monochrome/src/transforms/trackMapper.js';
import { decodeStreamManifest } from '../upstream/monochrome/src/transforms/manifestDecoder.js';
import { protect, json } from '../shared/worker.js';
import { providerBase, providerJson, providerTracks } from '../shared/monochrome-provider.js';
const pool = new InstancePool();
export default protect('monochrome',async (request,env) => {
  const url = new URL(request.url);
  let base: URL;
  try { base=providerBase(env.MONOCHROME_BASE_URL); }
  catch { return json({error:'invalid_provider_configuration'},503); }
  if (url.pathname === '/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0,200);
    if (!q) return json({tracks:[]});
    try {
      const tracks=await providerTracks(base,q);
      return json({tracks:tracks.filter((t:any)=>t.id || t.trackId).slice(0,15).map(mapHiFiTrackToAddon)});
    } catch {}
    const {data}:any = await fetchFromPool(pool,'/search/?s='+encodeURIComponent(q));
    return json({tracks:(data?.data?.items || data?.items || []).slice(0,15).map(mapHiFiTrackToAddon)});
  }
  if (url.pathname.startsWith('/stream/')) {
    const id = decodeURIComponent(url.pathname.slice(8));
    if (!/^\d+$/.test(id)) return json({error:'not_found'},404);
    const requested=(url.searchParams.get('quality') || '').toUpperCase();
    const quality = ['LOSSLESS','HIGH','LOW'].includes(requested) ? requested : 'LOSSLESS';
    let data:any;
    try { data=await providerJson(base,'/track/',{id,quality}); }
    catch { ({data}=await fetchFromPool(pool,'/track/?id='+id+'&quality='+quality)); }
    const t = data?.data || data;
    try {
      const manifest=JSON.parse(atob(t.manifest));
      if (manifest.encryptionType && manifest.encryptionType !== 'NONE') return json({error:'encrypted_stream'},404);
    } catch { return json({error:'invalid_stream_manifest'},502); }
    const decoded = decodeStreamManifest(t.manifest,t.manifestMimeType || '',quality);
    return decoded.stream?.url.startsWith('https://') ? json(decoded.stream) : json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
});
