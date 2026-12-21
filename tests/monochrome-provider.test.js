import test from 'node:test';
import assert from 'node:assert/strict';
import {providerBase,providerJson,providerTracks} from '../shared/monochrome-provider.js';

test('configured provider must use HTTPS without embedded credentials',()=>{
  assert.equal(providerBase('https://example.org').hostname,'example.org');
  for (const url of ['http://example.org','https://user:pass@example.org','invalid']) {
    assert.throws(()=>providerBase(url));
  }
});

test('search supports both API formats and preserves the configured host',async()=>{
  const calls=[];
  const fetcher=async url=>{
    calls.push(url.toString());
    return url.pathname==='/search/tracks' ? new Response(null,{status:404}) : Response.json({data:{items:[{id:123}]}});
  };
  assert.deepEqual(await providerTracks(providerBase('https://example.org'),'A B',fetcher),[{id:123}]);
  assert.equal(new URL(calls[0]).hostname,'example.org');
  assert.equal(new URL(calls[1]).searchParams.get('s'),'A B');
});

test('stream requests use the configured provider and propagate failures',async()=>{
  const base=providerBase('https://example.org');
  const data=await providerJson(base,'/track/',{id:'123',quality:'HIGH'},async url=>{
    assert.equal(url.hostname,'example.org');
    assert.equal(url.searchParams.get('quality'),'HIGH');
    return Response.json({data:{manifest:'example'}});
  });
  assert.equal(data.data.manifest,'example');
  await assert.rejects(providerJson(base,'/track/',{},async()=>new Response(null,{status:403})));
});
