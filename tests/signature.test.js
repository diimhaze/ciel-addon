import test from 'node:test';
import assert from 'node:assert/strict';
import signatures from '../upstream/signature/src/worker.js';

test('curated artist signature returns a documented HTTPS asset and attribution',async()=>{
  const response=await signatures.fetch(new Request('https://signature.ciel.party/v1/signatures?artist=Michael%20Jackson'),{},{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.artist,'Michael Jackson');
  assert.ok(data.signatures[0].asset.url.startsWith('https://'));
  assert.ok(data.signatures[0].license.page.startsWith('https://'));
});
