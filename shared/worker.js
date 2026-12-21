import { guard } from './auth.js';
import catalog from '../catalog/addons.json' with { type: 'json' };
import { landing, setupPage } from './landing.js';
export function manifest(name, options={}) {
  const addon=catalog.addons.find(item=>item.id===name);
  if (!addon || addon.status !== 'deployed') throw Error('Addon is not registered for deployment: '+name);
  return {id:'party.ciel.'+name,name:addon.name,description:addon.description,tags:addon.tags,
    version:addon.version,supportedClients:addon.supportedClients,sources:addon.sources,extractor:addon.extractor,
    resources:['search','stream'],cielAuth:true,allowDownloads:false,...options};
}
export function json(data,status=200) {
  return Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
}
export function protect(name, handler, options={}) {
  return {async fetch(request,env,ctx) {
    const url = new URL(request.url);
    if (url.hostname !== name+'.ciel.party') return json({error:'not_found'},404);
    if (request.method !== 'GET') return json({error:'method_not_allowed'},405);
    if (url.pathname === '/') return landing(name);
    if (url.pathname === '/setup' || url.pathname === '/setup/') return setupPage(name);
    if (url.pathname === '/manifest.json') return json(manifest(name,options));
    const denied = await guard(request);
    if (denied) return denied;
    try { return await handler(request,env,ctx); }
    catch { return json({error:'upstream_unavailable'},502); }
  }};
}
