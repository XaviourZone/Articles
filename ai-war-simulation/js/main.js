import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { R, latLonToUnit } from './terrain.js';
import { buildWorld } from './world.js';
import { FX } from './fx.js';
import { Sim } from './sim.js';
import { UI } from './ui.js';
import { iconTexture } from './units.js';
import { THEATRES, NATIONS, SIM_END, PROJ } from './data.js';

export async function start(progress) {
  const stage = document.getElementById('stage');
  const mobile = matchMedia('(max-width: 768px)').matches || navigator.maxTouchPoints > 1;
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance', logarithmicDepthBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x01030a);
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.02, 6000);
  camera.position.set(0, 80, 320);

  const sun = new THREE.DirectionalLight(0xfff3e0, 2.4); scene.add(sun);
  scene.add(new THREE.AmbientLight(0x8aa0c0, 0.7));
  scene.add(new THREE.HemisphereLight(0x9fd3ff, 0x101820, 0.6));

  const world = await buildWorld(scene, (l, p) => progress(l, p), renderer);
  progress('Deploying forces & booting national AI networks…', 0.92);
  await new Promise(r => setTimeout(r, 0));

  const fx = new FX(scene, camera);
  const sim = new Sim(scene, fx);
  sim.reset();

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.45, 0.78));
  composer.addPass(new OutputPass());

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.minDistance = 101.5; controls.maxDistance = 520;
  controls.rotateSpeed = 0.45; controls.zoomSpeed = 0.9; controls.enablePan = false;

  const state = { speed: SIM_END / 60, dur: 60, tour: { shot: null, n: 0 }, paused: true, auto: true, manualUntil: 0, follow: true, selected: null, focus: null, focusT: -99, focusPri: 0, focusTh: null, started: false, angle: 0, theatre: 'ALL', cycleT: 0, cycleIdx: 0 };
  let linkDirty = true;
  const iconCache = {};

  const api = {
    setSpeed: (secs) => { state.dur = secs; state.speed = SIM_END / secs; if (state.paused) { state.paused = false; document.getElementById('btnPause').innerHTML = '❚❚'; } },
    remaining: () => Math.max(0, (SIM_END - sim.t) / state.speed),
    togglePause: () => (state.paused = !state.paused),
    toggleAuto: () => { state.auto = !state.auto; state.manualUntil = 0; return state.auto; },
    toggleFollow: () => { state.follow = !state.follow; if (!state.follow) releaseTarget(); return state.follow; },
    restart: () => { sim.reset(); ui.reset(); state.paused = false; state.focus = null; },
    layersChanged: () => { linkDirty = true; world.bordersAll.visible = world.bordersWar.visible = sim.layers.borders; },
    selectUnit: (u) => ui.select(u),
    onSelect: (u) => { state.selected = u; linkDirty = true; if (u) { state.follow = true; flyToUnit(u); } else releaseTarget(); },
    onTheatre: (k, fly) => { state.theatre = k; state.tour.shot = null; if (k !== 'ALL' && fly) { state.manualUntil = performance.now() + 5000; flyToTheatre(k); } },
    focusTheatre: () => state.theatre !== 'ALL' ? state.theatre : (state.focusTh || Object.keys(THEATRES)[state.cycleIdx % 4]),
    iconURL: (type, nat = 'USA') => { const k = type + nat; if (!iconCache[k]) iconCache[k] = iconTexture(nat, type).image.toDataURL(); return iconCache[k]; },
    onAlert: (a) => { if (!state.selected && (state.theatre === 'ALL' || state.theatre === a.th)) { state.focusTh = a.th; flyToTheatre(a.th, 1.8); state.manualUntil = performance.now() + 7000; } },
  };
  const ui = new UI(sim, api);
  window.__war = { sim, state, ui, camera, controls };

  sim.on('focus', (pos, pri, th) => {
    if (state.theatre !== 'ALL' && th && th !== state.theatre) return;
    if (!state.focus || pri >= state.focusPri || sim.t - state.focusT > 6) { state.focus = pos.clone(); state.focusPri = pri; state.focusT = sim.t; state.focusTh = th; }
  });

  // ---- camera helpers ----
  let fly = null;
  const camPosFor = (lat, lon, dist) => { const u = latLonToUnit(lat - dist / 30, lon); return new THREE.Vector3(u[0], u[1], u[2]).multiplyScalar(dist); };
  function flyToTheatre(k, dur = 2.2) {
    const T = THEATRES[k]; controls.minDistance = 101.5;
    fly = { t: 0, dur, camStart: camera.position.clone(), tgtStart: controls.target.clone(), camEnd: camPosFor(T.center[0], T.center[1], T.dist), tgtEnd: new THREE.Vector3(), unit: null };
  }
  function flyToUnit(u) {
    const n = u.uvec.clone();
    const dist = u.type === 'core' || u.type === 'city' ? 8 : u.type.startsWith('sat') ? 10 : 5;
    const side = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const north = new THREE.Vector3(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize();
    const camEnd = u.pos.clone().addScaledVector(n, dist * 0.8).addScaledVector(side, dist * 0.3).addScaledVector(north, -dist * 0.7);
    fly = { t: 0, dur: 1.8, camStart: camera.position.clone(), tgtStart: controls.target.clone(), camEnd, unit: u };
    controls.minDistance = 0.6;
  }
  function releaseTarget() {
    if (controls.target.lengthSq() < 0.01) return;
    const dir = controls.target.clone().normalize();
    fly = { t: 0, dur: 1.4, camStart: camera.position.clone(), tgtStart: controls.target.clone(), camEnd: dir.multiplyScalar(Math.max(150, camera.position.length() + 30)), tgtEnd: new THREE.Vector3(), unit: null, release: true };
  }

  // ---- picking ----
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 8 || dt > 600) return;
    const u = pickAt(e.clientX, e.clientY); if (u) ui.select(u);
  });
  const tip = document.getElementById('tip');
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const u = pickAt(e.clientX, e.clientY);
    if (u) { tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px'; tip.innerHTML = `<b>${u.name}</b><br><span style="color:${u.N.color}">${u.N.name}</span> · ${u.T.label}${u.alive ? '' : ' · <span style="color:#ff6b6b">destroyed</span>'}`; renderer.domElement.style.cursor = 'pointer'; }
    else { tip.style.display = 'none'; renderer.domElement.style.cursor = ''; }
  });
  function pickAt(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    let hits = ray.intersectObjects(sim.units.filter(u => u.icon.visible).map(u => u.icon), false);
    if (!hits.length) hits = ray.intersectObjects(sim.units.filter(u => u.obj.visible).map(u => u.obj), true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.unit) o = o.parent; if (o) return o.userData.unit; }
    return null;
  }
  controls.addEventListener('start', () => { state.manualUntil = performance.now() + 9000; fly = null; state.tour.shot = null; cap.classList.remove('show'); });
  const cap = document.getElementById('tourCap');

  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    const sc = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
    fx.add.mat.uniforms.scale.value = sc; fx.smoke.mat.uniforms.scale.value = sc;
  }
  addEventListener('resize', resize); resize();

  // ---- loop ----
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let linkAcc = 0, hudAcc = 0, wall = 0;
  // ---------- cinematic auto-tour ----------
  const thKeys = Object.keys(THEATRES);
  function pickChase(k) {
    const recent = sim.projs.filter(p => p.alive && p.th === k && !p.K.interceptor && p.mesh && sim.t - p.t0 < 1.5 && (p.t0 + p.dur - sim.t) > 2.5);
    if (recent.length && Math.random() < 0.55) { const p = recent[Math.floor(Math.random() * recent.length)]; return { proj: p, label: `${p.label} · launched by ${p.launcher.N.name}`, color: p.launcher.N.color }; }
    const pools = [
      sim.units.filter(u => u.alive && u.th === k && (u.type === 'bomber' || u.type === 'fighter') && u.route),
      sim.units.filter(u => u.alive && u.th === k && (u.type === 'carrier' || u.type === 'amphib' || u.isLead)),
      sim.units.filter(u => u.alive && u.th === k && ['helo', 'awacs', 'tanker', 'mpa', 'male_drone'].includes(u.type)),
      sim.units.filter(u => u.alive && u.th === k && ['tank', 'lrsam', 'mrsam', 'bmd', 'dome', 'mlrs', 'cruise'].includes(u.type)),
    ].filter(p => p.length);
    if (!pools.length) return null;
    const pool = pools[Math.floor(Math.random() * Math.min(pools.length, 3))];
    const u = pool[Math.floor(Math.random() * pool.length)];
    return { unit: u, label: `${u.name} · ${u.N.name} · ${u.N.ai} AI`, color: u.N.color };
  }
  function newShot() {
    const T = state.tour; T.n++;
    const k = state.theatre !== 'ALL' ? state.theatre : thKeys[Math.floor(T.n / 3) % 4];
    state.focusTh = k; state.cycleIdx = thKeys.indexOf(k);
    const hot = state.focus && sim.t - state.focusT < 4 && state.focusPri >= 3 && state.focusTh === k;
    if (hot) { const ev = [...sim.feed].reverse().find(e => e.th === k && (e.level === 'crit' || e.level === 'warn')); return { type: 'event', pos: state.focus.clone(), dur: 5, k, label: ev ? ev.text.slice(0, 90) : THEATRES[k].name, color: ev && ev.nat ? NATIONS[ev.nat].color : '#ffb3c1' }; }
    if (T.n % 3 === 0) return { type: 'overview', k, dur: 6, label: `${THEATRES[k].name} — theatre overview` };
    const c = pickChase(k);
    if (!c) return { type: 'overview', k, dur: 6, label: `${THEATRES[k].name} — theatre overview` };
    return { type: 'chase', ...c, k, dur: c.proj ? 5 : 7, side: Math.random() < 0.5 ? -1 : 1, h: 0.9 + Math.random() * 0.9, back: 1.6 + Math.random() * 1.4, orbit: Math.random() * 6.28 };
  }
  function tour(dt) {
    const T = state.tour;
    if (!T.shot || T.t > T.shot.dur || (T.shot.proj && !T.shot.proj.alive && T.t > 1.2) || (T.shot.unit && !T.shot.unit.alive && T.t > 2)) {
      T.shot = newShot(); T.t = 0;
      cap.innerHTML = `<span class="rec"></span>AUTO TOUR · <b style="color:${T.shot.color || '#7cf7ff'}">${T.shot.label}</b>`; cap.classList.add('show');
    }
    T.t += dt;
    const sh = T.shot, ease = 1 - Math.exp(-dt * 1.6);
    if (sh.type === 'chase') {
      const subj = sh.proj ? sh.proj.pos : sh.unit.pos;
      let fwd;
      if (sh.proj) fwd = sim.posAt(sh.proj, sim.t + 0.1, new THREE.Vector3()).sub(sh.proj.pos);
      else fwd = sh.unit.heading.clone();
      const n = subj.clone().normalize();
      fwd.sub(n.clone().multiplyScalar(fwd.dot(n))); if (fwd.lengthSq() < 1e-8) fwd.set(0, 1, 0).sub(n.clone().multiplyScalar(n.y)); fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, n);
      sh.orbit += dt * 0.12;
      const dist = sh.unit && ['carrier', 'amphib'].includes(sh.unit.type) ? 1.6 : sh.unit && ['tank', 'lrsam', 'mrsam', 'bmd', 'dome', 'mlrs', 'cruise'].includes(sh.unit.type) ? 0.7 : 1;
      const want = subj.clone().addScaledVector(n, sh.h * dist).addScaledVector(fwd, -sh.back * dist * Math.cos(sh.orbit * 0.5)).addScaledVector(right, sh.side * sh.back * dist * 0.8);
      controls.target.lerp(subj, Math.min(1, dt * 4));
      camera.position.lerp(want, ease);
      controls.minDistance = 0.4;
    } else {
      const c = sh.type === 'event' ? sh.pos.clone().normalize() : camPosFor(...THEATRES[sh.k].center, 1).normalize();
      const len = sh.type === 'event' ? 128 : THEATRES[sh.k].dist;
      controls.target.lerp(new THREE.Vector3(), ease);
      const cur = camera.position.clone().sub(controls.target); const L0 = cur.length(); cur.normalize();
      const desired = c.addScaledVector(Y, -0.1).normalize().applyAxisAngle(c, T.t * 0.02);
      cur.lerp(desired, ease * 0.8).normalize();
      camera.position.copy(controls.target).addScaledVector(cur, L0 + (len - L0) * ease * 0.7);
      if (controls.target.lengthSq() < 0.5) controls.minDistance = R + 1.2;
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    const raw = clock.getDelta(); const rdt = Math.min(0.05, raw); wall += rdt; const realDt = Math.min(0.25, raw);
    const dt = state.paused || !state.started ? 0 : rdt * state.speed;
    const surf = camera.position.length() - R;
    sim.vis = THREE.MathUtils.clamp(surf / 45, 0.3, 2.6);
    if (dt > 0) { const steps = Math.ceil(dt / 0.05); for (let i = 0; i < steps; i++) sim.update(dt / steps); } else sim.update(0);
    fx.update(state.paused ? 0 : rdt * Math.min(state.speed, 2));
    world.clouds.rotation.y += rdt * 0.003;
    world.earthMat.uniforms.time.value = wall;
    for (const l of world.lines) if (l.material.uniforms) l.material.uniforms.t.value = wall;

    // camera director
    const manual = performance.now() < state.manualUntil;
    if (fly) {
      fly.t += realDt; const k = Math.min(1, fly.t / fly.dur); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const tgtEnd = fly.unit ? fly.unit.pos : fly.tgtEnd;
      controls.target.lerpVectors(fly.tgtStart, tgtEnd, e);
      // arc the camera over the globe for long moves
      const p = new THREE.Vector3().lerpVectors(fly.camStart, fly.camEnd, e);
      if (!fly.unit) { const L = THREE.MathUtils.lerp(fly.camStart.length(), fly.camEnd.length(), e) + Math.sin(Math.PI * e) * 40 * fly.camStart.clone().normalize().angleTo(fly.camEnd.clone().normalize()); p.setLength(L); }
      camera.position.copy(p);
      if (k >= 1) { if (fly.release || !fly.unit) { controls.target.set(0, 0, 0); controls.minDistance = 101.5; } fly = null; }
    } else if (state.selected && state.follow) {
      cap.classList.remove('show'); state.tour.shot = null;
      const d = state.selected.pos.clone().sub(controls.target); controls.target.add(d); camera.position.add(d);
    } else if (state.started && state.auto && !manual) {
      tour(rdt);
    } else if (!state.started) {
      state.angle += rdt * 0.06;
      camera.position.set(Math.sin(state.angle + 1.2) * 300, 95, Math.cos(state.angle + 1.2) * 300);
    }
    // adaptive orbit controls: slow down near the surface so the globe never "runs away"
    const tgtCenter = controls.target.lengthSq() < 1;
    const hgt = tgtCenter ? camera.position.length() - R : camera.position.distanceTo(controls.target);
    if (tgtCenter) { controls.rotateSpeed = THREE.MathUtils.clamp(hgt / 330, 0.004, 0.5); controls.zoomSpeed = THREE.MathUtils.clamp(hgt / 70, 0.2, 1.0); if (!fly) controls.minDistance = R + 1.2; controls.maxDistance = 520; }
    else { controls.rotateSpeed = 0.55; controls.zoomSpeed = 0.7; controls.maxDistance = 520; }
    controls.update();
    if (camera.position.length() < R + 0.25) camera.position.setLength(R + 0.25);

    // sun: lit from the camera's upper-left so theatres are in daylight, night side visible on the limb
    camDir.copy(camera.position).normalize();
    const sd = camDir.clone().applyAxisAngle(Y, 0.9).addScaledVector(Y, 0.35).normalize();
    world.sunDir.copy(sd); sun.position.copy(sd).multiplyScalar(500);

    // visibility / LOD
    const camLen = camera.position.length();
    for (const u of sim.units) {
      tmp.copy(camera.position).sub(u.pos);
      const facing = tmp.dot(u.uvec) > -0.2 || u.alt > 10;
      const near = tmp.length();
      u.icon.visible = facing && sim.layers.labels && (u.alive || near < 60 || u === state.selected);
      const s = u.icon.userData.base * (near < 6 ? 0.6 : 1) * (u === state.selected ? 1.5 : 1) * (camLen > 230 ? 0.5 : camLen > 170 ? 0.7 : 0.85);
      u.icon.scale.set(s, s, 1);
      const zf = THREE.MathUtils.clamp((camLen - R) / 11, 1, 3.2);
      if (u.obj.userData.base) u.obj.scale.setScalar(u.obj.userData.base * (u.T.cat === 'c2' || ['city', 'airbase', 'icbm', 'ncb'].includes(u.type) ? Math.min(zf, 1.4) : zf));
      u.obj.visible = facing && near < 75 && (u.alive || !u.falling);
      if (u.obj.visible && near < 40 && u !== state.selected) { u.icon.scale.multiplyScalar(0.55); u.icon.material.opacity = 0.7; } else u.icon.material.opacity = 1;
    }
    // fade map overlays when zoomed in close so models & terrain read clearly
    const hNear = THREE.MathUtils.clamp((camLen - R - 4) / 30, 0, 1);
    world.earthMat.uniforms.tintAmt.value = 0.2 * hNear;
    world.earthMat.uniforms.detail.value = 1 - THREE.MathUtils.clamp((camLen - R - 2) / 25, 0, 1);
    world.clouds.material.uniforms.op.value = 0.36 * THREE.MathUtils.clamp((camLen - R - 3) / 25, 0, 1);
    for (const u of sim.units) if (u.jam && u.jam.visible && camLen - R < 14) u.jam.visible = false;
    world.bordersWar.material.opacity = 0.25 + 0.7 * hNear; world.bordersAll.material.opacity = 0.12 + 0.14 * hNear;
    for (const u of sim.units) if (u.cov) { u.cov.userData.shell.material.opacity = 0.035 * hNear; u.cov.children.forEach(c => { if (c !== u.cov.userData.shell) c.material.opacity = (c.material.wireframe ? 0.045 : 0.32) * (0.25 + 0.75 * hNear); }); }
    for (const l of sim.linkLayer.children) l.material.opacity *= (0.3 + 0.7 * hNear);
    for (const l of world.lines) if (!l.isSprite) l.scale.setScalar(1);
    for (const l of world.labels.children) { l.visible = l.userData.normal.dot(camDir) > 0.25 && sim.layers.labels && camLen - R > 14; }
    for (const l of world.lines) if (l.isSprite) l.visible = l.userData.normal.dot(camDir) > 0.3;

    linkAcc += rdt; if (linkAcc > 0.4 || linkDirty) { linkAcc = 0; linkDirty = false; sim.rebuildLinks(state.selected); }
    hudAcc += rdt; if (hudAcc > 0.25) { hudAcc = 0; if (state.started) ui.updateHUD(); }
    let sh = null;
    if (fx.shake > 0) { sh = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(fx.shake * 0.3); camera.position.add(sh); }
    composer.render();
    if (sh) camera.position.sub(sh);
  }
  frame();

  return {
    spectate() {
      state.started = true; state.paused = false; flyToTheatre('EUR', 3); state.manualUntil = performance.now() + 3200;
      document.getElementById('hud').classList.add('show');
      ui.updateHUD();
    },
  };
}
