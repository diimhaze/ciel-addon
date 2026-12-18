import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const [client, checkout] = process.argv.slice(2);
const versions = {
  android: ['8f39271cb7fb9125b999e1d8bc6eb559913957f6', './patches/Ciel-pairing.patch'],
  desktop: ['cb4067f4d97aff673bca446688f43af444e30e1a', './patches/Ciel-Desktop-pairing.patch'],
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
