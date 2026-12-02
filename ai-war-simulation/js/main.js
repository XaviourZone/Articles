import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { R } from './terrain.js';
import { buildWorld } from './world.js';
import { FX } from './fx.js';
import { Sim } from './sim.js';
import { UI } from './ui.js';

export async function start(progress) {
  const stage = document.getElementById('stage');
  const mobile = matchMedia('(max-width: 768px)').matches || navigator.maxTouchPoints > 1;
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x01040a);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 6000);
  camera.position.set(330, 60, 0);

  const sun = new THREE.DirectionalLight(0xfff3e0, 2.1); scene.add(sun);
  scene.add(new THREE.AmbientLight(0x6d86a8, 0.55));
  scene.add(new THREE.HemisphereLight(0x8fd3ff, 0x0b1020, 0.5));

  const world = await buildWorld(scene, (l, p) => progress(l, p));
  progress('Deploying forces & booting AI cores…', 0.92);
  await new Promise(r => setTimeout(r, 0));

  const fx = new FX(scene, camera);
  const sim = new Sim(scene, fx);
  sim.reset();

  // ---- post-processing ----
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.4, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---- controls ----
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.minDistance = 112; controls.maxDistance = 520;
  controls.rotateSpeed = 0.5; controls.zoomSpeed = 0.9; controls.enablePan = false;
  controls.target.set(0, 0, 0);

  const state = { speed: 1, paused: true, auto: true, manualUntil: 0, follow: true, selected: null, focus: null, focusT: -99, started: false, angle: Math.PI / 2 };

  const api = {
    setSpeed: (s) => { state.speed = s; if (state.paused) { state.paused = false; document.getElementById('btnPause').innerHTML = '❚❚'; } },
    togglePause: () => (state.paused = !state.paused),
    toggleAuto: () => { state.auto = !state.auto; state.manualUntil = 0; return state.auto; },
    toggleFollow: () => { state.follow = !state.follow; if (!state.follow) releaseTarget(); return state.follow; },
    restart: () => { sim.reset(); ui.reset(); state.paused = false; document.getElementById('debrief').classList.remove('show'); },
    layersChanged: () => { linkDirty = true; },
    selectUnit: (u) => ui.select(u),
    onSelect: (u) => {
      state.selected = u; linkDirty = true;
      if (u) { state.follow = true; flyTo(u); }
      else releaseTarget();
    },
  };
  const ui = new UI(sim, api);
  window.__war = { sim, state, ui, camera, controls };
  let linkDirty = true;

  sim.on('focus', (pos, pri) => {
    if (state.focusPri === 4 && sim.t - state.focusT < 11) return; // hold on nuclear detonations
    if (!state.focus || pri >= state.focusPri || sim.t - state.focusT > 6) { state.focus = pos.clone(); state.focusPri = pri; state.focusT = sim.t; }
  });
  sim.on('nuke', (n) => { state.focus = n.pos.clone(); state.focusPri = 4; state.focusT = sim.t; if (!state.selected) state.manualUntil = 0; });

  // ---- camera helpers ----
  let fly = null;
  function flyTo(u) {
    const n = u.uvec.clone();
    const dist = u.type === 'core' || u.type === 'city' ? 20 : u.type.startsWith('sat') ? 24 : 13;
    const side = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const camEnd = u.pos.clone().addScaledVector(n, dist * 0.8).addScaledVector(side, dist * 0.6).addScaledVector(new THREE.Vector3(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize(), -dist * 0.5);
    fly = { t: 0, dur: 1.6, camStart: camera.position.clone(), tgtStart: controls.target.clone(), camEnd, unit: u };
    controls.minDistance = 2.5;
  }
  function releaseTarget() {
    if (controls.target.lengthSq() < 0.01) return;
    const dir = camera.position.clone().normalize();
    fly = { t: 0, dur: 1.4, camStart: camera.position.clone(), tgtStart: controls.target.clone(), camEnd: dir.multiplyScalar(Math.max(240, camera.position.length() + 60)), unit: null, release: true };
  }

  // ---- picking ----
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); const dt = performance.now() - down.t; down = null;
    if (moved > 8 || dt > 600) return;
    const u = pickAt(e.clientX, e.clientY);
    if (u) ui.select(u);
  });
  const tip = document.getElementById('tip');
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const u = pickAt(e.clientX, e.clientY);
    if (u) { tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px'; tip.innerHTML = `<b>${u.name}</b><br>${u.T.label}${u.alive ? '' : ' · <span style="color:#ff6b6b">destroyed</span>'}`; renderer.domElement.style.cursor = 'pointer'; }
    else { tip.style.display = 'none'; renderer.domElement.style.cursor = ''; }
  });
  function pickAt(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const icons = sim.units.filter(u => u.icon.visible).map(u => u.icon);
    let hits = ray.intersectObjects(icons, false);
    if (!hits.length) { const objs = sim.units.filter(u => u.obj.visible).map(u => u.obj); hits = ray.intersectObjects(objs, true); }
    for (const h of hits) { let o = h.object; while (o && !o.userData.unit) o = o.parent; if (o) return o.userData.unit; }
    return null;
  }
  controls.addEventListener('start', () => { state.manualUntil = performance.now() + 14000; fly = null; });

  // ---- resize ----
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    const sc = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
    fx.add.mat.uniforms.scale.value = sc; fx.smoke.mat.uniforms.scale.value = sc;
  }
  addEventListener('resize', resize); resize();

  // ---- loop ----
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
  let linkAcc = 0, hudAcc = 0;
  function frame() {
    requestAnimationFrame(frame);
    const rdt = Math.min(0.05, clock.getDelta());
    const dt = state.paused || !state.started ? 0 : rdt * state.speed;
    const camDist = camera.position.distanceTo(controls.target.lengthSq() > 0.01 ? controls.target : new THREE.Vector3());
    const surf = camera.position.length() - R;
    sim.vis = THREE.MathUtils.clamp(surf / 55, 0.45, 2.6);
    if (dt > 0) {
      // substep for stability at high speed
      const steps = Math.ceil(dt / 0.05);
      for (let i = 0; i < steps; i++) sim.update(dt / steps, camera);
    } else sim.update(0, camera);
    fx.update(state.paused ? 0 : rdt * Math.min(state.speed, 2));
    world.clouds.rotation.y += rdt * 0.004;

    // camera director
    const manual = performance.now() < state.manualUntil;
    if (fly) {
      fly.t += rdt; const k = Math.min(1, fly.t / fly.dur); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const tgtEnd = fly.unit ? fly.unit.pos : new THREE.Vector3();
      controls.target.lerpVectors(fly.tgtStart, tgtEnd, e);
      camera.position.lerpVectors(fly.camStart, fly.unit ? fly.camEnd : fly.camEnd, e);
      if (k >= 1) { if (fly.release) { controls.target.set(0, 0, 0); controls.minDistance = 112; } fly = null; }
    } else if (state.selected && state.follow && state.selected.alive !== undefined) {
      const u = state.selected;
      const d = u.pos.clone().sub(controls.target);
      controls.target.add(d); camera.position.add(d);
    } else if (state.started && state.auto && !manual && controls.target.lengthSq() < 0.01) {
      // auto cinematic orbit + event focus
      const cur = camera.position.clone(); const len = cur.length(); cur.normalize();
      let desired;
      const hold = state.focusPri === 4 ? 11 : 7;
      if (state.focus && sim.t - state.focusT < hold) {
        desired = state.focus.clone().normalize().add(new THREE.Vector3(0, 0.12, 0)).normalize();
      } else {
        state.angle += rdt * 0.05;
        desired = new THREE.Vector3(Math.sin(state.angle) * 0.9, 0.38, Math.cos(state.angle) * 0.9).normalize();
        // bias toward the Meridian Sea (front of the war)
        desired.lerp(new THREE.Vector3(1, 0.3, 0).normalize(), 0.45).normalize();
      }
      cur.lerp(desired, Math.min(1, rdt * (state.focusPri >= 3 ? 1.4 : 0.6))).normalize();
      const targetLen = state.focus && sim.t - state.focusT < hold ? (state.focusPri === 4 ? 165 : state.focusPri >= 3 ? 190 : 225) : 255;
      camera.position.copy(cur.multiplyScalar(len + (targetLen - len) * Math.min(1, rdt * 0.5)));
    } else if (!state.started) {
      state.angle += rdt * 0.08;
      camera.position.set(Math.cos(state.angle) * 300, 90, Math.sin(state.angle) * 300);
    }
    controls.update();

    // sun follows camera (always day side on view)
    camDir.copy(camera.position).normalize();
    sun.position.copy(camDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.0).add(new THREE.Vector3(0, 0.8, 0)).multiplyScalar(500));

    // visibility / LOD
    for (const u of sim.units) {
      tmp.copy(camera.position).sub(u.pos);
      const facing = tmp.dot(u.uvec) > -0.5 || u.alt > 20;
      const near = tmp.length();
      u.icon.visible = facing && (u.alive || near < 160 || u === state.selected) && sim.layers.labels !== false;
      const s = u.icon.userData.base * (near < 25 ? 0.55 : 1) * (u === state.selected ? 1.5 : 1);
      u.icon.scale.set(s, s, 1);
      u.obj.visible = facing && near < 140 && (u.alive || !u.falling) && !(u.type === 'swarm' && !u.alive);
    }
    for (const l of world.labels.children) { l.visible = l.userData.normal.dot(camDir) > 0.2 && sim.layers.labels; }

    linkAcc += rdt; if (linkAcc > 0.35 || linkDirty) { linkAcc = 0; linkDirty = false; sim.rebuildLinks(state.selected); }
    hudAcc += rdt; if (hudAcc > 0.2) { hudAcc = 0; if (state.started) ui.updateHUD(); }

    // shake
    let sh = null;
    if (fx.shake > 0) { sh = new THREE.Vector3((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(fx.shake); camera.position.add(sh); }
    composer.render();
    if (sh) camera.position.sub(sh);
  }
  frame();

  return {
    spectate() {
      state.started = true; state.paused = false;
      document.getElementById('hud').classList.add('show');
      ui.updateHUD();
      ui.setPhase({ name: 'PHASE 1 · WATCH', desc: 'Satellites, radars and drones map the enemy. Both AIs build their “world model”. No shots fired.' });
    },
  };
}
