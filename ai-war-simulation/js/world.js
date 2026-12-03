import * as THREE from 'three';
import { R, latLonToUnit, setLandMask } from './terrain.js';
import { NATIONS, LINES, PLACES } from './data.js';

export function llToVec(lat, lon, alt = 0, out = new THREE.Vector3()) {
  const u = latLonToUnit(lat, lon);
  return out.set(u[0], u[1], u[2]).multiplyScalar(R + alt);
}

const NATION_LABEL = { UKR: [49.2, 31.0], RUS: [55.5, 44.0], ISR: [30.6, 34.6], IRN: [32.2, 55.0], YEM: [15.8, 46.5], IND: [23.5, 79.0], PAK: [29.2, 68.8], CHN: [33.0, 106.0], TWN: [23.4, 121.2], USA: [39.0, -98.0], JPN: [37.0, 139.5] };

export function textSprite(text, color, size = 1, sub = '', font = 700) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.font = `${font} 52px "Rajdhani","Segoe UI",sans-serif`; g.textAlign = 'center'; g.fillStyle = color;
  g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 10; g.fillText(text, 256, 60);
  if (sub) { g.font = '500 26px "Rajdhani",sans-serif'; g.fillStyle = 'rgba(220,235,255,.8)'; g.fillText(sub, 256, 100); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(8 * size, 2 * size, 1);
  return s;
}

