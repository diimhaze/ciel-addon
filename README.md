# Ciel addons

Cloudflare Workers and source backups for Ciel Android and Ciel Desktop.

The [addon catalog](catalog/addons.json) contains short descriptions, tags, URLs, status, authentication, settings and configuration keys. Flawwless is listed as planned until its upstream source is confirmed.

## Add-on catalog

<!-- catalog:start -->
| Add-on | Description | Tags | Type | Status | Authentication | Settings | Configuration keys |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Ciel FLAC Hi-Res](https://flachires.ciel.party) | Search Qobuz and Tidal, with a labeled FLAClo fallback when unavailable. | music, flac, hi-res, qobuz, tidal | audio | deployed | ciel-device-pairing | — | QOBUZ_APP_ID, QOBUZ_USER_TOKEN, QOBUZ_APP_SECRET, TIDAL_ACCESS_TOKEN, TIDAL_COUNTRY, FLACLO |
| [Ciel Artist Signatures](https://signature.ciel.party) | Find documented artist signature artwork for Ciel. | artists, signatures, artwork | artist-metadata | deployed | ciel-device-pairing | — | — |
| [Ciel Monochrome](https://monochrome.ciel.party) | Search a Monochrome-compatible source for lossless audio. | music, lossless, monochrome | audio | deployed | ciel-device-pairing | — | MONOCHROME_BASE_URL, FLACLO |
| [Ciel Hi-Res](https://hires.ciel.party) | Search multiple providers for high-resolution audio. | music, lossless, hi-res | audio | deployed | ciel-device-pairing | quality (lossless, high, low; default lossless) | — |
| [Ciel FLAClo](https://flaclo.ciel.party) | Find FLAC streams with selectable quality preferences. | music, flac, lossless, hi-res | audio | deployed | ciel-device-pairing | quality (auto, lossless, hires, strict; default auto) | MEDIA_KEY |
| [Ciel TrueLoss](https://trueloss.ciel.party) | Search Tidal and Internet Archive audio sources. | music, lossless, tidal, internet-archive | audio | deployed | ciel-device-pairing | — | — |
| [Ciel Self FLAC](https://selfflac.ciel.party) | Browse and play audio from a self-hosted music library. | music, self-hosted, subsonic, jellyfin, plex | audio | deployed | ciel-device-pairing | — | SELFFLAC_HOSTNAME, SERVER_TYPE, SERVER_URL, SERVER_USER, SERVER_PASSWORD, MEDIA_KEY |
| [Ciel LoLess](https://loless.ciel.party) | Search compatible providers for lossless audio. | music, lossless, multi-provider | audio | deployed | ciel-device-pairing | — | TRACK_ID_SECRET, MONOCHROME_BASE_URL, INSTABLE_BASE_URL, FLACLO |
| Ciel Flawwless | Planned Ciel addon. Provider and capabilities await confirmation. | ciel, addon | unconfirmed | awaiting-upstream | ciel-device-pairing | — | — |
<!-- catalog:end -->

Edit `catalog/addons.json` and run `npm run catalog:readme` to update this table. Configuration entries are binding names only. Keep credentials in Cloudflare secrets.

Audio Worker manifests read their names, descriptions and tags from this catalog. To onboard Flawwless, confirm the upstream repository or API, its license and its settings, then add its Worker and deployment entry. Planned entries cannot produce a public manifest.

| Host | Upstream snapshot |
| --- | --- |
| flachires.ciel.party | [confnameless/confih-addon](https://github.com/confnameless/confih-addon) |
| signature.ciel.party | [PandaFron-t/bitchord-artist-signatures-api](https://github.com/PandaFron-t/bitchord-artist-signatures-api) |
| monochrome.ciel.party | [acedreamer/bitchord-monochrome-addon](https://github.com/acedreamer/bitchord-monochrome-addon) |
| hires.ciel.party | [juanjoblol/bitchord-hires-addon](https://github.com/juanjoblol/bitchord-hires-addon) |
| flaclo.ciel.party | [Unknown2077/bitchord-flac-addon](https://github.com/Unknown2077/bitchord-flac-addon) |
| trueloss.ciel.party | [OreoMuncher45/bitchord-flac-addon](https://github.com/OreoMuncher45/bitchord-flac-addon) |
| selfflac.ciel.party | [rairulyle/bitchord-selfhosted-addon](https://github.com/rairulyle/bitchord-selfhosted-addon) |
| loless.ciel.party | [shivamsingh-07/lossless-addon](https://github.com/shivamsingh-07/lossless-addon) |

Upstream matches were inferred from the names supplied. Original snapshots, licenses and attribution are in upstream/. Exact revisions are recorded in provenance.json. Check the upstream terms before redistribution. The hires snapshot has no detected license.

## Deployment

Run npm ci, npm test and npm run build. The deploy command uploads only the selected Workers and attaches their custom domains.

Set CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_ZONE_ID. Set CLOUDFLARE_D1_ID when deploying the authentication Worker. Then run

    node tools/deploy.mjs addon-auth flachires signature flaclo monochrome hires trueloss selfflac loless

The existing D1 database is ciel-addon-auth. Its schema is in auth/schema.sql. The auth Worker requires SIGNING_JWK, an Ed25519 private JWK stored as a Cloudflare secret. Preserve it when deploying. Rotating it invalidates existing tokens until clients refresh. The deploy tool preserves secret bindings.

## Device pairing

Issue a one-time code with node tools/issue-code.mjs using a Cloudflare token with D1 write access. Codes expire after seven days. Share a code only with the intended device owner. In the updated clients, enter it under Settings → Sources → Pair Ciel device on Android or Settings → Addons on Desktop.

The service registers a P-256 public key and issues one-hour Ed25519-signed tokens after a fresh challenge. Addons verify the token and a host-bound proof. Android stores the key in Android Keystore. Desktop uses Electron safeStorage and refuses pairing without an encrypted OS keychain. Device records can be revoked by setting devices.revoked to 1 in D1. Existing tokens expire within one hour.

Pairing approves a device key. It does not attest the identity of the application or guarantee that another app cannot use a copied key or proof. A proof can be replayed against its host for up to two minutes. Stronger Android app identity requires hardware attestation or Play Integrity and an appropriate verification service. Desktop has no general equivalent. Never distribute pairing codes in source.

## Provider configuration

Set these in the relevant Worker’s Cloudflare bindings. Keep credentials in secret bindings.

- flachires needs QOBUZ_APP_ID, QOBUZ_USER_TOKEN and QOBUZ_APP_SECRET for Qobuz. TIDAL_ACCESS_TOKEN and optionally TIDAL_COUNTRY enable Tidal. Tokens must be authorized and renewed by the operator. This Worker ports the search and stream endpoints, without the upstream Python dashboard or account pool.
- selfflac needs SERVER_TYPE set to subsonic, jellyfin or plex, SERVER_URL set to a reachable HTTPS server, and SERVER_PASSWORD set to the server token or Subsonic password. Set SERVER_USER for Subsonic. MEDIA_KEY signs temporary playback URLs. This port uses Worker bindings for configuration and does not include the original setup dashboard.
- loless requires TRACK_ID_SECRET. flaclo uses MEDIA_KEY for temporary proxied playback links. Check the Worker bindings before deploying. Provider credentials and self-hosted server settings must be supplied by the operator.
- monochrome and loless can use an operator-controlled, compatible HTTPS service through MONOCHROME_BASE_URL. The Monochrome Worker uses this URL for both search and streaming and supports both search API formats. Its default is https://monochrome-api.samidy.com. loless also supports INSTABLE_BASE_URL. Upstream services may reject requests or lack healthy provider tokens.

### Self FLAC on your own domain

Deploy `selfflac` in your Cloudflare account and zone. Set `SELFFLAC_HOSTNAME` to your domain and `SELFFLAC_WORKER_NAME` to a distinct Worker name before running `node tools/deploy.mjs selfflac`. Set `SERVER_TYPE` to `subsonic`, `jellyfin` or `plex`, `SERVER_URL` to the reachable HTTPS server, and `SERVER_PASSWORD` to its password or API token in the Worker’s secret bindings. Subsonic also requires `SERVER_USER`. Set `MEDIA_KEY` to a random 32-byte base64url key in a secret binding. Keep the Cloudflare API token, server credentials and media key out of the repository. Add the resulting HTTPS URL in Ciel and pair the device.

Audio links returned by external providers may be usable outside Ciel while valid. The two Worker-generated media routes use expiring signed links because media players cannot attach addon authentication headers. Upstream services may restrict availability by region, entitlement or network.

Hi-Res search results carry the metadata needed for cross-provider fallback in their track IDs. The Worker can match the same title, artist and duration after a request reaches a different instance. Older track IDs remain accepted.

Monochrome also tries matching recordings from the Hi-Res providers and FLAClo when its configured service cannot return a playable stream. It requires matching title and artist, with a duration difference of at most five seconds when both durations are available. When Monochrome search is unavailable, search can return FLAClo results marked with `source: FLAClo`. Older numeric IDs still use the configured service directly. The `FLACLO` service binding calls the private `CielFlacloInternal` entrypoint and permits signed FLAClo media links. Deploy FLAClo before Monochrome.

## Client changes

The pairing patches target Android revision `d55cee5c282a81a4a6979838d3c6b1f5a7cecb2c` and Desktop revision `312ab8b97bc92be966a3a000b1aab8fc98fea0c9`. From this repository, apply each patch to a checkout at the corresponding revision.

```sh
node integration/apply-pairing.mjs android /path/to/Ciel
node integration/apply-pairing.mjs desktop /path/to/Ciel-Desktop
```

The older `patch-*.mjs` scripts describe the original integration and are superseded by these pairing patches. The clients preserve existing source choices and add missing Ciel sources once. Android and Desktop support pairing. The browser player currently requires the desktop app for add-ons.

The client changes are in [Android PR 203](https://github.com/diimhaze/Ciel/pull/203) and [Desktop PR 185](https://github.com/diimhaze/Ciel-Desktop/pull/185). They require new app releases for installed clients to use pairing. After updating, add audio addons by URL if needed. Signature is configured separately in the app’s artist signature settings. The browser player does not currently support add-ons.

## Verification

Run `npm ci`, `npm test` and `npm run build` with Node 22.13 or newer. Tests cover the pairing SQL, one-time codes, refresh, revocation, signed tokens and host binding. CI runs these checks on pushes and pull requests. Android compilation requires JDK 21 and the Android SDK.

Run `npm run check:live` to compare deployed audio manifests with the catalog. It checks names, descriptions, tags, pairing requirements, resources and settings without creating a device or accessing provider credentials. It requires working DNS and network access. Artist signatures use a separate authenticated API.

The December 18, 2026 live checks verified search and FLAC bytes for FLAC Hi-Res, Monochrome, Hi-Res, FLAClo, TrueLoss and LoLess, plus an artist signature lookup. Some results use the labeled FLAClo fallback. Qobuz and Tidal require authorized credentials for their own streams. Self FLAC passed a paired playback test against a simulated Jellyfin server; live playback requires a configured server. The [Android](https://github.com/diimhaze/Ciel/actions/runs/50205100674) and [Desktop](https://github.com/diimhaze/Ciel-Desktop/actions/runs/50206415020) integration checks passed for the linked client branches.

The live test in `tests/live.mjs` requires a fresh `CIEL_TEST_CODE`. Set `CIEL_TEST_SEARCH=1` to check provider searches, `CIEL_TEST_STREAM=1` to require stream URLs, or `CIEL_TEST_MEDIA=1` to also request a small audio byte range. Set `CIEL_TEST_LOSSLESS=1` to require FLAC bytes and `CIEL_TEST_QUALITY` to pass a quality setting. Use `CIEL_TEST_NAMES=flaclo,trueloss` to select providers. The test exits with an error when a requested check fails. It creates a registered device, whose ID is printed. Revoke or delete that device afterward. DNS resolves normally unless `CIEL_CLOUDFLARE_IP` is set for troubleshooting. Provider searches and streams depend on upstream availability and configuration.
