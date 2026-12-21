import test from 'node:test';
import assert from 'node:assert/strict';
import {probeFlac} from '../shared/audio-probe.js';

test('audio probe checks bytes, status and HTTPS without downloading the file',async()=>{
  const flac=async (_url,options)=>{
    assert.equal(options.headers.range,'bytes=0-3');
    return new Response(new Uint8Array([0x66,0x4c,0x61,0x43]),{status:206,headers:{'content-type':'audio/mpeg'}});
  };
  assert.equal(await probeFlac('https://audio.example/file',flac),true);
  assert.equal(await probeFlac('https://audio.example/file',async()=>new Response('ID3',{status:200})),false);
  assert.equal(await probeFlac('https://audio.example/file',async()=>new Response(null,{status:429})),false);
  assert.equal(await probeFlac('http://audio.example/file',flac),false);
  assert.equal(await probeFlac('https://user:pass@audio.example/file',flac),false);
});
