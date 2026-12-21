import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlacloFallback} from '../shared/flaclo-fallback.js';

test('FLAClo fallback requests strict audio and accepts only external FLAC streams',async()=>{
  const calls=[];
  let stream={url:'https://audio.example/track',format:'flac',encrypted:false};
  const provider=createFlacloFallback({fetch:async request=>{
    const url=new URL(request.url);calls.push(url);
    return Response.json(url.pathname==='/search' ? {tracks:[{id:'YWJj',title:'Song'}]} : stream);
  }});
  const result=await provider.search('Artist Song');
  assert.equal(result.tracks[0].id,'flaclo:YWJj');
  assert.equal(calls[0].searchParams.get('quality'),'strict');
  assert.equal((await provider.resolve('flaclo:YWJj')).url,stream.url);
  stream={url:'https://flaclo.ciel.party/play/pm/123?ciel_exp=123&ciel_sig=abc',format:'flac'};
  assert.equal((await provider.resolve('flaclo:YWJj')).url,stream.url);
  for (const bad of [{...stream,url:'https://flaclo.ciel.party/play/pm/123'},
    {...stream,encrypted:true},{...stream,format:'mp3'},{...stream,url:'http://audio.example/track'}]) {
    stream=bad;
    assert.equal(await provider.resolve('flaclo:YWJj'),null);
  }
  assert.equal(await provider.resolve('flaclo:../bad'),null);
});
