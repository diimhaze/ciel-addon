import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

export function manifestErrors(addon, manifest) {
  const errors = [];
  for (const key of ['name', 'description', 'tags', 'version', 'supportedClients', 'sources', 'extractor']) {
    if (!isDeepStrictEqual(manifest[key], addon[key])) errors.push(`${key} differs from catalog`);
  }
  if (addon.authentication === 'ciel-device-pairing' && manifest.cielAuth !== true) {
    errors.push('device pairing is not required');
  }
  for (const resource of ['search', 'stream']) {
    if (!manifest.resources?.includes(resource)) errors.push(`missing ${resource} resource`);
  }
  const settings = (manifest.settings ?? []).map(setting => ({
    key: setting.key,
    default: setting.default,
    options: (setting.options ?? []).map(option => typeof option === 'string' ? option : option.value),
  }));
  if (!isDeepStrictEqual(settings, addon.settings)) errors.push('settings differ from catalog');
  return errors;
}

async function checkLive() {
  const catalog = JSON.parse(await readFile(new URL('../catalog/addons.json', import.meta.url), 'utf8'));
  for (const addon of catalog.addons.filter(a => a.status === 'deployed' && a.type === 'audio')) {
    try {
      const response = await fetch(`${addon.url}/manifest.json`, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      const errors = manifestErrors(addon, await response.json());
      if (errors.length) throw Error(errors.join('; '));
      console.log(`${addon.id}: OK`);
    } catch (error) {
      console.error(`${addon.id}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await checkLive();
