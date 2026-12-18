import catalog from '../catalog/addons.json' with { type: 'json' };

const escape = text => String(text).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]);

// Public documentation only. Search, streams and signature lookups remain paired.
export function landing(id) {
  const addon=catalog.addons.find(a=>a.id===id && a.status==='deployed');
  if (!addon) return new Response('Not found',{status:404});
  const routes=addon.type==='artist-metadata'
    ? '<li><code>GET /v1/health</code></li><li><code>GET /v1/signatures?artist=NAME</code></li>'
    : '<li><a href="/manifest.json">Public manifest</a></li><li><code>GET /search?q=QUERY</code></li><li><code>GET /stream/TRACK_ID</code></li>';
  const settings=addon.settings.map(s=>'<li>'+escape(s.key)+': '+escape(s.options.join(', '))+
    ' (default '+escape(s.default)+')</li>').join('');
  const sources=addon.sources.map(s=>'<li>'+(s.url
    ? '<a href="'+escape(s.url)+'">'+escape(s.name)+'</a>' : escape(s.name))+'</li>').join('');
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(addon.name)+'</title>'+
    '<main><h1>'+escape(addon.name)+'</h1><p>'+escape(addon.description)+'</p>'+
    '<p>Version '+escape(addon.version)+'</p><p>Supported clients '+escape(addon.supportedClients.join(', '))+'</p>'+
    '<h2>'+ (addon.type==='audio'?'Audio sources':'Metadata sources') +'</h2><ul>'+sources+'</ul>'+
    '<h2>Extraction method</h2><p>'+escape(addon.extractor)+'</p>'+
    '<p>Tags '+escape(addon.tags.join(', '))+'</p><h2>Endpoints</h2><ul>'+routes+'</ul>'+
    (settings?'<h2>Settings</h2><ul>'+settings+'</ul>':'')+
    '<h2>Authentication</h2><p>Pair your device in Ciel Settings. Ciel sends a signed token and proof for protected requests. '+
    'A pairing code is entered in Ciel, never in a URL.</p>'+
    '<p><a href="https://github.com/diimhaze/ciel-addon">Ciel addon source and setup</a></p></main></html>',{
    headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
      'content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'x-content-type-options':'nosniff'}
  });
}
