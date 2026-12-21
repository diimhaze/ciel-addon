import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readme = new URL('README.md', root);
const catalog = JSON.parse(await readFile(new URL('catalog/addons.json', root), 'utf8'));
const content = await readFile(readme, 'utf8');
const newline = content.includes('\r\n') ? '\r\n' : '\n';
const start = '<!-- catalog:start -->';
const end = '<!-- catalog:end -->';
const escape = value => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
const rows = catalog.addons.map(addon => {
  const name = addon.url ? `[${escape(addon.name)}](${addon.url})` : escape(addon.name);
  const settings = addon.settings.map(s => `${s.key} (${s.options.join(', ')}; default ${s.default})`).join('<br>');
  const sources = addon.sources.map(s => s.url ? `[${escape(s.name)}](${s.url})` : escape(s.name)).join(', ');
  return [name, escape(addon.description), addon.tags.map(escape).join(', '),
    escape(addon.version), addon.supportedClients.map(escape).join(', '), sources, escape(addon.extractor),
    escape(addon.type), escape(addon.status), escape(addon.authentication),
    escape(settings || '—'), addon.configuration.map(escape).join(', ') || '—'].join(' | ');
});
const table = [start, '| Add-on | Description | Tags | Version | Supported clients | Sources | Extraction method | Type | Status | Authentication | Settings | Configuration keys |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...rows.map(row => `| ${row} |`), end].join(newline);
const first = content.indexOf(start);
const last = content.indexOf(end);
if (first < 0 || last < first) throw Error('README catalog markers are missing');
const updated = content.slice(0, first) + table + content.slice(last + end.length);
if (process.argv.includes('--check')) {
  if (content !== updated) throw Error('README catalog is out of date. Run npm run catalog:readme');
} else if (content !== updated) {
  await writeFile(readme, updated);
}
