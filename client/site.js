/* The building site around the structure, for the client page (v2, 8 Dec 2026): ground and excavation, hoarding,
   site cabins, materials, a tower crane, an excavator, trucks, workers and the props of the slab formwork. Low-poly
   shapes in flat colours with dark edges, like a Revit shaded view. The page tells it the date (what is on site, how deep the pit is, where the work
   is) with update(), and tick() moves the machines and people. Units are metres, y is up, the building is centred
   on x = z = 0 and its front (the street side) faces +z.
   With opt.plot (v3, 13 Dec 2026) the site is the real plot from the survey: 22.0 x 25.5 m, the basement dug to its
   boundaries, the street in front (opt.context: its width, the pavement, the side street opposite), the three
   neighbours behind their boundary walls, the hoarding along the street. setFinal(true) hides the works for the
   Final look and shows the finished frontage with its planting. */
import * as THREE from 'three';

const C = {
  ground: 0xdccba6, site: 0xcdb78f, street: 0x55585d, curb: 0xc6c1b5, mark: 0xf1f0ea,
  top: 0x6e4a2b, sand: 0xd4a862, dense: 0xae7746, rock: 0x998c7b, floor: 0x8a7151, fill: 0xbca37a, pcc: 0xb7b4ac, red: 0xd2392b,
  yellow: 0xf2b600, yellowD: 0xd99a00, dark: 0x3b3d40, conc: 0xa9a69f, white: 0xf0f0ec, glass: 0x2d4256,
  rust: 0x8a4a2a, ply: 0xcc9d5f, timber: 0xa8794a, panel: 0xecebe6, band: 0x34465c, post: 0x8c9197,
  drum: 0xe2622c, vest: 0xff7b1c, shirt: 0x35558a, pants: 0x2b3343, skin: 0xc58a5d, hatW: 0xf6f6f2, hatY: 0xffcf1a,
  tyre: 0x1f1f1f, hub: 0xbcbcbc, container: 0x4e6d8c, baladia: 0x5f8a6a, gen: 0xd9c12f, cabBlue: 0x2f5d9a,
  tipper: 0xc78b2b, load: 0xa47b50, skip: 0x7d7f83, prop: 0xb5482e,
};
const STRATA = [[0, 0.45, C.top], [0.45, 1.9, C.sand], [1.9, 3.7, C.dense], [3.7, 99, C.rock]];

const smooth = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);

