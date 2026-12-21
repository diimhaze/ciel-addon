const enc = new TextEncoder();
export const ISSUER = 'https://addon-auth.ciel.party';
export const AUDIENCE = 'ciel-addons';
export const b64 = bytes => {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export function unb64(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) throw Error('invalid encoding');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
export const hash = async s => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const decode = s => JSON.parse(new TextDecoder().decode(unb64(s)));
let keys = new Map(), loaded = 0, attempted = 0, loading;
async function keyFor(kid) {
  const now = Date.now();
  if (now - loaded > 3600000 || (!keys.has(kid) && now - attempted > 300000)) {
    attempted = now;
    loading ??= (async () => {
      const r = await fetch(ISSUER + '/.well-known/jwks.json', { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw Error('key service unavailable');
      const data = await r.json(), next = new Map();
      for (const k of data.keys ?? []) {
        if (k.kty !== 'OKP' || k.crv !== 'Ed25519' || !k.kid || !k.x) continue;
        next.set(k.kid, await crypto.subtle.importKey('jwk', {kty:'OKP',crv:'Ed25519',x:k.x}, 'Ed25519', false, ['verify']));
      }
      if (!next.size) throw Error('empty key set');
      keys = next;
      loaded = Date.now();
    })().finally(() => { loading = null; });
    await loading;
  }
  return keys.get(kid);
}
export async function verify(request) {
  const token = request.headers.get('X-Ciel-Token'), proof = request.headers.get('X-Ciel-Proof');
  if (!token || !proof) return 'missing';
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || token.length > 4096) return 'invalid_token';
    const h = decode(parts[0]);
    if (h.alg !== 'EdDSA' || typeof h.kid !== 'string') return 'invalid_token';
    let key;
    try { key = await keyFor(h.kid); } catch { return 'unavailable'; }
    if (!key || !await crypto.subtle.verify('Ed25519', key, unb64(parts[2]), enc.encode(parts[0]+'.'+parts[1]))) return 'invalid_token';
    const c = decode(parts[1]), now = Math.floor(Date.now()/1000);
    if (c.iss !== ISSUER || c.aud !== AUDIENCE || c.sl !== 'paired' ||
        !Number.isFinite(c.exp) || !Number.isFinite(c.iat) || c.iat > now+30 || c.exp > c.iat+3600) return 'invalid_token';
    if (c.exp <= now) return 'expired';
    const j = c.cnf?.jwk;
    if (j?.kty !== 'EC' || j.crv !== 'P-256' || !j.x || !j.y) return 'invalid_token';
    const m = /^v1\.(\d{10,16})\.([A-Za-z0-9_-]{86})$/.exec(proof);
    if (!m) return 'invalid_proof';
    if (Math.abs(Date.now()-Number(m[1])) > 120000) return 'stale_proof';
    const pub = await crypto.subtle.importKey('jwk', {kty:'EC',crv:'P-256',x:j.x,y:j.y}, {name:'ECDSA',namedCurve:'P-256'}, false, ['verify']);
    const host = new URL(request.url).hostname.toLowerCase().replace(/\.$/,'');
    const message = `ciel-addon-proof/v1\n${host}\n${m[1]}\n${await hash(token)}`;
    return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'}, pub, unb64(m[2]), enc.encode(message)) ? null : 'invalid_proof';
  } catch { return 'invalid_token'; }
}
export async function guard(request) {
  const error = await verify(request);
  if (!error) return null;
  return new Response(JSON.stringify({error:'ciel_auth',code:error}), {
    status:error === 'unavailable' ? 503 : 401,
    headers:{'content-type':'application/json','cache-control':'no-store','www-authenticate':`Ciel error="${error}"`},
  });
}
