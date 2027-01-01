# AIS source setup and licensing

## Enabled in GitHub Pages

### Open Waters AIS

- Endpoint: `wss://ais.openwaters.io/v1/stream` and `https://ais.openwaters.io/v1/vessels`.
- Anonymous access is free for non-commercial use; no API key is required.
- Anonymous limits documented by Open Waters: 2 concurrent streams per address, 20 messages/second per stream, 100 square degrees per stream/query, and 20 area/list queries per minute.
- The app polls 15 regional snapshots per minute (one request every 4 seconds) and leaves headroom for track requests. The live subscription uses two 7° × 7° boxes (98 square degrees total) and rotates every 12 seconds.
- The API's source/attribution/license metadata is retained with each vessel record. Underlying source licenses vary; preserve their credits and follow each source's terms.
- Documentation: https://openwaters.io/api/ais/

### Digitraffic / Fintraffic

- Endpoint: `https://meri.digitraffic.fi/api/ais/v1/locations`.
- No API key is required. The app polls a 500 km radius around Helsinki once per minute and sends the documented `Digitraffic-User` application-identification header.
- Location coordinates are GeoJSON [longitude, latitude]. `timestampExternal` is milliseconds since epoch.
- Licence: Creative Commons Attribution 4.0 (CC BY 4.0).
- Official documentation: https://www.digitraffic.fi/en/marine-traffic/

## Not enabled: BarentsWatch

BarentsWatch publishes separate Norwegian Coastal Administration live AIS coverage, including Norwegian coastal and Svalbard areas. It excludes some smaller fishing and leisure vessels and is geographically limited to Norwegian maritime zones. API use requires a registered AIS client and OAuth client-credentials token (`scope=ais`). The client secret must be stored in a server-side environment secret and exchanged for a short-lived access token by a backend/edge worker. Never add either secret or token to `index.html`, a public JavaScript module, or Git history.

Documentation:
- https://developer.barentswatch.no/docs/AIS/live-ais-api/
- https://developer.barentswatch.no/docs/appreg/

## Not enabled: AISHub

AISHub access is reciprocal: an operator must contribute a qualifying AIS receiver and obtain approved access. Do not scrape its website or redistribute data outside its terms. Keep its credentials server-side if access is granted.

## Removed

AISStream-specific browser relay code and its Cloudflare Worker were removed. The old worker expected a secret for a service no longer available.

## Security

No provider secret or API key is committed in this folder. GitHub Pages is a public static site; any credential placed in its JavaScript is public to every visitor. Add credentialed sources only through a backend/edge worker with secrets configured outside Git.