export function createSite(opt) {
  const g0 = opt.groundY ?? -0.5;           // natural ground (street level)
  const B = opt.box;                         // the building: { minX, maxX, minZ, maxZ, minY, maxY }; opt.pit: the basement
  const shadows = !!opt.shadows;
  const root = new THREE.Group(); root.name = 'site';
  const PL = opt.plot || null;               // the real plot (survey), in scene metres: { minX, maxX, minZ, maxZ }; maxZ = the street side
  const CX = opt.context || {};              // the street and the neighbours (app.js SURVEY)
  const works = new THREE.Group(); works.name = 'works'; root.add(works); // the building works: hidden in the Final look

  /* ---------- materials ---------- */
  const mats = new Map();
  const mat = (c, extra) => { const k = c + (extra ? JSON.stringify(extra) : ''); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra })); return mats.get(k); };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.38 });
  const shadow = (o, cast = true, receive = true) => { if (shadows) { o.castShadow = cast; o.receiveShadow = receive; } return o; };
  const withEdges = (mesh, angle = 25) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle), edgeMat); e.raycast = () => {}; mesh.add(e); return mesh; };
  function box(w, h, d, color, x, y, z, parent, edges = true) {
    const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)));
    m.position.set(x, y, z); if (edges) withEdges(m); parent.add(m); return m;
  }
  // thin bars between points, merged into one geometry (crane lattice, fence posts, lane marks)
  const UP = new THREE.Vector3(0, 1, 0);
  function bars(segs, t) {
    const base = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const bp = base.getAttribute('position').array, bn = base.getAttribute('normal').array, n = bp.length;
    const pos = new Float32Array(segs.length * n), nor = new Float32Array(segs.length * n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    segs.forEach((g, i) => {
      const a = new THREE.Vector3(g[0], g[1], g[2]), b = new THREE.Vector3(g[3], g[4], g[5]);
      d.subVectors(b, a); const len = d.length() || 1e-3; d.normalize();
      q.setFromUnitVectors(UP, d); p.addVectors(a, b).multiplyScalar(0.5); s.set(g[6] ?? t, len, g[7] ?? g[6] ?? t);
      m.compose(p, q, s); nm.getNormalMatrix(m);
      for (let k = 0; k < n; k += 3) {
        v.set(bp[k], bp[k + 1], bp[k + 2]).applyMatrix4(m); pos[i * n + k] = v.x; pos[i * n + k + 1] = v.y; pos[i * n + k + 2] = v.z;
        v.set(bn[k], bn[k + 1], bn[k + 2]).applyMatrix3(nm).normalize(); nor[i * n + k] = v.x; nor[i * n + k + 1] = v.y; nor[i * n + k + 2] = v.z;
      }
    });
    base.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return geo;
  }
  const barMesh = (segs, t, color, parent) => { const m = shadow(new THREE.Mesh(bars(segs, t), mat(color))); parent.add(m); return m; };
  // boxes given by centre and size, merged (fence panels)
  const boxSegs = list => list.map(b => [b.x, b.y - b.h / 2, b.z, b.x, b.y + b.h / 2, b.z, b.w, b.d]);

  /* ---------- layout ---------- */
  const work = PL ? 0 : 2.0, batter = PL ? 0 : 0.5; // working space at the bottom of the pit, and the side slope (h per v); on the real plot the basement fills it
  const PIT = opt.pit || B;                   // the excavation: round the basement (the page passes its footprint)
  const bottom = Math.min(PIT.minY ?? B.minY, g0 - 1) - 0.1;
  const depthFull = g0 - bottom;
  const topOff = work + batter * depthFull;
  const PAVE = CX.pavement ?? 2.0, CARR = CX.carriage ?? 11.0, STREET = CX.street ?? 15.0; // pavement, carriageway, street between plot lines
  const F = PL ? { minX: PL.minX, maxX: PL.maxX, minZ: PL.minZ, maxZ: PL.maxZ + PAVE } // the plot and its pavement, inside the hoarding
    : { minX: B.minX - topOff - 6, maxX: B.maxX + topOff + 6, minZ: B.minZ - topOff - 6, maxZ: B.maxZ + topOff + 5 };
  const gate = PL ? [PL.maxX - 8.6, PL.maxX - 2.2] : [B.minX - 1.5, B.minX + 7.5];  // the gate in the front hoarding (on the plot: where the ramp goes down)
  const exAt = PL ? { x: PL.maxX - 4.4, z: PIT.maxZ - 3.6 } : { x: B.maxX + topOff + 3.0, z: B.maxZ - 4 }; // the excavator: in the pit on the plot, else on the right of it
  const backZ = F.minZ + 1.75;                // the strip behind the pit: cabins and materials

  /* ---------- ground, street ---------- */
  const terrain = new THREE.Group(); root.add(terrain);
  {
    const outer = new THREE.Shape(); outer.absarc(0, 0, 420, 0, Math.PI * 2, false);
    const h = new THREE.Path(); h.moveTo(F.minX, -F.maxZ); h.lineTo(F.maxX, -F.maxZ); h.lineTo(F.maxX, -F.minZ); h.lineTo(F.minX, -F.minZ); h.closePath();
    outer.holes.push(h);
    const gg = new THREE.ShapeGeometry(outer, 48); gg.rotateX(-Math.PI / 2);
    const m = shadow(new THREE.Mesh(gg, mat(C.ground)), false, true); m.position.y = g0 - 0.03; terrain.add(m);
  }
  const siteGround = (() => {
    const s = new THREE.Shape(); s.moveTo(F.minX, -F.maxZ); s.lineTo(F.maxX, -F.maxZ); s.lineTo(F.maxX, -F.minZ); s.lineTo(F.minX, -F.minZ); s.closePath();
    // the pit's opening, kept just inside the plot's outline: on the real plot the basement reaches 0.12 m past the back
    // boundary, and a hole that crosses its outline breaks the triangulation (a wedge of ground was drawn over the pit)
    const e = 0.05, x0 = Math.max(PIT.minX - topOff, F.minX + e), x1 = Math.min(PIT.maxX + topOff, F.maxX - e), z0 = Math.max(PIT.minZ - topOff, F.minZ + e), z1 = Math.min(PIT.maxZ + topOff, F.maxZ - e);
    const h = new THREE.Path();
    h.moveTo(x0, -z1); h.lineTo(x1, -z1); h.lineTo(x1, -z0); h.lineTo(x0, -z0); h.closePath();
    s.holes.push(h);
    const gg = new THREE.ShapeGeometry(s); gg.rotateX(-Math.PI / 2);
    const m = shadow(new THREE.Mesh(gg, mat(C.site)), false, true); m.position.y = g0; terrain.add(m); return m;
  })();
  if (!PL) { // street with pavement and lane marks along the front
    const z0 = F.maxZ + 0.2;
    const pv = box(700, 0.16, 2.6, C.curb, 0, g0 + 0.08, z0 + 1.3, terrain, false); pv.receiveShadow = shadows;
    const st = shadow(new THREE.Mesh(new THREE.PlaneGeometry(700, 9), mat(C.street)), false, true);
    st.rotation.x = -Math.PI / 2; st.position.set(0, g0 + 0.02, z0 + 2.6 + 4.5); terrain.add(st);
    const marks = []; for (let x = -150; x < 150; x += 7) marks.push([x, g0 + 0.035, z0 + 7.1, x + 3.2, g0 + 0.035, z0 + 7.1, 0.16, 0.02]);
    const mm = new THREE.Mesh(bars(marks.map(s => [s[0], s[1], s[2], s[3], s[4], s[5]]), 0.16), mat(C.mark)); terrain.add(mm);
  }
  const zP = PL ? PL.maxZ : F.maxZ;           // the plot's street side (the property line)
  const zC = zP + PAVE, zF = zC + CARR, zS = zP + STREET; // the kerb on our side, the far kerb, the far property line
  const SS = CX.side || null;                // the side street opposite: { x0, x1 } between its property lines, splay ends { l, r }
  const flat = (x0, x1, z0, z1, y, color, parent = terrain) => { // a level surface from x0..x1, z0..z1 at height y
    const m = shadow(new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat(color)), false, true);
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); parent.add(m); return m;
  };
  const kerb = (x0, x1, z0, z1, parent = terrain) => { const m = box(x1 - x0, 0.16, z1 - z0, C.curb, (x0 + x1) / 2, g0 + 0.08, (z0 + z1) / 2, parent, false); m.receiveShadow = shadows; return m; };
  let frontPave = null;
  if (PL) {
    const X0 = -140, X1 = 140;
    flat(X0, X1, zC, zF, g0 + 0.02, C.street);                                  // the carriageway
    kerb(X0, PL.minX, zP, zC); kerb(PL.maxX, X1, zP, zC);                       // our pavement, either side of the plot
    frontPave = kerb(PL.minX, PL.maxX, zP, zC); frontPave.visible = false;      // in front of the plot: inside the hoarding until the end
    const marks = []; for (let x = X0 + 2; x < X1 - 4; x += 7) marks.push([x, g0 + 0.035, (zC + zF) / 2, x + 3.2, g0 + 0.035, (zC + zF) / 2]);
    if (SS) {
      const a = SS.x0 + PAVE, b = SS.x1 - PAVE, zEnd = zS + 75;
      kerb(X0, SS.x0, zF, zS); kerb(SS.x1, X1, zF, zS);                         // the far pavement, to the side street
      flat(a, b, zF, zEnd, g0 + 0.02, C.street);                                // the side street, straight away from the villa
      kerb(SS.x0, a, zF, zEnd); kerb(b, SS.x1, zF, zEnd);
      for (let z = zF + 4; z < zEnd - 4; z += 7) marks.push([(a + b) / 2, g0 + 0.035, z, (a + b) / 2, g0 + 0.035, z + 3.2]);
    } else kerb(X0, X1, zF, zS);
    terrain.add(new THREE.Mesh(bars(marks, 0.16), mat(C.mark)));
    // the neighbours: houses behind boundary walls, as plain blocks (their floors from the page, 2 by default)
    const N = CX.floors || {}, W = 0.2, WH = 2.8;
    const ctxG = new THREE.Group(); ctxG.name = 'neighbours'; root.add(ctxG);
    const NB = { wall: 0xd9ceb9, house: 0xe7dfd1, annex: 0xddd3c2, top: 0xcfc5b3 };
    const walls = (pts, skip = []) => { // boundary walls along a closed outline, but not the sides listed in skip
      for (let i = 0; i < pts.length; i++) {
        if (skip.includes(i)) continue;
        const p = pts[i], q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const m = box(len, WH, W, NB.wall, (p[0] + q[0]) / 2, g0 + WH / 2, (p[1] + q[1]) / 2, ctxG);
        m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      }
    };
    const house = (x0, x1, z0, z1, floors = 2, annex = true) => { // a villa block set back in its plot, with a parapet and a roof annex at the back
      const h = floors * 3.6;
      box(x1 - x0, h, z1 - z0, NB.house, (x0 + x1) / 2, g0 + 0.3 + h / 2, (z0 + z1) / 2, ctxG);
      box(x1 - x0, 0.9, z1 - z0, NB.top, (x0 + x1) / 2, g0 + 0.3 + h + 0.45, (z0 + z1) / 2, ctxG);
      if (annex) { const w = (x1 - x0) * 0.42, d = (z1 - z0) * 0.38; box(w, 3.2, d, NB.annex, x0 + w / 2 + (x1 - x0) * 0.08, g0 + 0.3 + h + 1.6, z0 + d / 2 + 1, ctxG); }
    };
    const plot = (x0, x1, z0, z1, floors, front = 'z1', skip = []) => { // a neighbour's plot: walls, and the house 3 m from its street, 2 m from the others
      walls([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], skip);
      const s = 3, o = 2;
      if (front === 'z1') house(x0 + o, x1 - o, z0 + o, z1 - s, floors); else house(x0 + o, x1 - o, z0 + s, z1 - o, floors);
    };
    const D = PL.maxZ - PL.minZ, Wd = 22;
    if (CX.blocks && CX.blocks.length) massing(CX.blocks, CX.roads || []); // the real surroundings, when the page has them
    else {
      // beside us on our street (east on the left, west on the right), and the row behind
      plot(PL.minX - W - Wd, PL.minX - W, PL.minZ, PL.maxZ, N.east ?? 2);
      plot(PL.maxX + W, PL.maxX + W + Wd, PL.minZ, PL.maxZ, N.west ?? 2);
      plot(PL.minX - W - 2 * Wd, PL.minX - W - Wd, PL.minZ, PL.maxZ, 2, 'z1', [1]);
      plot(PL.maxX + W + Wd, PL.maxX + W + 2 * Wd, PL.minZ, PL.maxZ, 2, 'z1', [3]);
      plot(PL.minX, PL.maxX, PL.minZ - W - D, PL.minZ - W, N.rear ?? 2, 'z0');
      plot(PL.minX - W - Wd, PL.minX - W, PL.minZ - W - D, PL.minZ - W, 2, 'z0', [0]);
      plot(PL.maxX + W, PL.maxX + W + Wd, PL.minZ - W - D, PL.minZ - W, 2, 'z0', [0]);
      // across the street, either side of the side street (its corners cut back at the splays)
      if (SS) {
        const zb = zS + D;
        walls([[SS.l, zS], [SS.x0, zS + SS.dl], [SS.x0, zb], [SS.l - Wd, zb], [SS.l - Wd, zS]]); house(SS.l - Wd + 2, SS.x0 - 2.5, zS + 3, zb - 2, 2);
        walls([[SS.r + Wd, zS], [SS.r + Wd, zb], [SS.x1, zb], [SS.x1, zS + SS.dr], [SS.r, zS]]); house(SS.x1 + 2.5, SS.r + Wd - 2, zS + 3, zb - 2, 2);
        plot(SS.l - 2 * Wd - W, SS.l - Wd - W, zS, zb, 2, 'z0'); plot(SS.r + Wd + W, SS.r + 2 * Wd + W, zS, zb, 2, 'z0');
      }
    }
    // The real surroundings (opt.context.blocks and .roads, v3.1): every plot round ours with its boundary wall and
    // its house (an outline pushed up floors x 3.6 m, a parapet, a stair room on the roof), and the streets between
    // them. Merged into a few meshes, one per colour, so the many plots stay light on phones.
    function massing(blocks, roads) {
      const parts = { wall: [], body: [], top: [], annex: [] };
      const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
      const path = (pts, p) => { pts.forEach((v, i) => (i ? p.lineTo(v[0], -v[1]) : p.moveTo(v[0], -v[1]))); p.closePath(); return p; };
      const flatGeo = g => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); return n; };
      const extrude = (pts, y, h) => { const g = new THREE.ExtrudeGeometry(path(pts, new THREE.Shape()), { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return flatGeo(g); };
      const inside = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
      for (const b of blocks) {
        const P = b.plot || [];
        for (let i = 0; i < P.length; i++) {
          const p = P[i], q = P[(i + 1) % P.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (len < 0.3) continue;
          M4.compose(V.set((p[0] + q[0]) / 2, g0 + WH / 2, (p[1] + q[1]) / 2), Q.setFromAxisAngle(UP, -Math.atan2(q[1] - p[1], q[0] - p[0])), ONE);
          parts.wall.push(flatGeo(new THREE.BoxGeometry(len, WH, W)).applyMatrix4(M4));
        }
        const H = b.house;
        if (!H || H.length < 3) continue;
        const h = (b.floors || 2) * 3.6, y0 = g0 + 0.3;
        parts.body.push(extrude(H, y0, h)); parts.top.push(extrude(H, y0 + h, 0.9));
        const xs = H.map(v => v[0]), zs = H.map(v => v[1]), ax = (Math.min(...xs) + Math.max(...xs)) / 2, az = (Math.min(...zs) + Math.max(...zs)) / 2;
        if (inside(H, ax, az)) {
          const w = Math.min(6, (Math.max(...xs) - Math.min(...xs)) * 0.35), d = Math.min(5, (Math.max(...zs) - Math.min(...zs)) * 0.35);
          parts.annex.push(flatGeo(new THREE.BoxGeometry(w, 3.2, d)).applyMatrix4(M4.makeTranslation(ax, y0 + h + 1.6, az)));
        }
      }
      const merge = list => { // position and normal of non-indexed geometries, end to end
        const n = list.reduce((s, g) => s + g.getAttribute('position').array.length, 0), pos = new Float32Array(n), nor = new Float32Array(n);
        let o = 0;
        for (const g of list) { pos.set(g.getAttribute('position').array, o); nor.set(g.getAttribute('normal').array, o); o += g.getAttribute('position').array.length; g.dispose(); }
        const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return m;
      };
      for (const [k, color] of [['wall', NB.wall], ['body', NB.house], ['top', NB.top], ['annex', NB.annex]]) {
        if (parts[k].length) ctxG.add(withEdges(shadow(new THREE.Mesh(merge(parts[k]), mat(color)))));
      }
      const rg = roads.filter(r => r.o && r.o.length > 2).map(r => {
        const s = path(r.o, new THREE.Shape());
        for (const h of r.h || []) if (h.length > 2) s.holes.push(path(h, new THREE.Path()));
        const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return flatGeo(g);
      });
      if (rg.length) { const m = shadow(new THREE.Mesh(merge(rg), mat(C.street)), false, true); m.position.y = g0 + 0.015; terrain.add(m); }
    }
  }

  /* ---------- excavation ---------- */
  // The cut faces show the soil layers, each in its own colour under a soil hatch (short strokes in threes, as in an
  // earth pattern on a Revit section); the floor is compacted soil, with the lean-concrete blinding under the building
  // once it is laid; after the basement the working space is filled back up to the ground.
  const pit = new THREE.Group(); root.add(pit);  // stays in the Final look: the finished building covers it
  const hatch = (() => {
    const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const x = cv.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, N, N);
    x.strokeStyle = 'rgba(52,34,18,0.36)'; x.fillStyle = 'rgba(52,34,18,0.32)'; x.lineWidth = 2.6; x.lineCap = 'round';
    for (const dx of [0, -N]) for (const dy of [0, -N]) for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
      const ox = dx + gx * 32 + (gy % 2) * 16 + 3, oy = dy + gy * 32 + 5;
      for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(ox + i * 5.5, oy + 13); x.lineTo(ox + i * 5.5 + 9, oy + 3); x.stroke(); }
      x.beginPath(); x.arc(ox + 24, oy + 22, 1.5, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  })();
  const pitMesh = shadow(new THREE.Mesh(new THREE.BufferGeometry(), [
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, map: hatch }),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }),
  ]), false, true); pit.add(pitMesh);
  const pitLines = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMat); pit.add(pitLines);
  const cover = shadow(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(C.site)), false, true); cover.rotation.x = -Math.PI / 2; pit.add(cover);
  const pcc = shadow(new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), mat(C.pcc)), false, true); pit.add(pcc);
  const off = y => work + batter * (y - bottom);        // distance outside the building at height y
  const ring = y => { const o = off(y); return [[PIT.minX - o, PIT.maxZ + o], [PIT.maxX + o, PIT.maxZ + o], [PIT.maxX + o, PIT.minZ - o], [PIT.minX - o, PIT.minZ - o]]; };
  // edge protection round the top of the cut: posts with red and white rails, open where the excavator works
  const barrier = new THREE.Group(); works.add(barrier);
  {
    const o = topOff + 0.7, R = [[PIT.minX - o, PIT.maxZ + o], [PIT.maxX + o, PIT.maxZ + o], [PIT.maxX + o, PIT.minZ - o], [PIT.minX - o, PIT.minZ - o]];
    const posts = [], red = [], white = [];
    for (let i = 0; i < 4; i++) {
      const p = R[i], q = R[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.4));
      for (let s = 0; s < n; s++) {
        const a = [lerp(p[0], q[0], s / n), lerp(p[1], q[1], s / n)], b = [lerp(p[0], q[0], (s + 1) / n), lerp(p[1], q[1], (s + 1) / n)], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (PL ? i !== 0 : i === 1 && Math.abs(m[1] - exAt.z) < 3.2) continue; // the real plot: the neighbours' walls stand on the other three sides
        posts.push([a[0], g0, a[1], a[0], g0 + 1.15, a[1], 0.08, 0.08], [b[0], g0, b[1], b[0], g0 + 1.15, b[1], 0.08, 0.08]);
        for (const h of [0.6, 1.1]) { red.push([a[0], g0 + h, a[1], m[0], g0 + h, m[1], 0.06, 0.06]); white.push([m[0], g0 + h, m[1], b[0], g0 + h, b[1], 0.06, 0.06]); }
      }
    }
    barMesh(posts, 0.08, C.post, barrier); barMesh(red, 0.06, C.red, barrier); barMesh(white, 0.06, C.white, barrier);
  }
  let pitKey = '';
  function setPit(k, fill, blind) { // k: 0..1 of the full depth dug; fill: 0..1 of the backfill; blind: 0..1 of the blinding laid
    const c01 = v => Math.min(1, Math.max(0, +v || 0));
    const d = Math.round(depthFull * c01(k) * 50) / 50, f = d > 0.02 ? Math.round(c01(fill) * 50) / 50 : 0;
    const bl = d >= depthFull - 0.02 ? c01(blind) : 0, PZ = PIT.maxZ - PIT.minZ;
    pcc.visible = bl > 0.01 && f < 1;
    if (pcc.visible) { pcc.scale.set(PIT.maxX - PIT.minX, 1, PZ * bl); pcc.position.set((PIT.minX + PIT.maxX) / 2, bottom + 0.05, PIT.minZ + PZ * bl / 2); }
    barrier.visible = d > 0.02 && f < 0.98;
    const key = d + '|' + f; if (key === pitKey) return; pitKey = key;
    const W = PIT.maxX - PIT.minX + 2 * topOff, D = PZ + 2 * topOff;
    cover.visible = d <= 0.02; cover.scale.set(W, D, 1); cover.position.set((PIT.minX + PIT.maxX) / 2, g0, (PIT.minZ + PIT.maxZ) / 2);
    pitMesh.visible = pitLines.visible = !cover.visible;
    if (cover.visible) return;
    const yb = g0 - d, yf = yb + f * d, open = g0 - yf;   // the fill rises from the floor; open: the depth still open
    const wall = { P: [], C: [], U: [] }, flat = { P: [], C: [], U: [] }, Ln = [], col = new THREE.Color(), T = 2.4;
    const quad = (G, pts, hex, uv) => { col.setHex(hex); for (const i of [0, 1, 2, 0, 2, 3]) { const p = pts[i]; G.P.push(p[0], p[1], p[2]); G.C.push(col.r, col.g, col.b); G.U.push(...(uv ? uv(p) : [0, 0])); } };
    for (const [d0, d1, hex] of STRATA) {
      if (d0 >= open - 0.001) break;
      const ya = g0 - d0, yz = g0 - Math.min(d1, open), ra = ring(ya), rz = ring(yz);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4, alongX = i % 2 === 0, uv = p => [(alongX ? p[0] : p[2]) / T, p[1] / T];
        quad(wall, [[ra[i][0], ya, ra[i][1]], [ra[j][0], ya, ra[j][1]], [rz[j][0], yz, rz[j][1]], [rz[i][0], yz, rz[i][1]]], hex, uv);
        Ln.push(ra[i][0], ya, ra[i][1], ra[j][0], ya, ra[j][1]);
      }
    }
    const rf = ring(yf), rt = ring(g0), r0 = ring(yb);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; Ln.push(rf[i][0], yf, rf[i][1], rf[j][0], yf, rf[j][1], rt[i][0], g0, rt[i][1], rf[i][0], yf, rf[i][1]); }
    quad(flat, [[r0[0][0], yb, r0[0][1]], [r0[3][0], yb, r0[3][1]], [r0[2][0], yb, r0[2][1]], [r0[1][0], yb, r0[1][1]]], C.floor);
    if (f > 0) { // the top of the fill: a ring between the building and the cut
      const I = [[PIT.minX, PIT.maxZ], [PIT.maxX, PIT.maxZ], [PIT.maxX, PIT.minZ], [PIT.minX, PIT.minZ]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(flat, [[rf[i][0], yf, rf[i][1]], [I[i][0], yf, I[i][1]], [I[j][0], yf, I[j][1]], [rf[j][0], yf, rf[j][1]]], C.fill); }
    }
    const geo = new THREE.BufferGeometry(), nw = wall.P.length / 3;
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...wall.P, ...flat.P], 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute([...wall.C, ...flat.C], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([...wall.U, ...flat.U], 2));
    geo.computeVertexNormals(); geo.addGroup(0, nw, 0); geo.addGroup(nw, flat.P.length / 3, 1);
    pitMesh.geometry.dispose(); pitMesh.geometry = geo;
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(Ln, 3));
    pitLines.geometry.dispose(); pitLines.geometry = lg;
  }
  // the spoil heap, near the back corner
  const heap = (() => {
    const geo = new THREE.ConeGeometry(2.4, 2.1, 9, 2); const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.9) { p.setX(i, p.getX(i) * rand(0.86, 1.12)); p.setZ(i, p.getZ(i) * rand(0.86, 1.12)); }
    geo.computeVertexNormals();
    const m = shadow(new THREE.Mesh(geo, mat(C.sand))); withEdges(m, 35);
    m.position.set(F.maxX - 3.6, g0 + 1.0, F.maxZ - 2.6); works.add(m); return m;
  })();

  /* ---------- hoarding ---------- */
  const fence = new THREE.Group(); works.add(fence);
  const fenceParts = []; // in the order they go up
  {
    const H = 2.4, pw = 3, runs = PL ? [ // along the kerb in front of the plot, back to its corners
      [[gate[1], F.maxZ], [F.maxX, F.maxZ]], [[F.maxX, F.maxZ], [F.maxX, PL.maxZ]], [[F.minX, PL.maxZ], [F.minX, F.maxZ]], [[F.minX, F.maxZ], [gate[0], F.maxZ]]]
      : [ // around the site, from the gate, anticlockwise seen from above
      [[gate[1], F.maxZ], [F.maxX, F.maxZ]], [[F.maxX, F.maxZ], [F.maxX, F.minZ]], [[F.maxX, F.minZ], [F.minX, F.minZ]],
      [[F.minX, F.minZ], [F.minX, F.maxZ]], [[F.minX, F.maxZ], [gate[0], F.maxZ]]];
    const panels = [], bands = [], posts = [];
    for (const [a, b] of runs) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / pw));
      for (let i = 0; i < n; i++) {
        const k0 = i / n, k1 = (i + 1) / n, x0 = lerp(a[0], b[0], k0), z0 = lerp(a[1], b[1], k0), x1 = lerp(a[0], b[0], k1), z1 = lerp(a[1], b[1], k1);
        const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), w = Math.hypot(x1 - x0, z1 - z0);
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        panels.push({ x: cx, y: g0 + H / 2 + 0.05, z: cz, w: alongX ? w : 0.06, h: H - 0.1, d: alongX ? 0.06 : w });
        bands.push({ x: cx, y: g0 + 0.25, z: cz, w: alongX ? w : 0.08, h: 0.5, d: alongX ? 0.08 : w });
        posts.push([x0, g0, z0, x0, g0 + H + 0.05, z0, 0.1, 0.1]);
      }
    }
    const pm = shadow(new THREE.Mesh(bars(boxSegs(panels), 1), mat(C.panel))); fence.add(pm);
    const bm = new THREE.Mesh(bars(boxSegs(bands), 1), mat(C.band)); fence.add(bm);
    const qm = shadow(new THREE.Mesh(bars(posts, 0.1), mat(C.post))); fence.add(qm);
    fenceParts.push({ m: pm, n: panels.length }, { m: bm, n: bands.length }, { m: qm, n: posts.length });
    // open gate leaves and the project sign
    const leaf = PL ? 1.9 : 3.9;
    box(0.08, 2.2, leaf, C.post, gate[0] + 0.1, g0 + 1.15, F.maxZ - leaf / 2, fence);
    box(0.08, 2.2, leaf, C.post, gate[1] - 0.1, g0 + 1.15, F.maxZ - leaf / 2, fence);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
    const x = cv.getContext('2d'); x.fillStyle = '#000000'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#FBED9B'; x.fillRect(0, 238, 1024, 18); // ahb black and Build yellow
    x.fillStyle = '#ffffff'; x.font = '600 92px Inter, Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText('AL FURAIH VILLA', 48, 100);
    x.font = '400 46px Inter, Arial, sans-serif'; x.fillStyle = '#C9CACD'; x.fillText('Structural works', 50, 186);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.set(PL ? gate[0] - 4.6 : gate[1] + 8.5, g0 + 1.55, F.maxZ + 0.05); fence.add(sign);
  }

  /* ---------- cabins, generator, materials ---------- */
  function cabin(w, d, h, color, x, z, glass = true) {
    const c = new THREE.Group(); c.position.set(x, g0, z); works.add(c);
    box(w, h, d, color, 0, h / 2 + 0.15, 0, c);
    box(w + 0.12, 0.1, d + 0.12, C.dark, 0, h + 0.2, 0, c, false);
    for (let i = 0; i < 4; i++) box(0.2, 0.15, d - 0.2, C.dark, -w / 2 + 0.4 + i * (w - 0.8) / 3, 0.075, 0, c, false);
    if (glass) for (let i = 0; i < 3; i++) box(0.9, 0.7, 0.04, C.glass, -w / 2 + 1.1 + i * 1.6, h * 0.6, d / 2 + 0.02, c, false);
    box(0.9, 1.9, 0.04, C.dark, w / 2 - 0.8, 1.15, d / 2 + 0.02, c, false);
    return c;
  }
  const office1 = cabin(6, 2.6, 2.5, C.white, F.maxX - 4.5, backZ);
  const office2 = cabin(6, 2.6, 2.5, C.white, F.maxX - 11, backZ);
  const store = cabin(6.1, 2.45, 2.6, C.container, F.maxX - 17.6, backZ, false);
  for (let i = 0; i < 12; i++) box(0.05, 2.3, 0.04, 0x3f5a75, store.children[0].position.x - 2.8 + i * 0.51, 1.45, 1.25, store, false);
  const baladia = cabin(3.2, 2.45, 2.6, C.baladia, F.maxX - 22.6, backZ, false);
  const gen = new THREE.Group(); works.add(gen);
  if (PL) { gen.position.set(F.minX + 1.8, g0, F.maxZ - 0.75); gen.rotation.y = Math.PI; } else gen.position.set(F.maxX - 26.4, g0, backZ - 0.4);
  box(2.4, 1.3, 1.1, C.gen, 0, 0.8, 0, gen); box(2.2, 0.5, 0.04, C.dark, 0, 0.9, 0.57, gen, false); box(0.12, 0.6, 0.12, C.dark, 0.8, 1.75, 0, gen, false);
  // materials beside the crane: steel bars, plywood and timber
  const yard = new THREE.Group(); works.add(yard);
  if (PL) yard.position.set(gate[0] - 12.4, g0, F.maxZ - 1.05); else yard.position.set(F.minX + 6.2, g0, F.minZ + 2.3);
  for (let i = 0; i < 4; i++) box(6, 0.32, 0.32, C.rust, 0, 0.36 + (i > 2 ? 0.32 : 0), -0.6 + (i % 3) * 0.4, yard);
  box(0.3, 0.2, 1.4, C.timber, -2.4, 0.1, -0.2, yard); box(0.3, 0.2, 1.4, C.timber, 2.4, 0.1, -0.2, yard);
  if (PL) { box(2.44, 0.55, 1.22, C.ply, 4.6, 0.3, -0.2, yard); box(2.44, 0.4, 1.22, C.ply, -4.6, 0.22, -0.2, yard); } // the strip is narrow: in a row
  else { box(2.44, 0.55, 1.22, C.ply, -1.4, 0.3, 1.25, yard); box(2.44, 0.4, 1.22, C.ply, 1.3, 0.22, 1.25, yard); }
  const pick = new THREE.Vector3(yard.position.x, g0 + 0.9, yard.position.z - 0.2);

  /* ---------- tower crane ---------- */
  const craneOK = !PL || !!opt.crane;       // the real plot: no tower crane unless the page says there is one
  const crane = new THREE.Group(); works.add(crane);
  if (PL) crane.position.set(PL.minX + 3.2, g0, PL.maxZ + PAVE / 2); else crane.position.set(B.minX - topOff - 3.2, g0, (B.minZ + B.maxZ) / 2 - 3.5);
  const H = Math.max(21, B.maxY - g0 + 9.5), a = 0.85, sec = 1.7;
  box(5.2, 1.2, 5.2, C.conc, 0, -0.45, 0, crane);
  {
    const s = [];
    for (const [x, z] of [[-a, -a], [a, -a], [a, a], [-a, a]]) s.push([x, 0.15, z, x, H, z]);
    barMesh(s, 0.17, C.yellow, crane);
    const br = [];
    for (let y = 0.15; y < H - 0.1; y += sec) {
      const y1 = Math.min(H, y + sec);
      br.push([-a, y, -a, a, y1, -a], [a, y, -a, a, y1, a], [a, y, a, -a, y1, a], [-a, y, a, -a, y1, -a]);
      br.push([-a, y1, -a, a, y1, -a], [a, y1, -a, a, y1, a], [a, y1, a, -a, y1, a], [-a, y1, a, -a, y1, -a]);
    }
    barMesh(br, 0.07, C.yellowD, crane);
  }
  const slew = new THREE.Group(); slew.position.y = H; crane.add(slew);
  const JL = 37, CJ = 12;
  box(2.4, 0.6, 2.4, C.dark, 0, 0.3, 0, slew);
  const cab = box(1.6, 1.9, 1.6, C.white, 1.0, 1.0, 1.75, slew); box(0.04, 1.0, 1.3, C.glass, 0.82, 0.25, 0, cab, false);
  {
    const s = [], apex = [0, 6.8, 0];
    for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]) s.push([x, 0.6, z, ...apex]);
    barMesh(s, 0.16, C.yellow, slew);
    const j = [], st = 1.85;
    j.push([1.2, 0.6, -0.5, JL, 0.6, -0.5], [1.2, 0.6, 0.5, JL, 0.6, 0.5], [1.2, 2.0, 0, JL - 0.8, 2.0, 0]);
    for (let x = 1.2; x < JL - 1; x += st) {
      const x1 = Math.min(JL - 0.8, x + st);
      j.push([x, 0.6, -0.5, x1, 2.0, 0], [x, 0.6, 0.5, x1, 2.0, 0], [x1, 0.6, -0.5, x1, 0.6, 0.5]);
    }
    barMesh(j, 0.1, C.yellow, slew);
    const cj = [[-1.2, 0.6, -0.6, -CJ, 0.6, -0.6], [-1.2, 0.6, 0.6, -CJ, 0.6, 0.6], [-1.2, 1.5, 0, -CJ + 1, 1.5, 0]];
    for (let x = -1.2; x > -CJ + 1; x -= 1.8) cj.push([x, 0.6, -0.6, x - 1.8, 1.5, 0], [x, 0.6, 0.6, x - 1.8, 1.5, 0]);
    barMesh(cj, 0.1, C.yellow, slew);
    box(CJ - 1.5, 0.08, 1.3, C.post, -(CJ + 1.5) / 2, 0.66, 0, slew, false);
    for (let i = 0; i < 3; i++) box(0.85, 2.4, 2.1, C.conc, -CJ + 0.6 + i * 0.9, -0.3, 0, slew);
    barMesh([[...apex, JL * 0.62, 2.0, 0], [...apex, -CJ + 1, 1.5, 0]], 0.05, C.dark, slew);
  }
  const trolley = box(1.2, 0.45, 1.1, C.dark, 12, 0.3, 0, slew);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1, 0.04), mat(C.dark)); slew.add(cable);
  const hook = new THREE.Group(); slew.add(hook);
  box(0.45, 0.6, 0.35, C.yellow, 0, 0.3, 0, hook);
  const loadSteel = new THREE.Group(); hook.add(loadSteel);
  for (let i = 0; i < 3; i++) box(5.2, 0.22, 0.22, C.rust, 0, -1.25, -0.25 + i * 0.25, loadSteel, false);
  barMesh([[0, 0, 0, -2, -1.15, 0], [0, 0, 0, 2, -1.15, 0]], 0.03, C.dark, loadSteel);
  const loadSkip = new THREE.Group(); hook.add(loadSkip);
  { const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.35, 1.3, 10), mat(C.skip))); m.position.y = -1.1; withEdges(m, 30); loadSkip.add(m); }

  /* ---------- excavator ---------- */
  const ex = new THREE.Group(); ex.position.set(exAt.x, g0, exAt.z); ex.rotation.y = PL ? Math.PI / 2 : Math.PI; works.add(ex);
  box(4.4, 0.8, 0.7, C.dark, 0, 0.4, -1.15, ex); box(4.4, 0.8, 0.7, C.dark, 0, 0.4, 1.15, ex); box(2.2, 0.5, 1.7, C.dark, 0, 0.6, 0, ex);
  const up = new THREE.Group(); up.position.y = 0.95; ex.add(up);
  { const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 14), mat(C.dark))); m.position.y = 0.1; up.add(m); }
  box(3.0, 1.1, 2.5, C.yellow, -0.4, 0.75, 0, up); box(0.8, 1.05, 2.5, C.yellowD, -2.2, 0.72, 0, up); box(1.2, 0.45, 2.2, C.yellowD, -1.1, 1.5, 0, up);
  const exCab = box(1.05, 1.55, 0.95, C.yellow, 0.55, 2.05, 0.72, up); box(0.04, 0.95, 0.8, C.glass, 0.54, 0.15, 0, exCab, false); box(0.85, 0.85, 0.04, C.glass, 0, 0.15, 0.49, exCab, false);
  const boom = new THREE.Group(); boom.position.set(0.9, 1.0, -0.2); up.add(boom);
  box(5.4, 0.55, 0.5, C.yellow, 2.7, 0, 0, boom);
  const arm = new THREE.Group(); arm.position.set(5.3, 0, 0); boom.add(arm);
  box(3.0, 0.42, 0.4, C.yellow, 1.5, 0, 0, arm);
  const bucket = new THREE.Group(); bucket.position.set(3.0, 0, 0); arm.add(bucket);
  box(0.95, 0.75, 1.0, C.dark, 0.35, -0.25, 0, bucket);
  const POSE = { // boom, arm, bucket (radians about z) and swing
    park: [-0.05, -2.45, -2.1, 1.5], reach: [0.35, -1.1, -0.5, 0], dig: [-0.05, -1.75, -1.2, 0], curl: [0.15, -2.3, -2.5, 0],
    lift: [0.7, -1.7, -2.6, 0], dumpTurn: [0.7, -1.5, -2.6, 1.5], dump: [0.6, -1.2, -0.7, 1.5] };
  const setPose = p => { boom.rotation.z = p[0]; arm.rotation.z = p[1]; bucket.rotation.z = p[2]; up.rotation.y = p[3]; };
  setPose(POSE.park);

  /* ---------- trucks ---------- */
  function truck(kind) {
    const t = new THREE.Group(); works.add(t);
    box(7.6, 0.35, 1.0, C.dark, -0.2, 0.95, 0, t, false);
    const cabCol = kind === 'mixer' ? C.white : C.cabBlue;
    box(2.0, 1.9, 2.4, cabCol, 2.9, 2.05, 0, t); box(0.04, 0.85, 2.1, C.glass, 3.91, 2.45, 0, t, false);
    box(1.1, 0.7, 0.04, C.glass, 2.95, 2.45, 1.21, t, false); box(1.1, 0.7, 0.04, C.glass, 2.95, 2.45, -1.21, t, false);
    const tyre = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 14); tyre.rotateX(Math.PI / 2);
    for (const x of [2.7, -1.25, -2.55]) for (const z of [-1.03, 1.03]) {
      const w = shadow(new THREE.Mesh(tyre, mat(C.tyre))); w.position.set(x, 0.52, z); t.add(w);
      const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10).rotateX(Math.PI / 2), mat(C.hub)); hb.position.copy(w.position); t.add(hb);
    }
    if (kind === 'mixer') {
      const tilt = new THREE.Group(); tilt.position.set(-1.0, 2.55, 0); tilt.rotation.z = -0.2; t.add(tilt);
      const spin = new THREE.Group(); tilt.add(spin); t.userData.spin = spin;
      const prof = [[0, -2.35], [0.5, -2.3], [1.0, -1.4], [1.18, -0.3], [1.12, 0.8], [0.8, 1.85], [0.5, 2.3], [0.42, 2.45], [0, 2.45]].map(p => new THREE.Vector2(p[0], p[1]));
      const lg = new THREE.LatheGeometry(prof, 14); lg.rotateZ(-Math.PI / 2);
      const drum = shadow(new THREE.Mesh(lg, mat(C.drum))); withEdges(drum, 30); spin.add(drum);
      for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.x = i * Math.PI * 2 / 3; spin.add(f); box(2.6, 0.08, 0.32, C.white, 0, 1.16, 0, f, false); }
      box(0.6, 0.6, 1.5, C.dark, -2.6, 1.6, 0, t, false); box(0.9, 0.12, 0.5, C.post, -3.6, 1.6, 0, t, false);
    } else {
      box(4.8, 1.25, 2.35, C.tipper, -1.1, 1.75, 0, t);
      const load = shadow(new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.8, 8), mat(C.load))); load.scale.set(1.7, 1, 0.85); load.position.set(-1.1, 2.75, 0); t.add(load);
    }
    return t;
  }
  const mixer = truck('mixer'), tipper = truck('tipper');
  if (PL) { // on the street, by the kerb
    mixer.position.set(gate[0] - 4.8, g0, zC + 1.7); mixer.rotation.y = 0;
    tipper.position.set(gate[1] + 4.6, g0, zC + 1.7); tipper.rotation.y = Math.PI;
  } else {
    mixer.position.set(gate[1] + 2.2, g0, F.maxZ - 2.7); mixer.rotation.y = Math.PI;
    tipper.position.set(F.maxX - 12, g0, F.maxZ - 2.7); tipper.rotation.y = Math.PI;
  }

  /* ---------- workers ---------- */
  function person(hat) {
    const p = new THREE.Group(), hip = 0.9;
    const legs = [], arms = [];
    for (const s of [-0.11, 0.11]) {
      const l = new THREE.Group(); l.position.set(0, hip, s); p.add(l); legs.push(l);
      box(0.17, 0.86, 0.17, C.pants, 0, -0.43, 0, l, false); box(0.26, 0.1, 0.17, C.dark, 0.04, -0.86, 0, l, false);
    }
    const body = new THREE.Group(); body.position.y = hip; p.add(body);
    box(0.27, 0.62, 0.46, C.vest, 0, 0.31, 0, body, false); box(0.28, 0.05, 0.47, C.white, 0, 0.36, 0, body, false);
    for (const s of [-0.3, 0.3]) {
      const a = new THREE.Group(); a.position.set(0, 0.58, s); body.add(a); arms.push(a);
      box(0.13, 0.58, 0.13, C.shirt, 0, -0.29, 0, a, false); box(0.11, 0.1, 0.11, C.skin, 0, -0.62, 0, a, false);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(C.skin)); head.position.y = 0.8; body.add(head);
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(hat)); hm.position.y = 0.86; body.add(hm);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), mat(hat)); brim.position.y = 0.86; body.add(brim);
    p.traverse(o => { if (o.isMesh) shadow(o, true, false); });
    works.add(p);
    return { g: p, legs, arms, body, area: null, x: 0, z: 0, y: g0, tx: 0, tz: 0, wait: rand(0, 3), ph: rand(0, 6), sp: rand(0.8, 1.3), on: false };
  }
  const crew = Array.from({ length: 12 }, (_, i) => person(i % 4 === 0 ? C.hatY : C.hatW));

  // The ahb logo on their vests (chest and back, over the band) and helmets (front and back), as on the company's own
  // vests (Nabhani, 24 Dec 2026: "the animated workers we want to add ahb logo to the vest and helmet"). opt.logo: its
  // picture, white on nothing; drawn black, as the brand has it on a light ground. A report issued before that is drawn
  // without it (setLook). ready: the picture is there, or could not be read.
  const logoMat = new THREE.MeshBasicMaterial({ color: 0x0d0e10, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, visible: false });
  let logoOn = true, logoThere = false; // logoOn: also on a floor only, below; off as Report 1 was drawn
  const setLook = look => { logoOn = look >= 2; logoMat.visible = logoOn && logoThere; for (const w of crew) w.g.visible = w.on; };
  const ready = !opt.logo ? Promise.resolve(false) : new Promise(done => new THREE.TextureLoader().load(opt.logo, tex => {
    tex.anisotropy = 8; logoMat.map = tex; logoMat.needsUpdate = true; logoThere = true;
    const r = tex.image.height / tex.image.width, w = 0.39, R = 0.1475, a = 1.3; // the logo's shape; its width on a vest (m); the helmet's radius and the angle it takes there
    const vest = new THREE.PlaneGeometry(w, w * r), lat = 65 * Math.PI / 180, dl = a * Math.sin(lat) * r; // on the helmet: just over the brim, as high as its width asks
    const hat = at => new THREE.SphereGeometry(R, 12, 5, at - a / 2, a, lat - dl / 2, dl), front = hat(Math.PI), back = hat(0); // three's sphere starts at its back (-x); a worker faces +x
    for (const c of crew) for (const s of [1, -1]) {
      const v = new THREE.Mesh(vest, logoMat), h = new THREE.Mesh(s > 0 ? front : back, logoMat);
      v.position.set(s * 0.139, 0.485, 0); v.rotation.y = s * Math.PI / 2; h.position.y = 0.86;
      v.raycast = h.raycast = () => {}; c.body.add(v, h);
    }
    logoMat.visible = logoOn; opt.onChange?.(); done(true);
  }, undefined, () => done(false)));

  /* ---------- slab formwork ---------- */
  // Props with a timber bearer on top, under a slab while its formwork is in. The page works out where they stand
  // (under the slab, on the floor below) and tells update() which ones are in on that day.
  let props = null;
  function setProps(list) { // [{ x, z, y0, y1, hx0, hx1 }]: a prop from y0 up to the slab's underside y1, its bearer from x - hx0 to x + hx1
    if (props) { works.remove(props.g); props.post.dispose(); props.head.dispose(); }
    const g = new THREE.Group(); works.add(g);
    const geo = new THREE.BoxGeometry(1, 1, 1), n = Math.max(1, list.length);
    const post = new THREE.InstancedMesh(geo, mat(C.prop), n), head = new THREE.InstancedMesh(geo, mat(C.timber), n);
    for (const m of [post, head]) { m.count = 0; m.frustumCulled = false; m.raycast = () => {}; g.add(m); }
    props = { g, post, head, list };
  }
  const pM = new THREE.Matrix4(), pQ = new THREE.Quaternion(), pV = new THREE.Vector3(), pS = new THREE.Vector3();
  function showProps(on) { // on: one flag per prop, or null for none
    if (!props) return;
    const { post, head, list } = props; let n = 0;
    if (on) for (let i = 0; i < list.length; i++) {
      if (!on[i]) continue;
      const p = list[i], top = p.y1 - 0.16;
      post.setMatrixAt(n, pM.compose(pV.set(p.x, (p.y0 + top) / 2, p.z), pQ, pS.set(0.13, Math.max(0.1, top - p.y0), 0.13)));
      head.setMatrixAt(n, pM.compose(pV.set(p.x + (p.hx1 - p.hx0) / 2, p.y1 - 0.08, p.z), pQ, pS.set(p.hx0 + p.hx1, 0.16, 0.13)));
      n++;
    }
    post.count = head.count = n; post.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
  }

  /* ---------- planting (Final look) ---------- */
  // Palms behind the front wall and a slim tree in the entrance court, where the design has its planters (the page
  // passes them in opt.context.trees). Low-poly, like the rest.
  const plants = new THREE.Group(); plants.name = 'planting'; plants.visible = false; root.add(plants);
  {
    const G = { trunk: 0x8a7a63, frond: 0x4f6b38, frondD: 0x3f5a2d, leaf: 0x7c9a4e, leafD: 0x65833d };
    const palm = (x, y, z, h) => {
      const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = rand(0, Math.PI * 2); plants.add(p);
      const tr = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, h, 7), mat(G.trunk))); tr.position.y = h / 2; tr.rotation.z = 0.04; p.add(tr);
      for (let i = 0; i < 11; i++) {
        const f = new THREE.Group(); f.position.y = h; f.rotation.y = i * Math.PI * 2 / 11 + rand(-0.1, 0.1); p.add(f);
        const len = rand(2.2, 2.9), geo = new THREE.ConeGeometry(0.42, len, 4, 1); geo.rotateZ(-Math.PI / 2); geo.translate(len / 2, 0, 0); geo.scale(1, 0.18, 1);
        const m = shadow(new THREE.Mesh(geo, mat(i % 2 ? G.frond : G.frondD))); m.rotation.z = rand(-0.55, -0.15); f.add(m);
      }
    };
    const tree = (x, y, z, h) => {
      const p = new THREE.Group(); p.position.set(x, y, z); plants.add(p);
      const tr = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, h, 6), mat(G.trunk))); tr.position.y = h / 2; p.add(tr);
      for (let i = 0; i < 6; i++) {
        const r = rand(0.45, 0.75), m = shadow(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(i % 2 ? G.leaf : G.leafD)));
        m.position.set(rand(-0.5, 0.5), h * rand(0.55, 1.0), rand(-0.5, 0.5)); m.scale.y = 1.25; p.add(m);
      }
    };
    for (const t of CX.trees || []) (t.kind === 'palm' ? palm : tree)(t.x, t.y ?? g0, t.z, t.h ?? (t.kind === 'palm' ? 6.5 : 4.2));
  }
  let FINAL = false;
  function setFinal(on, garden = on) { // the Final look: no works; garden: the planting of the finished house
    FINAL = !!on; works.visible = !FINAL; plants.visible = FINAL && !!garden;
    if (frontPave) frontPave.visible = FINAL;     // the pavement in front of the plot (the works' ground is hidden)
    siteGround.visible = !FINAL || !PL;
  }

  /* ---------- state from the page ---------- */
  const S = { excav: 0, craneOn: false, target: null, travelY: B.maxY + 4, pour: false, exMode: null, mixer: false, cycle: 0, exT: 0, live: true, areas: [] };
  // A place in a work area where a worker can stand: the page (opt.stand) knows the floor there, and where there is an opening, an edge, a
  // wall or a column. next: two numbers from 0 to 1, chance unless given; free: a test of the place
  function spot(a, next = () => [Math.random(), Math.random()], free = () => true, tries = 24) {
    for (let k = 0; k < tries; k++) {
      const [u, v] = next(k), x = a.minX + u * (a.maxX - a.minX), z = a.minZ + v * (a.maxZ - a.minZ), y = a.deck && opt.stand && logoOn ? opt.stand(x, z, a.y) : a.y;
      if (y != null && free(x, z)) return { x, z, y };
    }
    return null;
  }
  function standIn(w, area, next, free, tries) { // a place for w in its work area, else in another that has a floor (a floor's edge beams alone carry nobody)
    for (const a of [area, ...S.areas.filter(b => b !== area)]) { const p = spot(a, next, free, tries); if (p) { w.area = a; return p; } }
    return null;
  }
  function wayFrom(w) { // where to walk next: another place, with a floor all the way
    const a = w.area; if (!a.deck || !opt.stand || !logoOn) return spot(a);
    for (let k = 0; k < 6; k++) {
      const p = spot(a, undefined, undefined, 6); if (!p) continue;
      const n = Math.ceil(Math.hypot(p.x - w.x, p.z - w.z) / 0.5); let ok = true;
      for (let i = 0; i < n && ok; i++) { const y = opt.stand(w.x + (p.x - w.x) * i / n, w.z + (p.z - w.z) * i / n, a.y); ok = y != null && Math.abs(y - p.y) < 0.2; }
      if (ok) return p;
    }
    return null;
  }
  function place(w, area) {
    w.area = area; w.on = !!area; w.g.visible = w.on; if (!area) return;
    w.slot = area; const p = standIn(w, area) || { x: rand(area.minX, area.maxX), z: rand(area.minZ, area.maxZ), y: area.y };
    w.x = w.tx = p.x; w.z = w.tz = p.z; w.y = p.y; w.wait = rand(0, 2);
    w.g.position.set(w.x, w.y, w.z); w.g.rotation.y = rand(0, Math.PI * 2);
  }
  function update(st) {
    setPit(st.excav ?? 0, st.fill ?? 0, st.blind ?? 0);
    const fk = st.setup?.fence ?? 1, gone = !!st.demob;
    fence.visible = fk > 0 && !gone;
    for (const f of fenceParts) f.m.geometry.setDrawRange(0, Math.ceil(f.n * Math.min(1, fk)) * 36);
    const cab = !PL; // the real plot: where the cabins stand is not known yet (the basement fills the plot)
    office1.visible = cab && (st.setup?.office ?? 1) > 0.3 && !gone; office2.visible = cab && (st.setup?.office ?? 1) > 0.8 && !gone;
    store.visible = cab && (st.setup?.warehouse ?? 1) > 0.5 && !gone; baladia.visible = cab && (st.setup?.baladia ?? 1) > 0.5 && !gone; gen.visible = (st.setup?.generator ?? 1) > 0.5 && !gone;
    heap.visible = !PL && (st.spoil ?? 0) > 0.02; heap.scale.setScalar(Math.max(0.05, Math.sqrt(st.spoil ?? 0)));
    yard.visible = !!st.structure && !gone;
    S.craneOn = craneOK && !!st.crane && !gone; crane.visible = S.craneOn;
    S.exMode = gone ? null : st.excavator || null;
    if (PL && S.exMode === 'park') S.exMode = null; // no room to park it on the plot
    // nor to work in the pit once it is dug: the basement takes it, and the excavator's spot is under the ramp. The fill
    // in front of the house (before the manholes) brought it back there, poking up through the basement floor (16 Dec 2026)
    if (PL && (st.excav ?? 0) >= 1) S.exMode = null;
    ex.visible = !!S.exMode; if (S.exMode === 'park') setPose(POSE.park);
    if (PL) ex.position.y = Math.max(bottom, g0 - depthFull * Math.min(1, Math.max(0, st.excav ?? 0))) + 0.02; // it digs down with the pit
    tipper.visible = !!st.tipper && !gone;
    S.mixer = !!st.mixer && !gone; mixer.visible = S.mixer;
    showProps(st.props || null);
    S.pour = !!st.pour; S.target = st.craneTarget || null;
    if (st.travelY) S.travelY = st.travelY;
    loadSteel.visible = !S.pour; loadSkip.visible = S.pour;
    // people: on the work areas, a few on the ground by the materials, the mixer and the office
    const areas = gone ? [] : (st.areas || []);
    const ground = [];
    if (!gone && S.craneOn) ground.push({ minX: pick.x - 2.5, maxX: pick.x + 2.5, minZ: pick.z + 0.8, maxZ: pick.z + 2.2, y: g0 });
    if (!gone && S.mixer) ground.push({ minX: mixer.position.x + 3.6, maxX: mixer.position.x + 5.2, minZ: mixer.position.z - 1.8, maxZ: mixer.position.z - 1.0, y: g0 });
    if (S.exMode === 'dig') ground.push({ minX: ex.position.x - 1.5, maxX: ex.position.x + 1, minZ: ex.position.z - 3.5, maxZ: ex.position.z - 2.4, y: PL ? ex.position.y : g0 });
    if (!gone && cab && (st.setup?.office ?? 1) > 0.3) ground.push({ minX: Math.min(office1.position.x, office2.position.x) - 2, maxX: Math.max(office1.position.x, office2.position.x) + 2, minZ: backZ + 1.6, maxZ: backZ + 2.6, y: g0 });
    S.areas = areas;
    const key = JSON.stringify([areas.map(a => [a.minX, a.maxX, a.minZ, a.maxZ, a.y].map(v => Math.round(v))), ground.length]);
    if (key !== S.key) {
      S.key = key;
      const slots = [];
      const onDeck = areas.length ? Math.min(crew.length - ground.length, 8) : 0;
      const wts = areas.map(a => Math.max(1, (a.maxX - a.minX) * (a.maxZ - a.minZ))), tw = wts.reduce((s, v) => s + v, 0);
      areas.forEach((a, i) => { const n = i === areas.length - 1 ? onDeck - slots.length : Math.max(1, Math.round(onDeck * wts[i] / tw)); for (let j = 0; j < n && slots.length < onDeck; j++) slots.push(a); });
      ground.forEach((a, i) => { slots.push(a); if (i === ground.length - 1 && slots.length < crew.length - 1 && !areas.length) slots.push(a); });
      crew.forEach((w, i) => place(w, slots[i] || null));
    }
  }

  /* ---------- motion ---------- */
  const tmp = new THREE.Vector3();
  let theta = 0, radius = 14, hookY = 0;
  const craneLocal = (wx, wz) => { const dx = wx - crane.position.x, dz = wz - crane.position.z; return { th: Math.atan2(-dz, dx), r: Math.max(3.5, Math.min(JL - 1.5, Math.hypot(dx, dz))) }; };
  const angLerp = (a, b, k) => { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * k; };
  function tickCrane(dt) {
    if (!S.craneOn) return;
    const P = craneLocal(pick.x, pick.z), top = H + 0.3; // hook heights are relative to the slewing unit, in world terms below
    const tgt = S.target ? craneLocal(S.target.x, S.target.z) : null;
    const yTravel = Math.max(S.travelY + 3, g0 + 6) - (crane.position.y + H), yPick = g0 + 2.6 - (crane.position.y + H);
    const yDrop = S.target ? S.target.y + 2.2 - (crane.position.y + H) : yTravel;
    let th, r, hy, carry;
    if (!tgt) { S.cycle += dt; th = P.th + 0.35 * Math.sin(S.cycle * 0.12); r = 14 + 4 * Math.sin(S.cycle * 0.09); hy = yTravel; carry = false; }
    else {
      S.cycle = (S.cycle + dt) % 26; const c = S.cycle;
      const seg = (a, b) => smooth((c - a) / (b - a));
      if (c < 3) { th = P.th; r = P.r; hy = lerp(yTravel, yPick, seg(0, 3)); carry = false; }
      else if (c < 4.5) { th = P.th; r = P.r; hy = yPick; carry = c > 4; }
      else if (c < 7.5) { th = P.th; r = P.r; hy = lerp(yPick, yTravel, seg(4.5, 7.5)); carry = true; }
      else if (c < 14) { const k = seg(7.5, 14); th = angLerp(P.th, tgt.th, k); r = lerp(P.r, tgt.r, k); hy = yTravel; carry = true; }
      else if (c < 17) { th = tgt.th; r = tgt.r; hy = lerp(yTravel, yDrop, seg(14, 17)); carry = true; }
      else if (c < 18.5) { th = tgt.th; r = tgt.r; hy = yDrop; carry = c < 17.6; }
      else if (c < 20.5) { th = tgt.th; r = tgt.r; hy = lerp(yDrop, yTravel, seg(18.5, 20.5)); carry = false; }
      else { const k = seg(20.5, 26); th = angLerp(tgt.th, P.th, k); r = lerp(tgt.r, P.r, k); hy = yTravel; carry = false; }
    }
    theta = th; radius = r; hookY = hy;
    slew.rotation.y = theta;
    trolley.position.x = radius;
    const len = Math.max(0.3, 0.1 - hookY);
    cable.position.set(radius, 0.1 - len / 2, 0); cable.scale.y = len;
    hook.position.set(radius, hookY - 0.6, 0); hook.rotation.y = -theta + 0.6;
    loadSteel.visible = carry && !S.pour; loadSkip.visible = carry && S.pour;
    void top;
  }
  function tickExcavator(dt) {
    if (S.exMode !== 'dig') return;
    S.exT = (S.exT + dt) % 10; const c = S.exT;
    const mix = (p, q, k) => p.map((v, i) => lerp(v, q[i], smooth(k)));
    let p;
    if (c < 2) p = mix(POSE.dumpTurn.map((v, i) => i === 3 ? 0 : v), POSE.reach, c / 2);
    else if (c < 3.2) p = mix(POSE.reach, POSE.dig, (c - 2) / 1.2);
    else if (c < 4.6) p = mix(POSE.dig, POSE.curl, (c - 3.2) / 1.4);
    else if (c < 5.8) p = mix(POSE.curl, POSE.lift, (c - 4.6) / 1.2);
    else if (c < 7.2) p = mix(POSE.lift, POSE.dumpTurn, (c - 5.8) / 1.4);
    else if (c < 8.2) p = mix(POSE.dumpTurn, POSE.dump, (c - 7.2) / 1.0);
    else p = mix(POSE.dump, POSE.dumpTurn.map((v, i) => i === 3 ? 0 : v), (c - 8.2) / 1.8);
    setPose(p);
  }
  function tickCrew(dt) {
    for (const w of crew) {
      if (!w.on) continue;
      if (w.wait > 0) {
        w.wait -= dt; w.ph += dt * 3;
        w.body.rotation.z = -0.35 * Math.max(0, Math.sin(w.ph * 0.5));
        w.arms[0].rotation.z = w.arms[1].rotation.z = -0.9 - 0.3 * Math.sin(w.ph);
        w.legs[0].rotation.z = w.legs[1].rotation.z = 0;
        if (w.wait <= 0) { const p = wayFrom(w); if (p) { w.tx = p.x; w.tz = p.z; w.y = p.y; } else w.wait = rand(1.5, 4); }
        continue;
      }
      const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { w.wait = rand(1.5, 5); continue; }
      const step = Math.min(d, w.sp * dt); w.x += dx / d * step; w.z += dz / d * step;
      w.g.rotation.y = Math.atan2(-dz, dx); w.ph += dt * 7 * w.sp;
      const s = Math.sin(w.ph) * 0.5;
      w.legs[0].rotation.z = s; w.legs[1].rotation.z = -s; w.arms[0].rotation.z = -s * 0.8; w.arms[1].rotation.z = s * 0.8; w.body.rotation.z = 0;
      w.g.position.set(w.x, w.y + Math.abs(Math.cos(w.ph)) * 0.03, w.z);
    }
  }
  // A report's picture, looked at from `at`: every worker stands in the same place each time the report is opened (an issued report
  // does not change), facing the view or with the back to it, so that the logo on the vest is in the picture
  function pose(at) {
    const taken = []; let i = 0;
    for (const w of crew) {
      if (!w.on) continue;
      const n = ++i, s = n % 2 ? 0.14 : -0.14, turn = ((n * 0.5698403) % 1 - 0.5) * 0.8;
      const p = standIn(w, w.slot, k => { const j = n + k * crew.length; return [(0.5 + j * 0.7548777) % 1, (0.5 + j * 0.5698403) % 1]; }, // spread evenly over the area
        (x, z) => taken.every(q => Math.hypot(q.x - x, q.z - z) > 1.5), 60);
      w.g.visible = !!p; if (!p) continue;
      taken.push(p); w.x = w.tx = p.x; w.z = w.tz = p.z; w.y = p.y;
      w.g.position.set(w.x, w.y, w.z); w.g.rotation.y = Math.atan2(w.z - at.z, at.x - w.x) + (n % 3 ? 0 : Math.PI) + turn;
      w.legs[0].rotation.z = s; w.legs[1].rotation.z = -s; w.arms[0].rotation.z = -s; w.arms[1].rotation.z = s; w.body.rotation.z = 0;
    }
    if (mixer.userData.spin) mixer.userData.spin.rotation.x = 0;
  }
  function tick(dt) {
    if (FINAL) return;
    dt = Math.min(dt, 0.1);
    tickCrane(dt); tickExcavator(dt); tickCrew(dt);
    if (S.mixer && mixer.userData.spin) mixer.userData.spin.rotation.x += dt * 1.6;
  }
  void tmp;
  return {
    group: root, update, tick, setProps, setFinal, setLook, pose, ready, fence: F, pit: { topOff, bottom }, crane: crane.position.clone(), height: H,
    setEdgeColor(hex, op) { edgeMat.color.setHex(hex); edgeMat.opacity = op; },
  };
}
