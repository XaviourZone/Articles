// Magnified quantum processors.
//  mid : 5 transmon qubits with couplers, readout resonators, feedline, drive lines, wire bonds.
//  deep: 7×7 = 49-qubit flip-chip processor with tunable couplers, flux lines, Purcell filters,
//        airbridges, indium bump bonds and a wiring chip with through-silicon vias.
import * as THREE from '../lib/three/three.module.min.js';
import { makeScene, hitBox, canvasTex } from './reg.js';

const C0 = new THREE.Color(0x38d6ff), C1 = new THREE.Color(0xff4f9a), CS = new THREE.Color(0xa98bff);
export function stateColor(v, out = new THREE.Color()) {
  const len = Math.hypot(...v); const z = len > 0.05 ? v[2] / len : 0;
  return z >= 0 ? out.copy(CS).lerp(C0, z) : out.copy(CS).lerp(C1, -z);
}

export function buildChip(glowTex, deep = false) {
  const S = makeScene(deep ? 'chipDeep' : 'chipMid');
  const g = S.group, reg = S.reg;
  const metal = (c, r = 0.3) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.9, roughness: r });
  const goldM = metal(0xe1a74c, 0.25), bondM = metal(0xf5d37a, 0.2);

  // ---------- layout ----------
  let Q = [], COUP = [], SZ, TOP;
  if (!deep) {
    Q = [[-2.2, 0.4], [0, 0.4], [2.2, 0.4], [-1.1, -1.6], [1.1, -1.6]];
    COUP = [[0, 1], [1, 2], [3, 4], [0, 3], [1, 3], [1, 4], [2, 4]];
    SZ = 8.4; TOP = 0.13;
  } else {
    const N = 7, P = 1.45;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) Q.push([(c - 3) * P, (3 - r) * P - 0.25]);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const i = r * N + c; if (c < N - 1) COUP.push([i, i + 1]); if (r < N - 1) COUP.push([i, i + N]); }
    SZ = 10.6; TOP = 0.56;
  }
  const W3 = (x, z, y = TOP) => new THREE.Vector3(x, y, -z);

  // ---------- die texture ----------
  const PX = 2048, s = PX / SZ;
  const X = x => (x + SZ / 2) * s, Z = z => (SZ / 2 - z) * s;
  const resRegions = [], feedRows = [];
  const dieTex = canvasTex(PX, PX, (c) => {
    const gg = c.createLinearGradient(0, 0, PX, PX); gg.addColorStop(0, '#9aa4b8'); gg.addColorStop(0.5, '#c3cad8'); gg.addColorStop(1, '#8590a6');
    c.fillStyle = gg; c.fillRect(0, 0, PX, PX);
    c.fillStyle = 'rgba(25,20,55,0.32)'; for (let x = 20; x < PX; x += 38) for (let y = 20; y < PX; y += 38) c.fillRect(x, y, 4, 4);
    const path = pts => { c.beginPath(); pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); };
    const cpw = (pts, w, gap) => { c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#1b1636'; c.lineWidth = (w + 2 * gap) * s; path(pts); c.stroke(); c.strokeStyle = '#e6ebf5'; c.lineWidth = w * s; path(pts); c.stroke(); };
    const L = deep ? 0.42 : 0.62, Wd = deep ? 0.1 : 0.14;
    if (!deep) {
      cpw([[-4.2, 3.3], [4.2, 3.3]], 0.16, 0.08); feedRows.push(3.3);
      Q.forEach(([qx, qz], i) => {
        const pts = [];
        if (i < 3) { pts.push([qx, qz + 0.62]); let z = qz + 0.85, d = 1; while (z < 2.85) { pts.push([qx - 0.32 * d, z], [qx + 0.32 * d, z]); z += 0.22; d *= -1; } pts.push([qx, 3.05]); resRegions.push([qx, (qz + 3.05) / 2 + 0.3, 0.8, 3.05 - qz - 0.7]); }
        else { const sd = i === 3 ? -1 : 1; pts.push([qx + sd * 0.62, qz]); let x = qx + sd * 0.85, d = 1; while (Math.abs(x) < 3.55) { pts.push([x, qz - 0.3 * d], [x, qz + 0.3 * d]); x += sd * 0.2; d *= -1; } pts.push([sd * 3.75, qz], [sd * 3.75, 3.05]); resRegions.push([(qx + sd * 0.85 + sd * 3.55) / 2, qz, 2.6, 0.8]); }
        cpw(pts, 0.05, 0.035);
      });
      S.xyPaths = [[[-4.2, 0.4], [-2.9, 0.4]], [[0, -4.2], [0, -2.6], [0, -0.35]], [[4.2, 0.4], [2.9, 0.4]], [[-4.2, -2.6], [-2.2, -2.6], [-1.1, -2.35]], [[4.2, -2.6], [2.2, -2.6], [1.1, -2.35]]];
      S.xyPaths.forEach(p => cpw(p, 0.07, 0.05));
      COUP.forEach(([a, b]) => { const [ax, az] = Q[a], [bx, bz] = Q[b], f = 0.28; cpw([[ax + (bx - ax) * f, az + (bz - az) * f], [bx - (bx - ax) * f, bz - (bz - az) * f]], 0.09, 0.05); });
    } else {
      // feedline above each row, resonators from each qubit up to it, Purcell filter at the right end
      for (let r = 0; r < 7; r++) {
        const fz = Q[r * 7][1] + 0.72; feedRows.push(fz);
        cpw([[-5.1, fz], [4.6, fz]], 0.08, 0.04);
        const px = 4.6; const pp = [[px, fz]]; let z = fz, d = 1; for (let k = 0; k < 4; k++) { pp.push([px + 0.25, z + 0.08 * d]); d *= -1; z += 0.0; } cpw([[4.6, fz], [5.1, fz]], 0.2, 0.06);
      }
      Q.forEach(([qx, qz]) => {
        const pts = [[qx + 0.3, qz + 0.3]]; let x = qx + 0.36, d = 1; for (let k = 0; k < 6; k++) { pts.push([x, qz + 0.3 + 0.05 * d], [x + 0.06, qz + 0.3 + 0.05 * d]); x += 0.06; d *= -1; } pts.push([qx + 0.72, qz + 0.68]);
        cpw([[qx + 0.3, qz + 0.3], [qx + 0.45, qz + 0.42], [qx + 0.55, qz + 0.36], [qx + 0.62, qz + 0.5], [qx + 0.68, qz + 0.44], [qx + 0.72, qz + 0.66]], 0.035, 0.025);
        resRegions.push([qx + 0.5, qz + 0.48, 0.5, 0.45]);
      });
      COUP.forEach(([a, b]) => { const [ax, az] = Q[a], [bx, bz] = Q[b]; cpw([[ax + (bx - ax) * 0.3, az + (bz - az) * 0.3], [bx - (bx - ax) * 0.3, bz - (bz - az) * 0.3]], 0.06, 0.035); });
    }
    Q.forEach(([qx, qz]) => {
      const G = deep ? 0.06 : 0.08; c.fillStyle = '#1b1636';
      c.fillRect(X(qx - L - G), Z(qz + Wd / 2 + G), (2 * L + 2 * G) * s, (Wd + 2 * G) * s); c.fillRect(X(qx - Wd / 2 - G), Z(qz + L + G), (Wd + 2 * G) * s, (2 * L + 2 * G) * s);
      c.fillStyle = '#f4f6fb'; c.fillRect(X(qx - L), Z(qz + Wd / 2), 2 * L * s, Wd * s); c.fillRect(X(qx - Wd / 2), Z(qz + L), Wd * s, 2 * L * s);
    });
    if (!deep) { c.fillStyle = '#f2d48a'; for (let k = -3.6; k <= 3.61; k += 0.6) [[k, 4.0], [k, -4.0], [4.0, k], [-4.0, k]].forEach(([x, z]) => c.fillRect(X(x) - 0.12 * s, Z(z) - 0.12 * s, 0.24 * s, 0.24 * s)); }
  });
  const dieMat = new THREE.MeshStandardMaterial({ map: dieTex, metalness: 0.75, roughness: 0.32, emissiveMap: dieTex, emissive: new THREE.Color(0x1a2033) });
  const sideM = new THREE.MeshStandardMaterial({ color: 0x2b2440, metalness: 0.3, roughness: 0.5 });
  const die = new THREE.Group(); g.add(die);
  const dieBox = new THREE.Mesh(new THREE.BoxGeometry(SZ, deep ? 0.12 : 0.25, SZ), [sideM, sideM, dieMat, sideM, sideM, sideM]);
  dieBox.position.y = TOP - (deep ? 0.06 : 0.125); die.add(dieBox); reg('substrate', dieBox);

  // ---------- qubits ----------
  const L3 = deep ? 0.84 : 1.24, W3d = deep ? 0.1 : 0.14;
  const crossGeoA = new THREE.BoxGeometry(L3, 0.05, W3d), crossGeoB = new THREE.BoxGeometry(W3d, 0.05, L3);
  const jjM = new THREE.MeshStandardMaterial({ color: 0xffcf6b, emissive: 0x8a5a10, metalness: 0.8, roughness: 0.3 });
  const qubits = Q.map(([qx, qz], i) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38d6ff, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.3 });
    const cross = new THREE.Group(); cross.add(new THREE.Mesh(crossGeoA, m), new THREE.Mesh(crossGeoB, m));
    cross.position.copy(W3(qx, qz, TOP + 0.03)); die.add(cross); reg('qubit', cross);
    cross.children.forEach(o => { o.userData.qi = i; });
    const jj = new THREE.Mesh(new THREE.BoxGeometry(deep ? 0.08 : 0.12, 0.06, deep ? 0.06 : 0.09), jjM);
    jj.position.copy(W3(qx, qz - L3 / 2 - 0.02, TOP + 0.04)); die.add(jj); reg('jj', jj);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x38d6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.copy(W3(qx, qz, TOP + 0.25)); glow.scale.setScalar(deep ? 1.0 : 1.6); die.add(glow);
    // Bloch sphere above the qubit
    const bs = new THREE.Group(); bs.position.copy(W3(qx, qz, TOP + (deep ? 1.0 : 1.5)));
    const R = deep ? 0.42 : 0.62, lm = new THREE.LineBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.4 });
    const circ = rot => { const pts = []; for (let k = 0; k <= 64; k++) { const t = k / 64 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * R, 0, Math.sin(t) * R)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm); l.rotation.set(...rot); bs.add(l); };
    circ([0, 0, 0]); circ([Math.PI / 2, 0, 0]); circ([0, 0, Math.PI / 2]);
    bs.add(new THREE.Mesh(new THREE.SphereGeometry(R, 24, 12), new THREE.MeshBasicMaterial({ color: 0x5f7dff, transparent: true, opacity: 0.07, depthWrite: false })));
    const am = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38d6ff, emissiveIntensity: 1.2 });
    const arrow = new THREE.Group(); const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), am); shaft.position.y = 0.5;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 12), am); head.position.y = 1; arrow.add(shaft, head); bs.add(arrow);
    bs.visible = false; die.add(bs);
    const ring = new THREE.Mesh(new THREE.RingGeometry(deep ? 0.45 : 0.7, deep ? 0.5 : 0.78, 40), new THREE.MeshBasicMaterial({ color: 0xffc35c, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(W3(qx, qz, TOP + 0.06)); die.add(ring);
    return { pos: W3(qx, qz), m, glow, bs, arrow, head, am, R, ring, v: [0, 0, 1], shown: 0 };
  });

  // ---------- couplers ----------
  const coupM = new THREE.MeshStandardMaterial({ color: 0xe6ebf5, emissive: 0xffd36b, emissiveIntensity: 0, metalness: 0.8, roughness: 0.3 });
  const couplers = COUP.map(([a, b]) => {
    const [ax, az] = Q[a], [bx, bz] = Q[b];
    const len = Math.hypot(bx - ax, bz - az) * (deep ? 0.32 : 0.44);
    const grp = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, deep ? 0.07 : 0.09), coupM); grp.add(bar);
    if (deep) { const sq = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 16), jjM); sq.rotation.x = Math.PI / 2; sq.position.y = 0.03; grp.add(sq); }
    grp.position.copy(W3((ax + bx) / 2, (az + bz) / 2, TOP + 0.03)); grp.rotation.y = Math.atan2(bz - az, bx - ax);
    die.add(grp); reg(deep ? 'tunableCoupler' : 'coupler', grp);
    return { a, b, grp };
  });
  const couplerGlowM = coupM; // shared emissive drives glow

  // ---------- resonators, feedlines (clickable regions) ----------
  resRegions.forEach(([x, z, w, d]) => { const h = hitBox(w, 0.08, d); h.position.copy(W3(x, z, TOP + 0.02)); die.add(h); reg('resonator', h); });
  feedRows.forEach(fz => { const h = hitBox(deep ? 9.7 : 8.4, 0.08, 0.22); h.position.copy(W3(deep ? -0.25 : 0, fz, TOP + 0.02)); die.add(h); reg('feedline', h); });
  if (deep) feedRows.forEach(fz => { const h = hitBox(0.6, 0.1, 0.4); h.position.copy(W3(4.85, fz, TOP + 0.02)); die.add(h); reg('purcell', h); });

  // ---------- airbridges (deep) ----------
  if (deep) {
    const ab = new THREE.Group(); die.add(ab);
    const geo = new THREE.TorusGeometry(0.06, 0.015, 6, 10, Math.PI);
    const abM = metal(0xdfe5f0, 0.25);
    feedRows.forEach(fz => { for (let x = -4.8; x < 4.6; x += 0.48) { const m = new THREE.Mesh(geo, abM); m.position.copy(W3(x, fz, TOP)); m.rotation.y = Math.PI / 2; ab.add(m); } });
    reg('airbridge', ab);
  }

  // ---------- mid: drive lines + wire bonds + package ----------
  let xyCurves = [], resCurves = [];
  const toCurve = (pts, y) => { const cp = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(W3(...pts[i - 1], y), W3(...pts[i], y))); return cp; };
  if (!deep) {
    S.xyPaths.forEach(pts => {
      for (let i = 1; i < pts.length; i++) {
        const a = W3(...pts[i - 1], TOP + 0.02), b = W3(...pts[i], TOP + 0.02); const len = a.distanceTo(b);
        const h = hitBox(len + 0.1, 0.08, 0.2); h.position.copy(a.clone().lerp(b, 0.5)); h.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); die.add(h); reg('xyLine', h);
      }
    });
    xyCurves = S.xyPaths.map(p => toCurve(p, TOP + 0.08));
    resCurves = Q.map(([qx, qz], i) => toCurve(i < 3 ? [[qx, 3.3], [qx, 3.05], [qx, qz + 0.6]] : [[i === 3 ? -3.75 : 3.75, 3.3], [i === 3 ? -3.75 : 3.75, qz], [qx, qz]], TOP + 0.08));
  } else {
    // XY and flux lines live on the wiring chip underneath; pulses rise through the bumps
    xyCurves = Q.map(([qx, qz]) => { const cp = new THREE.CurvePath(); cp.add(new THREE.LineCurve3(new THREE.Vector3(qx > 0 ? 6 : -6, 0.14, -qz), new THREE.Vector3(qx, 0.14, -qz))); cp.add(new THREE.LineCurve3(new THREE.Vector3(qx, 0.14, -qz), W3(qx, qz, TOP + 0.08))); return cp; });
    resCurves = Q.map(([qx, qz]) => toCurve([[-5.1, qz + 0.72], [qx + 0.72, qz + 0.72], [qx + 0.3, qz + 0.3]], TOP + 0.08));
  }

  const pkg = new THREE.Group(); g.add(pkg);
  const base = deep ? 12.8 : SZ;
  const fw = 2.0, outer = base / 2 + 0.8 + fw / 2, span = base + 2 * (0.8 + fw);
  [[0, outer, span, fw], [0, -outer, span, fw], [outer, 0, fw, base + 1.6], [-outer, 0, fw, base + 1.6]].forEach(([x, z, w, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), goldM); m.position.set(x, -0.05, z); pkg.add(m); });
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(span, 0.1, span), new THREE.MeshStandardMaterial({ color: 0x0f1a14, metalness: 0.3, roughness: 0.6 })); pcb.position.y = -0.22; pkg.add(pcb);
  reg('chipPackage', pkg);
  const cons = new THREE.Group(); g.add(cons);
  for (let k = 0; k < (deep ? 10 : 6); k++) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([sx, sz]) => {
    const off = (k - ((deep ? 10 : 6) - 1) / 2) * (span / (deep ? 11 : 7));
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 14), metal(0xd3d8e0, 0.2));
    m.position.set(sx ? sx * outer : off, 0.4, sz ? sz * outer : off); cons.add(m);
  });
  reg('connectors', cons);

  // wire bonds from the (die or wiring chip) edge to the package
  const bonds = new THREE.Group(); g.add(bonds);
  const edge = deep ? 6.3 : 4.0, bondY = deep ? 0.12 : TOP;
  for (let k = -edge + 0.4; k <= edge - 0.39; k += deep ? 0.5 : 0.6) [[k, edge], [k, -edge], [edge, k], [-edge, k]].forEach(([x, z]) => {
    const nx = Math.abs(x) > edge - 0.1 ? Math.sign(x) : 0, nz = Math.abs(z) > edge - 0.1 ? Math.sign(z) : 0;
    const a = new THREE.Vector3(x, bondY, -z), b = new THREE.Vector3(x + nx * 1.2, 0.22, -(z + nz * 1.2)); const m = a.clone().lerp(b, 0.4); m.y = bondY + 0.6;
    bonds.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 12, 0.02, 5), bondM));
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.22), goldM); pad.position.copy(a); bonds.add(pad);
  });
  reg('wireBonds', bonds);

  // ---------- deep: wiring chip, bumps, flux/xy regions ----------
  let explodeTarget = 0, explode = 0;
  if (deep) {
    const ipTex = canvasTex(2048, 2048, (c, w) => {
      c.fillStyle = '#2a2142'; c.fillRect(0, 0, w, w);
      const sc = w / 12.8, P = (x, z) => [(x + 6.4) * sc, (6.4 - z) * sc];
      Q.forEach(([qx, qz]) => {
        const [x, y] = P(qx, qz); const ex = qx > 0 ? w - 10 : 10;
        c.strokeStyle = 'rgba(80,190,255,.9)'; c.lineWidth = 6; c.beginPath(); c.moveTo(ex, y - 10); c.lineTo(x, y - 10); c.stroke();
        c.strokeStyle = 'rgba(90,230,160,.9)'; c.beginPath(); c.moveTo(ex, y + 10); c.lineTo(x, y + 10); c.stroke();
        c.fillStyle = '#e8eefc'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill();
      });
      c.fillStyle = 'rgba(240,200,120,.7)'; for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) { c.beginPath(); c.arc(40 + i * 76, 40 + j * 76, 5, 0, 7); c.fill(); }
    });
    const ipM = new THREE.MeshStandardMaterial({ map: ipTex, metalness: 0.5, roughness: 0.45 });
    const ip = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.24, 12.8), [sideM, sideM, ipM, sideM, sideM, sideM]); ip.position.y = 0; g.add(ip); reg('interposer', ip);
    Q.forEach(([qx, qz]) => {
      const hx = hitBox(0.9, 0.06, 0.12); hx.position.set(qx + (qx > 0 ? 0.45 : -0.45), 0.13, -qz + 0.05); g.add(hx); reg('xyLine', hx);
      const hf = hitBox(0.9, 0.06, 0.12); hf.position.set(qx + (qx > 0 ? 0.45 : -0.45), 0.13, -qz - 0.05); g.add(hf); reg('fluxLine', hf);
    });
    const bumpGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 10);
    const n = 14, bumps = new THREE.InstancedMesh(bumpGeo, new THREE.MeshStandardMaterial({ color: 0xc9b6ff, metalness: 0.8, roughness: 0.3 }), n * n);
    S.bumps = { mesh: bumps, n }; g.add(bumps); reg('bumpBonds', bumps);
  }
  const setBumps = () => {
    if (!S.bumps) return; const { mesh, n } = S.bumps; const m4 = new THREE.Matrix4(), top = die.position.y + TOP - 0.12, h = top - 0.12;
    let k = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -5 + i * 10 / (n - 1), z = -5 + j * 10 / (n - 1); m4.makeScale(1, Math.max(0.05, h), 1).setPosition(x, 0.12 + h / 2, z); mesh.setMatrixAt(k++, m4); }
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
  };
  setBumps();

  S.home = deep ? { t: [0, 0.4, 0], r: 19, th: 0.2, ph: 0.85 } : { t: [0, 0.2, 0], r: 13.5, th: 0.18, ph: 0.75 };
  S.qubits = qubits; S.xyCurves = xyCurves; S.resCurves = resCurves; S.deep = deep;
  S.runQubits = deep ? [23, 24, 25] : [0, 1, 2];
  S.setExplode = on => { explodeTarget = on ? 1 : 0; };

  const tmp = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  S.update = (t, dt, W) => {
    if (deep) {
      const prev = explode; explode += (explodeTarget - explode) * Math.min(1, dt * 3);
      if (Math.abs(prev - explode) > 1e-4) { die.position.y = explode * 3.2; setBumps(); }
    }
    qubits.forEach((q, i) => {
      const target = W.chipBloch(i);
      const k = 1 - Math.exp(-dt * 4); for (let j = 0; j < 3; j++) q.v[j] += (target[j] - q.v[j]) * k;
      stateColor(q.v, tmp);
      const active = W.chipActive(i), pulse = 0.75 + 0.25 * Math.sin(t * 2.2 + i);
      q.m.emissive.copy(tmp); q.m.emissiveIntensity = active ? 0.95 * pulse : 0.35;
      q.glow.material.color.copy(tmp); q.glow.material.opacity = active ? 0.7 * pulse : 0.18;
      const show = W.chipBlochShow(i) ? 1 : 0; q.shown += (show - q.shown) * Math.min(1, dt * 5);
      q.bs.visible = q.shown > 0.02; q.bs.scale.setScalar(0.5 + 0.5 * q.shown);
      if (q.bs.visible) {
        q.am.emissive.copy(tmp); dir.set(q.v[0], q.v[2], -q.v[1]); const L = dir.length();
        if (L > 0.01) q.arrow.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        q.arrow.scale.set(1, Math.max(0.001, L * q.R), 1); q.head.scale.set(1, 1 / Math.max(L * q.R, 0.15), 1); q.head.visible = L > 0.12;
      }
      if (W.readoutOn && active) { const ph = (t * 0.9 + i * 0.15) % 1; q.ring.scale.setScalar(0.6 + ph * 1.4); q.ring.material.opacity = (1 - ph) * 0.9; } else q.ring.material.opacity *= 0.9;
    });
    couplerGlowM.emissiveIntensity += ((W.couplersOn ? 0.8 + 0.4 * Math.sin(t * 6) : 0) - couplerGlowM.emissiveIntensity) * Math.min(1, dt * 6);
  };
  return S;
}
