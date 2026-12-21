import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const [client, checkout] = process.argv.slice(2);
const versions = {
  android: ['d55cee5c282a81a4a6979838d3c6b1f5a7cecb2c', './patches/Ciel-pairing.patch'],
  desktop: ['312ab8b97bc92be966a3a000b1aab8fc98fea0c9', './patches/Ciel-Desktop-pairing.patch'],
};
if (!versions[client] || !checkout) throw Error('Usage: node integration/apply-pairing.mjs android|desktop <checkout>');
const [base, patch] = versions[client];
const root = resolve(checkout);
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== base) throw Error('This patch requires client revision ' + base);
const file = fileURLToPath(new URL(patch, import.meta.url));
git('apply', '--check', file);
git('apply', file);
console.log('Applied pairing integration to ' + client);
