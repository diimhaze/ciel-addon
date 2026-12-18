export function detectAudioFormat(bytes) {
  const text=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
  if (text(0,4)==='fLaC') return 'flac';
  if (text(4,8)==='ftyp') return 'm4a';
  if (text(0,3)==='ID3' || (bytes[0]===0xff && (bytes[1]&0xe0)===0xe0)) return 'mp3';
  if (text(0,4)==='OggS') return 'ogg';
  if (text(0,4)==='RIFF' && text(8,12)==='WAVE') return 'wav';
  return null;
}

export async function probeFlac(rawUrl, fetcher = fetch) {
  let url;
  try { url=new URL(rawUrl); } catch { return false; }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  try {
    const response=await fetcher(url,{headers:{range:'bytes=0-3'},signal:AbortSignal.timeout(5000)});
    const reader=response.body?.getReader();
    if (![200,206].includes(response.status) || !reader) { await reader?.cancel(); return false; }
    const prefix=[];
    while (prefix.length<4) {
      const {value,done}=await reader.read();
      if (done) break;
      prefix.push(...value.slice(0,4-prefix.length));
    }
    await reader.cancel();
    return String.fromCharCode(...prefix)==='fLaC';
  } catch { return false; }
}
