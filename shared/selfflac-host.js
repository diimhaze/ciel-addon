export function selfFlacHostname(value) {
  if (!value) return 'selfflac.ciel.party';
  const host=String(value).trim().toLowerCase();
  if (host.length>253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) {
    throw Error('Invalid Self FLAC hostname');
  }
  return host;
}
