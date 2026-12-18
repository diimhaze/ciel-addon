import test from 'node:test';
import assert from 'node:assert/strict';
import {searchLibrary,streamLibrary} from '../addons/selfflac.js';
import {selfFlacHostname} from '../shared/selfflac-host.js';
import {detectAudioFormat} from '../shared/audio-probe.js';

test('self-hosted hostname is explicit and rejects URLs and ports',()=>{
  assert.equal(selfFlacHostname(), 'selfflac.ciel.party');
  assert.equal(selfFlacHostname('Music.Example.org'),'music.example.org');
  for (const host of ['https://example.org','example.org:443','*.example.org','example.org/path']) {
    assert.throws(()=>selfFlacHostname(host));
  }
});

test('audio format detection uses bytes',()=>{
  assert.equal(detectAudioFormat(new TextEncoder().encode('fLaC')),'flac');
  assert.equal(detectAudioFormat(new TextEncoder().encode('ID3abc')),'mp3');
  assert.equal(detectAudioFormat(new TextEncoder().encode('xxxxftyp')),'m4a');
  assert.equal(detectAudioFormat(new TextEncoder().encode('{"error":1}')),null);
});

test('library adapters use server credentials and preserve range requests',async()=>{
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async (input,options)=>{
      const url=new URL(input);
      assert.equal(url.origin,'https://music.example.org');
      assert.equal(options.redirect,'error');
      assert.equal(options.headers['X-Emby-Token'],'token');
      if (url.pathname==='/Items') return Response.json({Items:[{Id:'1',Name:'Song',Artists:['Artist'],MediaSources:[{Container:'flac'}]}]});
      assert.equal(url.pathname,'/Audio/1/stream');
      assert.equal(options.headers.range,'bytes=0-11');
      return new Response('fLaC',{status:206});
    };
    const env={SERVER_TYPE:'jellyfin',SERVER_URL:'https://music.example.org',SERVER_PASSWORD:'token'};
    const tracks=await searchLibrary('Song',env);
    assert.equal(tracks[0].format,'flac');
    assert.equal((await streamLibrary('1',env,'bytes=0-11')).status,206);
  } finally { globalThis.fetch=original; }
});
