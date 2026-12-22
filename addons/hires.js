import { searchAll, resolveStream } from '../upstream/hires/lib/router.js';
import { arcod } from '../upstream/hires/lib/providers/arcod.js';
import { pencari } from '../upstream/hires/lib/providers/pencari.js';
import { encodeTrack, decodeTrack, resolveTrack } from '../shared/hires-routing.js';
import { protect, json } from '../shared/worker.js';
export default protect('hires',async request => {
  const url = new URL(request.url);
  if (url.pathname === '/search') {
    const result=await searchAll(url.searchParams.get('q'),url.searchParams.get('quality'));
    return json({tracks:result.tracks.map(track=>({...track,id:encodeTrack(track)}))});
  }
  if (url.pathname.startsWith('/stream/')) {
    const id=decodeURIComponent(url.pathname.slice(8)), quality=url.searchParams.get('quality');
    const track=decodeTrack(id);
    const sources=[arcod,pencari];
    const stream = track ? await resolveTrack(track,quality,sources) : await resolveStream(id,quality);
    return stream ? json(stream) : json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
},{checkValidLossless:true,settings:[{key:'quality',default:'lossless',options:[
  {value:'lossless',label:'Lossless'},{value:'high',label:'High'},{value:'low',label:'Low'}]}]});
