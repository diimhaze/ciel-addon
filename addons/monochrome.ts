import { InstancePool } from '../upstream/monochrome/src/pool/instancePool.js';
import { fetchFromPool } from '../upstream/monochrome/src/pool/fetchFromPool.js';
import { mapHiFiTrackToAddon } from '../upstream/monochrome/src/transforms/trackMapper.js';
import { decodeStreamManifest } from '../upstream/monochrome/src/transforms/manifestDecoder.js';
import { protect, json } from '../shared/worker.js';
const pool = new InstancePool();
export default protect('monochrome',async (request,env) => {
  const url = new URL(request.url);
  const base = new URL(env.MONOCHROME_BASE_URL || 'https://tracks.monochrome.st');
  if (base.protocol !== 'https:') return json({error:'invalid_provider_configuration'},503);
  if (url.pathname === '/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0,200);
    if (!q) return json({tracks:[]});
    try {
      const search = new URL('/search/tracks',base);
      search.searchParams.set('q',q);
      search.searchParams.set('limit','15');
      const r = await fetch(search,{headers:{accept:'application/json'},signal:AbortSignal.timeout(6000)});
      if (r.ok) {
        const data:any = await r.json();
        return json({tracks:(data.tracks || []).slice(0,15).map(mapHiFiTrackToAddon)});
      }
    } catch {}
    const {data}:any = await fetchFromPool(pool,'/search/?s='+encodeURIComponent(q));
    return json({tracks:(data?.data?.items || data?.items || []).slice(0,15).map(mapHiFiTrackToAddon)});
  }
  if (url.pathname.startsWith('/stream/')) {
    const id = decodeURIComponent(url.pathname.slice(8));
    if (!/^\d+$/.test(id)) return json({error:'not_found'},404);
    const quality = ['LOSSLESS','HIGH','LOW'].includes(url.searchParams.get('quality') || '') ? url.searchParams.get('quality')! : 'LOSSLESS';
    if (id.length >= 15) return json({url:new URL('/track/'+id,base).toString(),manifest:'none',encrypted:false});
    const {data}:any = await fetchFromPool(pool,'/track/?id='+id+'&quality='+quality);
    const t = data?.data || data;
    const decoded = decodeStreamManifest(t.manifest,t.manifestMimeType || '',quality);
    return decoded.stream ? json(decoded.stream) : json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
});
