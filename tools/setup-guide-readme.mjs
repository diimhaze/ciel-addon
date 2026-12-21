import {readFile,writeFile} from 'node:fs/promises';
import catalog from '../catalog/addons.json' with {type:'json'};
import {pairingSteps,setupGuides} from '../shared/setup-guides.js';

const out = ['# Ciel addon setup','', 'Each hosted addon has a public setup page. Self-hosted deployments may need operator configuration.',''];
for (const addon of catalog.addons.filter(a=>a.status==='deployed')) {
  if (addon.id==='selfflac') {
    out.push('## Self FLAC','','See the [detailed Self FLAC guide](selfflac-setup.md) or the [live setup page](https://selfflac.ciel.party/setup).','');
    continue;
  }
  const guide=setupGuides[addon.id];
  if (!guide) throw Error('Missing setup guide for '+addon.id);
  out.push('## '+addon.name,'','[Open setup page]('+addon.url+'/setup)','',guide.summary,'');
  if (!guide.unnecessary) out.push('### Pair your device','',...pairingSteps.map((s,i)=>`${i+1}. ${s}`),'');
  if (guide.client.length) out.push('### Use in Ciel','',...guide.client.map((s,i)=>`${i+1}. ${s}`),'');
  if (guide.operator.length) out.push('### Operator configuration','',...guide.operator.map(s=>'- '+s),'',
    'Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.','');
  out.push('### Troubleshooting','',...guide.help.map(s=>'- '+s),'');
}
const path=new URL('../docs/addon-setup.md',import.meta.url), content=out.join('\n');
if (process.argv.includes('--check')) {
  if (await readFile(path,'utf8')!==content) throw Error('Addon setup guide is out of date');
} else await writeFile(path,content);
