# OPEN OCEANS — Live Maritime Map

A mobile-first live AIS map. The page merges vessel reports from independent public feeds by MMSI, so the map, search, vessel details, photos and recent-track view share one vessel record.

## Open the site

https://xaviourzone.github.io/Articles/FREESHIPPING/

## Data sources

- **OpenSeaFeed** — existing anonymous global WebSocket, fleet snapshot and recent-history fallback.
- **Open Waters AIS** — anonymous non-commercial WebSocket and regional GeoJSON snapshots. The app rotates through 27 maritime corridors. Its snapshot poller makes 15 area requests per minute; each query and live subscription stays within the anonymous 100-square-degree area limit. Two 7° × 7° live boxes are subscribed at a time (98 square degrees total).
- **Digitraffic / Fintraffic** — public Finnish/Baltic AIS locations, polled once per minute within a 500 km radius of Helsinki. The API asks applications to identify themselves and publishes the data under CC BY 4.0.

Open Waters source metadata and attribution are retained on vessel records. The map credits Open Waters AIS and Digitraffic/Fintraffic; the selected vessel's source field also exposes its source credit as a tooltip.

## Tracks

When a vessel is selected, the app requests its Open Waters track first and falls back to OpenSeaFeed history. Historical fixes are merged with live fixes and deduplicated by position. Tracks are only as complete as the source archives and receiver coverage.

## Additional providers

BarentsWatch offers valuable Norwegian and Svalbard coverage, but requires a registered AIS API client and OAuth client-credentials token. Do not put its client secret or access token in this public repository. A server-side proxy/worker with secrets stored as environment secrets is required before it can be enabled. AISHub access is reciprocal and requires a contributing receiver and approved API credentials.

AISStream-specific code and its old proxy worker have been removed.

## Important limitations

- Free AIS sources have uneven geographic coverage, receiver outages, reporting gaps and varying delays. A provider cannot show a vessel that no receiver has heard.
- Open Waters anonymous limits can change under service load. The current polling schedule intentionally leaves request headroom for individual track lookups.
- Digitraffic is regional, not a global feed. Its addition will not materially increase vessel counts in the Indian Ocean.
- A vessel's reported AIS positions are not proof of its exact path between transmissions. This map is not for navigation or safety-of-life decisions.
- Globe/map libraries and map tiles are loaded from public CDNs and require internet access.

## Attribution

AIS data credits are displayed in the map attribution control. Open Waters source-level licenses and credit may differ by underlying receiver/network; consult the source attribution and license carried with each record. Digitraffic / Fintraffic data is CC BY 4.0. Base map attribution is provided by Leaflet's selected map layer.
