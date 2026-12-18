import catalog from '../catalog/addons.json' with { type: 'json' };
import {pairingSteps, setupGuides} from './setup-guides.js';

const escape = text => String(text).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]);

const styles = `<style>
:root{color-scheme:dark;--bg:#101218;--panel:#1a1e27;--text:#edf0f7;--muted:#adb6c9;--accent:#9ebaff;--line:#343b4b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 system-ui,sans-serif}
main{max-width:850px;margin:0 auto;padding:40px 22px 64px}h1,h2,h3{line-height:1.25}h1{font-size:clamp(2rem,5vw,3rem);margin:0 0 12px}
h2{margin-top:32px}a{color:var(--accent);text-underline-offset:3px}a:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
p,li{overflow-wrap:anywhere}code,pre{background:var(--panel);border:1px solid var(--line);border-radius:6px}code{padding:2px 5px}pre{padding:14px;overflow:auto}pre code{border:0;padding:0}
.notice{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px 20px}.muted{color:var(--muted)}
.button{display:inline-block;background:var(--accent);color:#101218;padding:9px 16px;border-radius:9px;text-decoration:none;font-weight:650}
</style>`;
const head = title => '<!doctype html><html lang="en"><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title>'+styles;
const htmlResponse = html => new Response(html, {headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
  'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options':'nosniff'}});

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
  return htmlResponse(head(addon.name)+
    '<main><h1>'+escape(addon.name)+'</h1><p>'+escape(addon.description)+'</p>'+
    '<p><a class="button" href="/setup">'+(id==='selfflac'?'Read the Self FLAC setup guide':'View setup guide')+'</a></p>'+
    '<p>Version '+escape(addon.version)+'</p><p>Supported clients '+escape(addon.supportedClients.join(', '))+'</p>'+
    '<h2>'+ (addon.type==='audio'?'Audio sources':'Metadata sources') +'</h2><ul>'+sources+'</ul>'+
    '<h2>Extraction method</h2><p>'+escape(addon.extractor)+'</p>'+
    '<p>Tags '+escape(addon.tags.join(', '))+'</p><h2>Endpoints</h2><ul>'+routes+'</ul>'+
    (settings?'<h2>Settings</h2><ul>'+settings+'</ul>':'')+
    '<h2>Authentication</h2><p>Official Ciel Android and TV builds verify automatically on supported hardware. '+
    'Other devices can pair in Ciel Settings using a one-time code. Ciel sends a signed token and proof for protected requests.</p>'+
    '<p><a href="https://github.com/diimhaze/ciel-addon">Ciel addon source</a></p></main></html>');
}

export function setupPage(id) {
  if (id==='selfflac') return selfFlacSetup();
  const addon=catalog.addons.find(a=>a.id===id && a.status==='deployed');
  const guide=setupGuides[id];
  if (!addon || !guide) return new Response('Not found',{status:404});
  const list=items=>'<ul>'+items.map(item=>'<li>'+escape(item)+'</li>').join('')+'</ul>';
  const steps=items=>'<ol>'+items.map(item=>'<li>'+escape(item)+'</li>').join('')+'</ol>';
  return htmlResponse(head(addon.name+' setup')+'<main><p><a href="/">← '+escape(addon.name)+'</a></p>'+
    '<h1>'+escape(addon.name)+' setup</h1><p class="notice">'+escape(guide.summary)+'</p>'+
    (guide.unnecessary?'': '<h2>Pair your Ciel device</h2>'+steps(pairingSteps))+
    (guide.client.length?'<h2>Use in Ciel</h2>'+steps(guide.client):'')+
    (guide.operator.length?'<h2>Operator configuration</h2>'+list(guide.operator)+
      '<p>Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.</p>':'')+
    '<h2>Troubleshooting</h2>'+list(guide.help)+
    '<p><a href="https://github.com/diimhaze/ciel-addon/blob/main/docs/addon-setup.md">Repository setup guide</a> · <a href="/">Back to addon</a></p></main></html>');
}

