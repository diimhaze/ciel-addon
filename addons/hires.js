import { searchAll, resolveStream } from '../upstream/hires/lib/router.js';
import { arcod } from '../upstream/hires/lib/providers/arcod.js';
import { pencari } from '../upstream/hires/lib/providers/pencari.js';
import { encodeTrack, decodeTrack, resolveTrack, bounded } from '../shared/hires-routing.js';
import { createFlacloFallback } from '../shared/flaclo-fallback.js';
import { protect, json } from '../shared/worker.js';
export default protect('hires',async (request,env) => {
  const url = new URL(request.url);
  if (url.pathname === '/search') {
    const result=await searchAll(url.searchParams.get('q'),url.searchParams.get('quality'));
    let tracks=result.tracks;
    if (!tracks.length && env.FLACLO && url.searchParams.get('q')?.trim()) {
      const fallback=await bounded(createFlacloFallback(env.FLACLO).search(url.searchParams.get('q').slice(0,200)),10000);
      tracks=(fallback?.tracks || []).map(track=>({...track,source:'FLAClo'}));
    }
    return json({tracks:tracks.map(track=>({...track,id:encodeTrack(track)}))});
  }
  if (url.pathname.startsWith('/stream/')) {
    const id=decodeURIComponent(url.pathname.slice(8)), quality=url.searchParams.get('quality');
    const track=decodeTrack(id);
    const sources=[arcod,pencari,...(env.FLACLO?[createFlacloFallback(env.FLACLO)]:[])];
    const stream = track ? await resolveTrack(track,quality,sources) : await resolveStream(id,quality);
    return stream ? json(stream) : json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
},{checkValidLossless:true,settings:[{key:'quality',default:'lossless',options:[
  {value:'lossless',label:'Lossless'},{value:'high',label:'High'},{value:'low',label:'Low'}]}]});
