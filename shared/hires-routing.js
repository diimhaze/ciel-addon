import { b64, unb64 } from './auth.js';

const providers = new Set(['ar', 'pm']);
const validId = id => typeof id === 'string' && /^(ar:\d{1,20}|pm:[A-Za-z0-9_-]{3,40}|mono:\d{1,30}|flaclo:[A-Za-z0-9_-]{1,1500}|loless:track_[A-Za-z0-9_-]{10,120})$/.test(id);
const normalize = text => String(text || '').normalize('NFKD').toLowerCase()
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function encodeTrack(track) {
  if (!validId(track.id)) return track.id;
  const data = [track.id, String(track.title || '').slice(0, 200),
    String(track.artist || '').slice(0, 200), Number(track.duration) || 0];
  return 'v1.' + b64(new TextEncoder().encode(JSON.stringify(data)));
}

export function decodeTrack(id) {
  if (typeof id !== 'string' || !id.startsWith('v1.') || id.length > 3000) return null;
  try {
    const [source, title, artist, duration] = JSON.parse(new TextDecoder().decode(unb64(id.slice(3))));
    if (!validId(source) || typeof title !== 'string' || title.length > 200 ||
        typeof artist !== 'string' || artist.length > 200 || !Number.isFinite(duration) || duration < 0) return null;
    return { id: source, title, artist, duration };
  } catch { return null; }
}

export function sameRecording(a, b) {
  if (!normalize(a.title) || !normalize(a.artist)) return false;
  if (normalize(a.title) !== normalize(b.title) || normalize(a.artist) !== normalize(b.artist)) return false;
  return !a.duration || !b.duration || Math.abs(a.duration - b.duration) <= 5;
}

export async function bounded(promise, ms) {
  let timer;
  try {
    return await Promise.race([promise.catch(() => null), new Promise(resolve => {
      timer = setTimeout(() => resolve(null), ms);
    })]);
  } finally { clearTimeout(timer); }
}

export async function resolveTrack(track, quality, sources) {
  const sourceId = track.id.split(':')[0];
  if (!providers.has(sourceId)) return null;
  const primary = sources.find(source => source.id === sourceId);
  const alternate = sources.find(source => source.id !== sourceId);
  const stream = primary && await bounded(primary.resolve(track.id, quality), 15000);
  if (stream) return stream;
  if (!alternate || !track.title || !track.artist) return null;
  const results = await bounded(alternate.search(`${track.artist} ${track.title}`, quality), 5000);
  const match = results?.tracks?.find(row => validId(row.id) && row.id.startsWith(alternate.id + ':') && sameRecording(track, row));
  return match ? bounded(alternate.resolve(match.id, quality), 15000) : null;
}

export async function findMatchingStream(track, quality, sources, diagnostics = {}) {
  if (!track?.title || !track?.artist) return null;
  const attempts=sources.map(async source=>{
    const results=await bounded(source.search(`${track.artist} ${track.title}`,quality),source.searchMs || 8000);
    if (!results) { diagnostics[source.id]='search_unavailable'; return null; }
    const matches=results.tracks?.filter(row=>(source.validId ? source.validId(row.id) : validId(row.id)) && row.id.startsWith(source.id+':') && sameRecording(track,row)).slice(0,source.maxMatches || 3) || [];
    if (!matches.length) { diagnostics[source.id]='no_match'; return null; }
    let stream=null;
    try {
      stream=await Promise.any(matches.map(async match=>{
        const result=await bounded(source.resolve(match.id,quality),source.resolveMs || 16000);
        if (!result?.url?.startsWith('https://')) throw Error('No playable stream');
        return result;
      }));
    } catch { /* All matching recordings failed. */ }
    diagnostics[source.id]=stream?.url ? 'resolved' : 'stream_unavailable';
    return stream;
  });
  try {
    return await Promise.any(attempts.map(async attempt=>{
      const stream=await attempt;
      if (!stream?.url?.startsWith('https://')) throw Error('No matching stream');
      return stream;
    }));
  } catch { return null; }
}
