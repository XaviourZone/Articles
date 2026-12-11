import * as THREE from '../lib/three/three.module.min.js';
import { buildMachine } from './machine.js';
import { buildChip } from './chip.js';
import { buildBasic } from './basic.js';
import { INFO, MAJOR, GROUPS, TYPES } from './content.js';
import { drawDemo } from './demos.js';
import { QState } from './qsim.js';
import { typeSVG } from './types.js';

const $ = s => document.querySelector(s);
const canvas = $('#gl');
const mobile = () => matchMedia('(max-width: 760px)').matches;

// ================= renderer =================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070e);
scene.fog = new THREE.Fog(0x05070e, 24, 60);
const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 120);
scene.environment = (() => {
  const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: 0x15161a, side: THREE.BackSide })));
  const box = new THREE.BoxGeometry(1, 1, 1);
  [[0xfff4e6, 4, [0, 6.8, 0], [14, 0.2, 8]], [0xa9d4ff, 3, [-11.5, 2, 0], [0.2, 5, 12]], [0xffd7a0, 3.5, [11.5, 3, 3], [0.2, 4, 7]], [0x8894c0, 1.6, [0, 1, -11.5], [14, 3, 0.2]], [0xffffff, 1.5, [0, -6.8, 0], [6, 0.2, 6]]]
    .forEach(([c, i, p, sc]) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); m.scale.set(...sc); s.add(m); });
  const t = pm.fromScene(s, 0.035).texture; pm.dispose(); return t;
})();
scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x0b0d14, 0.55));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 8, 6); scene.add(key);
const rim = new THREE.DirectionalLight(0x6fa8ff, 1.2); rim.position.set(-6, 3, -5); scene.add(rim);
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const dust = (() => { const n = 700, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 34; pos[i * 3 + 1] = Math.random() * 14 - 2; pos[i * 3 + 2] = (Math.random() - 0.5) * 34; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ size: 0.06, map: glowTex, color: 0x7fb6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); })();
scene.add(dust);

// ================= scenes =================
const SC = {};
const BUILD = { basic: () => buildBasic(glowTex), deep: () => buildMachine(glowTex, true), chipDeep: () => buildChip(glowTex, true) };
function recalcAnchors(s) {
  s.group.updateMatrixWorld(true); s.anchor = {};
  for (const id in s.comps) { const b = new THREE.Box3(); s.comps[id].meshes.slice(0, 1).forEach(m => b.expandByObject(m)); s.anchor[id] = b.getCenter(new THREE.Vector3()); s.anchor[id].y = Math.max(s.anchor[id].y, b.max.y - (b.max.y - b.min.y) * 0.3); }
}
function getScene(k) {
  if (!SC[k]) {
    const s = BUILD[k](); s.key = k; s.group.visible = false; scene.add(s.group); SC[k] = s;
    recalcAnchors(s);
    s.pool = Array.from({ length: 70 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.visible = false; s.group.add(sp); return { sp, live: false }; });
    buildLabels(s);
  }
  return SC[k];
}
let level = null, view = 'machine', cur = null;
const homeOf = s => { if (s.layout && s.layout(innerWidth < innerHeight ? 3 : 4)) recalcAnchors(s); return homeOf2(s); };
const homeOf2 = s => innerWidth < innerHeight ? (s.mobileHome || { ...s.home, r: s.home.r * 1.55 }) : s.home;
const sceneKey = () => level === 'basic' ? 'basic' : view === 'chip' ? 'chipDeep' : 'deep';

