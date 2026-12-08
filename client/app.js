// Al Furaih Villa: client milestone page. Reads milestones.json (built from the P6 programme by tools/build_milestones.py)
// and the team 4D's structural model (../model.json). Shows milestone totals only.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = s => document.querySelector(s);
const DAY = 864e5;
let lang = localStorage.getItem('furClient.lang') || 'en';
const T = {
  title: ['Al Furaih Villa', 'فيلا الفريح'],
  sub: ['Structural works · Riyadh, Saudi Arabia', 'الأعمال الإنشائية · الرياض، المملكة العربية السعودية'],
  fs: ['Full screen', 'ملء الشاشة'], loading: ['Loading the model…', 'جارٍ تحميل النموذج…'],
  kDone: ['Delivered', 'تم التسليم'], kBuilt: ['Built', 'منفّذ'], kProg: ['In progress', 'قيد التنفيذ'], kNext: ['Coming next', 'القادم'], kLater: ['Later', 'لاحقاً'],
  today: ['Latest update', 'آخر تحديث'], msDone: ['Milestones delivered', 'المراحل المسلّمة'], target: ['Structure complete', 'اكتمال الهيكل'],
  milestones: ['Milestones', 'المراحل'],
  statusOn: ['Status on', 'الوضع في'], planFor: ['Plan for', 'المخطط في'],
  latest: ['Latest progress update', 'آخر تحديث للتقدّم'], planned: ['Planned', 'مخطط'], done: ['Done', 'منفّذ'],
  delSoFar: ['Delivered so far', 'المنفّذ حتى الآن'], delBy: ['Planned to be delivered by then', 'المخطط تنفيذه حتى ذلك التاريخ'],
  of: ['of {t} for the structural works', 'من {t} للأعمال الإنشائية'],
  target2: ['Target', 'الموعد المستهدف'], delivered: ['Delivered', 'سُلّمت'],
  foot: ['Progress is taken from the project programme update of {d}. Amounts are milestone totals in Saudi riyals. Drag the timeline or press play to see what comes next.',
    'التقدّم مأخوذ من تحديث البرنامج الزمني بتاريخ {d}. المبالغ هي إجمالي كل مرحلة بالريال السعودي. اسحب الخط الزمني أو اضغط تشغيل لمشاهدة ما هو قادم.'],
  cast: ['Cast', 'صُبّ'], castPlan: ['Planned casting', 'الصب المخطط'],
  short: [['Basement', 'Ground', 'First', 'Second', 'Roof'], ['القبو', 'الأرضي', 'الأول', 'الثاني', 'السطح']],
};
const t = (k, i = lang === 'ar' ? 1 : 0) => T[k][i];
const AR = () => lang === 'ar';
const fmtDate = (ms, short) => new Date(ms).toLocaleDateString(AR() ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmtSar = v => (AR() ? '' : 'SAR ') + Math.round(v).toLocaleString('en-US') + (AR() ? ' ر.س' : '');
const iso = s => Date.parse(s + 'T00:00:00Z');

let D, M, three, cur, dataIdx, lastIdx, focus = null, playing = false;
const STATE_COL = { done: 0x3fb37f, prog: 0xf2a93b, next: 0x6aabf1, later: 0x7d8282 };

init().catch(e => { $('#loading').textContent = 'Could not load the page: ' + e.message; console.error(e); });

async function init() {
  applyLang();
  D = await fetch('milestones.json', { cache: 'no-cache' }).then(r => r.json());
  D.d0 = iso(D.day0); D.dd = iso(D.dataDate);
  dataIdx = Math.round((D.dd - D.d0) / DAY);
  lastIdx = D.milestones[0].curve.length - 1;
  D.total = D.milestones.reduce((s, m) => s + m.total, 0);
  D.finish = Math.max(...D.milestones.map(m => iso(m.finish)));
  lastIdx = Math.min(lastIdx, Math.round((D.finish - D.d0) / DAY) + 6);
  const sl = $('#slider'); sl.max = lastIdx; sl.value = dataIdx;
  buildList(); buildTrack();
  cur = dataIdx; update();
  sl.addEventListener('input', () => { stop(); cur = +sl.value; update(); });
  $('#today').onclick = () => { stop(); cur = dataIdx; sl.value = cur; update(); };
  $('#play').onclick = () => playing ? stop() : play();
  $('#lang').onclick = () => { lang = AR() ? 'en' : 'ar'; localStorage.setItem('furClient.lang', lang); applyLang(); buildList(); buildTrack(); update(); };
  $('#fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  M = await loadModel('../model.json');
  initThree();
  $('#loading').remove();
  update();
}

function applyLang() {
  document.documentElement.lang = lang; document.documentElement.dir = AR() ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  $('#lang').textContent = AR() ? 'English' : 'عربي';
  document.title = t('title') + ' · ' + (AR() ? 'المراحل الإنشائية' : 'Structural milestones');
}

/* ---------- milestone state at a day index ---------- */
function msState(i) {
  const st = D.milestones.map(m => { const v = m.curve[Math.min(i, m.curve.length - 1)]; return { v, pct: v / m.total }; });
  let nextGiven = false;
  st.forEach(s => {
    if (s.pct >= 0.999) s.k = 'done';
    else if (s.pct > 0.0005) s.k = 'prog';
    else if (!nextGiven) { s.k = 'next'; nextGiven = true; }
    else s.k = 'later';
  });
  return st;
}

function buildList() {
  $('#list').innerHTML = D.milestones.map((m, n) => `
    <button class="ms" data-i="${n}">
      <div class="top"><span class="n">${String(n + 1).padStart(2, '0')}</span><span class="t">${AR() ? m.nameAr : m.name}</span><span class="chip"></span></div>
      <div class="note">${AR() ? m.noteAr : m.note}</div>
      <div class="meta"><span><span class="dl"></span> <b>${fmtDate(iso(m.finish))}</b></span><b>${fmtSar(m.total)}</b></div>
      <div class="pb"><i></i></div>
    </button>`).join('');
  document.querySelectorAll('.ms').forEach(b => b.onclick = () => { const i = +b.dataset.i; focus = focus === i ? null : i; update(); if (three) fitTo(focus); });
  $('#bar').innerHTML = D.milestones.map(m => `<div style="flex:${m.total}"><i></i></div>`).join('');
  $('#foot').textContent = t('foot').replace('{d}', fmtDate(D.dd));
}

function buildTrack() {
  const tr = $('#track'); tr.querySelectorAll('.seg,.mk').forEach(e => e.remove());
  const x = ms => ((ms - D.d0) / DAY / lastIdx * 100);
  D.milestones.forEach((m, n) => {
    const s = document.createElement('div'); s.className = 'seg'; s.dataset.i = n;
    s.style.left = x(iso(m.start)) + '%'; s.style.width = Math.max(0.6, x(iso(m.finish)) - x(iso(m.start))) + '%';
    tr.appendChild(s);
    const k = document.createElement('div'); k.className = 'mk' + (n === D.milestones.length - 1 ? ' end' : ''); k.style.left = x(iso(m.finish)) + '%';
    k.textContent = T.short[AR() ? 1 : 0][n]; tr.appendChild(k);
  });
  const nk = document.createElement('div'); nk.className = 'mk now'; nk.style.left = x(D.dd) + '%'; nk.style.top = '-14px';
  nk.textContent = fmtDate(D.dd, true); tr.appendChild(nk);
  // keep labels from overlapping: drop a milestone label that sits too close to the one before
  const mks = [...tr.querySelectorAll('.mk:not(.now)')]; let last = -99;
  mks.forEach(k => { const p = parseFloat(k.style.left); if (p - last < 4.5) k.style.top = '36px'; last = p; });
}

function update() {
  const st = msState(cur);
  const day = D.d0 + cur * DAY, future = cur > dataIdx;
  $('#whenLab').textContent = future ? t('planFor') : t('statusOn');
  $('#whenVal').textContent = fmtDate(day);
  const tag = $('#whenTag'); tag.textContent = cur === dataIdx ? t('latest') : future ? t('planned') : t('done'); tag.className = 'tag' + (future ? ' plan' : '');
  const del = st.reduce((s, x) => s + x.v, 0);
  $('#delLab').textContent = future ? t('delBy') : t('delSoFar');
  $('#delVal').innerHTML = AR() ? `${Math.round(del).toLocaleString('en-US')}<small style="margin-inline-start:8px">ر.س</small>` : `<small>SAR</small>${Math.round(del).toLocaleString('en-US')}`;
  $('#delOf').textContent = t('of').replace('{t}', fmtSar(D.total)) + ` · ${Math.round(del / D.total * 100)}%`;
  [...$('#bar').children].forEach((b, n) => { b.firstChild.style.width = (st[n].pct * 100).toFixed(1) + '%'; b.firstChild.style.background = st[n].k === 'done' ? 'var(--done)' : 'var(--prog)'; });
  $('#kMs').textContent = `${st.filter(s => s.k === 'done').length} / ${st.length}`;
  $('#kEnd').textContent = fmtDate(D.finish);
  document.querySelectorAll('.ms').forEach((b, n) => {
    const s = st[n]; b.className = 'ms ' + s.k + (focus === n ? ' sel' : '');
    b.style.borderInlineStartColor = `var(--${s.k})`;
    const chip = b.querySelector('.chip'); chip.className = 'chip ' + s.k;
    chip.textContent = { done: t('kDone'), prog: `${t('kProg')} · ${Math.floor(s.pct * 100)}%`, next: t('kNext'), later: t('kLater') }[s.k];
    b.querySelector('.dl').textContent = (s.k === 'done' && iso(D.milestones[n].finish) <= D.dd ? t('delivered') : t('target2')) + ':';
    b.querySelector('.pb i').style.width = (s.pct * 100).toFixed(1) + '%';
  });
  document.querySelectorAll('.seg').forEach(s => { const k = st[+s.dataset.i].k; s.style.background = `var(--${k})`; s.style.opacity = k === 'later' ? .45 : .9; });
  $('#fill').style.width = (cur / lastIdx * 100) + '%';
  if (three) paint(st);
}

function play() {
  playing = true; $('#playIco').innerHTML = '<path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" fill="currentColor"/>';
  if (cur >= lastIdx) cur = Math.max(0, dataIdx - 120);
  let last = performance.now();
  const step = now => {
    if (!playing) return;
    const dt = now - last; last = now;
    cur = Math.min(lastIdx, cur + dt / 1000 * 18); // 18 days a second
    $('#slider').value = Math.round(cur); const c = cur; cur = Math.round(cur); update(); cur = c;
    if (cur >= lastIdx) { cur = lastIdx; stop(); return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function stop() { if (!playing) return; playing = false; cur = Math.round(cur); $('#playIco').innerHTML = '<path d="M2 1l11 6-11 6z" fill="currentColor"/>'; }

/* ---------- model ---------- */
async function loadModel(url) {
  const mj = await fetch(url).then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.json(); });
  const raw = atob(mj.bin); const u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const H = mj.header, [ox, oy, oz] = H.origin;
  const q = new Uint16Array(u8.buffer, 0, H.vertexCount * 3), li = new Uint16Array(u8.buffer, H.posBytes, H.indexCount);
  const pos = new Float32Array(H.vertexCount * 3);
  const bb = new THREE.Box3();
  for (let i = 0; i < H.vertexCount; i++) {
    const x = q[3 * i] * H.unit + ox, y = q[3 * i + 1] * H.unit + oy, z = q[3 * i + 2] * H.unit + oz;
    pos[3 * i] = x; pos[3 * i + 1] = z; pos[3 * i + 2] = -y;
  }
  bb.setFromArray(pos); const c = bb.getCenter(new THREE.Vector3());
  for (let i = 0; i < H.vertexCount; i++) { pos[3 * i] -= c.x; pos[3 * i + 2] -= c.z; }
  bb.setFromArray(pos);
  const els = mj.elements.filter(e => !/^SB\/(WP|WPPL)$/.test(e.w)); // membranes hide the concrete: leave them out of the client view
  const ms = w => D.milestones.findIndex(m => m.items.some(p => w.startsWith(p)));
  els.forEach(e => {
    e.ms = ms(e.w); e.it = D.items[e.w];
    const b = new THREE.Box3(); for (let v = e.vo; v < e.vo + e.vn; v++) b.expandByPoint(new THREE.Vector3(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2])); e.box = b;
  });
  return { pos, li, els, box: bb };
}

function initThree() {
  const canvas = $('#c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 800);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.1; controls.screenSpacePanning = true; controls.maxPolarAngle = Math.PI * 0.95;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a7468, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(30, 55, 40); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.4); fill.position.set(-40, 20, -30); scene.add(fill);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3));
  const all = []; M.els.forEach(e => { for (let j = 0; j < e.in; j++) all.push(e.vo + M.li[e.io + j]); });
  g.setIndex(all); g.computeVertexNormals();
  const colors = new Float32Array(M.pos.length); const colAttr = new THREE.BufferAttribute(colors, 3); g.setAttribute('color', colAttr);
  const mk = (opacity, transparent) => new THREE.MeshLambertMaterial({ vertexColors: true, transparent, opacity, depthWrite: !transparent, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const groups = { solid: mk(1, false), next: mk(0.28, true), prog: mk(0.55, true), later: mk(0.06, true) };
  const meshes = {};
  for (const [k, mat] of Object.entries(groups)) {
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', g.getAttribute('position')); gg.setAttribute('normal', g.getAttribute('normal')); gg.setAttribute('color', colAttr);
    gg.setIndex(new THREE.BufferAttribute(new Uint32Array(all.length), 1)); gg.index.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.Mesh(gg, mat); m.renderOrder = k === 'solid' ? 0 : 2; scene.add(m); meshes[k] = m;
  }
  // a ground plane for scale
  const s = M.box.getSize(new THREE.Vector3());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.6, s.z * 1.6), new THREE.MeshBasicMaterial({ color: 0x1a1c1d, transparent: true, opacity: 0.6 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.5 - 0.02; scene.add(ground);
  const grid = new THREE.GridHelper(Math.max(s.x, s.z) * 1.6, 24, 0x2d3133, 0x222527); grid.position.y = -0.5; scene.add(grid);

  three = { renderer, scene, camera, controls, meshes, colors, colAttr, need: true, edges: null };
  controls.addEventListener('change', () => three.need = true);
  const ro = new ResizeObserver(resize); ro.observe($('#stage')); resize();
  fitTo(null, false);
  const loop = () => { requestAnimationFrame(loop); controls.update(); if (three.anim) three.anim(); if (three.need) { three.need = false; renderer.render(scene, camera); } };
  loop();
  setupPick(canvas);
  buildEdges();
}

function buildEdges() {
  const pts = [], owner = [];
  M.els.forEach((e, n) => {
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(M.pos.subarray(e.vo * 3, (e.vo + e.vn) * 3), 3));
    const local = new Uint32Array(e.in); for (let j = 0; j < e.in; j++) local[j] = M.li[e.io + j]; sg.setIndex(new THREE.BufferAttribute(local, 1));
    const eg = new THREE.EdgesGeometry(sg, 28); const p = eg.getAttribute('position').array;
    e.eo = pts.length / 3; e.en = p.length / 3; for (let k = 0; k < p.length; k++) pts.push(p[k]);
    sg.dispose(); eg.dispose();
  });
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  eg.setIndex(new THREE.BufferAttribute(new Uint32Array(pts.length / 3), 1)); eg.index.setUsage(THREE.DynamicDrawUsage);
  const lines = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0b0c0d, transparent: true, opacity: 0.45 }));
  three.scene.add(lines); three.edges = lines; paint(msState(cur));
}

function resize() {
  const st = $('#stage'); const w = st.clientWidth, h = st.clientHeight;
  three.renderer.setSize(w, h, false);
  const tlh = $('.tl').offsetHeight + 30; const fh = Math.max(120, h - tlh);
  three.camera.aspect = w / fh; three.camera.setViewOffset(w, fh, 0, 0, w, h); three.camera.aspect = w / fh; three.camera.updateProjectionMatrix();
  three.need = true;
}

function fitTo(i, animate = true) {
  const box = new THREE.Box3();
  if (i == null) box.copy(M.box); else M.els.filter(e => e.ms === i).forEach(e => box.union(e.box));
  const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
  const cam = three.camera, dist = r / Math.sin(cam.fov * Math.PI / 360) * (i == null ? 0.95 : 1.15);
  const dir = new THREE.Vector3(1, 0.62, 1.05).normalize();
  const toPos = c.clone().add(dir.multiplyScalar(dist)), toT = c;
  if (!animate) { cam.position.copy(toPos); three.controls.target.copy(toT); cam.updateProjectionMatrix(); three.need = true; return; }
  const p0 = cam.position.clone(), t0 = three.controls.target.clone(), start = performance.now();
  three.anim = () => {
    const k = Math.min(1, (performance.now() - start) / 700), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    cam.position.lerpVectors(p0, toPos, e); three.controls.target.lerpVectors(t0, toT, e); three.need = true;
    if (k >= 1) three.anim = null;
  };
}

function elState(e, st, day) {
  const s = st[e.ms]; if (!s) return ['later', 'later'];
  if (s.k === 'prog') { const built = e.it && day >= iso(e.it.date); return built ? ['solid', 'done'] : ['prog', 'prog']; }
  if (s.k === 'done') return ['solid', 'done'];
  return [s.k, s.k];
}

function paint(st) {
  const day = D.d0 + Math.round(cur) * DAY;
  const idx = { solid: [], next: [], prog: [], later: [] }, eIdx = [];
  const col = new THREE.Color();
  for (const e of M.els) {
    let [grp, k] = elState(e, st, day);
    if (focus != null && e.ms !== focus) grp = 'later';
    col.setHex(STATE_COL[k]);
    if (grp === 'later' && focus != null && e.ms !== focus) col.setHex(STATE_COL.later);
    for (let v = e.vo; v < e.vo + e.vn; v++) { three.colors[3 * v] = col.r; three.colors[3 * v + 1] = col.g; three.colors[3 * v + 2] = col.b; }
    const a = idx[grp]; for (let j = 0; j < e.in; j++) a.push(e.vo + M.li[e.io + j]);
    if (grp === 'solid' && e.en != null) for (let j = 0; j < e.en; j++) eIdx.push(e.eo + j);
    e.k = k;
  }
  three.colAttr.needsUpdate = true;
  for (const [k, m] of Object.entries(three.meshes)) { const ix = m.geometry.index; ix.array.set(idx[k]); ix.needsUpdate = true; m.geometry.setDrawRange(0, idx[k].length); }
  if (three.edges) { const ix = three.edges.geometry.index; ix.array.set(eIdx); ix.needsUpdate = true; three.edges.geometry.setDrawRange(0, eIdx.length); }
  three.need = true;
}

function setupPick(canvas) {
  const ray = new THREE.Raycaster(), v = new THREE.Vector2(), tip = $('#tip');
  let down = null;
  canvas.addEventListener('pointerdown', ev => down = [ev.clientX, ev.clientY]);
  canvas.addEventListener('pointerup', ev => {
    if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
    const r = canvas.getBoundingClientRect();
    v.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(v, three.camera);
    const hits = ray.intersectObjects([three.meshes.solid, three.meshes.prog, three.meshes.next]);
    if (!hits.length) { tip.style.display = 'none'; return; }
    const vi = hits[0].face.a; const e = M.els.find(x => vi >= x.vo && vi < x.vo + x.vn);
    if (!e) return;
    const m = D.milestones[e.ms]; const built = e.it && e.it.done;
    const when = e.it ? `${built || iso(e.it.date) <= D.dd ? t('cast') : t('castPlan')}: ${fmtDate(iso(e.it.date))}` : '';
    tip.innerHTML = `<b>${AR() ? m.nameAr : m.name}</b>${{ done: t('kBuilt'), prog: t('kProg'), next: t('kNext'), later: t('kLater') }[e.k]}${when ? '<br>' + when : ''}`;
    tip.style.display = 'block';
    const sr = $('#stage').getBoundingClientRect();
    tip.style.left = Math.min(sr.width - 270, ev.clientX - sr.left + 14) + 'px'; tip.style.top = (ev.clientY - sr.top + 14) + 'px';
  });
}
