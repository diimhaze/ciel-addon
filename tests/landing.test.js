import test from 'node:test';
import assert from 'node:assert/strict';
import {landing} from '../shared/landing.js';
import {protect} from '../shared/worker.js';

test('public pages describe each addon without exposing protected data',async()=>{
  const page=landing('flawwless');
  assert.match(page.headers.get('content-type'),/text\/html/);
  const html=await page.text();
  assert.match(html,/Ciel Flawwless/);
  assert.match(html,/Internet Archive/);
  assert.match(html,/\/manifest.json/);
  assert.match(await landing('signature').text(),/\/v1\/signatures/);
  assert.equal(landing('unknown').status,404);
  const worker=protect('flawwless',()=>Response.json({secret:true}));
  assert.equal((await worker.fetch(new Request('https://flawwless.ciel.party/'),{})).status,200);
  assert.equal((await worker.fetch(new Request('https://flawwless.ciel.party/search?q=test'),{})).status,401);
});
