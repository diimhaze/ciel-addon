import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {manifest} from '../shared/worker.js';
import {manifestErrors} from '../tools/check-live-manifests.mjs';

const catalog=JSON.parse(await readFile(new URL('../catalog/addons.json',import.meta.url),'utf8'));

test('catalog entries have unique IDs and useful metadata',()=>{
  assert.equal(catalog.schemaVersion,1);
  assert.equal(new Set(catalog.addons.map(a=>a.id)).size,catalog.addons.length);
  for (const a of catalog.addons) {
    assert.match(a.id,/^[a-z0-9-]+$/);
    assert.ok(a.name && a.description && a.tags.length);
    assert.equal(new Set(a.tags).size,a.tags.length);
    assert.ok(Array.isArray(a.settings) && Array.isArray(a.configuration));
    assert.match(a.version,/^\\d+\\.\\d+\\.\\d+$/);
    assert.deepEqual(a.supportedClients,['Ciel Android','Ciel Android TV','Ciel Desktop']);
    assert.ok(a.sources.length && a.extractor);
    for (const source of a.sources) if (source.url) assert.equal(new URL(source.url).protocol,'https:');
    for (const setting of a.settings) assert.ok(setting.options.includes(setting.default));
    if (a.status==='deployed') assert.equal(a.url,'https://'+a.id+'.ciel.party');
  }
});

test('deployed audio manifests enable downloads and use catalog metadata',()=>{
  for (const a of catalog.addons.filter(a=>a.status==='deployed' && a.type==='audio')) {
    const m=manifest(a.id);
    assert.equal(m.name,a.name);
    assert.equal(m.description,a.description);
    assert.deepEqual(m.tags,a.tags);
    assert.equal(m.version,a.version);
    assert.deepEqual(m.supportedClients,a.supportedClients);
    assert.deepEqual(m.sources,a.sources);
    assert.equal(m.extractor,a.extractor);
    assert.equal(m.cielAuth,true);
    assert.equal(m.allowDownloads,true);
  }
  assert.throws(()=>manifest('unregistered'),/not registered for deployment/);
});

test('live manifest comparison detects drift and accepts labeled settings',()=>{
  const addon=catalog.addons.find(a=>a.id==='flaclo');
  const actual=manifest(addon.id,{settings:[{key:'quality',default:'auto',
    options:addon.settings[0].options.map(value=>({value,label:value}))}]});
  assert.deepEqual(manifestErrors(addon,actual),[]);
  assert.ok(manifestErrors(addon,{...actual,tags:[]}).includes('tags differs from catalog'));
  assert.ok(manifestErrors(addon,{...actual,settings:[]}).includes('settings differ from catalog'));
  assert.ok(manifestErrors(addon,{...actual,cielAuth:false}).includes('device pairing is not required'));
});
