import upstream from '../upstream/signature/src/worker.js';
import { guard } from '../shared/auth.js';
import { json } from '../shared/worker.js';
import { landing, setupPage } from '../shared/landing.js';
export default {async fetch(request,env,ctx) {
  if (new URL(request.url).hostname !== 'signature.ciel.party') return json({error:'not_found'},404);
  if (request.method !== 'GET') return json({error:'method_not_allowed'},405);
  if (new URL(request.url).pathname === '/') return landing('signature');
  if (['/setup','/setup/'].includes(new URL(request.url).pathname)) return setupPage('signature');
  const denied = await guard(request);
  if (denied) return denied;
  if (new URL(request.url).pathname === '/v1/health') return json({ok:true,service:'Ciel Artist Signatures',version:'2.0.0'});
  return upstream.fetch(request,env,ctx);
}};
