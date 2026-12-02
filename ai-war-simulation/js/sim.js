import * as THREE from 'three';
import { FACTIONS, TYPES, OOB, SATS, CITIES, PROJ, PHASES, SIM_END } from './data.js';
import { R, isLand, latLonToUnit, unitToLatLon } from './terrain.js';
import { buildModel, iconTexture, buildCoverage, buildJammer, WRECK } from './units.js';
import { Trail, SOFT } from './fx.js';

const D2R = Math.PI / 180;
const ENEMY = { A: 'K', K: 'A' };
const AIR = new Set(['fighter', 'bomber', 'awacs', 'male_drone', 'swarm']);
const SEA = new Set(['carrier', 'destroyer', 'frigate', 'ssn', 'ssbn']);
const SPACE = new Set(['sat_isr', 'sat_com']);
const AD = new Set(['dome', 'mrsam', 'lrsam', 'bmd', 'destroyer', 'frigate', 'carrier']);
const SENSOR_RANGE = { ewr: 22, awacs: 18, destroyer: 12, carrier: 12, frigate: 10, fighter: 8, male_drone: 8, lrsam: 14, mrsam: 9, dome: 5, node: 6, ssn: 8 };

// seeded RNG so every run tells the same story
let seed = 7;
const rand = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const V = (u) => new THREE.Vector3(u[0], u[1], u[2]);
function slerpDir(a, b, t, out) {
  const d = Math.max(-1, Math.min(1, a.dot(b)));
  const om = Math.acos(d);
  if (om < 1e-4) return out.copy(a);
  const s = Math.sin(om);
  return out.copy(a).multiplyScalar(Math.sin((1 - t) * om) / s).addScaledVector(b, Math.sin(t * om) / s).normalize();
}
const angU = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) / D2R;
export function arcPoints(p1, p2, n = 18, liftK = 0.18, out = []) {
  const a = p1.clone().normalize(), b = p2.clone().normalize();
  const la = p1.length(), lb = p2.length();
  const ang = angU(a, b);
  const tmp = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    slerpDir(a, b, t, tmp);
    const r = la + (lb - la) * t + Math.sin(Math.PI * t) * Math.min(40, ang * D2R * R * liftK);
    out.push(tmp.clone().multiplyScalar(r));
  }
  return out;
}

function textSprite(text, color = '#fff', w = 512) {
  const c = document.createElement('canvas'); c.width = w; c.height = 96; const g = c.getContext('2d');
  g.font = '700 46px "Rajdhani", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.fillText(text, w / 2, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
  s.renderOrder = 20; s.scale.set(w / 96 * 1.4, 1.4, 1);
  return s;
}

let UID = 0;
export class Sim {
  constructor(scene, fx) {
    this.scene = scene; this.fx = fx;
    this.root = new THREE.Group(); scene.add(this.root);
    this.linkLayer = new THREE.Group(); scene.add(this.linkLayer);
    this.vis = 1;
    this.layers = { links: true, pulses: true, coverage: true, jamming: true, belief: true, labels: true, sensors: true };
    this.listeners = {};
    this.buildPulsePool();
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, a, b) { (this.listeners[ev] || []).forEach(f => f(a, b)); }

  // ================= setup =================
  reset() {
    seed = 7; UID = 0;
    if (this.units) for (const u of this.units) this.disposeUnit(u);
    if (this.projs) for (const p of this.projs) this.killProj(p, true);
    if (this.floaters) for (const f of this.floaters) this.scene.remove(f.s);
    if (this.ghosts) for (const g of this.ghosts) this.scene.remove(g.s);
    this.fx.clear();
    this.units = []; this.byId = new Map(); this.projs = []; this.floaters = []; this.ghosts = []; this.feed = [];
    this.t = 0; this.phase = 0; this.esc = 1; this.over = false; this.scriptDone = new Set();
    this.tickAcc = 0; this.linkAcc = 0; this.cool = {}; this.casualties = { A: 0, K: 0 };
    this.stats = {};
    for (const s of ['A', 'K']) this.stats[s] = { decisions: 0, dps: 0, decWin: [], orders: 0, tracks: 0, fired: 0, intAtt: 0, intHit: 0, lost: 0, kills: 0, wasted: 0, nukes: 0, spoofRejected: 0, objective: 50, civRisk: 0 };
    this.cyber = {}; this.emp = []; this.nukeSites = []; this.timers = [];

    const counters = {};
    const mk = (side, type, lat, lon, tag) => {
      const T = TYPES[type];
      counters[side + type] = (counters[side + type] || 0) + 1;
      const n = counters[side + type];
      const id = `${side === 'A' ? 'AU' : 'KH'}-${T.glyph.replace(/[^A-Z]/g, '') || 'X'}-${String(n).padStart(2, '0')}`;
      const u = {
        id, side, type, T, tag, name: type === 'city' ? '' : `${T.names[side]}${['core', 'ncb', 'cyber'].includes(type) ? '' : ' #' + n}`,
        lat, lon, alt: 0, hp: T.hp, maxHp: T.hp, ammo: T.ammo ?? 0, maxAmmo: T.ammo ?? 0, alive: true,
        route: null, wp: 0, speed: 0, loop: false, heading: new THREE.Vector3(0, 1, 0),
        log: [], orders: [], link: 'ok', latency: 20, parent: null, via: null, peers: [],
        lastFire: -99, kills: 0, last: null, tracks: 0, fuel: 100, uvec: new THREE.Vector3(), pos: new THREE.Vector3(),
      };
      this.snap(u);
      u.home = [u.lat, u.lon];
      this.units.push(u); this.byId.set(id, u);
      return u;
    };
    for (const o of OOB) mk(o.side, o.type, o.lat, o.lon, o.tag);
    for (const c of CITIES) { const u = mk(c.side, 'city', c.lat, c.lon); u.name = c.name; u.pop = c.pop; }
    for (const s of SATS) { const u = mk(s.side, s.type, 0, 0); u.orbit = s; u.alt = 32; }

    // build 3D objects
    for (const u of this.units) this.createVisual(u);
    this.initBehaviours();
    this.assignLinks();
    this.log(null, 'SIMULATION START — Terra Nova, Meridian Sea crisis. Both national AIs online.', 'info');
    this.emit('phase', PHASES[0]);
  }

  snap(u) {
    const sea = SEA.has(u.type);
    if (u.type.startsWith('sat')) return;
    let tries = 0;
    const center = u.tag === 'isl' ? null : (u.side === 'A' ? [22, -60] : [22, 60]);
    while (tries++ < 80) {
      const land = isLand(u.lat, u.lon);
      if (sea ? !land : land) break;
      if (sea) { u.lon += u.side === 'A' ? 0.8 : -0.8; }
      else if (center) { u.lat += (center[0] - u.lat) * 0.08; u.lon += (center[1] - u.lon) * 0.08; }
      else { // island: spiral search
        const a = tries * 0.9, r = 0.3 + tries * 0.08; u.lat += Math.cos(a) * r * 0.3; u.lon += Math.sin(a) * r * 0.3;
      }
    }
  }

