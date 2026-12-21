// The service binding invokes FLAClo's private entrypoint.
export function createFlacloFallback(worker) { return {
  id:'flaclo', searchMs:10000, resolveMs:20000, maxMatches:1,
  validId:id=>typeof id === 'string' && /^flaclo:[A-Za-z0-9_-]{1,2048}$/.test(id),
  async search(query) {
    const url=new URL('https://flaclo.ciel.party/search');
    url.searchParams.set('q',query);
    url.searchParams.set('quality','strict');
    const response=await worker.fetch(new Request(url),{},{});
    if (!response.ok) return null;
    const data=await response.json();
    return {tracks:(data.tracks || []).map(track=>({...track,id:'flaclo:'+track.id}))};
  },
  async resolve(id) {
    if (!this.validId(id)) return null;
    const raw=id.slice('flaclo:'.length);
    const response=await worker.fetch(new Request('https://flaclo.ciel.party/stream/'+raw+'?quality=strict'),{},{});
    if (!response.ok) return null;
    const stream=await response.json();
    if (typeof stream.url !== 'string' || stream.encrypted === true || (stream.codec || stream.format) !== 'flac') return null;
    const url=new URL(stream.url);
    const signedProxy=url.hostname === 'flaclo.ciel.party' && url.pathname.startsWith('/play/pm/') &&
      url.searchParams.has('ciel_sig') && url.searchParams.has('ciel_exp');
    if (url.protocol !== 'https:' || (!signedProxy && (url.hostname === 'ciel.party' || url.hostname.endsWith('.ciel.party')))) return null;
    return stream;
  },
}; }
