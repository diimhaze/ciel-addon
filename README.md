# Ciel addons

Cloudflare Workers and source backups for Ciel Android and Ciel Desktop.

The [addon catalog](catalog/addons.json) contains short descriptions, tags, URLs, status, authentication, settings and configuration keys. Flawwless is listed as planned until its upstream source is confirmed.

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

    node tools/deploy.mjs addon-auth flachires signature monochrome hires flaclo trueloss selfflac loless

The existing D1 database is ciel-addon-auth. Its schema is in auth/schema.sql. The auth Worker requires SIGNING_JWK, an Ed25519 private JWK stored as a Cloudflare secret. Preserve it when deploying. Rotating it invalidates existing tokens until clients refresh. The deploy tool preserves secret bindings.

## Device pairing

Issue a one-time code with node tools/issue-code.mjs using a Cloudflare token with D1 write access. Codes expire after seven days. Share a code only with the intended device owner. In the updated clients, enter it under Settings → Sources → Pair Ciel device on Android or Settings → Addons on Desktop.

The service registers a P-256 public key and issues one-hour Ed25519-signed tokens after a fresh challenge. Addons verify the token and a host-bound proof. Android stores the key in Android Keystore. Desktop uses Electron safeStorage and refuses pairing without an encrypted OS keychain. Device records can be revoked by setting devices.revoked to 1 in D1. Existing tokens expire within one hour.

Pairing approves a device key. It does not attest the identity of the application or guarantee that another app cannot use a copied key or proof. A proof can be replayed against its host for up to two minutes. Stronger Android app identity requires hardware attestation or Play Integrity and an appropriate verification service. Desktop has no general equivalent. Never distribute pairing codes in source.

## Provider configuration

Set these in the relevant Worker’s Cloudflare bindings. Keep credentials in secret bindings.

- flachires needs QOBUZ_APP_ID, QOBUZ_USER_TOKEN and QOBUZ_APP_SECRET for Qobuz. TIDAL_ACCESS_TOKEN and optionally TIDAL_COUNTRY enable Tidal. Tokens must be authorized and renewed by the operator. This Worker ports the search and stream endpoints, without the upstream Python dashboard or account pool.
- selfflac needs SERVER_TYPE set to subsonic, jellyfin or plex, SERVER_URL set to a reachable HTTPS server, and SERVER_PASSWORD set to the server token or Subsonic password. Set SERVER_USER for Subsonic. MEDIA_KEY signs temporary playback URLs. This port uses Worker bindings for configuration and does not include the original setup dashboard.
- loless requires TRACK_ID_SECRET. flaclo uses MEDIA_KEY for temporary proxied playback links. These secrets were provisioned in Cloudflare.
- monochrome and loless can use an operator-controlled, compatible HTTPS service through MONOCHROME_BASE_URL. loless also supports INSTABLE_BASE_URL. The default Monochrome service returned HTTP 403 to Cloudflare Workers during testing, and the default Instable service reported no healthy Qobuz tokens.

Audio links returned by external providers may be usable outside Ciel while valid. The two Worker-generated media routes use expiring signed links because media players cannot attach addon authentication headers. Upstream services may restrict availability by region, entitlement or network.

## Client changes

The integration/patches directory contains reviewable patches for Ciel and Ciel Desktop. The scripts in integration/ reproduce the changes against clean checkouts of the corresponding repositories. Run patch-android.mjs then patch-android-ui.mjs for Android. Run patch-desktop.mjs, patch-desktop-ui.mjs and patch-desktop-sources.mjs for Desktop. Apply each script once.

The app changes require a new release. Existing installations can add the audio addons by URL after updating. Signature is configured separately in the app’s artist signature settings.

## Verification

The auth unit tests cover missing credentials, signed tokens and host binding. A live test paired a temporary device, refreshed its token and verified authenticated requests to all eight Workers. The temporary device records were removed afterward. Desktop type checking and app tests passed. Android compilation requires a JDK and Android SDK.

The live test in tests/live.mjs requires a fresh CIEL_TEST_CODE. It creates a registered device; revoke or delete that test device afterward. The test uses a Cloudflare IP for the custom domains while local DNS caches expire.
