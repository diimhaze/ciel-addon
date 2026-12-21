// Internet Archive adapter for Ciel Flawwless. Audio is never transcoded.
const IA = 'https://archive.org';
const validId = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(id) && !id.includes('..');
const number = value => {
  const n=Number(value);
  return value !== null && value !== '' && Number.isFinite(n) && n>0 ? n : null;
};
export function durationSeconds(value) {
  if (typeof value==='string' && /^\d+(?::\d+){1,2}(?:\.\d+)?$/.test(value)) {
    return value.split(':').reduce((a,b)=>a*60+Number(b),0) || null;
  }
  return number(value);
}
export function flacInfo(bytes) {
  if (bytes.length<26 || String.fromCharCode(...bytes.slice(0,4))!=='fLaC' ||
      (bytes[4]&127)!==0 || ((bytes[5]<<16)|(bytes[6]<<8)|bytes[7])<34) return null;
  let packed=0n;
  for (const b of bytes.slice(18,26)) packed=(packed<<8n)|BigInt(b);
  const sampleRate=Number(packed>>44n), bitDepth=Number((packed>>36n)&31n)+1;
  return sampleRate>=1000 && sampleRate<=768000 && bitDepth>=4 && bitDepth<=32 ? {sampleRate,bitDepth} : null;
}
function fileUrl(id,name) {
  if (!validId(id) || typeof name!=='string' || name.length>1024 ||
      name.split('/').some(part=>!part || part==='.' || part==='..' || /[\\\u0000-\u001f]/.test(part))) return null;
  return IA+'/download/'+encodeURIComponent(id)+'/'+name.split('/').map(encodeURIComponent).join('/');
}
async function getJson(url,fetcher) {
  const r=await fetcher(url,{signal:AbortSignal.timeout(10000),headers:{accept:'application/json'}});
  if (!r.ok) throw Error('Archive unavailable');
  return r.json();
}
async function probe(url,fetcher) {
  try {
    const r=await fetcher(url,{headers:{range:'bytes=0-63'},signal:AbortSignal.timeout(5000)});
    const reader=r.body?.getReader();
    if (![200,206].includes(r.status) || !reader) { await reader?.cancel(); return null; }
    const bytes=[];
    while (bytes.length<26) {
      const part=await reader.read();
      if (part.done) break;
      bytes.push(...part.value.slice(0,26-bytes.length));
    }
    await reader.cancel();
    return flacInfo(bytes);
  } catch { return null; }
}
export async function resolveArchiveItem(id,quality='lossless',fetcher=fetch,budget={probes:12}) {
  if (!validId(id)) return null;
  const data=await getJson(IA+'/metadata/'+encodeURIComponent(id),fetcher);
  if (data.is_dark || data.is_restricted) return null;
  const files=(Array.isArray(data.files)?data.files:[]).flatMap(f=>{
    const url=fileUrl(id,f.name);
    if (!url || f.private || !/\.flac$/i.test(f.name)) return [];
    return [{url,name:f.name,size:number(f.size),duration:durationSeconds(f.length),
      sampleRate:number(f.sample_rate || f.samplerate || f.sampleRate),
      bitDepth:number(f.bit_depth || f.bitdepth || f.bitDepth),bitrate:number(f.bitrate || f.bit_rate)}];
  }).sort((a,b)=>(b.size||0)-(a.size||0)).slice(0,12);
  const checked=await Promise.all(files.slice(0,budget.maxFiles || 12).map(async file=>{
    if ((!file.sampleRate || !file.bitDepth) && budget.probes>0) {
      budget.probes--;
      const info=await probe(file.url,fetcher);
      if (info) Object.assign(file,info);
    }
    return file;
  }));
  const score=f=>quality==='low' ? [-(f.size||Infinity)] :
    quality==='high' ? [-(Math.abs((f.bitDepth||16)-16)),f.sampleRate||0,f.size||0] :
    [f.bitDepth||0,f.sampleRate||0,f.size||0];
  checked.sort((a,b)=>{
    const x=score(a),y=score(b);
    for(let i=0;i<x.length;i++) if(x[i]!==y[i]) return y[i]-x[i];
    return 0;
  });
  return checked[0] || null;
}
export async function searchArchive(query,limit=20,quality='lossless',fetcher=fetch) {
  const q=String(query||'').trim().slice(0,200);
  if (!q) return [];
  const max=Math.min(30,Math.max(1,Number.isFinite(Number(limit))?Math.floor(Number(limit)):20));
  const deadline=AbortSignal.timeout(12000);
  const boundedFetch=(url,options={})=>fetcher(url,{...options,signal:options.signal?AbortSignal.any([deadline,options.signal]):deadline});
  const params=new URLSearchParams({q:'(mediatype:audio) AND ('+q+')',rows:'24',page:'1',output:'json'});
  for (const field of ['identifier','title','creator','album']) params.append('fl[]',field);
  const data=await getJson(IA+'/advancedsearch.php?'+params,boundedFetch);
  const docs=(data.response?.docs || []).filter(d=>validId(d.identifier)).slice(0,24);
  const rows=new Array(docs.length), budget={probes:12,maxFiles:3};
  let next=0;
  await Promise.all(Array.from({length:Math.min(4,docs.length)},async()=>{
    while (next<docs.length) {
      const i=next++, doc=docs[i];
      try {
        const file=await resolveArchiveItem(doc.identifier,quality,boundedFetch,budget);
        if (!file) continue;
        const creator=Array.isArray(doc.creator)?doc.creator[0]:doc.creator;
        rows[i]={id:doc.identifier,title:String(doc.title||file.name),
          artist:String(creator||'Internet Archive'),album:String(doc.album||''),
          duration:file.duration,artworkURL:IA+'/services/img/'+encodeURIComponent(doc.identifier),
          format:'flac',audioQuality:'LOSSLESS',sampleRate:file.sampleRate,bitDepth:file.bitDepth};
      } catch {}
    }
  }));
  return rows.filter(Boolean).slice(0,max);
}
