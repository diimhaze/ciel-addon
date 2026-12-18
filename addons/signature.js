import upstream from '../upstream/signature/src/worker.js';
import { guard } from '../shared/auth.js';
import { json } from '../shared/worker.js';
export default {async fetch(request,env,ctx) {
  if (new URL(request.url).hostname !== 'signature.ciel.party') return json({error:'not_found'},404);
  if (request.method !== 'GET') return json({error:'method_not_allowed'},405);
  const denied = await guard(request);
  if (denied) return denied;
  if (new URL(request.url).pathname === '/v1/health') return json({ok:true,service:'Ciel Artist Signatures',version:'2.0.0'});
  if (new URL(request.url).pathname === '/') return json({service:'Ciel Artist Signatures',version:'1.0.0',endpoints:['/v1/health','/v1/signatures?artist=']});
  return upstream.fetch(request,env,ctx);
}};
