import { searchAll, resolveStream } from '../upstream/hires/lib/router.js';
import { protect, json } from '../shared/worker.js';
export default protect('hires',async request => {
  const url = new URL(request.url);
  if (url.pathname === '/search') return json({tracks:(await searchAll(url.searchParams.get('q'),url.searchParams.get('quality'))).tracks});
  if (url.pathname.startsWith('/stream/')) {
    const stream = await resolveStream(decodeURIComponent(url.pathname.slice(8)),url.searchParams.get('quality'));
    return stream ? json(stream) : json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
},{checkValidLossless:true,settings:[{key:'quality',default:'lossless',options:[
  {value:'lossless',label:'Lossless'},{value:'high',label:'High'},{value:'low',label:'Low'}]}]});
