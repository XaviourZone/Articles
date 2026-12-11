// Component registry: tags meshes with a component id so clicks can be traced back to INFO entries.
import * as THREE from '../lib/three/three.module.min.js';

export function makeScene(name) {
  const group = new THREE.Group(); group.name = name;
  const comps = {}; const pickables = [];
  function reg(id, obj) {
    obj.traverse(o => {
      if (o.isMesh) {
        o.userData.comp = id;
        (comps[id] ||= { id, meshes: [] }).meshes.push(o);
        pickables.push(o);
      }
    });
    return obj;
  }
  return { group, comps, pickables, reg, anchors: {}, paths: {}, update: () => {} };
}

// invisible but clickable box (for features drawn only in a texture)
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
export function hitBox(w, h, d) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat); }

// a flat ribbon following a curve (flex cables)
export function ribbon(curve, width, mat, seg = 120) {
  const pos = [], idx = []; const up = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, p = curve.getPointAt(u), tng = curve.getTangentAt(u);
    const radial = new THREE.Vector3(p.x, 0, p.z).normalize();
    up.crossVectors(tng, radial).normalize().multiplyScalar(width / 2);
    pos.push(p.x - up.x, p.y - up.y, p.z - up.z, p.x + up.x, p.y + up.y, p.z + up.z);
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

// canvas texture helper
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
