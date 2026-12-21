# Ciel Add-ons

[![Addon checks](https://github.com/diimhaze/ciel-addon/actions/workflows/ci.yml/badge.svg)](https://github.com/diimhaze/ciel-addon/actions/workflows/ci.yml)

Ciel Add-ons is the source repository for Ciel's music-provider and artist-metadata integrations. It contains Cloudflare Workers, shared authentication and playback helpers, an add-on catalog, deployment utilities, integration patches, tests, and pinned upstream source snapshots.

The hosted audio services are designed for **Ciel Android, Android TV, and Ciel Desktop**. They provide provider search and stream resolution; they do not replace the Ciel music player.

## What each add-on does

- **[Ciel FLAC Hi-Res](https://flachires.ciel.party)** — Searches Qobuz and Tidal and resolves their playback URLs when the operator has configured valid provider credentials. When both primary searches fail, it can use the clearly labelled FLAClo fallback.
- **[Ciel Artist Signatures](https://signature.ciel.party)** — Supplies documented artist-signature artwork and attribution. It uses the signature archive together with Wikidata and Wikimedia Commons; it is metadata/artwork, not an audio source.
- **[Ciel Monochrome](https://monochrome.ciel.party)** — Integrates with a Monochrome-compatible search and stream API. It has provider-pool fallback and can look for a matching recording through Arcod, Pencari, or FLAClo when the primary stream cannot be resolved.
- **[Ciel Hi-Res](https://hires.ciel.party)** — Searches the Arcod and Pencari providers for high-quality audio, resolves playback manifests, and can fall back to FLAClo when primary search results are empty. It checks lossless streams before returning them.
- **[Ciel FLAClo](https://flaclo.ciel.party)** — A multi-source FLAC search and stream resolver. Its upstream sources include GD Studio, NetEase, Kuwo, Kugou, Internet Archive, Monochrome, and Pencari, plus configured mirrors. Its quality choices include automatic, lossless, hi-res, and strict FLAC selection. A private Worker service-binding entrypoint is also used by other add-ons for fallback playback.
- **[Ciel TrueLoss](https://trueloss.ciel.party)** — Searches Tidal through Monochrome and Internet Archive, then resolves a selected Tidal or Archive result. Availability depends on those upstream services.
- **[Ciel Self FLAC](https://selfflac.ciel.party)** — Connects Ciel to a music library operated by the user. The Worker supports Subsonic-compatible servers (including Navidrome), Jellyfin, and Plex. It searches the configured library and returns signed, temporary playback links.
- **[Ciel LoLess](https://loless.ciel.party)** — A multi-provider lossless search adapter using Monochrome and Instable, with matching-recording fallbacks through Arcod, Pencari, and FLAClo. Track identifiers retain the information needed to resolve the same recording across providers.
- **[Ciel Flawwless](https://flawwless.ciel.party)** — Searches Internet Archive audio items and selects an available FLAC file. It probes FLAC stream information where needed; quality selection chooses among existing files and does not transcode audio.

The generated catalog below is kept in sync with `catalog/addons.json`. It lists service metadata, sources, settings, and operator configuration keys.

## Add-on catalog

<!-- catalog:start -->
| Add-on | Description | Tags | Version | Supported clients | Sources | Extraction method | Type | Status | Authentication | Settings | Configuration keys |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Ciel FLAC Hi-Res](https://flachires.ciel.party) | Search Qobuz and Tidal, with a labeled FLAClo fallback when unavailable. | music, flac, hi-res, qobuz, tidal | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Qobuz](https://www.qobuz.com/api.json/0.2/), [Tidal](https://api.tidal.com/v1/), [Ciel FLAClo fallback](https://flaclo.ciel.party) | Qobuz signed track/getFileUrl and Tidal playback manifest; FLAClo service binding on failure. | audio | deployed | ciel-device-pairing | — | QOBUZ_APP_ID, QOBUZ_USER_TOKEN, QOBUZ_APP_SECRET, TIDAL_ACCESS_TOKEN, TIDAL_COUNTRY, FLACLO |
| [Ciel Artist Signatures](https://signature.ciel.party) | Find documented artist signature artwork for Ciel. | artists, signatures, artwork | 2.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Wikidata](https://www.wikidata.org/w/api.php), [Wikimedia Commons](https://commons.wikimedia.org/w/api.php), [Signature asset archive](https://github.com/itsmeadarsh2008/signature-archive) | No audio extraction. Resolves documented signature artwork from the asset archive, Wikidata and Commons. | artist-metadata | deployed | ciel-device-pairing | — | — |
| [Ciel Monochrome](https://monochrome.ciel.party) | Search a Monochrome-compatible source for lossless audio. | music, lossless, monochrome | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Monochrome API](https://monochrome-api.samidy.com), [Monochrome index fallback](https://tracks.monochrome.st), [Arcod fallback](https://arcod.xyz), [Pencari fallback](https://stream.pencarimovie.com), [Ciel FLAClo fallback](https://flaclo.ciel.party) | Monochrome search and stream manifests; matching-recording fallback through Arcod, Pencari and FLAClo. | audio | deployed | ciel-device-pairing | — | MONOCHROME_BASE_URL, FLACLO |
| [Ciel Hi-Res](https://hires.ciel.party) | Search multiple providers for high-resolution audio. | music, lossless, hi-res | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Arcod](https://arcod.xyz), [Pencari](https://stream.pencarimovie.com), [Ciel FLAClo fallback](https://flaclo.ciel.party) | Arcod and Pencari search and stream APIs, with audio-header probing and matching-recording fallback through Ciel FLAClo. | audio | deployed | ciel-device-pairing | quality (lossless, high, low; default lossless) | — |
| [Ciel FLAClo](https://flaclo.ciel.party) | Find FLAC streams with selectable quality preferences. | music, flac, lossless, hi-res | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [GD Studio](https://music-api.gdstudio.xyz/api.php), [NetEase](https://music.163.com), [Kuwo](https://search.kuwo.cn), [Kugou](https://mobiles.kugou.com), [Internet Archive](https://archive.org), [Monochrome](https://tracks.monochrome.st), [Pencari](https://stream.pencarimovie.com), [NetEase KXWA mirror](https://yy.kxwa.top/lx/api), [NetEase Bileizhen mirror](https://api.bileizhen.top/api/netease), [NetEase JFJT mirror](https://dm.jfjt.cc/Song_V1), [NetEase Qijieya mirror](https://api.qijieya.cn/meting), [Kuwo Haitangw mirror](https://musicapi.haitangw.net/music/kw.php), [Kuwo NxinXZ mirror](https://music.nxinxz.com/kw.php) | Multi-source API resolution with FLAC probing, failover and signed proxy playback where needed. Optional sources depend on configuration. | audio | deployed | ciel-device-pairing | quality (auto, lossless, hires, strict; default auto) | MEDIA_KEY |
| [Ciel TrueLoss](https://trueloss.ciel.party) | Search Tidal and Internet Archive audio sources. | music, lossless, tidal, internet-archive | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Tidal via Monochrome](https://tracks.monochrome.st), [Internet Archive](https://archive.org) | Monochrome track URLs and Internet Archive file metadata with FLAC stream-info probing. | audio | deployed | ciel-device-pairing | — | — |
| [Ciel Self FLAC](https://selfflac.ciel.party) | Browse and play audio from a self-hosted music library. | music, self-hosted, subsonic, jellyfin, plex | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | Configured Subsonic, Jellyfin or Plex server | Server API search and raw audio endpoints. Checks audio headers and signs temporary playback URLs. | audio | deployed | ciel-device-pairing | — | SELFFLAC_HOSTNAME, SERVER_TYPE, SERVER_URL, SERVER_USER, SERVER_PASSWORD, MEDIA_KEY |
| [Ciel LoLess](https://loless.ciel.party) | Search compatible providers for lossless audio. | music, lossless, multi-provider | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Monochrome API](https://tracks.monochrome.st), [Instable](https://instable.arcod.xyz), [Ciel FLAClo fallback](https://flaclo.ciel.party), [Arcod fallback](https://arcod.xyz), [Pencari fallback](https://stream.pencarimovie.com) | Monochrome and Instable provider APIs, FLAC probing and matching-recording fallbacks. | audio | deployed | ciel-device-pairing | — | TRACK_ID_SECRET, MONOCHROME_BASE_URL, INSTABLE_BASE_URL, FLACLO |
| [Ciel Flawwless](https://flawwless.ciel.party) | Find and play Internet Archive FLAC recordings with quality preferences. | music, flac, lossless, internet-archive | 1.0.0 | Ciel Android, Ciel Android TV, Ciel Desktop | [Internet Archive](https://archive.org) | Internet Archive advanced search and item metadata, with FLAC STREAMINFO probing and rendition selection. | audio | deployed | ciel-device-pairing | quality (lossless, high, low; default lossless) | — |
<!-- catalog:end -->

## How the services work

### Endpoints

Audio add-ons expose a consistent set of routes:

- `GET /` — public service description and links to setup information.
- `GET /setup` — setup and troubleshooting instructions.
- `GET /manifest.json` — the public add-on manifest used by compatible Ciel clients.
- `GET /search?q=QUERY` — searches the configured providers.
- `GET /stream/TRACK_ID` — resolves a selected track to a playable stream response.

Artist Signatures is a separate artist-metadata service rather than an audio manifest. Its public landing and setup pages describe the service; protected signature lookups are handled by the bundled upstream adapter.

### Device authentication

Search, stream resolution, and signature lookups are protected by Ciel device authentication. A paired client sends an Ed25519-signed Ciel token together with a P-256 proof bound to the requested add-on hostname. Public landing pages, setup pages, and audio manifests do not require pairing.

Current official Android and Android TV builds can use hardware-backed Android key attestation on supported devices. Other supported devices, including Desktop, use a one-time pairing code supplied by the operator. Do not put pairing codes, provider credentials, API tokens, or signing keys in source files or URLs.

### Quality and fallback behavior

Quality choices are preferences over provider renditions; they are not audio transcoders. Strict FLAC paths inspect the returned audio rather than trusting a provider's filename or label. Cross-provider fallback is deliberately limited to matching recordings and uses title, artist, and duration checks where available. A fallback can still be unavailable when upstream providers are down or do not carry the same recording.

## Repository layout

| Path | Purpose |
| --- | --- |
| `addons/` | Cloudflare Worker entrypoints for the nine add-ons. |
| `auth/` | Device-pairing/authentication Worker, Android attestation verification, and D1 schema. |
| `catalog/addons.json` | Source of truth for add-on names, descriptions, URLs, versions, settings, sources, and configuration keys. |
| `shared/` | Shared auth verification, Worker wrappers, landing/setup pages, audio probing, and provider fallback logic. |
| `upstream/` | Pinned upstream projects and source snapshots used by the add-ons. |
| `integration/` | Scripts and patches for integrating add-on support into the Ciel clients. |
| `tests/` | Unit and integration tests for authentication, catalogs, add-on behavior, and media handling. |
| `docs/` | Operator, deployment, and per-add-on setup documentation. |
| `tools/` | Build/deployment, catalog, setup-guide, and live-manifest utilities. |

## Development

Use Node.js 22.13 or newer and npm.

```sh
npm ci
npm test
npm run build
```

- `npm test` runs the Node test suite and verifies that the generated catalog and setup guide are up to date.
- `npm run build` bundles the Worker entrypoints into `dist/`.
- `npm run catalog:readme` regenerates the catalog table in this README from `catalog/addons.json`.
- `npm run guides:write` regenerates `docs/addon-setup.md` from the shared setup guides.
- `npm run check:live` compares deployed audio manifests with the catalog. It requires network access and live service endpoints; it does not replace the offline test suite.

When changing catalog entries, update `catalog/addons.json`, then run `npm run catalog:readme` and `npm run guides:write`. Keep generated documentation committed with the catalog change.

## Deployment

Workers are deployed to Cloudflare. Set the deployment credentials in your shell or CI secret store:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_ZONE_ID`
- `CLOUDFLARE_D1_ID` when deploying the authentication Worker

Run tests and build before deploying. The repository's deployment script can deploy the authentication service and selected add-ons:

```sh
node tools/deploy.mjs addon-auth flachires signature flaclo monochrome hires trueloss selfflac loless flawwless
```

The authentication Worker uses the `ciel-addon-auth` D1 database and requires `SIGNING_JWK` as a Cloudflare secret. Preserve the signing key across deployments; rotating it invalidates existing tokens until clients refresh.

Some add-ons need additional Cloudflare bindings or secrets. The main examples are:

- **FLAC Hi-Res:** Qobuz app ID, user token, and app secret; Tidal access token and optional country code.
- **FLAClo:** `MEDIA_KEY` for signed temporary media URLs.
- **LoLess:** `TRACK_ID_SECRET` for stable track identifiers.
- **Monochrome / Hi-Res / FLAC Hi-Res / LoLess:** optional FLAClo service binding using the private `CielFlacloInternal` entrypoint for fallback.
- **Self FLAC:** hostname, server type, HTTPS server URL, server credentials, and a `MEDIA_KEY`. See the dedicated guide before exposing a self-hosted library.

Use Cloudflare secret bindings for credentials. The detailed operator instructions and exact variables are in [docs/operations.md](docs/operations.md), [docs/addon-setup.md](docs/addon-setup.md), and [docs/selfflac-setup.md](docs/selfflac-setup.md).

## Ciel client integration

The `integration/` directory contains the client integration patches and scripts. They are tied to specific Android and Desktop revisions; check [docs/operations.md](docs/operations.md) before applying them to a checkout. The pairing patches can be applied with:

```sh
node integration/apply-pairing.mjs android /path/to/Ciel
node integration/apply-pairing.mjs desktop /path/to/Ciel-Desktop
```

The browser player does not currently provide the same add-on support as the desktop application.

## Upstream sources and licensing

The `upstream/` directory contains pinned source snapshots used by individual add-ons. Their projects have different origins and licensing terms; inspect each upstream directory's README and LICENSE, and see `provenance.json` for source provenance. This repository does not provide one blanket license for every bundled upstream project. Some upstream projects have no detected license in the repository documentation, so review permissions before redistributing or deploying modified upstream code.

## Documentation

- [Operator and deployment guide](docs/operations.md)
- [Add-on setup guide](docs/addon-setup.md)
- [Self FLAC setup guide](docs/selfflac-setup.md)
- [Add-on catalog](catalog/addons.json)
- [Source provenance](provenance.json)
