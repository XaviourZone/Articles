// Procedural fictional planet "Terra Nova" — no real geography.
// Pure JS (no three.js) so it can be tested outside the browser.

export const TEX_W = 1024;
export const TEX_H = 512;
export const R = 100; // globe radius in world units

const D2R = Math.PI / 180;

export function latLonToUnit(lat, lon) {
  const a = ((lon + 180) / 360) * Math.PI * 2;
  const p = (90 - lat) * D2R;
  return [-Math.cos(a) * Math.sin(p), Math.cos(p), Math.sin(a) * Math.sin(p)];
}

export function unitToLatLon(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  x /= len; y /= len; z /= len;
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, y))) / D2R;
  let a = Math.atan2(z, -x); // 0..2pi
  if (a < 0) a += Math.PI * 2;
  const lon = (a / (Math.PI * 2)) * 360 - 180;
  return [lat, lon];
}

export function angDist(lat1, lon1, lat2, lon2) {
  const a = latLonToUnit(lat1, lon1), b = latLonToUnit(lat2, lon2);
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return Math.acos(Math.max(-1, Math.min(1, d))) / D2R;
}

// owner: 1 = Aurelion, 2 = Kharvos, 3 = contested archipelago, 0 = neutral
export const BLOBS = [
  // Aurelion (west)
  { lat: 28, lon: -62, r: 24, w: 1.0, o: 1 },
  { lat: 8, lon: -47, r: 19, w: 1.0, o: 1 },
  { lat: 48, lon: -82, r: 17, w: 1.0, o: 1 },
  { lat: -13, lon: -58, r: 15, w: 1.0, o: 1 },
  { lat: 14, lon: -86, r: 17, w: 1.0, o: 1 },
  { lat: 40, lon: -42, r: 10, w: 0.9, o: 1 },
  // Kharvos (east)
  { lat: 25, lon: 62, r: 24, w: 1.0, o: 2 },
  { lat: 7, lon: 47, r: 19, w: 1.0, o: 2 },
  { lat: 46, lon: 84, r: 17, w: 1.0, o: 2 },
  { lat: -11, lon: 60, r: 15, w: 1.0, o: 2 },
  { lat: 11, lon: 88, r: 17, w: 1.0, o: 2 },
  { lat: 42, lon: 44, r: 10, w: 0.9, o: 2 },
  // Shard Archipelago (contested, centre of Meridian Sea)
  { lat: 6, lon: -7, r: 6.5, w: 1.3, o: 3 },
  { lat: -4, lon: 7, r: 6.5, w: 1.3, o: 3 },
  { lat: 15, lon: 6, r: 4.5, w: 1.3, o: 3 },
  { lat: -2, lon: -16, r: 4, w: 1.3, o: 3 },
  { lat: -12, lon: -3, r: 4, w: 1.3, o: 3 },
  // Neutral lands
  { lat: -60, lon: 10, r: 22, w: 1.0, o: 0 },
  { lat: -64, lon: 120, r: 18, w: 1.0, o: 0 },
  { lat: -62, lon: -120, r: 18, w: 1.0, o: 0 },
  { lat: 82, lon: 0, r: 14, w: 1.0, o: 0 },
  { lat: 12, lon: 168, r: 13, w: 1.0, o: 0 },
  { lat: -6, lon: -165, r: 10, w: 1.0, o: 0 },
  { lat: 30, lon: -150, r: 7, w: 1.0, o: 0 },
];
const BLOB_U = BLOBS.map(b => ({ ...b, u: latLonToUnit(b.lat, b.lon), cr: Math.cos(b.r * D2R) }));

function hash3(i, j, k) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c000 = hash3(xi, yi, zi), c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi), c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1), c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1), c111 = hash3(xi + 1, yi + 1, zi + 1);
  const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
  const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w; // 0..1
}
export function fbm(x, y, z, oct = 5) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n; // 0..1
}

// returns [height, owner]; height > 0 = land
export function sample(lat, lon) {
  const p0 = latLonToUnit(lat, lon);
  // domain warp for natural, irregular coastlines
  const wx = fbm(p0[0] * 2.1 + 31, p0[1] * 2.1 + 17, p0[2] * 2.1 + 5, 4) - 0.5;
  const wy = fbm(p0[0] * 2.1 + 3, p0[1] * 2.1 + 41, p0[2] * 2.1 + 23, 4) - 0.5;
  const wz = fbm(p0[0] * 2.1 + 13, p0[1] * 2.1 + 9, p0[2] * 2.1 + 37, 4) - 0.5;
  const p = [p0[0] + wx * 0.22, p0[1] + wy * 0.22, p0[2] + wz * 0.22];
  const pl = Math.hypot(p[0], p[1], p[2]); p[0] /= pl; p[1] /= pl; p[2] /= pl;
  let field = 0, best = -1, owner = 0;
  for (const b of BLOB_U) {
    const d = p[0] * b.u[0] + p[1] * b.u[1] + p[2] * b.u[2];
    if (d < b.cr - 0.05) continue;
    const ang = Math.acos(Math.min(1, d)) / D2R;
    const t = Math.max(0, 1 - ang / b.r);
    const c = t * t * (3 - 2 * t) * b.w;
    field += c;
    if (c > best) { best = c; owner = b.o; }
  }
  const n = fbm(p0[0] * 4.5 + 11, p0[1] * 4.5 + 7, p0[2] * 4.5 + 3) * 2 - 1;
  const n2 = fbm(p0[0] * 14 + 2, p0[1] * 14 + 5, p0[2] * 14 + 1, 4) * 2 - 1;
  const h = field * 0.9 - 0.34 + n * 0.5 + n2 * 0.12;
  return [h, best > 0.02 ? owner : 0];
}

let HGRID = null, OGRID = null;

export async function generate(onProgress) {
  HGRID = new Float32Array(TEX_W * TEX_H);
  OGRID = new Uint8Array(TEX_W * TEX_H);
  for (let y = 0; y < TEX_H; y++) {
    const lat = 90 - ((y + 0.5) / TEX_H) * 180;
    for (let x = 0; x < TEX_W; x++) {
      const lon = ((x + 0.5) / TEX_W) * 360 - 180;
      const [h, o] = sample(lat, lon);
      HGRID[y * TEX_W + x] = h;
      OGRID[y * TEX_W + x] = o;
    }
    if (onProgress && (y & 15) === 15) { onProgress((y + 1) / TEX_H); await new Promise(r => setTimeout(r, 0)); }
  }
  return { height: HGRID, owner: OGRID };
}

function idx(lat, lon) {
  let x = Math.floor(((lon + 180) / 360) * TEX_W); x = ((x % TEX_W) + TEX_W) % TEX_W;
  let y = Math.floor(((90 - lat) / 180) * TEX_H); y = Math.max(0, Math.min(TEX_H - 1, y));
  return y * TEX_W + x;
}
export function heightAt(lat, lon) { return HGRID ? HGRID[idx(lat, lon)] : sample(lat, lon)[0]; }
export function ownerAt(lat, lon) { return OGRID ? OGRID[idx(lat, lon)] : sample(lat, lon)[1]; }
export function isLand(lat, lon) { return heightAt(lat, lon) > 0; }
