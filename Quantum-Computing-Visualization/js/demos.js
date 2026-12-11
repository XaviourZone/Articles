// Mini "how it works" animations shown in the component card. draw(kind, ctx, w, h, t, params)
const K = { ink: '#e9eefc', sub: '#93a0c0', faint: 'rgba(160,180,230,0.2)', gold: '#f2c063', q0: '#38d6ff', q1: '#ff4f9a', sup: '#a98bff', good: '#58e6a6', hot: '#ff7a3c', cold: '#47c8ff' };
const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
const TAU = Math.PI * 2;

function T(c, s, x, y, o = {}) {
  c.font = `${o.w || 500} ${o.s || 12}px ${o.mono ? '"JetBrains Mono", monospace' : 'Inter, system-ui, sans-serif'}`;
  c.fillStyle = o.c || K.ink; c.textAlign = o.a || 'left'; c.textBaseline = 'middle'; c.fillText(s, x, y);
}
function box(c, x, y, w, h, fill, stroke, r = 8) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.stroke(); } }
function dot(c, x, y, r, col) { const g = c.createRadialGradient(x, y, 0, x, y, r * 2.5); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2.5, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 0.5, 0, TAU); c.fill(); }
function wave(c, x0, x1, y, f, col, opt = {}) {
  c.strokeStyle = col; c.lineWidth = opt.lw || 1.8; c.beginPath();
  for (let x = x0; x <= x1; x += 1.5) {
    const u = (x - x0) / (x1 - x0);
    let v = f(u);
    if (opt.noise) v += (Math.sin(x * 12.9898 + opt.t * 40) * 43758.5453 % 1) * opt.noise;
    x === x0 ? c.moveTo(x, y - v) : c.lineTo(x, y - v);
  }
  c.stroke(); c.lineWidth = 1;
}
const rnd = (i) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
function proj(v, A = 0.62, E = 0.32) { const [x, y, z] = v; const h = -x * Math.sin(A) + y * Math.cos(A); const d = x * Math.cos(A) + y * Math.sin(A); return [h, -(z * Math.cos(E) - d * Math.sin(E)), d]; }
function rotate(v, k, a) { const [kx, ky, kz] = k, [x, y, z] = v, c = Math.cos(a), s = Math.sin(a), d = kx * x + ky * y + kz * z; return [x * c + (ky * z - kz * y) * s + kx * d * (1 - c), y * c + (kz * x - kx * z) * s + ky * d * (1 - c), z * c + (kx * y - ky * x) * s + kz * d * (1 - c)]; }
export function bloch(c, cx, cy, R, v, col = K.q0, labels = true) {
  c.fillStyle = 'rgba(100,130,255,0.08)'; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(150,175,255,0.45)'; c.stroke();
  c.beginPath(); for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU; const [hx, hy] = proj([Math.cos(a), Math.sin(a), 0]); k ? c.lineTo(cx + hx * R, cy + hy * R) : c.moveTo(cx + hx * R, cy + hy * R); } c.strokeStyle = 'rgba(150,175,255,0.3)'; c.stroke();
  c.beginPath(); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
  if (labels) { T(c, '|0⟩', cx, cy - R - 9, { a: 'center', s: 11, c: K.sub, mono: 1 }); T(c, '|1⟩', cx, cy + R + 9, { a: 'center', s: 11, c: K.sub, mono: 1 }); }
  const [hx, hy] = proj(v); c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + hx * R, cy + hy * R); c.stroke(); c.lineWidth = 1;
  dot(c, cx + hx * R, cy + hy * R, 4, col);
}
const colZ = z => z > 0.35 ? K.q0 : z < -0.35 ? K.q1 : K.sup;
function arrow(c, x0, y0, x1, y1, col) { c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); const a = Math.atan2(y1 - y0, x1 - x0); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - 8 * Math.cos(a - 0.4), y1 - 8 * Math.sin(a - 0.4)); c.lineTo(x1 - 8 * Math.cos(a + 0.4), y1 - 8 * Math.sin(a + 0.4)); c.fill(); c.lineWidth = 1; }
function bars(c, x, y, w, h, vals, labels, hi = -1, fmt) {
  const n = vals.length, g = 6, bw = (w - g * (n - 1)) / n, mx = Math.max(...vals, 0.0001);
  vals.forEach((v, i) => { const bh = v / mx * (h - 28); box(c, x + i * (bw + g), y + h - 14 - bh, bw, Math.max(1, bh), i === hi ? K.gold : K.sup, null, 3); T(c, labels[i], x + i * (bw + g) + bw / 2, y + h - 4, { a: 'center', s: 10, c: K.sub, mono: 1 }); if (fmt) T(c, fmt(v), x + i * (bw + g) + bw / 2, y + h - 22 - bh, { a: 'center', s: 10 }); });
}

