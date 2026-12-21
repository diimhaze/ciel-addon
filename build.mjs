import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
const names=['flachires','signature','monochrome','hires','flaclo','trueloss','selfflac','loless','flawwless'];
await mkdir('dist',{recursive:true});
for (const name of names) {
  const ext=['monochrome','loless'].includes(name)?'ts':'js';
  const entry=name==='flaclo' ? 'addons/flaclo-worker.js' : `addons/${name}.${ext}`;
  await build({entryPoints:[entry],outfile:`dist/${name}.js`,bundle:true,format:'esm',
    platform:'node',target:'es2022',define:{'process.env':'{}'},external:['node:*','cloudflare:*'],logLevel:'warning'});
}
await build({entryPoints:['auth/worker.js'],outfile:'dist/addon-auth.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
