import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeTrack,decodeTrack,sameRecording,resolveTrack,findMatchingStream} from '../shared/hires-routing.js';

const track={id:'ar:123',title:'夜の歌',artist:'Beyoncé',duration:210};

test('track identifiers retain fallback metadata across worker instances',()=>{
  assert.deepEqual(decodeTrack(encodeTrack(track)),track);
  assert.equal(decodeTrack('v1.invalid!'),null);
  assert.equal(decodeTrack('ar:123'),null);
  assert.equal(encodeTrack({id:'td:123'}),'td:123');
  const flaclo={...track,id:'flaclo:eyJzIjoiZ2QifQ'};
  assert.deepEqual(decodeTrack(encodeTrack(flaclo)),flaclo);
});

test('fallback matches the recording and rejects different titles or durations',()=>{
  assert.equal(sameRecording(track,{title:'夜の歌',artist:'Beyonce',duration:213}),true);
  assert.equal(sameRecording(track,{...track,duration:220}),false);
  assert.equal(sameRecording(track,{...track,title:'Live version'}),false);
  assert.equal(sameRecording({...track,artist:''},track),false);
});

test('failed primary resolves through an exact alternate match without a memory cache',async()=>{
  const calls=[];
  const sources=[
    {id:'ar',resolve:async id=>{calls.push(id);return null;}},
    {id:'pm',search:async q=>{calls.push(q);return {tracks:[
      {id:'pm:bad',title:'Different',artist:track.artist},
      {id:'pm:good',title:track.title,artist:track.artist,duration:211} ]};},
     resolve:async id=>{calls.push(id);return {url:'https://example.com/audio'};}}
  ];
  const result=await resolveTrack(decodeTrack(encodeTrack(track)),'lossless',sources);
  assert.equal(result.url,'https://example.com/audio');
  assert.deepEqual(calls,['ar:123','Beyoncé 夜の歌','pm:good']);
});

test('primary success avoids alternate calls and failures do not return mismatched tracks',async()=>{
  const primary={id:'ar',resolve:async()=>({url:'https://example.com/primary'})};
  const alternate={id:'pm',search:async()=>{throw Error('unavailable');}};
  assert.equal((await resolveTrack(track,'lossless',[primary,alternate])).url,'https://example.com/primary');
  primary.resolve=async()=>{throw Error('unavailable');};
  assert.equal(await resolveTrack(track,'lossless',[primary,alternate]),null);
});

test('Hi-Res can recover through the configured FLAClo service',async()=>{
  const sources=[{id:'ar',resolve:async()=>null},
    {id:'pm',search:async()=>({tracks:[]})},
    {id:'flaclo',validId:id=>id==='flaclo:abc',search:async()=>({tracks:[{...track,id:'flaclo:abc'}]}),
      resolve:async()=>({url:'https://example.com/fallback',codec:'flac'})}];
  assert.equal((await resolveTrack(track,'lossless',sources)).url,'https://example.com/fallback');
  assert.equal((await resolveTrack({...track,id:'flaclo:abc'},'lossless',sources)).codec,'flac');
});

test('cross-provider lookup accepts only matching recordings for Monochrome tracks',async()=>{
  const mono=decodeTrack(encodeTrack({...track,id:'mono:123'}));
  const sources=[{id:'ar',search:async()=>({tracks:[{...track,id:'ar:999',title:'Remix'}]}),
    resolve:async()=>{throw Error('must not resolve a mismatch');}},
    {id:'pm',search:async()=>({tracks:[{...track,id:'pm:good'}]}),
      resolve:async()=>({url:'https://example.com/match'})}];
  assert.equal((await findMatchingStream(mono,'lossless',sources)).url,'https://example.com/match');
});
