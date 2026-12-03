import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { R, latLonToUnit, unitToLatLon } from './terrain.js';
import { buildWorld } from './world.js';
import { FX } from './fx.js';
import { Sim, lp } from './sim.js';
import { UI } from './ui.js';
import { iconTexture } from './units.js';
import { THEATRES, NATIONS, SIM_END } from './data.js';

const D2R = Math.PI / 180;
const AUTOPLAY_SECONDS = 30;
const clamp = THREE.MathUtils.clamp;

// ======================================================================
// GlobeCam — map-style camera: drag pans the ground under your finger,
// wheel/pinch zooms smoothly, right-drag / two fingers rotate & tilt.
// Everything is driven by (lat, lon, height, heading, tilt) with easing,
// so motion is always even and never flips over the poles.
// ======================================================================
class GlobeCam {
  constructor(camera, dom) {
    this.camera = camera; this.dom = dom;
    this.cur = { lat: 25, lon: 50, h: 230, hd: 0, tilt: 0 };
    this.tgt = { ...this.cur };
    this.vel = { lat: 0, lon: 0 };
    this.follow = null; this.tiltOffset = 0; this.ease = 8;
    this.pointers = new Map(); this.onUser = null;
    const el = dom;
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.up(e));
    el.addEventListener('wheel', e => { e.preventDefault(); this.user(); this.tgt.h = clamp(this.tgt.h * Math.exp(e.deltaY * 0.0011), 0.35, 420); }, { passive: false });
  }
  user() { this.ease = 14; if (this.onUser) this.onUser(); }
  degPerPx() { const h = this.cur.h; const units = 2 * h * Math.tan(this.camera.fov * D2R / 2) / this.dom.clientHeight; return units / R / D2R * (1 + Math.sin(this.cur.tilt * D2R) * 0.6); }
  down(e) {
    this.dom.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sx: e.clientX, sy: e.clientY });
    this.vel.lat = this.vel.lon = 0;
    if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2 }; }
  }
  move(e) {
    const p = this.pointers.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 4) { this.user(); if (this.follow) this.unfollow(); }
    if (this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
      if (this.pinch) {
        this.tgt.h = clamp(this.tgt.h * this.pinch.d / Math.max(d, 1), 0.35, 420);
        let da = ang - this.pinch.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        this.tgt.hd -= da / D2R;
        this.tiltOffset = clamp(this.tiltOffset + (my - this.pinch.my) * 0.25, -40, 40);
      }
      this.pinch = { d, ang, my }; return;
    }
    if (p.b === 2 || e.ctrlKey || e.shiftKey) { this.tgt.hd += dx * 0.25; this.tiltOffset = clamp(this.tiltOffset - dy * 0.25, -40, 40); return; }
    this.pan(dx, dy, true);
  }
  pan(dx, dy, record) {
    const k = this.degPerPx(), hd = this.tgt.hd * D2R;
    const df = dy * k, dr = -dx * k;
    const dN = df * Math.cos(hd) - dr * Math.sin(hd), dE = df * Math.sin(hd) + dr * Math.cos(hd);
    this.tgt.lat = clamp(this.tgt.lat + dN, -82, 82);
    this.tgt.lon += dE / Math.max(0.2, Math.cos(this.tgt.lat * D2R));
    if (record) { this.vel.lat = dN * 30; this.vel.lon = dE / Math.max(0.2, Math.cos(this.tgt.lat * D2R)) * 30; }
  }
  up(e) { this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = null; }
  setFollow(u) { this.follow = u; if (u) { const [la, lo] = unitToLatLon(u.pos.x, u.pos.y, u.pos.z); this.tgt.lat = la; this.tgt.lon = lo; } }
  unfollow() { if (!this.follow) return; this.follow = null; }
  flyTo(lat, lon, h, hd = null, ease = 2.2) { this.tgt.lat = lat; this.tgt.lon = this.cur.lon + (((lon - this.cur.lon) % 360) + 540) % 360 - 180; this.tgt.h = h; if (hd !== null) this.tgt.hd = this.cur.hd + ((((hd - this.cur.hd) % 360) + 540) % 360 - 180); this.ease = ease; }
  northUp() { this.tgt.hd = Math.round(this.cur.hd / 360) * 360; this.tiltOffset = 0; this.ease = 4; }
  autoTilt(h) { return 58 * (1 - THREE.MathUtils.smoothstep(h, 2, 70)); }
  update(dt) {
    if (this.pointers.size === 0 && (Math.abs(this.vel.lat) + Math.abs(this.vel.lon)) > 1e-4) {
      this.tgt.lat = clamp(this.tgt.lat + this.vel.lat * dt, -82, 82); this.tgt.lon += this.vel.lon * dt;
      const d = Math.exp(-dt * 4); this.vel.lat *= d; this.vel.lon *= d;
    }
    if (this.follow) { const [la, lo] = unitToLatLon(this.follow.pos.x, this.follow.pos.y, this.follow.pos.z); this.tgt.lat = la; this.tgt.lon = this.cur.lon + (((lo - this.cur.lon) % 360) + 540) % 360 - 180; }
    this.tgt.tilt = clamp(this.autoTilt(this.tgt.h) + this.tiltOffset, 0, 72);
    const k = 1 - Math.exp(-dt * this.ease);
    for (const key of ['lat', 'lon', 'hd', 'tilt']) this.cur[key] += (this.tgt[key] - this.cur[key]) * k;
    this.cur.h *= Math.pow(this.tgt.h / this.cur.h, k);
    this.ease += (8 - this.ease) * Math.min(1, dt * 0.5);
    // build camera
    const c = this.cur, u = latLonToUnit(c.lat, c.lon), n = new THREE.Vector3(u[0], u[1], u[2]);
    const north = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
    const east = new THREE.Vector3().crossVectors(north, n);
    const hd = c.hd * D2R, fwd = north.clone().multiplyScalar(Math.cos(hd)).addScaledVector(east, Math.sin(hd));
    const surf = this.follow ? this.follow.pos.length() : R;
    const P = n.clone().multiplyScalar(surf);
    const t = c.tilt * D2R;
    const pos = P.clone().addScaledVector(n, c.h * Math.cos(t)).addScaledVector(fwd, -c.h * Math.sin(t));
    if (pos.length() < R + 0.15) pos.setLength(R + 0.15);
    this.camera.position.copy(pos);
    this.camera.up.copy(fwd).multiplyScalar(Math.cos(t)).addScaledVector(n, Math.sin(t)).normalize();
    this.camera.lookAt(P);
    this.target = P;
  }
}

