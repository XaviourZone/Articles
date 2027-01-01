// Open Waters AIS adapter for OPEN OCEANS.
// Uses the anonymous non-commercial API. No API key or secret is stored here.
const API = 'https://ais.openwaters.io/v1';
const AREAS = [
  ['Gulf of Aden', 5,45,14,54], ['Red Sea',15,35,24,44],
  ['Arabian Gulf',20,45,29,54], ['Arabian Sea',5,60,14,69],
  ['Central Indian Ocean',-5,70,4,79], ['Bay of Bengal',5,80,14,89],
  ['Sri Lanka approaches',0,75,9,84], ['Andaman Sea',5,90,14,99],
  ['Malacca Strait',0,95,9,104], ['South China Sea',5,110,14,119],
  ['East China Sea',20,120,29,129], ['Japan approaches',30,130,39,139],
  ['North Sea',50,0,59,9], ['English Channel',45,-5,54,4],
  ['Western Mediterranean',35,-5,44,4], ['Caribbean Sea',10,-80,19,-71],
  ['West Africa',0,-10,9,-1], ['Brazil approaches',-10,-50,-1,-41],
  ['South Atlantic',-30,-20,-21,-11], ['Cape of Good Hope',-40,15,-31,24],
  ['East Africa',-10,40,-1,49], ['Persian Gulf approaches',20,50,29,59],
  ['Indonesia approaches',-10,100,-1,109], ['Australia east coast',-30,145,-21,154],
  ['US East Coast',30,-80,39,-71], ['US West Coast',30,-130,39,-121],
  ['Gulf of Mexico',20,-100,29,-91]
];

