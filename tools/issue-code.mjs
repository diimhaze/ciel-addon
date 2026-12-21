import {randomBytes,createHash} from 'node:crypto';
import {api,accountPath,database} from './cloudflare.mjs';
if (!database) throw Error('Set CLOUDFLARE_D1_ID');
const code=randomBytes(13).toString('hex').slice(0,25).toUpperCase();
const hash=createHash('sha256').update(code).digest('base64url');
await api('POST',accountPath()+'/d1/database/'+database+'/query',{
  sql:'INSERT INTO pairing_codes(hash, expires) VALUES (?, ?)',params:[hash,Date.now()+7*86400000]
});
console.log(code);