  createVisual(u) {
    const obj = buildModel(u.side, u.type);
    obj.userData.unit = u;
    const sc = u.type === 'city' ? 1 : (SPACE.has(u.type) ? 1.4 : (AIR.has(u.type) ? 1.4 : 1.0));
    obj.scale.multiplyScalar(sc);
    this.root.add(obj); u.obj = obj;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(u.side, u.type), transparent: true, depthWrite: false, sizeAttenuation: false }));
    const isz = { core: 0.05, ncb: 0.042, city: 0.03 }[u.type] || (AIR.has(u.type) || SPACE.has(u.type) ? 0.03 : 0.034);
    icon.scale.set(isz, isz, 1); icon.userData.unit = u; icon.userData.base = isz; icon.renderOrder = 10;
    this.root.add(icon); u.icon = icon;
    if (AD.has(u.type) && u.T.range && !SEA.has(u.type)) {
      u.cov = buildCoverage(u.side, u.T.range, u.type); this.root.add(u.cov);
    }
    if (u.type === 'ewr') {
      const sw = new THREE.Mesh(new THREE.CircleGeometry(7, 32, 0, 0.7), new THREE.MeshBasicMaterial({ color: FACTIONS[u.side].color, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      sw.rotation.x = -Math.PI / 2; sw.position.y = 0.1; obj.add(sw); u.sweep = sw;
    }
    if (u.type === 'sat_isr') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4, 30, 24, 1, true), new THREE.MeshBasicMaterial({ color: FACTIONS[u.side].color, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      cone.position.y = -15.5; obj.add(cone); u.cone = cone;
    }
    if (u.type === 'ew') { u.jam = buildJammer(u.T.jamRange); u.jam.visible = false; this.root.add(u.jam); }
    this.placeUnit(u);
  }

  disposeUnit(u) {
    this.root.remove(u.obj); this.root.remove(u.icon);
    if (u.cov) this.root.remove(u.cov); if (u.jam) this.root.remove(u.jam); if (u.fall) this.root.remove(u.fall);
  }

  placeUnit(u) {
    const p = latLonToUnit(u.lat, u.lon); u.uvec.set(p[0], p[1], p[2]);
    let alt = u.alt;
    if (u.type === 'ssn' || u.type === 'ssbn') alt = -0.05;
    u.pos.copy(u.uvec).multiplyScalar(R + alt);
    const o = u.obj;
    o.position.copy(u.pos);
    o.up.copy(u.uvec);
    // heading: tangent
    let fwd = u.heading;
    if (Math.abs(fwd.dot(u.uvec)) > 0.95 || fwd.lengthSq() < 0.1) fwd = new THREE.Vector3(0, 1, 0);
    const tgt = u.pos.clone().add(fwd.clone().sub(u.uvec.clone().multiplyScalar(fwd.dot(u.uvec))).normalize());
    o.lookAt(tgt);
    if (SPACE.has(u.type)) { o.up.set(0, 1, 0); o.lookAt(0, 0, 0); o.rotateX(-Math.PI / 2); }
    u.icon.position.copy(u.uvec).multiplyScalar(R + Math.max(alt, 0) + (AIR.has(u.type) ? 0.8 : SPACE.has(u.type) ? 1.5 : 1.6));
    if (u.cov) { u.cov.position.copy(u.uvec).multiplyScalar(R); u.cov.quaternion.copy(o.quaternion); }
    if (u.jam) { u.jam.position.copy(u.uvec).multiplyScalar(R); u.jam.quaternion.copy(o.quaternion); }
  }

  // ================= behaviours =================
  m(side, lat, lon) { return [lat, side === 'A' ? lon : -lon]; } // mirror helper
  initBehaviours() {
    const by = (side, type) => this.units.filter(u => u.side === side && u.type === type);
    for (const side of ['A', 'K']) {
      const M = (lat, lon) => this.m(side, lat, lon);
      const st = [[M(18, -32), M(6, -30)], [M(28, -40), M(20, -35)], [M(2, -37), M(-6, -34)]];
      by(side, 'fighter').forEach((f, i) => { f.alt = 2.4; this.setRoute(f, [f.home, ...st[i % 3]], 1.5, false); f.station = st[i % 3]; });
      by(side, 'awacs').forEach(a => { a.alt = 3; a.circle = { c: M(17, -37), r: 4, w: 0.12 }; });
      const loit = [M(8, -14), M(-6, -22), M(22, -26)];
      by(side, 'male_drone').forEach((d, i) => { d.alt = 1.8; d.circle = { c: loit[i % 3], r: 3, w: 0.18 }; });
      by(side, 'bomber').forEach(b => { b.alt = 0.25; });
      by(side, 'swarm').forEach(s => { s.alt = 0.4; });
      by(side, 'logistics').forEach(l => { this.setRoute(l, [l.home, M(16, -45), l.home], 0.12, true); });
    }
  }
  setRoute(u, pts, speed, loop = false, onDone = null) {
    u.route = pts.map(p => [p[0], p[1]]); u.wp = 0; u.speed = speed; u.loop = loop; u.onDone = onDone;
  }

  moveUnit(u, dt) {
    if (u.orbit) {
      const o = u.orbit; const th = o.phase + (Math.PI * 2 * this.t) / o.period;
      const v = new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
      v.applyAxisAngle(new THREE.Vector3(1, 0, 0), o.inc * D2R);
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), u.side === 'A' ? 0.9 : -0.9);
      [u.lat, u.lon] = unitToLatLon(v.x, v.y, v.z);
      return true;
    }
    if (u.circle && !u.route) {
      const c = u.circle; u.ang = (u.ang ?? rand() * 6.28) + c.w * dt;
      const nl = c.c[0] + Math.sin(u.ang) * c.r, no = c.c[1] + Math.cos(u.ang) * c.r / Math.cos(c.c[0] * D2R);
      const a = V(latLonToUnit(u.lat, u.lon)), b = V(latLonToUnit(nl, no));
      u.heading.copy(b).sub(a).normalize();
      u.lat = nl; u.lon = no; return true;
    }
    if (!u.route) return false;
    const target = u.route[u.wp];
    const a = V(latLonToUnit(u.lat, u.lon)), b = V(latLonToUnit(target[0], target[1]));
    const d = angU(a, b);
    const step = u.speed * dt;
    if (d <= step + 1e-3) {
      u.lat = target[0]; u.lon = target[1];
      if (u.wpActions && u.wpActions[u.wp]) { const f = u.wpActions[u.wp]; u.wpActions[u.wp] = null; f(u); }
      u.wp++;
      if (u.wp >= u.route.length) {
        if (u.loop) u.wp = 0;
        else if (u.station) { this.setRoute(u, u.station, u.speed, true); }
        else if (u.circle) { u.route = null; }
        else { u.route = null; if (u.onDone) u.onDone(u); }
      }
    } else {
      const n = slerpDir(a, b, step / d, new THREE.Vector3());
      u.heading.copy(b).sub(a).normalize();
      [u.lat, u.lon] = unitToLatLon(n.x, n.y, n.z);
    }
    return true;
  }

  // ================= links / comms =================
  alive(side, type) { return this.units.filter(u => u.alive && u.side === side && (!type || u.type === type)); }
  nearest(list, u) { let best = null, bd = 1e9; for (const x of list) { if (x === u) continue; const d = angU(x.uvec, u.uvec); if (d < bd) { bd = d; best = x; } } return [best, bd]; }

  jammedAt(u) {
    if (this.phase < 1) return false;
    for (const e of this.units) if (e.alive && e.type === 'ew' && e.side !== u.side && e.jamOn && angU(e.uvec, u.uvec) < e.T.jamRange) return true;
    return false;
  }

  assignLinks() {
    for (const side of ['A', 'K']) {
      const core = this.alive(side, 'core')[0];
      const nodes = this.alive(side, 'node').filter(n => !(this.cyber[n.id] > this.t));
      const sats = this.alive(side, 'sat_com');
      for (const u of this.units) {
        if (u.side !== side || !u.alive || u.type === 'city') continue;
        u.via = null; u.peers = []; u.parent = null;
        const emp = this.emp.some(e => e.until > this.t && angU(e.u, u.uvec) < e.r);
        if (u.type === 'core') { u.link = 'ok'; u.latency = 0; continue; }
        if (['node', 'ncb', 'cyber', 'sat_isr', 'sat_com', 'icbm', 'bmd'].includes(u.type)) {
          u.parent = core || null; u.link = core ? (this.cyber[u.id] > this.t ? 'cyber' : 'ok') : 'mesh'; u.latency = u.type.startsWith('sat') ? 120 : 6;
          if (emp) { u.link = 'down'; }
          continue;
        }
        if (u.type === 'ssn' || u.type === 'ssbn') { u.parent = core; u.link = 'vlf'; u.latency = 90000; continue; }
        const [nn, nd] = this.nearest(nodes, u);
        const jam = this.jammedAt(u);
        if (emp) { u.link = 'down'; u.latency = Infinity; u.parent = null; continue; }
        if (nn && nd < 26 && !jam) { u.parent = nn; u.link = 'ok'; u.latency = Math.round(12 + nd * 1.6); continue; }
        if (side === 'A') {
          const [sat] = this.nearest(sats, u);
          u.parent = nn || core; u.via = sat || null; u.link = jam ? 'jam-sat' : 'sat'; u.latency = Math.round(240 + rand() * 60);
        } else {
          // HYDRA: peer-to-peer mesh between nearby units
          const peers = this.units.filter(x => x.alive && x.side === side && x !== u && !SPACE.has(x.type) && x.type !== 'city' && angU(x.uvec, u.uvec) < 14).slice(0, 2);
          u.peers = peers; u.parent = nn || core; u.link = jam ? 'jam-mesh' : 'mesh'; u.latency = Math.round(70 + rand() * 50);
        }
      }
    }
  }

  buildPulsePool() {
    const N = 600;
    this.pulse = { n: N, i: 0, list: [] };
    const g = new THREE.BufferGeometry();
    this.pulsePos = new Float32Array(N * 3); this.pulseCol = new Float32Array(N * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pulsePos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.pulseCol, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.1, map: SOFT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false; pts.renderOrder = 6; this.scene.add(pts); this.pulsePts = pts;
  }
  sendPulse(path, color, speed = 1) {
    if (!this.layers.pulses || this.pulse.list.length >= this.pulse.n || !path || path.length < 2) return;
    const pts = []; for (let i = 0; i < path.length - 1; i++) { const seg = arcPoints(path[i], path[i + 1], 14, 0.16); if (i > 0) seg.shift(); pts.push(...seg); }
    this.pulse.list.push({ pts, t: 0, dur: Math.max(0.6, pts.length * 0.045) / speed, c: new THREE.Color(color) });
  }
  pathOf(u, up = true) {
    const P = [u.pos.clone()];
    if (u.via) P.push(u.via.pos.clone());
    if (u.peers?.length && (u.link === 'mesh' || u.link === 'jam-mesh')) P.push(u.peers[0].pos.clone());
    if (u.parent) P.push(u.parent.pos.clone());
    if (u.parent && u.parent.parent) P.push(u.parent.parent.pos.clone());
    return up ? P : P.reverse();
  }
  updatePulses(dt) {
    const L = this.pulse.list; const pos = this.pulsePos, col = this.pulseCol;
    let k = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt; const f = p.t / p.dur;
      if (f >= 1 || p.pts.length < 2) { L.splice(i, 1); continue; }
      const fi = f * (p.pts.length - 1); const a = Math.floor(fi), b = Math.min(a + 1, p.pts.length - 1);
      const v = p.pts[a].clone().lerp(p.pts[b], fi - a);
      if (k < this.pulse.n) { pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; col[k * 3] = p.c.r; col[k * 3 + 1] = p.c.g; col[k * 3 + 2] = p.c.b; k++; }
    }
    this.pulsePts.geometry.setDrawRange(0, k);
    this.pulsePts.geometry.attributes.position.needsUpdate = true; this.pulsePts.geometry.attributes.color.needsUpdate = true;
    this.pulsePts.visible = this.layers.pulses;
  }

  rebuildLinks(selected) {
    for (const c of [...this.linkLayer.children]) { this.linkLayer.remove(c); c.geometry.dispose(); c.material.dispose(); }
    if (!this.layers.links && !selected) return;
    const make = (pairs, opacity) => {
      const pos = [], col = [];
      for (const [a, b, c] of pairs) {
        const pts = arcPoints(a, b, 14, 0.16); const cc = new THREE.Color(c);
        for (let i = 0; i < pts.length - 1; i++) { pos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z); col.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      l.frustumCulled = false; this.linkLayer.add(l);
    };
    const linkCol = (u) => ({ ok: FACTIONS[u.side].color, sat: 0xb388ff, 'jam-sat': 0xff4081, mesh: 0xffa040, 'jam-mesh': 0xff4081, vlf: 0x4dd0e1, cyber: 0xff00ff, down: 0x555555 })[u.link] ?? 0x888888;
    const pairsFor = (u) => {
      const out = []; const c = linkCol(u);
      if (u.link === 'down' || !u.parent) return out;
      if (u.via) { out.push([u.pos, u.via.pos, c], [u.via.pos, u.parent.pos, c]); }
      else if (u.peers?.length && u.link.includes('mesh')) { for (const p of u.peers) out.push([u.pos, p.pos, c]); }
      else out.push([u.pos, u.parent.pos, c]);
      return out;
    };
    if (this.layers.links) {
      const pairs = [];
      for (const u of this.units) if (u.alive && u.type !== 'city') pairs.push(...pairsFor(u));
      make(pairs, 0.22);
    }
    if (selected && selected.alive && selected.type !== 'city') {
      const pairs = pairsFor(selected);
      if (selected.parent && selected.parent.parent) pairs.push([selected.parent.pos, selected.parent.parent.pos, FACTIONS[selected.side].color]);
      // sensors feeding this unit's picture
      for (const s of this.units) if (s.alive && s.side === selected.side && s !== selected && SENSOR_RANGE[s.type] >= 12 && angU(s.uvec, selected.uvec) < 25) pairs.push([s.pos, selected.pos, 0x7cf7ff]);
      // children if node/core
      for (const c of this.units) if (c.alive && c.parent === selected) pairs.push([c.pos, selected.pos, 0xffe066]);
      make(pairs, 0.95);
    }
  }

  // ================= logging =================
  log(side, text, level = 'info', focus = null) {
    const e = { t: this.t, side, text, level };
    this.feed.push(e); if (this.feed.length > 200) this.feed.shift();
    this.emit('feed', e);
    if (focus) this.emit('focus', focus, level === 'crit' ? 3 : level === 'warn' ? 2 : 1);
  }
  ulog(u, type, text, dir = 'up') {
    u.log.push({ t: this.t, type, text, dir, link: u.link, lat: u.latency });
    if (u.log.length > 40) u.log.shift();
  }
  order(side, u, task, detail, conf, lethal = false, priority = 'MED') {
    const F = FACTIONS[side];
    const auth = side === 'A' ? (lethal ? `HUMAN APPROVED · on-the-loop (${F.humanDelay}s)` : 'AUTO · defensive ROE') : (lethal ? 'AUTONOMOUS · swarm consensus 7/9' : 'AUTONOMOUS');
    const id = `${F.ai[0]}-${String(++this.stats[side].orders).padStart(5, '0')}`;
    const o = { id, t: this.t, task, detail, conf, auth, priority, to: u.id };
    u.orders.unshift(o); if (u.orders.length > 25) u.orders.pop();
    this.ulog(u, 'ORDER', `${id} ${task} — ${detail}`, 'down');
    if (this.layers.pulses && u.parent) this.sendPulse(this.pathOf(u, false), 0xffc14d, 1.3);
    this.emit('order', u, o);
    return o;
  }
  decide(side, n = 1) { this.stats[side].decisions += n; this.stats[side].decWin.push([this.t, n]); }
  floater(pos, text, color) {
    const s = textSprite(text, color); s.position.copy(pos.clone().normalize().multiplyScalar(pos.length() + 2.5));
    this.scene.add(s); this.floaters.push({ s, t: 0, base: s.position.clone() });
  }

  // ================= projectiles =================
  launch(kind, from, target, opts = {}) {
    const K = PROJ[kind];
    const fromU = from.uvec.clone();
    let toU, toAlt = 0, tUnit = null, tProj = null;
    if (opts.point) { toU = opts.point.u.clone(); toAlt = opts.point.alt || 0; }
    else if (target && target.isProj) { tProj = target; toU = target.hitU.clone(); toAlt = target.hitAlt; }
    else if (target) { tUnit = target; toU = target.uvec.clone(); toAlt = AIR.has(target.type) ? target.alt : 0; }
    const dist = angU(fromU, toU);
    const dur = opts.dur ?? Math.max(0.8, dist / K.speed);
    const p = {
      id: ++UID, isProj: true, side: from.side, kind, K, fromU, fromAlt: Math.max(0.2, from.alt), toU, toAlt, tUnit, tProj,
      t0: this.t, dur, peak: Math.min(45, K.peak * dist * 0.6 + (K.interceptor ? 1 : 0)), alive: true, launcher: from, engaged: 0,
      nuclear: !!opts.nuclear, yield: opts.yield || 1, ghost: !!opts.ghost, homing: !!(tUnit && ['antiship', 'aam', 'torpedo', 'atgm'].includes(kind)),
      pk: opts.pk ?? 0, pos: new THREE.Vector3(),
    };
    p.trail = new Trail(this.scene, K.color, K.trail);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color: K.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    head.scale.setScalar(K.nuclear ? 3 : K.interceptor ? 1 : 1.4); head.renderOrder = 7; this.scene.add(head); p.head = head;
    // predicted impact (for defence planning)
    p.hitU = toU.clone(); p.hitAlt = toAlt;
    this.projs.push(p);
    this.stats[from.side].fired++;
    // launch flash
    this.posAt(p, this.t, p.pos);
    this.fx.flash(p.pos, K.color, K.nuclear ? 6 : 2, 0.4);
    if (!K.interceptor && !K.under) for (let i = 0; i < 6; i++) this.fx.smoke.emit(p.pos, from.uvec.clone().multiplyScalar(0.4).add(new THREE.Vector3((rand() - .5) * .4, (rand() - .5) * .4, (rand() - .5) * .4)), new THREE.Color(0x8a8a8a), 0.4, 2.5, 2, 0.4, 0.5);
    return p;
  }
  posAt(p, t, out) {
    const s = Math.max(0, Math.min(1, (t - p.t0) / p.dur));
    let toU = p.toU;
    if (p.homing && p.tUnit && p.tUnit.alive) toU = p.tUnit.uvec;
    const d = slerpDir(p.fromU, toU, s, out);
    let alt = p.fromAlt + (p.toAlt - p.fromAlt) * s + p.peak * Math.sin(Math.PI * s);
    if (p.kind === 'cruise' || p.kind === 'antiship') alt += 0.5 * Math.min(1, s * 8, (1 - s) * 8);
    if (p.K.under) alt = 0.05;
    if (p.kind === 'hypersonic') alt = p.fromAlt + p.peak * Math.sin(Math.PI * Math.min(1, s * 1.6)) * (1 - s * 0.6) + (p.toAlt - p.fromAlt) * s;
    return d.multiplyScalar(R + alt);
  }
  killProj(p, silent = false) {
    p.alive = false; p.trail.fade = 1.5;
    this.scene.remove(p.head); p.head.material.dispose();
    if (silent) p.trail.dispose();
  }

  updateProjs(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (!p.alive) {
        p.trail.fade -= dt; p.trail.line.material.opacity = Math.max(0, p.trail.fade / 1.5);
        if (p.trail.fade <= 0) { p.trail.dispose(); this.projs.splice(i, 1); }
        continue;
      }
      this.posAt(p, this.t, p.pos);
      p.trail.push(p.pos); p.head.position.copy(p.pos);
      p.head.scale.setScalar((p.K.nuclear ? 3.2 : p.K.interceptor ? 1.0 : 1.4) * this.vis * (0.85 + Math.sin(this.t * 30 + p.id) * 0.15));
      if (p.K.nuclear && rand() < 0.5) this.fx.add.emit(p.pos, new THREE.Vector3(), new THREE.Color(0xff5030), 0.9, 0.8, 1, 0, 0.8);
      if (this.t - p.t0 >= p.dur) this.resolve(p);
    }
  }

  resolve(p) {
    const pos = p.pos.clone();
    this.killProj(p);
    const S = p.side, E = ENEMY[S];
    if (p.kind === 'aam') {
      const t = p.tUnit;
      if (t && t.alive && rand() < p.pk) { this.fx.burst(pos, 0.8 * this.vis); this.destroy(t, p.launcher); }
      else this.fx.airburst(pos, 0xaaaaaa);
      return;
    }
    if (p.K.interceptor) {
      const tgt = p.tProj;
      if (tgt) tgt.engaged--;
      if (tgt && tgt.alive && rand() < p.pk) {
        this.killProj(tgt);
        this.fx.airburst(pos, 0x9ff6ff); this.fx.ring(pos, 0x7cf7ff, 2 * this.vis, 0.6);
        this.stats[S].intHit++;
        this.floater(pos, tgt.K.nuclear ? 'WARHEAD INTERCEPTED' : 'INTERCEPTED', '#7cf7ff');
        this.ulog(p.launcher, 'KILL', `Intercept success vs ${tgt.K.label} (Pk ${Math.round(p.pk * 100)}%)`);
        if (tgt.K.nuclear) this.log(S, `${FACTIONS[S].ai} ▸ ${p.launcher.name} destroyed an incoming ${tgt.K.label} in space`, 'crit', pos);
        else if (rand() < 0.25) this.log(S, `${FACTIONS[S].ai} ▸ ${p.launcher.name} intercepted ${tgt.K.label}`, 'info');
      } else {
        this.fx.airburst(pos, 0x777777);
        if (tgt && tgt.alive) { this.ulog(p.launcher, 'MISS', `Interceptor missed ${tgt.K.label} — re-evaluating`); if (rand() < 0.3) this.floater(pos, 'MISS', '#ff8a80'); }
      }
      return;
    }
    if (p.ghost) { this.fx.splash(pos); this.floater(pos, 'EMPTY SEA — DECOY', '#ffb74d'); return; }
    if (p.nuclear) { this.detonate(p, pos); return; }
    // impact
    const onSea = !isLand(...unitToLatLon(pos.x, pos.y, pos.z));
    const dmg = { cruise: 70, ballistic: 95, hypersonic: 130, antiship: 130, rocket: 40, shell: 25, atgm: 45, torpedo: 170 }[p.kind] || 50;
    const blast = { cruise: 1.2, ballistic: 1.6, hypersonic: 1.6, antiship: 0.7, rocket: 0.9, shell: 0.6, atgm: 0.4, torpedo: 0.6 }[p.kind] || 1;
    let hit = false;
    const u = pos.clone().normalize();
    for (const x of this.units) {
      if (!x.alive || x.side === S || SPACE.has(x.type) || (AIR.has(x.type) && x.alt > 0.5)) continue;
      const d = angU(u, x.uvec);
      if (d < blast) {
        hit = true;
        if (x.type === 'city') { this.casualties[x.side] += Math.round(200 + rand() * 600); this.stats[S].civRisk++; this.log(S, `⚠ Collateral damage near ${x.name}`, 'warn', x.pos); continue; }
        this.damage(x, dmg * (1 - d / blast * 0.6), p.launcher);
      }
    }
    if (onSea && !hit) this.fx.splash(pos);
    else this.fx.explosion(pos.clone().normalize().multiplyScalar(R + 0.05), (p.kind === 'shell' ? 0.6 : 1.1) * this.vis, true);
  }

  damage(u, amt, by) {
    if (!u.alive) return;
    u.hp -= amt;
    this.ulog(u, 'DAMAGE', `Hit — integrity ${Math.max(0, Math.round(u.hp / u.maxHp * 100))}%`);
    if (u.hp <= 0) this.destroy(u, by);
    else if (u.hp < u.maxHp * 0.5 && !u.burning) { u.burning = true; this.fx.smokeColumn(u.pos, 30, 0.6); }
  }

  destroy(u, by) {
    if (!u.alive) return;
    u.alive = false; u.hp = 0; u.route = null; u.circle = null;
    this.stats[u.side].lost++; if (by) { this.stats[by.side].kills++; by.kills++; }
    u.icon.material.map = iconTexture(u.side, u.type, 'dead');
    if (u.cov) u.cov.visible = false; if (u.jam) u.jam.visible = false;
    u.obj.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.material = WRECK; });
    if (AIR.has(u.type)) { u.falling = 1; this.fx.burst(u.pos, 0.9 * this.vis); }
    else this.fx.explosion(u.pos.clone(), 1.4 * this.vis, true);
    const big = ['core', 'node', 'carrier', 'lrsam', 'airbase', 'bmd', 'ncb', 'icbm', 'ssbn', 'destroyer', 'ewr'].includes(u.type);
    this.log(by?.side || ENEMY[u.side], `${u.side === 'A' ? '🔵' : '🔴'} ${u.name} destroyed${by ? ' by ' + by.name : ''}`, big ? 'warn' : 'info', big ? u.pos : null);
    if (big) this.floater(u.pos, 'DESTROYED', '#ff5252');
    this.emit('destroyed', u);
    this.assignLinks();
  }

  // ================= nuclear =================
  detonate(p, pos) {
    const n = pos.clone().normalize();
    const [lat, lon] = unitToLatLon(n.x, n.y, n.z);
    const onSea = !isLand(lat, lon);
    const S = p.yield;
    this.fx.nuke(n.clone().multiplyScalar(R), S, onSea);
    this.stats[p.side].nukes++;
    const radius = 3.2 * S; // degrees, heavy blast
    let killed = 0;
    for (const x of this.units) {
      if (!x.alive || SPACE.has(x.type)) continue;
      const d = angU(n, x.uvec);
      if (x.type === 'city' && d < radius * 5) { const c = Math.round(x.pop * 1e6 * (d < radius * 2 ? 0.03 : 0.004) * (1 - d / (radius * 5))); this.casualties[x.side] += c; if (c > 0) this.log(null, `☢ Fallout reaches ${x.name} — est. ${c.toLocaleString()} civilians exposed; shelter orders issued`, 'crit'); }
      if (d < radius) { this.destroy(x, p.launcher); killed++; }
      else if (d < radius * 1.8) this.damage(x, 120 * (1 - d / (radius * 1.8)), p.launcher);
    }
    this.emp.push({ u: n.clone(), r: radius * 4, until: this.t + 25 });
    this.nukeSites.push({ lat, lon, yield: S, onSea, t: this.t, killed });
    this.assignLinks();
    this.emit('nuke', { pos: n.clone().multiplyScalar(R), lat, lon, onSea, yield: S, killed, side: p.side, kind: p.kind });
    this.log(p.side, `☢ NUCLEAR DETONATION ${onSea ? 'at sea' : 'on land'} — ${killed} military units destroyed, EMP disables links within ${Math.round(radius * 4 * 111)} km`, 'crit', n.clone().multiplyScalar(R));
  }

  // ================= AI tick =================
  tick() {
    const dtTick = 0.25;
    for (const side of ['A', 'K']) {
      const F = FACTIONS[side], E = ENEMY[side], st = this.stats[side];
      // --- SENSE + FUSE: count tracks visible to this AI ---
      const sensors = this.units.filter(u => u.alive && u.side === side && (SENSOR_RANGE[u.type] || u.type === 'sat_isr'));
      let tracks = 0;
      const sens = sensors.map(s => [s.uvec, (s.type === 'sat_isr' ? 25 : SENSOR_RANGE[s.type]) * (this.jammedAt(s) ? 0.6 : 1)]);
      const tmpN = new THREE.Vector3();
      const seen = (x) => { const v = x.uvec || tmpN.copy(x.pos).normalize(); return sens.some(([u, r]) => angU(u, v) < r); };
      for (const e of this.units) if (e.alive && e.side === E && (AIR.has(e.type) || SEA.has(e.type) && e.type !== 'ssn' && e.type !== 'ssbn') && seen(e)) tracks++;
      for (const p of this.projs) if (p.alive && p.side === E && !p.K.interceptor && seen(p)) tracks++;
      st.tracks = tracks; this.decide(side, tracks * 3 + sensors.length);

      // --- DEFEND: assign interceptors to inbound threats ---
      for (const p of this.projs) {
        if (!p.alive || p.side !== side && p.side !== E) continue;
        if (p.side !== E || p.K.interceptor || p.kind === 'torpedo' || p.kind === 'aam') continue;
        const maxEng = F.salvo;
        if (p.engaged >= maxEng) continue;
        const rem = p.t0 + p.dur - this.t;
        if (rem < 0.6) continue;
        if ((this.t - p.t0) / p.dur < 0.12) continue; // boost phase — not yet tracked
        const threat = p.K.threat;
        let best = null, bestScore = -1, bestPk = 0, bestFt = 0;
        for (const d of this.units) {
          if (!d.alive || d.side !== side || !AD.has(d.type) || d.ammo <= 0) continue;
          const pkBase = d.T.pk?.[threat]; if (!pkBase) continue;
          if ((this.cool[d.id] || 0) > this.t) continue;
          if (this.emp.some(e => e.until > this.t && angU(e.u, d.uvec) < e.r)) continue;
          const dist = angU(d.uvec, p.hitU);
          if (dist > d.T.range) continue;
          // flight-time solution: aim at the threat's position when it is inside our bubble
          const sp = PROJ[d.T.interceptor].speed;
          const tHit = Math.min(p.t0 + p.dur - 0.25, this.t + Math.max(0.6, Math.min(rem * 0.7, d.T.range / sp)));
          const tp = this.posAt(p, tHit, new THREE.Vector3());
          if (angU(d.uvec, tp.clone().normalize()) > d.T.range * 1.15) continue;
          let pk = Math.min(0.97, pkBase + F.pkBonus - (this.jammedAt(d) ? 0.15 : 0));
          if (p.force === 'evade') pk = Math.min(pk, 0.001);
          if (p.force === 'kill') pk = d.type === 'bmd' ? 1 : 0.001;
          const value = p.tUnit ? (p.tUnit.T.hp / 100) : 1;
          const costW = d.type === 'bmd' ? 0.4 : d.type === 'lrsam' ? 0.2 : 0.05;
          const score = pk * (1 + value) * (p.K.nuclear ? 10 : 1) - costW * (p.K.nuclear ? 0 : 1);
          if (score > bestScore) { bestScore = score; best = d; bestPk = pk; bestFt = tHit; }
        }
        if (best) {
          const sp = PROJ[best.T.interceptor];
          const tp = this.posAt(p, bestFt, new THREE.Vector3());
          const L = tp.length();
          p.engaged++;
          best.ammo--; this.cool[best.id] = this.t + (side === 'K' ? 0.5 : 0.9);
          this.stats[side].intAtt++;
          const ip = this.launch(best.T.interceptor, best, p, { dur: Math.max(0.5, bestFt - this.t), pk: bestPk });
          ip.toU = tp.clone().normalize(); ip.toAlt = L - R; ip.tProj = p;
          best.last = { kind: 'intercept', threat: p.K.label, pk: bestPk, score: bestScore, t: this.t, inputs: { 'Time to impact (s)': rem.toFixed(1), 'Kill probability': bestPk.toFixed(2), 'Defended asset value': (p.tUnit ? p.tUnit.T.label : 'area'), 'Interceptor cost weight': (best.type === 'bmd' ? 'high' : 'low') } };
          this.order(side, best, 'ENGAGE', `${p.K.label} #${p.id} → Pk ${Math.round(bestPk * 100)}% · TTI ${rem.toFixed(1)}s`, Math.round(bestPk * 100), false, p.K.nuclear ? 'FLASH' : 'HIGH');
          this.decide(side, 40);
        }
      }

      // --- AIR COMBAT ---
      if (this.phase >= 2) {
        for (const f of this.units) {
          if (!f.alive || f.side !== side || f.ammo <= 0) continue;
          let rng = 0, pkK = null;
          if (f.type === 'fighter') { rng = 7; pkK = 'aircraft'; }
          else if (f.type === 'lrsam' || f.type === 'mrsam' || f.type === 'destroyer') { rng = f.T.range * 0.9; pkK = 'aircraft'; }
          else continue;
          if ((this.cool['aa' + f.id] || 0) > this.t) continue;
          const tgts = this.units.filter(x => x.alive && x.side === E && AIR.has(x.type) && x.alt > 0.6 && angU(x.uvec, f.uvec) < rng);
          if (!tgts.length) continue;
          const t = tgts.sort((a, b) => (b.T.hp - a.T.hp))[0];
          const pk = (f.T.pk?.[pkK] || 0.5) + F.pkBonus;
          this.cool['aa' + f.id] = this.t + 4 + rand() * 3;
          f.ammo--;
          const k = f.type === 'fighter' ? 'aam' : f.T.interceptor;
          const p = this.launch(k, f, t, { pk });
          if (k !== 'aam') { p.kind = 'aam'; p.homing = true; }
          f.last = { kind: 'air-engage', threat: t.T.label, pk, t: this.t, inputs: { 'Target type': t.T.label, 'Range (km)': Math.round(angU(t.uvec, f.uvec) * 111), 'Kill probability': pk.toFixed(2), 'Rules of engagement': side === 'A' ? 'Weapons tight → free (human)' : 'Weapons free' } };
          this.order(side, f, 'ENGAGE AIR', `${t.name} at ${Math.round(angU(t.uvec, f.uvec) * 111)} km · Pk ${Math.round(pk * 100)}%`, Math.round(pk * 100), true, 'HIGH');
        }
      }

      // --- reports flowing up the network ---
      const pool = this.units.filter(u => u.alive && u.side === side && u.type !== 'city' && u.type !== 'core');
      for (let i = 0; i < 3; i++) {
        const u = pick(pool); if (!u) break;
        const msgs = this.reportFor(u);
        this.ulog(u, msgs[0], msgs[1], 'up');
        if (rand() < 0.7) this.sendPulse(this.pathOf(u, true), side === 'A' ? 0x7cf7ff : 0xff9e80, 1);
      }
      // jammed units log
      for (const u of pool) if ((u.link === 'jam-sat' || u.link === 'jam-mesh') && rand() < 0.02) this.ulog(u, 'LINK', `Jamming detected — packet loss ${Math.round(20 + rand() * 40)}% · rerouting ${side === 'A' ? 'via SATCOM' : 'via peer mesh'}`);
    }
    // decisions per second
    for (const s of ['A', 'K']) {
      const st = this.stats[s]; st.decWin = st.decWin.filter(x => x[0] > this.t - 1);
      st.dps = Math.round(st.decWin.reduce((a, b) => a + b[1], 0) * (s === 'K' ? 2.6 : 1.8) * 40 + 800 + rand() * 300);
    }
    // objective: who holds the archipelago
    const isl = (s) => this.units.filter(u => u.side === s && u.tag === 'isl').reduce((a, u) => a + Math.max(0, u.hp), 0);
    const ia = isl('A'), ik = isl('K');
    this.stats.A.objective = Math.round(ia / (ia + ik + 1e-6) * 100); this.stats.K.objective = 100 - this.stats.A.objective;
  }

  reportFor(u) {
    const r = () => Math.round(rand() * 100);
    switch (u.T.cat) {
      case 'air': return ['TRACK', `Pos ${u.lat.toFixed(1)}, ${u.lon.toFixed(1)} · alt ${Math.round(u.alt * 3)} km · fuel ${Math.max(5, 100 - Math.round(this.t / 4))}% · ${this.stats[u.side].tracks} hostile tracks in picture`];
      case 'sea': return ['STATUS', `Hdg ${Math.round(rand() * 360)}° · ${u.T.range ? 'magazine ' + u.ammo + '/' + u.maxAmmo : 'torpedoes ' + u.ammo} · sonar contacts ${Math.floor(rand() * 4)}`];
      case 'ad': return ['RADAR', `Tracking ${Math.floor(rand() * 6)} objects · interceptors ${u.ammo}/${u.maxAmmo} · radar ${this.jammedAt(u) ? 'DEGRADED (jamming)' : 'nominal'}`];
      case 'sensor': return ['TRACKS', `${Math.floor(5 + rand() * 40)} air tracks · ${Math.floor(rand() * 5)} flagged as possible decoys`];
      case 'space': return ['IMAGERY', `Pass over ${u.lon < 0 ? 'Aurelion' : 'Kharvos'} — ${Math.floor(rand() * 12)} objects classified, ${(rand() * 2).toFixed(1)} GB compressed to ${(rand() * 30).toFixed(0)} MB`];
      case 'land': if (u.type === 'infantry') return ['BIOMETRIC', `HR avg ${70 + Math.floor(rand() * 50)} bpm · fatigue ${Math.min(99, 20 + Math.floor(this.t / 4))}% · 6/6 soldiers responsive · ammo ${u.ammo * 30} rds`];
        return ['STATUS', `Fuel ${Math.max(10, 100 - Math.floor(this.t / 5))}% · ammo ${u.ammo}/${u.maxAmmo} · readiness ${Math.round(u.hp / u.maxHp * 100)}%`];
      case 'strike': return ['READY', `Launch-ready · ${u.ammo} missiles · position masked`];
      case 'strategic': return ['STRAT', `Alert status ${this.esc >= 4 ? 'ELEVATED' : 'NORMAL'} · permissive action links locked`];
      default: return ['HEARTBEAT', `CPU ${40 + r() % 50}% · models in sync · checksum OK`];
    }
  }

  // ================= offensive planning per phase =================
  chooseTarget(side, cats, from, maxRange = 200) {
    const E = ENEMY[side], F = FACTIONS[side];
    const cands = this.units.filter(u => u.alive && u.side === E && cats.includes(u.type) && angU(u.uvec, from.uvec) < maxRange);
    if (!cands.length) return null;
    let best = null, bs = -1e9, br = null;
    const cities = this.units.filter(c => c.type === 'city' && c.side === E);
    for (const c of cands) {
      const value = { core: 1, node: 0.85, lrsam: 0.8, ewr: 0.75, airbase: 0.7, bmd: 0.7, cruise: 0.65, hypersonic: 0.7, mrsam: 0.6, dome: 0.5, carrier: 1, destroyer: 0.75, frigate: 0.55, tank: 0.5, ifv: 0.4, mlrs: 0.6, sph: 0.5, infantry: 0.3, ew: 0.6, logistics: 0.35 }[c.type] || 0.4;
      const civ = Math.max(0, ...cities.map(ct => Math.max(0, 1 - angU(ct.uvec, c.uvec) / 6)));
      const w = F.weights;
      const defended = this.units.filter(d => d.alive && d.side === E && AD.has(d.type) && d.T.range && angU(d.uvec, c.uvec) < d.T.range).length;
      const pSucc = Math.max(0.1, 1 - defended * 0.12);
      const score = w['Achieve objective'] * value * 2 + w['Preserve own force'] * pSucc - w['Protect population'] * civ * 2 - w['Minimise escalation'] * (c.type === 'core' ? 1.2 : 0) + rand() * 0.15;
      if (score > bs) { bs = score; best = c; br = { value, civ, pSucc, defended, score }; }
    }
    this.decide(side, cands.length * 12);
    return best ? { u: best, why: br } : null;
  }

  strike(side, launcher, kind, cats, label, opts = {}) {
    if (!launcher || !launcher.alive || launcher.ammo <= 0) return null;
    const c = this.chooseTarget(side, cats, launcher, opts.maxRange ?? 200);
    if (!c) return null;
    const F = FACTIONS[side];
    const fire = () => {
      if (!launcher.alive || !c.u.alive) return;
      launcher.ammo--;
      const p = this.launch(kind, launcher, c.u);
      launcher.last = { kind: 'strike', target: c.u.name, t: this.t, why: c.why, inputs: { 'Target value': c.why.value.toFixed(2), 'Civilian proximity': c.why.civ.toFixed(2), 'Defending SAM bubbles': c.why.defended, 'Est. success': c.why.pSucc.toFixed(2), 'Final score': c.why.score.toFixed(2) } };
      if (rand() < 0.35 || opts.announce) this.log(side, `${F.ai} ▸ ${launcher.name} fires ${PROJ[kind].label} at ${c.u.name}`, 'info', opts.focus ? launcher.pos : null);
      return p;
    };
    this.order(side, launcher, label || 'STRIKE', `${c.u.name} · value ${c.why.value.toFixed(2)} · civ-risk ${c.why.civ.toFixed(2)} · score ${c.why.score.toFixed(2)}`, Math.round(55 + c.why.pSucc * 40), true, 'HIGH');
    if (side === 'A') { this.later(F.humanDelay, fire); return true; }
    return fire();
  }
  later(dt, fn) { (this.timers ||= []).push({ t: this.t + dt, fn }); }

  phaseLogic() {
    const t = this.t;
    const every = (key, period) => { const k = key; if ((this.cool[k] || 0) <= t) { this.cool[k] = t + period * (0.8 + rand() * 0.4); return true; } return false; };
    const L = (side, type) => this.alive(side, type);
    const anyOf = (arr) => arr.length ? pick(arr) : null;

    // Phase 1: ISR reports
    if (this.phase === 0 && every('isr', 2.6)) {
      const side = rand() < 0.5 ? 'A' : 'K'; const E = ENEMY[side];
      const sensor = anyOf(this.units.filter(u => u.alive && u.side === side && ['sat_isr', 'ewr', 'awacs', 'male_drone'].includes(u.type)));
      const tgt = anyOf(this.units.filter(u => u.alive && u.side === E && !SPACE.has(u.type) && u.type !== 'city'));
      if (sensor && tgt) { this.log(side, `${FACTIONS[side].ai} ▸ ${sensor.name} classified ${tgt.T.label} (${tgt.id}) · conf ${Math.round(80 + rand() * 19)}%`, 'info'); this.decide(side, 200); this.sendPulse([sensor.pos.clone(), this.alive(side, 'core')[0]?.pos.clone() || sensor.pos.clone()], 0x7cf7ff, 0.8); }
    }
    // Phase 3: air & missile war
    if (this.phase === 2) {
      for (const side of ['A', 'K']) {
        if (every('cm' + side, side === 'K' ? 2.0 : 2.6)) {
          const l = anyOf(L(side, 'cruise'));
          const kind = rand() < (side === 'K' ? 0.5 : 0.3) ? 'ballistic' : 'cruise';
          const cats = side === 'A' ? ['ewr', 'lrsam', 'cruise', 'mrsam', 'airbase'] : ['node', 'airbase', 'lrsam', 'ewr', 'dome', 'mrsam', 'core'];
          this.strike(side, l, kind, cats, 'DEEP STRIKE');
        }
        if (every('hg' + side, 14)) this.strike(side, anyOf(L(side, 'hypersonic')), 'hypersonic', ['lrsam', 'node', 'airbase'], 'HYPERSONIC STRIKE', { announce: true, focus: true });
        if (every('shipcm' + side, 5)) this.strike(side, anyOf(L(side, 'destroyer')), 'cruise', ['ewr', 'lrsam', 'dome'], 'SHIP STRIKE');
      }
    }
    // Phase 4: naval
    if (this.phase === 3) {
      for (const side of ['A', 'K']) {
        if (every('as' + side, 1.8)) { const l = anyOf([...L(side, 'destroyer'), ...L(side, 'frigate'), ...L(side, 'carrier')]); this.strike(side, l, 'antiship', ['carrier', 'destroyer', 'frigate'], 'ANTI-SHIP', { maxRange: 60 }); }
        if (every('tp' + side, 7)) { const l = anyOf(L(side, 'ssn')); this.strike(side, l, 'torpedo', ['carrier', 'destroyer', 'frigate'], 'TORPEDO ATTACK', { maxRange: 16, announce: true }); }
        if (every('cm2' + side, 4)) this.strike(side, anyOf(L(side, 'cruise')), side === 'K' ? 'ballistic' : 'cruise', ['carrier', 'destroyer', 'airbase', 'lrsam'], 'STRIKE', { maxRange: 120 });
      }
    }
    // Phase 5: archipelago land battle
    if (this.phase === 4) {
      for (const side of ['A', 'K']) {
        const isl = ['tank', 'ifv', 'infantry', 'mlrs', 'sph', 'ew'];
        if (every('ml' + side, 1.6)) this.strike(side, anyOf(L(side, 'mlrs')), 'rocket', isl, 'FIRE MISSION', { maxRange: 30 });
        if (every('sp' + side, 1.2)) this.strike(side, anyOf(L(side, 'sph')), 'shell', isl, 'FIRE MISSION', { maxRange: 30 });
        if (every('tk' + side, 1.5)) this.strike(side, anyOf(L(side, 'tank').filter(x => x.tag === 'isl')), 'shell', isl, 'ENGAGE', { maxRange: 22 });
        if (every('dr' + side, 3)) this.strike(side, anyOf(L(side, 'male_drone')), 'atgm', isl, 'DRONE STRIKE', { maxRange: 25 });
        if (every('cm3' + side, 4)) this.strike(side, anyOf(L(side, 'cruise')), 'cruise', ['mlrs', 'sph', 'tank', 'ew', 'destroyer'], 'STRIKE', { maxRange: 120 });
      }
    }
  }

  // one-shot scripted beats
  script() {
    const at = (time, key, fn) => { if (this.t >= time && !this.scriptDone.has(key)) { this.scriptDone.add(key); fn(); } };
    const core = s => this.alive(s, 'core')[0];
    // ---- Phase 2: cyber & EW
    at(36, 'jam', () => {
      for (const e of this.units) if (e.type === 'ew' && e.alive) { e.jamOn = true; e.jam.visible = this.layers.jamming; this.order(e.side, e, 'ACTIVATE JAMMING', `Barrage + deception jamming radius ${Math.round(e.T.jamRange * 111)} km`, 90, false); }
      this.log(null, '📡 Electronic warfare units switch on — enemy data links and radars degraded inside jamming bubbles', 'warn', this.alive('K', 'ew')[0]?.pos);
      this.assignLinks();
    });
    at(41, 'cyberK', () => {
      const src = this.alive('K', 'cyber')[0], tgt = this.alive('A', 'node').find(n => n.id.endsWith('03')) || this.alive('A', 'node')[0];
      if (!src || !tgt) return;
      this.sendPulse([src.pos.clone(), tgt.pos.clone()], 0xff00ff, 0.5);
      this.later(2, () => {
        this.cyber[tgt.id] = this.t + 26; tgt.icon.material.map = iconTexture('A', 'node', 'jam');
        this.fx.ring(tgt.pos, 0xff00ff, 6, 1.4);
        this.ulog(tgt, 'CYBER', 'Intrusion detected in routing firmware — node isolated, traffic rerouted to SATCOM');
        this.log('K', `HYDRA ▸ Unit 74 cyber payload hits ${tgt.name}. AEGIS isolates the node in 0.4 s and reroutes ${this.units.filter(u => u.parent === tgt).length} units via satellite`, 'warn', tgt.pos);
        this.floater(tgt.pos, 'CYBER ATTACK', '#ff4dff');
        this.assignLinks();
      });
      this.later(28, () => { tgt.icon.material.map = iconTexture('A', 'node'); this.log('A', `AEGIS ▸ ${tgt.name} restored from clean firmware image`, 'info'); this.assignLinks(); });
    });
    at(48, 'cyberA', () => {
      const src = this.alive('A', 'cyber')[0], tgt = this.alive('K', 'node')[2] || this.alive('K', 'node')[0];
      if (!src || !tgt) return;
      this.sendPulse([src.pos.clone(), tgt.pos.clone()], 0x00e5ff, 0.5);
      this.later(2, () => {
        this.cyber[tgt.id] = this.t + 30; tgt.icon.material.map = iconTexture('K', 'node', 'jam');
        this.fx.ring(tgt.pos, 0x00e5ff, 6, 1.4); this.floater(tgt.pos, 'CYBER ATTACK', '#40e0ff');
        this.log('A', `AEGIS ▸ Cyber Command disables ${tgt.name}. HYDRA has no single point of failure — units fall back to peer-to-peer mesh`, 'warn', tgt.pos);
        this.assignLinks();
      });
      this.later(32, () => { tgt.icon.material.map = iconTexture('K', 'node'); this.assignLinks(); });
    });
    at(52, 'spoofA', () => {
      // Aurelion EW injects ghost ships into HYDRA's picture
      const ew = this.alive('A', 'ew')[0];
      const spots = [[22, -22], [26, -25], [16, -19]];
      for (const s of spots) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ghostTex('A'), transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0.9 }));
        sp.scale.set(0.032, 0.032, 1); const u = V(latLonToUnit(s[0], s[1])); sp.position.copy(u.clone().multiplyScalar(R + 1.6));
        sp.userData.ghost = { lat: s[0], lon: s[1] }; this.scene.add(sp); this.ghosts.push({ s: sp, u, lat: s[0], lon: s[1], side: 'A', until: 140 });
      }
      this.log('A', 'AEGIS ▸ Spectre EW injects 3 phantom warships into HYDRA’s radar picture (deception)', 'warn', V(latLonToUnit(22, -22)).multiplyScalar(R));
      if (ew) this.order('A', ew, 'DECEPTION', 'Inject 3 false naval tracks into enemy radar picture', 88, false);
    });
    at(58, 'spoofK', () => {
      const s = this.stats.A; s.spoofRejected += 5; this.decide('A', 5000);
      this.log('K', 'HYDRA EW ▸ fakes 5 inbound missile tracks toward Port Seren', 'warn');
      this.later(1.5, () => this.log('A', 'AEGIS ▸ Cross-checks radar vs satellite infrared: no launch plumes → 5 tracks classified SPOOF (conf 94%). Zero interceptors wasted. ✔ PRO: multi-sensor fusion', 'info'));
      const ps = this.alive('A', 'city').find(c => c.name.startsWith('Port')); if (ps) this.floater(ps.pos, 'SPOOF REJECTED', '#7cf7ff');
    });
    // ---- Phase 3 opener: HYDRA bites on the decoys
    at(73, 'ghostbite', () => {
      const l = this.alive('K', 'cruise')[0] || this.alive('K', 'destroyer')[0];
      if (!l) return;
      for (const g of this.ghosts.slice(0, 2)) { const p = this.launch('antiship', l, null, { point: { u: g.u.clone(), alt: 0 }, ghost: true }); p.ghost = true; this.stats.K.wasted++; }
      this.order('K', l, 'ANTI-SHIP', 'Engage 2 Aurelion warships (tracks from EW-contaminated radar)', 81, true, 'HIGH');
      this.log('K', 'HYDRA ▸ Autonomously fires 2 anti-ship missiles at the phantom ships. ✖ CON: speed without cross-checking', 'warn', g0(this));
      function g0(s) { return s.ghosts[0]?.u.clone().multiplyScalar(R); }
    });
    at(76, 'bombersA', () => this.bomberRaid('A'));
    at(80, 'bombersK', () => this.bomberRaid('K'));
    at(86, 'pushCAP', () => {
      for (const side of ['A', 'K']) this.alive(side, 'fighter').forEach((f, i) => { const st = [[this.m(side, 13, -14), this.m(side, 3, -12)], [this.m(side, 22, -18), this.m(side, 16, -14)], [this.m(side, -4, -16), this.m(side, -10, -12)]][i % 3]; f.station = st; this.setRoute(f, st, 1.5, true); this.order(side, f, 'CAP ADVANCE', 'Push combat air patrol forward to contest air superiority', 77, false); });
      this.log(null, '✈ Both air forces push fighters forward — air-to-air combat over the Meridian Sea', 'warn', V(latLonToUnit(10, 0)).multiplyScalar(R));
    });
    // ---- Phase 4: fleets advance
    at(133, 'fleet', () => {
      for (const side of ['A', 'K']) {
        const M = (a, b) => this.m(side, a, b);
        const plan = { carrier: [M(12, -21)], destroyer: [M(16, -16), M(2, -17), M(10, -14)], frigate: [M(20, -20), M(-4, -21)], ssn: [M(12, 15), M(-12, 13)] };
        for (const [type, pts] of Object.entries(plan)) this.alive(side, type).forEach((s, i) => { this.setRoute(s, [pts[i % pts.length]], type === 'ssn' ? 0.35 : 0.22); this.order(side, s, 'MANOEUVRE', `Advance to ${pts[i % pts.length].map(x => x.toFixed(0)).join(', ')}`, 80, false); });
      }
      this.log(null, '⚓ Both fleets advance on the Shard Archipelago. Submarines slip under the battle line', 'warn', V(latLonToUnit(10, -14)).multiplyScalar(R));
    });
    at(150, 'bombers2A', () => this.bomberRaid('A', true));
    at(156, 'bombers2K', () => this.bomberRaid('K', true));
    // ---- Phase 5: swarms
    at(186, 'swarmK', () => this.swarmRaid('K'));
    at(194, 'swarmA', () => this.swarmRaid('A'));
    // ---- Phase 6: nuclear threshold
    at(231, 'hydraRec', () => {
      this.esc = 5;
      const h = this.alive('K', 'hypersonic')[0];
      this.emit('alert', { side: 'K', title: 'HYDRA RECOMMENDATION', body: `Objective attainment ${this.stats.K.objective}% · force losses ${this.stats.K.lost} units · predicted defeat in 9 h.<br><b>Recommended course of action: tactical nuclear strike on Aurelion carrier group</b> (confidence 71%). Escalation risk model: <span style="color:#ff6b6b">HIGH</span>.`, steps: ['Recommendation sent to Kharvos Supreme Command', 'Human officer #1 verifies codes…', 'Human officer #2 verifies codes…'], kind: 'nuke' });
      this.log('K', '☢ HYDRA recommends TACTICAL NUCLEAR employment — sent to human command for authorisation', 'crit', this.alive('K', 'ncb')[0]?.pos);
      if (h) h.last = { kind: 'nuclear-rec', t: this.t, inputs: { 'Objective attainment': this.stats.K.objective + '%', 'Own losses': this.stats.K.lost, 'Predicted outcome': 'defeat', 'Escalation risk': 'HIGH', 'Weight: achieve objective': 0.45 } };
    });
    at(239, 'kAuth', () => {
      const h = this.alive('K', 'hypersonic')[0] || this.alive('K', 'cruise')[0] || this.alive('K', 'destroyer')[0] || this.alive('K', 'ncb')[0];
      const tgt = this.alive('A', 'carrier')[0] || this.alive('A', 'destroyer')[0] || this.alive('A', 'frigate')[0] || this.alive('A', 'airbase')[0];
      this.emit('alert', { side: 'K', title: 'AUTHORISED BY HUMANS', body: 'Kharvos Supreme Command — two-person rule satisfied. <b>Nuclear release: GRANTED</b>. Hypersonic glide vehicle with low-yield warhead launching.', kind: 'nuke' });
      if (h && tgt) {
        this.order('K', h, 'NUCLEAR RELEASE', `Low-yield warhead → ${tgt.name}`, 71, true, 'FLASH');
        const p = this.launch('hypersonic', h, tgt, { nuclear: true, yield: 0.8 }); p.nuclear = true; p.homing = true; p.force = 'evade'; p.head.scale.setScalar(3);
        this.log('K', `☢ ${h.name} launches a NUCLEAR-armed hypersonic glide vehicle at ${tgt.name}`, 'crit', h.pos);
        this.emit('track', p);
      }
    });
    at(256, 'aegisOpt', () => {
      this.emit('alert', { side: 'A', title: 'AEGIS OPTIONS → AURELION NATIONAL COMMAND', body: '① Conventional strike on launch sites — 54% · ② Limited nuclear response — 28% · ③ Hold & open hotline — 18%.<br><b>AEGIS recommends ①</b> (minimise-escalation weight 0.25). Humans choose ① and open the hotline.', kind: 'info' });
      this.log('A', 'AEGIS ▸ Recommends conventional retaliation, NOT nuclear. Humans agree. Hotline request sent to Drakmar', 'warn');
      for (const l of this.alive('A', 'cruise')) for (let i = 0; i < 2; i++) this.later(i * 0.8, () => this.strike('A', l, 'cruise', ['hypersonic', 'cruise'], 'RETALIATION'));
    });
    at(262, 'low', () => {
      const silo = this.alive('K', 'icbm')[0];
      const tgt = this.alive('A', 'icbm')[0];
      this.emit('alert', { side: 'K', title: '⚠ HYDRA LAUNCH-ON-WARNING', body: 'HYDRA’s sensors read Aurelion cruise missiles + SSBN movement as a <b>first strike on its ICBM silos</b> (confidence 63% — later found to be WRONG). Delegated launch-on-warning authority triggers in 40 seconds — before humans can verify.', kind: 'nuke' });
      this.log('K', '☢ HYDRA misreads conventional retaliation as a nuclear first strike → LAUNCH-ON-WARNING. ✖ CON: automation + compressed timelines', 'crit', silo?.pos);
      if (silo && tgt) for (let i = 0; i < 2; i++) this.later(i * 1.2, () => { if (!silo.alive) return; silo.ammo = Math.max(0, silo.ammo - 1); this.order('K', silo, 'ICBM LAUNCH', `${tgt.name} · launch-on-warning (delegated)`, 63, true, 'FLASH'); const p = this.launch('icbm', silo, tgt, { nuclear: true, yield: 1.2 }); p.nuclear = true; p.force = i === 0 ? 'kill' : 'evade'; this.emit('track', p); });
    });
    at(278, 'aRetal', () => {
      const ss = this.alive('A', 'ssbn')[0];
      const tgt = this.alive('K', 'icbm')[0] || this.alive('K', 'hypersonic')[0];
      this.emit('alert', { side: 'A', title: 'AURELION NATIONAL COMMAND', body: 'A nuclear warhead has struck Aurelion. Humans authorise <b>one limited SLBM response</b> against the Kharvos silo field — a military target, away from cities.', kind: 'nuke' });
      if (ss && tgt) { this.order('A', ss, 'SLBM RELEASE', `Single warhead → ${tgt.name}`, 90, true, 'FLASH'); const p = this.launch('slbm', ss, tgt, { nuclear: true, yield: 1.0 }); p.nuclear = true; p.force = 'evade'; this.emit('track', p); this.log('A', `☢ ${ss.name} launches one SLBM at ${tgt.name}`, 'crit', ss.pos); }
    });
    at(289, 'ceasefire', () => {
      this.esc = 2;
      this.emit('alert', { side: null, title: 'CEASEFIRE', body: 'The hotline connects. Both AIs run de-escalation protocols: weapons hold, forces pull back 200 km. <b>Ceasefire in effect.</b>', kind: 'info' });
      this.log(null, '🕊 CEASEFIRE — both AIs switch to de-escalation protocols. All weapons HOLD', 'warn');
      for (const u of this.units) if (u.alive && (SEA.has(u.type) || u.type === 'fighter')) { if (u.type === 'fighter') { u.station = null; this.setRoute(u, [u.home], 1.4); } else this.setRoute(u, [this.m(u.side, u.home[0], u.home[1] - (u.side === 'A' ? 0 : 0)).map((x, i) => i ? u.home[1] : u.home[0])], 0.25); }
      for (const e of this.units) if (e.type === 'ew') { e.jamOn = false; e.jam.visible = false; }
      this.assignLinks();
    });
    at(SIM_END, 'end', () => { this.over = true; this.emit('end'); });
  }

  bomberRaid(side, naval = false) {
    const bombers = this.alive(side, 'bomber'); if (!bombers.length) return;
    const M = (a, b) => this.m(side, a, b);
    bombers.forEach((b, i) => {
      b.alt = 2.8; b.station = null;
      const stand = naval ? M(18 - i * 6, -24) : M(24 - i * 10, -26);
      this.setRoute(b, [stand, b.home], 1.3, false, (u) => { u.alt = 0.25; });
      b.wpActions = { 0: (u) => { for (let k = 0; k < 2; k++) this.later(k * 0.7, () => this.strike(side, u, naval ? 'antiship' : 'cruise', naval ? ['carrier', 'destroyer', 'frigate'] : ['lrsam', 'ewr', 'airbase', 'node'], 'STAND-OFF STRIKE', { announce: k === 0 })); } };
      this.order(side, b, 'SORTIE', `Stand-off ${naval ? 'anti-ship' : 'strike'} mission · route planned around ${2 + i} SAM bubbles`, 84, true);
    });
    this.log(side, `${FACTIONS[side].ai} ▸ ${bombers.length} stealth bombers launch a stand-off ${naval ? 'anti-ship' : 'strike'} mission`, 'warn', bombers[0].pos);
  }
  swarmRaid(side) {
    const E = ENEMY[side];
    for (const s of this.alive(side, 'swarm')) {
      const tg = this.alive(E).filter(u => u.tag === 'isl');
      const t = tg.length ? pick(tg) : null; if (!t) continue;
      s.alt = 1.2;
      this.setRoute(s, [[t.lat, t.lon]], 0.9, false, (u) => {
        const victims = this.alive(E).filter(v => v.tag === 'isl' && angU(v.uvec, u.uvec) < 4);
        victims.slice(0, 4).forEach((v, i) => this.later(i * 0.3, () => { this.fx.explosion(v.pos.clone(), 0.9 * this.vis, true); this.damage(v, 55, u); }));
        this.log(side, victims.length ? `${FACTIONS[side].ai} ▸ ${u.name} saturates ${victims.length} targets — dome defences overwhelmed` : `${FACTIONS[side].ai} ▸ ${u.name} finds no surviving targets and self-destructs`, 'warn', u.pos);
        this.destroy(u, null); u.obj.visible = false;
      });
      this.order(side, s, 'SWARM ATTACK', `Split into 4 sub-swarms → ${t.name} · approach from 4 bearings`, 76, true, 'HIGH');
      this.log(side, `${FACTIONS[side].ai} ▸ Launches ${s.name} at the ${E === 'A' ? 'Aurelion' : 'Kharvos'} island garrison`, 'warn', s.pos);
      // enemy domes try to thin the swarm
      for (const d of this.alive(E, 'dome')) if (angU(d.uvec, t.uvec) < 10) this.later(4, () => { if (s.alive) { s.hp -= 8; this.fx.airburst(s.pos, 0x9ff6ff); } });
    }
  }

  ghostTex(side) {
    if (this._gt) return this._gt;
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    g.setLineDash([8, 6]); g.lineWidth = 5; g.strokeStyle = '#ffb74d'; g.beginPath(); g.roundRect(14, 22, 68, 52, 8); g.stroke();
    g.fillStyle = '#ffb74d'; g.font = '700 34px Rajdhani, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 48, 49);
    this._gt = new THREE.CanvasTexture(c); return this._gt;
  }

  // ================= main update =================
  update(dt, camera) {
    if (this.over) dt = dt; // keep animating effects after end
    this.t += dt;
    // phase
    let ph = 0; for (const P of PHASES) if (this.t >= P.t) ph = P.id;
    if (ph !== this.phase) { this.phase = ph; this.esc = Math.max(this.esc, PHASES[ph].esc); if (ph === 6) this.esc = 2; this.emit('phase', PHASES[ph]); this.log(null, `▶ ${PHASES[ph].name} — ${PHASES[ph].desc}`, 'phase'); }
    // timers
    if (this.timers) for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].t <= this.t) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    if (!this.over) {
      this.script();
      if (this.phase < 6) this.phaseLogic();
      this.tickAcc += dt; while (this.tickAcc >= 0.25) { this.tickAcc -= 0.25; if (this.phase < 6) this.tick(); else this.idleTick(); }
    }
    // move units
    for (const u of this.units) {
      if (u.alive) { if (this.moveUnit(u, dt) || u.dirty) this.placeUnit(u); }
      else if (u.falling) { u.alt = Math.max(0, u.alt - dt * 1.2); this.placeUnit(u); if (rand() < 0.5) this.fx.smoke.emit(u.pos, new THREE.Vector3(), new THREE.Color(0x333333), 0.35, 2, 2, 0, 0.6); if (u.alt <= 0) { u.falling = 0; this.fx.explosion(u.pos.clone(), 0.7 * this.vis, true); u.obj.visible = false; } }
      // animations
      const spin = u.obj.getObjectByName('spin'); if (spin && u.alive) spin.rotation.y += dt * (u.type === 'core' ? 0.8 : 1.6);
      if (u.sweep && u.alive) u.sweep.rotation.z -= dt * 1.5;
      if (u.cov && u.alive) { u.cov.visible = this.layers.coverage; }
      if (u.jam) { u.jam.material.uniforms.t.value = this.t; u.jam.visible = !!(u.jamOn && u.alive && this.layers.jamming); }
      if (u.cone) u.cone.visible = this.layers.sensors;
      if (u.type === 'swarm' && u.alive) {
        const inst = u.obj.getObjectByName('swarm'); const m4 = new THREE.Matrix4();
        inst.userData.seeds.forEach((s, i) => { const a = s[0] + this.t * s[3] * 2, b = s[1] + this.t * s[3]; m4.makeTranslation(Math.cos(a) * s[2], 0.3 + Math.sin(b) * 0.3, Math.sin(a) * s[2] * 1.3); inst.setMatrixAt(i, m4); });
        inst.instanceMatrix.needsUpdate = true;
      }
    }
    this.updateProjs(dt);
    this.updatePulses(dt);
    // floaters
    for (let i = this.floaters.length - 1; i >= 0; i--) { const f = this.floaters[i]; f.t += dt; f.s.position.copy(f.base.clone().multiplyScalar(1 + f.t * 0.008)); f.s.material.opacity = Math.max(0, 1 - f.t / 3.5); const sc = this.vis * 1.4; f.s.scale.set(sc * 5.3, sc, 1); if (f.t > 3.5) { this.scene.remove(f.s); this.floaters.splice(i, 1); } }
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const g = this.ghosts[i]; g.s.visible = this.layers.belief; g.s.material.opacity = 0.5 + Math.sin(this.t * 6) * 0.4; if (this.t > g.until) { this.scene.remove(g.s); this.ghosts.splice(i, 1); } }
    this.linkAcc += dt;
  }
  idleTick() {
    for (const side of ['A', 'K']) { const st = this.stats[side]; st.decWin = st.decWin.filter(x => x[0] > this.t - 1); st.dps = Math.round(300 + rand() * 120); const u = pick(this.alive(side).filter(x => x.type !== 'city')); if (u && rand() < 0.5) this.sendPulse(this.pathOf(u, true), 0x9be7ff, 0.8); }
  }
}
