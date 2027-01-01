// Open Waters AIS layer adapter, adapted from the supplied openwaters-ais.js.
// It feeds the app's canonical MMSI store instead of drawing a separate Leaflet layer,
// preserving the existing search, vessel panel, image lookup and track workflow.
import { VectorTile } from 'https://esm.sh/@mapbox/vector-tile@2.0.3';
import Pbf from 'https://esm.sh/pbf@4.0.1';

const API = 'https://ais.openwaters.io/v1/vessels';

export function addOpenWaters(map, { refreshMs = 30000, onPosition } = {}) {
  if (!map || typeof map.getBounds !== 'function') throw new TypeError('A Leaflet map is required');
  if (typeof onPosition !== 'function') throw new TypeError('onPosition callback is required');

  map.attributionControl?.addAttribution(
    '<a href="https://openwaters.io/ais/" target="_blank" rel="noopener">Open Waters AIS</a>'
  );
  let run = 0, stopped = false, timer = null, busy = false;

  async function loadTile(z, x, y, found) {
    const url = API + '/tiles/' + z + '/' + x + '/' + y +
      '?max_age=24h&max_age_moving=2h';
    const res = await fetch(url, { headers: { Accept: 'application/vnd.mapbox-vector-tile' } });
    if (res.status === 204 || !res.ok) {
      if (res.status !== 204) throw new Error('Tile HTTP ' + res.status);
      return;
    }
    const tile = new VectorTile(new Pbf(await res.arrayBuffer()));
    const layer = tile.layers && tile.layers.vessels;
    for (let i = 0; layer && i < layer.length; i++) {
      const feature = layer.feature(i);
      const geometry = feature.toGeoJSON(x, y, z).geometry;
      if (!geometry || !Array.isArray(geometry.coordinates)) continue;
      const [lon, lat] = geometry.coordinates;
      const p = feature.properties || {};
      const mmsi = String(p.mmsi ?? feature.id ?? '');
      if (!/^\d{9}$/.test(mmsi) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      found.set(mmsi, {
        mmsi, lat, lon,
        name: String(p.name || p.shipname || '').trim(),
        type: p.ship_type ?? p.type ?? '',
        imo: p.imo ?? '',
        sog: Number(p.sog), cog: Number(p.cog), heading: Number(p.heading),
        time: p.position_at || p.timestamp || p.time || new Date().toISOString(),
        source: 'Open Waters AIS · vector tiles',
        attribution: 'Open Waters AIS (https://openwaters.io/ais/)',
        license: p.license || ''
      });
    }
  }

  async function refresh() {
    if (stopped || busy) return;
    busy = true;
    const id = ++run;
    try {
      const z = Math.max(0, Math.min(14, Math.floor(map.getZoom())));
      const n = 2 ** z;
      const bounds = map.getBounds();
      const nw = map.project(bounds.getNorthWest(), z).divideBy(256).floor();
      const se = map.project(bounds.getSouthEast(), z).divideBy(256).floor();
      const jobs = new Map(), found = new Map();
      // Limit a single refresh to 16 unique tiles to avoid bursts on very wide views.
      for (let x = nw.x; x <= se.x && jobs.size < 16; x++) {
        for (let y = Math.max(0, nw.y); y <= Math.min(n - 1, se.y) && jobs.size < 16; y++) {
          const wx = ((x % n) + n) % n;
          jobs.set(wx + '/' + y, () => loadTile(z, wx, y, found));
        }
      }
      const results = await Promise.allSettled([...jobs.values()].map(job => job()));
      if (stopped || id !== run) return;
      let failures = 0;
      for (const result of results) if (result.status === 'rejected') failures++;
      for (const vessel of found.values()) onPosition(vessel, true);
      console.info('Open Waters AIS: ' + found.size + ' vessels in view; ' +
        jobs.size + ' tiles; ' + failures + ' tile errors.');
    } catch (error) {
      console.warn('Open Waters AIS refresh failed; other feeds continue.', error);
    } finally {
      busy = false;
    }
  }

  map.on('moveend', refresh);
  timer = setInterval(refresh, Math.max(15000, refreshMs));
  refresh();

  return {
    refresh,
    close() {
      stopped = true;
      run++;
      if (timer) clearInterval(timer);
      map.off('moveend', refresh);
    }
  };
}
