import test from 'node:test';
import assert from 'node:assert/strict';
import {landing,selfFlacSetup,setupPage} from '../shared/landing.js';
import catalog from '../catalog/addons.json' with {type:'json'};
import {setupGuides} from '../shared/setup-guides.js';
import selfFlac from '../addons/selfflac.js';
import {protect} from '../shared/worker.js';

test('public pages describe each addon without exposing protected data',async()=>{
  const page=landing('flawwless');
  assert.match(page.headers.get('content-type'),/text\/html/);
  const html=await page.text();
  assert.match(html,/Ciel Flawwless/);
  assert.match(html,/Internet Archive/);
  assert.match(html,/\/manifest.json/);
  assert.match(html,/color-scheme:dark/);
  assert.match(await landing('signature').text(),/\/v1\/signatures/);
  assert.equal(landing('unknown').status,404);
  const worker=protect('flawwless',()=>Response.json({secret:true}));
  assert.equal((await worker.fetch(new Request('https://flawwless.ciel.party/'),{})).status,200);
  assert.equal((await worker.fetch(new Request('https://flawwless.ciel.party/search?q=test'),{})).status,401);
});

test('Self FLAC publishes its setup guide without exposing server settings',async()=>{
  const response=await selfFlac.fetch(new Request('https://selfflac.ciel.party/setup'),{});
  assert.equal(response.status,200);
  const guide=await response.text();
  for (const term of ['SERVER_TYPE','SERVER_PASSWORD','MEDIA_KEY','subsonic','jellyfin','plex','Privacy']) assert.ok(guide.includes(term));
  assert.match(await landing('selfflac').text(),/href="\/setup"/);
  assert.equal((await selfFlac.fetch(new Request('https://other.example/setup'),{})).status,404);
  assert.match(selfFlacSetup().headers.get('content-security-policy'),/style-src/);
});

test('every deployed addon links to a public setup page',async()=>{
  for (const addon of catalog.addons.filter(a=>a.status==='deployed')) {
    assert.match(await landing(addon.id).text(),/href="\/setup"/);
    const page=setupPage(addon.id);
    assert.equal(page.status,200);
    const html=await page.text();
    assert.match(html,/color-scheme:dark/);
    if (addon.id!=='selfflac') assert.ok(setupGuides[addon.id]);
  }
  assert.match(await setupPage('signature').text(),/No additional addon setup is needed/);
  assert.equal(setupPage('unknown').status,404);
  const worker=protect('hires',()=>Response.json({secret:true}));
  assert.equal((await worker.fetch(new Request('https://hires.ciel.party/setup'),{})).status,200);
  assert.equal((await worker.fetch(new Request('https://hires.ciel.party/search?q=test'),{})).status,401);
});