export async function buildWorld(scene, progress, renderer) {
  const mgr = new THREE.LoadingManager();
  mgr.onProgress = (url, a, b) => progress(`Loading Earth imagery (${a}/${b})…`, (a / b) * 0.55);
  const tl = new THREE.TextureLoader(mgr);
  const load = (u) => new Promise((res, rej) => tl.load(u, res, undefined, rej));
  const [day, night, brc, nrm] = await Promise.all([
    load('assets/earth_day_4096.jpg'), load('assets/earth_night_4096.jpg'),
    load('assets/earth_bump_roughness_clouds_4096.jpg'), load('assets/earth_normal_2048.jpg'),
  ]);
  day.colorSpace = THREE.SRGBColorSpace; night.colorSpace = THREE.SRGBColorSpace;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [day, night, brc, nrm]) t.anisotropy = Math.min(8, aniso);
  setLandMask(brc.image);

  progress('Loading national borders…', 0.58);
  const borders = await (await fetch('assets/borders.json')).json();

  // ---- belligerent tint overlay ----
  progress('Painting nations at war…', 0.64);
  const TW = 2048, TH = 1024;
  const tc = document.createElement('canvas'); tc.width = TW; tc.height = TH; const tg = tc.getContext('2d');
  const drawRing = (pts, shift) => {
    tg.beginPath();
    let prev = null, off = 0;
    for (let i = 0; i < pts.length; i += 2) {
      let lon = pts[i] + off; const lat = pts[i + 1];
      if (prev != null && Math.abs(lon - prev) > 180) { off += lon > prev ? -360 : 360; lon = pts[i] + off; }
      prev = lon;
      const x = ((lon + shift + 180) / 360) * TW, y = ((90 - lat) / 180) * TH;
      if (i === 0) tg.moveTo(x, y); else tg.lineTo(x, y);
    }
    tg.closePath(); tg.fill();
  };
  for (const c of borders) {
    const n = NATIONS[c.i] ? c.i : null; if (!n) continue;
    tg.fillStyle = NATIONS[n].color;
    for (const r of c.r) for (const sh of [-360, 0, 360]) drawRing(r, sh);
  }
  const tint = new THREE.CanvasTexture(tc); tint.colorSpace = THREE.SRGBColorSpace;

  // ---- Earth shader ----
  progress('Compiling Earth shaders…', 0.7);
  const sunDir = new THREE.Vector3(1, 0.4, 0.6).normalize();
  const earthMat = new THREE.ShaderMaterial({
    uniforms: { day: { value: day }, night: { value: night }, brc: { value: brc }, nrm: { value: nrm }, tint: { value: tint }, sun: { value: sunDir }, tintAmt: { value: 0.2 }, time: { value: 0 }, detail: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 wp=modelMatrix*vec4(position,1.); vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform sampler2D day, night, brc, nrm, tint; uniform vec3 sun; uniform float tintAmt; uniform float time; uniform float detail;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){
        vec3 N0=normalize(vN);
        vec3 q0=dFdx(vP), q1=dFdy(vP); vec2 s0=dFdx(vUv), s1=dFdy(vUv);
        vec3 T=normalize(q0*s1.t-q1*s0.t+1e-6); vec3 B=normalize(-q0*s1.s+q1*s0.s+1e-6);
        vec3 mn=texture2D(nrm,vUv).xyz*2.0-1.0; mn.xy*=0.55;
        vec3 N=normalize(mat3(T,B,N0)*normalize(mn));
        N=normalize(mix(N0,N,0.6)); if(dot(N,N0)<0.75) N=N0;
        vec3 V=normalize(cameraPosition-vP);
        float ndl=dot(N,sun), ndl0=dot(N0,sun);
        vec4 m=texture2D(brc,vUv);
        float land=smoothstep(0.35,0.6,m.g);
        vec3 d=texture2D(day,vUv).rgb;
        float dt1=texture2D(nrm,vUv*37.0).x, dt2=texture2D(brc,vUv*91.0).r;
        d*=mix(1.0, 0.78+0.22*dt1+0.25*(dt2-0.5), detail*land);
        float lit=smoothstep(-0.18,0.35,ndl0);
        vec3 col=d*(0.04+0.92*max(ndl,0.0)*lit);
        vec3 nl=texture2D(night,vUv).rgb;
        col+=nl*vec3(1.0,0.82,0.55)*2.0*smoothstep(0.12,-0.28,ndl0);
        float spec=pow(max(dot(reflect(-sun,N0),V),0.0),38.0)*(1.0-land)*lit;
        col+=vec3(1.0,0.92,0.75)*spec*0.35;
        float fr=pow(1.0-max(dot(N0,V),0.0),3.0);
        col+=vec3(0.25,0.55,1.0)*fr*(0.4*lit+0.05);
        vec4 tn=texture2D(tint,vUv);
        float pulse=0.85+0.15*sin(time*1.4);
        col=mix(col, tn.rgb*(0.2+0.8*lit)*0.9+col*0.45, tn.a*tintAmt*pulse);
        col+=tn.rgb*tn.a*0.035*(1.0-lit);
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 192), earthMat);
  globe.name = 'globe'; scene.add(globe);

  // ---- clouds ----
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { brc: { value: brc }, sun: { value: sunDir }, op: { value: 0.36 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D brc; uniform vec3 sun; uniform float op; varying vec2 vUv; varying vec3 vN;
      void main(){ float c=texture2D(brc,vUv).b; float l=smoothstep(-0.2,0.4,dot(normalize(vN),sun)); c=smoothstep(0.25,0.9,c);
        gl_FragColor=vec4(vec3(1.0)*(0.06+0.95*l), c*op*(0.2+0.8*l)); }`,
  });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(R + 0.45, 160, 120), cloudMat);
  clouds.renderOrder = 1; scene.add(clouds);

  // ---- atmosphere ----
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 128, 96), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { sun: { value: sunDir } },
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 wp=modelMatrix*vec4(position,1.); vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform vec3 sun; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 V=normalize(cameraPosition-vP); float i=pow(1.0-abs(dot(vN,V)),2.4);
        float l=smoothstep(-0.4,0.5,dot(normalize(vP),sun));
        gl_FragColor=vec4(vec3(0.3,0.62,1.0)*(0.15+1.0*l), i*(0.15+0.85*l)); }`,
  }));
  scene.add(atmo);

  // ---- stars ----
  progress('Placing star field…', 0.76);
  const sc = document.createElement('canvas'); sc.width = sc.height = 32; const sg2 = sc.getContext('2d');
  const gr = sg2.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  sg2.fillStyle = gr; sg2.fillRect(0, 0, 32, 32);
  const sgeo = new THREE.BufferGeometry(); const NS = 7000; const sp = new Float32Array(NS * 3), scol = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(1600 + Math.random() * 900); sp.set([v.x, v.y, v.z], i * 3); const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.15, 0.35, 0.55 + Math.random() * 0.45); scol.set([c.r, c.g, c.b], i * 3); }
  sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sgeo.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  scene.add(new THREE.Points(sgeo, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false })));

  // ---- borders ----
  progress('Drawing borders…', 0.8);
  const posAll = [], posWar = [], colWar = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const c of borders) {
    const col = NATIONS[c.i] ? new THREE.Color(NATIONS[c.i].color) : null;
    for (const r of c.r) {
      for (let i = 0; i < r.length - 2; i += 2) {
        if (Math.abs(r[i] - r[i + 2]) > 180) continue;
        llToVec(r[i + 1], r[i], 0.06, a); llToVec(r[i + 3], r[i + 2], 0.06, b);
        if (col) { posWar.push(a.x, a.y, a.z, b.x, b.y, b.z); colWar.push(col.r, col.g, col.b, col.r, col.g, col.b); }
        else posAll.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(posAll, 3));
  const bordersAll = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xbcd7ee, transparent: true, opacity: 0.26, depthWrite: false }));
  scene.add(bordersAll);
  const bw = new THREE.BufferGeometry(); bw.setAttribute('position', new THREE.Float32BufferAttribute(posWar, 3)); bw.setAttribute('color', new THREE.Float32BufferAttribute(colWar, 3));
  const bordersWar = new THREE.LineSegments(bw, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(bordersWar);

  // ---- front lines / boundaries ----
  progress('Drawing front lines & the Line of Control…', 0.84);
  const lines = [];
  for (const L of LINES) {
    const pts = L.pts.map(([la, lo]) => llToVec(la, lo, 0.08));
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, pts.length * 12, 0.03, 6, false);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(L.color) }, t: { value: 0 }, dash: { value: L.dash ? 1 : 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 c; uniform float t; uniform float dash; varying vec2 vUv;
        void main(){ float s=fract(vUv.x*40.0-t*0.6); float d=dash>0.5?step(0.45,s):1.0; float pulse=0.6+0.4*smoothstep(0.0,0.15,fract(vUv.x*6.0-t*0.25));
          gl_FragColor=vec4(c*1.8*pulse, d*0.95); }`,
    });
    const m = new THREE.Mesh(geo, mat); scene.add(m); lines.push(m);
    const mid = L.pts[Math.floor(L.pts.length / 2)];
    const lab = textSprite(L.name, '#' + new THREE.Color(L.color).getHexString(), 0.5, '', 600);
    lab.position.copy(llToVec(mid[0] + 0.5, mid[1] - 1.4, 1.2)); lab.userData.normal = lab.position.clone().normalize();
    scene.add(lab); lines.push(lab);
  }

  // ---- labels ----
  const labels = new THREE.Group(); scene.add(labels);
  for (const [n, [la, lo]] of Object.entries(NATION_LABEL)) {
    const s = textSprite(NATIONS[n].name.toUpperCase(), NATIONS[n].color, n === 'TWN' || n === 'ISR' ? 0.45 : n === 'RUS' || n === 'CHN' || n === 'USA' ? 1.6 : 0.9);
    s.position.copy(llToVec(la, lo, 1.5)); s.userData.normal = s.position.clone().normalize(); labels.add(s);
  }
  for (const p of PLACES) {
    const s = textSprite(p.name, '#9fd8ff', 0.5, '', 500); s.material.opacity = 0.7;
    s.position.copy(llToVec(p.lat, p.lon, 0.8)); s.userData.normal = s.position.clone().normalize(); labels.add(s);
  }

  progress('World ready', 0.9);
  return { globe, clouds, atmo, labels, lines, sunDir, earthMat, bordersAll, bordersWar };
}
