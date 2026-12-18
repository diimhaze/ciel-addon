import {readFile} from 'node:fs/promises';
import {api,accountPath,zone,database} from './cloudflare.mjs';
const names=['addon-auth','flachires','signature','monochrome','hires','flaclo','trueloss','selfflac','loless'];
const selected=process.argv.slice(2);
if (!selected.length || selected.some(n=>!names.includes(n))) throw Error('Pass one or more names: '+names.join(', '));
if (!zone || (selected.includes('addon-auth') && !database)) throw Error('Set CLOUDFLARE_ZONE_ID and, for auth, CLOUDFLARE_D1_ID');
for (const name of selected) {
  const script=name==='addon-auth'?'ciel-addon-auth':'ciel-'+name;
  const bindings=name==='addon-auth' ? [{type:'d1',name:'DB',id:database}] :
    ['monochrome','loless'].includes(name) ? [{type:'service',name:'FLACLO',service:'ciel-flaclo',entrypoint:'CielFlacloInternal'}] : [];
  const metadata={main_module:'worker.js',compatibility_date:'2025-09-01',compatibility_flags:['nodejs_compat'],
    keep_bindings:['secret_text'],...(bindings.length?{bindings}:{})};
  const form=new FormData();
  form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
  form.append('worker.js',new Blob([await readFile('dist/'+name+'.js')],{type:'application/javascript+module'}),'worker.js');
  await api('PUT',accountPath()+'/workers/scripts/'+script,form);
  await api('PUT',accountPath()+'/workers/domains',{hostname:name+'.ciel.party',service:script,zone_id:zone});
  console.log('Deployed '+name);
}
