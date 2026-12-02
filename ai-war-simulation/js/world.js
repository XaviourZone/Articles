import * as THREE from 'three';
import { R, TEX_W, TEX_H, generate, latLonToUnit, fbm, BLOBS } from './terrain.js';
import { CITIES } from './data.js';

export const tmpV = new THREE.Vector3();

export function llToVec(lat, lon, alt = 0, out = new THREE.Vector3()) {
  const u = latLonToUnit(lat, lon);
  return out.set(u[0], u[1], u[2]).multiplyScalar(R + alt);
}

function lerp(a, b, t) { return a + (b - a) * t; }
function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }

const sleep = () => new Promise(r => setTimeout(r, 0));

function starTex() { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }

export async function buildWorld(scene, progress) {
  progress('Generating continents of Terra Nova…', 0);
  const { height, owner } = await generate(p => progress('Generating continents of Terra Nova…', p * 0.45));

  // ---- paint textures at 2x resolution with bilinear height ----
  const W = TEX_W * 2, H = TEX_H * 2;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cCol = mk(), cEm = mk(), cBump = mk(), cRough = mk();
  const gCol = cCol.getContext('2d'), gEm = cEm.getContext('2d'), gBump = cBump.getContext('2d'), gRough = cRough.getContext('2d');
  const iCol = gCol.createImageData(W, H), iEm = gEm.createImageData(W, H), iBump = gBump.createImageData(W, H), iRough = gRough.createImageData(W, H);

  const hAt = (x, y) => {
    const gx = (x / W) * TEX_W - 0.5, gy = (y / H) * TEX_H - 0.5;
    let x0 = Math.floor(gx), y0 = Math.floor(gy); const fx = gx - x0, fy = gy - y0;
    y0 = Math.max(0, Math.min(TEX_H - 2, y0));
    const xa = ((x0 % TEX_W) + TEX_W) % TEX_W, xb = (xa + 1) % TEX_W;
    const a = height[y0 * TEX_W + xa], b = height[y0 * TEX_W + xb], c = height[(y0 + 1) * TEX_W + xa], d = height[(y0 + 1) * TEX_W + xb];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
  const tint = { 0: [0, 0, 0], 1: [0.10, 0.35, 0.75], 2: [0.75, 0.18, 0.12], 3: [0.8, 0.6, 0.15] };

  for (let y = 0; y < H; y++) {
    const lat = 90 - ((y + 0.5) / H) * 180;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const h = hAt(x, y) + (Math.random() - 0.5) * 0.015;
      const o = owner[Math.floor(y / 2) * TEX_W + Math.floor(x / 2)];
      let col, em = [0, 0, 0], rough;
      if (h <= 0) {
        const d = Math.min(1, -h / 0.35);
        col = mix([34, 104, 140], [8, 34, 66], Math.pow(d, 0.6));
        if (h > -0.025) { em = [20, 120, 160]; col = mix(col, [40, 130, 160], 0.6); }
        rough = 165;
      } else {
        const e = Math.min(1, h / 0.85);
        if (e < 0.18) col = mix([62, 92, 58], [78, 98, 60], e / 0.18);
        else if (e < 0.5) col = mix([78, 98, 60], [104, 86, 62], (e - 0.18) / 0.32);
        else if (e < 0.78) col = mix([104, 86, 62], [126, 122, 118], (e - 0.5) / 0.28);
        else col = mix([126, 122, 118], [230, 236, 240], (e - 0.78) / 0.22);
        if (Math.abs(lat) > 66) col = mix(col, [225, 232, 240], 0.85);
        const t = tint[o];
        col = [col[0] * (1 - 0.25) + t[0] * 255 * 0.25 + 10, col[1] * 0.75 + t[1] * 255 * 0.25 + 10, col[2] * 0.75 + t[2] * 255 * 0.25 + 10];
        if (h < 0.02 && o > 0) em = [t[0] * 255, t[1] * 255, t[2] * 255];
        rough = 235;
      }
      // lat/lon grid
      const lon = ((x + 0.5) / W) * 360 - 180;
      const gl = Math.abs(((lat + 90) % 15) - 7.5) > 7.35 || Math.abs(((lon + 180) % 15) - 7.5) > 7.35;
      if (gl) em = [em[0] + 8, em[1] + 40, em[2] + 55];
      iCol.data[i] = col[0]; iCol.data[i + 1] = col[1]; iCol.data[i + 2] = col[2]; iCol.data[i + 3] = 255;
      iEm.data[i] = em[0]; iEm.data[i + 1] = em[1]; iEm.data[i + 2] = em[2]; iEm.data[i + 3] = 255;
      const bv = Math.max(0, Math.min(255, h > 0 ? 60 + h * 220 : 40));
      iBump.data[i] = iBump.data[i + 1] = iBump.data[i + 2] = bv; iBump.data[i + 3] = 255;
      iRough.data[i] = iRough.data[i + 1] = iRough.data[i + 2] = rough; iRough.data[i + 3] = 255;
    }
    if ((y & 63) === 63) { progress('Painting terrain, oceans & borders…', 0.45 + (y / H) * 0.25); await sleep(); }
  }
  gCol.putImageData(iCol, 0, 0); gEm.putImageData(iEm, 0, 0); gBump.putImageData(iBump, 0, 0); gRough.putImageData(iRough, 0, 0);

  // city lights in emissive map
  for (const c of CITIES) {
    const cx = ((c.lon + 180) / 360) * W, cy = ((90 - c.lat) / 180) * H;
    for (let k = 0; k < 140; k++) {
      const r = Math.pow(Math.random(), 2) * 16 * (c.pop / 5 + 0.6);
      const a = Math.random() * Math.PI * 2;
      gEm.fillStyle = `rgba(255,${190 + Math.random() * 50},${120 + Math.random() * 60},${0.5 + Math.random() * 0.5})`;
      gEm.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 1.6, 1.6);
    }
  }

  const texCol = new THREE.CanvasTexture(cCol); texCol.colorSpace = THREE.SRGBColorSpace; texCol.anisotropy = 8;
  const texEm = new THREE.CanvasTexture(cEm); texEm.colorSpace = THREE.SRGBColorSpace;
  const texBump = new THREE.CanvasTexture(cBump);
  const texRough = new THREE.CanvasTexture(cRough);

  const globeMat = new THREE.MeshStandardMaterial({
    map: texCol, emissiveMap: texEm, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9,
    bumpMap: texBump, bumpScale: 2.2, roughnessMap: texRough, roughness: 1, metalness: 0.05,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), globeMat);
  globe.name = 'globe';
  scene.add(globe);

  // ---- atmosphere ----
  progress('Rendering atmosphere & clouds…', 0.72);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.13, 96, 64), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(0x3fa9ff) } },
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vP=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 c; varying vec3 vN; varying vec3 vP; void main(){ float i=pow(max(0.0,0.68-dot(vN,normalize(-vP))),3.0); gl_FragColor=vec4(c, clamp(i*0.9,0.,1.)); }`,
  }));
  scene.add(atmo);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(R * 1.004, 96, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(0x56c8ff) } },
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vP=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 c; varying vec3 vN; varying vec3 vP; void main(){ float f=1.0-max(dot(vN,normalize(-vP)),0.0); gl_FragColor=vec4(c, pow(f,6.0)*0.4); }`,
  }));
  scene.add(rim);

  // ---- clouds ----
  const CW = 1024, CH = 512;
  const cc = document.createElement('canvas'); cc.width = CW; cc.height = CH;
  const cg = cc.getContext('2d'); const ci = cg.createImageData(CW, CH);
  for (let y = 0; y < CH; y++) {
    const lat = 90 - ((y + 0.5) / CH) * 180;
    for (let x = 0; x < CW; x++) {
      const lon = ((x + 0.5) / CW) * 360 - 180;
      const u = latLonToUnit(lat, lon);
      const n = fbm(u[0] * 3 + 50, u[1] * 5 + 20, u[2] * 3 + 9, 5);
      const a = Math.max(0, (n - 0.52) * 3.2);
      const i = (y * CW + x) * 4;
      ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = 255; ci.data[i + 3] = Math.min(255, a * 255);
    }
    if ((y & 63) === 63) { progress('Rendering atmosphere & clouds…', 0.72 + (y / CH) * 0.12); await sleep(); }
  }
  cg.putImageData(ci, 0, 0);
  const cloudTex = new THREE.CanvasTexture(cc); cloudTex.colorSpace = THREE.SRGBColorSpace;
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(R + 1.2, 96, 64), new THREE.MeshStandardMaterial({
    map: cloudTex, transparent: true, opacity: 0.32, depthWrite: false, roughness: 1,
  }));
  clouds.renderOrder = 2;
  scene.add(clouds);

  // ---- stars ----
  progress('Placing star field…', 0.86);
  const sg = new THREE.BufferGeometry(); const N = 5000;
  const sp = new Float32Array(N * 3), sc = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(1400 + Math.random() * 900);
    sp.set([v.x, v.y, v.z], i * 3);
    const t = Math.random(); const c = new THREE.Color().setHSL(0.55 + t * 0.12, 0.4, 0.6 + Math.random() * 0.4);
    sc.set([c.r, c.g, c.b], i * 3);
  }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, map: starTex(), depthWrite: false }));
  scene.add(stars);

  // ---- orbit rings (decorative) ----
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x2a6f9a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(R * 1.29, R * 1.292, 256), ringMat);
  ring1.rotation.x = Math.PI / 2; scene.add(ring1);

  // ---- region labels ----
  const labels = new THREE.Group(); scene.add(labels);
  const addLabel = (text, lat, lon, color, size = 1, sub = '') => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
    g.font = '700 54px "Rajdhani", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillStyle = color;
    g.shadowColor = color; g.shadowBlur = 14; g.fillText(text, 256, 62);
    if (sub) { g.font = '500 26px "Rajdhani", sans-serif'; g.shadowBlur = 0; g.fillStyle = 'rgba(220,235,255,.75)'; g.fillText(sub, 256, 104); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.85 }));
    s.position.copy(llToVec(lat, lon, 5)); s.scale.set(28 * size, 7 * size, 1);
    s.userData.normal = s.position.clone().normalize();
    labels.add(s);
  };
  addLabel('AURELION', 52, -60, '#6cc8ff', 1, 'Federation · AI: AEGIS');
  addLabel('KHARVOS', 52, 60, '#ff7a6b', 1, 'Dominion · AI: HYDRA');
  addLabel('MERIDIAN SEA', 28, 0, '#7fd8ff', 0.8, '');
  addLabel('SHARD ARCHIPELAGO', -20, 0, '#ffd66b', 0.75, 'contested');
  addLabel('AUSTRAL WASTES', -50, 10, '#b8c4d0', 0.65, 'neutral');
  addLabel('SOLACE ISLES', 26, 168, '#b8c4d0', 0.6, 'neutral');

  progress('World ready', 0.9);
  return { globe, clouds, atmo, stars, labels };
}
