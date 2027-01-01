# AIS source setup and licensing

## Enabled in GitHub Pages

### Open Waters AIS

- The supplied `openwaters-ais.js` uses the vector-tile endpoint: `https://ais.openwaters.io/v1/vessels/tiles/{z}/{x}/{y}`.
- Anonymous use is available for non-commercial use; no API key is required.
- The adapter computes tiles from the current Leaflet viewport, limits each refresh to 16 tile requests, and refreshes after map movement and every 30 seconds.
- Tiles are decoded using `@mapbox/vector-tile` and `pbf` ESM packages from esm.sh. Vessel reports are merged into the existing shared MMSI store; the adapter does not create a second marker layer.
- The app requests Open Waters vessel history first when a vessel is selected, then falls back to OpenSeaFeed history.
- Open Waters is credited in the Leaflet attribution control. Underlying receiver/source licenses can differ; retain source metadata and follow the source-specific terms.
- Documentation: https://openwaters.io/api/ais/

### Digitraffic / Fintraffic

- Endpoint: `https://meri.digitraffic.fi/api/ais/v1/locations`.
- No API key is required. The app polls a 500 km radius around Helsinki once per minute and sends the documented `Digitraffic-User` application-identification header.
- Location coordinates are GeoJSON [longitude, latitude]. `timestampExternal` is milliseconds since epoch.
- Licence: Creative Commons Attribution 4.0 (CC BY 4.0).
- Official documentation: https://www.digitraffic.fi/en/marine-traffic/

## Reviewed but not enabled: BarentsWatch

BarentsWatch offers Norwegian coastal and Svalbard AIS coverage. It requires a registered AIS API client and OAuth client-credentials token (`scope=ais`). Its client secret and access token must be stored server-side in environment secrets and exchanged by a backend/edge worker. Never add either to `index.html`, a public JavaScript module, or Git history.

Documentation:
- https://developer.barentswatch.no/docs/AIS/live-ais-api/
- https://developer.barentswatch.no/docs/appreg/

## Reviewed but not enabled: AISHub

AISHub access is reciprocal and requires an eligible contributing receiver and approved credentials. Do not scrape its website or redistribute data outside its terms.

## Removed

AISStream-specific browser relay code and its old Cloudflare Worker have been removed.

## Security

No provider secret or API key is committed in this folder. GitHub Pages is a public static site; any credential placed in its JavaScript is public to every visitor. Credentialed sources must use a backend/edge worker with secrets configured outside Git.
