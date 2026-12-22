// Every add-on must search, resolve and fail on its own providers, never through another Ciel add-on.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,relative} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {b64,hash} from '../shared/auth.js';

const root=fileURLToPath(new URL('..',import.meta.url));
const catalog=JSON.parse(await readFile(join(root,'catalog/addons.json'),'utf8'));
const ids=catalog.addons.filter(a=>a.status==='deployed').map(a=>a.id);
const entries=Object.fromEntries((await readdir(join(root,'addons'))).map(f=>[f.replace(/\.(js|ts)$/,''),'addons/'+f]));
const otherHost=(text,own)=>ids.filter(id=>id!==own).find(id=>new RegExp('https?://'+id+'\\.ciel\\.party').test(text));

const dir=await mkdtemp(join(tmpdir(),'ciel-independence-'));
const bundles={};
test.after(()=>rm(dir,{recursive:true,force:true}));

test('each add-on bundle contains only its own code and names no other add-on host',async()=>{
  for (const id of ids) {
    assert.ok(entries[id],'missing entrypoint for '+id);
    const result=await build({entryPoints:[join(root,entries[id])],outfile:join(dir,id+'.mjs'),bundle:true,format:'esm',
      platform:'node',target:'es2022',define:{'process.env':'{}'},external:['node:*'],logLevel:'silent',metafile:true});
    bundles[id]=pathToFileURL(join(dir,id+'.mjs')).href;
    for (const input of Object.keys(result.metafile.inputs).map(p=>relative(root,p).replace(/\\/g,'/'))) {
      const other=Object.entries(entries).find(([name,path])=>name!==id && path===input);
      assert.equal(other,undefined,`${id} bundles another add-on's entrypoint ${input}`);
      if (input.startsWith('<') || input==='catalog/addons.json') continue; // Virtual inputs; the catalog lists every add-on for manifests only.
      const text=await readFile(join(root,input),'utf8');
      assert.equal(otherHost(text,id),undefined,`${id} reaches another add-on's host through ${input}`);
      assert.doesNotMatch(text,/FLACLO|CielFlacloInternal|flaclo-fallback|WorkerEntrypoint/,`${id}: ${input}`);
    }
  }
  const deploy=await readFile(join(root,'tools/deploy.mjs'),'utf8');
  assert.doesNotMatch(deploy,/type:\s*'service'/,'deploy must not bind one add-on to another');
});

const enc=new TextEncoder();
const issuer=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',issuer.publicKey),kid:'test'};
const device=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
async function headersFor(host) {
  const {kty,crv,x,y}=await crypto.subtle.exportKey('jwk',device.publicKey);
  const encode=o=>b64(enc.encode(JSON.stringify(o)));
  const now=Math.floor(Date.now()/1000);
  const unsigned=encode({alg:'EdDSA',kid:'test'})+'.'+encode({iss:'https://addon-auth.ciel.party',aud:'ciel-addons',sl:'paired',iat:now,exp:now+3600,cnf:{jwk:{kty,crv,x,y}}});
  const token=unsigned+'.'+b64(await crypto.subtle.sign('Ed25519',issuer.privateKey,enc.encode(unsigned)));
  const ts=Date.now();
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},device.privateKey,enc.encode(`ciel-addon-proof/v1\n${host}\n${ts}\n${await hash(token)}`));
  return {'X-Ciel-Token':token,'X-Ciel-Proof':'v1.'+ts+'.'+b64(sig)};
}
const wrapped=id=>'v1.'+Buffer.from(JSON.stringify([id,'Song','Artist',200])).toString('base64url');

test('when its own providers fail, every add-on fails on its own without calling another add-on',{timeout:120000},async()=>{
  const calls=[];
  const original=globalThis.fetch;
  globalThis.fetch=async input=>{
    const url=new URL(input instanceof Request ? input.url : String(input));
    if (url.href==='https://addon-auth.ciel.party/.well-known/jwks.json') return Response.json({keys:[jwk]});
    calls.push(url.hostname);
    return new Response('provider unavailable',{status:503});
  };
  // A stale binding left in a Cloudflare dashboard must still never be used.
  const bindingCalls=[];
  const stale={fetch:async request=>{bindingCalls.push(request.url);return Response.json({tracks:[{id:'x',title:'Song',artist:'Artist'}],url:'https://example.com/a.flac',codec:'flac'});}};
  const env={FLACLO:stale,TRACK_ID_SECRET:'test-secret-test-secret-test-secret',MEDIA_KEY:b64(new Uint8Array(32))};
  const paths=['/search?q=Song',`/stream/${wrapped('flaclo:abc')}`,`/stream/${wrapped('mono:123')}`,
    `/stream/${wrapped('ar:123')}`,`/stream/${wrapped('loless:track_abcdefghijkl')}`,'/stream/qobuz:1','/stream/tidal:1'];
  try {
    for (const id of ids) {
      const worker=(await import(bundles[id])).default;
      const host=id+'.ciel.party';
      for (const path of paths) {
        calls.length=0;
        const response=await worker.fetch(new Request('https://'+host+path,{headers:await headersFor(host)}),env,{waitUntil(){},passThroughOnException(){}});
        const body=await response.clone().json().catch(()=>null);
        assert.ok(!body?.tracks?.length,`${id}${path} returned search results although every provider failed`);
        if (typeof body?.url==='string') {
          const streamHost=new URL(body.url).hostname;
          assert.ok(!streamHost.endsWith('.ciel.party') || streamHost===host,`${id}${path} handed out ${streamHost}`);
        }
        const foreign=calls.find(h=>h.endsWith('.ciel.party') && h!==host);
        assert.equal(foreign,undefined,`${id}${path} called ${foreign}`);
      }
    }
  } finally { globalThis.fetch=original; }
  assert.deepEqual(bindingCalls,[]);
});
