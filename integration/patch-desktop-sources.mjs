import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const file=join(process.argv[2] || '', 'app/src/addons/store.ts');
const raw=await readFile(file,'utf8'), nl=raw.includes('\r\n')?'\r\n':'\n';
let s=raw.replace(/\r\n/g,'\n');
const marker='      const sources = (answer.sources ?? []).flatMap((raw) => {';
if (!s.includes(marker)) throw Error('Missing source initialization');
s=s.replace(marker,`      const presets: AddonConfig[] = ['flachires','monochrome','hires','flaclo','trueloss','selfflac','loless'].map(name => ({
        id:'ciel-'+name, label:'Ciel '+name, baseUrl:'https://'+name+'.ciel.party', enabled:false,
        qualityOptions:[], pickedQuality:null, cielAuth:true,
      }));
      if (bridge && answer.sources === null) await bridge.call('addon.saveSources',{sources:presets});
      const sources = (answer.sources ?? presets).flatMap((raw) => {`);
await writeFile(file,s.replace(/\n/g,nl));
