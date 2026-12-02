// Geo helpers for the real Earth. Land mask comes from the G channel of the
// bump/roughness/clouds texture (land = bright), sampled after the image loads.

export const R = 100; // globe radius in world units (1 unit ≈ 63.7 km)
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
  let a = Math.atan2(z, -x);
  if (a < 0) a += Math.PI * 2;
  const lon = (a / (Math.PI * 2)) * 360 - 180;
  return [lat, lon];
}

let MASK = null, MW = 0, MH = 0;
export function setLandMask(img) {
  MW = 1024; MH = 512;
  const c = document.createElement('canvas'); c.width = MW; c.height = MH;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, MW, MH);
  const d = g.getImageData(0, 0, MW, MH).data;
  MASK = new Uint8Array(MW * MH);
  for (let i = 0; i < MW * MH; i++) MASK[i] = d[i * 4 + 1] > 110 ? 1 : 0;
}
export function isLand(lat, lon) {
  if (!MASK) return true;
  let x = Math.floor(((lon + 180) / 360) * MW); x = ((x % MW) + MW) % MW;
  const y = Math.max(0, Math.min(MH - 1, Math.floor(((90 - lat) / 180) * MH)));
  return MASK[y * MW + x] === 1;
}
