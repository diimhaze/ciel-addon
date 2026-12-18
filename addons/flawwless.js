import { protect, json } from '../shared/worker.js';
import { resolveArchiveItem, searchArchive } from '../shared/flawwless-archive.js';

export default protect('flawwless',async request=>{
  const url=new URL(request.url);
  const quality=(url.searchParams.get('quality')||'lossless').toLowerCase();
  if (!['lossless','high','low'].includes(quality)) return json({error:'invalid_quality'},400);
  if (url.pathname==='/search') {
    const tracks=await searchArchive(url.searchParams.get('q'),url.searchParams.get('limit')||20,quality);
    return json({tracks});
  }
  if (url.pathname.startsWith('/stream/')) {
    const id=decodeURIComponent(url.pathname.slice(8));
    const file=await resolveArchiveItem(id,quality);
    return file ? json({url:file.url,format:'flac',codec:'flac',container:'flac',manifest:'none',
      encrypted:false,audioQuality:'LOSSLESS',sampleRate:file.sampleRate,bitDepth:file.bitDepth,
      bitrate:file.bitrate,audioMode:'stereo'}) : json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
},{settings:[{key:'quality',type:'select',default:'lossless',options:[
  {label:'Lossless',value:'lossless'},{label:'High',value:'high'},{label:'Low',value:'low'}]}]});
