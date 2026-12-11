// Tiny exact state-vector simulator. Qubit k is bit k of the basis index (q0 = least significant).
const S2 = Math.SQRT1_2;

export class QState {
  constructor(n) {
    this.n = n; this.N = 1 << n;
    this.re = new Float64Array(this.N); this.im = new Float64Array(this.N);
    this.re[0] = 1;
  }
  reset() { this.re.fill(0); this.im.fill(0); this.re[0] = 1; return this; }
  setBasis(i) { this.re.fill(0); this.im.fill(0); this.re[i] = 1; return this; }

  // m = [a,b,c,d] each [re,im] : [[a,b],[c,d]]
  apply1(q, m) {
    const bit = 1 << q, { re, im } = this;
    const [a, b, c, d] = m;
    for (let i = 0; i < this.N; i++) {
      if (i & bit) continue;
      const j = i | bit;
      const r0 = re[i], i0 = im[i], r1 = re[j], i1 = im[j];
      re[i] = a[0] * r0 - a[1] * i0 + b[0] * r1 - b[1] * i1;
      im[i] = a[0] * i0 + a[1] * r0 + b[0] * i1 + b[1] * r1;
      re[j] = c[0] * r0 - c[1] * i0 + d[0] * r1 - d[1] * i1;
      im[j] = c[0] * i0 + c[1] * r0 + d[0] * i1 + d[1] * r1;
    }
    return this;
  }
  h(q) { return this.apply1(q, [[S2, 0], [S2, 0], [S2, 0], [-S2, 0]]); }
  x(q) { return this.apply1(q, [[0, 0], [1, 0], [1, 0], [0, 0]]); }
  z(q) { return this.apply1(q, [[1, 0], [0, 0], [0, 0], [-1, 0]]); }
  cnot(c, t) {
    const cb = 1 << c, tb = 1 << t, { re, im } = this;
    for (let i = 0; i < this.N; i++) {
      if ((i & cb) && !(i & tb)) {
        const j = i | tb;
        [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]];
      }
    }
    return this;
  }
  // Grover oracle: flip the sign of basis states whose bits under `mask` equal `value`
  oracle(mask, value) {
    for (let i = 0; i < this.N; i++) if ((i & mask) === value) { this.re[i] *= -1; this.im[i] *= -1; }
    return this;
  }
  // Grover diffuser on the qubits in list: 2|s><s| - I
  diffuse(qs) {
    let mask = 0; qs.forEach(q => { mask |= 1 << q; this.h(q); });
    for (let i = 0; i < this.N; i++) if (i & mask) { this.re[i] *= -1; this.im[i] *= -1; }
    qs.forEach(q => this.h(q));
    return this;
  }
  prob(i) { return this.re[i] ** 2 + this.im[i] ** 2; }
  // Reduced Bloch vector of one qubit (length < 1 when entangled)
  bloch(q) {
    const bit = 1 << q; let p0 = 0, p1 = 0, cr = 0, ci = 0;
    for (let i = 0; i < this.N; i++) {
      if (i & bit) { p1 += this.prob(i); continue; }
      const j = i | bit;
      p0 += this.prob(i);
      // rho01 = sum a_i * conj(a_j)
      cr += this.re[i] * this.re[j] + this.im[i] * this.im[j];
      ci += this.im[i] * this.re[j] - this.re[i] * this.im[j];
    }
    return [2 * cr, -2 * ci, p0 - p1];
  }
}

// Seeded random so the measurement demo looks the same each run
export function rng(seed = 7) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
