import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root=process.argv[2];
if (!root) throw Error('Pass the checkout after patch-desktop.mjs');
async function edit(path,fn) {
  const file=join(root,path), raw=await readFile(file,'utf8'), nl=raw.includes('\r\n')?'\r\n':'\n';
  await writeFile(file,fn(raw.replace(/\r\n/g,'\n')).replace(/\n/g,nl));
}
function replace(s,a,b) {
  if(!s.includes(a)) throw Error('Missing expected text: '+a.slice(0,80));
  return s.replace(a,b);
}
await edit('shared/src/bridge/protocol.ts',s=>replace(s,
  "  'addon.checkAuth': { params: { url: string }; result: AddonAuthState };",
  "  'addon.checkAuth': { params: { url: string }; result: AddonAuthState };\n  'addon.pair': { params: { code: string }; result: AddonAuthState };"));
await edit('desktop/src/addons.ts',s=>{
  s=replace(s,'let attesting: Promise<Session> | null = null;','let attesting: Promise<Session> | null = null;\nlet pendingPairCode: string | null = null;');
  s=replace(s,"const code = (process.env.CIEL_ADDON_PAIR_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '');",
    "const code = (pendingPairCode || process.env.CIEL_ADDON_PAIR_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '');");
  s=replace(s,"throw new AttestRefused('Launch Ciel with CIEL_ADDON_PAIR_CODE set to your one-time pairing code');",
    "throw new AttestRefused('Enter your pairing code in Settings → Addons');");
  s=replace(s,"{code:(process.env.CIEL_ADDON_PAIR_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}","{code:(pendingPairCode || process.env.CIEL_ADDON_PAIR_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}");
  s=replace(s,"      case 'addon.checkAuth':",
    "      case 'addon.pair': {\n        const code = (request as BridgeRequest<'addon.pair'>).params.code.toUpperCase().replace(/[^A-Z0-9]/g, '');\n        if (code.length !== 25) throw new AddonError('Enter a 25-character pairing code', 'unauthenticated');\n        if (attesting) await attesting.catch(() => {});\n        writeStore({pairedKey:undefined,session:undefined});\n        session=null; refusal=null; pendingPairCode=code;\n        try { await currentSession(null); }\n        finally { pendingPairCode=null; }\n        return okResponse<'addon.pair'>(request.id, authState());\n      }\n      case 'addon.checkAuth':");
  return s;
});
await edit('app/src/pages/AddonsPage.tsx',s=>{
  s=replace(s,"import { config } from '@/config';","import { config } from '@/config';\nimport { getBridge } from '@/extension/bridge';");
  s=replace(s,'        <section className={settingsUi.group}>',
    '        <PairDevice />\n        <section className={settingsUi.group}>');
  return s+`
function PairDevice() {
  const [code,setCode]=useState('');
  const [busy,setBusy]=useState(false);
  async function pair() {
    const bridge=getBridge();
    if (!bridge) { toast('Ciel desktop is required'); return; }
    setBusy(true);
    try {
      await bridge.call('addon.pair',{code},{timeoutMs:30000});
      setCode('');
      toast('Device paired');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Pairing failed');
    } finally { setBusy(false); }
  }
  return (
    <section className={settingsUi.group}>
      <div className="flex items-center gap-3 p-4">
        <input aria-label="Ciel pairing code" type="password" autoComplete="off"
          placeholder="Ciel pairing code" value={code} onChange={e=>setCode(e.currentTarget.value)}
          className="min-w-0 flex-1 rounded-lg bg-quaternary px-3 py-2" />
        <button disabled={busy || !code.trim()} onClick={()=>void pair()}>Pair device</button>
      </div>
    </section>
  );
}
`;
});
