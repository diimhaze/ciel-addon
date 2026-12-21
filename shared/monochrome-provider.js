export function providerBase(raw) {
  const base = new URL(raw || 'https://monochrome-api.samidy.com');
  if (base.protocol !== 'https:' || base.username || base.password) throw Error('Invalid provider URL');
  return base;
}

export async function providerJson(base, path, params, fetcher = fetch) {
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetcher(url, {headers:{accept:'application/json'},signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw Error(`Provider HTTP ${response.status}`);
  return response.json();
}

export async function providerTracks(base, query, fetcher = fetch) {
  const paths=[['/search/tracks',{q:query,limit:'15'}], ['/search/',{s:query}]];
  if (base.hostname === 'monochrome-api.samidy.com') paths.reverse();
  for (const [path, params] of paths) {
    try {
      const data = await providerJson(base, path, params, fetcher);
      const tracks = data.tracks || data.data?.items;
      if (Array.isArray(tracks)) return tracks;
    } catch { /* Try the other supported API shape. */ }
  }
  throw Error('Provider search unavailable');
}
