import test from 'node:test';
import assert from 'node:assert/strict';
import {durationSeconds, flacInfo, resolveArchiveItem, searchArchive} from '../shared/flawwless-archive.js';
import worker from '../addons/flawwless.js';

const files=[
  {name:'album/hi res.flac',size:'9000',sample_rate:'96000',bit_depth:'24',length:'3:21'},
  {name:'CD.flac',size:'5000',sample_rate:'44100',bit_depth:'16',length:'201'},
  {name:'../bad.flac',size:'99999'},
  {name:'private.flac',private:true,size:'99999'},
  {name:'preview.mp3',size:'99999'}
];
const fetcher=async raw=>{
  const url=new URL(raw);
  if (url.pathname==='/advancedsearch.php') return Response.json({response:{docs:[
    {identifier:'record_1',title:'A recording',creator:['An artist']}
  ]}});
  if (url.pathname==='/metadata/record_1') return Response.json({files});
  throw Error('Unexpected request '+url.pathname);
};

test('search and playback select the requested FLAC rendition safely',async()=>{
  const tracks=await searchArchive('recording',20,'lossless',fetcher);
  assert.equal(tracks.length,1);
  assert.equal(tracks[0].artist,'An artist');
  assert.equal(tracks[0].duration,201);
  assert.equal(tracks[0].bitDepth,24);
  const lossless=await resolveArchiveItem(tracks[0].id,'lossless',fetcher);
  assert.equal(lossless.url,'https://archive.org/download/record_1/album/hi%20res.flac');
  assert.equal((await resolveArchiveItem(tracks[0].id,'high',fetcher)).bitDepth,16);
  assert.equal((await resolveArchiveItem(tracks[0].id,'low',fetcher)).bitDepth,16);
  assert.equal(await resolveArchiveItem('../secret','lossless',fetcher),null);
  assert.equal(await resolveArchiveItem('record_1','lossless',async()=>Response.json({is_dark:true,files})),null);
});

test('FLAC streaminfo and duration parsing reject invalid data',()=>{
  const bytes=new Uint8Array(26);
  bytes.set(new TextEncoder().encode('fLaC')); bytes[7]=34;
  let packed=(96000n<<44n)|(23n<<36n);
  for(let i=25;i>=18;i--){bytes[i]=Number(packed&255n);packed>>=8n;}
  assert.deepEqual(flacInfo(bytes),{sampleRate:96000,bitDepth:24});
  assert.equal(flacInfo(new Uint8Array(26)),null);
  assert.equal(durationSeconds('1:02:03.5'),3723.5);
  assert.equal(durationSeconds('invalid'),null);
});

test('manifest is public and data endpoints require Ciel pairing',async()=>{
  const manifest=await worker.fetch(new Request('https://flawwless.ciel.party/manifest.json'),{});
  const data=await manifest.json();
  assert.equal(data.name,'Ciel Flawwless');
  assert.equal(data.cielAuth,true);
  assert.equal(data.settings[0].default,'lossless');
  assert.equal((await worker.fetch(new Request('https://flawwless.ciel.party/search?q=test'),{})).status,401);
  assert.equal((await worker.fetch(new Request('https://other.example/manifest.json'),{})).status,404);
});
