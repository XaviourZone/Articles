import * as THREE from 'three';
import { NATIONS, THEATRES, TYPES, OOB, OOB_EXTRA, OOB_INDIA, FLEETS, SATS, PROJ, PHASES, SIM_END, WEAPONS } from './data.js';
import { R, isLand, latLonToUnit, unitToLatLon } from './terrain.js';
import { buildModel, iconTexture, buildCoverage, buildJammer, WRECK, missileMesh, BRAIN_H } from './units.js';
export const lp = (u) => u.type === 'core' ? u.pos.clone().addScaledVector(u.uvec, BRAIN_H * u.obj.scale.x) : u.pos;
import { Trail, SOFT } from './fx.js';

const D2R = Math.PI / 180;
const AIR = new Set(['fighter', 'bomber', 'awacs', 'male_drone', 'helo', 'tanker', 'mpa']);
const CONTRAIL = new Set(['fighter', 'bomber', 'awacs', 'tanker', 'mpa']);
const SEA = new Set(['carrier', 'destroyer', 'frigate', 'ssn', 'ssbn', 'fac', 'usv', 'amphib', 'aux']);
const SPACE = new Set(['sat_isr', 'sat_com']);
const AD = new Set(['dome', 'laser', 'mrsam', 'lrsam', 'bmd', 'destroyer', 'frigate', 'carrier', 'amphib']);
const SENSOR_RANGE = { ewr: 4.5, awacs: 4, destroyer: 3, carrier: 3, frigate: 2, fighter: 1.6, male_drone: 1.4, lrsam: 3, mrsam: 1.5, dome: 0.8, node: 1, ssn: 1.5, mpa: 3.5 };
const FRONT_RANGE = { tank: 1.0, infantry: 0.9, sph: 1.6, mlrs: 3.0 };
const FRONT = { EUR: [48.4, 37.6], ME: [31.5, 45.0], SA: [32.6, 74.0], PAC: [24.2, 120.0] };
const STRAT_CATS = ['ewr', 'lrsam', 'mrsam', 'airbase', 'node', 'cruise', 'owa', 'hypersonic', 'logistics', 'cyber'];
const SHIP_CATS = ['carrier', 'destroyer', 'frigate', 'fac', 'ssn', 'amphib', 'aux'];
const FRONT_CATS = ['tank', 'infantry', 'sph', 'mlrs', 'ew', 'logistics'];
const MODEL_SCALE = 0.2;

let seed = 11;
const rand = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const V = (u) => new THREE.Vector3(u[0], u[1], u[2]);
function slerpDir(a, b, t, out) {
  const d = Math.max(-1, Math.min(1, a.dot(b))); const om = Math.acos(d);
  if (om < 1e-5) return out.copy(a);
  const s = Math.sin(om);
  return out.copy(a).multiplyScalar(Math.sin((1 - t) * om) / s).addScaledVector(b, Math.sin(t * om) / s).normalize();
}
const angU = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) / D2R;
export function arcPoints(p1, p2, n = 18, liftK = 0.18, out = []) {
  const a = p1.clone().normalize(), b = p2.clone().normalize();
  const la = p1.length(), lb = p2.length(); const ang = angU(a, b); const tmp = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { const t = i / n; slerpDir(a, b, t, tmp); const r = la + (lb - la) * t + Math.sin(Math.PI * t) * Math.min(30, ang * D2R * R * liftK); out.push(tmp.clone().multiplyScalar(r)); }
  return out;
}
const lerpLL = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function textSprite(text, color = '#fff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '700 46px "Rajdhani","Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.fillText(text, 256, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
  s.renderOrder = 20; return s;
}

let UID = 0;
export class Sim {
  constructor(scene, fx) {
    this.scene = scene; this.fx = fx;
    this.root = new THREE.Group(); scene.add(this.root);
    this.linkLayer = new THREE.Group(); scene.add(this.linkLayer);
    this.vis = 1;
    this.layers = { links: true, pulses: true, coverage: true, jamming: true, labels: true, sensors: true, borders: true, trails: true };
    this.listeners = {};
    this.buildPulsePool();
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, a, b) { (this.listeners[ev] || []).forEach(f => f(a, b)); }

  // ================= setup =================
  reset() {
    seed = 11; UID = 0;
    if (this.units) for (const u of this.units) this.disposeUnit(u);
    if (this.projs) for (const p of this.projs) { p.trail.dispose(); this.scene.remove(p.head); if (p.mesh) this.scene.remove(p.mesh); }
    if (this.floaters) for (const f of this.floaters) this.scene.remove(f.s);
    this.fx.clear();
    this.units = []; this.byId = new Map(); this.projs = []; this.floaters = []; this.feed = []; this.timers = [];
    this.t = 0; this.over = false; this.done = new Set(); this.cool = {}; this.cyber = {};
    this.th = {}; for (const k of Object.keys(THEATRES)) this.th[k] = { phase: -1, esc: 1, alert: false };
    this.stats = {};
    for (const k of Object.keys(THEATRES)) for (const b of ['A', 'B']) this.stats[k + '-' + b] = { decisions: 0, dps: 0, decWin: [], orders: 0, tracks: 0, fired: 0, intAtt: 0, intHit: 0, lost: 0, kills: 0, civ: 0 };
    const counters = {};
    const mk = (th, nat, type, lat, lon, name) => {
      const T = TYPES[type]; const bloc = THEATRES[th].A.includes(nat) ? 'A' : 'B';
      counters[nat + type] = (counters[nat + type] || 0) + 1;
      const id = `${nat}-${type.replace('_', '').slice(0, 4).toUpperCase()}-${String(counters[nat + type]).padStart(2, '0')}`;
      const u = { id, th, nat, N: NATIONS[nat], side: th + '-' + bloc, bloc, type, T, name, lat, lon, alt: 0, hp: T.hp, maxHp: T.hp, ammo: T.ammo ?? 0, maxAmmo: T.ammo ?? 0, alive: true,
        route: null, wp: 0, speed: 0, loop: false, heading: new THREE.Vector3(0, 1, 0), log: [], orders: [], link: 'ok', latency: 20, parent: null, via: null, peers: [],
        kills: 0, last: null, uvec: new THREE.Vector3(), pos: new THREE.Vector3() };
      u.home = [lat, lon];
      u.kinds = this.kindsFor(u);
      this.units.push(u); this.byId.set(id, u); return u;
    };
    for (const o of OOB) mk(...o);
    for (const o of OOB_EXTRA) mk(...o);
    for (const o of OOB_INDIA) mk(...o);
    for (const f of FLEETS) {
      let lead = null;
      f.ships.forEach(([type, name, dx = 0, dz = 0], i) => {
        const lat = f.lat + dz, lon = f.lon + dx / Math.cos(f.lat * D2R);
        const u = mk(f.th, f.nat, type, lat, lon, name);
        u.fleet = f.name;
        if (i === 0) { lead = u; u.isLead = true; } else { u.lead = lead; u.off = [dx, dz]; }
      });
    }
    for (const [th, nat, type, name, tilt, phase, period] of SATS) { const u = mk(th, nat, type, 0, 0, name); u.orbit = { tilt, phase, period }; u.alt = type === 'sat_com' ? 36 : 14; }
    for (const u of this.units) this.createVisual(u);
    this.initBehaviours();
    this.assignLinks();
    this.log(null, null, 'SIMULATION START — four theatres, eleven national AI networks online. Hypothetical scenario; not a forecast.', 'phase');
  }

  kindsFor(u) {
    const n = u.name, W = WEAPONS[u.nat] || {};
    if (u.type === 'cruise') {
      if (/anti-ship|Harpoon|Type 12|Neptune coastal|Bastion|Qeshm|HF-3|Hodeidah/i.test(n)) return ['antiship'];
      if (/DF-21D|DF-26/.test(n)) return ['antiship', 'ballistic'];
      if (/Iskander|ballistic|DF-1[56]|Ghaznavi|Saada/i.test(n)) return ['ballistic', 'ballistic', 'cruise'];
      return W.cruise ? ['cruise'] : ['ballistic'];
    }
    if (u.type === 'owa') return ['drone'];
    if (u.type === 'helo') return ['atgm'];
    if (u.type === 'mpa') return ['antiship'];
    if (u.type === 'hypersonic') return ['hypersonic'];
    if (u.type === 'bomber') return /KAB|Su-34/.test(n) ? ['atgm'] : /LRASM/.test(n) ? ['antiship'] : ['cruise'];
    if (u.type === 'destroyer' || u.type === 'frigate') return ['cruise', 'antiship'];
    if (u.type === 'ssn') return /SSGN/.test(n) ? ['cruise'] : ['torpedo'];
    if (u.type === 'usv') return ['torpedo'];
    if (u.type === 'fac') return ['antiship'];
    if (u.type === 'mlrs') return ['rocket'];
    if (u.type === 'sph' || u.type === 'tank') return ['shell'];
    if (u.type === 'infantry' || u.type === 'male_drone') return ['atgm'];
    return [];
  }