export function selfFlacSetup() {
  return htmlResponse(head('Ciel Self FLAC setup')+`<main>
<p><a href="/">← Self FLAC</a></p><h1>Set up Ciel Self FLAC</h1>
<p class="muted">Connect your own Plex, Jellyfin or Subsonic-compatible music library to Ciel.</p>
<div class="notice"><strong>Before you start</strong><p>You need a running music server with music you are authorized to stream, an HTTPS address reachable from Cloudflare Workers, and a Cloudflare account with a domain zone. This endpoint connects to the server configured by its operator. Adding it in Ciel alone does not connect your personal library.</p></div>
<h2>1. Prepare your music server</h2>
<p>Install and configure your server, scan your music library and confirm you can play a track. Use a dedicated account or token with read-only music access wherever your server supports it. Make the server reachable over HTTPS from the Worker. A private LAN address or localhost will not work directly. If using a tunnel or reverse proxy, secure it and expose only the necessary server.</p>
<h2>2. Choose the server type</h2>
<ul><li><strong>Jellyfin</strong> uses the server base URL and an API token for a user with library access.</li>
<li><strong>Plex</strong> uses the server base URL and a Plex token that can access the music library.</li>
<li><strong>Subsonic</strong> includes Navidrome and compatible servers. Use the base URL, username and password. The Worker sends salted Subsonic authentication.</li></ul>
<p>Use the base URL including any required path prefix, for example <code>https://music.example.com</code>. Do not put credentials in the URL.</p>
<h2>3. Deploy your Worker</h2>
<p>Clone the <a href="https://github.com/diimhaze/ciel-addon">Ciel addon repository</a> and install Node.js and npm. In the repository directory, run <code>npm ci</code>, <code>npm test</code> and <code>npm run build</code>.</p>
<p>Set the following environment variables in your local shell or deployment environment. Choose a hostname in your own active Cloudflare zone and a unique Worker name. The API token needs permission to edit Workers and attach the custom domain to that zone.</p>
<pre><code>CLOUDFLARE_ACCOUNT_ID=your_account_id
CLOUDFLARE_ZONE_ID=your_zone_id
CLOUDFLARE_API_TOKEN=your_scoped_api_token
SELFFLAC_HOSTNAME=music.example.com
SELFFLAC_WORKER_NAME=my-ciel-self-flac</code></pre>
<p>With those variables set, run <code>node tools/deploy.mjs selfflac</code>. Cloudflare attaches the custom domain. If the hostname already has a conflicting DNS record, choose another hostname or resolve the conflict in Cloudflare first.</p>
<h2>4. Configure server access</h2>
<p>In Cloudflare, open Workers &amp; Pages → your Worker → Settings → Variables and Secrets. Add these bindings as secrets and deploy the changes.</p>
<ul><li><code>SERVER_TYPE</code> — <code>jellyfin</code>, <code>plex</code> or <code>subsonic</code>.</li>
<li><code>SERVER_URL</code> — the reachable HTTPS server base URL.</li>
<li><code>SERVER_PASSWORD</code> — Jellyfin API token, Plex token or Subsonic password.</li>
<li><code>SERVER_USER</code> — Subsonic username, required for Subsonic.</li>
<li><code>MEDIA_KEY</code> — a random 32-byte base64url key used to sign temporary playback links.</li></ul>
<p>Generate a key locally with <code>node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"</code>. Keep all credentials and the key out of source control. Keep the deployment hostname binding <code>SELFFLAC_HOSTNAME</code> intact.</p>
<h2>5. Pair and add to Ciel</h2>
<p>Official Ciel Android and Android TV builds verify automatically on supported hardware. If verification is unavailable, obtain a one-time code from the Ciel operator and choose Pair Ciel device in Settings. Desktop also requires a code. Add your Worker’s HTTPS URL as an addon if it is not already listed. Search for a track in your library and play it.</p>
<p>Verification uses the Ciel authentication service. The public <code>selfflac.ciel.party</code> address is managed by the Ciel operator, so you cannot change its server settings from the app.</p>
<h2>6. Troubleshoot</h2>
<ul><li><strong>401 / ciel_auth</strong> — pair the device, check that the app is up to date and verify the device clock.</li>
<li><strong>503 / server_not_configured_or_unavailable</strong> — check the Worker bindings, HTTPS reachability, server credentials and server type.</li>
<li><strong>No results</strong> — verify the account can see the music library and that the server has finished scanning.</li>
<li><strong>Playback fails</strong> — verify the server can stream the track and supports byte-range requests. Check Worker logs without logging credentials.</li></ul>
<h2>Privacy and access</h2>
<p class="notice">Any paired Ciel device that knows your addon URL can request its library. This implementation has no per-owner device allowlist. Use a restricted server account and keep the URL private. Playback links are signed and expire after two hours; anyone holding a valid link can use it during that period.</p>
<p><a href="https://github.com/diimhaze/ciel-addon/blob/main/docs/selfflac-setup.md">View the repository guide</a> · <a href="/">Back to Self FLAC</a></p>
</main></html>`);
}
