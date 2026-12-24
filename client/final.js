/* The Final look for the client page (13 Dec 2026): the villa as designed, from the architectural Revit model
   (arc.json, made by tools/arc_build.py), in its finishes: the stone cladding with its pentagon joints, smooth render
   in the stone's colour, the white screen of the gate (open cells in the stone's pattern), glass, dark frames, the roof, paving and planters. It
   stands on the structure in the same coordinates (the page's model centre), and setReveal() shows it from the ground
   up to a height, so the page can move between the structure as it stands and the finished villa. setCut() cuts it
   at a height above a floor, as in a plan: the walls cut open show dark (their insides, drawn flat), as in a drawing.
   arc.json is the client's design: it is not in the public repository (see tools/arc_build.py). */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// how each kind of surface looks (PBR); the stone takes its colour from the pentagon texture
const LOOK = {
  stone: { color: 0xffffff, roughness: 0.88 },
  render: { color: 0xe7e1d7, roughness: 0.9 },
  block: { color: 0xd8d3ca, roughness: 0.95 },
  roof: { color: 0xd3cdc3, roughness: 0.95 },
  gravel: { color: 0xcac3b6, roughness: 1 },
  paving: { color: 0xe3dac9, roughness: 0.72 },
  epoxy: { color: 0x8e9195, roughness: 0.55 },
  grass: { color: 0x6f8f4a, roughness: 1 },
  earth: { color: 0x7d5f45, roughness: 1 },
  wood: { color: 0x9b7350, roughness: 0.6 },
  concrete: { color: 0xc8c3ba, roughness: 0.9 },
  frame: { color: 0x3d4247, roughness: 0.42, metalness: 0.45 },
  lattice: { color: 0xf4f3ef, roughness: 0.55 },
  glass: { color: 0x2a3844, roughness: 0.05, metalness: 0.15, transparent: true, opacity: 0.84, envMapIntensity: 1.7 },
};
const ENV = 0.36;      // the room light the surfaces reflect (the page's sun and sky light them too)
const STONE_M = 1.5;   // one stone texture covers 1.5 m: pentagons of about 0.75 m, as on the renders
const SCREEN_M = 1.6;  // the gate's screen: the same pattern, open, a little larger
const CAP = new Set(['stone', 'render', 'block', 'concrete']); // the solids a floor's cut opens: walls, piers, parapets