  createVisual(u) {
    const obj = buildModel(u.nat, u.type, u.name);
    obj.userData.unit = u;
    obj.userData.base = u.type === 'core' ? 0.55 : SPACE.has(u.type) ? 0.45 : u.type === 'city' ? 0.22 : u.type === 'airbase' ? 0.22 : MODEL_SCALE * (AIR.has(u.type) ? 1.2 : 1);
    obj.scale.setScalar(obj.userData.base);
    if (CONTRAIL.has(u.type)) { u.trail = new Trail(this.scene, 0xdfe9f2, 46); u.trail.line.material.opacity = 0.35; u.trail.line.material.blending = THREE.NormalBlending; }
    this.root.add(obj); u.obj = obj;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(u.nat, u.type), transparent: true, depthWrite: false, sizeAttenuation: false }));
    const isz = { core: 0.042, ncb: 0.036, city: 0.022 }[u.type] || (SPACE.has(u.type) ? 0.026 : 0.03);
    icon.scale.set(isz, isz, 1); icon.userData.unit = u; icon.userData.base = isz; icon.renderOrder = 10;
    this.root.add(icon); u.icon = icon;
    if (AD.has(u.type) && u.T.range && !SEA.has(u.type)) { u.cov = buildCoverage(u.nat, u.T.range, u.type); this.root.add(u.cov); }
    if (u.type === 'ewr') {
      const sw = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24, 0, 0.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(u.N.color), transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      sw.rotation.x = -Math.PI / 2; sw.position.y = 0.1; obj.add(sw); u.sweep = sw;
    }
    if (u.type === 'sat_isr') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3, 13, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(u.N.color), transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      cone.position.y = -7; obj.add(cone); u.cone = cone;
    }
    if (u.type === 'ew') { u.jam = buildJammer(u.T.jamRange); u.jam.visible = false; this.root.add(u.jam); }
    if (u.type === 'core') {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
      g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 10;
      g.font = '800 44px Rajdhani, Segoe UI, sans-serif'; g.fillStyle = u.N.color; g.fillText(u.N.name.split(' (')[0].toUpperCase() + ' · AI MODEL', 256, 52);
      g.font = '600 30px Rajdhani, Segoe UI, sans-serif'; g.fillStyle = '#dfeefa'; g.fillText(u.N.ai, 256, 98);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      u.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, sizeAttenuation: false })); u.label.scale.set(0.16, 0.04, 1); u.label.renderOrder = 11; this.root.add(u.label);
    }
    if (u.T.cat === 'strategic') {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: u.type === 'core' ? new THREE.Color(u.N.color) : 0xffe14d, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.2; obj.add(ring); u.ring = ring;
    }
    this.placeUnit(u);
  }
  disposeUnit(u) { if (u.label) this.root.remove(u.label); this.root.remove(u.obj); this.root.remove(u.icon); if (u.cov) this.root.remove(u.cov); if (u.jam) this.root.remove(u.jam); if (u.trail) u.trail.dispose(); }

  placeUnit(u) {
    const p = latLonToUnit(u.lat, u.lon); u.uvec.set(p[0], p[1], p[2]);
    let alt = u.alt; if (u.type === 'ssn' || u.type === 'ssbn') alt = -0.01;
    u.pos.copy(u.uvec).multiplyScalar(R + alt);
    const o = u.obj; o.position.copy(u.pos); o.up.copy(u.uvec);
    let fwd = u.heading; if (Math.abs(fwd.dot(u.uvec)) > 0.95 || fwd.lengthSq() < 0.1) fwd = new THREE.Vector3(0, 1, 0);
    o.lookAt(u.pos.clone().add(fwd.clone().sub(u.uvec.clone().multiplyScalar(fwd.dot(u.uvec))).normalize()));
    if (SPACE.has(u.type)) { o.up.set(0, 1, 0); o.lookAt(0, 0, 0); o.rotateX(-Math.PI / 2); }
    u.icon.position.copy(u.uvec).multiplyScalar(R + Math.max(alt, 0) + (SPACE.has(u.type) ? 0.6 : 0.35));
    if (u.cov) { u.cov.position.copy(u.uvec).multiplyScalar(R); u.cov.quaternion.copy(o.quaternion); }
    if (u.jam) { u.jam.position.copy(u.uvec).multiplyScalar(R); u.jam.quaternion.copy(o.quaternion); }
  }

  // ================= behaviours =================
  initBehaviours() {
    for (const u of this.units) {
      const f = FRONT[u.th];
      if (u.type === 'fighter') { u.alt = 0.6; const a = lerpLL(u.home, f, 0.3), b = lerpLL(u.home, f, 0.5); const off = (rand() - 0.5) * 2; a[0] += off; b[0] -= off; u.station = [a, b]; this.setRoute(u, [u.home, a, b], 0.32); }
      else if (u.type === 'awacs') { u.alt = 0.8; u.circle = { c: lerpLL(u.home, f, 0.2), r: 0.7, w: 0.25 }; }
      else if (u.type === 'male_drone') { u.alt = 0.45; u.circle = { c: lerpLL(u.home, f, 0.3), r: 0.5, w: 0.3 }; }
      else if (u.type === 'bomber') { u.alt = 0.05; }
      else if (u.type === 'helo') { u.alt = 0.12; u.circle = { c: lerpLL(u.home, f, 0.7), r: 0.25, w: 0.5 }; }
      else if (u.type === 'tanker') { u.alt = 0.85; u.circle = { c: lerpLL(u.home, f, 0.25), r: 0.8, w: 0.18 }; }
      else if (u.type === 'mpa') { u.alt = 0.5; const fl = this.units.find(x => x.isLead && x.side === u.side); u.circle = { c: fl ? [fl.lat, fl.lon] : lerpLL(u.home, f, 0.3), r: 1.2, w: 0.15 }; }
      else if (u.isLead) { u.circle = { c: [u.lat, u.lon], r: 0.22, w: 0.012 }; }
      else if (u.type === 'logistics') { this.setRoute(u, [u.home, lerpLL(u.home, f, 0.4), u.home], 0.02, true); }
    }
  }
  setRoute(u, pts, speed, loop = false, onDone = null) { u.route = pts.map(p => [p[0], p[1]]); u.wp = 0; u.speed = speed; u.loop = loop; u.onDone = onDone; u.wpActions = null; }

  moveUnit(u, dt) {
    if (u.lead) {
      if (u.lead.alive) { u.lat = u.lead.lat + u.off[1]; u.lon = u.lead.lon + u.off[0] / Math.cos(u.lead.lat * D2R); u.heading.copy(u.lead.heading); return true; }
      u.lead = null; u.circle = { c: [u.lat, u.lon], r: 0.15, w: 0.012 };
    }
    if (u.orbit) {
      const c = V(latLonToUnit(...THEATRES[u.th].center));
      const e = new THREE.Vector3().crossVectors(c, new THREE.Vector3(0, 1, 0)).normalize();
      const n = e.applyAxisAngle(c, u.orbit.tilt * D2R);
      const th = u.type === 'sat_com' ? Math.sin(this.t * 0.02 + u.orbit.phase) * 0.15 : u.orbit.phase + (Math.PI * 2 * this.t) / u.orbit.period;
      const v = c.clone().multiplyScalar(Math.cos(th)).add(new THREE.Vector3().crossVectors(n, c).multiplyScalar(Math.sin(th)));
      [u.lat, u.lon] = unitToLatLon(v.x, v.y, v.z); return true;
    }
    if (u.circle && !u.route) {
      const c = u.circle; u.ang = (u.ang ?? rand() * 6.28) + c.w * dt;
      const nl = c.c[0] + Math.sin(u.ang) * c.r, no = c.c[1] + Math.cos(u.ang) * c.r / Math.cos(c.c[0] * D2R);
      u.heading.copy(V(latLonToUnit(nl, no))).sub(V(latLonToUnit(u.lat, u.lon))).normalize();
      u.lat = nl; u.lon = no; return true;
    }
    if (!u.route) return false;
    const target = u.route[u.wp];
    const a = V(latLonToUnit(u.lat, u.lon)), b = V(latLonToUnit(target[0], target[1]));
    const d = angU(a, b), step = u.speed * dt;
    if (d <= step + 1e-4) {
      u.lat = target[0]; u.lon = target[1];
      if (u.wpActions && u.wpActions[u.wp]) { const f = u.wpActions[u.wp]; u.wpActions[u.wp] = null; f(u); }
      u.wp++;
      if (u.wp >= u.route.length) {
        if (u.loop) u.wp = 0;
        else if (u.station) this.setRoute(u, u.station, u.speed, true);
        else { u.route = null; if (u.onDone) u.onDone(u); }
      }
    } else {
      const n = slerpDir(a, b, step / d, new THREE.Vector3());
      u.heading.copy(b).sub(a).normalize();
      [u.lat, u.lon] = unitToLatLon(n.x, n.y, n.z);
    }
    return true;
  }

  // ================= network =================
  alive(filter) { return this.units.filter(u => u.alive && filter(u)); }
  nearest(list, u) { let best = null, bd = 1e9; for (const x of list) { if (x === u) continue; const d = angU(x.uvec, u.uvec); if (d < bd) { bd = d; best = x; } } return [best, bd]; }
  enemyOf(side) { return side.slice(0, -1) + (side.endsWith('A') ? 'B' : 'A'); }
  jammedAt(u) {
    for (const e of this.units) if (e.alive && e.type === 'ew' && e.jamOn && e.side !== u.side && e.th === u.th && angU(e.uvec, u.uvec) < e.T.jamRange) return true;
    return false;
  }
  assignLinks() {
    for (const u of this.units) {
      if (!u.alive || u.type === 'city') continue;
      u.via = null; u.peers = []; u.parent = null;
      const core = this.units.find(x => x.alive && x.th === u.th && x.nat === u.nat && x.type === 'core');
      if (u.type === 'core') { u.link = 'ok'; u.latency = 0; continue; }
      if (['node', 'ncb', 'cyber', 'sat_isr', 'sat_com', 'icbm', 'bmd'].includes(u.type)) {
        u.parent = core || null; u.link = this.cyber[u.id] > this.t ? 'cyber' : core ? 'ok' : 'mesh'; u.latency = SPACE.has(u.type) ? 120 : 8; continue;
      }
      if (u.type === 'ssn' || u.type === 'ssbn') { u.parent = core; u.link = 'vlf'; u.latency = 90000; continue; }
      const nodes = this.units.filter(x => x.alive && x.th === u.th && x.nat === u.nat && x.type === 'node' && !(this.cyber[x.id] > this.t));
      const [nn, nd] = this.nearest(nodes, u);
      const jam = this.jammedAt(u);
      if (nn && nd < 8 && !jam) { u.parent = nn; u.link = 'ok'; u.latency = Math.round(10 + nd * 6); continue; }
      const sats = this.units.filter(x => x.alive && x.th === u.th && x.side === u.side && x.type === 'sat_com');
      if (sats.length && (u.N.salvo === 1 || !jam)) { const [sat] = this.nearest(sats, u); u.parent = nn || core; u.via = sat; u.link = jam ? 'jam-sat' : 'sat'; u.latency = Math.round(240 + rand() * 80); }
      else { u.peers = this.units.filter(x => x.alive && x.side === u.side && x !== u && !SPACE.has(x.type) && x.type !== 'city' && angU(x.uvec, u.uvec) < 3).slice(0, 2); u.parent = nn || core; u.link = jam ? 'jam-mesh' : 'mesh'; u.latency = Math.round(70 + rand() * 60); }
    }
  }
  allyLinks() {
    const out = [];
    for (const [k, T] of Object.entries(THEATRES)) for (const b of ['A', 'B']) {
      const cores = T[b].map(n => this.units.find(u => u.alive && u.th === k && u.nat === n && u.type === 'core')).filter(Boolean);
      for (let i = 1; i < cores.length; i++) out.push([cores[0], cores[i]]);
    }
    return out;
  }

  buildPulsePool() {
    const N = 900; this.pulse = { n: N, list: [] };
    const g = new THREE.BufferGeometry(); this.pulsePos = new Float32Array(N * 3); this.pulseCol = new Float32Array(N * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pulsePos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.pulseCol, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.45, map: SOFT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false; pts.renderOrder = 6; this.scene.add(pts); this.pulsePts = pts;
  }
  sendPulse(path, color, speed = 1) {
    if (!this.layers.pulses || this.pulse.list.length >= this.pulse.n || !path || path.length < 2) return;
    const pts = []; for (let i = 0; i < path.length - 1; i++) { const seg = arcPoints(path[i], path[i + 1], 14, 0.14); if (i > 0) seg.shift(); pts.push(...seg); }
    if (pts.length < 2) return;
    this.pulse.list.push({ pts, t: 0, dur: Math.max(0.6, pts.length * 0.04) / speed, c: new THREE.Color(color) });
  }
  pathOf(u, up = true) {
    const P = [u.pos.clone()];
    if (u.via) P.push(u.via.pos.clone());
    if (u.peers?.length && u.link.includes('mesh')) P.push(u.peers[0].pos.clone());
    if (u.parent) P.push(lp(u.parent).clone());
    if (u.parent && u.parent.parent) P.push(lp(u.parent.parent).clone());
    return up ? P : P.reverse();
  }
  updatePulses(dt) {
    const L = this.pulse.list; const pos = this.pulsePos, col = this.pulseCol; let k = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt; const f = p.t / p.dur;
      if (f >= 1) { L.splice(i, 1); continue; }
      const fi = f * (p.pts.length - 1); const a = Math.floor(fi), b = Math.min(a + 1, p.pts.length - 1);
      const v = p.pts[a].clone().lerp(p.pts[b], fi - a);
      if (k < this.pulse.n) { pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; col[k * 3] = p.c.r; col[k * 3 + 1] = p.c.g; col[k * 3 + 2] = p.c.b; k++; }
    }
    this.pulsePts.geometry.setDrawRange(0, k);
    this.pulsePts.geometry.attributes.position.needsUpdate = true; this.pulsePts.geometry.attributes.color.needsUpdate = true;
    this.pulsePts.material.size = 0.35 * Math.max(0.6, this.vis);
    this.pulsePts.visible = this.layers.pulses;
  }

  rebuildLinks(selected, th) {
    for (const c of [...this.linkLayer.children]) { this.linkLayer.remove(c); c.geometry.dispose(); }
    this.linkMat ||= new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { time: { value: 0 }, op: { value: 1 } },
      vertexShader: `attribute float aT; attribute float aW; varying float vT; varying float vW; varying vec3 vC; void main(){ vT=aT; vW=aW; vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float time; uniform float op; varying float vT; varying float vW; varying vec3 vC; void main(){ float f=fract(vT*5.0-time*1.4); float pulse=smoothstep(0.7,1.0,f); gl_FragColor=vec4(vC*(0.7+1.6*pulse), op*vW*(0.25+0.75*pulse)); }`,
    });
    const make = (pairs) => {
      if (!pairs.length) return;
      const pos = [], col = [], at = [], aw = [];
      for (const [a, b, c, w] of pairs) {
        const pts = arcPoints(a, b, 16, 0.14); const cc = new THREE.Color(c);
        for (let i = 0; i < pts.length - 1; i++) { pos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z); col.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b); at.push(i / (pts.length - 1), (i + 1) / (pts.length - 1)); aw.push(w, w); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1)); g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 1));
      const l = new THREE.LineSegments(g, this.linkMat); l.frustumCulled = false; l.renderOrder = 3; this.linkLayer.add(l);
    };
    const linkCol = (u) => ({ ok: new THREE.Color(u.N.color).getHex(), sat: 0xb388ff, 'jam-sat': 0xff4081, mesh: 0xffa040, 'jam-mesh': 0xff4081, vlf: 0x4dd0e1, cyber: 0xff00ff })[u.link] ?? 0x888888;
    const pairsFor = (u, w) => {
      const out = []; const c = linkCol(u);
      if (SPACE.has(u.type) && u.parent) { out.push([u.pos, lp(u.parent), u.type === 'sat_isr' ? 0x7cf7ff : 0xb388ff, Math.min(1, w * 1.8)]); return out; }
      if (!u.parent && !u.peers?.length) return out;
      if (u.via) { out.push([u.pos, u.via.pos, c, w]); if (u.parent) out.push([u.via.pos, lp(u.parent), c, w]); }
      else if (u.peers?.length && u.link.includes('mesh')) { for (const p of u.peers) out.push([u.pos, p.pos, c, w]); }
      else if (u.parent) out.push([u.pos, lp(u.parent), c, w]);
      return out;
    };
    const pairs = [];
    if (this.layers.links) {
      for (const u of this.units) if (u.alive && u.type !== 'city' && (!th || u.th === th)) pairs.push(...pairsFor(u, 0.45));
      for (const [a, b] of this.allyLinks()) if (!th || a.th === th) pairs.push([lp(a), lp(b), 0xffffff, 0.8]);
    }
    if (selected && selected.alive && selected.type !== 'city') {
      pairs.push(...pairsFor(selected, 1));
      if (selected.parent && selected.parent.parent) pairs.push([lp(selected.parent), lp(selected.parent.parent), new THREE.Color(selected.N.color).getHex(), 1]);
      for (const s of this.units) if (s.alive && s.side === selected.side && s !== selected && (SENSOR_RANGE[s.type] >= 3 || s.type === 'sat_isr') && angU(s.uvec, selected.uvec) < 8) pairs.push([s.pos, lp(selected), 0x7cf7ff, 0.9]);
      for (const c of this.units) if (c.alive && c.parent === selected) pairs.push([c.pos, lp(selected), 0xffe066, 0.8]);
    }
    make(pairs);
  }

  // ================= logging =================
  log(th, nat, text, level = 'info', focus = null) {
    const e = { t: this.t, th, nat, text, level };
    this.feed.push(e); if (this.feed.length > 300) this.feed.shift();
    this.emit('feed', e);
    if (focus) this.emit('focus', focus, level === 'crit' ? 3 : level === 'warn' ? 2 : 1, th);
  }
  ulog(u, type, text, dir = 'up') { u.log.push({ t: this.t, type, text, dir, link: u.link, lat: u.latency }); if (u.log.length > 40) u.log.shift(); }
  order(u, task, detail, conf, lethal = false, priority = 'MED') {
    const N = u.N, st = this.stats[u.side];
    const auth = N.humanDelay >= 0.8 ? (lethal ? `HUMAN APPROVED (on-the-loop, ${N.humanDelay}s)` : 'AUTO · defensive ROE') : (lethal ? 'PRE-DELEGATED · commander intent' : 'AUTO');
    const o = { id: `${u.nat}-${String(++st.orders).padStart(5, '0')}`, t: this.t, task, detail, conf, auth, priority };
    u.orders.unshift(o); if (u.orders.length > 25) u.orders.pop();
    this.ulog(u, 'ORDER', `${o.id} ${task} — ${detail}`, 'down');
    if (u.parent) this.sendPulse(this.pathOf(u, false), 0xffc14d, 1.3);
    return o;
  }
  decide(side, n = 1) { const st = this.stats[side]; st.decisions += n; st.decWin.push([this.t, n]); }
  floater(pos, text, color) {
    const s = textSprite(text, color); s.position.copy(pos.clone().normalize().multiplyScalar(pos.length() + 0.8));
    this.scene.add(s); this.floaters.push({ s, t: 0, base: s.position.clone() });
  }
  wname(u, kind) { return (WEAPONS[u.nat] || {})[kind] || PROJ[kind].label; }

  // ================= projectiles =================
  launch(kind, from, target, opts = {}) {
    const K = PROJ[kind];
    const fromU = from.uvec.clone();
    let toU, toAlt = 0, tUnit = null, tProj = null;
    if (opts.point) { toU = opts.point.clone(); }
    else if (target && target.isProj) { tProj = target; toU = target.hitU.clone(); toAlt = target.hitAlt; }
    else if (target) { tUnit = target; toU = target.uvec.clone(); toAlt = AIR.has(target.type) ? target.alt : 0; }
    const dist = angU(fromU, toU);
    const dur = opts.dur ?? Math.max(0.6, dist / K.speed);
    const p = { id: ++UID, isProj: true, side: from.side, th: from.th, kind, K, label: opts.label || this.wname(from, kind), fromU, fromAlt: Math.max(0.05, from.alt), toU, toAlt, tUnit, tProj,
      t0: this.t, dur, peak: Math.min(12, K.peak * dist * 0.5 + (K.interceptor ? 0.3 : 0)), alive: true, launcher: from, engaged: 0,
      homing: !!(tUnit && ['antiship', 'aam', 'torpedo', 'atgm'].includes(kind)), pk: opts.pk ?? 0, pos: new THREE.Vector3() };
    p.trail = new Trail(this.scene, K.color, K.trail);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color: K.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    head.renderOrder = 7; this.scene.add(head); p.head = head;
    if (!K.under && kind !== 'shell') { p.mesh = missileMesh(); this.scene.add(p.mesh); }
    p.hitU = toU.clone(); p.hitAlt = toAlt;
    this.projs.push(p);
    this.stats[from.side].fired++;
    this.posAt(p, this.t, p.pos);
    this.fx.flash(p.pos, K.color, 0.8 * this.vis, 0.35);
    return p;
  }
  posAt(p, t, out) {
    const s = Math.max(0, Math.min(1, (t - p.t0) / p.dur));
    const toU = p.homing && p.tUnit && p.tUnit.alive ? p.tUnit.uvec : p.toU;
    const d = slerpDir(p.fromU, toU, s, out);
    let alt = p.fromAlt + (p.toAlt - p.fromAlt) * s + p.peak * Math.sin(Math.PI * s);
    if (p.kind === 'cruise' || p.kind === 'antiship' || p.kind === 'drone') alt += 0.12 * Math.min(1, s * 10, (1 - s) * 10);
    if (p.K.under) alt = 0.02;
    return d.multiplyScalar(R + alt);
  }
  killProj(p) { p.alive = false; p.trail.fade = 1.5; this.scene.remove(p.head); p.head.material.dispose(); if (p.mesh) { this.scene.remove(p.mesh); p.mesh = null; } }
  updateProjs(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (!p.alive) { p.trail.fade -= dt; p.trail.line.material.opacity = Math.max(0, p.trail.fade / 1.5); if (p.trail.fade <= 0) { p.trail.dispose(); this.projs.splice(i, 1); } continue; }
      this.posAt(p, this.t, p.pos); p.trail.push(p.pos); p.head.position.copy(p.pos);
      if (p.mesh) { const nx = this.posAt(p, this.t + 0.03, new THREE.Vector3()); p.mesh.position.copy(p.pos); p.mesh.up.copy(p.pos).normalize(); if (nx.distanceToSquared(p.pos) > 1e-10) p.mesh.lookAt(nx); p.mesh.scale.setScalar((p.K.interceptor ? 0.28 : 0.4) * Math.max(0.35, this.vis)); }
      p.head.scale.setScalar((p.K.interceptor ? 0.35 : 0.5) * Math.max(0.5, this.vis) * (0.85 + Math.sin(this.t * 30 + p.id) * 0.15));
      if (this.t - p.t0 >= p.dur) this.resolve(p);
    }
  }
  resolve(p) {
    const pos = p.pos.clone(); this.killProj(p);
    const S = p.side, vis = Math.max(0.45, this.vis);
    if (p.kind === 'aam') {
      const t = p.tUnit;
      if (t && t.alive && rand() < p.pk) { this.fx.burst(pos, 0.5 * vis); this.destroy(t, p.launcher); } else this.fx.airburst(pos, 0xaaaaaa);
      return;
    }
    if (p.K.interceptor) {
      const tgt = p.tProj; if (tgt) tgt.engaged--;
      if (tgt && tgt.alive && rand() < p.pk) {
        this.killProj(tgt); this.fx.airburst(pos, 0x9ff6ff); this.fx.ring(pos, 0x7cf7ff, 0.7 * vis, 0.6);
        this.stats[S].intHit++;
        if (rand() < 0.1) this.floater(pos, 'INTERCEPTED', '#7cf7ff');
        this.ulog(p.launcher, 'KILL', `Intercepted ${tgt.label} (Pk ${Math.round(p.pk * 100)}%)`);
        if (rand() < 0.22) this.log(p.th, p.launcher.nat, `${p.launcher.name} intercepted a ${tgt.label}`, 'info');
      } else { this.fx.airburst(pos, 0x777777); if (tgt && tgt.alive) this.ulog(p.launcher, 'MISS', `Missed ${tgt.label} — re-engaging`); }
      return;
    }
    if (p.ghost) { this.fx.splash(pos); this.floater(pos, 'DECOY — EMPTY SEA', '#ffb74d'); return; }
    const [la, lo] = unitToLatLon(pos.x, pos.y, pos.z);
    const onSea = !isLand(la, lo);
    const dmg = { cruise: 70, ballistic: 95, hypersonic: 130, antiship: 120, rocket: 45, shell: 25, atgm: 40, torpedo: 160, drone: 35 }[p.kind] || 50;
    const blast = { cruise: 0.18, ballistic: 0.25, hypersonic: 0.25, antiship: 0.12, rocket: 0.15, shell: 0.12, atgm: 0.1, torpedo: 0.1, drone: 0.12 }[p.kind] || 0.15;
    let hit = false; const u = pos.clone().normalize();
    for (const x of this.units) {
      if (!x.alive || x.side === S || x.th !== p.th || SPACE.has(x.type) || (AIR.has(x.type) && x.alt > 0.2)) continue;
      const d = angU(u, x.uvec);
      if (x.type === 'city') { if (d < 0.35) { this.stats[S].civ++; if (rand() < 0.5) this.log(p.th, x.nat, `⚠ Impact reported near ${x.name} — civilian area, sirens active`, 'warn'); } continue; }
      if (d < blast + 0.05) { hit = true; this.damage(x, 0.7 * dmg * (1 - d / (blast + 0.05) * 0.5), p.launcher); }
    }
    if (onSea && !hit) this.fx.splash(pos);
    else this.fx.explosion(u.clone().multiplyScalar(R + 0.03), (p.kind === 'shell' ? 0.3 : p.kind === 'drone' ? 0.45 : 0.65) * vis, true);
  }
  damage(u, amt, by) {
    if (!u.alive) return;
    u.hp -= amt * (u.N.armour || 1); this.ulog(u, 'DAMAGE', `Hit — integrity ${Math.max(0, Math.round(u.hp / u.maxHp * 100))}%`);
    if (u.hp <= 0) this.destroy(u, by);
    else if (u.hp < u.maxHp * 0.5 && !u.burning) { u.burning = true; this.fx.smokeColumn(u.pos, 30, 0.35); }
  }
  destroy(u, by) {
    if (!u.alive) return;
    u.alive = false; u.hp = 0; u.route = null; u.circle = null;
    this.stats[u.side].lost++; if (by) { this.stats[by.side].kills++; by.kills++; }
    u.icon.material.map = iconTexture(u.nat, u.type, 'dead');
    if (u.cov) u.cov.visible = false; if (u.jam) u.jam.visible = false;
    if (u.sweep) u.sweep.visible = false; if (u.cone) u.cone.visible = false; if (u.ring) u.ring.visible = false;
    u.obj.traverse(o => { if (o.userData.solid) o.material = WRECK; if (o.userData.glowPart) o.visible = false; });
    if (u.trail) u.trail.line.visible = false;
    const vis = Math.max(0.45, this.vis);
    if (AIR.has(u.type)) { u.falling = 1; this.fx.burst(u.pos, 0.5 * vis); } else this.fx.explosion(u.pos.clone(), 0.8 * vis, true);
    const big = ['core', 'node', 'carrier', 'lrsam', 'airbase', 'bmd', 'destroyer', 'ewr', 'awacs', 'bomber'].includes(u.type);
    this.log(u.th, by?.nat || null, `✖ ${u.N.name}: ${u.name} destroyed${by ? ' by ' + by.N.name + ' ' + (by.type === 'fighter' ? by.name : '') : ''}`, big ? 'warn' : 'info', big ? u.pos : null);
    if (big) this.floater(u.pos, 'DESTROYED', '#ff5252');
    this.emit('destroyed', u); this.assignLinks();
  }

  // ================= AI tick (per side) =================
  tick() {
    for (const side of Object.keys(this.stats)) {
      const th = side.split('-')[0], TS = this.th[th];
      if (TS.phase < 0) continue;
      const E = this.enemyOf(side), st = this.stats[side];
      const mine = this.units.filter(u => u.alive && u.side === side);
      if (!mine.length) continue;
      const N0 = mine[0].N;
      // SENSE + FUSE
      const sens = mine.filter(u => SENSOR_RANGE[u.type] || u.type === 'sat_isr').map(s => [s.uvec, (s.type === 'sat_isr' ? 10 : SENSOR_RANGE[s.type]) * (this.jammedAt(s) ? 0.6 : 1)]);
      const tmpN = new THREE.Vector3();
      const seen = (x) => { const v = x.uvec || tmpN.copy(x.pos).normalize(); return sens.some(([u, r]) => angU(u, v) < r); };
      let tracks = 0;
      for (const e of this.units) if (e.alive && e.side === E && (AIR.has(e.type) || SEA.has(e.type) && e.type !== 'ssn' && e.type !== 'ssbn') && seen(e)) tracks++;
      for (const p of this.projs) if (p.alive && p.side === E && !p.K.interceptor && seen(p)) tracks++;
      st.tracks = tracks; this.decide(side, tracks * 3 + sens.length);
      if (TS.phase >= 6) continue;

      // DEFEND
      for (const p of this.projs) {
        if (!p.alive || p.side !== E || p.K.interceptor || p.kind === 'aam' || p.K.under) continue;
        const salvo = p.launcher.N === N0 ? 1 : N0.salvo;
        if (p.engaged >= Math.max(1, salvo)) continue;
        const rem = p.t0 + p.dur - this.t;
        if (rem < 0.4 || (this.t - p.t0) / p.dur < 0.1) continue;
        let best = null, bs = -1, bpk = 0, bft = 0;
        for (const d of mine) {
          if (!AD.has(d.type) || d.ammo <= 0 || !d.T.range) continue;
          const pkBase = d.T.pk?.[p.K.threat]; if (!pkBase) continue;
          if ((this.cool[d.id] || 0) > this.t) continue;
          if (angU(d.uvec, p.hitU) > d.T.range) continue;
          const sp = PROJ[d.T.interceptor].speed;
          const tHit = Math.min(p.t0 + p.dur - 0.15, this.t + Math.max(0.4, Math.min(rem * 0.7, d.T.range / sp)));
          const tp = this.posAt(p, tHit, new THREE.Vector3());
          if (angU(d.uvec, tp.clone().normalize()) > d.T.range * 1.25) continue;
          const pk = Math.max(0.02, Math.min(0.97, pkBase + d.N.pkBonus - (this.jammedAt(d) ? 0.15 : 0)));
          const value = p.tUnit ? p.tUnit.T.hp / 100 : 1;
          const cost = d.type === 'bmd' ? 0.5 : d.type === 'lrsam' ? 0.25 : d.type === 'laser' ? 0 : 0.08;
          const score = pk * (1 + value) - cost * (p.kind === 'drone' ? 2 : 1);
          if (score > bs) { bs = score; best = d; bpk = pk; bft = tHit; }
        }
        if (best) {
          const tp = this.posAt(p, bft, new THREE.Vector3()); const L = tp.length();
          p.engaged++; best.ammo = best.type === 'laser' ? best.ammo : best.ammo - 1;
          this.cool[best.id] = this.t + (N0.salvo > 1 ? 0.4 : 0.7);
          st.intAtt++;
          const ip = this.launch(best.T.interceptor, best, p, { dur: Math.max(0.35, bft - this.t), pk: bpk, label: best.name.split('·')[0].trim() + ' interceptor' });
          ip.toU = tp.clone().normalize(); ip.toAlt = L - R; ip.tProj = p;
          if (best.type === 'laser') { ip.dur = 0.25; ip.K = { ...ip.K, color: 0xff2020 }; }
          best.last = { kind: 'intercept', t: this.t, score: bs, inputs: { 'Threat': p.label, 'Time to impact (s)': rem.toFixed(1), 'Kill probability': bpk.toFixed(2), 'Defended asset': p.tUnit ? p.tUnit.name : 'area', 'Interceptor cost weight': best.type === 'bmd' ? 'very high' : best.type === 'laser' ? '≈ zero' : 'medium' } };
          this.order(best, 'ENGAGE', `${p.label} → Pk ${Math.round(bpk * 100)}% · TTI ${rem.toFixed(1)}s`, Math.round(bpk * 100), false, p.kind === 'ballistic' || p.kind === 'hypersonic' ? 'FLASH' : 'HIGH');
          this.decide(side, 40);
        }
      }
      // AIR COMBAT
      if (TS.phase >= 2) {
        for (const f of mine) {
          if (f.ammo <= 0 || !['fighter', 'lrsam', 'mrsam', 'destroyer'].includes(f.type)) continue;
          if ((this.cool['aa' + f.id] || 0) > this.t) continue;
          const rng = f.type === 'fighter' ? f.T.range : f.T.range * 0.9;
          const tg = this.units.filter(x => x.alive && x.side === E && AIR.has(x.type) && x.alt > 0.3 && angU(x.uvec, f.uvec) < rng);
          if (!tg.length) continue;
          const t = tg.sort((a, b) => b.T.hp - a.T.hp)[0];
          const pk = Math.min(0.9, (f.T.pk?.aircraft || 0.5) + f.N.pkBonus - (t.name.match(/F-35|J-20|B-2|J-35/) ? 0.2 : 0));
          this.cool['aa' + f.id] = this.t + 5 + rand() * 4; f.ammo--;
          const p = this.launch(f.type === 'fighter' ? 'aam' : f.T.interceptor, f, t, { pk, label: f.type === 'fighter' ? 'BVR air-to-air missile' : f.name.split('·')[0].trim() + ' missile' });
          p.kind = 'aam'; p.homing = true;
          f.last = { kind: 'air', t: this.t, inputs: { 'Target': t.name, 'Range (km)': Math.round(angU(t.uvec, f.uvec) * 111), 'Kill probability': pk.toFixed(2), 'Stealth penalty': t.name.match(/F-35|J-20|B-2|J-35/) ? '−0.20' : '0' } };
          this.order(f, 'ENGAGE AIR', `${t.N.name} ${t.name} at ${Math.round(angU(t.uvec, f.uvec) * 111)} km · Pk ${Math.round(pk * 100)}%`, Math.round(pk * 100), true, 'HIGH');
          if (rand() < 0.4) this.log(th, f.nat, `${f.name} fires on ${t.N.name} ${t.name}`, 'info');
        }
      }
      // SATELLITE → AI MODEL → ASSETS data flow
      const core = mine.find(u => u.type === 'core');
      const sats = mine.filter(u => u.type === 'sat_isr');
      if (core && sats.length && rand() < 0.6) {
        const sat = pick(sats); this.sendPulse([sat.pos.clone(), lp(core).clone()], 0x7cf7ff, 1.8);
        this.ulog(sat, 'DOWNLINK', `Imagery & tracks → ${core.N.ai} AI model (${(rand() * 40 + 5).toFixed(0)} MB, ${Math.round(80 + rand() * 120)} ms)`);
        const tgt = pick(mine.filter(u => u.type !== 'core' && u.type !== 'city' && !SPACE.has(u.type)));
        if (tgt && rand() < 0.6) this.later(0.25, () => { if (tgt.alive) this.sendPulse(this.pathOf(tgt, false), 0xffc14d, 1.6); });
      }
      // REPORTS UP
      for (let i = 0; i < 2; i++) {
        const u = pick(mine); if (!u || u.type === 'city' || u.type === 'core') continue;
        const m = this.reportFor(u); this.ulog(u, m[0], m[1], 'up');
        if (rand() < 0.6) this.sendPulse(this.pathOf(u, true), 0x7cf7ff, 1);
      }
    }
    for (const s of Object.values(this.stats)) { s.decWin = s.decWin.filter(x => x[0] > this.t - 1); s.dps = Math.round(s.decWin.reduce((a, b) => a + b[1], 0) * 60 + 600 + rand() * 300); }
  }
  reportFor(u) {
    switch (u.T.cat) {
      case 'air': return ['TRACK', `Pos ${u.lat.toFixed(2)}, ${u.lon.toFixed(2)} · FL${Math.round(u.alt * 500)} · ${this.stats[u.side].tracks} hostile tracks`];
      case 'sea': return ['STATUS', `Magazine ${u.ammo}/${u.maxAmmo} · sonar contacts ${Math.floor(rand() * 4)}`];
      case 'ad': return ['RADAR', `Tracking ${Math.floor(rand() * 8)} objects · interceptors ${u.ammo === 999 ? '∞ (laser)' : u.ammo + '/' + u.maxAmmo} · ${this.jammedAt(u) ? 'JAMMED' : 'clear'}`];
      case 'sensor': return ['TRACKS', `${Math.floor(5 + rand() * 60)} air tracks · ${Math.floor(rand() * 6)} flagged decoys`];
      case 'space': return ['IMAGERY', `Pass complete — ${Math.floor(rand() * 14)} objects classified, ${(rand() * 3).toFixed(1)} GB → ${(rand() * 40).toFixed(0)} MB`];
      case 'land': if (u.type === 'infantry') return ['BIOMETRIC', `HR avg ${70 + Math.floor(rand() * 50)} bpm · fatigue ${Math.min(99, 20 + Math.floor(this.t / 4))}% · ammo ${u.ammo * 30} rds`];
        return ['STATUS', `Readiness ${Math.round(u.hp / u.maxHp * 100)}% · ammo ${u.ammo}/${u.maxAmmo}`];
      case 'strike': return ['READY', `${u.ammo} rounds ready · position masked`];
      case 'strategic': return ['STRAT', `Alert: ${this.th[u.th].alert ? 'RAISED' : 'NORMAL'} · release locks engaged`];
      default: return ['HEARTBEAT', `Models in sync · checksum OK`];
    }
  }

  // ================= offensive planning =================
  chooseTarget(side, cats, from, maxRange) {
    const E = this.enemyOf(side), W = from.N.weights;
    const cands = this.units.filter(u => u.alive && u.side === E && cats.includes(u.type) && angU(u.uvec, from.uvec) < maxRange);
    if (!cands.length) return null;
    const cities = this.units.filter(c => c.type === 'city' && c.side === E);
    let best = null, bs = -1e9, br = null;
    for (const c of cands) {
      const value = { core: 1, node: 0.85, lrsam: 0.8, ewr: 0.75, airbase: 0.7, bmd: 0.7, cruise: 0.7, hypersonic: 0.75, owa: 0.6, mrsam: 0.6, dome: 0.4, carrier: 1, destroyer: 0.75, frigate: 0.55, fac: 0.4, ssn: 0.6, tank: 0.5, mlrs: 0.6, sph: 0.5, infantry: 0.3, ew: 0.6, logistics: 0.5, cyber: 0.5 }[c.type] || 0.4;
      const civ = Math.max(0, ...cities.map(ct => Math.max(0, 1 - angU(ct.uvec, c.uvec) / 0.8)));
      const defended = this.units.filter(d => d.alive && d.side === E && AD.has(d.type) && d.T.range && angU(d.uvec, c.uvec) < d.T.range).length;
      const pSucc = Math.max(0.1, 1 - defended * 0.12);
      const score = W['Achieve objective'] * value * 2 + W['Preserve own force'] * pSucc - W['Protect population'] * civ * 2 + rand() * 0.2;
      if (score > bs) { bs = score; best = c; br = { value, civ, pSucc, defended, score }; }
    }
    this.decide(side, cands.length * 10);
    return best ? { u: best, why: br } : null;
  }
  strike(launcher, kind, cats, label, opts = {}) {
    if (!launcher || !launcher.alive || launcher.ammo <= 0) return null;
    const rng = opts.maxRange ?? ({ cruise: 26, ballistic: 22, hypersonic: 26, drone: 22, antiship: 16, rocket: 3, shell: 1.6, atgm: 1.5, torpedo: 7 }[kind] || 10);
    const cap = { PAK: 8, YEM: 18 }[launcher.nat]; const c = this.chooseTarget(launcher.side, cats, launcher, cap ? Math.min(rng, cap) : rng);
    if (!c) return null;
    const N = launcher.N;
    const n = opts.salvo || 1;
    const fire = () => {
      for (let i = 0; i < n; i++) this.later(i * (kind === 'drone' ? 0.9 : 0.35), () => {
        if (!launcher.alive || launcher.ammo <= 0) return;
        const tgt = c.u.alive ? c.u : null; if (!tgt) return;
        launcher.ammo--;
        this.launch(kind, launcher, tgt, { point: kind === 'drone' || kind === 'ballistic' ? tgt.uvec.clone().add(new THREE.Vector3((rand() - .5) * 0.002, (rand() - .5) * 0.002, (rand() - .5) * 0.002)).normalize() : null });
      });
      launcher.last = { kind: 'strike', t: this.t, why: c.why, inputs: { 'Target': c.u.name, 'Target value': c.why.value.toFixed(2), 'Civilian proximity': c.why.civ.toFixed(2), 'Air-defence bubbles': c.why.defended, 'Est. success': c.why.pSucc.toFixed(2), 'Final score': c.why.score.toFixed(2) } };
      if (opts.announce || rand() < 0.3) this.log(launcher.th, launcher.nat, `${launcher.name} launches ${n > 1 ? n + '× ' : ''}${this.wname(launcher, kind)} at ${c.u.N.name} ${c.u.name}`, opts.announce ? 'warn' : 'info', opts.announce ? launcher.pos : null);
    };
    { const core = this.units.find(u => u.alive && u.side === launcher.side && u.nat === launcher.nat && u.type === 'core'); const sat = this.units.find(u => u.alive && u.side === launcher.side && u.type === 'sat_isr'); if (core && sat) this.sendPulse([sat.pos.clone(), lp(core).clone()], 0x7cf7ff, 2.2); }
    this.order(launcher, label || 'STRIKE', `${c.u.name} · value ${c.why.value.toFixed(2)} · civ-risk ${c.why.civ.toFixed(2)} · score ${c.why.score.toFixed(2)}`, Math.round(55 + c.why.pSucc * 40), true, 'HIGH');
    this.later(N.humanDelay, fire);
    return true;
  }
  later(dt, fn) { this.timers.push({ t: this.t + dt, fn }); }

  phaseLogic(th) {
    const TS = this.th[th], p = TS.phase, t = this.t;
    const every = (key, period) => { if ((this.cool[key] || 0) <= t) { this.cool[key] = t + period * (0.75 + rand() * 0.5); return true; } return false; };
    const U = (filter) => this.units.filter(u => u.alive && u.th === th && filter(u));
    const any = (arr) => arr.length ? pick(arr) : null;
    if (p === 0 && every('isr' + th, 3.2)) {
      const s = any(U(u => ['sat_isr', 'ewr', 'awacs', 'male_drone'].includes(u.type)));
      if (s) { const tg = any(U(u => u.side !== s.side && !SPACE.has(u.type) && u.type !== 'city')); if (tg) { this.log(th, s.nat, `${s.N.ai} ▸ ${s.name} classified ${tg.N.name} ${tg.T.label.toLowerCase()} (${tg.name}) · conf ${Math.round(80 + rand() * 19)}%`, 'info'); this.decide(s.side, 200); } }
    }
    for (const bloc of ['A', 'B']) {
      const side = th + '-' + bloc, me = U(u => u.side === side);
      const tempo = NATIONS[THEATRES[th][bloc][0]].tempo || 1;
      const every = (key, period) => { if ((this.cool[key] || 0) <= t) { this.cool[key] = t + period * tempo * (0.75 + rand() * 0.5); return true; } return false; };
      if (p === 2) {
        if (every('cm' + side, 4.2)) { const l = any(me.filter(u => u.type === 'cruise' && !u.kinds.includes('antiship'))); if (l) this.strike(l, pick(l.kinds), STRAT_CATS, 'DEEP STRIKE', { salvo: 1 + Math.floor(rand() * 2) }); }
        if (every('owa' + side, 8)) { const l = any(me.filter(u => u.type === 'owa')); if (l) this.strike(l, 'drone', STRAT_CATS, 'DRONE WAVE', { salvo: 3 + Math.floor(rand() * 4), announce: rand() < 0.5 }); }
        if (every('hy' + side, 22)) { const l = any(me.filter(u => u.type === 'hypersonic')); if (l) this.strike(l, 'hypersonic', ['lrsam', 'node', 'airbase', 'bmd', 'ewr'], 'HYPERSONIC STRIKE', { announce: true }); }
        if (every('sea' + side, 7)) { const l = any(me.filter(u => (u.type === 'destroyer' || u.type === 'frigate' || (u.type === 'ssn' && u.kinds[0] === 'cruise')) && u.ammo > 4)); if (l) this.strike(l, 'cruise', STRAT_CATS, 'LAND-ATTACK', { salvo: 2 }); }
      }
      if (p === 3) {
        if (every('as' + side, 4.2)) { const l = any(me.filter(u => u.kinds.includes('antiship'))); if (l) this.strike(l, 'antiship', SHIP_CATS, 'ANTI-SHIP', { announce: rand() < 0.3 }); }
        if (every('tp' + side, 8)) { const l = any(me.filter(u => u.kinds.includes('torpedo'))); if (l) this.strike(l, 'torpedo', SHIP_CATS, l.type === 'usv' ? 'SEA-DRONE ATTACK' : 'TORPEDO ATTACK', { announce: true }); }
        if (every('cm2' + side, 7)) { const l = any(me.filter(u => u.type === 'cruise' && !u.kinds.includes('antiship'))); if (l) this.strike(l, pick(l.kinds), STRAT_CATS, 'STRIKE'); }
        if (every('ow2' + side, 9)) { const l = any(me.filter(u => u.type === 'owa')); if (l) this.strike(l, 'drone', STRAT_CATS, 'DRONE WAVE', { salvo: 3 }); }
      }
      if (p === 4) {
        for (const type of ['mlrs', 'sph', 'tank', 'infantry']) if (every(type + side, type === 'mlrs' ? 3 : 2.2)) { const l = any(me.filter(u => u.type === type)); if (l) this.strike(l, l.kinds[0], FRONT_CATS, 'FIRE MISSION', { maxRange: FRONT_RANGE[type], salvo: type === 'mlrs' ? 2 : 1 }); }
        if (every('dr' + side, 3.5)) { const l = any(me.filter(u => u.type === 'male_drone' || u.type === 'bomber' && u.kinds[0] === 'atgm')); if (l) this.strike(l, 'atgm', FRONT_CATS, 'DRONE STRIKE', { maxRange: 2.5 }); }
        if (every('cm3' + side, 10)) { const l = any(me.filter(u => u.type === 'cruise' && !u.kinds.includes('antiship'))); if (l) this.strike(l, pick(l.kinds), [...FRONT_CATS, 'airbase', 'node'], 'STRIKE'); }
      }
    }
  }

  // ---------- scripted beats per theatre ----------
  beats() {
    const at = (th, rel, key, fn) => { const T = THEATRES[th].offset + rel; if (this.t >= T && !this.done.has(th + key)) { this.done.add(th + key); fn(); } };
    const find = (th, nat, type, re) => this.units.find(u => u.alive && u.th === th && u.nat === nat && u.type === type && (!re || re.test(u.name)));
    const cyber = (th, from, to, text) => {
      if (!from || !to) return;
      this.sendPulse([from.pos.clone(), to.pos.clone()], 0xff00ff, 0.6);
      this.later(2, () => { this.cyber[to.id] = this.t + 24; to.icon.material.map = iconTexture(to.nat, to.type, 'jam'); this.fx.ring(to.pos, 0xff00ff, 1.6, 1.2); this.floater(to.pos, 'CYBER ATTACK', '#ff4dff'); this.ulog(to, 'CYBER', 'Intrusion detected — node isolated, traffic rerouted'); this.log(th, from.nat, text, 'warn', to.pos); this.assignLinks(); });
      this.later(28, () => { if (to.alive) { to.icon.material.map = iconTexture(to.nat, to.type); this.assignLinks(); } });
    };
    const ew = (th) => { for (const e of this.units) if (e.alive && e.th === th && e.type === 'ew') { e.jamOn = true; this.order(e, 'JAM', `Barrage + GPS jamming radius ${Math.round(e.T.jamRange * 111)} km`, 90); } this.assignLinks(); };
    const bomb = (u, stand, kind, cats, n = 2) => {
      if (!u) return; u.alt = 0.75;
      this.setRoute(u, [stand, u.home], 0.45, false, (x) => { x.alt = 0.05; });
      u.wpActions = { 0: (x) => this.strike(x, kind, cats, 'STAND-OFF STRIKE', { salvo: n, announce: true, maxRange: 30 }) };
      this.order(u, 'SORTIE', `Stand-off ${kind} mission → ${stand.map(v => v.toFixed(1)).join(', ')}`, 84, true);
      this.log(u.th, u.nat, `${u.N.name}: ${u.name} takes off for a stand-off ${kind === 'antiship' ? 'anti-ship' : 'strike'} mission`, 'warn', u.pos);
    };
    const alert = (th, nat, title, body, steps) => this.emit('alert', { th, nat, title, body, steps });
    const strat = (th, on) => { this.th[th].alert = on; for (const u of this.units) if (u.th === th && (u.T.cat === 'strategic')) { u.icon.material.map = iconTexture(u.nat, u.type, on ? 'alert' : 'ok'); } };

    // ===== EUR =====
    at('EUR', 24, 'ew', () => { ew('EUR'); this.log('EUR', 'RUS', 'RUS ▸ Krasukha/Pole-21 jam GPS and drone links along the front. UKR drones switch to AI visual navigation for the final approach', 'warn', find('EUR', 'RUS', 'ew')?.pos); });
    at('EUR', 30, 'cy1', () => cyber('EUR', find('EUR', 'RUS', 'cyber'), find('EUR', 'UKR', 'node', /Odesa/), 'RUS ▸ GRU-linked cyber attack isolates the Odesa command node; Ukrainian units fail over to Starlink'));
    at('EUR', 36, 'cy2', () => cyber('EUR', find('EUR', 'UKR', 'cyber'), find('EUR', 'RUS', 'node', /Rostov/), 'UKR ▸ Cyber operation disrupts the Rostov logistics & command network'));
    at('EUR', 46, 'b1', () => { bomb(find('EUR', 'RUS', 'bomber', /Tu-95/), [48.6, 45.0], 'cruise', STRAT_CATS, 3); bomb(find('EUR', 'RUS', 'bomber', /Tu-160/), [49.5, 44.5], 'cruise', STRAT_CATS, 3); });
    at('EUR', 60, 'kinzhal', () => { const m = find('EUR', 'RUS', 'fighter', /MiG-31K/); if (m) { m.station = null; m.alt = 0.8; this.setRoute(m, [[52.5, 38.5], m.home], 0.5); m.wpActions = { 0: (x) => this.strike(x, 'hypersonic', ['mrsam', 'airbase', 'node', 'lrsam'], 'KINZHAL STRIKE', { announce: true, maxRange: 20 }) }; } });
    at('EUR', 70, 'b2', () => bomb(find('EUR', 'UKR', 'bomber', /Su-24/), [47.4, 33.2], 'cruise', ['lrsam', 'node', 'airbase', 'cruise', 'ewr'], 2));
    at('EUR', 112, 'usv', () => this.log('EUR', 'UKR', 'UKR ▸ Magura sea-drone groups head for the Black Sea Fleet near Novorossiysk (AI terminal guidance)', 'warn', find('EUR', 'UKR', 'usv')?.pos));
    at('EUR', 196, 'thr', () => { strat('EUR', true); alert('EUR', 'RUS', 'STRATEGIC ALERT · RUSSIA', 'After long-range strikes reach deep into Russia, the NTsUO AI flags “threat to strategic early-warning assets” and recommends <b>raising strategic forces readiness</b>. Leadership orders a readiness increase and public warning — <b>no nuclear use</b>.', ['AI recommendation sent to General Staff', 'Leadership reviews (human decision)', 'Readiness raised · no launch authorised']); this.log('EUR', 'RUS', '☢ RUS strategic forces readiness raised — warning only. Humans keep release authority', 'crit', find('EUR', 'RUS', 'icbm')?.pos); });
    at('EUR', 222, 'de', () => { strat('EUR', false); alert('EUR', null, 'DE-ESCALATION · EUROPE', 'Back-channel talks agree a temporary moratorium on strikes against energy infrastructure. Both AIs switch to <b>hold-fire</b> on deep strikes; front-line fire drops.'); this.log('EUR', null, '🕊 Strike moratorium — deep strikes halted', 'warn'); });

    // ===== ME =====
    at('ME', 24, 'ew', () => { this.log('ME', 'IRN', 'IRN ▸ GPS spoofing across the Gulf; IRGCN boats lay mines in the Strait of Hormuz', 'warn', find('ME', 'IRN', 'fac')?.pos); });
    at('ME', 30, 'cy1', () => cyber('ME', find('ME', 'ISR', 'cyber'), find('ME', 'IRN', 'node', /Tabriz/), 'ISR ▸ Cyber operation blinds part of Iran’s western air-defence network'));
    at('ME', 38, 'cy2', () => cyber('ME', find('ME', 'IRN', 'cyber'), find('ME', 'USA', 'node', /Bahrain/), 'IRN ▸ Cyber attack on 5th Fleet logistics network; CJADC2 reroutes via satellite'));
    at('ME', 44, 'b2', () => { for (const b of this.units.filter(u => u.alive && u.th === 'ME' && u.nat === 'USA' && u.type === 'bomber')) bomb(b, [26.5, 58.5], 'cruise', ['hypersonic', 'cruise', 'lrsam', 'node', 'owa'], 3); });
    at('ME', 50, 'isrstrike', () => bomb(find('ME', 'ISR', 'bomber'), [34.5, 42.5], 'cruise', ['lrsam', 'mrsam', 'cruise', 'ewr'], 3));
    at('ME', 56, 'salvo', () => { for (const l of this.units.filter(u => u.alive && u.th === 'ME' && u.nat === 'IRN' && u.type === 'cruise' && !u.kinds.includes('antiship'))) this.strike(l, 'ballistic', ['airbase', 'node', 'core', 'bmd', 'mrsam'], 'BALLISTIC SALVO', { salvo: 3 }); this.log('ME', 'IRN', 'IRN ▸ Large ballistic-missile salvo toward Israel and US bases — Arrow, David’s Sling, THAAD and Patriot engage', 'crit', find('ME', 'IRN', 'core')?.pos); });
    at('ME', 112, 'houthi', () => { const h = find('ME', 'YEM', 'cruise', /Hodeidah/); if (h) this.strike(h, 'antiship', SHIP_CATS, 'ANTI-SHIP', { salvo: 2, announce: true, maxRange: 10 }); });
    at('ME', 120, 'boats', () => { for (const b of this.units.filter(u => u.alive && u.th === 'ME' && u.type === 'fac')) this.strike(b, 'antiship', SHIP_CATS, 'SWARM ATTACK', { salvo: 2, maxRange: 6 }); this.log('ME', 'IRN', 'IRN ▸ IRGCN fast-boat swarm attacks US destroyer in the Gulf of Oman', 'warn', find('ME', 'IRN', 'fac')?.pos); });
    at('ME', 196, 'thr', () => { alert('ME', 'IRN', 'ESCALATION THRESHOLD · GULF', 'Iran’s AI recommends <b>fully closing Hormuz and striking Gulf energy infrastructure</b>. CJADC2 forecasts a regional war and oil shock and advises a limited response. Gulf states and Oman press for talks — <b>humans on all sides pause</b>.', ['IRGC recommendation reaches the Supreme National Security Council', 'US & Israeli leaders review AI forecasts', 'Oman/Qatar mediation channel opened']); this.log('ME', null, '⚠ Escalation threshold: Hormuz closure & energy strikes recommended by AI — leaders pause', 'crit', find('ME', 'IRN', 'fac')?.pos); this.th.ME.alert = true; });
    at('ME', 222, 'de', () => { alert('ME', null, 'CEASEFIRE · MIDDLE EAST', 'Oman- and Qatar-mediated ceasefire. Mine-clearance corridor agreed in Hormuz; both sides’ AIs switch to defensive-only rules.'); this.log('ME', null, '🕊 Ceasefire — defensive-only rules of engagement', 'warn'); });

    // ===== SA =====
    at('SA', 24, 'ew', () => { ew('SA'); this.log('SA', 'IND', 'IND ▸ IACCS & Akashteer fuse every radar into one picture; D4 anti-drone systems and EW blanket the LoC', 'warn', find('SA', 'IND', 'ew')?.pos); });
    at('SA', 30, 'cy1', () => cyber('SA', find('SA', 'IND', 'cyber'), find('SA', 'PAK', 'node', /Lahore/), 'IND ▸ Defence Cyber Agency cuts Pakistani corps communications in Lahore'));
    at('SA', 36, 'cy2', () => cyber('SA', find('SA', 'PAK', 'cyber'), find('SA', 'IND', 'node', /Akashteer/), 'PAK ▸ Cyber intrusion attempt on Akashteer — isolated in seconds, traffic rerouted via GSAT-7A'));
    at('SA', 44, 'strikes', () => {
      for (const b of this.units.filter(u => u.alive && u.th === 'SA' && u.nat === 'IND' && u.type === 'bomber')) bomb(b, lerpLL(b.home, [31.0, 73.6], 0.75), 'cruise', ['airbase', 'lrsam', 'ewr', 'node', 'mrsam'], 3);
      for (const l of this.units.filter(u => u.alive && u.th === 'SA' && u.nat === 'IND' && u.type === 'cruise')) this.strike(l, 'cruise', ['airbase', 'lrsam', 'ewr', 'node', 'cruise'], 'BRAHMOS STRIKE', { salvo: 2, maxRange: 26 });
      this.log('SA', 'IND', 'IND ▸ IACCS AI assigns BrahMos & SCALP-EG to Pakistani air bases and HQ-9 sites — Rafale and Su-30MKI strike packages launch', 'crit', find('SA', 'IND', 'core')?.pos);
    });
    at('SA', 56, 'pakresp', () => { for (const l of this.units.filter(u => u.alive && u.th === 'SA' && u.nat === 'PAK' && (u.type === 'mlrs' || u.type === 'cruise' || u.type === 'owa'))) this.strike(l, l.kinds[0], ['airbase', 'node', 'lrsam', 'mrsam'], 'RETALIATION', { salvo: 3, maxRange: 12 }); this.log('SA', 'PAK', 'PAK ▸ Fatah rockets and drone swarms fired at Indian air bases', 'warn', find('SA', 'PAK', 'mlrs')?.pos); });
    at('SA', 62, 's400', () => this.log('SA', 'IND', 'IND ▸ S-400 ‘Sudarshan Chakra’, MRSAM & Akash layers intercept most of the incoming salvo — Akashteer cues guns onto the drones', 'warn', find('SA', 'IND', 'lrsam')?.pos));
    at('SA', 112, 'navy', () => { this.log('SA', 'IND', 'IND ▸ INS Vikrant and INS Vikramaditya carrier groups close on Karachi — Western Fleet enforces a maritime blockade', 'crit', find('SA', 'IND', 'carrier')?.pos); for (const d of this.units.filter(u => u.alive && u.th === 'SA' && u.nat === 'IND' && u.type === 'destroyer')) this.strike(d, 'antiship', ['frigate', 'fac', 'ssn', 'aux'], 'BRAHMOS ANTI-SHIP', { salvo: 2, maxRange: 10 }); for (const f of this.units.filter(u => u.isLead && u.th === 'SA' && u.nat === 'IND' && u.circle)) f.circle.c = lerpLL(f.circle.c, [23.6, 66.0], 0.5); });
    at('SA', 196, 'thr', () => { strat('SA', true); alert('SA', null, 'NUCLEAR THRESHOLD · SOUTH ASIA', 'With its air defence degraded and fleet bottled up, Pakistan’s AI flags <b>Nasr tactical-nuclear readiness</b>. India’s AI forecasts that India’s second-strike forces (Agni, INS Arighaat) make any use self-defeating. Both leaderships order <b>alert only — no use</b>.'); this.log('SA', null, '☢ Nuclear forces on alert — humans hold release authority', 'crit', find('SA', 'PAK', 'ncb')?.pos); });
    at('SA', 222, 'de', () => { strat('SA', false); alert('SA', 'IND', 'CEASEFIRE · LoC', 'Pakistan’s DGMO calls India’s DGMO on the hotline and a ceasefire is agreed. India’s AI moves to hold-fire; guns along the LoC fall silent.'); this.log('SA', null, '🕊 DGMO hotline ceasefire — LoC guns silent', 'warn'); });

    // ===== PAC =====
    at('PAC', 0, 'drill', () => this.log('PAC', 'CHN', 'CHN ▸ Large joint exercise encircles Taiwan; coast guard and navy begin a quarantine pattern', 'warn', V(latLonToUnit(24, 121)).multiplyScalar(R)));
    at('PAC', 24, 'ew', () => { ew('PAC'); this.log('PAC', 'CHN', 'CHN ▸ Two undersea cables to Taiwan cut; EW brigade jams radars — Taiwan fails over to satellite links', 'warn', find('PAC', 'TWN', 'core')?.pos); });
    at('PAC', 32, 'cy1', () => cyber('PAC', find('PAC', 'CHN', 'cyber'), find('PAC', 'TWN', 'node', /Taichung/), 'CHN ▸ Cyber attack on Taiwan power-grid & command networks'));
    at('PAC', 46, 'rf', () => { for (const l of this.units.filter(u => u.alive && u.th === 'PAC' && u.nat === 'CHN' && u.type === 'cruise' && /DF-1[56]/.test(u.name))) this.strike(l, 'ballistic', ['airbase', 'mrsam', 'ewr', 'node', 'cruise'], 'PLARF SALVO', { salvo: 3 }); this.log('PAC', 'CHN', 'CHN ▸ PLA Rocket Force salvo on Taiwan air bases and radars — Patriot & Tien Kung III engage', 'crit', find('PAC', 'TWN', 'ewr')?.pos); });
    at('PAC', 56, 'h6', () => { for (const b of this.units.filter(u => u.alive && u.th === 'PAC' && u.nat === 'CHN' && u.type === 'bomber')) bomb(b, [26.5, 125.0], 'cruise', ['airbase', 'mrsam', 'node'], 2); });
    at('PAC', 108, 'df21', () => { const l = find('PAC', 'CHN', 'cruise', /DF-21D/); if (l) this.strike(l, 'antiship', ['carrier', 'destroyer'], 'CARRIER-KILLER SALVO', { salvo: 3, announce: true, maxRange: 20 }); });
    at('PAC', 112, 'b1', () => bomb(find('PAC', 'USA', 'bomber', /B-1B/), [20.0, 128.0], 'antiship', SHIP_CATS, 3));
    at('PAC', 196, 'thr', () => { strat('PAC', true); alert('PAC', null, 'STRATEGIC ALERT · PACIFIC', 'China’s AI flags US submarine attacks as a threat to its sea-based deterrent and recommends raising DF-41 readiness. CJADC2 detects silo activity and advises US strategic forces alert. <b>Leaders open the military hotline</b> — no nuclear use.', ['Strategic forces alert raised (both)', 'Hotline between leaders', 'Pause in strikes agreed']); this.log('PAC', null, '☢ US & Chinese strategic forces on alert — leaders use the hotline', 'crit', find('PAC', 'CHN', 'icbm')?.pos); });
    at('PAC', 222, 'de', () => { strat('PAC', false); alert('PAC', null, 'PAUSE · TAIWAN STRAIT', 'A negotiated pause: strikes halted, forces step back from the median line. AIs stay in defensive mode.'); this.log('PAC', null, '🕊 Strike pause in the Taiwan Strait', 'warn'); });
  }

  // ================= main update =================
  update(dt) {
    this.t += dt;
    for (const [k, T] of Object.entries(THEATRES)) {
      const rel = this.t - T.offset; let ph = -1; for (const P of PHASES) if (rel >= P.t) ph = P.id;
      if (ph !== this.th[k].phase) {
        this.th[k].phase = ph;
        if (ph >= 0) { this.th[k].esc = PHASES[ph].esc; this.emit('phase', k, PHASES[ph]); this.log(k, null, `▶ ${T.short}: ${PHASES[ph].name} — ${PHASES[ph].desc}`, 'phase'); }
        if (ph === 3) for (const f of this.units) if (f.alive && f.th === k && f.type === 'fighter' && f.station) { const a = lerpLL(f.home, FRONT[k], 0.6), b = lerpLL(f.home, FRONT[k], 0.75); f.station = [a, b]; this.setRoute(f, f.station, 0.32, true); }
        if (ph === 6) for (const f of this.units) if (f.alive && f.th === k) { if (f.type === 'ew') { f.jamOn = false; } if (f.type === 'fighter') { f.station = null; this.setRoute(f, [f.home], 0.32); } }
      }
    }
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].t <= this.t) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    if (!this.over) {
      this.beats();
      for (const k of Object.keys(THEATRES)) if (this.th[k].phase >= 0 && this.th[k].phase < 6) this.phaseLogic(k);
      this.tickAcc = (this.tickAcc || 0) + dt; while (this.tickAcc >= 0.25) { this.tickAcc -= 0.25; this.tick(); }
      if (this.t >= SIM_END) { this.over = true; this.emit('end'); }
    }
    for (const u of this.units) {
      if (u.alive) { if (this.moveUnit(u, dt)) this.placeUnit(u); }
      else if (u.falling) { u.alt = Math.max(0, u.alt - dt * 0.3); this.placeUnit(u); if (rand() < 0.4) this.fx.smoke.emit(u.pos, new THREE.Vector3(), new THREE.Color(0x333333), 0.2, 2, 2, 0, 0.6); if (u.alt <= 0) { u.falling = 0; this.fx.explosion(u.pos.clone(), 0.4 * Math.max(0.45, this.vis), true); u.obj.visible = false; } }
      if (u.alive && u.obj.visible) u.obj.traverse(o => { if (o.name === 'spin') o.rotation.y += dt * (u.type === 'core' ? 0.8 : u.type === 'helo' || u.type === 'male_drone' || u.type === 'bomber' ? 40 : 1.6); });
      if (u.trail && u.alive) { if (!u._tp || u._tp.distanceToSquared(u.pos) > 0.0004) { u.trail.push(u.pos); (u._tp ||= new THREE.Vector3()).copy(u.pos); } u.trail.line.visible = this.layers.trails !== false && u.alt > 0.3; }
      if (u.alive && SEA.has(u.type) && u.type !== 'ssn' && u.type !== 'ssbn' && u.obj.visible && dt > 0 && rand() < 0.35) {
        const back = u.pos.clone().addScaledVector(u.heading, -0.12 * u.obj.scale.x / 0.2);
        const side = new THREE.Vector3().crossVectors(u.heading, u.uvec).multiplyScalar((rand() - 0.5) * 0.05);
        this.fx.smoke.emit(back.add(side), side.multiplyScalar(0.6), new THREE.Color(0xe8f4ff), 0.02 * u.obj.scale.x / 0.2, 1.6, 1.8, 0.2, 0.3);
      }
      if (u.sweep && u.alive) u.sweep.rotation.z -= dt * 1.5;
      if (u.cov) u.cov.visible = u.alive && this.layers.coverage;
      if (u.jam) { u.jam.material.uniforms.t.value = this.t; u.jam.visible = !!(u.jamOn && u.alive && this.layers.jamming); }
      if (u.cone) u.cone.visible = u.alive && this.layers.sensors;
      if (u.ring) { const on = this.th[u.th].alert && u.alive; u.ring.material.opacity = on ? 0.5 + 0.4 * Math.sin(this.t * 6) : (u.type === 'core' ? 0.35 : 0); const s = on ? 4 + (this.t * 2 % 3) : 2.2; u.ring.scale.setScalar(s); }
    }
    this.updateProjs(dt); this.updatePulses(dt);
    for (let i = this.floaters.length - 1; i >= 0; i--) { const f = this.floaters[i]; f.t += dt; f.s.position.copy(f.base.clone().multiplyScalar(1 + f.t * 0.002)); f.s.material.opacity = Math.max(0, 1 - f.t / 3); const sc = Math.max(0.45, this.vis) * 0.9; f.s.scale.set(sc * 5.3, sc, 1); if (f.t > 3) { this.scene.remove(f.s); this.floaters.splice(i, 1); } }
  }
  escGlobal() { return Math.max(...Object.values(this.th).map(s => s.phase >= 0 ? s.esc : 1)); }
}
