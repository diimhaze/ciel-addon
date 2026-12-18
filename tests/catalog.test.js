import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {manifest} from '../shared/worker.js';

const catalog=JSON.parse(await readFile(new URL('../catalog/addons.json',import.meta.url),'utf8'));

test('catalog entries have unique IDs and useful metadata',()=>{
  assert.equal(catalog.schemaVersion,1);
  assert.equal(new Set(catalog.addons.map(a=>a.id)).size,catalog.addons.length);
  for (const a of catalog.addons) {
    assert.match(a.id,/^[a-z0-9-]+$/);
    assert.ok(a.name && a.description && a.tags.length);
    assert.equal(new Set(a.tags).size,a.tags.length);
    assert.ok(Array.isArray(a.settings) && Array.isArray(a.configuration));
    for (const setting of a.settings) assert.ok(setting.options.includes(setting.default));
    if (a.status==='deployed') assert.equal(a.url,'https://'+a.id+'.ciel.party');
  }
});

test('deployed audio manifests use catalog metadata and planned addons cannot be published',()=>{
  for (const a of catalog.addons.filter(a=>a.status==='deployed' && a.type==='audio')) {
    const m=manifest(a.id);
    assert.equal(m.name,a.name);
    assert.equal(m.description,a.description);
    assert.deepEqual(m.tags,a.tags);
    assert.equal(m.cielAuth,true);
  }
  assert.throws(()=>manifest('flawwless'),/not registered for deployment/);
});
