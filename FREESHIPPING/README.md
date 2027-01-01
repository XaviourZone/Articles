# OPEN OCEANS — Live Maritime Map

A mobile-first live AIS map. Independent providers are merged by MMSI into the existing vessel store, so the map, search, vessel details, vessel images and recent-track workflow continue to use the same records.

## Open the site

https://xaviourzone.github.io/Articles/FREESHIPPING/

## Enabled AIS sources

- **OpenSeaFeed** — the existing global live WebSocket, fleet snapshot and recent-history fallback.
- **Open Waters AIS** — anonymous, non-commercial vector-tile feed. The supplied `openwaters-ais.js` was adapted to read only tiles covering the current Leaflet viewport, decode the vector tiles and pass vessel positions into the app's shared MMSI store. It refreshes after map movement and every 30 seconds. A refresh is capped at 16 tile requests; failed tiles do not prevent successful tiles or other feeds from working. Open Waters is also tried first for selected-vessel historical tracks.
- **Digitraffic / Fintraffic** — public Finnish/Baltic AIS locations, polled once per minute within a 500 km radius of Helsinki. The request identifies this application with the documented `Digitraffic-User` header. Data is credited under CC BY 4.0.

Each source adds its own data to the existing map; no provider draws a separate set of vessel markers. The selected vessel's source credit is available in the source label tooltip and map attribution.

## Additional providers reviewed

**BarentsWatch** offers useful Norwegian coastal and Svalbard coverage not supplied by the global Open Waters tiles in the same way. It requires a registered AIS API client and OAuth client-credentials token, so it is not enabled in this static public site. A server-side proxy with credentials stored as environment secrets is needed. **AISHub** is reciprocal and requires an eligible contributing receiver and approved access. No credentials have been embedded.

AISStream-specific integration code and its old Cloudflare Worker have been removed.

## Limitations

- Free AIS sources have uneven geographic coverage, receiver outages, reporting gaps and varying delays. No feed can show a vessel that no receiver has heard.
- Open Waters requests are limited to the current viewport, capped at 16 tiles per refresh and refreshed every 30 seconds or after map movement.
- Digitraffic is regional, not global; it is not expected to materially increase vessel counts in the Indian Ocean.
- Vessel history depends on the provider's archive and the vessel's AIS reporting frequency. Positions do not prove the vessel's exact path between transmissions.
- This map is not for navigation or safety-of-life decisions.
- Leaflet, vector-tile decoder dependencies and map tiles load from public CDNs and require internet access.

## Attribution

Open Waters AIS is credited in the Leaflet attribution control. Digitraffic / Fintraffic is credited there under CC BY 4.0. Open Waters underlying source licenses can vary; preserve provider source metadata and comply with applicable source terms. Base-map attribution is provided by the selected Leaflet tile layer.