export async function start(progress) {
  const stage = document.getElementById('stage');
  const mobile = matchMedia('(max-width: 768px)').matches || navigator.maxTouchPoints > 1;
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x01030a);
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.02, 6000);
  const sun = new THREE.DirectionalLight(0xfff3e0, 2.4); scene.add(sun);
  scene.add(new THREE.AmbientLight(0x8aa0c0, 0.7));
  scene.add(new THREE.HemisphereLight(0x9fd3ff, 0x101820, 0.6));

  const world = await buildWorld(scene, (l, p) => progress(l, p), renderer);
  progress('Deploying forces & booting national AI models…', 0.92);
  await new Promise(r => setTimeout(r, 0));
  const fx = new FX(scene, camera);
  const sim = new Sim(scene, fx); sim.reset();

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.45, 0.78));
  composer.addPass(new OutputPass());

  const gc = new GlobeCam(camera, renderer.domElement);
  const state = { speed: SIM_END / AUTOPLAY_SECONDS, started: false, auto: true, userControl: false, selected: null, focus: null, focusT: -99, focusPri: 0, focusTh: null, theatre: 'ALL', tour: { shot: null, n: 0, t: 0 }, endT: 0 };
  const cap = document.getElementById('tourCap');
  gc.onUser = () => { if (!state.started) return; if (state.auto) { state.auto = false; document.getElementById('btnAuto').classList.remove('active'); } state.userControl = true; state.tour.shot = null; cap.classList.remove('show'); };
  let linkDirty = true; const iconCache = {};

  const api = {
    toggleAuto: () => { state.auto = !state.auto; if (state.auto) { state.tour.shot = null; gc.unfollow(); if (sim.over) api.restart(); } else cap.classList.remove('show'); return state.auto; },
    northUp: () => gc.northUp(),
    restart: () => { sim.reset(); ui.reset(); state.focus = null; state.tour.shot = null; state.endT = 0; },
    remaining: () => Math.max(0, (SIM_END - sim.t) / state.speed),
    layersChanged: () => { linkDirty = true; world.bordersAll.visible = world.bordersWar.visible = sim.layers.borders; },
    selectUnit: (u) => ui.select(u),
    onSelect: (u) => { state.selected = u; linkDirty = true; if (u) { gc.flyTo(...unitToLatLon(u.pos.x, u.pos.y, u.pos.z), u.type === 'core' ? 9 : SPACE(u) ? 14 : 2.6, null, 2.5); gc.setFollow(u); } else gc.unfollow(); },
    onTheatre: (k) => { state.theatre = k; state.tour.shot = null; linkDirty = true; if (k !== 'ALL') { const T = THEATRES[k]; gc.unfollow(); gc.flyTo(T.center[0] - 3, T.center[1], T.dist - R, null, 2.2); } else gc.flyTo(28, 60, 230, null, 2); },
    focusTheatre: () => state.theatre !== 'ALL' ? state.theatre : (state.focusTh || 'EUR'),
    iconURL: (type, nat = 'USA') => { const k = type + nat; if (!iconCache[k]) iconCache[k] = iconTexture(nat, type).image.toDataURL(); return iconCache[k]; },
    onAlert: (a) => { if (state.auto && !state.selected && (state.theatre === 'ALL' || state.theatre === a.th)) { state.focusTh = a.th; const T = THEATRES[a.th]; state.tour.shot = { type: 'overview', k: a.th, dur: 4, label: a.title }; state.tour.t = 0; gc.flyTo(T.center[0] - 3, T.center[1], T.dist - R, 0, 2.2); } },
  };
  const SPACE = (u) => u.type.startsWith('sat');
  const ui = new UI(sim, api);
  window.__war = { sim, state, ui, camera, gc };

  sim.on('focus', (pos, pri, th) => {
    if (state.theatre !== 'ALL' && th && th !== state.theatre) return;
    if (!state.focus || pri >= state.focusPri || sim.t - state.focusT > 5) { state.focus = pos.clone(); state.focusPri = pri; state.focusT = sim.t; state.focusTh = th; }
  });

  // ---------- picking ----------
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 8 || dt > 600) return;
    gc.onUser();
    const u = pickAt(e.clientX, e.clientY); if (u) ui.select(u);
  });
  const tip = document.getElementById('tip');
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) { tip.style.display = 'none'; return; }
    const u = pickAt(e.clientX, e.clientY);
    if (u) { tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px'; tip.innerHTML = `<b>${u.name}</b><br><span style="color:${u.N.color}">${u.N.name}</span> · ${u.T.label}${u.alive ? '' : ' · <span style="color:#ff6b6b">destroyed</span>'}`; renderer.domElement.style.cursor = 'pointer'; }
    else { tip.style.display = 'none'; renderer.domElement.style.cursor = 'grab'; }
  });
  function pickAt(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    let hits = ray.intersectObjects(sim.units.filter(u => u.icon.visible).map(u => u.icon), false);
    if (!hits.length) hits = ray.intersectObjects(sim.units.filter(u => u.obj.visible).map(u => u.obj), true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.unit) o = o.parent; if (o) return o.userData.unit; }
    return null;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    const sc = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
    fx.add.mat.uniforms.scale.value = sc; fx.smoke.mat.uniforms.scale.value = sc;
  }
  addEventListener('resize', resize); resize();

  // ---------- cinematic auto-tour ----------
  const thKeys = Object.keys(THEATRES);
  const llOf = (v) => unitToLatLon(v.x, v.y, v.z);
  function pickChase(k) {
    const recent = sim.projs.filter(p => p.alive && p.th === k && !p.K.interceptor && p.mesh && sim.t - p.t0 < 1 && (p.t0 + p.dur - sim.t) > 1.5);
    if (recent.length && Math.random() < 0.5) { const p = recent[Math.floor(Math.random() * recent.length)]; return { proj: p, label: `${p.label} · ${p.launcher.N.name}`, color: p.launcher.N.color }; }
    const pools = [
      sim.units.filter(u => u.alive && u.th === k && u.type === 'core'),
      sim.units.filter(u => u.alive && u.th === k && (u.type === 'bomber' || u.type === 'fighter') && u.route),
      sim.units.filter(u => u.alive && u.th === k && (u.type === 'carrier' || u.type === 'amphib')),
      sim.units.filter(u => u.alive && u.th === k && ['lrsam', 'helo', 'awacs', 'tank', 'mlrs'].includes(u.type)),
    ].filter(p => p.length);
    if (!pools.length) return null;
    const pool = pools[Math.floor(Math.random() * pools.length)];
    const u = pool[Math.floor(Math.random() * pool.length)];
    return { unit: u, label: u.type === 'core' ? `${u.N.name} AI model · ${u.N.ai} — commanding its forces` : `${u.name} · ${u.N.name} · ${u.N.ai}`, color: u.N.color };
  }
  function newShot() {
    const T = state.tour; T.n++;
    const k = state.theatre !== 'ALL' ? state.theatre : thKeys[Math.floor(T.n / 3) % 4];
    state.focusTh = k; linkDirty = true;
    const hot = state.focus && sim.t - state.focusT < 3 && state.focusPri >= 3 && state.focusTh === k;
    if (hot) { const ev = [...sim.feed].reverse().find(e => e.th === k && (e.level === 'crit' || e.level === 'warn')); return { type: 'event', pos: state.focus.clone(), dur: 3.5, k, label: ev ? ev.text.slice(0, 90) : THEATRES[k].name, color: ev && ev.nat ? NATIONS[ev.nat].color : '#ffb3c1' }; }
    if (T.n % 3 === 1) return { type: 'overview', k, dur: 4, label: `${THEATRES[k].name} — AI models in command` };
    const c = pickChase(k);
    if (!c) return { type: 'overview', k, dur: 4, label: `${THEATRES[k].name}` };
    return { type: 'chase', ...c, k, dur: c.proj ? 3 : 4, hd: Math.random() * 360 };
  }
  function tour(dt) {
    const T = state.tour;
    if (!T.shot || T.t > T.shot.dur || (T.shot.proj && !T.shot.proj.alive && T.t > 1) || (T.shot.unit && !T.shot.unit.alive && T.t > 1.5)) {
      T.shot = newShot(); T.t = 0;
      cap.innerHTML = `<span class="rec"></span>AUTOPLAY · <b style="color:${T.shot.color || '#7cf7ff'}">${T.shot.label}</b>`; cap.classList.add('show');
      const sh = T.shot; gc.follow = null;
      if (sh.type === 'overview') { const C = THEATRES[sh.k]; gc.flyTo(C.center[0] - 3, C.center[1], C.dist - R, 0, 2.2); }
      else if (sh.type === 'event') { const [la, lo] = llOf(sh.pos); gc.flyTo(la, lo, 14, null, 2.5); }
      else if (sh.unit) { const [la, lo] = llOf(sh.unit.pos); gc.flyTo(la, lo, sh.unit.type === 'core' ? 10 : ['carrier', 'amphib'].includes(sh.unit.type) ? 3.2 : 2.2, sh.hd, 2.4); gc.follow = sh.unit; }
      else if (sh.proj) { const [la, lo] = llOf(sh.proj.pos); gc.flyTo(la, lo, 3.5, null, 3); }
    }
    T.t += dt;
    const sh = T.shot;
    if (sh.proj && sh.proj.alive) { const [la, lo] = llOf(sh.proj.pos); gc.tgt.lat = la; gc.tgt.lon = gc.cur.lon + (((lo - gc.cur.lon) % 360) + 540) % 360 - 180; }
    if (sh.type === 'chase') gc.tgt.hd += dt * 6;
  }

  // ---------- loop ----------
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let linkAcc = 0, hudAcc = 0, wall = 0;
  gc.cur = { lat: 25, lon: 30, h: 220, hd: 0, tilt: 0 }; gc.tgt = { ...gc.cur };
  function frame() {
    requestAnimationFrame(frame);
    const raw = clock.getDelta(); const rdt = Math.min(0.05, raw); wall += rdt; const realDt = Math.min(0.1, raw);
    const dt = !state.started ? 0 : rdt * state.speed;
    const camLen = camera.position.length();
    sim.vis = clamp((camLen - R) / 45, 0.3, 2.6);
    if (dt > 0) { const steps = Math.ceil(dt / 0.05); for (let i = 0; i < steps; i++) sim.update(dt / steps); } else sim.update(0);
    fx.update(rdt * Math.min(state.speed, 2.5));
    world.clouds.rotation.y += rdt * 0.003;
    world.earthMat.uniforms.time.value = wall;
    for (const l of world.lines) if (l.material.uniforms) l.material.uniforms.t.value = wall;
    if (sim.linkMat) sim.linkMat.uniforms.time.value = wall;

    if (!state.started) { gc.tgt.lon += realDt * 4; gc.tgt.lat = 25; gc.tgt.h = 230; }
    else if (state.auto && !state.selected) tour(realDt);
    if (sim.over) { state.endT += realDt; if (state.auto && state.endT > 5) api.restart(); }
    gc.update(realDt);

    camDir.copy(camera.position).normalize();
    const sd = camDir.clone().applyAxisAngle(Y, 0.9).addScaledVector(Y, 0.35).normalize();
    world.sunDir.copy(sd); sun.position.copy(sd).multiplyScalar(500);

    const zf = clamp((camLen - R) / 11, 1, 3.2);
    for (const u of sim.units) {
      tmp.copy(camera.position).sub(u.pos);
      const facing = tmp.dot(u.uvec) > -0.2 || u.alt > 10;
      const near = tmp.length();
      if (u.obj.userData.base) u.obj.scale.setScalar(u.obj.userData.base * (u.T.cat === 'c2' && u.type !== 'core' || ['city', 'airbase', 'icbm', 'ncb'].includes(u.type) ? Math.min(zf, 1.4) : zf));
      u.icon.visible = facing && sim.layers.labels && (u.alive || near < 60 || u === state.selected);
      let s = u.icon.userData.base * (near < 6 ? 0.6 : 1) * (u === state.selected ? 1.5 : 1) * (camLen > 230 ? 0.5 : camLen > 170 ? 0.7 : 0.85);
      u.obj.visible = facing && (near < 75 || u.type === 'core') && (u.alive || !u.falling);
      if (u.obj.visible && near < 40 && u !== state.selected) { s *= 0.55; u.icon.material.opacity = 0.7; } else u.icon.material.opacity = 1;
      u.icon.scale.set(s, s, 1);
      if (u.label) { u.label.visible = facing && u.alive && sim.layers.labels; u.label.position.copy(lp(u)).addScaledVector(u.uvec, 1.6 * u.obj.scale.x); const ls = camLen > 230 ? 0.75 : 1; u.label.scale.set(0.16 * ls, 0.04 * ls, 1); }
    }
    const hNear = clamp((camLen - R - 4) / 30, 0, 1);
    world.earthMat.uniforms.tintAmt.value = 0.2 * hNear;
    world.earthMat.uniforms.detail.value = 1 - clamp((camLen - R - 2) / 25, 0, 1);
    world.clouds.material.uniforms.op.value = 0.36 * clamp((camLen - R - 3) / 25, 0, 1);
    world.bordersWar.material.opacity = 0.25 + 0.7 * hNear; world.bordersAll.material.opacity = 0.12 + 0.14 * hNear;
    for (const u of sim.units) {
      if (u.cov) { u.cov.userData.shell.material.opacity = 0.035 * hNear; u.cov.children.forEach(c => { if (c !== u.cov.userData.shell) c.material.opacity = (c.material.wireframe ? 0.045 : 0.32) * (0.25 + 0.75 * hNear); }); }
      if (u.jam && u.jam.visible && camLen - R < 14) u.jam.visible = false;
    }
    if (sim.linkMat) sim.linkMat.uniforms.op.value = 0.55 + 0.45 * hNear;
    for (const l of world.labels.children) l.visible = l.userData.normal.dot(camDir) > 0.25 && sim.layers.labels && camLen - R > 14;
    for (const l of world.lines) if (l.isSprite) l.visible = l.userData.normal.dot(camDir) > 0.3;

    linkAcc += rdt;
    if (linkAcc > 0.4 || linkDirty) { linkAcc = 0; linkDirty = false; sim.rebuildLinks(state.selected, state.theatre !== 'ALL' ? state.theatre : (state.started ? state.focusTh : null)); }
    hudAcc += rdt; if (hudAcc > 0.25) { hudAcc = 0; if (state.started) ui.updateHUD(); }
    let sh = null;
    if (fx.shake > 0) { sh = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(fx.shake * 0.3); camera.position.add(sh); }
    composer.render();
    if (sh) camera.position.sub(sh);
  }
  frame();

  return {
    spectate() {
      state.started = true;
      document.getElementById('hud').classList.add('show');
      ui.updateHUD();
    },
  };
}
