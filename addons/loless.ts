import upstream from '../upstream/loless/src/adapters/worker.js';
import { protect, json } from '../shared/worker.js';
export default protect('loless',async (request,env) => {
  const url=new URL(request.url);
  const response=await upstream.fetch(request,{
    ...env, SECRET_ID:env.TRACK_ID_SECRET, PROVIDER_MODE:'multi'
  });
  if (response.status === 400 && url.pathname === '/search' && url.searchParams.get('q')?.trim()
      && !url.searchParams.has('quality')) return json({error:'upstream_unavailable'},502);
  return response;
},{checkValidLossless:true});
