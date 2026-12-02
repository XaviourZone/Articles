import * as THREE from 'three';
import { R } from './terrain.js';

// ---------- generic soft-particle pool ----------
function radialTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}
export const SOFT = radialTex();

class Pool {
  constructor(scene, n, blending) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.grow = new Float32Array(n); this.drag = new Float32Array(n);
    this.s0 = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000);
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending,
      uniforms: { map: { value: SOFT }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/max(-mv.z,1.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.rgb, t.a*vA); }`,
      vertexColors: true,
    });
    this.mat = m;
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
  }
  emit(p, v, color, size, life, grow = 0, drag = 0, alpha = 1) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.s0[i] = size; this.size[i] = size; this.life[i] = life; this.max[i] = life; this.grow[i] = grow; this.drag[i] = drag; this.a0[i] = alpha; this.alpha[i] = alpha;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      const d = 1 - this.drag[i] * dt;
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] *= d; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - k));
      this.alpha[i] = this.a0[i] * Math.min(1, k * 1.6);
    }
    const a = this.geo.attributes; a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
  }
}

const C = (h) => new THREE.Color(h);
const v3 = () => new THREE.Vector3();
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.add = new Pool(scene, 9000, THREE.AdditiveBlending);
    this.smoke = new Pool(scene, 6000, THREE.NormalBlending);
    this.rings = []; this.flashes = []; this.fireballs = []; this.decals = []; this.emitters = []; this.trails = []; this.zones = [];
    this.shake = 0;
    this.ringGeo = new THREE.RingGeometry(0.9, 1, 96);
    this.discGeo = new THREE.CircleGeometry(1, 48);
    this.light = new THREE.PointLight(0xffaa66, 0, 120, 1.5); scene.add(this.light);
    this.lightT = 0;
  }
  tangentFrame(normal) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    return q;
  }
  ring(pos, color, maxR, dur, width = 1, opacity = 0.9) {
    const n = pos.clone().normalize();
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(n.clone().multiplyScalar(pos.length() + 0.08)); m.quaternion.copy(this.tangentFrame(n));
    this.scene.add(m); this.rings.push({ m, t: 0, dur, maxR, opacity });
  }
  flash(pos, color, size, dur) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(pos); s.scale.setScalar(size * 0.3); this.scene.add(s);
    this.flashes.push({ s, t: 0, dur, size });
  }
  decal(pos, radius, color = 0x0a0806, opacity = 0.45, glow = true) {
    const n = pos.clone().normalize();
    const m = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.copy(n.clone().multiplyScalar(R + 0.06)); m.quaternion.copy(this.tangentFrame(n)); m.scale.setScalar(radius);
    this.scene.add(m); this.decals.push(m);
    if (glow) {
      const g = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.position.copy(n.clone().multiplyScalar(R + 0.08)); g.quaternion.copy(m.quaternion); g.scale.setScalar(radius * 0.5);
      this.scene.add(g); this.rings.push({ m: g, t: 0, dur: 14, maxR: radius * 0.5, opacity: 0.6, fadeOnly: true });
    }
  }
  burst(pos, scale = 1, colors = [0xffd27a, 0xff7b2e, 0xff3d00]) {
    const n = pos.clone().normalize();
    for (let i = 0; i < 26 * scale + 8; i++) {
      const v = new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar((0.6 + Math.random() * 2.2) * scale).addScaledVector(n, 0.8 * scale);
      this.add.emit(pos, v, C(colors[i % colors.length]), (0.25 + Math.random() * 0.4) * scale, 0.5 + Math.random() * 0.7, 1.5, 2.5);
    }
    for (let i = 0; i < 10 * scale + 4; i++) {
      const v = new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(0.25 * scale).addScaledVector(n, (0.3 + Math.random() * 0.6) * scale);
      this.smoke.emit(pos, v, C(0x2b2522), (0.35 + Math.random() * 0.4) * scale, 2.5 + Math.random() * 2, 3, 0.6, 0.65);
    }
    this.flash(pos, 0xffc070, 3.5 * scale, 0.45);
  }
  explosion(pos, scale = 1, ground = true) {
    this.burst(pos, scale);
    if (ground) {
      this.ring(pos, 0xffb36b, 1.6 * scale, 0.9);
      this.decal(pos, 0.22 * scale);
      this.emitters.push({ pos: pos.clone(), t: 0, dur: 18 + Math.random() * 10, rate: 3 * scale, scale, fire: true });
    }
  }
  airburst(pos, color = 0x9ff6ff) {
    this.flash(pos, color, 2.2, 0.35);
    for (let i = 0; i < 16; i++) this.add.emit(pos, new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(1.2 + Math.random()), C(i % 2 ? color : 0xffffff), 0.18, 0.4 + Math.random() * 0.3, 1, 2);
    this.smoke.emit(pos, v3(), C(0x6a6a6a), 0.5, 1.6, 2, 0, 0.35);
  }
  splash(pos) {
    const n = pos.clone().normalize();
    for (let i = 0; i < 26; i++) this.add.emit(pos, n.clone().multiplyScalar(1 + Math.random() * 2).add(new THREE.Vector3(rnd(0.6), rnd(0.6), rnd(0.6))), C(0xbfefff), 0.2, 0.8, 1, 1.2, 0.7);
    this.ring(pos, 0x9fe8ff, 1.8, 1.2, 1, 0.7);
  }
  smokeColumn(pos, dur = 25, scale = 1) { this.emitters.push({ pos: pos.clone(), t: 0, dur, rate: 2.5 * scale, scale, fire: true }); }

  // ---------- nuclear detonation ----------
  nuke(pos, yieldScale = 1, onSea = false) {
    const n = pos.clone().normalize();
    const S = yieldScale;
    this.shake = 2.2 * S;
    this.light.position.copy(n.clone().multiplyScalar(R + 6)); this.light.intensity = 900 * S; this.lightT = 0;
    this.flash(n.clone().multiplyScalar(R + 1), 0xffffff, 60 * S, 1.6);
    this.flash(n.clone().multiplyScalar(R + 1), 0xfff1c0, 30 * S, 3.5);
    // fireball
    const fb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, o: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN=normalize(normalMatrix*normal); vW=position; vec4 mv=modelViewMatrix*vec4(position,1.); vP=mv.xyz; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float t; uniform float o; varying vec3 vN; varying vec3 vP; varying vec3 vW;
        float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
        void main(){ float f=dot(vN,normalize(-vP)); float n=n3(vW*3.0+vec3(t*1.5))*0.6+n3(vW*7.0-vec3(t*2.))*0.4;
          vec3 hot=vec3(1.0,0.95,0.8), mid=vec3(1.0,0.55,0.15), cold=vec3(0.6,0.12,0.02);
          vec3 c=mix(cold,mix(mid,hot,smoothstep(0.4,0.9,f)),smoothstep(0.2,0.8,n+f*0.5-t*0.05));
          gl_FragColor=vec4(c*1.6, o*clamp(f*1.4,0.,1.)); }`,
    }));
    fb.position.copy(n.clone().multiplyScalar(R + 0.5)); this.scene.add(fb);
    this.fireballs.push({ m: fb, t: 0, dur: 9, maxS: 3.2 * S, n });
    // shockwaves
    this.ring(pos, 0xffffff, 6 * S, 1.2, 1, 1);
    this.ring(pos, 0xffd28a, 11 * S, 2.8, 1, 0.9);
    this.ring(pos, 0xff8a50, 17 * S, 5, 1, 0.6);
    this.ring(pos, onSea ? 0x9fe8ff : 0xc9a27a, 24 * S, 8, 1, 0.4);
    // condensation dome (Wilson cloud) / base surge
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * Math.PI * 2;
      const q = this.tangentFrame(n);
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(q);
      this.smoke.emit(n.clone().multiplyScalar(R + 0.3), dir.multiplyScalar((2.5 + Math.random() * 2.5) * S), C(onSea ? 0xdfe8ee : 0x8a7a68), 1.2 * S, 4 + Math.random() * 3, 3, 0.35, 0.55);
    }
    // mushroom: stem + cap emitters over time
    this.emitters.push({ pos: n.clone().multiplyScalar(R), t: 0, dur: 30, nuke: true, S, n, onSea });
    // radiation / fallout zone
    const z = new THREE.Mesh(this.discGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
      uniforms: { t: { value: 0 }, o: { value: 0 } },
      vertexShader: `varying vec2 vU; void main(){ vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float t; uniform float o; varying vec2 vU; void main(){ float r=length(vU); float ring=smoothstep(0.02,0.0,abs(fract(r*4.0-t*0.4)-0.5)-0.46);
        float a=(1.0-r)*0.35+ring*0.35; gl_FragColor=vec4(0.75,1.0,0.2, a*o); }`,
    }));
    z.position.copy(n.clone().multiplyScalar(R + 0.1)); z.quaternion.copy(this.tangentFrame(n)); z.scale.setScalar(7 * S);
    this.scene.add(z); this.zones.push({ m: z, t: 0 });
    // fallout plume drifting downwind (east-south-east in tangent frame)
    const plume = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color: 0x9be04a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const east = new THREE.Vector3(0, 1, 0).cross(n).normalize(); const south = n.clone().cross(east).normalize().negate();
    const wind = east.clone().multiplyScalar(0.85).addScaledVector(south, 0.5).normalize();
    plume.quaternion.copy(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wind, n.clone().cross(wind), n)));
    plume.position.copy(n.clone().multiplyScalar(R + 0.12)); this.scene.add(plume);
    this.zones.push({ m: plume, t: 0, plume: true, wind, n });
    if (!onSea) this.decal(pos, 3.2 * S, 0x030303, 0.85, true);
  }

  update(dt) {
    this.add.update(dt); this.smoke.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const k = r.t / r.dur;
      if (!r.fadeOnly) r.m.scale.setScalar(0.1 + r.maxR * (1 - Math.pow(1 - Math.min(k, 1), 2.2)));
      r.m.material.opacity = r.opacity * Math.max(0, 1 - k);
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.t += dt; const k = f.t / f.dur;
      f.s.scale.setScalar(f.size * (0.3 + 0.7 * Math.min(1, k * 3)));
      f.s.material.opacity = Math.max(0, 1 - k);
      if (k >= 1) { this.scene.remove(f.s); f.s.material.dispose(); this.flashes.splice(i, 1); }
    }
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i]; f.t += dt; const k = f.t / f.dur;
      const s = f.maxS * (1 - Math.pow(1 - Math.min(1, k * 2.2), 3));
      f.m.scale.setScalar(s);
      f.m.position.copy(f.n.clone().multiplyScalar(R + 0.5 + k * 9 * f.maxS / 3));
      f.m.material.uniforms.t.value = f.t; f.m.material.uniforms.o.value = Math.max(0, 1 - Math.pow(k, 1.5));
      if (k >= 1) { this.scene.remove(f.m); this.fireballs.splice(i, 1); }
    }
    for (const z of this.zones) {
      z.t += dt;
      if (z.plume) {
        const L = Math.min(16, z.t * 0.5);
        z.m.scale.set(Math.max(0.01, L), Math.max(0.01, 2 + L * 0.22), 1);
        z.m.position.copy(z.n.clone().multiplyScalar(R + 0.12).addScaledVector(z.wind, L * 0.95));
        z.m.material.opacity = Math.min(0.22, z.t * 0.02);
      } else { z.m.material.uniforms.t.value = z.t; z.m.material.uniforms.o.value = Math.min(1, z.t * 0.15); }
    }
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i]; e.t += dt;
      if (e.nuke) {
        const S = e.S, n = e.n, k = e.t;
        const stemTop = Math.min(10 * S, k * 2.2 * S);
        // stem
        for (let j = 0; j < 6; j++) {
          const h = Math.random() * stemTop;
          const p = n.clone().multiplyScalar(R + h).add(new THREE.Vector3(rnd(0.5), rnd(0.5), rnd(0.5)).multiplyScalar(S * (0.4 + h / (10 * S) * 0.4)));
          this.smoke.emit(p, n.clone().multiplyScalar(0.8 * S), C(e.onSea ? 0xd8dde2 : 0x6b5644), (0.9 + Math.random() * 0.6) * S, 2.5, 1.2, 0.3, 0.55);
          if (k < 9) this.add.emit(p, n.clone().multiplyScalar(0.6 * S), C(0xff7b2e), 0.7 * S, 0.6, 1, 0, 0.6);
        }
        // cap (torus)
        const q = this.tangentFrame(n);
        for (let j = 0; j < 12; j++) {
          const a = Math.random() * Math.PI * 2, rr = (1.2 + Math.random() * 1.6) * S * Math.min(1, k / 6 + 0.3) * 1.6;
          const off = new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr, rnd(0.7 * S)).applyQuaternion(q);
          const p = n.clone().multiplyScalar(R + stemTop + 0.5 * S).add(off);
          const roll = off.clone().normalize().multiplyScalar(0.25 * S).addScaledVector(n, -0.15 * S);
          const hot = k < 7 && Math.random() < 0.45;
          this.smoke.emit(p, roll, C(hot ? 0xb4552a : (e.onSea ? 0xe6e9ec : 0x7d6a58)), (1.4 + Math.random()) * S, 3.5, 1.5, 0.4, 0.6);
          if (hot) this.add.emit(p, roll, C(0xff9a3c), 1.1 * S, 1.2, 1, 0.3, 0.55);
        }
        if (e.t > e.dur) this.emitters.splice(i, 1);
        continue;
      }
      const k = e.t / e.dur;
      const n = e.pos.clone().normalize();
      if (Math.random() < e.rate * dt * (1 - k)) {
        this.smoke.emit(e.pos.clone().addScaledVector(n, 0.1), n.clone().multiplyScalar(0.35 + Math.random() * 0.3).add(new THREE.Vector3(rnd(0.08), rnd(0.08), rnd(0.08))), C(0x2e2a28), 0.3 * e.scale, 4, 4, 0.1, 0.5 * (1 - k));
        if (e.fire && Math.random() < 0.6) this.add.emit(e.pos.clone().addScaledVector(n, 0.05), n.clone().multiplyScalar(0.25), C(Math.random() < 0.5 ? 0xff6a00 : 0xffb347), 0.18 * e.scale, 0.6, 0.5, 0, 0.9 * (1 - k));
      }
      if (k >= 1) this.emitters.splice(i, 1);
    }
    if (this.light.intensity > 0) { this.lightT += dt; this.light.intensity = Math.max(0, this.light.intensity * Math.pow(0.35, dt)); if (this.light.intensity < 1) this.light.intensity = 0; }
    this.shake = Math.max(0, this.shake - dt * 0.6);
  }
  clear() {
    for (const r of this.rings) this.scene.remove(r.m);
    for (const f of this.flashes) this.scene.remove(f.s);
    for (const f of this.fireballs) this.scene.remove(f.m);
    for (const d of this.decals) this.scene.remove(d);
    for (const z of this.zones) this.scene.remove(z.m);
    this.rings = []; this.flashes = []; this.fireballs = []; this.decals = []; this.emitters = []; this.zones = [];
    for (const p of [this.add, this.smoke]) { p.life.fill(0); p.alpha.fill(0); }
  }
}

// ---------- trails for projectiles ----------
export class Trail {
  constructor(scene, color, n) {
    this.n = n; this.scene = scene; this.count = 0;
    this.pts = new Float32Array(n * 3); this.cols = new Float32Array(n * 3);
    this.base = new THREE.Color(color);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pts, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.cols, 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.line.frustumCulled = false; this.line.renderOrder = 4;
    scene.add(this.line);
    this.fade = -1;
  }
  push(p) {
    if (this.count < this.n) this.count++;
    this.pts.copyWithin(3, 0, (this.n - 1) * 3);
    this.pts[0] = p.x; this.pts[1] = p.y; this.pts[2] = p.z;
    for (let i = 0; i < this.count; i++) { const k = 1 - i / this.count; this.cols[i * 3] = this.base.r * k; this.cols[i * 3 + 1] = this.base.g * k; this.cols[i * 3 + 2] = this.base.b * k; }
    const g = this.line.geometry; g.setDrawRange(0, this.count); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.line); this.line.geometry.dispose(); this.line.material.dispose(); }
}