// ================= world state =================
const W = {
  xray: true, busy: 0, running: false, runT: 0, readoutOn: false, couplersOn: false, labels: 'main',
  q: new QState(3), qOn: false, selQ: -1,
  chipBloch(i) { const k = cur && cur.runQubits ? cur.runQubits.indexOf(i) : -1; if (this.qOn && k >= 0) return this.q.bloch(k); if (i === this.selQ) return selQubitVec; if (!this.running) { const a = (Math.sin(now * 0.7 + i * 1.7) + 1) / 2 * Math.PI, b = now * 1.5 + i; return [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; } return [0, 0, 1]; },
  chipActive(i) { return !this.running || (cur.runQubits.includes(i) && this.qOn) || i === this.selQ; },
  chipBlochShow(i) { return (this.qOn && cur && cur.runQubits.includes(i)) || i === this.selQ; },
};
let selQubitVec = [0, 0, 1];

// ================= camera =================
const camCur = { t: new THREE.Vector3(0, 1.3, 0), r: 16, th: 0.9, ph: 1.2 };
const camGoal = { t: new THREE.Vector3(0, 1.3, 0), r: 12, th: 0.5, ph: 1.25 };
let lastInput = -10, idleOrbit = true;
function setGoal({ t, r, th, ph }, snap = false) {
  camGoal.t.set(...t); camGoal.r = r; if (th !== undefined) camGoal.th = th; if (ph !== undefined) camGoal.ph = ph;
  while (camGoal.th - camCur.th > Math.PI) camGoal.th -= Math.PI * 2; while (camGoal.th - camCur.th < -Math.PI) camGoal.th += Math.PI * 2;
  if (snap) { camCur.t.copy(camGoal.t); camCur.r = camGoal.r * 1.3; camCur.th = camGoal.th - 0.3; camCur.ph = camGoal.ph; }
}
function focusOn(obj) {
  const b = new THREE.Box3().setFromObject(obj); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()).length();
  const r = THREE.MathUtils.clamp(sz * 2.9, 0.45, 16);
  setGoal({ t: c.toArray(), r, th: camCur.th, ph: THREE.MathUtils.clamp(camCur.ph, 0.6, 1.45) });
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pointers = new Map(); let pinch0 = 0, downAt = null, mid0 = null;
const panBy = (dx, dy) => {
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), upv = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const k = camCur.r * 0.0016; camGoal.t.addScaledVector(right, -dx * k).addScaledVector(upv, dy * k); camCur.t.addScaledVector(right, -dx * k).addScaledVector(upv, dy * k);
};
canvas.addEventListener('pointerdown', e => {
  tip.hidden = true;
  canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); lastInput = now;
  downAt = pointers.size === 1 ? [e.clientX, e.clientY, now, e.button] : null;
  if (pointers.size === 2) { pinch0 = pdist(); mid0 = pmid(); }
});
canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) { if (e.pointerType === 'mouse') hover(e); return; }
  const [px, py] = pointers.get(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); lastInput = now;
  if (pointers.size === 1) {
    const dx = e.clientX - px, dy = e.clientY - py;
    if (e.buttons === 2 || e.shiftKey) panBy(dx, dy);
    else { camGoal.th -= dx * 0.006; camCur.th -= dx * 0.006; camGoal.ph = clamp(camGoal.ph - dy * 0.005, 0.1, 1.62); camCur.ph = camGoal.ph; }
  } else if (pointers.size === 2) {
    const d = pdist(), m = pmid();
    if (pinch0) { const f = pinch0 / d; camGoal.r = clamp(camGoal.r * f, 0.25, 40); camCur.r = camGoal.r; }
    if (mid0) panBy(m[0] - mid0[0], m[1] - mid0[1]);
    pinch0 = d; mid0 = m;
  }
});
const endPtr = e => {
  if (downAt && pointers.size === 1 && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 7 && downAt[3] === 0) pick(e.clientX, e.clientY);
  pointers.delete(e.pointerId); pinch0 = pointers.size === 2 ? pdist() : 0; mid0 = pointers.size === 2 ? pmid() : null; downAt = null;
};
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); downAt = null; });
canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); camGoal.r = clamp(camGoal.r * Math.exp(e.deltaY * 0.0012), 0.25, 40); lastInput = now; }, { passive: false });
canvas.addEventListener('dblclick', () => { if (selected) focusOn(selected.mesh); });
function pdist() { const [a, b] = [...pointers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; }
function pmid() { const [a, b] = [...pointers.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }

// ================= picking & highlight =================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const SHIELDS = new Set(['vacuumCan', 'radShield', 'mxcShield', 'magShield']);
function hitAt(x, y) {
  if (!cur) return null;
  const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(cur.pickables, false).filter(h => h.object.visible && isVisible(h.object));
  if (!hits.length) return null;
  if (W.xray) { const nonShield = hits.find(h => !SHIELDS.has(h.object.userData.comp)); if (nonShield) return nonShield; }
  return hits[0];
}
function isVisible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function pick(x, y) { const h = hitAt(x, y); if (h) select(h.object.userData.comp, h.object, h.object.userData.qi); else if (!(level === 'basic' && selected)) closeCard(); }
const tip = $('#tip'); let hoverT = 0;
function hover(e) {
  if (now - hoverT < 0.06) return; hoverT = now;
  const h = hitAt(e.clientX, e.clientY);
  if (h) { const inf = INFO[h.object.userData.comp]; tip.textContent = inf ? inf.name : ''; tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 12}px)`; tip.hidden = !inf; canvas.style.cursor = 'pointer'; }
  else { tip.hidden = true; canvas.style.cursor = ''; }
}
const hlMats = new Set();
const mkHL = m => { if (!m || !m.isMeshStandardMaterial) return m; const c = m.clone(); c.emissive = new THREE.Color(0xffb840); c.emissiveIntensity = 0.5; if (c.transparent) { c.opacity = Math.max(c.opacity, 0.3); c.depthWrite = false; } hlMats.add(c); return c; };
let hlNow = new Set();
function refreshHL() {
  const want = new Set();
  if (selected && cur && cur.comps[selected.id]) cur.comps[selected.id].meshes.forEach(m => want.add(m));
  if (W.running && runGlow && cur) runGlow.forEach(id => cur.comps[id] && cur.comps[id].meshes.forEach(m => want.add(m)));
  hlNow.forEach(m => { if (!want.has(m)) { m.material = m.userData.orig; } });
  want.forEach(m => { if (!m.userData.orig) { m.userData.orig = m.material; m.userData.hl = Array.isArray(m.material) ? m.material.map(mkHL) : mkHL(m.material); } m.material = m.userData.hl; });
  hlNow = want;
}
const selBox = new THREE.Box3Helper(new THREE.Box3(), 0xffc35c); selBox.visible = false; scene.add(selBox);

// ================= labels =================
const labelLayer = $('#labels');
function buildLabels(s) {
  s.labelEls = {};
  for (const id in s.comps) {
    if (!INFO[id]) continue;
    const el = document.createElement('button'); el.className = 'lbl'; el.type = 'button';
    el.innerHTML = '<i></i><b></b>'; el.querySelector('b').textContent = INFO[id].name;
    el.addEventListener('click', ev => { ev.stopPropagation(); select(id, s.comps[id].meshes[0]); });
    el.hidden = true; labelLayer.appendChild(el); s.labelEls[id] = { el, w: 0, h: 0 };
  }
}
const tv = new THREE.Vector3();
function updateLabels() {
  for (const k in SC) if (SC[k] !== cur) for (const id in SC[k].labelEls) SC[k].labelEls[id].el.hidden = true;
  if (!cur) return;
  const w = canvas.clientWidth, h = canvas.clientHeight, placed = [];
  const items = [];
  for (const id in cur.labelEls) {
    const L = cur.labelEls[id];
    const isSel = selected && selected.id === id;
    const show = !flashing && landingGone && level !== 'basic' && (isSel || (level !== 'basic' && (W.labels === 'all' || (W.labels === 'main' && MAJOR.has(id)))));
    if (!show) { L.el.hidden = true; continue; }
    const a = isSel ? selected.anchor : cur.anchor[id];
    tv.copy(a).project(camera);
    if (tv.z > 1 || Math.abs(tv.x) > 1.1 || Math.abs(tv.y) > 1.1) { L.el.hidden = true; continue; }
    items.push({ L, x: (tv.x + 1) / 2 * w, y: (1 - tv.y) / 2 * h, z: tv.z, sel: isSel, id });
  }
  items.sort((a, b) => (b.sel - a.sel) || (a.z - b.z));
  items.forEach(it => {
    const L = it.L; L.el.hidden = false; L.el.classList.toggle('sel', it.sel);
    if (!L.w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
    const x = Math.min(it.x - 6, w - L.w - 4), y = it.y - L.h / 2;
    const r = [x, y, x + L.w, y + L.h];
    if (!it.sel && placed.some(p => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1])) { L.el.hidden = true; return; }
    placed.push(r); L.el.style.transform = `translate(${x}px, ${y}px)`;
  });
}

// ================= component card =================
let selected = null, demoT = 0;
const card = $('#card'), demoCv = $('#demo'), dctx = demoCv.getContext('2d');
function select(id, mesh, qi) {
  if (!INFO[id]) return;
  const inf = INFO[id];
  selected = { id, mesh, anchor: new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()) };
  if (id === 'qubit' && qi !== undefined) { W.selQ = qi; selQubitVec = [0, 0, 1]; } else W.selQ = -1;
  $('#cTag').textContent = inf.tag; $('#cName').textContent = inf.name + (id === 'qubit' && qi !== undefined ? ` · q${qi}` : '');
  $('#cWhat').textContent = inf.what; $('#cHow').textContent = inf.how; $('#cSci').textContent = inf.science;
  $('#cEx').textContent = inf.ex || inf.what; $('#cWhy').textContent = inf.why || inf.what;
  setTab('how');
  $('#cFacts').innerHTML = ''; inf.facts.forEach(f => { const li = document.createElement('li'); li.textContent = f; $('#cFacts').appendChild(li); });
  const nx = nextAvailable(inf.next);
  $('#cNext').hidden = !nx; if (nx) $('#cNext').textContent = `Next: ${nx === 'chip' ? 'inside the chip' : INFO[nx].name} →`; $('#cNext').dataset.next = nx || '';
  $('#cInside').hidden = !(id === 'qpuPackage' && cur && cur.hasChip);
  card.hidden = false; demoT = 0; resize();
  const b = new THREE.Box3().setFromObject(mesh); selBox.box.copy(b).expandByScalar(b.getSize(tv).length() * 0.04); selBox.visible = level !== 'basic';
  if (level === 'basic' && cur.isolate) { const f = cur.isolate(id); setGoal({ t: f.t, r: innerWidth < innerHeight ? 14.5 : 10, th: 0, ph: 1.1 }); $('#btnBack').hidden = false; }
  else focusOn(mesh); refreshHL(); setSelFlow(id); idleOrbit = false;
  document.body.classList.add('card-open');
  resizeDemo();
}
function setTab(k) { document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === k)); document.querySelectorAll('.tpane').forEach(p => p.hidden = p.dataset.tab !== k); $('#cBody').scrollTop = 0; }
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
function closeCard() { const was = !card.hidden;
  if (cur && cur.isolate && level === 'basic' && selected) { cur.isolate(null); setGoal(homeOf(cur)); }
  $('#btnBack').hidden = true; selected = null; card.hidden = true; if (was) resize(); selBox.visible = false; W.selQ = -1; refreshHL(); setSelFlow(null); document.body.classList.remove('card-open'); }
$('#cClose').onclick = closeCard;
$('#btnBack').onclick = closeCard;
$('#cNext').onclick = () => goToComp($('#cNext').dataset.next);
$('#cInside').onclick = () => goToComp('qubit');
function levelHas(id) { if (level === 'basic') return !!getScene('basic').comps[id]; return !!(getScene('deep').comps[id] || getScene('chipDeep').comps[id]); }
function nextAvailable(id) { let guard = 0; while (id && guard++ < 12) { if (id === 'chip') return level !== 'basic' ? 'chip' : null; if (levelHas(id)) return id; id = INFO[id] && INFO[id].next; } return null; }
function goToComp(id) {
  if (!id) return;
  if (id === 'chip') id = 'qubit';
  let target = level;
  if (level !== 'basic') { const chipKey = 'chipDeep'; if (!getScene('deep').comps[id] && getScene(chipKey).comps[id]) target = chipKey; }
  const tview = target.startsWith('chip') ? 'chip' : 'machine';
  const s = getScene(target);
  const doSel = () => { const comp = s.comps[id]; if (comp) select(id, comp.meshes[Math.floor(comp.meshes.length / 2) % comp.meshes.length], id === 'qubit' ? (s.runQubits ? s.runQubits[1] : 1) : undefined); };
  if (tview !== view) { switchView(tview, doSel); } else doSel();
}
function resizeDemo() { const r = demoCv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); demoCv.width = Math.max(10, r.width * d); demoCv.height = Math.max(10, r.height * d); dctx.setTransform(d, 0, 0, d, 0, 0); }

// ================= pulses =================
const pulses = [];
function spawn(s, path, color, dur, rev = false, size = null) {
  if (!path) return; const slot = s.pool.find(p => !p.live); if (!slot) return;
  slot.live = true; slot.sp.visible = true; slot.sp.material.color.setHex(color);
  slot.sp.scale.setScalar(size || (s.key.startsWith('chip') ? 0.9 : s.key === 'basic' ? 0.7 : 0.3));
  pulses.push({ slot, path, dur, t: 0, rev });
}
const pick1 = a => a && a.length ? a[Math.floor(Math.random() * a.length)] : null;
const FLOWS = {
  down: s => spawn(s, pick1(s.paths.down), 0xffc35c, 2.6), up: s => spawn(s, pick1(s.paths.up), 0x5dffb0, 2.6, true), rin: s => spawn(s, pick1(s.paths.rin), 0xa98bff, 2.6),
  flux: s => spawn(s, pick1(s.paths.flux), 0x58e6a6, 2.2), helium: s => spawn(s, pick1(s.paths.helium), 0x6fc8ff, 1.8, Math.random() < 0.5), ghs: s => spawn(s, pick1(s.paths.ghs), 0x6fc8ff, 2, Math.random() < 0.5),
  xy: s => spawn(s, s.xyCurves && s.xyCurves[pick1(s.runQubits)], 0xffc35c, 0.9), res: s => spawn(s, s.resCurves && s.resCurves[pick1(s.runQubits)], 0x5dffb0, 1.2),
  xyAll: s => spawn(s, pick1(s.xyCurves), 0xffc35c, 0.9), resAll: s => spawn(s, pick1(s.resCurves), 0x5dffb0, 1.2),
  loop: s => { const L = s.paths.loop; spawn(s, L[Math.floor(Math.random() * L.length)], 0xffc35c, 1.6); },
};
const SEL_FLOW = {
  coax: 'down', attenuators: 'down', feedthrough: 'down', signalCables: 'down', irFilter: 'down', rackControl: 'down', awg: 'down', iqMixer: 'down', lo: 'down',
  readoutLines: 'up', hemt: 'up', circulator: 'up', isolator: 'up', twpa: 'up', dirCoupler: 'up', rtAmp: 'up', rackReadout: 'up', digitizer: 'up', downconv: 'up',
  fluxLines: 'flux', lpFilter: 'flux', dcSource: 'flux', heliumLines: 'helium', compressor: 'helium', pulseTube: 'helium', ghs: 'ghs', still: 'ghs', turbo: 'ghs', scrollPump: 'ghs',
  xyLine: 'xyAll', qubit: 'xyAll', resonator: 'resAll', feedline: 'resAll', purcell: 'resAll', wireBonds: 'xyAll', connectors: 'xyAll', chipPackage: 'xyAll',
  bCables: 'loop', bControl: 'loop', bPC: 'loop', bReadout: 'loop', bResult: 'loop',
};
let selFlow = null, flowAcc = 0, runFlows = [], runAcc = 0, ambAcc = 0;
function setSelFlow(id) { selFlow = id && SEL_FLOW[id] ? SEL_FLOW[id] : null; }
function updatePulses(dt) {
  if (cur && selFlow && !W.running) { flowAcc += dt * 3; while (flowAcc > 1) { flowAcc--; FLOWS[selFlow](cur); } }
  if (cur && level === 'deep' && !W.running) { ambAcc += dt; while (ambAcc > 0.22) { ambAcc -= 0.22; const A = cur.key === 'chipDeep' ? ['xyAll', 'xyAll', 'resAll'] : ['down', 'down', 'up', 'flux', 'helium', 'ghs', 'rin']; FLOWS[A[Math.floor(Math.random() * A.length)]](cur); } }
  if (cur && W.running) { runAcc += dt * 7; while (runAcc > 1) { runAcc--; runFlows.forEach(f => FLOWS[f] && FLOWS[f](cur)); } }
  for (let i = pulses.length - 1; i >= 0; i--) {
    const p = pulses[i]; p.t += dt / p.dur;
    if (p.t >= 1 || !p.slot.sp.parent.visible) { p.slot.live = false; p.slot.sp.visible = false; pulses.splice(i, 1); continue; }
    p.path.getPointAt(Math.min(0.999, p.rev ? 1 - p.t : p.t), p.slot.sp.position);
    p.slot.sp.material.opacity = Math.min(1, p.t * 8, (1 - p.t) * 8);
  }
}

// ================= run a program =================
const RUN = {
  basic: [
    { n: 'Write the program', d: 1.8, glow: ['bPC'] }, { n: 'Make microwave pulses', d: 1.8, glow: ['bControl'], flow: ['loop'] },
    { n: 'Down the cables', d: 2.2, glow: ['bCables'], flow: ['loop'] }, { n: 'Qubits compute', d: 3.4, glow: ['bFridge', 'bChip', 'bQubits'], quantum: true },
    { n: 'Read & amplify', d: 2.2, glow: ['bReadout'], flow: ['loop'], shots: true }, { n: 'The answer', d: 3, glow: ['bResult'], result: true },
  ],
  machine: [
    { n: 'Compile', d: 1.8, glow: ['workstation', 'server', 'netSwitch'], screen: 'compiling' },
    { n: 'Make pulses', d: 1.8, glow: ['rackControl', 'awg', 'lo', 'iqMixer', 'fpga', 'clock', 'dcSource'] },
    { n: 'Into the fridge', d: 2.6, glow: ['signalCables', 'feedthrough', 'coax', 'attenuators', 'irFilter', 'fluxLines', 'lpFilter'], flow: ['down', 'flux'] },
    { n: 'Qubits compute', d: 3.6, glow: ['qpuPackage', 'connectors', 'mixingChamber'], quantum: true },
    { n: 'Read out', d: 2.0, glow: ['readoutLines', 'circulator', 'isolator', 'twpa', 'dirCoupler'], flow: ['rin', 'up'] },
    { n: 'Amplify', d: 1.8, glow: ['hemt', 'rtAmp'], flow: ['up'] },
    { n: 'Digitize & count', d: 2.0, glow: ['rackReadout', 'digitizer', 'downconv'], shots: true },
    { n: 'Answer', d: 3, glow: ['workstation'], screen: 'result', result: true },
  ],
  chip: [
    { n: 'Pulses arrive', d: 1.8, glow: ['connectors', 'wireBonds', 'chipPackage'], flow: ['xy'] },
    { n: 'Single-qubit gates', d: 2.2, glow: ['xyLine', 'qubit'], flow: ['xy'], quantum: [0, 1] },
    { n: 'Two-qubit gates', d: 2.6, glow: ['coupler', 'tunableCoupler', 'fluxLine', 'jj'], couplers: true, quantum: [1, 5] },
    { n: 'Readout tones', d: 2.2, glow: ['resonator', 'feedline', 'purcell'], flow: ['res'], readout: true },
    { n: 'Collapse & count', d: 2.0, glow: ['qubit'], shots: true, collapse: true },
    { n: 'Answer', d: 2.6, glow: [], result: true },
  ],
};
let runSteps = null, runI = -1, runGlow = null;
const OPS = [q => { q.h(0); q.h(1); q.h(2); }, q => q.oracle(7, 5), q => q.diffuse([0, 1, 2]), q => q.oracle(7, 5), q => q.diffuse([0, 1, 2])];
let opsDone = 0;
function startRun() {
  if (!cur) return;
  if (cur.key === 'basic') return;
  runSteps = cur.key.startsWith('chip') ? RUN.chip : RUN.machine;
  setGoal(homeOf(cur)); tip.hidden = true;
  W.running = true; W.runT = 0; runI = -1; W.q.reset(); opsDone = 0; W.qOn = false; shotsN = 0; closeCard();
  $('#runbar').hidden = false; document.body.classList.add('run'); $('#btnRun').classList.add('on'); $('#btnRun').textContent = 'Running…';
  $('#runSteps').innerHTML = runSteps.map((s, i) => `<li data-i="${i}">${s.n}</li>`).join('');
  nextRunStep();
}
let stepT = 0, shotsN = 0;
function nextRunStep() {
  runI++; stepT = 0;
  document.querySelectorAll('#runSteps li').forEach((li, i) => { li.classList.toggle('on', i === runI); li.classList.toggle('done', i < runI); });
  if (runI >= runSteps.length) { endRun(); return; }
  const st = runSteps[runI];
  runGlow = st.glow; runFlows = st.flow || []; W.couplersOn = !!st.couplers; W.readoutOn = !!st.readout || !!st.shots; W.busy = runI < 2 ? 1 : 0.3;
  if (st.screen && cur.setScreen) cur.setScreen(st.screen);
  if (st.quantum) W.qOn = true;
  if (st.collapse) { W.q.setBasis(5); }
  refreshHL();
}
function endRun() {
  W.running = false; runGlow = null; runFlows = []; W.couplersOn = false; W.readoutOn = false; W.busy = 0; refreshHL();
  $('#btnRun').classList.remove('on'); $('#btnRun').textContent = '▶ Run a program';
  setTimeout(() => { if (!W.running) { $('#runbar').hidden = true; document.body.classList.remove('run'); W.qOn = false; if (cur && cur.setScreen) cur.setScreen('code'); } }, 5000);
}
function updateRun(dt) {
  if (!W.running) return;
  W.runT += dt; stepT += dt; const st = runSteps[runI]; if (!st) return;
  const k = Math.min(1, stepT / st.d);
  if (st.quantum) { const [a, b] = Array.isArray(st.quantum) ? st.quantum : [0, 5]; const target = Math.min(b, a + Math.floor(k * (b - a + 0.999))); while (opsDone < target) OPS[opsDone++](W.q); }
  if (st.shots) shotsN = Math.min(1000, Math.round(k * 1000));
  if (st.result) shotsN = 1000;
  drawRunFig(st);
  if (stepT >= st.d) nextRunStep();
}
const runCv = $('#runFig'), rctx = runCv.getContext('2d');
function drawRunFig(st) {
  const d = Math.min(2, devicePixelRatio || 1), w = runCv.clientWidth, h = runCv.clientHeight;
  if (runCv.width !== Math.round(w * d)) { runCv.width = w * d; runCv.height = h * d; }
  rctx.setTransform(d, 0, 0, d, 0, 0); rctx.clearRect(0, 0, w, h);
  const P = [6, 4, 6, 9, 10, 945, 12, 8];
  const vals = shotsN ? P.map(p => p * shotsN / 1000) : Array.from({ length: 8 }, (_, i) => W.qOn ? W.q.prob(i) : (i === 0 ? 1 : 0));
  const mx = Math.max(...vals, 1e-6), bw = (w - 7 * 4) / 8;
  vals.forEach((v, i) => { const bh = v / mx * (h - 16); rctx.fillStyle = i === 5 ? '#f2c063' : '#a98bff'; rctx.fillRect(i * (bw + 4), h - 12 - bh, bw, Math.max(1, bh)); rctx.fillStyle = '#93a0c0'; rctx.font = '9px monospace'; rctx.textAlign = 'center'; rctx.fillText(i.toString(2).padStart(3, '0'), i * (bw + 4) + bw / 2, h - 2); });
  $('#runNote').textContent = shotsN ? `${shotsN} shots · answer ${shotsN >= 1000 ? '101 ✓' : '…'}` : W.qOn ? `P(101) = ${Math.round(W.q.prob(5) * 100)}%` : 'qubits at |000⟩';
}
$('#btnRun').onclick = () => { if (!W.running) startRun(); };

// ================= level / view switching =================
const flashEl = $('#flash'); let flashing = false, landingGone = true;
function transition(fn) { flashing = true; flashEl.classList.add('on'); setTimeout(() => { fn(); flashEl.classList.remove('on'); setTimeout(() => flashing = false, 350); }, 330); }
function show(key, snap = true) {
  tip.hidden = true;
  for (const k in SC) SC[k].group.visible = false;
  cur = getScene(key); cur.group.visible = true;
  scene.fog.near = cur.fog ? cur.fog[0] : 24; scene.fog.far = cur.fog ? cur.fog[1] : 60;
  setGoal(homeOf(cur), snap);
  if (W.running) endRun(); closeCard();
  document.body.dataset.view = cur.key.startsWith('chip') ? 'chip' : 'machine';
  document.body.dataset.level = level;
  $('#btnXray').textContent = cur.key === 'chipDeep' ? 'Separate layers' : 'X-ray';
  $('#btnXray').hidden = cur.key === 'basic';
  ['#btnRun', '#btnChip', '#btnLabels'].forEach(q => $(q).hidden = level === 'basic');
  $('#btnParts').textContent = level === 'basic' ? 'All concepts' : 'All parts';
  $('#partsTitle').textContent = level === 'basic' ? 'All concepts' : 'All parts';
  $('#modeNote').textContent = level === 'basic' ? 'Basic · 12 concepts' : (cur.key === 'chipDeep' ? 'In-depth · inside the 49-qubit chip' : 'In-depth · running machine');
  $('#hint').textContent = level === 'basic' ? 'Tap any exhibit to see how it works · drag to rotate · pinch or scroll to zoom' : 'Tap any part to see how it works · drag to rotate · pinch to zoom · two fingers to pan';
  $('#btnXray').classList.toggle('on', cur.key === 'chipDeep' ? false : W.xray);
  if (cur.setExplode) cur.setExplode(false);
  $('#btnChip').textContent = view === 'chip' ? '← Back to machine' : 'Inside the chip';
  document.querySelectorAll('.mode button').forEach(b => b.classList.toggle('on', b.dataset.level === level));
  idleOrbit = true; renderParts();
}
function setLevel(l) { if (l === level) return; transition(() => { level = l; view = 'machine'; show(sceneKey()); }); }
function switchView(v, after) { transition(() => { view = v; show(sceneKey()); if (after) after(); }); }
document.querySelectorAll('.mode button').forEach(b => b.addEventListener('click', () => setLevel(b.dataset.level)));
$('#btnChip').onclick = () => switchView(view === 'chip' ? 'machine' : 'chip');
$('#btnXray').onclick = () => {
  if (cur.key === 'chipDeep') { const on = !$('#btnXray').classList.contains('on'); $('#btnXray').classList.toggle('on', on); cur.setExplode(on); setGoal({ ...homeOf(cur), t: [0, on ? 1.6 : 0.4, 0] }); return; }
  W.xray = !W.xray; $('#btnXray').classList.toggle('on', W.xray);
};
const LMODES = ['main', 'all', 'off'], LTXT = { main: 'Labels: main', all: 'Labels: all', off: 'Labels: off' };
$('#btnLabels').onclick = () => { W.labels = LMODES[(LMODES.indexOf(W.labels) + 1) % 3]; $('#btnLabels').textContent = LTXT[W.labels]; };
$('#btnHome').onclick = () => { setGoal(homeOf(cur)); closeCard(); };

// ================= parts list =================
function renderParts() {
  const q = ($('#partsSearch').value || '').toLowerCase();
  $('#partsList').innerHTML = GROUPS.map(([g, ids]) => {
    const list = ids.filter(id => levelHas(id) && INFO[id] && (!q || INFO[id].name.toLowerCase().includes(q)));
    if (!list.length) return '';
    return `<h4>${g}</h4><ul>${list.map(id => `<li><button data-id="${id}">${INFO[id].name}</button></li>`).join('')}</ul>`;
  }).join('');
  const n = GROUPS.flatMap(g => g[1]).filter(id => levelHas(id)).length;
  $('#partsCount').textContent = `${n} parts`;
}
$('#partsSearch').addEventListener('input', renderParts);
$('#partsList').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (!b) return; $('#parts').hidden = true; goToComp(b.dataset.id); });
$('#btnParts').onclick = () => { const p = $('#parts'); p.hidden = !p.hidden; $('#types').hidden = true; };
$('#partsClose').onclick = () => { $('#parts').hidden = true; };

// ================= types gallery =================
$('#typesGrid').innerHTML = TYPES.map((t, i) => `<article class="tcard">${typeSVG(t.key)}<h4>${t.name}${i === 0 ? ' <span class="here">this machine</span>' : ''}</h4><dl><dt>Qubit</dt><dd>${t.qubit}</dd><dt>Runs at</dt><dd>${t.temp}</dd><dt>Strength</dt><dd>${t.plus}</dd><dt>Challenge</dt><dd>${t.minus}</dd><dt>Who builds it</dt><dd>${t.who}</dd></dl></article>`).join('');
$('#btnTypes').onclick = () => { $('#types').hidden = !$('#types').hidden; $('#parts').hidden = true; };
$('#typesClose').onclick = () => { $('#types').hidden = true; };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeCard(); $('#parts').hidden = true; $('#types').hidden = true; } });

// ================= resize & loop =================
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  const bar = $('#taskbar').offsetHeight || 0;
  const cardW = !card.hidden && !mobile() ? card.offsetWidth + 14 : 0; const shift = cardW ? -cardW / 2 : 0;
  const bottom = (!card.hidden && mobile() ? card.offsetHeight : 0) + bar;
  if (shift || bottom) camera.setViewOffset(w, h, -shift, bottom / 2, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix(); if (!card.hidden) resizeDemo();
}
addEventListener('resize', () => { resize(); if (cur && cur.layout && cur.layout(innerWidth < innerHeight ? 3 : 4)) { recalcAnchors(cur); setGoal(homeOf2(cur)); } });
new ResizeObserver(resize).observe(card);

let now = 0, last = performance.now();
function frame(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; now += dt;
  const k = 1 - Math.exp(-dt * 2.2);
  camCur.t.lerp(camGoal.t, k); camCur.r += (camGoal.r - camCur.r) * k; camCur.th += (camGoal.th - camCur.th) * k; camCur.ph += (camGoal.ph - camCur.ph) * k;
  if (idleOrbit && now - lastInput > 4 && !selected) { camGoal.th += dt * 0.05; }
  const { t, r, th, ph } = camCur;
  camera.position.set(t.x + r * Math.sin(ph) * Math.sin(th), t.y + r * Math.cos(ph), t.z + r * Math.sin(ph) * Math.cos(th));
  camera.lookAt(t);
  updateRun(dt);
  if (W.selQ >= 0 && !W.running) { const a = Math.min(Math.PI / 2, now % 6 * 0.6); selQubitVec = [Math.sin(a) * Math.cos(now), Math.sin(a) * Math.sin(now), Math.cos(a)]; }
  if (cur) cur.update(now, dt, W);
  updatePulses(dt);
  hlMats.forEach(m => { m.emissiveIntensity = 0.3 + 0.25 * Math.sin(now * 4); });
  dust.rotation.y += dt * 0.01;
  renderer.render(scene, camera);
  updateLabels();
  if (!card.hidden && selected) { demoT += dt; const [kind, p] = INFO[selected.id].demo; drawDemo(kind, dctx, demoCv.clientWidth, demoCv.clientHeight, demoT, p || {}); }
  requestAnimationFrame(frame);
}

// boot in Basic mode
level = 'basic'; view = 'machine'; show('basic'); setGoal(homeOf(cur), true);
resize();
requestAnimationFrame(t => { last = t; $('#loading').classList.add('done'); requestAnimationFrame(frame); });
// pre-build the other scenes in idle time so switching is instant
const idle = window.requestIdleCallback || (f => setTimeout(f, 600));
['deep', 'chipDeep'].forEach((k, i) => setTimeout(() => idle(() => getScene(k)), 800 + i * 500));