// the pentagons of a Cairo tiling over 2 x 2 grid units (one texture), with the points (in grid units) of each face
function cairoFaces() {
  const L = 0.36, faces = [];
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) {
    if ((((i + j) % 2) + 2) % 2 === 0) {
      faces.push([[i - L / 2, j], [i + L / 2, j], [i + 0.5, j + 0.5], [i, j + 1 - L / 2], [i - 0.5, j + 0.5]]);
      faces.push([[i + L / 2, j], [i - L / 2, j], [i - 0.5, j - 0.5], [i, j - 1 + L / 2], [i + 0.5, j - 0.5]]);
    } else {
      faces.push([[i, j - L / 2], [i, j + L / 2], [i + 0.5, j + 0.5], [i + 1 - L / 2, j], [i + 0.5, j - 0.5]]);
      faces.push([[i, j + L / 2], [i, j - L / 2], [i - 0.5, j - 0.5], [i - 1 + L / 2, j], [i - 0.5, j + 0.5]]);
    }
  }
  return faces;
}
const texOf = (cv, anisotropy) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t; };
// the cladding: each stone a little different, thin joints, a fine grain
function cairoTexture(anisotropy) {
  const px = 1024, s = px / 2, cv = document.createElement('canvas'); cv.width = cv.height = px;
  const g = cv.getContext('2d');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const faces = cairoFaces();
  g.fillStyle = '#a99f8f'; g.fillRect(0, 0, px, px);
  g.lineJoin = 'round';
  for (const f of faces) {
    const v = 214 + Math.round((rnd() - 0.5) * 12);
    g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
    g.beginPath(); f.forEach(([x, y], k) => (k ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(138,128,112,0.95)'; g.lineWidth = 6.5; g.stroke();
  }
  // a fine grain over the stone
  const im = g.getImageData(0, 0, px, px), d = im.data;
  for (let k = 0; k < d.length; k += 4) { const n = (rnd() - 0.5) * 9; d[k] += n; d[k + 1] += n; d[k + 2] += n; }
  g.putImageData(im, 0, 0);
  return texOf(cv, anisotropy);
}
// the gate's screen: the same pattern as open cells between white bars (alpha)
function screenTexture(anisotropy) {
  const px = 1024, s = px / 2, cv = document.createElement('canvas'); cv.width = cv.height = px;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, px, px); g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.lineWidth = 0.05 / SCREEN_M * px; // bars of 50 mm
  for (const f of cairoFaces()) { g.beginPath(); f.forEach(([x, y], k) => (k ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.closePath(); g.stroke(); }
  return texOf(cv, anisotropy);
}

// The design's planting (tools/plants_build.py): each kind of plant once, light, and every plant of it by its place and turn. It is cut
// and revealed with the villa; the page shows it when the villa is finished, and on a floor's plan
function planting(P, { cx, cz, env, plane, shadows }) {
  const raw = atob(P.bin), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const garden = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMap: env, envMapIntensity: ENV, clippingPlanes: [plane], clipShadows: true });
  garden.name = 'garden';
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); }; // a leaf's two sides are lit alike
  const m4 = new THREE.Matrix4(), c3 = new THREE.Color();
  P.kinds.forEach((K, k) => {
    const list = P.at.filter(a => a[0] === k); if (!list.length) return;
    const q = new Uint16Array(u8.buffer, K.vb, K.vn * 3), pos = new Float32Array(K.vn * 3), nor = new Float32Array(K.vn * 3), col = new Float32Array(K.vn * 3);
    let top = 0;
    for (let i = 0; i < K.vn; i++) { // the kind's own metres, from the middle of the plant: x, height, -y
      pos[3 * i] = q[3 * i] * P.unit + K.o[0]; pos[3 * i + 1] = q[3 * i + 2] * P.unit + K.o[2]; pos[3 * i + 2] = -(q[3 * i + 1] * P.unit + K.o[1]);
      top = Math.max(top, pos[3 * i + 1]);
    }
    const up = y => Math.max(y + top * 0.6, top * 0.2); // outwards is never downwards: a trunk is lit from the side, not from below
    const ix = new Uint16Array(u8.buffer, P.posBytes + K.ib, K.in), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), out = new THREE.Vector3(), far = Math.max(...K.o.map(Math.abs));
    // the light on the foliage: each leaf's own face, turned outwards, and the plant as one mass; darker inside the plant than at its edge
    for (let i = 0; i < K.in; i += 3) {
      const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3];
      e1.set(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]); e2.set(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]); e1.cross(e2).normalize();
      out.set(pos[a], up(pos[a + 1]), pos[a + 2]); if (e1.dot(out) < 0) e1.negate();
      for (const j of [a, b, c]) { nor[j] += e1.x; nor[j + 1] += e1.y; nor[j + 2] += e1.z; }
    }
    for (let i = 0; i < K.vn; i++) {
      const j = 3 * i; e1.set(nor[j], nor[j + 1], nor[j + 2]).normalize(); out.set(pos[j], up(pos[j + 1]), pos[j + 2]).normalize(); e1.lerp(out, 0.45).normalize();
      nor[j] = e1.x; nor[j + 1] = e1.y; nor[j + 2] = e1.z;
    }
    let v = 0; for (const [n, hex] of K.c) {
      c3.setHex(hex);
      for (const e = v + n; v < e; v++) { const s = 0.42 + 0.4 * Math.min(1, Math.hypot(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]) / far); col[3 * v] = c3.r * s; col[3 * v + 1] = c3.g * s; col[3 * v + 2] = c3.b * s; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    const m = new THREE.InstancedMesh(g, mat, list.length); m.name = 'plants'; m.frustumCulled = false; m.raycast = () => {};
    list.forEach(([, X, Y, Z, deg], j) => m.setMatrixAt(j, m4.makeRotationY(deg * Math.PI / 180).setPosition(X - cx, Z, -Y - cz)));
    m.castShadow = m.receiveShadow = shadows;
    garden.add(m);
  });
  return garden;
}