function validPosition(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
function snapshotRecord(feature, attribution) {
  const p = feature?.properties || {};
  const coordinates = feature?.geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const mmsi = String(p.mmsi ?? p.MMSI ?? feature.id ?? '');
  const lat = Number(coordinates[1]), lon = Number(coordinates[0]);
  if (!/^\d{9}$/.test(mmsi) || !validPosition(lat, lon)) return null;
  const source = String(p.source || 'Open Waters');
  const sourceKind = source.split(':')[0];
  const credit = p.attribution || attribution?.[sourceKind] ||
    'Open Waters AIS (https://openwaters.io/ais/)';
  return {
    mmsi, lat, lon, name: String(p.name || ''),
    type: p.type ?? '', imo: p.imo ?? '',
    sog: Number(p.sog), cog: Number(p.cog), heading: Number(p.heading),
    time: p.position_at || p.seen || new Date().toISOString(),
    source: 'Open Waters · ' + source,
    attribution: String(credit), license: p.license || ''
  };
}
function streamRecord(event) {
  const mmsi = String(event.mmsi ?? '');
  const lat = Number(event.lat), lon = Number(event.lon);
  if (!/^\d{9}$/.test(mmsi) || !validPosition(lat, lon)) return null;
  return {
    mmsi, lat, lon, name: String(event.name || event.ship_name || ''),
    type: event.type_code ?? event.ship_type ?? '',
    imo: event.imo ?? '', sog: Number(event.sog), cog: Number(event.cog),
    heading: Number(event.heading), time: event.position_at || event.time || new Date().toISOString(),
    source: 'Open Waters · ' + String(event.source || 'network'),
    attribution: String(event.attribution || 'Open Waters AIS (https://openwaters.io/ais/)'),
    license: event.license || '', station: event.station || ''
  };
}

/**
 * Start Open Waters on an existing Leaflet map.
 * onPosition(record, isSnapshot) must merge the record by MMSI into the app's
 * canonical vessel store. The returned handle stops both network feeds.
 */
export function addOpenWaters(map, onPosition) {
  if (!map || typeof map !== 'object') throw new TypeError('addOpenWaters requires a Leaflet map');
  if (typeof onPosition !== 'function') throw new TypeError('addOpenWaters requires an onPosition callback');

  if (map.attributionControl) {
    map.attributionControl.addAttribution(
      'AIS: <a href="https://openwaters.io/ais/" target="_blank" rel="noopener">Open Waters AIS</a>'
    );
  }

  let stopped = false, snapshotBusy = false, snapshotIndex = 0;
  let socket = null, retryCount = 0, retryTimer = null;
  let snapshotTimer = null, rotateTimer = null, streamGroup = 0;

  async function pollSnapshot() {
    if (stopped || snapshotBusy) return;
    snapshotBusy = true;
    const area = AREAS[snapshotIndex++ % AREAS.length];
    const [name, south, west, north, east] = area;
    try {
      const bbox = [south, west, north, east].join(',');
      const response = await fetch(API + '/vessels?bbox=' + encodeURIComponent(bbox), {
        headers: { Accept: 'application/geo+json, application/json' },
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const payload = await response.json();
      const features = Array.isArray(payload.features) ? payload.features : [];
      let count = 0;
      for (const feature of features) {
        const record = snapshotRecord(feature, payload.attribution);
        if (record) { onPosition(record, true); count++; }
      }
      if (count) console.info('Open Waters snapshot · ' + name + ': ' + count + ' positions');
    } catch (error) {
      console.warn('OPEN OCEANS: Open Waters snapshot failed for ' + name + '.', error);
    } finally {
      snapshotBusy = false;
    }
  }

  function streamBoxes(group) {
    // Two 7° × 7° boxes total 98 sq. degrees, below the anonymous 100°² cap.
    // Snapshot polling separately covers each full 9° × 9° region.
    const boxes = [];
    for (let n = 0; n < 2; n++) {
      const area = AREAS[(group * 2 + n) % AREAS.length];
      const [, south, west, north, east] = area;
      boxes.push([south + 1, west + 1, north - 1, east - 1]);
    }
    return boxes;
  }

  function subscribeNextGroup() {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const boxes = streamBoxes(streamGroup++ % Math.ceil(AREAS.length / 2));
    socket.send(JSON.stringify({ type: 'subscribe', bbox: boxes, snapshot: true }));
  }

  function connect() {
    if (stopped) return;
    clearTimeout(retryTimer);
    try {
      socket = new WebSocket(API.replace(/^https:/, 'wss:') + '/stream');
      socket.onopen = () => {
        retryCount = 0;
        subscribeNextGroup();
        clearInterval(rotateTimer);
        rotateTimer = setInterval(subscribeNextGroup, 12000);
        console.info('Open Waters AIS live stream connected.');
      };
      socket.onmessage = message => {
        try {
          const event = JSON.parse(message.data);
          if (event.type === 'error') {
            console.warn('Open Waters subscription notice:', event);
            return;
          }
          if (event.type !== 'event') return;
          const record = streamRecord(event);
          if (record) onPosition(record, false);
        } catch (error) {
          console.warn('Open Waters event decode failed.', error);
        }
      };
      socket.onerror = () => console.warn('Open Waters AIS WebSocket error.');
      socket.onclose = () => {
        clearInterval(rotateTimer);
        if (!stopped) {
          const wait = Math.min(60000, 2500 * Math.pow(2, retryCount++));
          retryTimer = setTimeout(connect, wait);
        }
      };
    } catch (error) {
      console.warn('Open Waters AIS WebSocket unavailable.', error);
      const wait = Math.min(60000, 2500 * Math.pow(2, retryCount++));
      retryTimer = setTimeout(connect, wait);
    }
  }

  // 15 snapshot requests/minute, below the anonymous 20/minute area-query cap.
  pollSnapshot();
  snapshotTimer = setInterval(pollSnapshot, 4000);
  connect();

  return {
    close() {
      stopped = true;
      clearInterval(snapshotTimer);
      clearInterval(rotateTimer);
      clearTimeout(retryTimer);
      try { socket?.close(); } catch (_) {}
    }
  };
}
