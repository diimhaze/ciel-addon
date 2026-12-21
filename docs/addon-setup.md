# Ciel addon setup

Each hosted addon has a public setup page. Self-hosted deployments may need operator configuration.

## Ciel FLAC Hi-Res

[Open setup page](https://flachires.ciel.party/setup)

Provider credentials are needed for direct Qobuz and Tidal playback. The Ciel operator manages them.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Pair your device and enable FLAC Hi-Res in Sources/Addons. Search for a track. Results may use the labeled FLAClo fallback when providers are unavailable.

### Operator configuration

- For Qobuz, set QOBUZ_APP_ID and QOBUZ_USER_TOKEN as Worker secrets. Set QOBUZ_APP_SECRET for signed playback URLs.
- For Tidal, set TIDAL_ACCESS_TOKEN and optionally TIDAL_COUNTRY (default US). Use authorized accounts and renew expired tokens.
- Bind FLACLO to the ciel-flaclo service entrypoint CielFlacloInternal for fallback. Deploy FLAClo first.

Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.

### Troubleshooting

- If only fallback results appear, check provider credentials, region and the FLACLO binding.

## Ciel Artist Signatures

[Open setup page](https://signature.ciel.party/setup)

No additional addon setup is needed. Ciel uses this service for artist signature artwork.

### Troubleshooting

- If an artist has no signature, the archive or Wikimedia sources may have no documented match. Check device pairing if requests are rejected.

## Ciel Monochrome

[Open setup page](https://monochrome.ciel.party/setup)

The default provider is configured automatically. A custom compatible HTTPS service is optional.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Enable Monochrome in Ciel and search for a track. Ciel requests an available stream and may use a matching fallback.

### Operator configuration

- Set MONOCHROME_BASE_URL to a compatible HTTPS API if you operate a provider. Without it, the Worker uses its default provider and pool.
- For FLAClo fallback, bind FLACLO to the ciel-flaclo service entrypoint CielFlacloInternal.

Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.

### Troubleshooting

- If playback fails, check provider availability and whether the requested recording has a matching fallback.

## Ciel Hi-Res

[Open setup page](https://hires.ciel.party/setup)

No provider credentials are configured for the hosted addon. Choose a quality preference in Ciel if desired.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Enable Hi-Res in Sources/Addons. In its settings choose lossless, high or low. The default is lossless.
2. Search for a track and play a result. Availability depends on Arcod and Pencari.

### Operator configuration

- Bind FLACLO to ciel-flaclo entrypoint CielFlacloInternal for matching-recording fallback.

Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.

### Troubleshooting

- If a result will not play, retry the search or check whether the upstream provider has that recording.

## Ciel FLAClo

[Open setup page](https://flaclo.ciel.party/setup)

The hosted addon is ready after pairing. Self-hosted Workers require a media signing key.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Enable FLAClo and choose auto, lossless, hires or strict quality in addon settings. Auto is the default. Search and play a track.
2. Use strict when you want only FLAC results that pass the audio check.

### Operator configuration

- For a separate deployment, set MEDIA_KEY to a random base64url-encoded 32-byte secret. Keep it stable across deployments.
- Deploy from the repository using the instructions in docs/operations.md. Some upstream sources depend on external availability.

Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.

### Troubleshooting

- If proxied playback fails, check MEDIA_KEY and search again for a fresh signed link.

## Ciel TrueLoss

[Open setup page](https://trueloss.ciel.party/setup)

No additional provider configuration is needed for the hosted addon.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Enable TrueLoss in Sources/Addons, search for a track and play an available result.

### Troubleshooting

- Results depend on the availability of the Monochrome Tidal and Internet Archive sources. Retry with another recording if needed.

## Self FLAC

See the [detailed Self FLAC guide](selfflac-setup.md) or the [live setup page](https://selfflac.ciel.party/setup).

## Ciel LoLess

[Open setup page](https://loless.ciel.party/setup)

The hosted addon is ready after pairing. A separate Worker deployment needs a stable track-signing secret.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Enable LoLess in Sources/Addons, search for a track and play a result.

### Operator configuration

- Set TRACK_ID_SECRET to a strong random secret and keep it stable so existing track IDs remain valid.
- Optionally set MONOCHROME_BASE_URL and INSTABLE_BASE_URL to compatible HTTPS providers. Bind FLACLO to ciel-flaclo entrypoint CielFlacloInternal for FLAClo fallback.

Set secrets in Cloudflare Workers → Settings → Variables and Secrets. Keep credentials out of Git and URLs.

### Troubleshooting

- After rotating the signing secret, search again for new track IDs. Check upstream availability if no results appear.

## Ciel Flawwless

[Open setup page](https://flawwless.ciel.party/setup)

No account or provider token is needed for the hosted addon. Quality selection is optional.

### Pair your device

1. Use a current official Ciel build. Android and Android TV automatically verify the signed app on supported hardware.
2. If automatic verification is unavailable, obtain a one-time code from the Ciel operator and use Pair Ciel device in Settings. Desktop also requires a code.
3. Hosted audio addons are included by default on new Ciel installations. Search for a track and play a result.

### Use in Ciel

1. Enable Flawwless in Sources/Addons. Choose lossless, high or low in addon settings. The default is lossless.
2. Search for a recording on Internet Archive and play an available FLAC rendition. Quality selects an existing file and does not transcode it.

### Troubleshooting

- Some Archive items have no accessible FLAC files. Try another recording if a search returns no playable results.
