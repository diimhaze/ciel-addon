import { tidal } from '../upstream/trueloss/lib/sources/tidal.js';
import { archive } from '../upstream/trueloss/lib/sources/archive.js';
import { protect, json } from '../shared/worker.js';
export default protect('trueloss',async request => {
  const url = new URL(request.url);
  if (url.pathname === '/search') {
    const q = (url.searchParams.get('q') || '').slice(0,200);
    const all = await Promise.allSettled([tidal.search(q),archive.search(q)]);
    return json({tracks:all.flatMap(r=>r.status==='fulfilled'?r.value:[])});
  }
  if (url.pathname.startsWith('/stream/')) {
    const id = decodeURIComponent(url.pathname.slice(8));
    if (/^tidal:\d+$/.test(id)) return json(await tidal.resolve(id.slice(6),url.searchParams.get('quality') || 'LOSSLESS'));
    const m = /^archive:([A-Za-z0-9_.-]+):([A-Za-z0-9_-]+)$/.exec(id);
    if (m) return json(await archive.resolve(Buffer.from(m[2],'base64url').toString(),'LOSSLESS',{identifier:m[1]}));
  }
  return json({error:'not_found'},404);
});
