# Ciel Self FLAC setup

Self FLAC connects one Plex, Jellyfin or Subsonic-compatible library to Ciel. It streams from the configured server. The public [Self FLAC endpoint](https://selfflac.ciel.party/) needs an operator-configured server. Adding its URL alone cannot connect your library.

## Requirements

- A working music server and an account or token with access to the desired library.
- A trusted HTTPS URL reachable from Cloudflare Workers. Localhost and private LAN addresses are not directly reachable. Use a secured tunnel or reverse proxy if needed.
- A Cloudflare account with an active zone for your chosen hostname, Node.js 22 or later, and npm.
- A scoped Cloudflare API token with permission to edit Workers and attach a custom domain in that zone.

## Prepare the server

Scan your library and play a track directly on the server. Use a dedicated account with the narrowest music permissions available.

| Server | `SERVER_TYPE` | `SERVER_PASSWORD` | `SERVER_USER` |
| --- | --- | --- | --- |
| Jellyfin | `jellyfin` | API token with library access | Unused |
| Plex | `plex` | Plex token with library access | Unused |
| Navidrome / Subsonic | `subsonic` | Account password | Account username |

`SERVER_URL` is the HTTPS base URL, such as `https://music.example.com`. Include a path prefix if your proxy requires one. Never embed credentials in the URL.

## Build and deploy

Clone the [repository](https://github.com/diimhaze/ciel-addon), open its directory and run

```sh
npm ci
npm test
npm run build
```

Set these environment variables in your shell. Replace the examples with your own account, zone and unique hostname and Worker name. The deploy script attaches the domain to the Worker. Cloudflare must own the active zone and the hostname must not conflict with an existing DNS record.

```text
CLOUDFLARE_ACCOUNT_ID=your_account_id
CLOUDFLARE_ZONE_ID=your_zone_id
CLOUDFLARE_API_TOKEN=your_scoped_api_token
SELFFLAC_HOSTNAME=music.example.com
SELFFLAC_WORKER_NAME=my-ciel-self-flac
```

For PowerShell, set each variable with `$env:NAME = 'value'`. To enter the API token without displaying it or putting it in shell history, use

```powershell
$env:CLOUDFLARE_API_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Cloudflare API token' -AsSecureString)).Password
```

Then run

```sh
node tools/deploy.mjs selfflac
```

## Configure the Worker

In Cloudflare, open **Workers & Pages → your Worker → Settings → Variables and Secrets**. Add the bindings below as secrets and deploy the changes. The deploy script preserves secret bindings on future deployments. Keep the `SELFFLAC_HOSTNAME` binding created by the deploy script.

| Binding | Value |
| --- | --- |
| `SERVER_TYPE` | `jellyfin`, `plex` or `subsonic` |
| `SERVER_URL` | Your reachable HTTPS base URL |
| `SERVER_PASSWORD` | The token or password from the table above |
| `SERVER_USER` | Subsonic username, when applicable |
| `MEDIA_KEY` | A random 32-byte base64url signing key |

Generate the signing key locally with

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Copy it into the secret field. Keep credentials and keys out of Git, shared URLs and logs. Changing `MEDIA_KEY` invalidates existing playback links.

## Pair and use Ciel

1. Official Ciel Android and Android TV builds automatically verify on supported hardware.
2. If verification is unavailable, obtain a one-time code from the Ciel operator and choose **Pair Ciel device** in Settings. Desktop also requires a code.
3. Add your Worker’s HTTPS URL as an addon if it is not already listed.
4. Search for a track in your library and play it. The root page and `/manifest.json` are public. Search and stream requests require a paired device.

## Troubleshooting

- **401 / `ciel_auth`** — Pair the device, update Ciel and check its clock.
- **503 / `server_not_configured_or_unavailable`** — Check all required bindings, server type, HTTPS reachability and credentials.
- **Empty search** — Confirm the server finished scanning and the token can see the music library.
- **Playback fails** — Confirm the server can stream the file and accepts byte-range requests. Check Worker logs without logging tokens.
- **Wrong hostname** — Check `SELFFLAC_HOSTNAME` and the Worker custom domain. The Worker rejects requests for other hostnames.

## Privacy

Any paired Ciel device that knows the addon URL can request its library. This implementation has no per-owner device allowlist. Use a restricted server account and keep the URL private. Signed playback links expire after two hours and can be used by anyone holding the link during that period.

The public `selfflac.ciel.party` Worker is managed by the Ciel operator. Configure a separate Worker to connect a personal library.