const D = {
  switch(c, w, h, t) {
    const on = Math.floor(t / 1.5) % 2;
    T(c, 'Bit', w * 0.22, 14, { a: 'center', s: 12, w: 700 }); T(c, 'Qubit', w * 0.7, 14, { a: 'center', s: 12, w: 700 });
    box(c, w * 0.12, h * 0.28, w * 0.2, h * 0.55, 'rgba(40,50,90,.8)', K.faint, 10);
    box(c, w * 0.14, on ? h * 0.3 : h * 0.56, w * 0.16, h * 0.25, on ? K.q1 : K.q0, null, 8);
    T(c, on ? '1' : '0', w * 0.22, on ? h * 0.425 : h * 0.685, { a: 'center', s: 18, w: 800, c: '#0b0f1d' });
    const th = (Math.sin(t * 0.8) + 1) / 2 * Math.PI, ph = t * 1.3;
    const v = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    bloch(c, w * 0.7, h * 0.56, Math.min(h * 0.32, w * 0.18), v, colZ(v[2]));
    T(c, 'only 0 or 1', w * 0.22, h - 8, { a: 'center', s: 11, c: K.sub }); T(c, 'any direction', w * 0.7, h - 8, { a: 'center', s: 11, c: K.sub });
  },
  measure(c, w, h, t) {
    const cyc = t % 4, k = Math.floor(t / 4), res = rnd(k + 2) < 0.5 ? 1 : -1;
    const v = cyc < 2.6 ? [Math.cos(t * 2), Math.sin(t * 2), 0] : [0, 0, res];
    if (cyc > 2.6 && cyc < 2.8) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, w, h); }
    bloch(c, w * 0.3, h * 0.55, Math.min(h * 0.34, w * 0.2), v, colZ(v[2]));
    T(c, cyc < 2.6 ? 'Superposition…' : `Measured: ${res > 0 ? 0 : 1}`, w * 0.56, h * 0.25, { s: 14, w: 700, c: cyc < 2.6 ? K.sup : res > 0 ? K.q0 : K.q1 });
    let n0 = 0; for (let i = 0; i <= k; i++) if (rnd(i + 2) < 0.5) n0++;
    T(c, `Tally: 0 → ${n0}   1 → ${k + 1 - n0}`, w * 0.56, h * 0.5, { s: 12, mono: 1 });
    T(c, 'each look is random; counts → %', w * 0.56, h * 0.72, { s: 11, c: K.sub });
  },
  scale(c, w, h, t) {
    const n = 1 + Math.floor(t / 0.9) % 10, N = 2 ** n;
    T(c, `${n} qubit${n > 1 ? 's' : ''} → ${N.toLocaleString()} possibilities`, 10, 14, { s: 13, w: 700, c: K.gold });
    const cols = Math.ceil(Math.sqrt(N * (w - 20) / (h - 30))), rows = Math.ceil(N / cols), cell = Math.min((w - 20) / cols, (h - 30) / rows);
    for (let i = 0; i < N; i++) { c.fillStyle = `hsl(${200 + i / N * 140},85%,62%)`; c.fillRect(10 + (i % cols) * cell, 26 + Math.floor(i / cols) * cell, Math.max(1, cell - 1), Math.max(1, cell - 1)); }
  },
  grover(c, w, h, t) {
    const steps = [[1, 0, 0, 0, 0, 0, 0, 0], Array(8).fill(0.354), [0.354, 0.354, 0.354, 0.354, 0.354, -0.354, 0.354, 0.354], [0.177, 0.177, 0.177, 0.177, 0.177, 0.884, 0.177, 0.177], [0.177, 0.177, 0.177, 0.177, 0.177, -0.884, 0.177, 0.177], [-0.088, -0.088, -0.088, -0.088, -0.088, 0.972, -0.088, -0.088]];
    const names = ['Start', 'Superposition (H)', 'Oracle marks 101', 'Diffuser → 78%', 'Oracle again', 'Diffuser → 94.5%'];
    const i = Math.floor(t / 1.6) % steps.length; const a = steps[i];
    T(c, names[i], 10, 14, { s: 13, w: 700, c: K.gold });
    const base = h * 0.58, bw = (w - 20 - 7 * 6) / 8;
    c.strokeStyle = K.faint; c.beginPath(); c.moveTo(10, base); c.lineTo(w - 10, base); c.stroke();
    a.forEach((v, k) => { const bh = v * h * 0.38; box(c, 10 + k * (bw + 6), bh >= 0 ? base - bh : base, bw, Math.max(1.5, Math.abs(bh)), k === 5 ? K.gold : v < 0 ? K.q1 : K.q0, null, 3); T(c, k.toString(2).padStart(3, '0'), 10 + k * (bw + 6) + bw / 2, h - 8, { a: 'center', s: 10, mono: 1, c: k === 5 ? K.gold : K.sub }); });
  },
  decay(c, w, h, t) {
    const tt = t % 7, r = Math.exp(-tt / 2.4), z = 1 - Math.exp(-tt / 4);
    const v = [r * Math.cos(tt * 4), r * Math.sin(tt * 4), z * 0.9];
    bloch(c, w * 0.3, h * 0.55, Math.min(h * 0.34, w * 0.2), v, colZ(v[2]));
    for (let i = 0; i < 6; i++) { const k = (t * 0.7 + i / 6) % 1; dot(c, w * 0.3 + Math.cos(i * 1.1) * (1 - k) * w * 0.28, h * 0.55 + Math.sin(i * 1.1) * (1 - k) * h * 0.4, 2.5, K.hot); }
    T(c, 'Heat & noise hit the qubit', w * 0.58, h * 0.3, { s: 12, w: 600, c: K.hot }); T(c, `coherence left: ${Math.round(r * 100)}%`, w * 0.58, h * 0.52, { s: 12, mono: 1 });
  },
  cold(c, w, h, t) {
    const hot = Math.floor(t / 3) % 2 === 0; T(c, hot ? 'Room temperature: wild jiggling' : '10 mK: almost still', 10, 14, { s: 12, w: 700, c: hot ? K.hot : K.cold });
    box(c, 10, 26, w * 0.68, h - 34, null, K.faint, 8);
    for (let i = 0; i < 24; i++) { const sp = hot ? 3 : 0.15; const x = 18 + ((rnd(i) * (w * 0.68 - 16) + Math.sin(t * sp * 3 + i) * (hot ? 18 : 1)) % (w * 0.68 - 16)); const y = 34 + ((rnd(i + 9) * (h - 50) + Math.cos(t * sp * 2.3 + i) * (hot ? 14 : 1)) % (h - 50)); dot(c, x, y, 2.5, hot ? K.hot : K.cold); }
    const tx = w * 0.82; box(c, tx, 30, 16, h - 44, 'rgba(60,70,120,.5)', null, 8); const lvl = hot ? 0.9 : 0.08; box(c, tx, 30 + (h - 44) * (1 - lvl), 16, (h - 44) * lvl, hot ? K.hot : K.cold, null, 8);
    T(c, hot ? '300 K' : '0.01 K', tx + 24, h / 2, { s: 11, mono: 1 });
  },
  qec(c, w, h, t) {
    const ph = t % 5, err = ph > 1.2 && ph < 3.8, fixed = ph >= 3.8; const bad = 2;
    T(c, err ? (ph < 2.4 ? 'An error flips a data qubit' : 'Checks next to it light up') : fixed ? 'Decoder fixes it' : 'Data qubits agree', 10, 14, { s: 12, w: 700, c: err ? K.q1 : K.good });
    const n = 5, gap = (w - 40) / (n - 1), y = h * 0.6;
    for (let i = 0; i < n; i++) { const isBad = err && i === bad; c.fillStyle = isBad ? K.q1 : K.q0; c.beginPath(); c.arc(20 + i * gap, y, 12, 0, TAU); c.fill(); T(c, isBad ? '1' : '0', 20 + i * gap, y, { a: 'center', s: 12, w: 800, c: '#0b0f1d' }); }
    for (let i = 0; i < n - 1; i++) { const lit = err && ph > 2.4 && (i === bad - 1 || i === bad); box(c, 20 + i * gap + gap / 2 - 8, y - 40, 16, 16, lit ? K.gold : 'rgba(80,95,160,.7)', null, 3); }
    T(c, 'checks', w / 2, y - 54, { a: 'center', s: 10, c: K.sub });
  },
  loopd(c, w, h, t) {
    const st = ['Laptop', 'Compiler', 'Pulses', 'Fridge', 'Qubits', 'Amplify', 'Answer'];
    const k = (t * 0.5) % st.length, ai = Math.floor(k);
    st.forEach((s, i) => { const x = 14 + i * (w - 28) / (st.length - 1); const on = i === ai; c.fillStyle = on ? K.gold : 'rgba(80,95,150,.8)'; c.beginPath(); c.arc(x, h * 0.45, on ? 9 : 6, 0, TAU); c.fill(); T(c, s, x, h * 0.45 + (i % 2 ? -22 : 22), { a: 'center', s: 10.5, w: on ? 700 : 500, c: on ? K.gold : K.ink }); });
    const x = 14 + k * (w - 28) / (st.length - 1); dot(c, x, h * 0.45, 4, K.q0);
  },
  pc(c, w, h, t) {
    const ph = (t % 9) / 9;
    box(c, 10, 10, w * 0.55, h - 20, 'rgba(10,14,30,.9)', K.faint);
    const lines = ['qc = QuantumCircuit(3)', 'qc.h([0,1,2])', 'oracle(qc, "101")', 'diffuser(qc)', 'qc.measure_all()', 'run(qc, shots=1000)'];
    lines.forEach((l, i) => T(c, l, 20, 28 + i * 18, { s: 11, mono: 1, c: ph * 6 > i ? K.ink : 'rgba(233,238,252,.25)' }));
    const x = w * 0.62;
    const st = ph < 0.35 ? 'Writing the circuit' : ph < 0.55 ? 'Compiling → native gates' : ph < 0.75 ? 'Running on the QPU…' : 'Result';
    T(c, st, x, 22, { s: 12, w: 600, c: K.gold });
    if (ph > 0.75) bars(c, x, 32, w - x - 10, h - 40, [6, 4, 6, 9, 10, 945, 12, 8], ['0', '1', '2', '3', '4', '5', '6', '7'], 5);
    else if (ph > 0.35) { for (let i = 0; i < 5; i++) box(c, x + i * 22, 50 + (i % 3) * 24, 18, 16, ph > 0.55 ? K.sup : 'rgba(80,95,150,.8)', null, 4); }
  },
  dac(c, w, h, t) {
    T(c, 'Digital samples → smooth analogue pulse', 10, 14, { s: 12, w: 600 });
    const y = h * 0.6, n = 32, x0 = 16, x1 = w - 16;
    const env = u => Math.exp(-((u - 0.5) ** 2) / 0.02) * (h * 0.35);
    const k = (t % 4) / 4;
    for (let i = 0; i < n; i++) { const u = i / (n - 1); const x = x0 + u * (x1 - x0); if (u > k) break; c.fillStyle = K.gold; c.fillRect(x - 2, y - env(u), 4, env(u)); }
    wave(c, x0, x0 + (x1 - x0) * k, y, u => env(u * k / (k || 1) * 1) * 0 + env(u * k), K.q0);
    T(c, 'I(t), Q(t) envelopes · ~2 GS/s', 10, h - 10, { s: 11, c: K.sub, mono: 1 });
  },
  sine(c, w, h, t) { T(c, 'Steady carrier · ~5 GHz (slowed down)', 10, 14, { s: 12, w: 600 }); wave(c, 10, w - 10, h * 0.55, u => Math.sin(u * 40 - t * 6) * h * 0.25, K.q0); T(c, 'phase locked to 10 MHz reference', 10, h - 10, { s: 11, c: K.sub }); },
  mixer(c, w, h, t, p) {
    const down = p && p.down;
    const env = u => Math.exp(-((u - 0.5) ** 2) / 0.025);
    const rows = down ? [['GHz signal in', u => env(u) * Math.sin(u * 70 - t * 4), K.q0], ['× local oscillator', u => Math.sin(u * 64 - t * 4), K.sup], ['= slow envelope out', u => env(u) * Math.sin(u * 6), K.gold]]
      : [['Envelope (from AWG)', u => env(u), K.gold], ['× carrier (LO)', u => Math.sin(u * 60 - t * 4), K.sup], ['= microwave pulse', u => env(u) * Math.sin(u * 60 - t * 4), K.q0]];
    rows.forEach(([l, f, col], i) => { const y = 22 + i * (h - 26) / 3 + (h - 26) / 6; T(c, l, 10, y - 16, { s: 11, c: K.sub }); wave(c, 10, w - 10, y + 6, f2 => f(f2) * 12, col); });
  },
  twoport(c, w, h, t, p) {
    T(c, p.title || '', 10, 14, { s: 12, w: 600 });
    const y = h * 0.58, bx = w * 0.42, bw = w * 0.16;
    box(c, bx, y - 26, bw, 52, 'rgba(60,70,130,.6)', K.gold, 8);
    const sig = (amp, noise, hf, mode) => u => {
      let v = Math.sin(u * 18 - t * 5) * amp * 22;
      if (noise) v += (rnd(Math.floor(u * 80) + Math.floor(t * 12)) - 0.5) * noise * 44;
      if (hf) v += Math.sin(u * 160 - t * 20) * hf * 10;
      return v;
    };
    wave(c, 10, bx - 6, y, sig(p.inAmp, p.inNoise, (p.hf || p.lowpass || p.bandpass) ? 0.8 : 0), K.q1);
    wave(c, bx + bw + 6, w - 10, y, sig(p.outAmp, p.outNoise || 0, 0), K.q0);
    if (p.reverse) { const k = (t % 2) / 2; dot(c, w - 10 - k * (w - bx - bw - 20), y + 30, 4, K.q1); T(c, 'backward noise → absorbed', bx + bw / 2, h - 10, { a: 'center', s: 11, c: K.sub }); }
    T(c, 'in', 10, y - 32, { s: 11, c: K.sub }); T(c, 'out', w - 10, y - 32, { s: 11, c: K.sub, a: 'right' });
  },
  flow(c, w, h, t, p) {
    T(c, p.title || '', 10, 14, { s: 12, w: 600 });
    const y = h * 0.55; c.strokeStyle = p.gas ? 'rgba(120,200,255,.5)' : 'rgba(180,190,210,.6)'; c.lineWidth = 6; c.beginPath(); c.moveTo(16, y); c.lineTo(w - 16, y); c.stroke(); c.lineWidth = 1;
    for (let i = 0; i < 6; i++) { let k = ((t * 0.4 + i / 6) % 1); if (p.up) k = 1 - k; dot(c, 16 + k * (w - 32), y, 4, p.gas ? K.cold : p.up ? K.good : K.gold); }
  },
  stages(c, w, h, t, p) {
    const S = [['300 K', 'Top flange'], ['50 K', '50 K plate'], ['4 K', '4 K plate'], ['0.8 K', 'Still'], ['100 mK', 'Cold plate'], ['10 mK', 'Mixing chamber']];
    const rh = (h - 10) / S.length;
    S.forEach(([tmp, n], i) => {
      const y = 5 + i * rh, on = p && p.focus === i;
      const col = `hsl(${20 + i * 38},85%,${on ? 60 : 40}%)`;
      box(c, 10, y + 2, w * 0.5, rh - 4, on ? col : 'rgba(40,50,90,.7)', on ? '#fff' : null, 5);
      T(c, n, 18, y + rh / 2, { s: 11.5, w: on ? 700 : 500, c: on ? '#0b0f1d' : K.ink });
      T(c, tmp, w * 0.5 + 22, y + rh / 2, { s: 12, w: 700, c: col, mono: 1 });
    });
    const k = (t % 3) / 3; arrow(c, w - 22, h - 10 - k * (h - 30), w - 22, h - 26 - k * (h - 30), K.hot); T(c, 'heat out ↑', w - 12, 10, { s: 10, c: K.hot, a: 'right' });
  },
  bloch(c, w, h, t, p) {
    const g = (p && p.gate) || 'H'; const k = ease(((t % 5) - 0.6) / 2.2);
    let v;
    if (g === 'tilt') { const th = Math.min(Math.PI / 2, ease((t % 6) / 2.5) * Math.PI / 2); v = [Math.sin(th) * Math.cos(t), Math.sin(th) * Math.sin(t), Math.cos(th)]; }
    else v = rotate([0, 0, 1], g === 'X' ? [1, 0, 0] : [Math.SQRT1_2, 0, Math.SQRT1_2], Math.PI * k);
    bloch(c, w * 0.3, h * 0.52, Math.min(h * 0.36, w * 0.2), v, colZ(v[2]));
    const p1 = (1 - v[2]) / 2;
    T(c, g === 'tilt' ? 'Arrow = qubit state' : `${g} pulse: |0⟩ → ${g === 'X' ? '|1⟩' : '(|0⟩+|1⟩)/√2'}`, w * 0.58, 22, { s: 12, w: 600 });
    [['P(0)', 1 - p1, K.q0], ['P(1)', p1, K.q1]].forEach(([l, pr, col], i) => { const x = w * 0.6 + i * 50, bh = h * 0.5; box(c, x, h * 0.3, 34, bh, 'rgba(60,70,120,.5)', null, 4); box(c, x, h * 0.3 + bh * (1 - pr), 34, bh * pr, col, null, 4); T(c, Math.round(pr * 100) + '%', x + 17, h * 0.3 - 8, { a: 'center', s: 11, w: 600 }); T(c, l, x + 17, h * 0.85, { a: 'center', s: 10, c: K.sub, mono: 1 }); });
  },
  coin(c, w, h, t) {
    const sp = (t % 4) < 3; const ang = sp ? t * 9 : 0;
    const cx = w * 0.3, cy = h * 0.5, r = h * 0.3;
    c.save(); c.translate(cx, cy); c.scale(Math.cos(ang), 1); c.fillStyle = Math.cos(ang) > 0 ? K.q0 : K.q1; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.restore();
    T(c, sp ? 'spinning: both 0 and 1' : 'landed: 0', w * 0.56, h * 0.4, { s: 13, w: 700, c: sp ? K.sup : K.q0 });
    T(c, sp ? '50% / 50% until you look' : 'measurement picks one', w * 0.56, h * 0.6, { s: 12, c: K.sub });
  },
  bell(c, w, h, t) {
    const n = Math.floor(t * 2) % 12; T(c, 'Entangled pair: results always match', 10, 14, { s: 12, w: 600 });
    for (let i = 0; i <= n; i++) { const r = rnd(i + 3) < 0.5 ? '00' : '11'; T(c, r, 16 + (i % 6) * ((w - 30) / 6), 44 + Math.floor(i / 6) * 28, { s: 15, w: 700, mono: 1, c: r === '00' ? K.q0 : K.q1 }); }
    T(c, 'never 01 or 10', 10, h - 12, { s: 12, c: K.gold });
  },
  interfere(c, w, h, t) {
    [['Right answer: waves add', 0, K.good], ['Wrong answers: waves cancel', Math.PI, K.q1]].forEach(([l, ph, col], r) => {
      const y = 14 + r * h / 2; T(c, l, 10, y, { s: 12, w: 600 }); const m = y + h * 0.24;
      wave(c, 10, w - 10, m, u => Math.sin(u * 20 - t * 3) * 8, 'rgba(56,214,255,.45)');
      wave(c, 10, w - 10, m, u => Math.sin(u * 20 - t * 3 + ph) * 8, 'rgba(169,139,255,.45)');
      wave(c, 10, w - 10, m, u => ph ? 0 : Math.sin(u * 20 - t * 3) * 16, col, { lw: 2.6 });
    });
  },
  shots(c, w, h, t) {
    const n = Math.min(1000, Math.floor((t % 7) * 220)); const P = [6, 4, 6, 9, 10, 945, 12, 8]; const cnt = P.map(p => Math.round(p * n / 1000));
    T(c, `Shots: ${n} / 1000`, 10, 14, { s: 12, w: 600 }); T(c, 'answer: 101', w - 10, 14, { s: 12, c: K.gold, a: 'right' });
    bars(c, 10, 22, w - 20, h - 24, cnt, ['000', '001', '010', '011', '100', '101', '110', '111'], 5, v => v);
  },
  dispersive(c, w, h, t) {
    const st = Math.floor(t / 2.5) % 2; T(c, `Qubit in |${st}⟩: resonator dip moves`, 10, 14, { s: 12, w: 600 });
    const L = 14, R = w - 14, B = h - 22, Tp = 28;
    const curve = (f0, col, a) => { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); for (let x = L; x <= R; x++) { const f = (x - L) / (R - L); const y = Tp + (B - Tp) * (1 - 0.85 / (1 + ((f - f0) / 0.04) ** 2)); x === L ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); c.globalAlpha = 1; c.lineWidth = 1; };
    curve(0.42, K.q0, st ? 0.25 : 1); curve(0.58, K.q1, st ? 1 : 0.25);
    c.strokeStyle = K.gold; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(L + 0.5 * (R - L), Tp - 6); c.lineTo(L + 0.5 * (R - L), B); c.stroke(); c.setLineDash([]);
    T(c, 'probe tone', L + 0.5 * (R - L), B + 12, { a: 'center', s: 10.5, c: K.gold }); T(c, 'frequency →', R, B + 12, { a: 'right', s: 10, c: K.sub });
  },
  adc(c, w, h, t) {
    T(c, 'Each shot → one point. Two clouds = 0 and 1', 10, 14, { s: 12, w: 600 });
    const cx = w * 0.5, cy = h * 0.58; c.strokeStyle = K.faint; c.beginPath(); c.moveTo(20, cy); c.lineTo(w - 20, cy); c.moveTo(cx, 26); c.lineTo(cx, h - 8); c.stroke();
    T(c, 'I', w - 18, cy - 8, { s: 10, c: K.sub }); T(c, 'Q', cx + 6, 30, { s: 10, c: K.sub });
    const n = Math.floor((t % 6) * 40);
    for (let i = 0; i < n; i++) { const one = rnd(i) < 0.5; const gx = (rnd(i + 99) + rnd(i + 7) - 1) * 16, gy = (rnd(i + 51) + rnd(i + 13) - 1) * 16; c.fillStyle = one ? K.q1 : K.q0; c.fillRect(cx + (one ? 46 : -46) + gx, cy - 10 + gy, 2.5, 2.5); }
    c.strokeStyle = K.gold; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(cx, 26); c.lineTo(cx, h - 8); c.stroke(); c.setLineDash([]);
  },
  fpga(c, w, h, t) {
    T(c, 'Every channel in lock-step, nanosecond timing', 10, 14, { s: 12, w: 600 });
    const k = (t % 4) / 4, L = 50, R = w - 10;
    ['XY q0', 'XY q1', 'Flux', 'Readout'].forEach((l, i) => {
      const y = 36 + i * (h - 44) / 4; T(c, l, 8, y, { s: 10, c: K.sub, mono: 1 }); c.strokeStyle = K.faint; c.beginPath(); c.moveTo(L, y); c.lineTo(R, y); c.stroke();
      const blocks = [[0.05, 0.15], [0.3, 0.38], [0.5, 0.65], [0.75, 0.95]][i];
      box(c, L + blocks[0] * (R - L), y - 7, (blocks[1] - blocks[0]) * (R - L), 14, [K.q0, K.sup, K.gold, K.good][i], null, 3);
    });
    c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(L + k * (R - L), 26); c.lineTo(L + k * (R - L), h - 6); c.stroke();
  },
  clock(c, w, h, t) {
    T(c, 'All instruments tick together', 10, 14, { s: 12, w: 600 });
    for (let i = 0; i < 4; i++) { const y = 38 + i * 30; T(c, ['AWG', 'LO', 'ADC', 'FPGA'][i], 10, y, { s: 10.5, c: K.sub, mono: 1 }); wave(c, 50, w - 10, y, u => (Math.sin(u * 30 - t * 4) > 0 ? 8 : -8), K.q0, { lw: 1.4 }); }
  },
  dcflux(c, w, h, t) {
    T(c, 'Current → magnetic flux → qubit frequency', 10, 14, { s: 12, w: 600 });
    const L = 30, R = w - 14, B = h - 22, Tp = 30; c.strokeStyle = K.faint; c.beginPath(); c.moveTo(L, Tp); c.lineTo(L, B); c.lineTo(R, B); c.stroke();
    const f = x => Math.sqrt(Math.abs(Math.cos(Math.PI * (x - 0.5) * 1.6)));
    c.strokeStyle = K.q0; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= 1; x += 0.01) { const px = L + x * (R - L), py = B - f(x) * (B - Tp); x ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke(); c.lineWidth = 1;
    const x = 0.5 + 0.3 * Math.sin(t * 1.2); dot(c, L + x * (R - L), B - f(x) * (B - Tp), 4, K.gold);
    T(c, 'flux Φ / Φ₀ →', R, B + 12, { a: 'right', s: 10, c: K.sub }); T(c, 'f', L - 12, Tp, { s: 11, c: K.sub });
  },
  decoder(c, w, h, t) {
    T(c, 'Syndromes in → decoder finds the error', 10, 14, { s: 12, w: 600 });
    const n = 6, s = Math.min((h - 30) / n, 22), ox = 14, oy = 26; const er = Math.floor(t / 1.5) % 25; const ex = er % 5, ey = Math.floor(er / 5);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const lit = (Math.abs(i - ex - 0.5) < 1 && Math.abs(j - ey - 0.5) < 1); box(c, ox + i * s, oy + j * s, s - 3, s - 3, lit ? K.gold : 'rgba(80,95,160,.5)', null, 3); }
    T(c, '→', ox + n * s + 14, h / 2, { s: 18, c: K.sub }); T(c, `fix qubit (${ex},${ey})`, ox + n * s + 36, h / 2, { s: 12, c: K.good, w: 600 });
  },
  packets(c, w, h, t) { T(c, 'Jobs in, results out', 10, 14, { s: 12, w: 600 }); for (let i = 0; i < 8; i++) { const k = (t * 0.3 + i / 8) % 1; box(c, 10 + k * (w - 40), 40 + (i % 3) * 30, 22, 14, i % 2 ? K.q0 : K.gold, null, 3); } },
  pump(c, w, h, t, p) {
    T(c, p && p.turbo ? 'Spinning blades sweep gas molecules out' : 'Scrolls trap and squeeze gas', 10, 14, { s: 12, w: 600 });
    const cx = w * 0.3, cy = h * 0.56, r = h * 0.32; c.save(); c.translate(cx, cy); c.rotate(t * (p && p.turbo ? 6 : 1.5));
    for (let i = 0; i < 10; i++) { c.rotate(TAU / 10); c.fillStyle = 'rgba(200,210,230,.7)'; c.fillRect(4, -2, r, 4); } c.restore();
    for (let i = 0; i < 10; i++) { const k = (t * 0.5 + rnd(i)) % 1; dot(c, w * 0.55 + k * (w * 0.4), 30 + rnd(i + 5) * (h - 40), 2.5, K.cold); }
  },
  vacuum(c, w, h, t) {
    T(c, 'Air removed → heat can’t travel through gas', 10, 14, { s: 12, w: 600 });
    box(c, 14, 26, w - 28, h - 34, null, K.faint, 10);
    const left = Math.max(2, 40 - Math.floor((t % 8) * 6));
    for (let i = 0; i < left; i++) { const x = 22 + ((rnd(i) * (w - 44) + t * 40 * (rnd(i + 3) - 0.5)) % (w - 44) + (w - 44)) % (w - 44); const y = 32 + ((rnd(i + 9) * (h - 46) + t * 30 * (rnd(i + 4) - 0.5)) % (h - 46) + (h - 46)) % (h - 46); dot(c, x, y, 2, K.sub); }
    T(c, `${left} molecules left`, w - 20, h - 16, { a: 'right', s: 11, c: K.gold });
  },
  vibration(c, w, h, t) { T(c, 'Damped feet absorb building vibration', 10, 14, { s: 12, w: 600 }); wave(c, 10, w * 0.45, h * 0.6, u => Math.sin(u * 30 + t * 8) * 14, K.q1); box(c, w * 0.47, h * 0.45, 30, 40, 'rgba(80,95,150,.7)', null, 5); wave(c, w * 0.47 + 36, w - 10, h * 0.6, u => Math.sin(u * 30 + t * 8) * 2, K.q0); },
  shield(c, w, h, t) {
    T(c, 'Infrared from warm walls bounces off', 10, 14, { s: 12, w: 600 });
    c.strokeStyle = K.gold; c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.55, 26); c.lineTo(w * 0.55, h - 8); c.stroke(); c.lineWidth = 1;
    for (let i = 0; i < 6; i++) { const k = ((t * 0.6 + i / 6) % 1); const x = k < 0.5 ? 14 + k * 2 * (w * 0.55 - 20) : w * 0.55 - 6 - (k - 0.5) * 2 * (w * 0.55 - 20); dot(c, x, 34 + i * (h - 44) / 6, 3, K.hot); }
    T(c, 'cold & dark inside', w * 0.78, h / 2, { a: 'center', s: 12, c: K.cold });
  },
  heatleak(c, w, h, t, p) {
    T(c, p && p.reverse ? 'Heat flows easily from chip to plate' : 'Thin supports let almost no heat through', 10, 14, { s: 12, w: 600 });
    const thick = p && p.reverse ? 26 : 6; box(c, w / 2 - thick / 2, 26, thick, h - 34, 'rgba(200,170,110,.6)', null, 3);
    const n = p && p.reverse ? 8 : 2; for (let i = 0; i < n; i++) { const k = (t * 0.5 + i / n) % 1; dot(c, w / 2, 30 + k * (h - 40), 3, K.hot); }
  },
  pulsetube(c, w, h, t) {
    T(c, 'Pressure waves pump heat up and out', 10, 14, { s: 12, w: 600 });
    const ph = Math.sin(t * TAU * 0.5); box(c, w * 0.2, 26, w * 0.14, h - 34, 'rgba(180,190,210,.25)', K.faint, 6);
    for (let i = 0; i < 14; i++) dot(c, w * 0.27 + (rnd(i) - 0.5) * w * 0.1, 32 + ((rnd(i + 4) * (h - 46) + ph * 14) % (h - 46)), 2, K.cold);
    T(c, ph > 0 ? 'high pressure in' : 'low pressure out', w * 0.45, 40, { s: 12, w: 600, c: ph > 0 ? K.gold : K.cold });
    arrow(c, w * 0.6, h - 20, w * 0.6, 54, K.hot); T(c, '50 K', w * 0.66, h * 0.45, { s: 11, mono: 1 }); T(c, '4 K', w * 0.66, h - 20, { s: 11, mono: 1, c: K.cold });
  },
  compressor(c, w, h, t) {
    T(c, 'Compress helium → send to cooler → return', 10, 14, { s: 12, w: 600 });
    const k = (Math.sin(t * 3) + 1) / 2; box(c, 20, 30, w * 0.3, h - 40, 'rgba(60,70,120,.5)', K.faint, 6); box(c, 24, 34 + k * (h - 70), w * 0.3 - 8, 18, K.gold, null, 4);
    const n = 16; for (let i = 0; i < n; i++) dot(c, 30 + rnd(i) * (w * 0.3 - 20), 34 + rnd(i + 3) * k * (h - 70), 2, K.cold);
    arrow(c, w * 0.4, h * 0.4, w * 0.9, h * 0.4, K.gold); T(c, 'high pressure', w * 0.65, h * 0.4 - 12, { a: 'center', s: 11 });
    arrow(c, w * 0.9, h * 0.7, w * 0.4, h * 0.7, K.cold); T(c, 'return', w * 0.65, h * 0.7 - 12, { a: 'center', s: 11 });
  },
  dilution(c, w, h, t, p) {
    const m = (p && p.mode) || 'mxc';
    if (m === 'loop') {
      T(c, 'Closed helium-3 loop', 10, 14, { s: 12, w: 600 });
      const pts = [[0.15, 0.25, 'Pumps (300 K)'], [0.85, 0.25, 'Condense (4 K)'], [0.85, 0.85, 'Mixing chamber'], [0.15, 0.85, 'Still']];
      pts.forEach(([x, y, l]) => { box(c, x * w - 46, y * h - 12, 92, 24, 'rgba(60,70,130,.7)', K.faint, 6); T(c, l, x * w, y * h, { a: 'center', s: 10.5 }); });
      const k = (t * 0.25) % 1, seg = Math.floor(k * 4), u = k * 4 - seg; const order = [3, 0, 1, 2, 3]; const a = pts[order[seg]], b = pts[order[seg + 1]];
      dot(c, (a[0] + (b[0] - a[0]) * u) * w, (a[1] + (b[1] - a[1]) * u) * h, 4, K.cold); return;
    }
    if (m === 'still') {
      T(c, 'Helium-3 evaporates first and is pumped away', 10, 14, { s: 12, w: 600 });
      box(c, 20, h * 0.55, w - 40, h * 0.4, 'rgba(70,120,200,.35)', null, 6);
      for (let i = 0; i < 8; i++) { const k = (t * 0.4 + i / 8) % 1; dot(c, 30 + rnd(i) * (w - 60), h * 0.55 - k * (h * 0.4), 3, K.gold); }
      T(c, '³He vapour ↑', w - 24, 30, { a: 'right', s: 11, c: K.gold }); return;
    }
    if (m === 'hex') {
      T(c, 'Counterflow: incoming ³He cooled by outgoing cold flow', 10, 14, { s: 12, w: 600 });
      for (let i = 0; i < 6; i++) { const k = (t * 0.3 + i / 6) % 1; dot(c, 20 + k * (w - 40), h * 0.42, 3, `hsl(${30 + k * 170},90%,60%)`); dot(c, w - 20 - k * (w - 40), h * 0.7, 3, K.cold); }
      T(c, 'warm in →  cold', 20, h * 0.42 - 16, { s: 11, c: K.sub }); T(c, '← outgoing dilute mixture', w - 20, h * 0.7 + 16, { s: 11, c: K.sub, a: 'right' }); return;
    }
    T(c, '³He crosses into the dilute phase and absorbs heat', 10, 14, { s: 12, w: 600 });
    box(c, 20, 26, w - 40, (h - 34) * 0.4, 'rgba(242,192,99,.25)', null, 6); box(c, 20, 26 + (h - 34) * 0.4, w - 40, (h - 34) * 0.6, 'rgba(70,140,220,.25)', null, 6);
    T(c, '³He-rich', 28, 38, { s: 10.5, c: K.gold }); T(c, 'dilute (~6.6% ³He in ⁴He)', 28, h - 14, { s: 10.5, c: K.cold });
    for (let i = 0; i < 9; i++) { const k = (t * 0.35 + i / 9) % 1; const y = 34 + k * (h - 46); dot(c, 40 + rnd(i) * (w - 80), y, 3, y > 26 + (h - 34) * 0.4 ? K.cold : K.gold); }
  },
  circulator(c, w, h, t) {
    T(c, 'Signals go one way round: 1 → 2 → 3', 10, 14, { s: 12, w: 600 });
    const cx = w / 2, cy = h * 0.58, r = h * 0.28; c.strokeStyle = K.gold; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); c.lineWidth = 1;
    [0, 1, 2].forEach(i => { const a = -Math.PI / 2 + i * TAU / 3; T(c, String(i + 1), cx + Math.cos(a) * (r + 14), cy + Math.sin(a) * (r + 14), { a: 'center', s: 12, w: 700 }); });
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + ((t * 0.8 + i / 3) % 1) * TAU; dot(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4, K.q0); }
  },
  twpa(c, w, h, t) {
    T(c, 'Pump energy flows into the weak signal', 10, 14, { s: 12, w: 600 });
    for (let i = 0; i < 24; i++) { const x = 16 + i * (w - 32) / 23; c.fillStyle = 'rgba(200,210,230,.6)'; c.fillRect(x - 2, h * 0.75, 4, 8); }
    wave(c, 16, w - 16, h * 0.45, u => Math.sin(u * 30 - t * 5) * (3 + u * 20), K.q0); wave(c, 16, w - 16, h * 0.45, u => Math.sin(u * 60 - t * 9) * 4 * (1 - u * 0.4), 'rgba(242,192,99,.6)');
    T(c, 'chain of Josephson junctions', w / 2, h - 8, { a: 'center', s: 10.5, c: K.sub });
  },
  magnetic(c, w, h, t) {
    T(c, 'Field lines bend around the shield', 10, 14, { s: 12, w: 600 });
    const cx = w / 2, cy = h * 0.58, r = h * 0.24; c.strokeStyle = K.gold; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); c.lineWidth = 1;
    for (let i = -3; i <= 3; i++) { c.strokeStyle = 'rgba(120,180,255,.6)'; c.beginPath(); for (let x = 10; x <= w - 10; x += 2) { const dx = (x - cx) / r; let y = cy + i * 12; const d = Math.exp(-dx * dx); y += Math.sign(i || 1) * d * (r + 6 - Math.abs(i) * 4) * (Math.abs(i) < 3 ? 1 : 0.3); x === 10 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
    dot(c, cx, cy, 4, K.q0); T(c, 'chip', cx, cy + 14, { a: 'center', s: 10, c: K.sub });
  },
  thermo(c, w, h, t) {
    T(c, 'Colder → resistance rises', 10, 14, { s: 12, w: 600 });
    const L = 30, R = w - 14, B = h - 20, Tp = 28; c.strokeStyle = K.faint; c.beginPath(); c.moveTo(L, Tp); c.lineTo(L, B); c.lineTo(R, B); c.stroke();
    c.strokeStyle = K.q0; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= 1; x += 0.01) { const y = B - (B - Tp) * Math.exp(-x * 3); x ? c.lineTo(L + x * (R - L), y) : c.moveTo(L, y); } c.stroke(); c.lineWidth = 1;
    const x = (Math.sin(t) + 1) / 2; dot(c, L + x * (R - L), B - (B - Tp) * Math.exp(-x * 3), 4, K.gold);
    T(c, 'temperature →', R, B + 11, { a: 'right', s: 10, c: K.sub }); T(c, 'R', L - 12, Tp, { s: 11, c: K.sub });
  },
  levels(c, w, h, t) {
    T(c, 'Uneven energy levels → a clean two-level qubit', 10, 14, { s: 12, w: 600 });
    const draw = (x0, gaps, title) => { let y = h - 18; T(c, title, x0 + 50, h - 6, { a: 'center', s: 10.5, c: K.sub }); gaps.forEach((g, i) => { c.strokeStyle = i < 2 ? K.q0 : 'rgba(200,210,230,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 100, y); c.stroke(); c.lineWidth = 1; T(c, `|${i}⟩`, x0 + 106, y, { s: 10, mono: 1, c: K.sub }); y -= g; }); };
    draw(14, [32, 32, 32, 32], 'LC circuit: even'); draw(w / 2 + 6, [34, 27, 21, 16], 'transmon: uneven');
    const k = (t % 2) / 2; dot(c, w / 2 + 56, h - 18 - 34 * k, 3, K.gold);
  },
  swap(c, w, h, t) {
    T(c, 'Energy swaps between two coupled qubits', 10, 14, { s: 12, w: 600 });
    const p = (Math.sin(t * 1.4) + 1) / 2;
    bloch(c, w * 0.27, h * 0.56, h * 0.28, [0, 0, 1 - 2 * p], colZ(1 - 2 * p), false); bloch(c, w * 0.73, h * 0.56, h * 0.28, [0, 0, 2 * p - 1], colZ(2 * p - 1), false);
    c.strokeStyle = K.gold; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(w * 0.4, h * 0.56); c.lineTo(w * 0.6, h * 0.56); c.stroke(); c.setLineDash([]);
  },
  feed(c, w, h, t) {
    T(c, 'One line, many tones: each resonator answers its own', 10, 14, { s: 12, w: 600 });
    const L = 14, R = w - 14, B = h - 16, Tp = 30; c.strokeStyle = K.q0; c.lineWidth = 2; c.beginPath();
    for (let x = L; x <= R; x++) { const f = (x - L) / (R - L); let y = Tp; [0.2, 0.4, 0.6, 0.8].forEach((f0, i) => { y += (B - Tp) * 0.85 / (1 + ((f - f0 - (Math.sin(t + i) > 0 ? 0.015 : 0)) / 0.018) ** 2); }); x === L ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke(); c.lineWidth = 1; ['q0', 'q1', 'q2', 'q3'].forEach((q, i) => T(c, q, L + (0.2 + i * 0.2) * (R - L), B + 8, { a: 'center', s: 10, c: K.sub, mono: 1 }));
  },
  tls(c, w, h, t) {
    T(c, 'Surface defects (TLS) steal qubit energy', 10, 14, { s: 12, w: 600 });
    box(c, 14, h * 0.6, w - 28, h * 0.3, 'rgba(60,50,110,.6)', null, 4); box(c, 14, h * 0.52, w - 28, 10, 'rgba(210,215,230,.7)', null, 2);
    for (let i = 0; i < 7; i++) { const on = Math.sin(t * 3 + i * 2) > 0.6; dot(c, 24 + rnd(i) * (w - 48), h * 0.56, on ? 4 : 2, on ? K.q1 : K.sub); }
  },
  bump(c, w, h, t) {
    T(c, 'Qubit chip flipped onto a wiring chip', 10, 14, { s: 12, w: 600 });
    const g = 18 + Math.sin(t) * 10; box(c, 30, 30, w - 60, 20, 'rgba(160,170,200,.6)', null, 3); T(c, 'qubit chip (face down)', w / 2, 40, { a: 'center', s: 10.5 });
    box(c, 30, 50 + g + 8, w - 60, 20, 'rgba(90,80,150,.7)', null, 3); T(c, 'wiring chip', w / 2, 50 + g + 18, { a: 'center', s: 10.5 });
    for (let i = 0; i < 10; i++) { c.fillStyle = '#c9b6ff'; c.beginPath(); c.ellipse(46 + i * (w - 92) / 9, 50 + (g + 8) / 2, 5, (g + 8) / 2, 0, 0, TAU); c.fill(); }
  },
};

export function drawDemo(kind, c, w, h, t, params = {}) { c.clearRect(0, 0, w, h); (D[kind] || D.flow)(c, w, h, t, params); }