export function createFinal(mj, { centre, renderer, scene, shadows }) {
  const H = mj.header, [ox, oy, oz] = H.origin, cx = centre.cx, cz = centre.cz;
  const raw = atob(mj.bin), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const q = new Uint16Array(u8.buffer, 0, H.vertexCount * 3);
  const group = new THREE.Group(); group.name = 'final'; group.visible = false;
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);   // shows y <= plane.constant
  renderer.localClippingEnabled = true;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const stoneMap = cairoTexture(an), screenMap = screenTexture(an);
  let minY = 1e9, maxY = -1e9, cutOn = false;
  const box = new THREE.Box3(), caps = [];
  const capMat = new THREE.MeshBasicMaterial({ color: 0x3a3634, side: THREE.BackSide, clippingPlanes: [plane] });
  for (const c of H.classes) {
    const pos = new Float32Array(c.vn * 3);
    for (let i = 0; i < c.vn; i++) {
      const k = (c.vo + i) * 3, X = q[k] * H.unit + ox, Y = q[k + 1] * H.unit + oy, Z = q[k + 2] * H.unit + oz;
      pos[3 * i] = X - cx; pos[3 * i + 1] = Z; pos[3 * i + 2] = -Y - cz;
      if (Z < minY) minY = Z; if (Z > maxY) maxY = Z;
    }
    const src = c.w === 4 ? new Uint32Array(u8.buffer, H.posBytes + c.ib, c.in) : new Uint16Array(u8.buffer, H.posBytes + c.ib, c.in);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(c.w === 4 ? new Uint32Array(src) : new Uint16Array(src), 1));
    geo.computeVertexNormals();
    const look = { ...LOOK[c.k] || LOOK.render };
    if (c.k === 'stone' || c.k === 'lattice') { // box mapping in metres, by the way each face looks
      const n = geo.getAttribute('normal'), uv = new Float32Array(c.vn * 2);
      const su = c.k === 'stone' ? STONE_M : SCREEN_M, sv = su;
      for (let i = 0; i < c.vn; i++) {
        const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
        let u, v;
        if (ny > 0.75) { u = x; v = z; } else if (nx > nz) { u = z; v = y; } else { u = x; v = y; }
        uv[2 * i] = u / su; uv[2 * i + 1] = v / sv;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (c.k === 'stone') look.map = stoneMap;
      else { look.map = screenMap; look.alphaTest = 0.5; }
    }
    const mat = new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: ENV, ...look, side: THREE.DoubleSide, clippingPlanes: [plane], clipShadows: true });
    const m = new THREE.Mesh(geo, mat); m.name = c.k;
    if (shadows) { m.castShadow = c.k !== 'glass'; m.receiveShadow = true; }
    if (c.k === 'glass') m.renderOrder = 5;
    group.add(m);
    if (CAP.has(c.k)) { const cm = new THREE.Mesh(geo, capMat); cm.name = 'cut'; cm.visible = false; group.add(cm); caps.push({ m, cm }); }
    geo.computeBoundingBox(); box.union(geo.boundingBox);
  }
  const garden = mj.plants ? planting(mj.plants, { cx, cz, env, plane, shadows }) : null;
  if (garden) group.add(garden);
  scene.add(group);
  return {
    group, minY, maxY, box, plane, capMat, garden,
    setReveal(v) { plane.constant = minY - 0.02 + (maxY - minY + 0.06) * Math.min(1, Math.max(0, v)); },
    setCut(y) { // y: show the villa up to this height, as in a plan, the cut walls dark; null: back to setReveal
      const on = y != null;
      if (on) plane.constant = y;
      if (on === cutOn) return;
      cutOn = on; // the cut faces show the walls' insides: front faces only on the walls, and their back faces dark
      for (const { m, cm } of caps) { cm.visible = on; m.material.side = on ? THREE.FrontSide : THREE.DoubleSide; m.material.needsUpdate = true; }
    },
    setCutColor(hex) { capMat.color.setHex(hex); },
    setShown(on) { group.visible = !!on; },
    setDark(dark) { // at night the windows glow warm, as on the dusk render
      group.traverse(o => {
        if (!o.isMesh) return;
        if (o.name === 'glass') o.material.envMapIntensity = dark ? 1.1 : 1.7;
        if (o.name === 'glass') { o.material.emissive.setHex(dark ? 0xffd39a : 0x000000); o.material.emissiveIntensity = dark ? 0.42 : 0; }
      });
    },
  };
}
