// Al-Furaih Villa structural 5D viewer, v16 (14 Dec 2026): reads the plan dashboard again (furah.html, the planner's
// weekly update) for progress, dates and cost, and links each activity's cost to the model (5D). Nabhani, 14 Dec 2026:
// "we have to stick to this plan". The planner names a floor's columns by the slab they carry: the ground floor columns
// run from the raft (B00) up to the ground floor slab (L00), and so on up; the basement columns are the ramp columns.
// v12 to v15 (8 to 9 Dec 2026) ran on our own floor-order programme (programme.json); that file stays beside the page
// for the client page, which still reads it.
// English or Arabic (right to left), dark or light. v7 added the progress summary with an S-curve, what changed this
// week, a 3-week look-ahead coloured by week, and sleeve tracking (sleeves.json from the STR model, sleeves.csv for what
// the site has fixed).
// Model: exported from the Revit structural model (model.json). More layers (MEP) can be added later, see LAYERS.
// Programme: the plan dashboard, read live when the page opens and every 15 minutes. If it cannot be read, the page
// shows the last good copy (kept on this device) or the copy saved beside it (dashboard.json), and says so.
// Site updates: site-updates.csv (or the older site-updates.json), progress seen on site after the
// programme's data date. One line per activity: date, activity, percent, by, note.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// v16 (14 Dec 2026, Nabhani): the programme is the plan dashboard again. Its data sits in furah.html between the
// /*__DATA_START__*/ and /*__DATA_END__*/ markers (meta, weeks, scurve, packages, activities).
const DASHBOARD_PAGE = 'https://engahmedkhodier-hash.github.io/ahb-dashboard/furah.html';
const DASH_REPO = 'engahmedkhodier-hash/ahb-dashboard'; // where the dashboard's weekly history lives
const SNAPSHOT_FILE = './dashboard.json';  // the dashboard as last saved with the 5D, used when it cannot be read
const PREV_FILE = './dashboard-prev.json'; // the dashboard one weekly update before that, for "Last week"
const LIVE_HOME = 'https://alnabhaniabuzied.github.io/furah-4d/';
const SITE_FILES = ['./site-updates.csv', './site-updates.json'];
// Model layers. Only the structure exists today. An MEP layer (drainage, HVAC, water supply, electrical) can be added
// later as another file in the same format, exported from its Revit model with its own work items; loadModel reads
// every layer that is switched on and keeps each element's layer.
const LAYERS = [
  { k: 'STR', name: 'Structure', ar: 'الهيكل الإنشائي', file: './model.json', bytes: 1065108, on: true }, // bytes: for the loading bar
  // { k: 'MEP', name: 'MEP services', file: './model-mep.json', bytes: 0, on: false },
];
// v16: new keys, so a copy of our own programme kept by v12 to v15 is never mixed with the dashboard
const LAST_GOOD_KEY = 'fur4d.dash.lastGood'; // the last dashboard data read successfully on this device
const PREV_KEY = 'fur4d.dash.prev';          // the dashboard of the week before, for "Last week"
const REFRESH_MINUTES = 15;
const DAY = 86400000;
const VERSION = 'v23'; // v23 (31 Dec 2026): the design models saved from 28 to 31 Dec (structure, two sleeves moved at L02, the five MEP models); the saved copies of the plan are those of 31 and 24 Dec; the plan's record entries (no work, no cost) are not listed; the formwork reminder says when two sets are in use; on a phone the box no longer covers the upper floors. v22 (24 Dec 2026): work is cast at once: a work item changes colour as a whole, a floor's slab and beams are one pour on the 4D timeline, and the parapet at L02 comes after the roof slab, apart from the columns that carry the roof. v21 (24 Dec 2026): Site now shows the whole of a work item once its work has started: the plan gives one % for the item, not for each element. v20 (23 Dec 2026): the design models saved on 21 and 22 Dec (structure, sleeves with their tags kept, the five MEP models, the rebar links); the entrance steps and the ground floor slab extension, new in the model, have no activity yet; a sleeve new in a model saved after its pour was cast is to check on site. v19 (17 Dec 2026): Rebar tracking (was the Virtual warehouse: steel and concrete used, with the WIRs, next 3 weeks, later) and the Site warehouse with the WIRs, what to order and layers to switch as in Coordination. v18: the two warehouses

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uniq = arr => [...new Set(arr)];
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const listJoin = a => a.length < 2 ? (a[0] || '') : LANG === 'ar' ? a.slice(0, -1).join('، ') + (/^[\u0600-\u06ff]/.test(a[a.length - 1]) ? ' و' : ' و ') + a[a.length - 1] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;
// Resolve a CSS colour variable (including light-dark()) to an rgb() string via a probe element.
let _probe = null;
const css = name => {
  if (!_probe) { _probe = document.createElement('i'); _probe.style.display = 'none'; document.body.appendChild(_probe); }
  _probe.style.color = ''; _probe.style.color = name.startsWith('--') ? `var(${name})` : name;
  return getComputedStyle(_probe).color || '#999';
};
let topLevel = true;
try { topLevel = window.self === window.top; } catch (e) { topLevel = false; }

/* ---------- Language: English or Arabic (right to left; numbers stay Western) ---------- */
// The choice is kept on this device. A link can carry #lang=ar to open in Arabic without changing that choice.
const LANG_KEY = 'fur4d.lang';
let LANG = (() => {
  try { const h = new URLSearchParams(location.hash.replace(/^#/, '')).get('lang'); if (h === 'ar' || h === 'en') return h; } catch (e) { /* no hash */ }
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'ar' || v === 'en') return v; } catch (e) { /* storage blocked */ }
  return 'en';
})();
const AR = () => LANG === 'ar';
const L = (en, ar) => LANG === 'ar' && ar != null ? ar : en;
function inEn(f) { const k = LANG; LANG = 'en'; try { return f(); } finally { LANG = k; } } // the A4 sheet stays in English
const LOC = () => AR() ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB';

/* ---------- Dark or light, as on the plan dashboard: dark unless this device chose light ---------- */
const THEME_KEY = 'fur4d.theme';
let THEME = (() => { try { const v = localStorage.getItem(THEME_KEY); if (v === 'light' || v === 'dark') return v; } catch (e) { /* storage blocked */ } return 'dark'; })();
document.documentElement.setAttribute('data-theme', THEME);
function renderThemeBtn() {
  const b = document.getElementById('bTheme'); if (!b) return; const toLight = THEME === 'dark';
  b.innerHTML = `<span class="l">${toLight ? L('Light mode', 'الوضع الفاتح') : L('Dark mode', 'الوضع الداكن')}</span><span class="s">${toLight ? L('Light', 'فاتح') : L('Dark', 'داكن')}</span>`;
  b.setAttribute('aria-label', toLight ? L('Switch to light mode', 'التبديل إلى الوضع الفاتح') : L('Switch to dark mode', 'التبديل إلى الوضع الداكن'));
}
function setTheme(t) {
  THEME = t; try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* storage blocked */ }
  document.documentElement.setAttribute('data-theme', t); renderThemeBtn();
}
// Counted nouns. Arabic forms: one, two (nominative), two (after a preposition or as an object), 3 to 10, 11 to 99, 100 and over.
const NOUNS = {
  day: ['day', 'days', 'يوم واحد', 'يومان', 'يومين', 'أيام', 'يوماً', 'يوم'],
  activity: ['activity', 'activities', 'نشاط واحد', 'نشاطان', 'نشاطين', 'أنشطة', 'نشاطاً', 'نشاط'],
  element: ['element', 'elements', 'عنصر واحد', 'عنصران', 'عنصرين', 'عناصر', 'عنصراً', 'عنصر'],
  item: ['work item', 'work items', 'بند واحد', 'بندان', 'بندين', 'بنود', 'بنداً', 'بند'],
  update: ['site update', 'site updates', 'تحديث واحد', 'تحديثان', 'تحديثين', 'تحديثات', 'تحديثاً', 'تحديث'],
  line: ['line', 'lines', 'سطر واحد', 'سطران', 'سطرين', 'أسطر', 'سطراً', 'سطر'],
  pour: ['pour', 'pours', 'صبة واحدة', 'صبتان', 'صبتين', 'صبات', 'صبة', 'صبة'],
  note: ['note', 'notes', 'ملاحظة واحدة', 'ملاحظتان', 'ملاحظتين', 'ملاحظات', 'ملاحظة', 'ملاحظة'],
  link: ['link', 'links', 'رابط واحد', 'رابطان', 'رابطين', 'روابط', 'رابطاً', 'رابط'],
  beam: ['beam', 'beams', 'كمرة واحدة', 'كمرتان', 'كمرتين', 'كمرات', 'كمرة', 'كمرة'],
  clash: ['sequence clash', 'sequence clashes', 'تعارض واحد في التسلسل', 'تعارضان في التسلسل', 'تعارضين في التسلسل', 'تعارضات في التسلسل', 'تعارضاً في التسلسل', 'تعارض في التسلسل'],
  thing: ['thing', 'things', 'أمر واحد', 'أمران', 'أمرين', 'أمور', 'أمراً', 'أمر'],
  draft: ['draft line', 'draft lines', 'سطر مسودة واحد', 'سطرا مسودة', 'سطري مسودة', 'أسطر مسودة', 'سطر مسودة', 'سطر مسودة'],
  sleeve: ['sleeve', 'sleeves', 'جلبة واحدة', 'جلبتان', 'جلبتين', 'جلب', 'جلبة', 'جلبة'],
  whitem: ['item', 'items', 'صنف واحد', 'صنفان', 'صنفين', 'أصناف', 'صنفاً', 'صنف'],
  po: ['purchase order', 'purchase orders', 'أمر شراء واحد', 'أمرا شراء', 'أمري شراء', 'أوامر شراء', 'أمر شراء', 'أمر شراء'],
  dn: ['delivery note', 'delivery notes', 'إشعار تسليم واحد', 'إشعارا تسليم', 'إشعاري تسليم', 'إشعارات تسليم', 'إشعار تسليم', 'إشعار تسليم'],
  set: ['set', 'sets', 'مجموعة واحدة', 'مجموعتان', 'مجموعتين', 'مجموعات', 'مجموعة', 'مجموعة'],
  wir: ['WIR', 'WIRs', 'طلب فحص واحد', 'طلبا فحص', 'طلبي فحص', 'طلبات فحص', 'طلب فحص', 'طلب فحص'],
};
const PR_AR = new Intl.PluralRules('ar');
function cnt(n, k, after) { // after: the Arabic dual comes after a preposition or as an object ("قبل يومين")
  const f = NOUNS[k];
  if (!AR()) return plural(n, f[0], f[1]);
  const c = PR_AR.select(n);
  return c === 'one' ? f[2] : c === 'two' ? f[after ? 4 : 3] : c === 'few' || c === 'zero' ? `${n} ${f[5]}` : c === 'many' ? `${n} ${f[6]}` : `${n} ${f[7]}`;
}

/* ---------- Floors and work items ---------- */
const A = id => 'FUR.M.C.' + id;
const two = n => String(n).padStart(2, '0');
const SB = n => A('SB.CW.' + two(n));
const SP = (p, n) => A(`SP.${p}.${two(n)}`);
const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => SP(p, a + i));

const PKGS = [
  { k: 'SB', name: 'Foundations', long: 'Foundations', note: 'Blinding, raft, grade beams, basement retaining walls, slab on grade, water tank, manhole',
    ar: 'الأساسات', longAr: 'الأساسات', noteAr: 'خرسانة النظافة، اللبشة، الميدات، الجدران الاستنادية للقبو، البلاطة الأرضية، خزان المياه، غرفة التفتيش' },
  { k: 'B1', name: 'Basement', long: 'Basement', note: 'The ramp (its columns, beams and slab), the basement walls and lift core from B00 up to L00, and the basement stair',
    ar: 'القبو', longAr: 'القبو', noteAr: 'المنحدر (أعمدته وكمراته وبلاطته)، وجدران القبو وبئر المصعد من B00 حتى L00، ودرج القبو' },
  { k: 'GF', name: 'Ground', long: 'Ground floor', note: 'The columns from the raft (B00) up to L00, the main stair up to L00, and the L00 slab and beams',
    ar: 'الأرضي', longAr: 'الدور الأرضي', noteAr: 'الأعمدة من اللبشة (B00) حتى L00، والدرج الرئيسي حتى L00، وبلاطة وكمرات منسوب L00' },
  { k: '1ST', name: 'First', long: 'First floor', note: 'The columns and walls from L00 up to L01, the beams and slab between them, and the L01 slab and beams',
    ar: 'الأول', longAr: 'الدور الأول', noteAr: 'الأعمدة والجدران من L00 حتى L01، والكمرات والبلاطة بينهما، وبلاطة وكمرات منسوب L01' },
  { k: '2ND', name: 'Second', long: 'Second floor', note: 'The columns and walls from L01 up to L02, and the L02 slab and beams',
    ar: 'الثاني', longAr: 'الدور الثاني', noteAr: 'الأعمدة والجدران من L01 حتى L02، وبلاطة وكمرات منسوب L02' },
  { k: 'RF', name: 'Roof', long: 'Roof', note: 'The columns from L02 up to the roof (TRL), the roof slab, the parapets at L02 and at the roof, and the lift walls above the roof',
    ar: 'السطح', longAr: 'السطح', noteAr: 'الأعمدة من L02 حتى السطح (TRL)، وبلاطة السطح، والدروة في منسوب L02 وعند السطح، وجدران المصعد فوق السطح' },
];
const pName = p => L(p.name, p.ar), pLong = p => L(p.long, p.longAr), pNote = p => L(p.note, p.noteAr);
const PKG = Object.fromEntries(PKGS.map((p, i) => [p.k, { ...p, i }]));
// v16 (14 Dec 2026): the planner's floors. A floor is its slab and beams plus the columns and walls under it:
// [the level its columns stand on, the level of its slab].
const FLOORLV = { GF: ['B00', 'L00'], '1ST': ['L00', 'L01'], '2ND': ['L01', 'L02'], RF: ['L02', 'TRL'] };
const LEVEL_NAMES = { B00: 'Basement', L00: 'Ground', L01: 'First', L02: 'Second', TRL: 'Roof' };
const LEVEL_AR = { B00: 'القبو', L00: 'الأرضي', L01: 'الأول', L02: 'الثاني', TRL: 'السطح' };
const levelName = c => L(LEVEL_NAMES[c], LEVEL_AR[c]);
const levelTag = l => `${levelName(l.name) ? levelName(l.name) + ' ' : ''}${l.name}  ${l.elev >= 0 ? '+' : '−'}${Math.abs(l.elev).toFixed(2)}`;

function floorItems(p) {
  const [a, b] = FLOORLV[p], rf = p === 'RF';
  const to = rf ? 'the roof' : b, toAr = rf ? 'السطح' : b, at = rf ? 'roof level' : b, atAr = rf ? 'السطح' : b;
  const out = {
    [`${p}/COL`]: p === 'GF' ? { name: 'Columns B00 to L00', ar: 'الأعمدة من B00 إلى L00', acts: range(p, 1, 4) }
      : { name: `Columns and walls ${a} to ${to}`, ar: `الأعمدة والجدران من ${a} إلى ${toAr}`, acts: range(p, 1, 4) },
  };
  // the beams and slab between L00 and L01 have no activity of their own: they go with the L01 beams
  if (p === '1ST') out['1ST/UB'] = { name: 'Beams and slab between L00 and L01', ar: 'الكمرات والبلاطة بين L00 و L01', acts: range(p, 5, 8) };
  Object.assign(out, {
    [`${p}/BEAM`]: { name: `Beams at ${at}`, ar: `كمرات منسوب ${atAr}`, acts: range(p, 5, 8) },
    [`${p}/SLAB`]: { name: `Solid slabs at ${at}`, ar: `بلاطات مصمتة منسوب ${atAr}`, acts: range(p, 9, 12) },
    [`${p}/HRD`]: { name: `Hordi slab at ${at}`, ar: `بلاطة هوردي منسوب ${atAr}`, acts: rf ? range(p, 13, 16) : [SP(p, 13), SP(p, 15), SP(p, 16), SP(p, 17)] },
    [`${p}/BLK`]: { name: `Siporex blocks in the ${rf ? 'roof' : b} hordi slab`, ar: `بلوك سيبوركس في بلاطة هوردي ${atAr}`, acts: [SP(p, rf ? 13 : 14)] }, // the roof has no blocks activity: they go in with its hordi formwork
  });
  if (!rf) out[`${p}/STR`] = p === 'GF' ? { name: 'Main stair B00 to L00', ar: 'الدرج الرئيسي من B00 إلى L00', acts: [SP(p, 18)] }
    : { name: `Stairs ${a} to ${b}`, ar: `الدرج من ${a} إلى ${b}`, acts: [SP(p, 18)] };
  return out;
}
const WORK = {
  'SB/PCC': { name: 'Blinding (PCC) under the foundations', acts: [SB(1), SB(2), A('SB.THE.01')] },
  'SB/FND': { name: 'Raft foundation', acts: [SB(5), SB(6), SB(7), SB(8)] },
  'SB/BLKF': { name: 'Raft edge protection and screed', acts: [SB(4), SB(3)] },
  'SB/GB': { name: 'Grade beams', acts: [SB(9), SB(10), SB(11), SB(12)] },
  'SB/SWALL': { name: 'Basement retaining walls', acts: [SB(13), SB(14), SB(15), SB(16)] },
  'SB/BLKW': { name: 'Protection blockwork to basement walls', acts: [SB(17), A('SB.THE.05')] },
  'SB/SOG': { name: 'Slab on grade', acts: [SB(18), SB(19), SB(20), SB(21)] },
  'SB/RAMP': { name: 'Ramp (substructure)', acts: [SB(22), SB(23), SB(24), SB(25)] },
  'SB/WTF': { name: 'Water tank and pump room raft', acts: [SB(26), SB(27), SB(28), SB(29)] }, // with the sump pit, which has no activity in the plan
  'SB/WTW': { name: 'Water tank and pump room walls', acts: [SB(30), SB(31), SB(32), SB(33)] },
  'SB/WTS': { name: 'Water tank and pump room slabs', acts: [SB(34), SB(35), SB(36), SB(37)] },
  'SB/MH': { name: 'Manhole', acts: [SB(38), SB(39), SB(40), SB(41)] },
  'SB/WP': { name: 'Basement waterproofing membrane', acts: [A('SB.THE.02')], wp: true },
  'SB/WPPL': { name: 'Manhole and planter waterproofing', acts: [A('SB.THE.04')], wp: true },
  'B1/COL': { name: 'Ramp columns B00 to L00', acts: range('B1', 1, 4) }, // the planner's basement columns are the ramp columns
  'B1/RBM': { name: 'Ramp beams', acts: range('B1', 5, 8) },
  'B1/WALL': { name: 'Basement walls and lift core B00 to L00', acts: range('B1', 9, 12) },
  'B1/RSLB': { name: 'Ramp slab', acts: range('B1', 13, 16) },
  'B1/STR': { name: 'Basement stair', acts: [SP('B1', 17)] },
  ...floorItems('GF'), ...floorItems('1ST'), ...floorItems('2ND'), ...floorItems('RF'),
  // v22 (24 Dec 2026): the parapet at L02 is a step apart from the columns that carry the roof, cast after the roof
  // slab. It has no activity of its own, so it goes with the plan's parapet.
  'RF/PARL2': { name: 'Parapet at L02: columns, top beams and low walls', acts: range('RF', 17, 20) },
  'RF/LIFT': { name: 'Lift walls above the roof', acts: range('RF', 17, 20) }, // no activity of their own: built with the parapet
  'RF/PAR': { name: 'Roof parapet', acts: range('RF', 17, 20) },
  '2ND/WPPL': { name: 'Planter waterproofing at L02', acts: [], wp: true, out: true }, // a finish, outside the structural programme
  // v20: new in the structural model saved on 22 Dec 2026, with no activity in the programme yet: shown as "not in the programme"
  // and listed for the planner. The entrance steps are not the stair from L00 to L01 (SP.1ST.18), which their BOQ group would give.
  'GF/ENT': { name: 'Entrance steps, street level to the ground floor', acts: [], since: '2026-12-22' },
  'GF/SLABX': { name: 'Ground floor slab extension, north side', acts: [], since: '2026-12-22' },
};
/* The model's groups (e.w) are the BOQ sections, where a floor's columns are the ones standing on its slab. groupOf puts
   each element in the planner's work item. First the fixes of 8 Dec 2026 (v13), still in BOQ terms: the 180 mm slab at
   +2.45 between L00 and L01 goes with the beams there; the beams under the stair landings go with their stairs; the
   planter membranes at L02 (floor and walls) are one group. */
const REGROUP = { 5019836: 'GF/UB', 5148990: 'GF/STR', 5148998: '1ST/STR' };
const groupBoq = e => REGROUP[e.id] || (e.w === 'RF/WP' || (e.w === 'SB/WPPL' && e.l === 'L02') ? '2ND/WPPL' : e.w);
// v16: the ramp columns (to confirm with Nabhani): the basement columns along both sides of the ramp
const RAMP_COLS = new Set([4939126, 4939190, 4939227, 4939249, 4949069, 4971741, 4940060, 4940152, 4940179, 4939401]);
const MAIN_STAIR_B00 = new Set([5789630, 5789697]); // the main stair from B00 to L00 and its landing support
const NEW_ITEM = { 5886013: 'GF/ENT', 5906719: 'GF/SLABX' }; // v20: new in the model of 22 Dec 2026, see WORK
const COL_FLOOR = { B00: 'GF', L00: '1ST', L01: '2ND', L02: 'RF' }; // columns and walls belong to the floor whose slab they carry
const UP_ONE = { 'GF/UB': '1ST/UB', '1ST/UB': '2ND/BEAM', 'GF/STR': '1ST/STR', '1ST/STR': '2ND/STR' }; // a beam between L01 and L02 goes with the L02 beams
function groupOf(e, lv) { // lv: the elevation of each level, in metres
  const g = groupBoq(e);
  if (NEW_ITEM[e.id]) return NEW_ITEM[e.id];
  if (RAMP_COLS.has(e.id)) return 'B1/COL';
  if (MAIN_STAIR_B00.has(e.id)) return 'GF/STR';
  if (g === 'RF/COL') return 'RF/LIFT';
  const low = e.max[1] < lv.TRL - 1; // v22: what stands on L02 and stops below the roof is the L02 parapet, with the beams on top of it
  if (/\/COL$/.test(g)) { const f = COL_FLOOR[e.b || e.l]; return f === 'RF' && low ? 'RF/PARL2' : f ? f + '/COL' : g; }
  const u = UP_ONE[g] || g;
  return u === '2ND/BEAM' && low && e.max[1] > lv.L02 + 1 ? 'RF/PARL2' : u;
}
const WORK_AR = {
  'SB/PCC': 'خرسانة النظافة تحت الأساسات', 'SB/FND': 'أساس اللبشة', 'SB/BLKF': 'حماية أطراف اللبشة وطبقة التسوية', 'SB/GB': 'الميدات',
  'SB/SWALL': 'الجدران الاستنادية للقبو', 'SB/BLKW': 'بلوك حماية جدران القبو', 'SB/SOG': 'البلاطة الأرضية', 'SB/RAMP': 'المنحدر',
  'SB/WTF': 'لبشة خزان المياه وغرفة المضخات', 'SB/WTW': 'جدران خزان المياه وغرفة المضخات', 'SB/WTS': 'بلاطات خزان المياه وغرفة المضخات',
  'SB/MH': 'غرفة التفتيش', 'SB/WP': 'غشاء العزل المائي للقبو', 'SB/WPPL': 'عزل غرفة التفتيش وأحواض الزراعة',
  'B1/COL': 'أعمدة المنحدر من B00 إلى L00', 'B1/RBM': 'كمرات المنحدر', 'B1/WALL': 'جدران القبو وبئر المصعد من B00 إلى L00', 'B1/RSLB': 'بلاطة المنحدر', 'B1/STR': 'درج القبو',
  'RF/PARL2': 'دروة منسوب L02: الأعمدة والكمرات العلوية والجدران القصيرة', 'RF/LIFT': 'جدران المصعد فوق السطح', 'RF/PAR': 'دروة السطح', '2ND/WPPL': 'العزل المائي لحوض الزراعة في L02',
  'GF/ENT': 'درج المدخل من منسوب الشارع إلى الدور الأرضي', 'GF/SLABX': 'امتداد بلاطة الدور الأرضي، الجهة الشمالية',
};
for (const [k, w] of Object.entries(WORK)) { w.key = k; w.pkg = k.split('/')[0]; w.els = []; w.m3 = 0; if (WORK_AR[k]) w.ar = WORK_AR[k]; }
const wName = w => L(w.name, w.ar);
const wLow = w => AR() ? wName(w) : w.name.replace(/^./, c => c.toLowerCase()); // inside a sentence
const itemLabel = w => `${pName(PKG[w.pkg])} · ${wName(w)}`;

/* v22 (24 Dec 2026): "all columns from L01 to L02 are cast at once, then the slab and beams of L02 at once". The slab
   and beams of a floor are one pour: its beams, solid slabs, hordi slab and the blocks in it. The plan casts them on
   different days, so the 4D timeline casts the whole deck on the last of those days. */
const DECKS = ['GF', '1ST', '2ND', 'RF'].map(p => ({ p, items: [...(p === '1ST' ? ['1ST/UB'] : []), `${p}/BEAM`, `${p}/SLAB`, `${p}/HRD`, `${p}/BLK`] }));
const deckOf = w => DECKS.find(d => d.items.includes(w.key)) || null;
const deckName = d => d.p === 'RF' ? L('the roof slab and beams', 'بلاطة وكمرات السطح') : L(`the slab and beams at ${FLOORLV[d.p][1]}`, `بلاطة وكمرات منسوب ${FLOORLV[d.p][1]}`);

// "X stands on Y": X can only start once Y is cast. Used for the programme checks. v16: the planner's floors, so the
// first floor columns (L00 to L01) stand on the ground floor slab (L00), and so on up.
const RESTS_ON = [
  { x: '1ST/COL', y: ['GF/BEAM', 'GF/SLAB', 'GF/HRD'], fl: '1ST', title: 'Columns from L00 to L01 are planned before the L00 slab', on: 'the L00 slab and beams they stand on', be: 'are',
    titleAr: 'الأعمدة من L00 إلى L01 مخططة قبل بلاطة L00', onAr: 'بلاطة وكمرات منسوب L00 التي تقوم عليها', onShortAr: 'بلاطة وكمرات منسوب L00' },
  { x: '2ND/COL', y: ['1ST/BEAM', '1ST/SLAB', '1ST/HRD'], fl: '2ND', title: 'Columns from L01 to L02 are planned before the L01 slab', on: 'the L01 slab and beams they stand on', be: 'are',
    titleAr: 'الأعمدة من L01 إلى L02 مخططة قبل بلاطة L01', onAr: 'بلاطة وكمرات منسوب L01 التي تقوم عليها', onShortAr: 'بلاطة وكمرات منسوب L01' },
  { x: 'RF/COL', y: ['2ND/BEAM', '2ND/SLAB', '2ND/HRD'], fl: 'RF', title: 'Columns from L02 to the roof are planned before the L02 slab', on: 'the L02 slab and beams they stand on', be: 'are',
    titleAr: 'الأعمدة من L02 إلى السطح مخططة قبل بلاطة L02', onAr: 'بلاطة وكمرات منسوب L02 التي تقوم عليها', onShortAr: 'بلاطة وكمرات منسوب L02' },
  { x: 'RF/PARL2', y: ['2ND/BEAM', '2ND/SLAB', '2ND/HRD'], fl: 'RF', title: 'The L02 parapet is planned before the L02 slab', on: 'the L02 slab and beams it stands on', be: 'are',
    titleAr: 'دروة منسوب L02 مخططة قبل بلاطة L02', onAr: 'بلاطة وكمرات منسوب L02 التي تقوم عليها', onShortAr: 'بلاطة وكمرات منسوب L02' },
  { x: 'RF/LIFT', y: ['RF/BEAM', 'RF/SLAB', 'RF/HRD'], fl: 'RF', title: 'Lift walls above the roof are planned before the roof slab', on: 'the roof slab they stand on', be: 'is',
    titleAr: 'جدران المصعد فوق السطح مخططة قبل بلاطة السطح', onAr: 'بلاطة السطح التي تقوم عليها', onShortAr: 'بلاطة السطح' },
  { x: 'RF/PAR', y: ['RF/BEAM', 'RF/SLAB', 'RF/HRD'], fl: 'RF', title: 'The roof parapet is planned before the roof slab', on: 'the roof slab it stands on', be: 'is',
    titleAr: 'دروة السطح مخططة قبل بلاطة السطح', onAr: 'بلاطة السطح التي تقوم عليها', onShortAr: 'بلاطة السطح' },
  { x: 'GF/BEAM', y: ['GF/COL', 'B1/COL', 'B1/WALL'], fl: 'GF', title: 'L00 beams are planned before the columns under them', on: 'the columns and walls from B00 they sit on', be: 'are',
    titleAr: 'كمرات منسوب L00 مخططة قبل الأعمدة التي تحتها', onAr: 'الأعمدة والجدران من B00 التي ترتكز عليها', onShortAr: 'الأعمدة والجدران من B00' },
  { x: '1ST/UB', y: ['1ST/COL'], fl: '1ST', title: 'Beams and slab between L00 and L01 are planned before the columns under them', on: 'the columns from L00 they sit on', be: 'are',
    titleAr: 'الكمرات والبلاطة بين L00 و L01 مخططة قبل الأعمدة التي تحتها', onAr: 'الأعمدة من L00 التي ترتكز عليها', onShortAr: 'الأعمدة من L00' },
  { x: '1ST/BEAM', y: ['1ST/COL'], fl: '1ST', title: 'L01 beams are planned before the columns under them', on: 'the columns from L00 they sit on', be: 'are',
    titleAr: 'كمرات منسوب L01 مخططة قبل الأعمدة التي تحتها', onAr: 'الأعمدة من L00 التي ترتكز عليها', onShortAr: 'الأعمدة من L00' },
  { x: '2ND/BEAM', y: ['2ND/COL'], fl: '2ND', title: 'L02 beams are planned before the columns under them', on: 'the columns from L01 they sit on', be: 'are',
    titleAr: 'كمرات منسوب L02 مخططة قبل الأعمدة التي تحتها', onAr: 'الأعمدة من L01 التي ترتكز عليها', onShortAr: 'الأعمدة من L01' },
  { x: 'RF/BEAM', y: ['RF/COL'], fl: 'RF', title: 'Roof beams are planned before the columns under them', on: 'the columns from L02 they sit on', be: 'are',
    titleAr: 'كمرات السطح مخططة قبل الأعمدة التي تحتها', onAr: 'الأعمدة من L02 التي ترتكز عليها', onShortAr: 'الأعمدة من L02' },
];

/* ---------- Stages ---------- */
const STAGES = {
  form: { label: 'Formwork', ar: 'الشدات', order: 1, color: '--form' },
  block: { label: 'Siporex blocks', ar: 'بلوك سيبوركس', order: 2, color: '--form' },
  blockwork: { label: 'Blockwork', ar: 'أعمال البلوك', order: 2, color: '--form' },
  wp: { label: 'Waterproofing', ar: 'العزل المائي', order: 2, color: '--form' },
  rebar: { label: 'Steel fixing', ar: 'تركيب الحديد', order: 3, color: '--rebar' },
  cast: { label: 'Concrete casting', ar: 'صب الخرسانة', order: 4, color: '--cast' },
  strip: { label: 'Formwork removal', ar: 'فك الشدات', order: 5, color: '--built' },
};
const sLabel = k => L(STAGES[k].label, STAGES[k].ar);
const sLow = k => AR() ? STAGES[k].ar : STAGES[k].label.toLowerCase();
// Arabic names for the programme's activities, which are written in English. Unknown names stay in English.
const ACT_AR_FIXED = [
  [/^excavation work/i, 'أعمال الحفر'], [/^soil treatment/i, 'معالجة التربة ضد النمل الأبيض'], [/^backfilling/i, 'أعمال الردم'],
  [/polythene sheet/i, 'فرش نايلون بولي إيثيلين 250 ميكرون تحت الأساسات والميدات والبلاطة الأرضية'],
  [/waterproofing membrane of basement/i, 'غشاء عزل مائي بطبقتين للقبو'], [/waterproofing membrane of water tank/i, 'غشاء عزل مائي بطبقتين لخزانات المياه'],
  [/waterproofing membrane of manhole/i, 'غشاء عزل مائي بطبقتين للوجه الخارجي لجدران غرفة التفتيش وأحواض الزراعة'],
  [/protection board over vertical/i, 'لوح حماية 6 مم فوق أسطح العزل الرأسية'], [/waterstop for basement/i, 'مانع تسرب PVC لجدران القبو'],
  [/waterstop for water tank/i, 'مانع تسرب PVC لجدران خزان المياه'], [/epoxy painting/i, 'دهان إيبوكسي آمن لمياه الشرب للأسطح الداخلية للخزانات'],
  [/^casting concrete 50mm protection screed/i, 'صب طبقة حماية 50 مم فوق غشاء العزل المائي'],
  [/^block work .* for foundation/i, 'بلوك 200 مم مع العزل ولوح الحماية للأساسات'], [/^block work .* for walls/i, 'بلوك 200 مم مع العزل ولوح الحماية للجدران'],
  [/^reinforced concrete for stairs/i, 'خرسانة مسلحة للدرج'], [/siporex blocks for hordi/i, 'تركيب بلوك سيبوركس 250 مم لبلاطة الهوردي'],
];
const ACT_AR_STAGE = [[/^carpent[e]?ry work for /i, 'شدات '], [/^steel fixing for /i, 'تركيب حديد '], [/^casting concrete for /i, 'صب خرسانة '], [/^removal of carpentry work of /i, 'فك شدات ']];
const ACT_AR_OBJ = [
  [/^100mm thick under foundation/i, 'خرسانة النظافة 100 مم تحت الأساسات والميدات وخزان المياه'], [/^columns & walls$/i, 'الأعمدة والجدران'], [/^columns$/i, 'الأعمدة'],
  [/^ramp beams$/i, 'كمرات المنحدر'], [/^beams$/i, 'الكمرات'], [/^walls$/i, 'الجدران'], [/^ramp slab$/i, 'بلاطة المنحدر'], [/^ramp$/i, 'المنحدر'],
  [/^slabs with different thickness/i, 'البلاطات بسماكات وأنواع مختلفة'], [/^hordi slab 320/i, 'بلاطة الهوردي 320 مم'], [/^parapet$/i, 'الدروة'],
  [/^foundation of water tank/i, 'لبشة خزان المياه وغرف المضخات'], [/^foundation$/i, 'الأساسات (اللبشة)'], [/^grade beams$/i, 'الميدات'], [/^slab on grade$/i, 'البلاطة الأرضية'],
  [/^concrete walls of water tank/i, 'جدران خزان المياه وغرف المضخات'], [/^tank slabs of water tank/i, 'بلاطات خزان المياه وغرف المضخات'],
  [/^slab manhole$/i, 'غرفة التفتيش'], [/^manhole$/i, 'غرفة التفتيش'],
];
const actArCache = new Map();
function actNameAr(name) {
  if (actArCache.has(name)) return actArCache.get(name);
  const n = String(name).replace(/\s+/g, ' ').replace(/\.$/, '').trim(); let out = null;
  for (const [re, ar] of ACT_AR_FIXED) if (re.test(n)) { out = ar; break; }
  if (!out) for (const [re, pre] of ACT_AR_STAGE) {
    const m = re.exec(n); if (!m) continue;
    const obj = n.slice(m[0].length).trim(); const hit = ACT_AR_OBJ.find(([r]) => r.test(obj));
    if (hit) out = pre + hit[1];
    break;
  }
  actArCache.set(name, out); return out;
}
const aName = a => AR() ? (actNameAr(a.name) || a.name) : a.name;
function stageOf(name) {
  const n = name.toLowerCase();
  if (n.startsWith('removal')) return 'strip';
  if (n.includes('siporex')) return 'block';
  if (n.includes('carpent')) return 'form';
  if (n.startsWith('steel fixing')) return 'rebar';
  if (n.startsWith('casting') || n.startsWith('reinforced concrete')) return 'cast';
  if (n.includes('block work')) return 'blockwork';
  return 'wp';
}
const NOT_CONCRETE = /SIPOREX|BLOCK|WATER ?PROOF|MEMBRANE|COVER|LEAN CONCRETE/i;

/* ---------- Dates ---------- */
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseDash(s) { // "19-Nov-26" or "07-Jun-2026"
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/.exec(String(s || '').trim());
  if (!m) return null;
  const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
  return Date.UTC(y, MON[m[2].toLowerCase()], +m[1]);
}
function parseIso(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
// Activity dates in the programme: "2026-11-21 00:00:00", or (from the 26 Nov 2026 update) "21-Nov-26 A" for dates that
// already happened, as Primavera P6 writes them. A trailing A (actual) or * (constraint) is dropped.
function parseActDate(s) { const t = parseIso(s); return t != null ? t : parseDash(String(s || '').trim().replace(/\s*[A*]$/i, '')); }
const fmtD = (t, y) => t == null || !isFinite(t) ? '—' : new Date(t).toLocaleDateString(LOC(), { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const fmtDW = t => new Date(t).toLocaleDateString(LOC(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function fmtRange(a, b, y) {
  if (a == null) return '—';
  if (b == null || a === b) return fmtD(a, y);
  const x = new Date(a), z = new Date(b);
  if (x.getUTCMonth() === z.getUTCMonth() && x.getUTCFullYear() === z.getUTCFullYear()) return `${x.getUTCDate()}–${fmtD(b, y)}`;
  return `${fmtD(a)} – ${fmtD(b, y)}`;
}
const fmtTime = t => new Date(t).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
const pct = v => (v == null || isNaN(v)) ? '—' : (Math.round(v * 10) / 10) + '%';
const fmtM3 = v => (v >= 100 ? Math.round(v) : (Math.round(v * 10) / 10)).toLocaleString('en-GB') + L(' m³', ' م³');
const fmtFloat = v => { const n = +v; if (isNaN(n)) return String(v); const t = `${n < 0 ? '−' : ''}${Math.abs(n)}`; return AR() ? `\u2066${t}\u2069 يوم` : `${t} d`; }; // Arabic: keep the minus on the left of the number
function localToday() { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
const cleanName = s => String(s || '').replace(/(\d)[\u0622\u00c2]\u00a0/g, '$1 ').replace(/\s+/g, ' ').trim().replace(/\.$/, ''); // the plan's export writes a non-breaking space as an extra letter

/* ---------- State ---------- */
const S = {
  mode: 'status', floor: 'ALL', only: false, ghost: true, wp: false, win: 'three', useSite: true,
  focus: null, focusLabel: '', focusAct: null, focusItem: null, focusSite: null, focusCheck: null, hl: null,
  sel: -1, legendFilter: null, t: null, playing: false, weekFocus: true, delayFocus: false, changeFocus: false, sleeveFocus: false, svSoon: false, selSleeve: -1, pins: null, pinMap: null,
  ptab: 'sum',
  mepOff: new Set(), strSee: false, cSlvOff: false, cSlvN: 0, mepSel: -1, mepCol: null, mepSys: null, mepPct: null, mepErr: null, // coordination
  rtOff: new Set(), whOff: new Set(), // v19: Rebar tracking layers (s, c) and states switched off; Site warehouse layers switched off
};
let DATA = null;      // programme data, see prepData
let SITE = [];        // site updates from the file
let SITEINFO = { problems: [], file: null, modified: null, text: '' };
let DRAFTS = [];      // site updates typed into this page, not yet in the file
let DOCS = { docs: [], problems: [], file: null, text: '' }; // documents.csv: WIR, MIR, photos, links
let CHECKS = [];      // programme checks
let M = null;         // model
let three = null;
let SLV = { list: [], info: null, marks: [], problems: [], file: null, text: '', status: [], shown: [] }; // MEP sleeves: sleeves.json from the model, sleeves.csv from site

/* ---------- Data loading ---------- */
function extractBundle(html) {
  const a = html.indexOf('/*__DATA_START__*/'), b = html.indexOf('/*__DATA_END__*/');
  if (a < 0 || b < 0) throw new Error('Programme data markers not found');
  return JSON.parse(html.slice(a + '/*__DATA_START__*/'.length, b));
}
async function fetchWithTimeout(url, ms, cache = 'no-store') {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { cache, signal: ctl.signal }); } finally { clearTimeout(tm); }
}
// Is this programme data usable? Returns null when it is, or a short reason when it is not.
function checkBundle(D) {
  if (!D || !Array.isArray(D.activities)) return L('it has no list of activities', 'لا تحتوي على قائمة أنشطة');
  if (D.activities.length < 20) return L(`it lists only ${D.activities.length} activities`, `تحتوي على ${D.activities.length} نشاطاً فقط`);
  const wk = Array.isArray(D.weeks) && D.dataDateIndex != null ? D.weeks[D.dataDateIndex] : null;
  if (parseDash((D.meta || {}).dataDate) == null && parseDash(wk) == null) return L('its data date cannot be read', 'تعذّرت قراءة تاريخ بياناتها');
  const ids = new Set(D.activities.map(a => a && a.id));
  const want = uniq(Object.values(WORK).flatMap(w => w.acts));
  const found = want.filter(id => ids.has(id)).length;
  if (found < want.length / 2) return L(`only ${found} of the ${want.length} activities the 5D uses are in it`, `فيها ${found} فقط من ${want.length} نشاطاً يستخدمها النموذج`);
  return null;
}
// Reads the plan dashboard. Returns { D, source } or { fail: 'unreachable' | 'format', why, source }.
async function loadLive() {
  let r, text;
  try { r = await fetchWithTimeout(DASHBOARD_PAGE, 15000, 'no-cache'); if (!r.ok) return { fail: 'unreachable' }; text = await r.text(); } catch (e) { return { fail: 'unreachable' }; }
  const source = DASHBOARD_PAGE;
  let D = null, why;
  try { D = extractBundle(text); why = checkBundle(D); }
  catch (e) {
    // a page that is not the dashboard at all (for example a "not found" page) counts as not reached
    if (!/FUR\.M\.C\.|furaih|__DATA_START__/i.test(text)) return { fail: 'unreachable' };
    why = /markers/.test(e.message) ? L('the data block is missing from the page', 'كتلة البيانات غير موجودة في الصفحة') : L('the data block could not be read', 'تعذّرت قراءة كتلة البيانات');
  }
  return why ? { fail: 'format', why, source } : { D, source };
}
// The last good copy is kept slim: only what the 5D reads.
function slimBundle(D) {
  const sc = D.scurve || {};
  return {
    meta: D.meta, weeks: D.weeks, dataDateIndex: D.dataDateIndex,
    scurve: { cumPlan: sc.cumPlan, cumAct: sc.cumAct }, packages: { Overall: (D.packages || {}).Overall },
    activities: D.activities.filter(a => a && a.id).map(({ id, name, plan, act, start, finish, float, cost }) => ({ id, name, plan, act, start, finish, float, cost })),
  };
}
function saveLastGood(D, source) {
  try {
    const old = readLastGood(); // a new week: keep the one before for "Last week"
    if (old && bundleDate(old.D) < bundleDate(D)) localStorage.setItem(PREV_KEY, JSON.stringify({ D: old.D, source: 'kept on this device' }));
    localStorage.setItem(LAST_GOOD_KEY, JSON.stringify({ savedAt: Date.now(), source, D: slimBundle(D) }));
  } catch (e) { /* storage full or blocked */ }
}
function readLastGood() {
  try { const j = JSON.parse(localStorage.getItem(LAST_GOOD_KEY) || 'null'); return j && j.D && !checkBundle(j.D) ? j : null; } catch (e) { return null; }
}
const bundleDate = D => parseDash((D.meta || {}).dataDate) ?? parseDash((D.weeks || [])[D.dataDateIndex]) ?? 0;
// Live is expected on the GitHub Pages link (add ?expectLive=1 to test the fallback elsewhere).
const liveExpected = () => /\.(github\.io|pages\.dev)$/i.test(location.hostname) || new URLSearchParams(location.search).has('expectLive');
/* Last week: the dashboard as it was one weekly update earlier, to show what was done since. Taken from this device's
   own copy or the copies saved with the 5D when one of them is a week older, else the dashboard's history on GitHub
   (each weekly publish is a commit), else the newest older copy there is. */
let PREV = null;
function prevOf(D, source) {
  const acts = new Map(), fin = new Map();
  for (const a of D.activities) {
    if (!a || !a.id) continue;
    acts.set(a.id, Math.max(0, Math.min(100, +a.act || 0)));
    const s = parseActDate(a.start), f = parseActDate(a.finish);
    fin.set(a.id, s != null && f != null ? Math.max(s, f) : f ?? s);
  }
  const sc = D.scurve || {}, di = D.dataDateIndex, meta = D.meta || {}, at = (arr, i) => arr && i != null && arr[i] != null ? +arr[i] : null;
  const ov = D.packages?.Overall, odd = ov?.act != null && D.weeks && di != null && bundleDate(D) > parseDash(D.weeks[di]); // data date between weekly points
  return { dataDate: bundleDate(D), acts, fin, source, actCum: odd ? +ov.act : at(sc.cumAct, di) ?? ov?.act ?? null, planCum: odd ? +ov.plan : at(sc.cumPlan, di) ?? ov?.plan ?? null,
    finish: parseDash(meta.forecastFinish) ?? parseIso(meta.forecastFinishISO) };
}
async function prevFromGitHub(cur) {
  const r = await fetchWithTimeout(`https://api.github.com/repos/${DASH_REPO}/commits?path=furah.html&per_page=30`, 8000, 'default');
  if (!r.ok) return null;
  let tries = 0;
  for (const c of await r.json()) {
    const m = /data date (\d{1,2}-[A-Za-z]{3}-\d{2,4})/i.exec(c?.commit?.message || '');
    const md = m ? parseDash(m[1]) : null;
    if (md != null && md >= cur) continue; // the same week or later
    if (++tries > 4) break;
    try {
      const raw = await fetchWithTimeout(`https://raw.githubusercontent.com/${DASH_REPO}/${c.sha}/furah.html`, 20000, 'default');
      if (!raw.ok) continue;
      const D = extractBundle(await raw.text());
      if (!checkBundle(D) && bundleDate(D) < cur) return { D, source: 'the dashboard history on GitHub' };
    } catch (e) { /* try an older one */ }
  }
  return null;
}
async function loadPrev() {
  const cur = DATA.dataDate;
  if (PREV && PREV.forDate === cur) return PREV;
  const keep = (D, source) => (PREV = { ...prevOf(D, source), forDate: cur });
  const older = []; // every copy at hand that is older than the data shown, newest first
  try { const j = JSON.parse(localStorage.getItem(PREV_KEY) || 'null'); if (j && j.D) older.push({ D: j.D, source: j.source || 'kept on this device' }); } catch (e) { /* storage blocked */ }
  const lg = readLastGood(); if (lg) older.push({ D: lg.D, source: 'kept on this device' });
  for (const f of [SNAPSHOT_FILE, PREV_FILE]) {
    try { const r = await fetch(f, { cache: 'no-store' }); if (r.ok) older.push({ D: await r.json(), source: 'the copy saved with the 5D' }); } catch (e) { /* none */ }
  }
  const ok = older.filter(o => !checkBundle(o.D) && bundleDate(o.D) < cur).sort((a, b) => bundleDate(b.D) - bundleDate(a.D));
  if (ok.length && cur - bundleDate(ok[0].D) <= 7 * DAY) return keep(ok[0].D, ok[0].source);
  try {
    const g = await prevFromGitHub(cur);
    if (g) { try { localStorage.setItem(PREV_KEY, JSON.stringify({ D: slimBundle(g.D), source: g.source })); } catch (e) { /* storage full */ } return keep(g.D, g.source); }
  } catch (e) { /* GitHub not reachable from here */ }
  if (ok.length) return keep(ok[0].D, ok[0].source);
  return (PREV = { none: true, forDate: cur });
}
/* Site updates file. CSV first (easy to edit in GitHub or Excel), the older JSON as a fallback. */
function parseCsv(text) {
  text = String(text || '').replace(/^﻿/, '');
  const head = text.split(/\r?\n/, 1)[0] || '';
  const cnt = ch => head.split(ch).length - 1;
  const delim = cnt(';') > cnt(',') ? ';' : cnt('\t') > cnt(',') ? '\t' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.map((r, i) => Object.assign(r, { line: i + 1 })).filter(r => r.some(x => x.trim() !== ''));
}
function parseAnyDate(s) {
  s = String(s || '').trim();
  let t = parseIso(s); if (t != null) return t;
  let m = /^(\d{1,2})[\s\-\/]+([A-Za-z]{3})[A-Za-z]*\.?[\s\-\/,]+(\d{2,4})$/.exec(s);
  if (m && MON[m[2].toLowerCase()] != null) return Date.UTC(+m[3] < 100 ? 2000 + +m[3] : +m[3], MON[m[2].toLowerCase()], +m[1]);
  m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s); // day first, as written in Saudi Arabia
  if (m) {
    let d = +m[1], mo = +m[2]; const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) return Date.UTC(y, mo - 1, d);
  }
  return null;
}
function parsePct(s) {
  const v = String(s ?? '').trim().toLowerCase().replace(/\s*%$/, '');
  if (/^(done|complete|completed|finished|cast|yes)$/.test(v)) return 100;
  if (/^(not started|none|no)$/.test(v)) return 0;
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  const n = +v; return n >= 0 && n <= 100 ? n : null;
}
function actKey(s) { // "SP.GF.6", "GF.06", "FUR.M.C.SP.GF.06" -> "FUR.M.C.SP.GF.06"
  let k = String(s || '').trim().toUpperCase().replace(/\s+/g, '').replace(/\.(\d)$/, '.0$1');
  if (!k) return null;
  if (k.startsWith('FUR.')) return k;
  if (/^(SP|SB)\./.test(k)) return 'FUR.M.C.' + k;
  if (/^(B1|GF|1ST|2ND|RF)\.\d+$/.test(k)) return 'FUR.M.C.SP.' + k;
  if (/^(CW|THE)\.\d+$/.test(k)) return 'FUR.M.C.SB.' + k;
  return 'FUR.M.C.' + k;
}
const isoDay = t => new Date(t).toISOString().slice(0, 10);
function groupSite(rows) { // one update per date, person and note
  const groups = new Map();
  for (const r of rows) {
    const key = r.t + '|' + r.by + '|' + r.note;
    if (!groups.has(key)) groups.set(key, { t: r.t, date: isoDay(r.t), by: r.by, note: r.note, progress: {}, lineOf: {}, draft: !!r.draft });
    const g = groups.get(key); g.progress[r.id] = r.v; g.lineOf[r.id] = r.line;
  }
  return [...groups.values()].sort((a, b) => a.t - b.t);
}
function siteFromCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { updates: [], problems: [] };
  const H = rows[0].map(h => h.trim().toLowerCase());
  const col = (...names) => H.findIndex(h => names.some(n => h === n || h.startsWith(n)));
  const ci = { date: col('date', 'day'), act: col('activity', 'id', 'code'), pct: col('percent', '%', 'progress', 'actual', 'status', 'done'), by: col('by', 'who', 'reported'), note: col('note', 'comment', 'remark', 'description') };
  if (ci.date < 0 || ci.act < 0 || ci.pct < 0) throw new Error(L('its first line must name the columns: date, activity, percent, by, note', 'يجب أن يحمل سطره الأول أسماء الأعمدة: date, activity, percent, by, note'));
  const problems = [], out = [];
  for (const r of rows.slice(1)) {
    const get = k => ci[k] >= 0 ? String(r[ci[k]] ?? '').trim() : '';
    if (get('date').startsWith('#')) continue; // a comment line
    const t = parseAnyDate(get('date')), id = actKey(get('act')), v = parsePct(get('pct'));
    if (t == null) { problems.push(L(`Line ${r.line}: "${get('date')}" is not a date. Write it like 2026-11-25 or 25/11/2026.`, `السطر ${r.line}: "${get('date')}" ليس تاريخاً. اكتبه هكذا 2026-11-25 أو 25/11/2026.`)); continue; }
    if (!id) { problems.push(L(`Line ${r.line}: the activity is empty.`, `السطر ${r.line}: النشاط فارغ.`)); continue; }
    if (v == null) { problems.push(L(`Line ${r.line}: "${get('pct')}" is not a percent from 0 to 100.`, `السطر ${r.line}: "${get('pct')}" ليس نسبة من 0 إلى 100.`)); continue; }
    out.push({ t, id, v, by: get('by'), note: get('note'), line: r.line });
  }
  return { updates: groupSite(out), problems };
}
function siteFromJson(text) {
  const j = JSON.parse(text); const out = []; const problems = [];
  (Array.isArray(j.updates) ? j.updates : []).forEach((u, i) => {
    const t = parseAnyDate(u && u.date);
    if (t == null || !u.progress || typeof u.progress !== 'object') { problems.push(L(`Entry ${i + 1}: needs a date and a progress list.`, `المدخل ${i + 1}: يحتاج تاريخاً وقائمة إنجاز.`)); return; }
    for (const [k, val] of Object.entries(u.progress)) {
      const v = parsePct(val); if (v == null) { problems.push(L(`Entry ${i + 1}: "${val}" is not a percent from 0 to 100.`, `المدخل ${i + 1}: "${val}" ليس نسبة من 0 إلى 100.`)); continue; }
      out.push({ t, id: actKey(k), v, by: u.by || '', note: u.note || '', line: i + 1 });
    }
  });
  return { updates: groupSite(out), problems };
}
async function loadSiteFile() {
  for (const f of SITE_FILES) {
    let r;
    try { r = await fetchWithTimeout(f + '?t=' + Date.now(), 6000); } catch (e) { continue; }
    if (!r.ok) continue;
    const text = await r.text(); const file = f.replace('./', '');
    const modified = Date.parse(r.headers.get('last-modified') || '') || null;
    try { return { ...(f.endsWith('.csv') ? siteFromCsv(text) : siteFromJson(text)), file, modified, text }; }
    catch (e) { return { updates: [], problems: [L(`The file could not be read: ${e.message}.`, `تعذّرت قراءة الملف: ${e.message}.`)], file, modified, text }; }
  }
  return { updates: [], problems: [], file: null, modified: null, text: '' };
}
/* Documents file: WIR, MIR, photos and other links for activities (documents.csv next to the page).
   Columns: date, activity, type, ref, status, link, note. Lines starting with # are ignored. */
const DOC_STATUS = { A: 'Approved', B: 'Approved as noted', C: 'Revise and resubmit', D: 'Rejected' };
const DOC_STATUS_AR = { A: 'معتمد', B: 'معتمد مع ملاحظات', C: 'يُعدَّل ويُعاد تقديمه', D: 'مرفوض' };
const DOC_TYPE_AR = { document: 'مستند', photo: 'صورة', photos: 'صور', drawing: 'مخطط', report: 'تقرير', video: 'فيديو', letter: 'خطاب', test: 'اختبار' };
const docType = t => AR() ? (DOC_TYPE_AR[String(t).toLowerCase()] || t) : t;
function docsFromCsv(text) {
  const rows = parseCsv(text).filter(r => !String(r[0] ?? '').trim().startsWith('#'));
  if (!rows.length) return { docs: [], problems: [] };
  const H = rows[0].map(h => h.trim().toLowerCase());
  const col = (...names) => H.findIndex(h => names.some(n => h === n || h.startsWith(n)));
  const ci = { date: col('date', 'day'), act: col('activity', 'id', 'code'), type: col('type', 'kind', 'doc'), ref: col('ref', 'number', 'no.', 'doc no'), status: col('status', 'result', 'code '), link: col('link', 'url', 'sharepoint', 'file'), note: col('note', 'title', 'description', 'comment') };
  if (ci.act < 0 || ci.link < 0) throw new Error(L('its first line must name the columns: date, activity, type, ref, status, link, note', 'يجب أن يحمل سطره الأول أسماء الأعمدة: date, activity, type, ref, status, link, note'));
  const problems = [], docs = [];
  for (const r of rows.slice(1)) {
    const get = k => ci[k] >= 0 ? String(r[ci[k]] ?? '').trim() : '';
    const ids = get('act').split(/[\s;+&]+/).map(actKey).filter(Boolean);
    const link = get('link'), t = get('date') ? parseAnyDate(get('date')) : null;
    if (!ids.length) { problems.push(L(`Line ${r.line}: the activity is empty.`, `السطر ${r.line}: النشاط فارغ.`)); continue; }
    if (link && !/^https?:\/\//i.test(link)) { problems.push(L(`Line ${r.line}: the link must start with https://`, `السطر ${r.line}: يجب أن يبدأ الرابط بـ https://`)); continue; }
    if (get('date') && t == null) problems.push(L(`Line ${r.line}: "${get('date')}" is not a date, so it is shown without one.`, `السطر ${r.line}: "${get('date')}" ليس تاريخاً، لذا يُعرض بدون تاريخ.`));
    const st = get('status'); const code = st.toUpperCase();
    docs.push({ t, ids, type: get('type') || 'Document', ref: get('ref'), status: DOC_STATUS[code] ? `${code} · ${L(DOC_STATUS[code], DOC_STATUS_AR[code])}` : st, code: DOC_STATUS[code] ? code : '', link, note: get('note'), line: r.line });
  }
  return { docs, problems };
}
async function loadDocsFile() {
  let r;
  try { r = await fetchWithTimeout('./documents.csv?t=' + Date.now(), 6000); } catch (e) { return { docs: [], problems: [], file: null, text: '' }; }
  if (!r.ok) return { docs: [], problems: [], file: null, text: '' };
  const text = await r.text();
  try { return { ...docsFromCsv(text), file: 'documents.csv', text }; }
  catch (e) { return { docs: [], problems: [L(`The file could not be read: ${e.message}.`, `تعذّرت قراءة الملف: ${e.message}.`)], file: 'documents.csv', text }; }
}
const docsFor = ids => DOCS.docs.filter(d => d.ids.some(id => ids.includes(id))).sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
/* MEP sleeves (builder work). sleeves.json lists the round sleeves read from the structural Revit model; sleeves.csv is
   the site register: date, sleeve, status, by, note. A line can name one sleeve (GF-07), a pour (GF/BEAM), a floor (GF)
   or all of them, and the last line for a sleeve wins. Without a line, a sleeve in a pour that is already cast counts as
   cast in, and the others are still to provide before their pour. */
const SLEEVE_WORDS = [
  ['provided', /^(provided|provide|fixed|installed|placed|in place|done|ok|yes|ready|تم|تمت|مركبة|مركّبة|مركب|مركّب)$/],
  ['pending', /^(pending|missing|not yet|not provided|no|open|to do|todo|بانتظار|معلقة|لم تركب|لم تُركّب)$/],
  ['notneeded', /^(not needed|not required|n\/a|na|none|cancelled|canceled|omitted|omit|deleted|غير مطلوبة|غير مطلوب|ملغاة|ملغى)$/],
];
function sleeveWord(s) { const v = String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); for (const [k, re] of SLEEVE_WORDS) if (re.test(v)) return k; return null; }
function sleeveTargets(s) { // "GF-07", "GF/BEAM", "GF" or "all" -> the sleeves it names
  const k = String(s || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!k) return null;
  const all = SLV.list.map((x, i) => i);
  if (k === 'ALL' || k === '*') return all;
  const m = /^(SB|B1|GF|1ST|2ND|RF)[-_.]?(\d{1,3})$/.exec(k);
  if (m) { const id = `${m[1]}-${two(+m[2])}`; const i = SLV.list.findIndex(x => x.id === id); return i < 0 ? null : [i]; }
  const pour = Object.keys(WORK).find(w => w.toUpperCase() === k);
  const xs = pour ? all.filter(i => SLV.list[i].pour === pour) : PKG[k] ? all.filter(i => SLV.list[i].pour.split('/')[0] === k) : [];
  return xs.length ? xs : null;
}
function sleevesFromCsv(text) {
  const rows = parseCsv(text).filter(r => !String(r[0] ?? '').trim().startsWith('#'));
  if (!rows.length) return { marks: [], problems: [] };
  const H = rows[0].map(h => h.trim().toLowerCase());
  const col = (...names) => H.findIndex(h => names.some(n => h === n || h.startsWith(n)));
  const ci = { date: col('date', 'day'), sl: col('sleeve', 'tag', 'pour', 'where', 'id'), st: col('status', 'state'), by: col('by', 'who', 'checked'), note: col('note', 'comment', 'remark') };
  if (ci.sl < 0 || ci.st < 0) throw new Error(L('its first line must name the columns: date, sleeve, status, by, note', 'يجب أن يحمل سطره الأول أسماء الأعمدة: date, sleeve, status, by, note'));
  const problems = [], marks = [];
  for (const r of rows.slice(1)) {
    const get = k => ci[k] >= 0 ? String(r[ci[k]] ?? '').trim() : '';
    const st = sleeveWord(get('st')), t = get('date') ? parseAnyDate(get('date')) : null;
    if (!get('sl')) { problems.push(L(`Line ${r.line}: the sleeve is empty.`, `السطر ${r.line}: خانة الجلبة فارغة.`)); continue; }
    if (!st) { problems.push(L(`Line ${r.line}: "${get('st')}" is not a status. Write provided, pending or not needed.`, `السطر ${r.line}: "${get('st')}" ليست حالة. اكتب provided أو pending أو not needed.`)); continue; }
    const bad = [], idx = [];
    for (const part of get('sl').split(/[\s;+&]+/).filter(Boolean)) { const xs = sleeveTargets(part); if (xs) idx.push(...xs); else bad.push(part); }
    if (bad.length) problems.push(L(`Line ${r.line}: ${bad.join(', ')} is not a sleeve, pour or floor in the 5D.`, `السطر ${r.line}: ${bad.join('، ')} ليست جلبة أو صبة أو دوراً في النموذج.`));
    if (get('date') && t == null) problems.push(L(`Line ${r.line}: "${get('date')}" is not a date, so the line counts in file order.`, `السطر ${r.line}: "${get('date')}" ليس تاريخاً، لذا يُحتسب السطر حسب ترتيبه في الملف.`));
    if (idx.length) marks.push({ t, idx: uniq(idx), status: st, by: get('by'), note: get('note'), line: r.line });
  }
  return { marks, problems };
}
async function loadSleeves() {
  let j = null;
  try { const r = await fetchWithTimeout('./sleeves.json', 15000); if (r.ok) j = await r.json(); } catch (e) { /* no sleeves file */ }
  const list = Array.isArray(j?.sleeves) ? j.sleeves : [];
  return { list, info: j ? { source: j.source, exported: j.exported, rect: +j.rectNotIncluded || 0 } : null };
}
async function loadSleeveReg() {
  let r;
  try { r = await fetchWithTimeout('./sleeves.csv?t=' + Date.now(), 6000); } catch (e) { return { file: null, text: '' }; }
  return r.ok ? { file: 'sleeves.csv', text: await r.text() } : { file: null, text: '' };
}
function parseSleeveReg() { // after the sleeves are known: a line names them
  if (!SLV.file) { SLV.marks = []; SLV.problems = []; return; }
  try { Object.assign(SLV, sleevesFromCsv(SLV.text)); }
  catch (e) { SLV.marks = []; SLV.problems = [L(`The file could not be read: ${e.message}.`, `تعذّرت قراءة الملف: ${e.message}.`)]; }
}
// Entries outside the work breakdown (FUR.M) that carry no cost are the planner's own records, not work: they are left out.
// Progress, cost and totals do not count them.
const isRecord = a => !/^FUR\.M\./.test(a.id) && !(+a.cost > 0);
function prepData(D, live, source) {
  const acts = new Map();
  for (const a of D.activities || []) {
    if (!a || !a.id || isRecord(a)) continue;
    const rs = parseActDate(a.start), rf = parseActDate(a.finish);
    let s = rs ?? rf, f = rf ?? rs;
    const reversed = rs != null && rf != null && rf < rs;
    if (reversed) { s = rf; f = rs; }
    const act = Math.max(0, Math.min(100, +a.act || 0));
    acts.set(a.id, { id: a.id, short: a.id.replace('FUR.M.C.', ''), name: cleanName(a.name), plan: +a.plan || 0, dashAct: act, act,
      start: s, finish: f, rawStart: rs, rawFinish: rf, reversed, float: a.float, cost: +a.cost || 0, stage: stageOf(String(a.name || '')), site: null,
      ts: parseIso(a.tStart), tf: parseIso(a.tFinish) }); // ts, tf: the programme as issued (the plan to measure against)
  }
  const meta = D.meta || {};
  const wk = D.weeks && D.dataDateIndex != null ? D.weeks[D.dataDateIndex] : null;
  const dataDate = parseDash(meta.dataDate) ?? parseDash(wk) ?? localToday();
  const sc = D.scurve || {}; const di = D.dataDateIndex;
  const overall = (D.packages || {}).Overall || {};
  const num = v => v == null || v === '' || isNaN(+v) ? null : +v;
  const curve = { t: (D.weeks || []).map(parseDash), plan: (sc.cumPlan || []).map(num), act: (sc.cumAct || []).map(num), di };
  // v13: a data date between two weekly points (8 Dec 2026 is a Tuesday): the curve gets a point on that day, from the programme's own totals
  const wkT = parseDash(wk), odd = di != null && wkT != null && dataDate > wkT && num(overall.plan) != null && num(overall.act) != null;
  if (odd) { curve.t.splice(di + 1, 0, dataDate); curve.plan.splice(di + 1, 0, num(overall.plan)); curve.act.splice(di + 1, 0, num(overall.act)); curve.di = di + 1; }
  const kpi = {
    planCum: odd ? num(overall.plan) : sc.cumPlan && di != null ? sc.cumPlan[di] : overall.plan, actCum: odd ? num(overall.act) : sc.cumAct && di != null ? sc.cumAct[di] : overall.act,
    spi: overall.spi, finish: meta.forecastFinish, blFinish: meta.blFinish,
  };
  const all = [...acts.values()];
  const first = Math.min(...all.map(a => a.start).filter(x => x != null)); // the timeline opens on the first day of work
  const start = Math.max(parseIso(meta.blStartISO) ?? first, first);
  const end = Math.max(parseIso(meta.forecastFinishISO) ?? 0, ...all.map(a => a.finish).filter(x => x != null));
  const hash = meta.dataDate + ':' + (D.activities || []).map(a => [a.id, a.plan, a.act, a.start, a.finish].join('|')).join(';').length + ':' +
    (D.activities || []).reduce((s, a) => s + (+a.act || 0) * 7 + (+a.plan || 0) * 3 + (parseActDate(a.start) || 0) / 1e9, 0).toFixed(3);
  const fcFinish = parseDash(meta.forecastFinish) ?? parseIso(meta.forecastFinishISO), blFinish = parseDash(meta.blFinish) ?? parseIso(meta.blFinishISO);
  return { acts, meta, dataDate, kpi, start, end, live, source, hash, checked: Date.now(), project: meta.project || 'Al-Furaih Villa', origin: D._source || null, curve, fcFinish, blFinish };
}
async function loadData() {
  const live = await loadLive();
  if (live.D) { saveLastGood(live.D, live.source); return prepData(live.D, true, live.source); }
  return fallbackData(live);
}
// The dashboard could not be used: show the newer of the last good copy on this device and the copy saved with the 5D.
async function fallbackData(fail) {
  const lg = readLastGood();
  let snap = null;
  try { const r = await fetch(SNAPSHOT_FILE, { cache: 'no-store' }); if (r.ok) { const D = await r.json(); if (!checkBundle(D)) snap = D; } } catch (e) { /* no snapshot */ }
  let d;
  if (lg && (!snap || bundleDate(lg.D) >= bundleDate(snap))) { d = prepData(lg.D, false, 'lastGood'); d.savedAt = lg.savedAt; d.savedFrom = lg.source; }
  else if (snap) d = prepData(snap, false, 'snapshot');
  else throw new Error(fail.fail === 'format' ? L(`The plan dashboard was reached but its data could not be read (${fail.why}).`, `تم الوصول إلى لوحة متابعة الخطة لكن تعذّرت قراءة بياناتها (${fail.why}).`) : L('No plan dashboard data could be loaded.', 'تعذّر تحميل أي بيانات من لوحة متابعة الخطة.'));
  d.fail = liveExpected() || fail.fail === 'format' ? { ...fail, at: Date.now() } : null;
  return d;
}
// Site updates newer than the programme's data date replace the programme's actual %.
// Drafts (typed into this page, not yet in the file) count the same way, marked as drafts.
function applySite() {
  for (const a of DATA.acts.values()) { a.act = a.dashAct; a.site = null; }
  const today = localToday();
  const all = [...SITE, ...DRAFTS].sort((a, b) => a.t - b.t);
  DATA.siteFuture = all.filter(u => u.t > today); // a date after today is almost always a typing slip, so it is not used
  DATA.siteActive = all.filter(u => u.t > DATA.dataDate && u.t <= today);
  DATA.siteOld = all.filter(u => u.t <= DATA.dataDate);
  DATA.siteUsed = S.useSite ? DATA.siteActive : [];
  DATA.siteUnknown = [];
  for (const u of all) for (const k of Object.keys(u.progress)) if (!DATA.acts.has(k)) DATA.siteUnknown.push({ u, k });
  for (const u of DATA.siteUsed) for (const [k, v] of Object.entries(u.progress)) {
    const a = DATA.acts.get(k); if (!a) continue;
    a.act = Math.max(0, Math.min(100, v));
    a.site = { t: u.t, by: u.by, note: u.note, v: a.act, from: a.dashAct, draft: u.draft };
  }
  DATA.asOf = Math.max(DATA.dataDate, ...DATA.siteUsed.map(u => u.t));
}

// The 5D follows the programme's own dates: the site order (each floor's slab before its columns) was taken out on
// 3 Dec 2026, so the planner's programme is the one plan. PS and PF name the programme's dates where that matters.
const PS = a => a.start, PF = a => a.finish;

/* ---------- Progress logic ---------- */
const isStruct = a => /^FUR\.M\.C\.(SB|SP)\./.test(a.id);
function plannedAt(a, t) { // % complete at day t, spread evenly over the activity's dates
  if (a.start == null) return 0;
  const s = a.start, f = a.finish + DAY;
  if (t >= f) return 100; if (t < s) return 0;
  return Math.max(0, Math.min(100, (t - s) / (f - s) * 100));
}
function valueAt(a, t) { // timeline: the dates, but never below what had been reported by that day
  let v = plannedAt(a, t);
  if (t >= DATA.dataDate) v = Math.max(v, a.dashAct);
  if (a.site && t >= a.site.t) v = Math.max(v, a.site.v);
  return v;
}
function linked(w) { return w.acts.map(id => DATA.acts.get(id)).filter(Boolean); }
const DEFINING = ['cast', 'block', 'blockwork', 'wp']; // the stages after which a work item counts as built
function itemState(w, valueOf) {
  const acts = linked(w);
  if (!acts.length) return { s: 'nolink' };
  const vals = acts.map(a => ({ a, p: valueOf(a) }));
  const defining = vals.filter(v => DEFINING.includes(v.a.stage));
  const set = defining.length ? defining : vals;
  if (set.every(v => v.p >= 99.5)) return { s: 'built' };
  const started = vals.filter(v => v.p > 0);
  if (started.length) {
    started.sort((x, y) => STAGES[y.a.stage].order - STAGES[x.a.stage].order);
    const cur = started[0];
    const nextUp = vals.filter(v => v.p < 99.5 && STAGES[v.a.stage].order > STAGES[cur.a.stage].order).sort((x, y) => STAGES[x.a.stage].order - STAGES[y.a.stage].order)[0];
    return { s: 'prog', stage: cur.a.stage, p: cur.p, a: cur.a, done: cur.p >= 99.5, next: nextUp ? nextUp.a : null };
  }
  return { s: 'none' };
}
/* Work moving across a floor: inside each work item, an activity at p% has reached the first p% of the item's
   elements (by volume), in a sweep along the building's long side. Since v22 only the steel of Rebar tracking and the
   Site warehouse uses it; the colours of the other views change a whole work item at a time. */
function prepSweep() {
  const b = M.box, alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const o = w.els.map((n, j) => {
      const e = M.els[n], x = (e.min[0] + e.max[0]) / 2, z = (e.min[2] + e.max[2]) / 2;
      return { j, u: Math.round((alongX ? x : z) / 0.6), v: alongX ? z : x, m: Math.max(0, +e.v || 0) };
    }).sort((p, q) => p.u - q.u || p.v - q.v);
    const byVol = o.every(x => x.m > 0), tot = byVol ? sum(o, x => x.m) : o.length;
    let acc = 0; w.band = new Array(w.els.length);
    for (const x of o) { const m = byVol ? x.m : 1; w.band[x.j] = [acc / tot, (acc + m) / tot]; acc += m; }
  }
}
/* v22 (24 Dec 2026): work is cast at once, so a work item changes colour as a whole, never part of it. The plan
   gives one % for the item, not for each element.
   Site now goes by what is reported done: green once all of the item's casting is reported done. The blocks go with the
   hordi slab they are in. */
const castsOf = w => linked(w.key.endsWith('/BLK') ? WORK[w.key.replace('/BLK', '/HRD')] : w).filter(a => a.stage === 'cast');
function siteState(w) {
  const s = itemState(w, a => a.act), open = s.s === 'built' ? castsOf(w).find(a => a.act < 99.5) : null;
  return open ? { s: 'prog', stage: 'block', done: true, next: open } : s;
}
/* The 4D timeline goes by the plan's dates, never below what was reported by that day. An activity is under way from its
   first day and done from the day after its last. A deck (DECKS) is one pour: each part shows its own formwork, blocks and
   steel, waits, and is cast with the others by the deck's last casting activity. A part reported cast is shown cast. */
const deckCasts = d => uniq(d.items.flatMap(k => WORK[k].els.length ? castsOf(WORK[k]) : [])).filter(a => a.finish != null);
const lastCast = xs => xs.reduce((m, a) => a.finish > m.finish || a.finish === m.finish && a.start > m.start ? a : m);
function timeState(w, t) {
  const acts = linked(w); if (!acts.length) return { s: 'nolink' };
  const done = a => valueAt(a, t) >= 99.5, on = a => valueAt(a, t) > 0 || a.start != null && t >= a.start;
  const ord = a => STAGES[a.stage].order, before = a => ord(a) < STAGES.cast.order;
  const d = deckOf(w), casts = d ? deckCasts(d) : [];
  let pour = null, run = acts.filter(on);
  if (casts.length) {
    const told = a => t >= DATA.dataDate && a.dashAct >= 99.5 || !!a.site && t >= a.site.t && a.site.v >= 99.5, own = castsOf(w);
    if (casts.every(done) || own.length && own.every(told)) return { s: 'built' };
    pour = lastCast(casts);
    if (on(pour)) return { s: 'prog', stage: 'cast', a: pour };
    run = run.filter(before);
  } else {
    const def = acts.filter(a => DEFINING.includes(a.stage));
    if ((def.length ? def : acts).every(done)) return { s: 'built' };
    if (run.some(a => a.stage !== 'strip')) run = run.filter(a => a.stage !== 'strip'); // nothing comes out before it is cast
  }
  if (!run.length) return { s: 'none' };
  const a = run.reduce((m, x) => ord(x) > ord(m) ? x : m), full = done(a);
  const next = full ? acts.filter(x => !done(x) && ord(x) > ord(a) && (!pour || before(x))).sort((x, y) => ord(x) - ord(y))[0] || pour : null;
  return { s: 'prog', stage: a.stage, a, done: full, next };
}
const stKey = st => st.s === 'prog' ? (st.stage === 'rebar' ? 'rebar' : st.stage === 'cast' || st.stage === 'strip' ? 'cast' : 'form') : st.s;
function itemsOfAct(id) { return Object.values(WORK).filter(w => w.acts.includes(id)); }
function castM3(a) { return a.stage === 'cast' ? sum(itemsOfAct(a.id), w => w.m3) : 0; }
// The day the concrete goes in. An activity that carries the whole job in one line (reinforced concrete for stairs:
// formwork, steel and pour) is poured on its last day, not its first (v14).
const wholeJob = a => /^reinforced concrete/i.test(a.name);
const pourDay = a => wholeJob(a) ? a.finish : a.start;

/* ---------- 5D: cost (v12, 8 Dec 2026) ----------
   The cost of each structural activity is its budgeted cost in the programme (Nabhani, 8 Dec 2026: the programme cost
   is enough, no BOQ needed; since v16 the plan dashboard's cost). Cost is linked to groups, the work items (for example ground floor columns),
   and each group's cost is spread over its elements by volume, so a clicked element shows its share.
   Earned = cost x actual % (with site updates). Planned = cost x the % the programme as issued had planned by that day.
   Structural work only: substructure (SB) and superstructure (SP) activities. */
let ELCOST = null; // SAR per model element
const fmtNum = (v, long) => { // 1,234 / 245k / 1.32M
  if (v == null || isNaN(v)) return '—';
  const a = Math.abs(v);
  return long || a < 10000 ? Math.round(v).toLocaleString('en-GB') : a < 1e6 ? Math.round(v / 1000).toLocaleString('en-GB') + 'k' : (v / 1e6).toFixed(a < 1e7 ? 2 : 1) + 'M';
};
const fmtSAR = (v, long) => v == null || isNaN(v) ? '—' : L(`SAR ${fmtNum(v, long)}`, `${fmtNum(v, long)} ر.س`);
const T_SAR = () => L('SAR', 'ر.س');
// v13 (8 Dec 2026): the whole programme, SAR 1.97M as in the plan (Nabhani). The structure is on the model; the rest is listed beside it.
const costActs = () => [...DATA.acts.values()].filter(a => a.cost > 0);
const actPkg = a => { const m = /\.SP\.(B1|GF|1ST|2ND|RF)\./.exec(a.id); return m ? m[1] : /\.SB\./.test(a.id) ? 'SB' : null; };
const OTHER_WORK = [ // programme work that is not structure, by WBS
  { k: 'EN', re: /^FUR\.M\.E\./, name: 'Engineering: shop drawings', ar: 'الهندسة: المخططات التنفيذية' },
  { k: 'PR', re: /^FUR\.M\.P\./, name: 'Procurement', ar: 'المشتريات' },
  { k: 'GN', re: /^FUR\.M\.M\./, name: 'Site set-up and general requirements', ar: 'تجهيز الموقع والمتطلبات العامة' },
  { k: 'HO', re: /^FUR\.M\.C\.GE\./, name: 'Handover', ar: 'التسليم' },
  { k: 'OT', re: /./, name: 'Other programme work', ar: 'أعمال أخرى في البرنامج' },
];
function targetAt(a, t) { // % the programme as issued had planned by time t
  if (a.ts == null || a.tf == null) return a.plan;
  const s = a.ts, f = a.tf + DAY;
  if (t >= f) return 100; if (t < s) return 0;
  return (t - s) / (f - s) * 100;
}
// v16: the plan dashboard gives no issued dates per activity, only its S-curve, which is weighted by cost (checked
// 14 Dec 2026: at the data date it equals cost x plan % over all the activities). So the planned cost line follows it.
const issuedDates = () => [...DATA.acts.values()].some(a => a.ts != null && a.tf != null);
function curveAt(k, t) { // the S-curve's plan or actual % by time t; each weekly point is reached at the end of its day
  const c = DATA.curve, pts = c.t.map((x, i) => [x, c[k][i]]).filter(([x, v]) => x != null && v != null).map(([x, v]) => [x + DAY, v]);
  if (!pts.length) return null;
  if (t <= pts[0][0]) return t < pts[0][0] - 7 * DAY ? 0 : pts[0][1] * Math.max(0, 1 - (pts[0][0] - t) / (7 * DAY));
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [x0, v0] = pts[i - 1], [x1, v1] = pts[i]; return v0 + (v1 - v0) * (t - x0) / (x1 - x0); }
  return pts[pts.length - 1][1];
}
function plannedCostAt(acts, t) {
  const v = issuedDates() ? null : curveAt('plan', t);
  return v == null ? sum(acts, a => a.cost * targetAt(a, t) / 100) : sum(acts, a => a.cost) * v / 100;
}
// Earned by time t, to the data date. The dashboard's dates for finished work are its plan dates, so there the earned
// line follows its actual S-curve (also weighted by cost); with issued dates it comes from the activities' own dates.
function earnedCostAt(acts, t) {
  const v = issuedDates() || t > DATA.dataDate + DAY ? null : curveAt('act', t);
  return v == null ? sum(acts, a => a.cost * Math.min(a.act, valueAt(a, t)) / 100) : sum(acts, a => a.cost) * v / 100;
}
const elVol = n => Math.max(1e-6, +M.els[n].v || +M.els[n].m3 || 0);
function prepCost() {
  ELCOST = new Float64Array(M.els.length);
  for (const w of Object.values(WORK)) { w.cost = 0; w.parts = []; w.vol = sum(w.els, elVol); }
  for (const a of DATA.acts.values()) {
    a.onModel = false;
    if (!isStruct(a) || !(a.cost > 0)) continue;
    const ws = itemsOfAct(a.id).filter(w => w.els.length), tot = sum(ws, w => w.vol);
    if (!ws.length || !(tot > 0)) continue;
    a.onModel = true;
    for (const w of ws) { const c = a.cost * w.vol / tot; w.cost += c; w.parts.push({ a, c }); for (const n of w.els) ELCOST[n] += c * elVol(n) / w.vol; }
  }
}
const itemEarned = w => sum(w.parts || [], x => x.c * x.a.act / 100);
// Cost still to do by the end of day t on the current dates: what the dates have done by then, less what is done.
const dueBy = (a, t) => Math.max(0, plannedAt(a, t + DAY) - a.act) / 100 * a.cost;
const partShare = x => x.a.cost > 0 ? x.c / x.a.cost : 0;
const itemDue = (w, t) => sum(w.parts || [], x => partShare(x) * dueBy(x.a, t));
function partFig(parts, W, t) { // a work item's figures from its share of each activity
  return { budget: sum(parts, x => x.c), earned: sum(parts, x => x.c * x.a.act / 100), planned: sum(parts, x => x.c * targetAt(x.a, t + DAY) / 100),
    over: sum(parts, x => partShare(x) * dueBy(x.a, W.from - DAY)), next3: sum(parts, x => partShare(x) * dueBy(x.a, W.to)) };
}
const sumFig = rs => ({ budget: sum(rs, r => r.budget), earned: sum(rs, r => r.earned), planned: sum(rs, r => r.planned), over: sum(rs, r => r.over), next3: sum(rs, r => r.next3) });
const costItems = () => Object.values(WORK).filter(w => w.els.length && w.cost > 0);
function costFig() {
  const acts = costActs(), W = windows().three, t = DATA.asOf;
  const f = xs => {
    const budget = sum(xs, a => a.cost), earned = sum(xs, a => a.cost * a.act / 100), planned = sum(xs, a => a.cost * targetAt(a, t + DAY) / 100);
    const over = sum(xs, a => dueBy(a, W.from - DAY)), by3 = sum(xs, a => dueBy(a, W.to));
    return { budget, earned, planned, over, next3: by3, left: budget - earned };
  };
  const all = f(acts);
  let prev = sum(acts, a => dueBy(a, W.from - DAY));
  all.weeks = W.weeks.map(wk => { const v = sum(acts, a => dueBy(a, wk.to)); const o = { wk, v: v - prev }; prev = v; return o; });
  const st = acts.filter(isStruct);
  all.struct = f(st);
  all.model = f(st.filter(a => a.onModel));
  all.offList = st.filter(a => !a.onModel).sort((a, b) => b.cost - a.cost);
  all.off = f(all.offList);
  const ot = acts.filter(a => !isStruct(a));
  all.otherAll = f(ot);
  all.other = OTHER_WORK.map(g => ({ g, xs: ot.filter(a => OTHER_WORK.find(h => h.re.test(a.id)) === g) })).filter(r => r.xs.length).map(r => ({ ...r, ...f(r.xs) }));
  all.floors = PKGS.map(p => {
    const items = costItems().filter(w => w.pkg === p.k).map(w => ({ w, ...partFig(w.parts, W, t) }));
    return { p, items, ...sumFig(items) };
  }).filter(r => r.items.length);
  all.offModel = all.off.budget;
  return all;
}
// Cumulative cost week by week: planned (the baseline, or the programme as issued when it gives those dates), earned to
// the data date, forecast after it.
function costCurve() {
  const acts = costActs(); if (!acts.length) return [];
  const t0 = Math.min(...acts.map(a => Math.min(a.ts ?? a.start ?? Infinity, a.start ?? Infinity))), t1 = Math.max(...acts.map(a => Math.max(a.tf ?? 0, a.finish ?? 0))) + DAY;
  const out = [];
  for (let t = t0; ; t += 7 * DAY) {
    const tt = Math.min(t, t1);
    out.push({ t: tt, p: plannedCostAt(acts, tt), a: tt <= DATA.asOf + DAY ? earnedCostAt(acts, tt) : null, f: tt >= DATA.asOf ? sum(acts, a => a.cost * valueAt(a, tt) / 100) : null });
    if (tt >= t1) break;
  }
  const at = DATA.asOf + DAY, cur = sum(acts, a => a.cost * a.act / 100);
  out.push({ t: at, p: plannedCostAt(acts, at), a: cur, f: cur, now: true });
  return out.sort((x, y) => x.t - y.t);
}
function costChart() {
  const pts = costCurve(); if (pts.length < 3) return '';
  const tot = sum(costActs(), a => a.cost);
  const W = 320, H = 172, m = { l: 40, r: 12, t: 16, b: 22 };
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const X = t => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r), Y = v => m.t + (1 - v / tot) * (H - m.t - m.b);
  const path = (arr, k) => arr.map((q, j) => `${j ? 'L' : 'M'}${X(q.t).toFixed(1)} ${Y(q[k]).toFixed(1)}`).join('');
  let g = '';
  for (const v of [0, 0.25, 0.5, 0.75, 1]) g += `<line class="gl${v ? '' : ' base'}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v * tot)}" y2="${Y(v * tot)}"/>${v % 0.5 ? '' : `<text class="yl" x="${m.l - 6}" y="${Y(v * tot) + 3.5}">${esc(fmtNum(v * tot))}</text>`}`;
  const months = []; for (let d = new Date(t0), mt = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); mt <= t1; d = new Date(mt), mt = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)) months.push(mt);
  const every = (W - m.l - m.r) / Math.max(1, months.length) < 30 ? 2 : 1;
  months.forEach((t, j) => { g += `<line class="tk" x1="${X(t)}" x2="${X(t)}" y1="${H - m.b}" y2="${H - m.b + 4}"/>`; if (j % every === 0 && X(t) < W - m.r - 14) g += `<text class="xl" x="${X(t) + 3}" y="${H - 7}">${esc(new Date(t).toLocaleDateString(LOC(), { month: 'short', timeZone: 'UTC' }))}</text>`; });
  const xd = X(DATA.asOf + DAY), right = xd > W - 70;
  g += `<line class="dd" x1="${xd}" x2="${xd}" y1="${m.t - 6}" y2="${H - m.b}"/><text class="ddl" x="${xd + (right ? -4 : 4)}" y="${m.t - 6}" text-anchor="${right ? 'end' : 'start'}">${esc(fmtD(DATA.asOf))}</text>`;
  const A = pts.filter(q => q.a != null), F = pts.filter(q => q.f != null);
  g += `<path class="pl" d="${path(pts, 'p')}"/><path class="al" d="${path(F, 'f')}" style="stroke-dasharray:4 3;opacity:.6"/><path class="al" d="${path(A, 'a')}"/>`;
  const now = pts.find(q => q.now);
  g += `<circle class="dot al" cx="${X(now.t)}" cy="${Y(now.a)}" r="3.5"/><circle class="dot pl" cx="${X(now.t)}" cy="${Y(now.p)}" r="3"/>`;
  const label = L(`Programme cost, SAR. At ${fmtD(DATA.asOf, true)} the plan is ${fmtSAR(now.p, true)} and the earned cost is ${fmtSAR(now.a, true)}.`, `تكلفة البرنامج بالريال. في ${fmtD(DATA.asOf, true)} المخطط ${fmtSAR(now.p, true)} والمكتسب ${fmtSAR(now.a, true)}.`);
  return `<p class="ckey"><span><i class="pl"></i><span>${issuedDates() ? L('Planned (programme as issued)', 'المخطط (البرنامج كما صدر)') : L('Planned (baseline)', 'المخطط (الخطة الأساسية)')}</span></span><span><i></i><span>${L('Earned', 'المكتسب')}</span></span><span><i class="fc"></i><span>${L('Forecast', 'المتوقع')}</span></span></p>
    <div class="curvefig"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${g}</svg></div>`;
}
// A work item's colour in the cost view: built, under way, due in the next 3 weeks, or later.
function costTone(w) {
  const s = itemState(w, a => a.act).s;
  if (s === 'built') return { c: '--built', t: L('Built', 'منفّذ') };
  if (s === 'prog') return { c: '--form', t: L('Under way', 'قيد التنفيذ') };
  if (itemDue(w, windows().three.to) > 0.5) return { c: '--wk2', t: L('Next 3 weeks', 'الأسابيع الثلاثة القادمة') };
  return { c: '--ghost', t: L('Later', 'لاحقاً') };
}
const COST_OPEN = new Set(); // floors opened in the cost view, kept between renders
const nEl = n => AR() ? cnt(n, 'element') : plural(n, 'element');
function costBody() {
  const C = costFig(), W = windows().three, mono = x => `<span class="mono">${esc(x)}</span>`, gap = C.earned - C.planned;
  const pc = (v, t) => t > 0 ? Math.round(v / t * 100) : 0;
  const bar = (r, cls = '') => `<span class="cbar${cls}" aria-hidden="true"><i style="width:${Math.min(100, pc(r.earned, r.budget))}%"></i>${r.planned > 0 ? `<b style="inset-inline-start:${Math.min(99.5, r.planned / r.budget * 100).toFixed(1)}%"></b>` : ''}</span>`;
  const earnedTxt = r => L(`${pc(r.earned, r.budget)}% earned`, `${pc(r.earned, r.budget)}% مكتسب`);
  if (S.focusItem && WORK[S.focusItem]) COST_OPEN.add(WORK[S.focusItem].pkg);
  if (S.floor && S.floor !== 'ALL') COST_OPEN.add(S.floor);
  // 1. the totals
  const top = `<p class="sum">${L(`Earned ${mono(fmtSAR(C.earned))} of ${mono(fmtSAR(C.budget))} (${pc(C.earned, C.budget)}%) at ${esc(fmtD(DATA.asOf, true))}, ${mono(fmtSAR(Math.abs(gap)))} ${gap >= 0 ? 'ahead of' : 'behind'} the plan. ${mono(fmtSAR(C.next3))} is planned in the next 3 weeks.`,
      `المكتسب ${mono(fmtSAR(C.earned))} من ${mono(fmtSAR(C.budget))} (${pc(C.earned, C.budget)}%) في ${esc(fmtD(DATA.asOf, true))}، ${gap >= 0 ? 'متقدم على' : 'خلف'} الخطة بمقدار ${mono(fmtSAR(Math.abs(gap)))}. والمخطط في الأسابيع الثلاثة القادمة ${mono(fmtSAR(C.next3))}.`)}</p>
    <div class="ctot">${bar(C, ' big')}<p class="ckey2"><span><i class="e"></i>${L('Earned', 'المكتسب')} ${mono(fmtNum(C.earned))}</span><span><i class="p"></i>${L('Plan to date', 'المخطط حتى الآن')} ${mono(fmtNum(C.planned))}</span><span>${L('Budget', 'الميزانية')} ${mono(fmtNum(C.budget))}</span></p></div>`;
  // 2. where the programme cost sits: on the model or beside it
  const split = `<table class="acts csplit"><thead><tr><th></th><th class="r">${T_SAR()}</th><th class="r">${L('Earned', 'المكتسب')}</th></tr></thead><tbody>
    <tr><td>${L('Structure, on the model', 'الهيكل، على النموذج')}</td><td class="r mono">${esc(fmtNum(C.model.budget, true))}</td><td class="r mono">${pc(C.model.earned, C.model.budget)}%</td></tr>
    <tr><td>${L('Structure, no element in the model', 'الهيكل، بلا عناصر في النموذج')}<span class="k">${L('Excavation, backfill, waterproofing and more', 'الحفر والردم والعزل وغيرها')}</span></td><td class="r mono">${esc(fmtNum(C.off.budget, true))}</td><td class="r mono">${pc(C.off.earned, C.off.budget)}%</td></tr>
    <tr><td>${L('Other programme work', 'أعمال أخرى في البرنامج')}<span class="k">${L('Shop drawings, procurement, site set-up, handover', 'المخططات التنفيذية والمشتريات وتجهيز الموقع والتسليم')}</span></td><td class="r mono">${esc(fmtNum(C.otherAll.budget, true))}</td><td class="r mono">${pc(C.otherAll.earned, C.otherAll.budget)}%</td></tr>
    <tr class="tot"><td>${L('Programme total', 'إجمالي البرنامج')}</td><td class="r mono">${esc(fmtNum(C.budget, true))}</td><td class="r mono">${pc(C.earned, C.budget)}%</td></tr></tbody></table>`;
  // 3. on the model: floor, then work item
  const itemRow = r => { const w = r.w, tn = costTone(w), on = S.focusItem === w.key;
    return `<li><button type="button" data-item="${esc(w.key)}" aria-pressed="${on}" aria-label="${esc(`${itemLabel(w)}: ${fmtSAR(r.budget, true)}, ${earnedTxt(r)}. ${on ? L('Back to the full model', 'العودة إلى النموذج كاملاً') : L('Show on the model', 'اعرض على النموذج')}`)}">
      <span class="dot" style="background:var(${tn.c})" title="${esc(tn.t)}"></span><span class="t">${esc(wName(w))}<span class="k">${esc(nEl(w.els.length))}${w.m3 ? ` · ${esc(fmtM3(w.m3))}` : ''}</span><span class="k">${esc(tn.t)}${r.next3 > 0.5 ? (tn.c === '--wk2' ? ` · ${mono(fmtNum(r.next3))}` : ` · ${L('next 3 weeks', 'الأسابيع الثلاثة القادمة')} ${mono(fmtNum(r.next3))}`) : ''}</span></span>
      <span class="v"><span class="mono">${esc(fmtNum(r.budget, true))}</span><span class="k">${pc(r.earned, r.budget)}%</span></span></button></li>`; };
  const floors = C.floors.map(r => `<details class="cfl" data-cf="${esc(r.p.k)}"${COST_OPEN.has(r.p.k) ? ' open' : ''}>
      <summary><span class="t">${esc(pLong(r.p))}</span><span class="v mono">${esc(fmtNum(r.budget, true))}</span>${bar(r)}<span class="k">${esc(earnedTxt(r))}${r.next3 > 0.5 ? ` · ${L('next 3 weeks', 'الأسابيع الثلاثة القادمة')} ${mono(fmtNum(r.next3))}` : ''}</span></summary>
      <ul class="list citems">${r.items.map(itemRow).join('')}</ul>
      <p class="crow"><button type="button" class="lnk" data-pfloor="${esc(r.p.k)}" aria-pressed="${S.floor === r.p.k}">${S.floor === r.p.k ? L('Show all floors on the model', 'إظهار كل الأدوار في النموذج') : L(`Show only this floor on the model`, 'إظهار هذا الدور وحده في النموذج')}</button></p>
    </details>`).join('');
  // 4. the next 3 weeks, week by week, with the work items behind each amount
  const items = costItems(); let t0 = W.from - DAY;
  const weeks = W.weeks.map((wk, i) => { const xs = items.map(w => ({ w, v: itemDue(w, wk.to) - itemDue(w, t0) })).filter(o => o.v > 1).sort((a, b) => b.v - a.v); t0 = wk.to; return { wk, i, v: C.weeks[i].v, xs }; });
  const chip = x => `<button type="button" class="cchip" data-item="${esc(x.w.key)}" aria-pressed="${S.focusItem === x.w.key}">${esc(itemLabel(x.w))} ${mono(fmtNum(x.v))}</button>`;
  const wk = `<ul class="cwk">${C.over > 0 ? `<li class="late"><div class="h"><span>${L(`Overdue, due before ${fmtD(W.from)}`, `متأخر، كان مستحقاً قبل ${fmtD(W.from)}`)}</span><span class="mono">${esc(fmtNum(C.over, true))}</span></div></li>` : ''}
    ${weeks.map(o => `<li><div class="h"><span>${L('Week', 'الأسبوع')} ${o.i + 1} · ${esc(fmtRange(o.wk.from, o.wk.to))}</span><span class="mono">${esc(fmtNum(o.v, true))}</span></div>${o.xs.length ? `<div class="chips">${o.xs.slice(0, 6).map(chip).join('')}${o.xs.length > 6 ? `<span class="k">+${o.xs.length - 6}</span>` : ''}</div>` : `<p class="k">${L('Nothing on the model', 'لا شيء على النموذج')}</p>`}</li>`).join('')}
    <li class="tot"><div class="h"><span>${L('Next 3 weeks', 'الأسابيع الثلاثة القادمة')}</span><span class="mono">${esc(fmtNum(C.next3, true))}</span></div></li></ul>`;
  // 5. beside the model
  const actRows = xs => `<table class="acts"><tbody>${xs.map(a => `<tr><td>${esc(aName(a))}<span class="id">${esc(a.short)}</span></td><td class="r mono">${esc(fmtNum(a.cost, true))}</td><td class="r">${esc(pct(a.act))}</td></tr>`).join('')}</tbody></table>`;
  const besideRow = (k, name, r, xs) => `<details class="cfl" data-cf="${k}"${COST_OPEN.has(k) ? ' open' : ''}><summary><span class="t">${esc(name)}</span><span class="v mono">${esc(fmtNum(r.budget, true))}</span>${bar(r)}<span class="k">${esc(earnedTxt(r))} · ${esc(AR() ? cnt(xs.length, 'activity') : plural(xs.length, 'activity', 'activities'))}</span></summary>${actRows(xs)}</details>`;
  const beside = (C.offList.length ? besideRow('off', L('Structure with no element in the model', 'الهيكل بلا عناصر في النموذج'), C.off, C.offList) : '') +
    C.other.map(r => besideRow('o:' + r.g.k, L(r.g.name, r.g.ar), r, r.xs)).join('');
  return `${top}
    <h3 class="hh">${L('Where the programme cost is', 'أين تقع تكلفة البرنامج')}</h3>${split}
    <h3 class="hh">${L('On the model, by floor and work item', 'على النموذج، حسب الدور والبند')} · ${T_SAR()}</h3>
    <p class="hint" style="margin:0 0 6px">${L('Open a floor, then tap a work item to show it on the model with its cost. Tap an element for its own share.', 'افتح دوراً ثم اضغط على بند لعرضه في النموذج مع تكلفته. اضغط على عنصر لرؤية حصته.')}</p>${floors}
    <h3 class="hh">${L('Next 3 weeks', 'الأسابيع الثلاثة القادمة')} · ${T_SAR()}</h3>${wk}
    <h3 class="hh">${L('Planned and earned cost', 'التكلفة المخططة والمكتسبة')}</h3>${costChart()}
    <h3 class="hh">${L('Beside the model', 'خارج النموذج')} · ${T_SAR()}</h3>${beside}
    <p class="hint" style="margin-top:10px">${L(`Budgeted cost of each activity in the plan dashboard (update of ${esc(fmtD(DATA.dataDate, true))}). A work item (for example ground floor columns) carries its activities' cost; an activity shared by several work items is split between them by volume, and each work item's cost is spread over its elements by volume. Earned is cost times actual %. Plan to date is cost times the plan % at the data date.`,
      `التكلفة المعتمدة لكل نشاط في لوحة متابعة الخطة (تحديث ${esc(fmtD(DATA.dataDate, true))}). يحمل كل بند (مثل أعمدة الدور الأرضي) تكلفة أنشطته؛ والنشاط المشترك بين عدة بنود يُقسم بينها حسب الحجم، وتُوزع تكلفة كل بند على عناصره حسب الحجم. المكتسب هو التكلفة مضروبة في نسبة الإنجاز الفعلية. والمخطط حتى الآن هو التكلفة مضروبة في نسبة الخطة بتاريخ البيانات.`)}</p>`;
}
// The card for a work item tapped in the cost view: its cost, earned and the activities behind it.
function renderItemCostCard(card, w) {
  const W = windows().three, r = partFig(w.parts, W, DATA.asOf), st = itemStateText(w), pc = Math.round(r.budget > 0 ? r.earned / r.budget * 100 : 0);
  const rows = w.parts.map(x => `<tr><td>${esc(sLabel(x.a.stage))}<span class="id">${esc(x.a.short)}</span></td><td>${esc(fmtRange(x.a.start, x.a.finish))}</td><td class="r mono">${esc(fmtNum(x.c, true))}</td><td class="r">${esc(pct(x.a.act))}</td></tr>`).join('');
  const shared = w.parts.filter(x => x.c < x.a.cost - 0.5);
  const fig = (k, v, s) => `<div><span class="kl">${k}</span><b class="mono">${esc(fmtNum(v, true))}</b>${s ? `<span class="k">${s}</span>` : ''}</div>`;
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${esc(pLong(PKG[w.pkg]))} · ${esc(wName(w))}</h3>
    <div class="k">${esc(nEl(w.els.length))}${w.m3 ? ` · ${esc(fmtM3(w.m3))} ${L('concrete', 'خرسانة')}` : ''}</div>
    <div class="st"><i style="background:var(${st.c})"></i>${esc(st.label)}</div>
    <div class="cfig">${fig(`${L('Cost', 'التكلفة')} · ${T_SAR()}`, r.budget)}${fig(L('Earned', 'المكتسب'), r.earned, `${pc}%`)}${fig(L('Plan to date', 'المخطط حتى الآن'), r.planned)}${fig(L('Next 3 weeks', 'الأسابيع الثلاثة'), r.next3)}</div>
    <h4>${L('Activities', 'الأنشطة')} · ${T_SAR()}</h4>
    <table class="acts"><thead><tr><th>${L('Stage', 'المرحلة')}</th><th>${L('Dates', 'التواريخ')}</th><th class="r">${L('Cost', 'التكلفة')}</th><th class="r">${L('Actual', 'الفعلي')}</th></tr></thead><tbody>${rows}</tbody></table>
    ${shared.length ? `<p class="k" style="margin:6px 0 0">${L(`Shared with other work items, split by volume: ${shared.map(x => `${x.a.short} ${fmtNum(x.c, true)} of ${fmtNum(x.a.cost, true)}`).join(', ')}.`, `مشتركة مع بنود أخرى ومقسومة حسب الحجم: ${shared.map(x => `${x.a.short} ${fmtNum(x.c, true)} من ${fmtNum(x.a.cost, true)}`).join('، ')}.`)}</p>` : ''}
    <p class="k" style="margin:6px 0 0">${L('Tap an element of it for its own share.', 'اضغط على أحد عناصره لرؤية حصته.')}</p>
    <div class="row"><button type="button" data-clear>${L('Show everything', 'إظهار الكل')}</button></div>`;
  card.classList.add('on');
  $('#stage').classList.add('carded');
}

/* Look-ahead windows: weeks run Friday to Thursday, in step with the programme's weekly (Thursday) data date. */
function windows() {
  const c0 = DATA.dataDate + DAY;
  const k0 = Math.max(0, Math.floor((localToday() - c0) / (7 * DAY)));
  const wk = k => ({ from: c0 + (k0 + k) * 7 * DAY, to: c0 + (k0 + k) * 7 * DAY + 6 * DAY });
  const tw = wk(0), nw = wk(1), w3 = wk(2);
  return {
    this: { ...tw, label: L('This week', 'هذا الأسبوع'), name: L('this week', 'هذا الأسبوع'), title: L('This week', 'هذا الأسبوع') },
    next: { ...nw, label: L('Next week', 'الأسبوع القادم'), name: L('next week', 'الأسبوع القادم'), title: L('Next week', 'الأسبوع القادم') },
    three: { from: tw.from, to: w3.to, label: L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), name: L('the next 3 weeks', 'الأسابيع الثلاثة القادمة'), title: L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), weeks: [tw, nw, w3] },
  };
}
const curWin = () => windows()[S.win];
const GROUPS = ['carried', 'progress', 'starting'];
// Work the programme had finished before a window starts. It is late only once its date has passed: in next week's
// window, work due later this week is not carried over yet.
const isPast = t => t != null && t < localToday();
const carriedHead = (w, short) => w.from <= localToday()
  ? (short ? L('Carried over', 'مرحّل') : L(`Carried over: due before ${fmtD(w.from)}, not reported done`, `مرحّل: كان مستحقاً قبل ${fmtD(w.from)} ولم يُبلَّغ عن إنجازه`))
  : (short ? L(`Due before ${fmtD(w.from)}`, `مستحق قبل ${fmtD(w.from)}`) : L(`Due before ${fmtD(w.from)}, not reported done yet`, `مستحق قبل ${fmtD(w.from)} ولم يُبلَّغ عن إنجازه بعد`));
const dueText = t => isPast(t) ? L(`was due ${fmtD(t)}`, `كان مستحقاً ${fmtD(t)}`) : L(`due ${fmtD(t)}`, `مستحق ${fmtD(t)}`);
const pourTag = p => !p.carried ? '' : isPast(p.a.finish) ? L('carried over', 'مرحّل') : L('this week', 'هذا الأسبوع');
const groupLabel = (g, w) => ({ carried: carriedHead(w), progress: L('In progress', 'قيد التنفيذ'), starting: L('Starting', 'يبدأ') }[g]);
const T_OVERDUE = (short) => short ? L('Overdue', 'متأخر') : L('Overdue: past its date, not reported done', 'متأخر: تجاوز موعده ولم يُبلَّغ عن إنجازه');
function laGroups(la, w) { // the list's groups; for a window still ahead, work past its date comes apart from work due before the window
  const ahead = w.from > localToday(), out = [];
  if (ahead) out.push({ label: T_OVERDUE(), xs: la.filter(x => x.group === 'carried' && isPast(x.a.finish)) });
  for (const g of GROUPS) out.push({ label: groupLabel(g, w), xs: la.filter(x => x.group === g && !(ahead && g === 'carried' && isPast(x.a.finish))) });
  return out.filter(o => o.xs.length);
}
function lookAhead(w) { // structural activities not finished and due to start by the end of the window
  const order = { carried: 0, progress: 1, starting: 2 };
  return [...DATA.acts.values()].filter(a => isStruct(a) && a.act < 100 && a.start != null && a.start <= w.to)
    .map(a => {
      const carried = a.finish < w.from;
      return { a, group: carried ? 'carried' : a.act > 0 ? 'progress' : 'starting', lateStart: !carried && a.act <= 0 && a.start < w.from };
    })
    .sort((x, y) => order[x.group] - order[y.group] || x.a.start - y.a.start || x.a.id.localeCompare(y.a.id));
}
function pours(la) {
  return la.filter(x => x.a.stage === 'cast').map(x => {
    const items = itemsOfAct(x.a.id).filter(w => w.m3 > 0);
    return { a: x.a, items, m3: sum(items, w => w.m3), t: pourDay(x.a), carried: x.group === 'carried' };
  }).filter(p => p.items.length).sort((p, q) => p.t - q.t);
}
function pva(w) { // plan vs actual uses the programme's own figures at its data date
  const acts = linked(w);
  if (!acts.length) return { s: 'nolink' };
  const plan = sum(acts, a => a.plan) / acts.length, act = sum(acts, a => a.dashAct) / acts.length;
  if (plan <= 0 && act <= 0) return { s: 'notdue', plan, act };
  const overdue = acts.some(a => a.plan >= 99.5 && a.dashAct < 99.5);
  if (act - plan >= -5) return { s: 'ontrack', plan, act };
  return { s: overdue ? 'late' : 'behind', plan, act };
}
// Days late against the plan, for an activity behind plan at the data date. The programme gives the baseline %
// at the data date (plan) and the current forecast dates, not the baseline dates. If the baseline had it finished by
// the data date, it is at least (forecast finish - data date) late. If the baseline had it part done, the baseline
// finish is about the data date plus the part still to come, at the same duration.
function lateDays(a) { // against the programme's dates
  const s0 = PS(a), f0 = PF(a);
  if (a.dashAct >= 99.5 || s0 == null || a.plan <= 0 || a.plan - a.dashAct < 0.5) return null;
  const dur = (f0 - s0) / DAY + 1, end = DATA.dataDate + DAY;
  const blEnd = a.plan >= 99.5 ? end : end + (1 - a.plan / 100) * dur * DAY;
  const fcEnd = Math.max(f0 + DAY, end + (1 - a.dashAct / 100) * dur * DAY); // dates in the past still need the work left
  if (a.tf != null) return { d: Math.max(0, Math.round((fcEnd - (a.tf + DAY)) / DAY)), atLeast: false, exact: true, fcEnd }; // the issued programme gives the planned finish
  return { d: Math.max(0, Math.round((fcEnd - blEnd) / DAY)), atLeast: a.plan >= 99.5, fcEnd };
}
// Top delays: work items behind plan, the most days late first.
function delayItems() {
  const out = [];
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const r = pva(w); if (r.s !== 'late' && r.s !== 'behind') continue;
    let worst = null;
    for (const a of linked(w)) { const ld = lateDays(a); if (ld && (!worst || ld.d > worst.d)) worst = { ...ld, a }; }
    out.push({ w, group: r.s, plan: r.plan, act: r.act, days: worst ? worst.d : 0, atLeast: !!worst?.atLeast, exact: !!worst?.exact, a: worst?.a || null });
  }
  out.sort((x, y) => y.days - x.days || (x.act - x.plan) - (y.act - y.plan));
  out.forEach((o, i) => { o.n = i + 1; });
  return out;
}
// Last week: work items that moved on since the previous weekly update (and site updates since).
function changeItems() {
  if (!PREV || PREV.none) return [];
  const before = a => PREV.acts.get(a.id) ?? 0;
  const out = [];
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const xs = linked(w).filter(a => a.act > before(a) + 0.5).map(a => ({ a, from: before(a), to: a.act, site: !!(a.site && a.site.t > DATA.dataDate) }));
    if (!xs.length) continue;
    const c0 = castFrac(w, before), c1 = castFrac(w, a => a.act);
    out.push({ kind: 'change', w, group: c1 > c0 + 0.005 ? 'chcast' : 'chprog', xs: xs.sort((x, y) => STAGES[x.a.stage].order - STAGES[y.a.stage].order), m3: w.m3 * Math.max(0, c1 - c0) });
  }
  out.sort((x, y) => (x.group === y.group ? 0 : x.group === 'chcast' ? -1 : 1) || PKG[x.w.pkg].i - PKG[y.w.pkg].i || y.m3 - x.m3);
  out.forEach((o, i) => { o.n = i + 1; });
  return out;
}
const daysText = o => o.days ? L(`${o.atLeast ? 'at least ' : o.exact ? '' : 'about '}${plural(o.days, 'day')} late`, `متأخر ${o.atLeast ? 'على الأقل ' : o.exact ? '' : 'حوالي '}${cnt(o.days, 'day', true)}`) : L('behind plan', 'خلف الخطة');
// Share of a work item's concrete that is cast: its casting activities' %, or built / not built.
function castFrac(w, valueOf) {
  const c = castsOf(w);
  if (!c.length) return itemState(w, valueOf).s === 'built' ? 1 : 0;
  return sum(c, a => Math.max(0, Math.min(100, valueOf(a)))) / c.length / 100;
}
// Concrete cast by floor: actual (with site updates) and the baseline plan at the data date.
function floorProgress() {
  const rows = PKGS.map(p => {
    const ws = Object.values(WORK).filter(w => w.pkg === p.k && w.m3 > 0);
    return { p, tot: sum(ws, w => w.m3), cast: sum(ws, w => w.m3 * castFrac(w, a => a.act)), plan: sum(ws, w => w.m3 * castFrac(w, a => a.plan)) };
  }).filter(r => r.tot > 0);
  const all = { tot: sum(rows, r => r.tot), cast: sum(rows, r => r.cast), plan: sum(rows, r => r.plan) };
  return { rows, all };
}
function concreteCast() { const { all } = floorProgress(); return all; }
// Next-week focus: each work item in the look-ahead, with the group it falls in and its activities.
function weekItems() {
  if (S.win === 'three') return threeWeekItems();
  const w = curWin(); const la = lookAhead(w); const out = new Map();
  const rank = { carried: 0, progress: 1, starting: 2 };
  for (const x of la) for (const it of itemsOfAct(x.a.id)) {
    if (!it.els.length) continue;
    if (!out.has(it.key)) out.set(it.key, { w: it, group: x.group, xs: [] });
    const o = out.get(it.key); o.xs.push(x); if (rank[x.group] < rank[o.group]) o.group = x.group;
  }
  // due before the window but its date not passed yet: amber, not red (red is for work past its date)
  for (const o of out.values()) if (o.group === 'carried' && !o.xs.some(x => x.group === 'carried' && isPast(x.a.finish))) o.group = 'due';
  const order = { carried: 0, due: 1, progress: 2, starting: 3 };
  const list = [...out.values()].sort((a, b) => order[a.group] - order[b.group] || Math.min(...a.xs.map(x => x.a.start)) - Math.min(...b.xs.map(x => x.a.start)));
  list.forEach((o, i) => { o.n = i + 1; });
  return list;
}

/* 3-week look-ahead. Each work item takes the colour of the week its concrete is cast in, or, when it is not cast within
   the three weeks, of the week its work starts. Work that the programme had finished before this week is overdue. */
const WEEK_GROUPS = ['od', 'w1', 'w2', 'w3'];
const weekIdx = (t, W) => Math.max(0, Math.min(2, Math.floor((Math.max(t, W.from) - W.from) / (7 * DAY))));
function threeWeekItems() {
  const W = windows().three; const by = new Map();
  for (const x of lookAhead(W)) for (const it of itemsOfAct(x.a.id)) {
    if (!it.els.length) continue;
    if (!by.has(it.key)) by.set(it.key, { w: it, xs: [], kind: 'three' });
    by.get(it.key).xs.push(x);
  }
  const out = [...by.values()].map(o => {
    o.xs.sort((p, q) => p.a.start - q.a.start || STAGES[p.a.stage].order - STAGES[q.a.stage].order);
    const cast = o.xs.find(x => x.a.stage === 'cast'); const key = cast || o.xs[0];
    o.cast = cast ? cast.a : null;
    const kt = cast ? pourDay(key.a) : key.a.start; // the pour day, or the day work starts
    o.group = key.group === 'carried' ? 'od' : WEEK_GROUPS[1 + weekIdx(kt, W)];
    o.t = key.group === 'carried' ? key.a.finish : Math.max(kt, W.from);
    o.late = o.xs.some(x => x.group === 'carried');
    return o;
  });
  out.sort((a, b) => WEEK_GROUPS.indexOf(a.group) - WEEK_GROUPS.indexOf(b.group) || a.t - b.t || PKG[a.w.pkg].i - PKG[b.w.pkg].i);
  out.forEach((o, i) => { o.n = i + 1; });
  return out;
}
const weekHead = (g, W, short) => g === 'od' ? (short ? L('Overdue', 'متأخر') : L(`Overdue: due before ${fmtD(W.from)}, not reported done`, `متأخر: كان مستحقاً قبل ${fmtD(W.from)} ولم يُبلَّغ عن إنجازه`))
  : `${L('Week', 'الأسبوع')} ${g[1]} · ${fmtRange(W.weeks[+g[1] - 1].from, W.weeks[+g[1] - 1].to)}`;

/* Sleeve status today: the register line, else cast in (its pour is cast) or still to provide before the pour.
   v20: a sleeve new in a model saved after its pour was cast ("seen" in sleeves.json) is to check on site until a line marks it. */
const SV_GROUP = { pending: 'svpend', provided: 'svprov', cast: 'svcast', missed: 'svmiss' };
function sleeveStatus() {
  const last = new Array(SLV.list.length).fill(null);
  for (const m of [...SLV.marks].sort((a, b) => (a.t ?? -Infinity) - (b.t ?? -Infinity) || a.line - b.line)) for (const i of m.idx) last[i] = m;
  SLV.status = SLV.list.map((s, i) => {
    const w = WORK[s.pour]; const cast = !!w && castFrac(w, a => a.act) >= 0.999;
    const ca = w ? linked(w).find(a => a.stage === 'cast') || null : null;
    const m = last[i]; let st = m ? m.status : 'pending';
    const seen = parseIso(s.seen), late = !m && cast && seen != null && !!ca && ca.finish < seen; // drawn after the concrete was cast
    if (cast && st === 'pending') st = m || late ? 'missed' : 'cast'; // the pour went ahead while the register still says pending
    return { s: st, mark: m, cast, act: ca, due: ca ? pourDay(ca) : null, late, seen };
  });
}
const isoTxt = s => AR() ? `⁦${s}⁩` : s; // keeps "Ø150 ×6" in one piece inside Arabic
function sleeveSizes(idx) {
  const c = new Map(); for (const i of idx) c.set(SLV.list[i].dia, (c.get(SLV.list[i].dia) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || b[0] - a[0]).map(([d, n]) => isoTxt(`Ø${d} ×${n}`)).join(L(', ', '، '));
}
// Pins for the sleeve view: one per pour that still has sleeves to provide, the soonest pour first.
function sleevePins() {
  const by = new Map();
  SLV.list.forEach((s, i) => {
    const st = SLV.status[i]; if (!st || (st.s !== 'pending' && st.s !== 'missed')) return;
    const w = WORK[s.pour]; if (!w || !w.els.length) return;
    if (!by.has(w.key)) by.set(w.key, { kind: 'sleeve', w, group: 'svpend', idx: [], due: st.due, act: st.act });
    const o = by.get(w.key); o.idx.push(i); if (st.s === 'missed') o.group = 'svmiss';
  });
  const out = [...by.values()].sort((a, b) => (a.group === b.group ? 0 : a.group === 'svmiss' ? -1 : 1) || (a.due ?? Infinity) - (b.due ?? Infinity) || PKG[a.w.pkg].i - PKG[b.w.pkg].i);
  out.forEach((o, i) => {
    o.n = i + 1;
    const ps = o.idx.map(k => SLV.list[k].p3).filter(Boolean);
    if (ps.length) o.anchor = new THREE.Vector3(sum(ps, q => q.x) / ps.length, Math.max(...ps.map(q => q.y)) + 0.15, sum(ps, q => q.z) / ps.length);
  });
  return out;
}
// "Coming up": the pours up to the end of the next 3 weeks that still have sleeves to fix (the reminder in Problems), soonest first.
const soonPins = (pins = sleevePins()) => { const to = windows().three.to; return pins.filter(o => o.group === 'svpend' && o.due != null && o.due <= to); };
const svSoonOn = () => sleeveOn() && S.svSoon;
function svPins() { // the pins of the sleeve view: every pour with sleeves to provide, or only the coming ones
  if (!svSoonOn()) return sleevePins();
  const out = soonPins(); out.forEach((o, i) => { o.n = i + 1; }); return out;
}
const svLate = o => o.idx.every(i => SLV.status[i]?.late), svLateAny = o => o.idx.some(i => SLV.status[i]?.late);
const sleeveRowText = o => o.group === 'svmiss' ? (svLate(o) ? L(`${plural(o.idx.length, 'sleeve')} to check: new in the model after the pour was cast`, `${cnt(o.idx.length, 'sleeve')} للتحقق: جديدة في النموذج بعد الصب`)
    : svLateAny(o) ? L(`${plural(o.idx.length, 'sleeve')} to check on site`, `${cnt(o.idx.length, 'sleeve')} للتحقق في الموقع`)
    : L(`${plural(o.idx.length, 'sleeve')} to check: the pour is cast while the register says pending`, `${cnt(o.idx.length, 'sleeve')} للتحقق: صُبّت الخرسانة والسجل يقول بانتظار التركيب`))
  : `${AR() ? cnt(o.idx.length, 'sleeve') : plural(o.idx.length, 'sleeve')}: ${sleeveSizes(o.idx)}`;
function sleevePinText(o) {
  if (o.group === 'svmiss') return sleeveRowText(o);
  const due = o.due != null ? L(` before the pour on ${fmtD(o.due)}`, ` قبل الصب في ${fmtD(o.due)}`) : '';
  return `${AR() ? `${cnt(o.idx.length, 'sleeve')} للتركيب${due}` : `${plural(o.idx.length, 'sleeve')} to provide${due}`} · ${sleeveSizes(o.idx)}`;
}
const pinAnchor = o => o.anchor || anchorOf(o.w);

/* ---------- Programme checks ---------- */
// Two ways out of a "planned before what it stands on" clash, with the dates they imply.
function seqFix(r, X, first, yEnd, siteFirst) {
  const from = yEnd + DAY; const later = Math.round((from - PS(first)) / DAY);
  if (AR()) {
    const out = [{ k: 'إعادة التسلسل', t: `ابدأ ${wName(X)} (${first.short}) بعد صب ${r.onAr}. هذا يتبع النموذج وجدول الكميات${siteFirst ? ' والترتيب في الموقع' : ''}. بتواريخ البرنامج يكون ذلك حوالي ${fmtD(from)}، أي بعد المخطط بمقدار ${cnt(later, 'day', true)}${siteFirst ? '؛ والموقع متقدم على تواريخ البلاطة، لذا فالإزاحة الفعلية أقل' : ''}. أعد مراجعة الأعمال التي تليها.` }];
    if (r.y.some(k => /SLAB|HRD/.test(k))) out.push({ k: 'تقسيم الصبة', t: `صُبّ ${r.onShortAr} على مراحل. يمكن بدء ${wName(X)} على المرحلة الأولى بمجرد صبها، مما يُبقي التواريخ أقرب إلى البرنامج.` });
    return out;
  }
  const what = X.name.replace(/^./, c => c.toLowerCase()); const they = /parapet/i.test(X.name) ? 'It' : 'They';
  const out = [{ k: 'Re-sequence', t: `Start the ${what} (${first.short}) after ${r.on} ${r.be} cast. This follows the model and the BOQ${siteFirst ? ', and the order on site' : ''}. With the programme's dates that is about ${fmtD(from)}, ${plural(later, 'day')} later than planned${siteFirst ? '; site is ahead of those slab dates, so the real shift is smaller' : ''}. Re-check the work that follows ${they === 'It' ? 'it' : 'them'}.` }];
  if (r.y.some(k => /SLAB|HRD/.test(k))) out.push({ k: 'Split the pour', t: `Cast ${r.on.replace(/ (they|it) (stand|stands|sit|sits) on$/, '')} in zones. The ${what} on the first zone can start once that zone is cast, which keeps the dates closer to the programme.` });
  return out;
}
// The checks read the programme's dates: they are for the planner, who fixes them in P6.
function clashOf(r, st, fi) {
  const xa = linked(WORK[r.x]).filter(a => st(a) != null);
  if (!xa.length || xa.every(a => a.act >= 100)) return null;
  const ya = r.y.flatMap(k => linked(WORK[k])).filter(a => a.stage === 'cast' && fi(a) != null);
  if (!ya.length) return null;
  const first = xa.reduce((m, a) => st(a) < st(m) ? a : m);
  const yEnd = Math.max(...ya.map(fi)), yStart = Math.min(...ya.map(st));
  return st(first) > yEnd ? null : { xa, ya, first, yEnd, yStart };
}
function computeChecks() {
  const out = [];
  for (const r of RESTS_ON) {
    const X = WORK[r.x]; const cl = clashOf(r, PS, PF); if (!cl) continue;
    const { xa, ya, first, yEnd, yStart } = cl;
    const yAll = r.y.flatMap(k => linked(WORK[k]));
    const siteFirst = yAll.some(a => a.act > 0) && xa.every(a => a.act <= 0);
    const ySite = yAll.filter(a => a.site && a.act > 0);
    const wentFirst = r.y.map(k => WORK[k]).filter(w => linked(w).some(a => a.act > 0));
    const siteAt = ySite.length ? fmtD(Math.max(...ySite.map(a => a.site.t))) : null;
    out.push({
      kind: 'seq', id: 'seq:' + r.x, fl: r.fl, x: [r.x], y: r.y, title: L(r.title, r.titleAr),
      text: AR() ? `في البرنامج تبدأ ${wName(X)} ${fmtD(PS(first))} (${first.short})، بينما يُصب ${r.onAr} في ${fmtRange(yStart, yEnd)} (${uniq(ya.map(a => a.short)).join('، ')}).` +
          (siteFirst ? ` في الموقع نُفّذ ${listJoin(wentFirst.map(wName))} أولاً${siteAt ? ` (تحديث الموقع ${siteAt})` : ''}.` : '')
        : `In the programme the ${X.name.replace(/^./, c => c.toLowerCase())} start ${fmtD(PS(first))} (${first.short}), but ${r.on} ${r.be} cast ${fmtRange(yStart, yEnd)} (${uniq(ya.map(a => a.short)).join(', ')}).` +
          (siteFirst ? ` On site the ${wentFirst.map(w => w.name.replace(/^./, c => c.toLowerCase())).join(' and ')} went first${siteAt ? ` (site update ${siteAt})` : ''}.` : ''),
      legend: [['--late', L('Planned too early', 'مخطط مبكراً جداً')], ['--next', L('What it stands on', 'ما يقوم عليه')]],
      fix: seqFix(r, X, first, yEnd, siteFirst),
    });
  }
  { // v22: a floor's slab and beams are one pour on site, while the plan casts its parts on different days
    const part = { BEAM: ['beams', 'الكمرات'], SLAB: ['solid slabs', 'البلاطات المصمتة'], HRD: ['hordi slab', 'بلاطة الهوردي'] };
    const fl = DECKS.map(d => ({ d, xs: ['BEAM', 'SLAB', 'HRD'].map(k => ({ k, w: WORK[`${d.p}/${k}`] })).filter(x => x.w.els.length)
      .map(x => ({ ...x, a: castsOf(x.w).find(a => a.act < 99.5 && a.finish != null) })).filter(x => x.a) })).filter(o => new Set(o.xs.map(x => x.a.finish)).size > 1);
    const when = o => `${o.d.p === 'RF' ? L('roof', 'السطح') : FLOORLV[o.d.p][1]}: ${o.xs.map(x => `${L(...part[x.k])} ${fmtRange(x.a.start, x.a.finish)}`).join(L(', ', '، '))}`;
    if (fl.length) out.push({ kind: 'pour', id: 'pour:decks', x: fl.flatMap(o => o.d.items.filter(k => WORK[k].els.length)), y: [],
      title: L("A floor's slab and beams are cast on different days in the plan", 'بلاطة وكمرات الدور الواحد مخططة للصب في أيام مختلفة'),
      text: L(`${fl.map(when).join('; ')}. On site they are one pour, so the 4D timeline casts each floor on the last of its dates. The other views and lists keep the plan's dates.`,
        `${fl.map(when).join('؛ ')}. في الموقع هي صبة واحدة، لذا يصب الخط الزمني 4D كل دور في آخر تواريخه. وتبقى تواريخ الخطة في باقي العروض والقوائم.`),
      legend: [['--late', L('Slab and beams: one pour on site', 'البلاطة والكمرات: صبة واحدة في الموقع')]],
      fix: [{ k: L('One pour', 'صبة واحدة'), t: L("Put a floor's casting activities on the same days, after the steel of all its parts is fixed, and the beam formwork removal after that pour.", 'ضع أنشطة صب الدور في الأيام نفسها، بعد تركيب حديد كل أجزائه، وفك شدات الكمرات بعد هذه الصبة.') }] });
  }
  for (const r of RESTS_ON) { // v12: progress reported cast before what it stands on (actual dates)
    const X = WORK[r.x], xa = linked(X).filter(a => a.stage === 'cast' && a.act >= 100 && a.rawFinish != null);
    const ya = r.y.flatMap(k => linked(WORK[k])).filter(a => a.stage === 'cast');
    if (!xa.length || !ya.length) continue;
    const xf = Math.max(...xa.map(a => a.rawFinish)), yOpen = ya.filter(a => a.act < 100), yDone = ya.filter(a => a.act >= 100 && a.rawFinish != null);
    const yf = yDone.length ? Math.max(...yDone.map(a => a.rawFinish)) : null;
    if (!yOpen.length && !(yf != null && xf < yf)) continue;
    out.push({ kind: 'data', id: 'cast:' + r.x, x: [r.x], y: r.y, act: xa[0].id,
      title: L(`Check the progress: ${X.name.replace(/^./, c => c.toLowerCase())} reported cast before what ${r.be === 'is' ? 'it stands' : 'they stand'} on`, `راجع الإنجاز: ${wName(X)} مسجّلة مصبوبة قبل ما تقوم عليه`),
      text: L(`The progress has ${uniq(xa.map(a => a.short)).join(', ')} cast on ${fmtD(xf)}, but ${r.on} ${yOpen.length ? `${r.be} not cast yet` : `${r.be === 'is' ? 'was' : 'were'} cast later, to ${fmtD(yf)}`}. In the 5D they show as built. If these activities mean other columns, or the dates are wrong, the next programme update should fix them.`,
        `يسجّل الإنجاز صب ${uniq(xa.map(a => a.short)).join('، ')} في ${fmtD(xf)}، بينما ${r.onAr} ${yOpen.length ? 'لم تُصب بعد' : `صُبّت لاحقاً حتى ${fmtD(yf)}`}. تظهر في النموذج كمنفّذة. إذا كانت هذه الأنشطة تعني أعمدة أخرى أو كانت التواريخ خاطئة فيجب تصحيحها في تحديث البرنامج القادم.`),
      legend: [['--late', L('Reported cast', 'مسجّل كمصبوب')], ['--next', L('What it stands on', 'ما يقوم عليه')]] });
  }
  for (const a of DATA.acts.values()) {
    if (!isStruct(a)) continue;
    const probs = [];
    if (a.reversed) probs.push(L(`its start date (${fmtD(a.rawStart)}) is after its finish date (${fmtD(a.rawFinish)})`, `تاريخ بدايته (${fmtD(a.rawStart)}) بعد تاريخ نهايته (${fmtD(a.rawFinish)})`));
    if (a.dashAct > 0 && PS(a) != null && PS(a) > DATA.dataDate) probs.push(L(`it shows ${pct(a.dashAct)} done although it has not reached its start date`, `يظهر منجزاً بنسبة ${pct(a.dashAct)} رغم أنه لم يصل إلى تاريخ بدايته`));
    if (a.dashAct >= 100 && PF(a) != null && PF(a) > DATA.dataDate) probs.push(L(`it shows complete although its finish date (${fmtD(PF(a))}) is after the data date`, `يظهر مكتملاً رغم أن تاريخ نهايته (${fmtD(PF(a))}) بعد تاريخ البيانات`));
    if (!probs.length) continue;
    const keys = itemsOfAct(a.id).filter(w => w.els.length).map(w => w.key);
    const what = keys.length ? wLow(WORK[keys[0]]) : (AR() ? aName(a) : a.name.toLowerCase()); // wLow keeps level codes such as L00 in capitals
    out.push({ kind: 'data', id: 'data:' + a.id, x: keys, y: [], act: a.id, title: L(`Dates to check: ${a.short}, ${what}`, `تواريخ للمراجعة: ${a.short}، ${what}`),
      text: L(`In the programme ${listJoin(probs)}.`, `في البرنامج الزمني ${listJoin(probs)}.`), legend: [['--form', L('Elements of this activity', 'عناصر هذا النشاط')]] });
  }
  { // v22: the L02 parapet goes with the plan's parapet, which has no line for it
    const w = WORK['RF/PARL2'], xs = linked(w).filter(a => a.start != null && a.stage !== 'strip');
    if (w.els.length && xs.length && xs.some(a => a.act < 99.5)) out.push({ kind: 'info', id: 'info:' + w.key, x: [w.key], y: [], title: L('The parapet at L02 has no activity of its own', 'دروة منسوب L02 بلا نشاط خاص بها'),
      text: L(`${plural(w.els.length, 'element')}, ${fmtM3(w.m3)}: the short columns on the L02 slab, the beams on top of them and the low walls. The 5D shows them with the plan's parapet, after the roof slab (${uniq([xs[0].short, xs[xs.length - 1].short]).join(' to ')}, ${fmtRange(Math.min(...xs.map(a => a.start)), Math.max(...xs.map(a => a.finish)))}).`,
        `${cnt(w.els.length, 'element')}، ${fmtM3(w.m3)}: الأعمدة القصيرة على بلاطة L02 والكمرات فوقها والجدران القصيرة. تظهر مع دروة الخطة، بعد بلاطة السطح (${uniq([xs[0].short, xs[xs.length - 1].short]).join(' إلى ')}، ${fmtRange(Math.min(...xs.map(a => a.start)), Math.max(...xs.map(a => a.finish)))}).`),
      legend: [['--form', L('The parapet at L02', 'دروة منسوب L02')]] });
  }
  for (const w of Object.values(WORK)) if (w.els.length && !w.acts.length && !w.out)
    out.push({ kind: 'info', id: 'info:' + w.key, x: [w.key], y: [], title: L(`${w.name} has no activity in the programme`, `${wName(w)}: لا يوجد نشاط في البرنامج الزمني`),
      text: L(`${plural(w.els.length, 'element')}${w.since ? `, new in the model saved on ${fmtD(parseIso(w.since), true)}` : ' in the model'}, shown as "not in the programme".`, `${cnt(w.els.length, 'element')}${w.since ? ` (إضافة في النموذج المحفوظ في ${fmtD(parseIso(w.since), true)})` : ' في النموذج'}، تظهر بلون "غير موجود في البرنامج الزمني".`), legend: [['--form', wName(w)]] });
  return out;
}

/* ---------- Colour schemes ---------- */
const sleeveOn = () => S.sleeveFocus && S.mode === 'status' && SLV.list.length > 0;
const weekOn = () => S.weekFocus && S.mode === 'status' && !sleeveOn();
const delayOn = () => S.delayFocus && S.mode === 'pva';
const changeOn = () => S.changeFocus && S.mode === 'status' && !!PREV && !PREV.none && !sleeveOn();
const pinsOn = () => weekOn() || delayOn() || changeOn() || sleeveOn();
const prevDate = () => PREV && !PREV.none ? fmtD(PREV.dataDate) : L('last week', 'الأسبوع الماضي');
const T_ELSE = () => L('Everything else', 'باقي العناصر');
const T_NOPROG = () => L('Not in the programme', 'غير موجود في البرنامج الزمني');
const T_LATE = () => L(`Late: the plan had it finished by ${fmtD(DATA.dataDate)}`, `متأخر: كان يجب أن ينتهي بحلول ${fmtD(DATA.dataDate)} حسب الخطة`);
const T_BEHIND = () => L('Behind the plan', 'خلف الخطة');
function legendDefs() {
  if (storeOn()) return whLegendDefs();
  if (virtOn()) return rbLegendDefs();
  if (sleeveOn()) return [
    { k: 'svpend', label: L('To provide before the pour', 'تُركَّب قبل الصب'), s: L('To provide', 'للتركيب'), c: '--rebar' },
    { k: 'svprov', label: L('Provided: marked on site', 'مركّبة: مؤكدة من الموقع'), s: L('Provided', 'مركّبة'), c: '--built' },
    { k: 'svcast', label: L('In concrete already cast', 'في خرسانة مصبوبة'), s: L('Cast in', 'مصبوبة'), c: '--before' },
    { k: 'svmiss', label: SLV.status.some(x => x.late) ? L('Check on site: pour cast, sleeve new in the model or still pending', 'للتحقق في الموقع: صُبّت، والجلبة جديدة في النموذج أو بانتظار التركيب') : L('Check: pour cast, register says pending', 'للتحقق: صُبّت والسجل يقول بانتظار التركيب'), s: L('Check', 'للتحقق'), c: '--late' },
    { k: 'dim', label: L('The structure', 'الهيكل'), s: L('Structure', 'الهيكل'), c: 'ghost' },
  ];
  if (changeOn()) return [
    { k: 'chcast', label: L(`Concrete cast since ${prevDate()}`, `صُبّت الخرسانة منذ ${prevDate()}`), s: L('Cast', 'صُبّ'), c: '--built' },
    { k: 'chprog', label: L(`Moved on since ${prevDate()}, not cast yet`, `تقدّم منذ ${prevDate()} ولم يُصب بعد`), s: L('Moved on', 'تقدّم'), c: '--rebar' },
    { k: 'chbefore', label: L(`Built before ${prevDate()}`, `منفّذ قبل ${prevDate()}`), s: L(`Built before ${prevDate()}`, `منفّذ قبل ${prevDate()}`), c: '--before' },
    { k: 'dim', label: L('Not built yet', 'لم يُنفّذ بعد'), s: L('Not built yet', 'لم يُنفّذ بعد'), c: 'ghost' },
  ];
  if (delayOn()) return [
    { k: 'late', label: T_LATE(), s: L('Late', 'متأخر'), c: '--late' },
    { k: 'behind', label: T_BEHIND(), s: L('Behind plan', 'خلف الخطة'), c: '--rebar' },
    { k: 'dim', label: T_ELSE(), c: 'ghost' },
  ];
  const T_BUILT = { k: 'wkbuilt', label: L('Built: concrete cast', 'منفّذ: تم صب الخرسانة'), s: L('Built', 'منفّذ'), c: '--built' };
  if (weekOn() && S.win === 'three') { const W = windows().three; return [
    T_BUILT,
    { k: 'wkod', label: L(`Overdue: due before ${fmtD(W.from)}`, `متأخر: كان مستحقاً قبل ${fmtD(W.from)}`), s: L('Overdue', 'متأخر'), c: '--late' },
    ...W.weeks.map((wk, i) => ({ k: 'wkw' + (i + 1), label: `${L('Week', 'الأسبوع')} ${i + 1} · ${fmtRange(wk.from, wk.to)}`, s: `${L('Week', 'الأسبوع')} ${i + 1} · ${fmtRange(wk.from, wk.to)}`, c: '--wk' + (i + 1) })),
    { k: 'dim', label: T_ELSE(), c: 'ghost' },
  ]; }
  if (weekOn()) { const w = curWin(); return [
    T_BUILT,
    { k: 'wkcarried', label: w.from <= localToday() ? carriedHead(w) : T_OVERDUE(), s: w.from <= localToday() ? carriedHead(w, true) : T_OVERDUE(true), c: '--late' },
    { k: 'wkdue', label: L(`Due before ${fmtD(w.from)}, not reported done yet`, `مستحق قبل ${fmtD(w.from)} ولم يُبلَّغ عن إنجازه بعد`), s: L(`Due before ${fmtD(w.from)}`, `مستحق قبل ${fmtD(w.from)}`), c: '--form' },
    { k: 'wkprogress', label: L('In progress', 'قيد التنفيذ'), s: L('In progress', 'قيد التنفيذ'), c: '--rebar' },
    { k: 'wkstarting', label: L(`Starting by ${fmtD(w.to)}`, `يبدأ حتى ${fmtD(w.to)}`), s: L(`Starting by ${fmtD(w.to)}`, `يبدأ حتى ${fmtD(w.to)}`), c: '--next' },
    { k: 'dim', label: T_ELSE(), c: 'ghost' },
  ]; }
  if (S.mode === 'cost') { const W = windows().three, n3 = sum(costItems(), w => itemDue(w, W.to)); return [
    { k: 'cbuilt', label: L('Built: cost earned', 'منفّذ: تكلفة مكتسبة'), s: L('Built', 'منفّذ'), c: '--built' },
    { k: 'cprog', label: L('Under way: part of the cost earned', 'قيد التنفيذ: جزء من التكلفة مكتسب'), s: L('Under way', 'قيد التنفيذ'), c: '--form' },
    { k: 'cnext', label: L(`Planned in the next 3 weeks, to ${fmtD(W.to)}: ${fmtSAR(n3)} on the model`, `مخطط في الأسابيع الثلاثة القادمة حتى ${fmtD(W.to)}: ${fmtSAR(n3)} على النموذج`), s: L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), c: '--wk2' },
    { k: 'clater', label: L('Later', 'لاحقاً'), s: L('Later', 'لاحقاً'), c: 'ghost' },
    { k: 'nolink', label: T_NOPROG(), s: L('Not in the programme', 'خارج البرنامج'), c: 'ghost' },
  ]; }
  if (S.mode === 'pva') return [
    { k: 'ontrack', label: L('On plan or ahead', 'حسب الخطة أو متقدم'), s: L('On plan or ahead', 'حسب الخطة أو متقدم'), c: '--built' },
    { k: 'behind', label: T_BEHIND(), s: L('Behind plan', 'خلف الخطة'), c: '--rebar' },
    { k: 'late', label: T_LATE(), s: L(`Late at ${fmtD(DATA.dataDate)}`, `متأخر في ${fmtD(DATA.dataDate)}`), c: '--late' },
    { k: 'notdue', label: L('Not due yet', 'لم يحن موعده'), s: L('Not due yet', 'لم يحن موعده'), c: 'ghost' },
    { k: 'nolink', label: T_NOPROG(), s: L('Not in the programme', 'خارج البرنامج'), c: 'ghost' },
  ];
  if (S.mode === 'status') return [ // site status keeps it simple: cast, started but not cast, not started (Nabhani, 2 Dec 2026)
    { k: 'built', label: L('Built: concrete cast', 'منفّذ: تم صب الخرسانة'), s: L('Built (cast)', 'منفّذ (مصبوب)'), c: '--built' },
    { k: 'notcast', label: L('Not built: work started (formwork, blocks or steel), concrete not cast yet', 'غير منفّذ: بدأ العمل (شدات أو بلوك أو حديد) ولم تُصب الخرسانة بعد'), s: L('Not built (not cast yet)', 'غير منفّذ (لم يُصب بعد)'), c: '--form' },
    { k: 'none', label: L('Not started yet', 'لم يبدأ بعد'), s: L('Not started', 'لم يبدأ'), c: 'ghost' },
  ];
  const w = curWin();
  return [
    { k: 'built', label: L('Built: concrete cast', 'منفّذ: تم صب الخرسانة'), s: L('Built (cast)', 'منفّذ (مصبوب)'), c: '--built' },
    { k: 'form', label: L('Formwork or blocks', 'الشدات أو البلوك'), s: L('Formwork or blocks', 'الشدات أو البلوك'), c: '--form' },
    { k: 'rebar', label: L('Steel fixing, or fixed and waiting for concrete', 'تركيب الحديد، أو جاهز بانتظار الصب'), s: L('Steel fixing', 'تركيب الحديد'), c: '--rebar' },
    { k: 'cast', label: L('Being cast', 'جارٍ الصب'), s: L('Being cast', 'جارٍ الصب'), c: '--cast' },
    ...(S.mode === 'status' ? [{ k: 'next', label: L(`Planned by ${fmtD(w.to)} (${w.name})`, `مخطط حتى ${fmtD(w.to)} (${w.name})`), s: L(`Planned by ${fmtD(w.to)}`, `مخطط حتى ${fmtD(w.to)}`), c: '--next' }] : []),
    { k: 'none', label: S.mode === 'time' ? L('Not started on this date', 'لم يبدأ في هذا التاريخ') : L('Not started yet', 'لم يبدأ بعد'), s: L('Not started', 'لم يبدأ'), c: 'ghost' },
    { k: 'nolink', label: T_NOPROG(), s: L('Not in the programme', 'خارج البرنامج'), c: 'ghost' },
  ];
}
function classOf(w) { // the legend key of a work item for the current view
  if (S.hl) return S.hl.map.has(w.key) ? 'hl' + S.hl.map.get(w.key) : 'dim';
  if (sleeveOn()) return 'dim';
  if (weekOn()) { // the coming work in its week's colour, with what is already cast in green around it
    const o = S.pinMap?.get(w.key); return siteState(w).s === 'built' ? 'wkbuilt' : o ? 'wk' + o.group : 'dim';
  }
  if (delayOn()) { const o = S.pinMap?.get(w.key); return o ? o.group : 'dim'; }
  if (changeOn()) { const o = S.pinMap?.get(w.key); return o ? o.group : siteState(w).s === 'built' ? 'chbefore' : 'dim'; }
  if (S.mode === 'pva') return pva(w).s;
  if (S.mode === 'cost') {
    const st = itemState(w, a => a.act).s, to = windows().three.to + DAY; if (st === 'nolink') return st;
    return st === 'built' ? 'cbuilt' : st === 'prog' ? 'cprog' : linked(w).some(a => plannedAt(a, to) > 0) ? 'cnext' : 'clater';
  }
  if (S.mode === 'status') { const st = siteState(w).s; return st === 'built' ? st : st === 'prog' ? 'notcast' : 'none'; }
  return stKey(timeState(w, S.t));
}

/* ---------- Model loading ---------- */
// Fetch JSON and report how much has arrived, for the loading bar.
async function fetchJsonProgress(url, expected, onp) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(L(`${url.replace('./', '')} could not be loaded (${r.status})`, `تعذّر تحميل ${url.replace('./', '')} (${r.status})`));
  const len = +r.headers.get('content-length') || 0;
  const total = !r.headers.get('content-encoding') && len ? len : expected;
  if (!r.body || !r.body.getReader) { const j = await r.json(); onp(1); return j; }
  const rd = r.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onp(Math.min(0.99, got / total)); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  onp(1);
  return JSON.parse(new TextDecoder().decode(all));
}
async function loadModel(onp = () => {}) {
  const layer = LAYERS.find(l => l.on); // one layer today; extra layers would be read here and appended the same way
  const mj = await fetchJsonProgress(layer.file, layer.bytes, onp);
  let buf;
  if (mj.bin) { const raw = atob(mj.bin); const u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i); buf = u8.buffer; delete mj.bin; }
  else buf = await fetch('./model.bin').then(r => { if (!r.ok) throw new Error('model.bin ' + r.status); return r.arrayBuffer(); });
  const H = mj.header, [ox, oy, oz] = H.origin;
  const q = new Uint16Array(buf, 0, H.vertexCount * 3), li = new Uint16Array(buf, H.posBytes, H.indexCount);
  const pos = new Float32Array(H.vertexCount * 3);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < H.vertexCount; i++) {
    const x = q[3 * i] * H.unit + ox, y = q[3 * i + 1] * H.unit + oy, z = q[3 * i + 2] * H.unit + oz;
    pos[3 * i] = x; pos[3 * i + 1] = z; pos[3 * i + 2] = -y;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minY) minY = z; if (z > maxY) maxY = z; if (-y < minZ) minZ = -y; if (-y > maxZ) maxZ = -y;
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  for (let i = 0; i < H.vertexCount; i++) { pos[3 * i] -= cx; pos[3 * i + 2] -= cz; }
  const gidx = new Uint32Array(H.indexCount);
  const els = mj.elements, lv = Object.fromEntries((mj.info?.levels || []).map(l => [l.name, l.elev]));
  els.forEach((e, n) => {
    for (let j = 0; j < e.in; j++) gidx[e.io + j] = e.vo + li[e.io + j];
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (let v = e.vo; v < e.vo + e.vn; v++) for (let k = 0; k < 3; k++) { const c = pos[3 * v + k]; if (c < a[k]) a[k] = c; if (c > b[k]) b[k] = c; }
    e.min = a; e.max = b; e.n = n; e.layer = layer.k;
    e.m3 = NOT_CONCRETE.test(e.t || '') ? 0 : (+e.v || 0);
    e.w = groupOf(e, lv); const w = WORK[e.w]; if (w) { w.els.push(n); w.m3 += e.m3; }
  });
  return { info: mj.info, H, pos, gidx, els, layers: [layer.k], cx, cz, box: { minX: minX - cx, maxX: maxX - cx, minY, maxY, minZ: minZ - cz, maxZ: maxZ - cz } };
}

/* ---------- Three.js scene ---------- */
function initThree() {
  const canvas = $('#c');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
  catch (e) { throw new Error(L('This browser could not start 3D graphics (WebGL).', 'تعذّر على هذا المتصفح تشغيل الرسوم ثلاثية الأبعاد (WebGL).')); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
  controls.maxPolarAngle = Math.PI * 0.98; controls.minDistance = 2; controls.maxDistance = 220;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(30, 50, 40); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(-40, 20, -30); scene.add(fill);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3));
  g.setIndex(new THREE.BufferAttribute(M.gidx, 1));
  g.computeVertexNormals();
  const colors = new Float32Array(M.pos.length);
  const colAttr = new THREE.BufferAttribute(colors, 3); colAttr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('color', colAttr);
  const idx = new THREE.BufferAttribute(new Uint32Array(M.gidx.length), 1); idx.setUsage(THREE.DynamicDrawUsage);
  g.setIndex(idx);
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.14, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new THREE.Mesh(g, [solidMat, ghostMat]);
  scene.add(mesh);

  // feature edges: built in small batches after the first picture, so the model shows sooner on phones
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.32 });
  const edgeGhostMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.09, depthWrite: false });

  // selection overlay
  const selGeo = new THREE.BufferGeometry();
  selGeo.setAttribute('position', g.getAttribute('position'));
  selGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
  const selMesh = new THREE.Mesh(selGeo, new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.42, depthTest: false }));
  selMesh.renderOrder = 10; scene.add(selMesh);

  three = { renderer, scene, camera, controls, mesh, g, colors, colAttr, idx, edges: null, eGeo: null, eIdx: null, edgeRange: null, edgeMat, edgeGhostMat, selMesh, selGeo, triOwner: new Int32Array(M.gidx.length / 3), solidMat, ghostMat, need: true };
  controls.addEventListener('change', () => { three.need = true; }); controls.addEventListener('start', () => { three.home = false; });
  applyTheme();
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  const ro = new ResizeObserver(resize); ro.observe($('#stage')); ro.observe($('#tl')); resize();
  fitView('3d', false);
  const loop = () => {
    requestAnimationFrame(loop);
    controls.update();
    if (three.need) { three.need = false; renderer.render(scene, camera); placeTags(); placeCallouts(); placeWhTags(); }
  };
  loop();
  setupPicking(canvas);
  setTimeout(buildEdges, 60);
}
async function buildEdges() {
  const edgePos = []; const edgeRange = new Array(M.els.length);
  let ev = 0, t = performance.now();
  for (const e of M.els) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(M.pos.subarray(e.vo * 3, (e.vo + e.vn) * 3), 3));
    const local = new Uint32Array(e.in); for (let j = 0; j < e.in; j++) local[j] = M.gidx[e.io + j] - e.vo;
    sg.setIndex(new THREE.BufferAttribute(local, 1));
    const eg = new THREE.EdgesGeometry(sg, 28);
    const p = eg.getAttribute('position').array;
    edgeRange[e.n] = [ev, p.length / 3];
    for (let k = 0; k < p.length; k++) edgePos.push(p[k]);
    ev += p.length / 3;
    sg.dispose(); eg.dispose();
    if (performance.now() - t > 30) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); } // keep the page responsive
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePos), 3));
  const eIdx = new THREE.BufferAttribute(new Uint32Array(ev), 1); eIdx.setUsage(THREE.DynamicDrawUsage);
  eGeo.setIndex(eIdx);
  const edges = new THREE.LineSegments(eGeo, [three.edgeMat, three.edgeGhostMat]);
  three.scene.add(edges);
  Object.assign(three, { edges, eGeo, eIdx, edgeRange });
  if (window.__4d.timing) window.__4d.timing.edges = Math.round(performance.now() - window.__4d.t0);
  paint();
}
// Keep the model clear of the timeline bar: shift the view up by the bar's height.
function resize() {
  if (!three) return;
  const stage = $('#stage'); const { renderer, camera } = three;
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  const tl = $('#tl');
  const bar = tl.classList.contains('on') ? tl.offsetHeight + 12 : 0;
  stage.style.setProperty('--tlh', bar + 'px');
  // the camera's own view is the free area: above the timeline bar, left of the week labels and, on a phone, below the box (v23)
  const right = calloutCol(w) ? calloutCol(w) + 24 : 0, top = three.top = stampPad(h), was = camera.aspect;
  const fw = w - right, fh = (bar < h * 0.6 ? h - bar : h) - top;
  if (fw < w || fh < h) { camera.aspect = fw / Math.max(1, fh); camera.setViewOffset(fw, fh, AR() ? fw - w : 0, -top, w, h); }
  else { camera.clearViewOffset(); camera.aspect = w / Math.max(1, h); }
  camera.updateProjectionMatrix(); three.need = true;
  if (three.home && narrow() && Math.abs(camera.aspect - was) > 0.02) fitView('3d', false); // not moved by hand yet: fit it again
  if (whYard) for (const a of whYard.anchors) a.w = 0; // warehouse labels: measure again (the phone layout is narrower)
}
// v23: on a phone the box at the top covered the upper floors, where the coming work is: how much of the height the model leaves for it.
function stampPad(h) {
  if (!narrow() || S.mode === 'time' || storeOn()) return 0;
  const st = $('#stamp'); return st.offsetHeight ? Math.round(Math.min(h * 0.3, st.offsetTop + st.offsetHeight + 8)) : 0;
}
function applyTheme() {
  if (!three) return;
  const bg = new THREE.Color(); bg.setStyle(css('--stage'), THREE.SRGBColorSpace);
  three.scene.background = bg;
  const dark = bg.getHSL({}).l < 0.4;
  for (const k in colorCache) delete colorCache[k];
  three.edgeMat.color.set(dark ? 0xe8ebed : 0x1b1d1f); three.edgeGhostMat.color.set(dark ? 0xe8ebed : 0x1b1d1f);
  three.edgeMat.opacity = dark ? 0.22 : 0.32; three.edgeGhostMat.opacity = dark ? 0.08 : 0.09;
  three.ghostMat.opacity = dark ? 0.12 : 0.14;
  three.selMesh.material.color.set(dark ? 0xffffff : 0x111316); three.selMesh.material.opacity = dark ? 0.5 : 0.42;
  three.dark = dark;
  if (MEP) MEP.selMesh.material.color.copy(three.selMesh.material.color);
  if (DATA) paint();
  three.need = true;
}
function fitView(kind, animate = true) {
  const b = M.box;
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ);
  const target = new THREE.Vector3(0, (b.minY + b.maxY) / 2 - 1, 0);
  const dir = (kind === 'top' ? new THREE.Vector3(0.001, 1, 0.0001) : new THREE.Vector3(0.95, 0.62, 1.05)).normalize();
  const narrow = three.camera.aspect < 1.1 ? 1.1 / three.camera.aspect : 1; // portrait screens need more room left and right
  const dist = size * (kind === 'top' ? 1.55 : 1.65) * narrow;
  moveCamera(target.clone().add(dir.multiplyScalar(dist)), target, animate); three.home = kind === '3d';
}
let camAnim = null;
function moveCamera(pos, target, animate = true) {
  const { camera, controls } = three; three.home = false; cancelAnimationFrame(camAnim);
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(pos); controls.target.copy(target); controls.update(); three.need = true; return; }
  const p0 = camera.position.clone(), t0 = controls.target.clone(), start = performance.now(), dur = 650;
  cancelAnimationFrame(camAnim);
  const step = now => {
    const k = Math.min(1, (now - start) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); controls.update(); three.need = true;
    if (k < 1) camAnim = requestAnimationFrame(step);
  };
  camAnim = requestAnimationFrame(step);
}
function flyToBox(points) { // points: THREE.Vector3 list
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (const q of points) { const c = [q.x, q.y, q.z]; for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], c[k]); b[k] = Math.max(b[k], c[k]); } }
  const c = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const size = Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2], 4);
  const dir = three.camera.position.clone().sub(three.controls.target).normalize();
  moveCamera(c.clone().add(dir.multiplyScalar(size * 1.7 + 4)), c);
}
function flyToElements(list) {
  if (!list.length) return;
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (const n of list) { const e = M.els[n]; for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], e.min[k]); b[k] = Math.max(b[k], e.max[k]); } }
  const c = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const size = Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2], 4);
  const dir = three.camera.position.clone().sub(three.controls.target).normalize();
  moveCamera(c.clone().add(dir.multiplyScalar(size * 1.9 + 4)), c);
}

/* ---------- Painting ---------- */
const colorCache = {};
function colorFor(key, defs) {
  let v;
  if (key.startsWith('hl')) v = css(key.slice(2));
  else { const def = defs ? defs.get(key) : legendDefs().find(d => d.k === key); v = !def || def.c === 'ghost' ? css('--ghost') : css(def.c); }
  if (!colorCache[v]) { const c = new THREE.Color(); c.setStyle(v, THREE.SRGBColorSpace); colorCache[v] = c; }
  return colorCache[v];
}
function floorVisible(pkgKey) {
  if (S.floor === 'ALL') return true;
  const i = PKG[pkgKey].i, f = PKG[S.floor].i;
  return S.only ? i === f : i <= f;
}
function paint() {
  if (!three || !DATA) return;
  if (whYard) whYard.g.visible = storeOn();
  if (RBG && !virtOn()) { RBG.lines.visible = false; RBG.sel.visible = false; }
  if (storeOn()) { paintStore(); return; }
  if (virtOn()) { paintVirtual(); return; }
  if (coordOn()) { paintCoord(); return; }
  three.ghostMat.opacity = three.dark ? 0.12 : 0.14;
  setStrClip(null); if (three.csleeves) three.csleeves.visible = false;
  sleeveStatus();
  S.pins = sleeveOn() ? svPins() : weekOn() ? weekItems() : delayOn() ? delayItems() : changeOn() ? changeItems() : null;
  S.pinMap = S.pins ? new Map(S.pins.map(o => [o.w.key, o])) : null;
  const solid = [], ghost = [];
  const counts = {};
  const { colors } = three, defs = new Map(legendDefs().map(d => [d.k, d]));
  S.elKey = new Map(); // the key each element shows, for its card
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const key = classOf(w); counts[key] = (counts[key] || 0) + w.els.length;
    for (const n of w.els) S.elKey.set(n, key);
    const asked = (S.hl && S.hl.map.has(w.key)) || (S.focus && S.focus.has(w.key));
    const soonPour = !S.hl && !S.focus && !S.legendFilter && svSoonOn() && S.pinMap.has(w.key); // "Coming up": the pours the sleeves go in
    if (w.wp && !S.wp && !asked) continue;
    if (!floorVisible(w.pkg) && !asked) continue;
    for (const n of w.els) {
      const ghostKey = key === 'none' || key === 'notdue' || key === 'nolink' || key === 'dim';
      let vis;
      if (S.hl) vis = asked ? 1 : 2;
      else if (S.focus) vis = asked ? 1 : 2;
      else if (S.legendFilter) vis = S.legendFilter === key ? 1 : 2;
      else if (soonPour) vis = 1;
      else vis = ghostKey ? (S.ghost ? 2 : 0) : 1;
      if (vis === 0) continue;
      const col = colorFor(key, defs), e = M.els[n];
      for (let v = e.vo; v < e.vo + e.vn; v++) { colors[3 * v] = col.r; colors[3 * v + 1] = col.g; colors[3 * v + 2] = col.b; }
      (vis === 1 ? solid : ghost).push(n);
    }
  }
  drawStr(solid, ghost);
  paintSleeves(counts, defs);
  S.counts = counts;
  renderLegend();
  paintSelection();
  paintMep();
}
// The structure's index buffer: solid elements first, then the see-through ones; the edges the same way.
function drawStr(solid, ghost) {
  const idx = three.idx.array, own = three.triOwner; let p = 0;
  const pushEl = n => { const e = M.els[n]; for (let j = 0; j < e.in; j++) idx[p + j] = M.gidx[e.io + j]; own.fill(n, p / 3, (p + e.in) / 3); p += e.in; };
  solid.forEach(pushEl); const solidEnd = p; ghost.forEach(pushEl);
  three.g.clearGroups(); three.g.addGroup(0, solidEnd, 0); three.g.addGroup(solidEnd, p - solidEnd, 1);
  three.g.setDrawRange(0, p);
  three.idx.needsUpdate = true; three.colAttr.needsUpdate = true;
  if (three.eIdx) {
    const eIdx = three.eIdx.array; let q = 0;
    const pushEdge = n => { const [o, c] = three.edgeRange[n]; for (let j = 0; j < c; j++) eIdx[q + j] = o + j; q += c; };
    solid.forEach(pushEdge); const eSolidEnd = q; ghost.forEach(pushEdge);
    three.eGeo.clearGroups(); three.eGeo.addGroup(0, eSolidEnd, 0); three.eGeo.addGroup(eSolidEnd, q - eSolidEnd, 1);
    three.eGeo.setDrawRange(0, q); three.eIdx.needsUpdate = true;
  }
  three.need = true;
}
// Sleeves: one instanced cylinder each, shown only in the sleeve view, coloured by status.
function placeSleeves() { // Revit (x, y, z) in metres -> the 3D view (x, z, -y), centred like the model
  const up = new THREE.Vector3(0, 1, 0), byId = new Map(M.els.map(e => [e.id, e]));
  for (const s of SLV.list) {
    const host = (s.hosts || []).map(id => byId.get(id)).find(e => e && WORK[e.w]);
    if (host) s.pour = host.w; // the pour of its host, as the planner groups it (v16)
    const [x, y, z] = s.c, a = s.ax || [0, 0, 1];
    s.p3 = new THREE.Vector3(x - M.cx, z, -y - M.cz);
    s.q3 = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(a[0], a[2], -a[1]).normalize());
    const r = Math.max(0.11, s.dia / 1000 * 1.25); // drawn at 2.5 times the diameter, so it shows on the whole building
    s.s3 = new THREE.Vector3(r, Math.max(0.2, +s.len || 0) + 0.16, r);
  }
}
function buildSleeveMesh() {
  if (!SLV.list.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 18, 1, false), new THREE.MeshLambertMaterial({ color: 0xffffff }), SLV.list.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1)); // makes the colour buffer
  mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 4;
  three.scene.add(mesh); three.sleeves = mesh;
}
const _m4 = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0), _sc = new THREE.Vector3();
function paintSleeves(counts, defs) {
  const mesh = three && three.sleeves; if (!mesh) return;
  const on = sleeveOn(); mesh.visible = on; SLV.shown = [];
  if (!on) return;
  const only = svSoonOn() ? new Set((S.pins || []).flatMap(o => o.idx)) : null; // "Coming up": the other sleeves are hidden and not counted
  SLV.list.forEach((s, i) => {
    const g = only && !only.has(i) ? null : SV_GROUP[SLV.status[i]?.s];
    if (g) counts[g] = (counts[g] || 0) + 1;
    const show = !!g && floorVisible(s.pour.split('/')[0]) && (!S.legendFilter || S.legendFilter === g) && (!S.focus || S.focus.has(s.pour));
    SLV.shown[i] = show;
    if (!show) { mesh.setMatrixAt(i, _zero); return; }
    const sel = i === S.selSleeve;
    _m4.compose(s.p3, s.q3, _sc.copy(s.s3).multiplyScalar(sel ? 1.5 : 1));
    mesh.setMatrixAt(i, _m4); mesh.setColorAt(i, sel ? three.selMesh.material.color : colorFor(g, defs));
  });
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; three.need = true;
}
function pickSleeve(x, y, w, h) { // the sleeve nearest the tap on screen, within a finger's width
  const v = new THREE.Vector3(); let best = -1, bd = 18;
  SLV.list.forEach((s, i) => {
    if (!SLV.shown[i]) return;
    v.copy(s.p3).project(three.camera); if (v.z > 1) return;
    const d = Math.hypot((v.x + 1) / 2 * w - x, (1 - v.y) / 2 * h - y); if (d < bd) { bd = d; best = i; }
  });
  return best;
}
function paintSelection() {
  if (RBG) rbPaintSel(); // the Virtual warehouse: the chosen element's bars
  const n = S.sel;
  if (n < 0) { three.selGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1)); three.need = true; return; }
  const e = M.els[n]; const a = new Uint32Array(e.in);
  for (let j = 0; j < e.in; j++) a[j] = M.gidx[e.io + j];
  three.selGeo.setIndex(new THREE.BufferAttribute(a, 1)); three.need = true;
}

/* ---------- Coordination: the structure in concrete grey with the MEP models in their Revit system colours ----------
   mep.json is made from the Revit MEP models (build/mep: export_mep.py in Revit, then build_mep.py). MEP has no
   programme yet, so it is shown as modelled. Pipes, ducts, conduits and trays come as centre lines with their size and
   are drawn here as tubes and boxes; fittings as short pieces to each of their ends; fixtures and equipment as their
   own triangles, or as a box when the family is heavy (lights, sockets and other small electrical items). */
const MEP_FILE = './mep.json', MEP_BYTES = 2500000; // bytes: for the loading bar
let MEP = null, mepLoad = null;
const coordOn = () => S.mode === 'coord';
const mstr = i => (MEP && i != null && i >= 0 ? MEP.strs[i] : '') || '';
const discName = d => L(d.name, d.ar);
const rgbCss = c => `rgb(${c[0]} ${c[1]} ${c[2]})`;
function loadMep() {
  if (MEP) return Promise.resolve(MEP);
  if (!mepLoad) {
    S.mepErr = null; S.mepPct = 0; let last = 0;
    mepLoad = fetchJsonProgress(MEP_FILE, MEP_BYTES, f => {
      S.mepPct = f; const now = performance.now();
      if (coordOn() && now - last > 150) { last = now; renderStamp(); renderCoordSec(); }
    }).then(j => { MEP = buildMep(j); S.mepPct = null; return MEP; })
      .catch(err => { console.error(err); mepLoad = null; S.mepPct = null; S.mepErr = err.message || String(err); throw err; });
  }
  return mepLoad;
}
function buildMep(j) {
  const raw = atob(j.bin); const u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const H = j.header, q = new Uint16Array(u8.buffer, 0, H.vertexCount * 3), li = new Uint16Array(u8.buffer, H.posBytes, H.indexCount);
  const [ox, oy, oz] = j.origin, U = j.unit || 0.001;
  const els = j.els, R = j.segR, B = j.segB, SIDES = 8;
  const segsR = els.map(() => []), segsB = els.map(() => []);
  for (let s = 0; s < R.length; s += 8) segsR[R[s]].push(s);
  for (let s = 0; s < B.length; s += 12) segsB[B[s]].push(s);
  let nv = 0, ni = 0;
  els.forEach((e, n) => { nv += segsR[n].length * SIDES * 2 + segsB[n].length * 16 + (e.m ? e.m[1] : 0); ni += segsR[n].length * SIDES * 6 + segsB[n].length * 24 + (e.m ? e.m[3] : 0); });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  const cols = j.cols.map(c => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace));
  // Revit (x, y, z) in mm from the file's origin -> the 3D view (x, z, -y), centred like the structure
  const vx = x => ox + x * U - M.cx, vy = z => oz + z * U, vz = y => -(oy + y * U) - M.cz;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c3 = new THREE.Vector3(), d = new THREE.Vector3(), u1 = new THREE.Vector3(), u2 = new THREE.Vector3(),
    w = new THREE.Vector3(), h = new THREE.Vector3(), nrm = new THREE.Vector3(), tmp = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);
  let v = 0, t = 0;
  const put = (p, n) => { pos[3 * v] = p.x; pos[3 * v + 1] = p.y; pos[3 * v + 2] = p.z; nor[3 * v] = n.x; nor[3 * v + 1] = n.y; nor[3 * v + 2] = n.z; v++; };
  const perp = (dir, out) => out.crossVectors(dir, Math.abs(dir.y) < 0.9 ? UP : SIDE).normalize();
  els.forEach((e, n) => {
    e.vo = v; e.io = t; e.n = n;
    for (const s of segsR[n]) { // a tube with 8 sides
      a.set(vx(R[s + 1]), vy(R[s + 3]), vz(R[s + 2])); b.set(vx(R[s + 4]), vy(R[s + 6]), vz(R[s + 5]));
      const r = Math.max(R[s + 7] / 10000, 0.004), base = v;
      d.subVectors(b, a); if (d.lengthSq() < 1e-10) d.set(0, 1, 0); d.normalize(); perp(d, u1); u2.crossVectors(d, u1).normalize();
      for (let k = 0; k < SIDES; k++) {
        const ang = k / SIDES * Math.PI * 2;
        nrm.copy(u1).multiplyScalar(Math.cos(ang)).addScaledVector(u2, Math.sin(ang));
        put(tmp.copy(a).addScaledVector(nrm, r), nrm); put(tmp.copy(b).addScaledVector(nrm, r), nrm);
      }
      for (let k = 0; k < SIDES; k++) {
        const i0 = base + 2 * k, i1 = i0 + 1, i2 = base + 2 * ((k + 1) % SIDES), i3 = i2 + 1;
        idx[t++] = i0; idx[t++] = i2; idx[t++] = i1; idx[t++] = i1; idx[t++] = i2; idx[t++] = i3;
      }
    }
    for (const s of segsB[n]) { // a box: width along the connector's x direction, height across
      a.set(vx(B[s + 1]), vy(B[s + 3]), vz(B[s + 2])); b.set(vx(B[s + 4]), vy(B[s + 6]), vz(B[s + 5]));
      const hw = Math.max(B[s + 7] / 2000, 0.004), hh = Math.max(B[s + 8] / 2000, 0.004);
      d.subVectors(b, a); if (d.lengthSq() < 1e-10) d.set(0, 1, 0); d.normalize();
      w.set(B[s + 9] / 1000, B[s + 11] / 1000, -B[s + 10] / 1000); w.addScaledVector(d, -w.dot(d));
      if (w.lengthSq() < 1e-6) perp(d, w); w.normalize(); h.crossVectors(d, w).normalize();
      for (const [N, hn, T, ht, sg] of [[w, hw, h, hh, 1], [w, hw, h, hh, -1], [h, hh, w, hw, 1], [h, hh, w, hw, -1]]) {
        nrm.copy(N).multiplyScalar(sg); const base = v;
        put(tmp.copy(a).addScaledVector(N, sg * hn).addScaledVector(T, -ht), nrm); put(tmp.copy(a).addScaledVector(N, sg * hn).addScaledVector(T, ht), nrm);
        put(tmp.copy(b).addScaledVector(N, sg * hn).addScaledVector(T, -ht), nrm); put(tmp.copy(b).addScaledVector(N, sg * hn).addScaledVector(T, ht), nrm);
        idx[t++] = base; idx[t++] = base + 2; idx[t++] = base + 1; idx[t++] = base + 1; idx[t++] = base + 2; idx[t++] = base + 3;
      }
    }
    if (e.m) { // the family's own triangles
      const [mvo, mvn, mio, min] = e.m, base = v;
      for (let k = 0; k < mvn; k++) { const qi = 3 * (mvo + k); pos[3 * v] = vx(q[qi]); pos[3 * v + 1] = vy(q[qi + 2]); pos[3 * v + 2] = vz(q[qi + 1]); v++; }
      for (let k = 0; k < min; k += 3) {
        const i0 = base + li[mio + k], i1 = base + li[mio + k + 1], i2 = base + li[mio + k + 2];
        idx[t++] = i0; idx[t++] = i1; idx[t++] = i2;
        a.fromArray(pos, 3 * i0); b.fromArray(pos, 3 * i1); c3.fromArray(pos, 3 * i2);
        nrm.crossVectors(d.subVectors(b, a), tmp.subVectors(c3, a));
        for (const ii of [i0, i1, i2]) { nor[3 * ii] += nrm.x; nor[3 * ii + 1] += nrm.y; nor[3 * ii + 2] += nrm.z; }
      }
      for (let k = base; k < v; k++) { const l = Math.hypot(nor[3 * k], nor[3 * k + 1], nor[3 * k + 2]) || 1; nor[3 * k] /= l; nor[3 * k + 1] /= l; nor[3 * k + 2] /= l; }
    }
    e.vn = v - e.vo; e.in = t - e.io;
    const c = cols[e.k], mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let k = e.vo; k < v; k++) {
      col[3 * k] = c.r; col[3 * k + 1] = c.g; col[3 * k + 2] = c.b;
      for (let x = 0; x < 3; x++) { const p = pos[3 * k + x]; if (p < mn[x]) mn[x] = p; if (p > mx[x]) mx[x] = p; }
    }
    e.min = mn; e.max = mx;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const draw = new THREE.BufferAttribute(new Uint32Array(ni), 1); draw.setUsage(THREE.DynamicDrawUsage); g.setIndex(draw);
  g.setDrawRange(0, 0); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.visible = false; three.scene.add(mesh);
  const selGeo = new THREE.BufferGeometry(); selGeo.setAttribute('position', g.getAttribute('position')); selGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
  const selMesh = new THREE.Mesh(selGeo, new THREE.MeshBasicMaterial({ color: three.selMesh.material.color.clone(), transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide }));
  selMesh.renderOrder = 11; selMesh.visible = false; three.scene.add(selMesh);
  // colour key: one row per colour in each discipline, named by its most common system type (or category)
  const sv = i => i != null && i >= 0 ? j.strs[i] : '';
  const rows = new Map();
  for (const e of els) {
    const key = e.d + ':' + e.k; let x = rows.get(key);
    if (!x) { x = { d: e.d, k: e.k, n: 0, names: new Map() }; rows.set(key, x); }
    x.n++; const nm = sv(e.st) || sv(e.c); x.names.set(nm, (x.names.get(nm) || 0) + 1);
  }
  const legend = [...rows.values()].map(x => ({ d: x.d, k: x.k, n: x.n, label: [...x.names.entries()].sort((p, r) => r[1] - p[1])[0][0] })).sort((p, r) => p.d - r.d || r.n - p.n);
  const discCols = j.discs.map((_, i) => legend.filter(x => x.d === i).slice(0, 4).map(x => j.cols[x.k]));
  three.renderer.localClippingEnabled = true;
  return { j, els, discs: j.discs, strs: j.strs, cols: j.cols, g, mesh, full: idx, draw, own: new Int32Array(ni / 3), selGeo, selMesh, legend, discCols, shown: j.discs.map(() => 0), clip: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0) };
}
// With a floor chosen, the view is cut like a Revit section box (Nabhani, 2 Dec 2026): Ground, First, Second, Roof and
// Foundations are cut just above that floor's own slab, which is drawn see-through, so the MEP under it and the
// sleeves in it show. The basement has no slab of its own: it is cut at L00, under the ground floor slab.
const FLOOR_SLAB = { SB: 'B00', GF: 'L00', '1ST': 'L01', '2ND': 'L02', RF: 'TRL' };
const MEP_ZONE = 2.2; // m under a slab's top: beams, ceiling void and lights
const levelElev = name => M?.info?.levels?.find(l => l.name === name)?.elev ?? null;
function coordCut() { // { top, slab, lv }: the height of the cut, and whether the chosen floor's slab is what it shows
  if (!coordOn() || S.floor === 'ALL') return null;
  const lv = FLOOR_SLAB[S.floor] || 'L00', e = levelElev(lv);
  return e == null ? null : { top: e + 0.05, slab: !!FLOOR_SLAB[S.floor], lv };
}
const strClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
function setStrClip(top) { // the structure is cut at the same height as the MEP
  if (!three) return;
  three.renderer.localClippingEnabled = true;
  const planes = top == null ? [] : [strClip.set(strClip.normal, top)];
  for (const m of [three.solidMat, three.ghostMat, three.edgeMat, three.edgeGhostMat, three.selMesh.material]) if (m.clippingPlanes?.length !== planes.length || planes.length) m.clippingPlanes = planes;
  three.need = true;
}
function coordFloorText() {
  const c = coordCut(); if (!c) return '';
  if (!c.slab) return L('The basement up to the L00 slab, with its MEP', 'القبو حتى بلاطة L00، مع أعمال MEP فيه');
  return L(`The ${c.lv} slab (${PKG[S.floor].long.toLowerCase()}), see-through, with the MEP under it and its sleeves`, `بلاطة ${c.lv} (${PKG[S.floor].longAr})، شفافة، مع أعمال MEP تحتها والجلب فيها`);
}
// Sleeves in the chosen floor's slab and beams, drawn 1.4 times their size, so each pipe can be seen passing through one.
const CSLV_COL = () => three.dark ? 0xffd60a : 0xb88600;
const coordSlvOn = () => { const c = coordCut(); return !!(c && c.slab && !S.cSlvOff && SLV.list.length && S.mepSys == null && S.mepCol == null); };
const slvFloor = i => SLV.list[i]?.pour.split('/')[0];
function paintCoordSleeves() {
  const on = coordSlvOn();
  if (on && !three.csleeves) {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, false), new THREE.MeshLambertMaterial({ color: 0xffffff }), SLV.list.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    mesh.frustumCulled = false; mesh.renderOrder = 4; three.scene.add(mesh); three.csleeves = mesh;
  }
  const mesh = three.csleeves; S.cSlvN = 0;
  if (!mesh) return;
  mesh.visible = on; if (!on) return;
  const col = new THREE.Color(CSLV_COL());
  SLV.list.forEach((sv, i) => {
    const show = slvFloor(i) === S.floor;
    SLV.shown[i] = show;
    if (!show) { mesh.setMatrixAt(i, _zero); return; }
    S.cSlvN++;
    const sel = i === S.selSleeve, r = Math.max(0.06, (+sv.dia || 100) / 2000 * 1.4) * (sel ? 1.3 : 1); // a little larger than real, to find them
    _m4.compose(sv.p3, sv.q3, _sc.set(r, Math.max(0.2, +sv.len || 0) + 0.16, r));
    mesh.setMatrixAt(i, _m4); mesh.setColorAt(i, sel ? three.selMesh.material.color : col);
  });
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; three.need = true;
}

function paintMep() {
  if (!MEP || !three) return;
  const on = coordOn(); MEP.mesh.visible = on;
  const shown = MEP.discs.map(() => 0);
  if (on) {
    const out = MEP.draw.array, own = MEP.own; let p = 0;
    const cut = coordCut();
    for (const e of MEP.els) {
      if (S.mepOff.has(MEP.discs[e.d].k) || (cut && e.min[1] >= cut.top)) continue; // with a cut: everything that reaches below it
      if (cut?.slab && e.max[1] < cut.top - MEP_ZONE) continue; // under a slab: what runs in the 2.2 m below it or through it
      if (S.mepCol != null && e.k !== S.mepCol) continue;
      if (S.mepSys != null && e.s !== S.mepSys) continue;
      shown[e.d]++;
      out.set(MEP.full.subarray(e.io, e.io + e.in), p); own.fill(e.n, p / 3, (p + e.in) / 3); p += e.in;
    }
    MEP.g.setDrawRange(0, p); MEP.draw.needsUpdate = true;
    const planes = cut ? [MEP.clip.set(MEP.clip.normal, cut.top)] : [];
    MEP.mesh.material.clippingPlanes = planes; MEP.selMesh.material.clippingPlanes = planes;
  }
  MEP.shown = shown;
  paintMepSel();
}
function paintMepSel() {
  if (!MEP || !three) return;
  const e = coordOn() && S.mepSel >= 0 ? MEP.els[S.mepSel] : null;
  MEP.selMesh.visible = !!e;
  MEP.selGeo.setIndex(new THREE.BufferAttribute(e ? MEP.full.slice(e.io, e.io + e.in) : new Uint32Array(0), 1));
  three.need = true;
}
function selectMep(n) {
  S.mepSel = n;
  if (S.sel >= 0) { S.sel = -1; paintSelection(); }
  paintMepSel(); renderCard();
  if (n >= 0 && guideStep === GUIDE.length - 1) closeGuide();
}
// The structure in coordination: every element in concrete grey (or see-through), by floor like the other views.
function paintCoord() {
  const solid = [], ghost = [];
  const { colors } = three, grey = colorFor('hl--concrete'), cut = coordCut();
  for (const w of Object.values(WORK)) {
    if (!w.els.length || (w.wp && !S.wp) || !floorVisible(w.pkg)) continue;
    const see = S.strSee || (cut?.slab && w.pkg === S.floor);
    for (const n of w.els) {
      const e = M.els[n];
      if (cut && e.min[1] >= cut.top - 0.02) continue; // wholly above the cut
      for (let v = e.vo; v < e.vo + e.vn; v++) { colors[3 * v] = grey.r; colors[3 * v + 1] = grey.g; colors[3 * v + 2] = grey.b; }
      (see ? ghost : solid).push(n);
    }
  }
  three.ghostMat.opacity = S.strSee ? (three.dark ? 0.2 : 0.26) : cut?.slab ? (three.dark ? 0.3 : 0.34) : (three.dark ? 0.12 : 0.14);
  drawStr(solid, ghost);
  setStrClip(cut ? cut.top : null);
  S.elKey = new Map(); S.counts = {}; S.pins = null; S.pinMap = null;
  paintSleeves({}, new Map());
  paintCoordSleeves();
  paintMep();
  renderLegend();
  paintSelection();
}
// Fly to the chosen floor, looking down at it from a corner like the Revit 3D views.
function coordFly() { // frame the chosen floor, seen from above at an angle, like a Revit 3D view with a section box
  if (!three) return;
  if (S.floor === 'ALL') { fitView('3d'); return; }
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  const add = (e, plan) => { for (let k = 0; k < 3; k++) if (!plan || k !== 1) { a[k] = Math.min(a[k], e.min[k]); b[k] = Math.max(b[k], e.max[k]); } };
  const cut = coordCut();
  for (const w of Object.values(WORK)) if (w.pkg === S.floor) w.els.forEach(n => { const e = M.els[n]; if (!cut || e.min[1] < cut.top) add(e, !!cut?.slab); });
  if (cut?.slab) { a[1] = cut.top - 3.6; b[1] = cut.top; } // the slab and the storey under it, where its MEP runs
  else {
    const strY = a[1] <= b[1];
    if (MEP) for (const e of MEP.els) if (e.fl === S.floor && !S.mepOff.has(MEP.discs[e.d].k)) add(e, strY); // height from the structure: MEP stacks run down to the floors below
  }
  if (a[0] > b[0] || a[1] > b[1]) return;
  const c = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const dir = new THREE.Vector3(0.95, 1.15, 1.05).normalize(), fwd = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
  let w = 3, h = 3, d = 0; const v = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]).sub(c);
    w = Math.max(w, Math.abs(v.dot(right))); h = Math.max(h, Math.abs(v.dot(up))); d = Math.max(d, Math.abs(v.dot(fwd)));
  }
  const t = Math.tan(THREE.MathUtils.degToRad(three.camera.fov / 2));
  // On a phone the key at the top and the floor list at the bottom run across the whole view: frame the floor in the band between them
  let band = 1, shift = 0;
  const st = $('#stage').getBoundingClientRect(), kb = $('#stamp')?.getBoundingClientRect(), fb = $('#floors')?.getBoundingClientRect();
  if (st.height > 0 && kb && kb.width > st.width * 0.6) {
    const top = Math.max(0, kb.bottom - st.top), bot = fb && fb.width > st.width * 0.6 && fb.top > st.top ? Math.min(st.height, fb.top - st.top) : st.height;
    if (bot - top > st.height * 0.3) { band = (bot - top) / st.height; shift = ((top + bot) / 2 - st.height / 2) / st.height; }
  }
  const dist = Math.max(h / (t * band), w / (t * three.camera.aspect)) * 1.08 + d; // the whole floor in view, with a little room for the key and the floor list
  const off = up.clone().multiplyScalar(shift * 2 * dist * t);
  moveCamera(c.clone().add(dir.multiplyScalar(dist)).add(off), c.clone().add(off));
}
function mepDates() { // the days the models were saved, in order: "28, 30 and 31 Dec 2026" when they share a month
  const ts = MEP ? uniq(MEP.discs.map(d => parseIso(d.fileDate)).filter(t => t != null)).sort((x, y) => x - y) : [], ym = t => new Date(t).toISOString().slice(0, 7);
  return listJoin(ts.map((t, i) => ts.every(x => ym(x) === ym(ts[0])) && i < ts.length - 1 ? new Date(t).toLocaleDateString(LOC(), { day: 'numeric', timeZone: 'UTC' }) : fmtD(t, true)));
}
function coordStampKey() {
  if (!MEP) return '';
  const sw = cs => `<i style="background:${cs.length > 1 ? `linear-gradient(90deg,${cs.map((c, i) => `${rgbCss(c)} ${Math.round(i * 100 / cs.length)}% ${Math.round((i + 1) * 100 / cs.length)}%`).join(',')})` : rgbCss(cs[0] || [128, 128, 128])}"></i>`;
  const str = `<button type="button" data-strsee aria-pressed="${!S.strSee}" title="${esc(S.strSee ? L('The structure is see-through. Tap to make it solid again.', 'الهيكل شفاف. اضغط لجعله مصمتاً من جديد.') : L('Tap to make the structure see-through, to see the MEP inside walls and slabs.', 'اضغط لجعل الهيكل شفافاً لرؤية الأعمال داخل الجدران والبلاطات.'))}"><i style="background:var(--concrete)"></i>${S.strSee ? L('Structure, see-through', 'الإنشائي، شفاف') : L('Structure', 'الإنشائي')}</button>`;
  const c = coordCut(), nS = c?.slab ? SLV.list.filter((x, i) => slvFloor(i) === S.floor).length : 0;
  const slv = nS ? `<button type="button" data-cslv aria-pressed="${!S.cSlvOff}" title="${esc(S.cSlvOff ? L('The sleeves are hidden. Tap to show them.', 'الجلب مخفية. اضغط لإظهارها.') : L(`${nS} sleeves in the ${c.lv} slab and beams, from the structural model, drawn a little larger than real. Tap one for its size and pour, or tap here to hide them.`, `${nS} جلبة في بلاطة وكمرات ${c.lv}، من النموذج الإنشائي، مرسومة أكبر قليلاً من حجمها الحقيقي. اضغط على أي جلبة لمقاسها وصبتها، أو هنا لإخفائها.`))}"><i style="background:#${new THREE.Color(CSLV_COL()).getHexString()}"></i>${L('Sleeves', 'الجلب')}${S.cSlvOff ? '' : `<span class="kn">${nS}</span>`}</button>` : '';
  return str + slv + MEP.discs.map((d, i) => {
    const on = !S.mepOff.has(d.k);
    const tip = `${discName(d)} (${d.k}): ${on ? L(`${MEP.shown[i] || 0} elements shown. Tap to hide.`, `${MEP.shown[i] || 0} عنصر معروض. اضغط للإخفاء.`) : L('hidden. Tap to show.', 'مخفي. اضغط للإظهار.')}`;
    return `<button type="button" data-disc="${d.k}" aria-pressed="${on}" title="${esc(tip)}">${sw(MEP.discCols[i])}${esc(discName(d))}${on ? `<span class="kn">${MEP.shown[i] || 0}</span>` : ''}</button>`;
  }).join('') + (MEP.j.pending || []).map(d => `<span class="pend" title="${esc(L(`${d.name} (${d.k}): not in the 5D yet`, `${d.ar} (${d.k}): لم يُضف إلى النموذج بعد`))}"><i style="background:${rgbCss(d.col)}"></i>${esc(discName(d))}<span class="kn">${L('soon', 'قريباً')}</span></span>`).join('');
}
function coordStampHead(head) {
  const pc = Math.round((S.mepPct || 0) * 100);
  const sub = MEP ? L(`Revit models saved ${esc(mepDates())}. MEP has no programme yet, so it shows in its Revit system colours.`, `نماذج Revit المحفوظة ${esc(mepDates())}. لا يوجد برنامج زمني لأعمال MEP بعد، لذا تظهر بألوان أنظمتها في Revit.`)
    : S.mepErr ? L(`The MEP models could not be loaded: ${esc(S.mepErr)}`, `تعذّر تحميل نماذج MEP: ${esc(S.mepErr)}`)
      : L(`Loading the MEP models… ${pc}%`, `جارٍ تحميل نماذج MEP… ${pc}%`);
  let t = `${head(L('Coordination', 'التنسيق'), L('Structure and MEP', 'الإنشائي و MEP'))}<small>${sub}</small>`;
  if (MEP && S.mepSys != null) t += `<small>${L('Showing one system:', 'المعروض نظام واحد:')} <bdi>${esc(mstr(S.mepSys))}</bdi></small>`;
  else if (MEP && S.mepCol != null) t += `<small>${L('Showing one colour:', 'المعروض لون واحد:')} <bdi>${esc(MEP.legend.find(x => x.k === S.mepCol)?.label || '')}</bdi></small>`;
  return t;
}
function renderCoordLegend() {
  $('#legTitle').textContent = L('Coordination colours', 'ألوان التنسيق');
  $('#legNote').textContent = MEP ? (S.mepCol != null ? L('tap again to show all', 'اضغط مرة أخرى لإظهار الكل') : L('tap a colour to show only those', 'اضغط على لون لإظهار عناصره فقط')) : '';
  let last = -1;
  $('#legend').innerHTML = `<li aria-disabled="true"><span class="sw" style="background:var(--concrete)"></span><span>${L('Structure (concrete)', 'الهيكل الإنشائي (خرسانة)')}</span></li>` + (MEP ? MEP.legend.map(x => {
    const hd = x.d !== last ? `<li class="lgrp" aria-disabled="true">${esc(discName(MEP.discs[x.d]))}</li>` : ''; last = x.d;
    return hd + `<li role="button" tabindex="0" data-k="mc:${x.k}" aria-pressed="${S.mepCol === x.k}"><span class="sw" style="background:${rgbCss(MEP.cols[x.k])}"></span><span><bdi>${esc(x.label)}</bdi></span><span class="n">${x.n}</span></li>`;
  }).join('') : '');
  $('#legHint').textContent = L('The colours are the system colours set in the Revit MEP models. Pipes, ducts, conduits and cable trays are drawn from their centre lines and sizes, so fittings are simplified; lights, sockets and other small electrical items are drawn as boxes.', 'الألوان هي ألوان الأنظمة المحددة في نماذج Revit. تُرسم الأنابيب ومجاري الهواء والمواسير وحوامل الكابلات من خطوط مراكزها ومقاساتها، لذا تُبسّط القطع؛ وتُرسم الإنارة والمقابس والأجهزة الكهربائية الصغيرة كصناديق.');
}
function renderCoordSec() {
  const box = $('#coordSec'); if (!box) return;
  box.hidden = !coordOn(); if (!coordOn()) { box.innerHTML = ''; return; }
  const h = `<h2><span>${L('Coordination', 'التنسيق')}</span><small>${L('structure with MEP, no programme', 'الإنشائي مع MEP، دون برنامج زمني')}</small></h2>`;
  if (!MEP) {
    box.innerHTML = h + `<p class="sum">${S.mepErr ? `${L('The MEP models could not be loaded:', 'تعذّر تحميل نماذج MEP:')} ${esc(S.mepErr)} <button class="btn" type="button" data-mepretry>${L('Try again', 'حاول مرة أخرى')}</button>` : L(`Loading the MEP models… ${Math.round((S.mepPct || 0) * 100)}%`, `جارٍ تحميل نماذج MEP… ${Math.round((S.mepPct || 0) * 100)}%`)}</p>`;
    return;
  }
  const n = {}; for (const e of MEP.els) { const k = e.fl + ':' + e.d; n[k] = (n[k] || 0) + 1; }
  const rows = [...PKGS].reverse().map(p => {
    const tip = L(`Show the ${p.long.toLowerCase()} with its MEP`, `إظهار ${p.longAr} مع أعمال MEP`);
    return `<tr aria-current="${S.floor === p.k}"><td><button type="button" data-pfloor="${p.k}" title="${esc(tip)}">${esc(pLong(p))}</button></td>${MEP.discs.map((d, i) => `<td><button type="button" data-pfloor="${p.k}" tabindex="-1" title="${esc(tip)}">${n[p.k + ':' + i] || '·'}</button></td>`).join('')}</tr>`;
  }).join('');
  const fd = s => s ? esc(fmtD(parseIso(s), true)) : '—';
  const strRow = `<tr><td><i style="background:var(--concrete)"></i>${L('Structure', 'الإنشائي')} · STR<span class="f">${esc(M.info?.source || '')}</span></td><td class="r">${fd(M.info?.exported)}</td></tr>`;
  const mods = MEP.discs.map((d, i) => `<tr><td><i style="background:${rgbCss(MEP.discCols[i][0] || d.col)}"></i>${esc(discName(d))} · ${esc(d.k)}<span class="f">${esc(d.file)}</span></td><td class="r">${fd(d.fileDate)}</td></tr>`).join('');
  const pend = MEP.j.pending || [];
  const pendRows = pend.map(d => `<tr class="pend"><td><i style="background:${rgbCss(d.col)}"></i>${esc(discName(d))} · ${esc(d.k)}<span class="f">${L('not in the 5D yet', 'لم يُضف إلى النموذج بعد')}</span></td><td class="r">—</td></tr>`).join('');
  box.innerHTML = h + `<p class="sum">${L('Tap a floor to see its slab from above, see-through, with the MEP under it and the sleeves in it, like a section box in Revit. Basement shows the basement up to the ground floor slab. MEP elements count on the level they are modelled on.', 'اضغط على دور لرؤية بلاطته من أعلى، شفافة، مع أعمال MEP تحتها والجلب فيها، مثل صندوق القطع في Revit. «القبو» يعرض القبو حتى بلاطة الدور الأرضي. تُحتسب عناصر MEP على المنسوب المرسومة عليه.')}${pend.length ? ' ' + L(`${listJoin(pend.map(d => d.name))} are not in the 5D yet.`, `${listJoin(pend.map(d => d.ar))} لم تُضف إلى النموذج بعد.`) : ''}</p>
    <table class="cfl"><thead><tr><th>${L('Floor', 'الدور')}</th>${MEP.discs.map(d => `<th title="${esc(discName(d))}">${esc(d.k)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <div class="acts-row">${S.floor !== 'ALL' ? `<button class="btn" type="button" data-pfloor="${S.floor}">${L('Show all floors', 'إظهار كل الأدوار')}</button>` : ''}${S.mepSys != null || S.mepCol != null ? `<button class="btn" type="button" data-mepall>${L('Show all MEP', 'إظهار كل MEP')}</button>` : ''}</div>
    <table class="cmods"><thead><tr><th>${L('Model', 'النموذج')}</th><th class="r">${L('Saved', 'الحفظ')}</th></tr></thead><tbody>${strRow}${mods}${pendRows}</tbody></table>`;
}
function renderMepCard(card) {
  const e = MEP.els[S.mepSel], d = MEP.discs[e.d], c = MEP.cols[e.k];
  const fmtLen = x => (Math.round(x * 100) / 100).toLocaleString('en-GB') + L(' m', ' م');
  const rows = [
    [L('Discipline', 'التخصص'), `${discName(d)} · ${d.k}`],
    [L('System type', 'نوع النظام'), mstr(e.st)],
    [L('System', 'النظام'), mstr(e.s)],
    [L('Category', 'الفئة'), mstr(e.c)],
    [L('Family and type', 'العائلة والنوع'), uniq([mstr(e.f), mstr(e.t)].filter(Boolean)).join(': ')],
    [L('Size', 'المقاس'), mstr(e.sz)],
    [L('Length', 'الطول'), e.ln ? fmtLen(e.ln) : ''],
    [L('Level in the MEP model', 'المنسوب في نموذج MEP'), mstr(e.lv)],
    [L('Mark', 'العلامة'), mstr(e.mk)],
    [L('Comments', 'ملاحظات'), mstr(e.cm)],
    [L('Revit element ID', 'رقم العنصر في Revit'), String(e.i)],
  ].filter(r => r[1]);
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${esc(pLong(PKG[e.fl]))} · ${esc(discName(d))}</h3>
    <div class="k"><bdi>${esc(mstr(e.t) || mstr(e.c))}</bdi></div>
    <div class="st"><i style="background:${rgbCss(c)}"></i><bdi>${esc(mstr(e.st) || mstr(e.c))}</bdi>${e.bx ? ` <span class="k" style="font-weight:500">· ${L('drawn as a box', 'مرسوم كصندوق')}</span>` : ''}</div>
    <table class="acts"><tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td><bdi>${esc(r[1])}</bdi></td></tr>`).join('')}</tbody></table>
    <p class="note">${L(`From ${esc(d.file)}, saved ${esc(fmtD(parseIso(d.fileDate), true))}. MEP has no programme yet, so it shows as modelled.`, `من ${esc(d.file)}، المحفوظ ${esc(fmtD(parseIso(d.fileDate), true))}. لا يوجد برنامج زمني لأعمال MEP بعد، لذا تظهر كما هي في النموذج.`)}</p>
    <div class="row">${e.s != null && e.s >= 0 ? `<button type="button" data-mepsys="${e.s}">${S.mepSys === e.s ? L('Show all MEP', 'إظهار كل MEP') : L('Show this system only', 'إظهار هذا النظام فقط')}</button>` : ''}</div>`;
  card.classList.add('on');
  $('#stage').classList.add('carded');
}

/* ---------- Level tags ---------- */
const tagEls = [];
function placeTags() {
  if (!M) return;
  if (storeOn()) { $('#tags').style.display = 'none'; return; }
  const box = $('#tags'); const levels = M.info.levels.filter(l => l.name !== 'STREET LEVEL');
  if (!tagEls.length) for (const l of levels) { const s = document.createElement('span'); box.appendChild(s); tagEls.push([s, l]); }
  for (const [s, l] of tagEls) { const t = levelTag(l); if (s.textContent !== t) s.textContent = t; }
  const w = box.clientWidth, h = box.clientHeight; const b = M.box;
  const v = new THREE.Vector3();
  const look = three.controls.getPolarAngle ? three.controls.getPolarAngle() : 1;
  box.style.display = look < 0.45 ? 'none' : '';
  const barTop = h - (parseFloat(getComputedStyle($('#stage')).getPropertyValue('--tlh')) || 0);
  const fb = $('#floors').getBoundingClientRect(), sb = box.getBoundingClientRect();
  const fLeft = fb.left - sb.left - 8, fRight = fb.right - sb.left + 8, fTop = fb.top - sb.top - 8;
  const rtl = AR(); // Arabic: the level tags sit on the right of the building, as the side labels and the card move to the left
  const cut = coordCut(); // Coordination floor view: no tags for the levels above the cut
  for (const [s, l] of tagEls) {
    const cand = [[b.minX, b.maxZ], [b.maxX, b.maxZ], [b.minX, b.minZ], [b.maxX, b.minZ]];
    let best = null;
    for (const [x, z] of cand) { v.set(x, l.elev, z).project(three.camera); const sx = (v.x + 1) / 2 * w; if (!best || (rtl ? sx > best[0] : sx < best[0])) best = [sx, (1 - v.y) / 2 * h, v.z]; }
    const tw = s.offsetWidth || 120; // hidden tags keep their size (visibility, not display), so this is the real width
    const x0 = rtl ? best[0] + 2 : best[0] - tw - 10, x1 = rtl ? best[0] + tw + 10 : best[0] - 2; // the tag's extent
    const show = best[2] < 1 && x0 > 4 && x1 < w - 4 && best[1] > 10 && best[1] < barTop - 10 && !(x0 < fRight && x1 > fLeft && best[1] > fTop) && !(cut && l.elev > cut.top + 0.1);
    s.style.visibility = show ? '' : 'hidden';
    if (show) { s.style.left = (rtl ? best[0] + 6 : best[0] - 6) + 'px'; s.style.top = best[1] + 'px'; }
  }
}

/* ---------- Focus pins: numbered pins on the model (next week's work, or the top delays), and labels down the side on wide screens ---------- */
function anchorOf(w) { // the top of the element nearest the middle of the work item
  if (w._anchor) return w._anchor;
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (const n of w.els) { const e = M.els[n]; for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], e.min[k]); b[k] = Math.max(b[k], e.max[k]); } }
  const c = [0, 1, 2].map(k => (a[k] + b[k]) / 2);
  let best = M.els[w.els[0]], bd = Infinity;
  for (const n of w.els) { const e = M.els[n]; const d = [0, 1, 2].reduce((s, k) => s + ((e.min[k] + e.max[k]) / 2 - c[k]) ** 2, 0); if (d < bd) { bd = d; best = e; } }
  return (w._anchor = new THREE.Vector3((best.min[0] + best.max[0]) / 2, best.max[1], (best.min[2] + best.max[2]) / 2));
}
const GROUP_COLOR = { carried: '--late', due: '--form', progress: '--rebar', starting: '--next', late: '--late', behind: '--rebar', chcast: '--built', chprog: '--rebar',
  od: '--late', w1: '--wk1', w2: '--wk2', w3: '--wk3', svpend: '--rebar', svprov: '--built', svcast: '--before', svmiss: '--late' };
const GROUP_INK = { carried: '#fff', due: '#1b1d1f', progress: '#1b1d1f', starting: '#fff', late: '#fff', behind: '#1b1d1f', chcast: '#fff', chprog: '#1b1d1f',
  od: '#fff', w1: 'light-dark(#fff,#0b0b0b)', w2: '#0b0b0b', w3: 'light-dark(#0b0b0b,#fff)', svpend: '#1b1d1f', svprov: '#fff', svcast: '#1b1d1f', svmiss: '#fff' }; // number on the pin: white or near-black by the fill
const pinStyle = g => `--c:var(${GROUP_COLOR[g]});--t:${GROUP_INK[g]}`;
const T_MORE = n => L(`+${n} more`, `+${n} أخرى`);
function calloutText(o) {
  if (o.kind === 'three') {
    const part = x => x.group === 'carried' ? `${sLabel(x.a.stage)}${L(', ', '، ')}${dueText(x.a.finish)}`
      : x.a.stage === 'cast' ? (wholeJob(x.a) ? L(`Formwork, steel and pour ${fmtRange(x.a.start, x.a.finish)}`, `شدات وحديد وصب ${fmtRange(x.a.start, x.a.finish)}`) : L(`Cast ${fmtRange(x.a.start, x.a.finish)}`, `الصب ${fmtRange(x.a.start, x.a.finish)}`))
      : `${sLabel(x.a.stage)} ${fmtRange(x.a.start, x.a.finish)}`;
    const xs = o.cast ? [o.xs.find(x => x.a === o.cast), ...o.xs.filter(x => x.a !== o.cast)] : o.xs;
    return xs.slice(0, 3).map(part).join(' · ') + (xs.length > 3 ? ` · ${T_MORE(xs.length - 3)}` : '');
  }
  if (o.kind === 'sleeve') return sleevePinText(o);
  if (o.kind === 'change') return o.xs.slice(0, 3).map(x => `${sLabel(x.a.stage)} ${Math.round(x.from)} ${L('→', '←')} ${Math.round(x.to)}%${x.site ? L(' (site)', ' (الموقع)') : ''}`).join(' · ') + (o.xs.length > 3 ? ` · ${T_MORE(o.xs.length - 3)}` : '') + (o.m3 >= 0.1 ? L(` · about ${fmtM3(o.m3)} cast`, ` · حوالي ${fmtM3(o.m3)} مصبوبة`) : '');
  if (o.days != null) return `${daysText(o)} · ${L('plan', 'المخطط')} ${pct(o.plan)}${L(', done ', '، المنجز ')}${pct(o.act)}${o.a ? ` · ${sLow(o.a.stage)} ${L('to', 'حتى')} ${fmtD(o.a.finish)}` : ''}`;
  const xs = [...o.xs].sort((p, q) => p.a.start - q.a.start);
  const part = x => x.group === 'carried' ? `${sLabel(x.a.stage)}${L(', ', '، ')}${dueText(x.a.finish)}`
    : x.group === 'progress' ? `${sLabel(x.a.stage)} ${pct(x.a.act)}${L(', to ', '، حتى ')}${fmtD(x.a.finish)}` : `${sLabel(x.a.stage)} ${fmtRange(x.a.start, x.a.finish)}`;
  return xs.slice(0, 2).map(part).join(' · ') + (xs.length > 2 ? ` · ${T_MORE(xs.length - 2)}` : '');
}
const shownPins = () => pinsOn() && !S.focus && !S.hl && S.pins ? S.pins.filter(o => floorVisible(o.w.pkg)) : [];
// Width of the column of labels on the right, or 0 when they are not shown there.
function calloutCol(W) {
  const n = shownPins().length;
  return n && n <= 12 && W >= 700 ? Math.min(250, W * 0.3) : 0;
}
function placeCallouts() {
  const box = $('#callouts'); if (!box || !three) return;
  const list = shownPins();
  if (!list.length || $('#stage').classList.contains('carded')) { box.hidden = true; return; }
  box.hidden = false;
  const key = list.map(o => o.w.key + ':' + o.group + ':' + o.n).join(',') + '|' + S.win + '|' + S.mode + '|' + LANG;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.innerHTML = '<svg aria-hidden="true"></svg>' + list.map(o => `<button type="button" class="pin" data-pin="${esc(o.w.key)}" style="${pinStyle(o.group)}" title="${esc(wName(o.w))}">${o.n}</button>` +
      `<button type="button" class="call" data-pin="${esc(o.w.key)}" style="${pinStyle(o.group)}"><b>${o.n}. ${esc(wName(o.w))}</b><span>${esc(calloutText(o))}</span></button>`).join('');
  }
  const W = box.clientWidth, H = box.clientHeight, v = new THREE.Vector3();
  const pins = [...box.querySelectorAll('.pin')], calls = [...box.querySelectorAll('.call')];
  const pts = list.map(o => { v.copy(pinAnchor(o)).project(three.camera); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; return { x, y, ax: x, ay: y, front: v.z < 1 }; });
  const GAP = 29, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const sb = $('#stamp'), y0 = narrow() ? Math.max(14, sb.offsetTop + sb.offsetHeight + 14) : 14; // v23: on a phone no number sits under the box
  for (let i = 0; i < pts.length; i++) { // keep pins apart: the nearest free place around the anchor
    if (!pts[i].front) continue;
    const free = (x, y) => x > 14 && x < W - 14 && y > y0 && y < H - 14 && pts.slice(0, i).every(q => !q.front || Math.hypot(x - q.x, y - q.y) >= GAP);
    if (free(pts[i].x, pts[i].y)) continue;
    let r = 1, done = false;
    while (!done && r <= 8) { for (const [dx, dy] of DIRS) { const x = pts[i].ax + dx * GAP * r, y = pts[i].ay + dy * GAP * r; if (free(x, y)) { pts[i].x = x; pts[i].y = y; done = true; break; } } r++; }
  }
  pins.forEach((p, i) => { p.style.display = pts[i].front ? '' : 'none'; p.style.left = pts[i].x + 'px'; p.style.top = pts[i].y + 'px'; });
  const bw = calloutCol(W);
  const svg = box.querySelector('svg'); let lines = '';
  pts.forEach((p, i) => { if (p.front && Math.hypot(p.x - p.ax, p.y - p.ay) > 1) lines += `<line class="tie" x1="${p.ax}" y1="${p.ay}" x2="${p.x}" y2="${p.y}" style="stroke:var(${GROUP_COLOR[list[i].group]})"/><circle class="tie" cx="${p.ax}" cy="${p.ay}" r="2.5" style="fill:var(${GROUP_COLOR[list[i].group]})"/>`; });
  if (bw) {
    const x0 = AR() ? 12 : W - bw - 12, bottom = H - 12, xl = AR() ? x0 + bw : x0;
    const sr = $('#stamp').getBoundingClientRect(), br = box.getBoundingClientRect();
    const meets = AR() ? sr.left - br.left < x0 + bw + 8 : sr.right - br.left > x0 - 8;
    const top = meets ? Math.round(sr.bottom - br.top) + 10 : 12;
    const order = list.map((o, i) => i).sort((a, b) => pts[a].y - pts[b].y);
    const hs = calls.map(c => { c.style.width = bw + 'px'; c.style.display = ''; return c.offsetHeight; });
    let y = top; const ys = [];
    for (const i of order) { const want = pts[i].y - hs[i] / 2; y = Math.max(y, want); ys[i] = y; y += hs[i] + 6; }
    const over = y - 6 - bottom;
    if (over > 0) { let lim = bottom; for (const i of [...order].reverse()) { ys[i] = Math.min(ys[i], lim - hs[i]); lim = ys[i] - 6; } }
    const fits = order.every(i => ys[i] >= top - 1);
    calls.forEach((c, i) => { if (!fits) { c.style.display = 'none'; return; } c.style.left = x0 + 'px'; c.style.top = ys[i] + 'px';
      if (pts[i].front) lines += `<line x1="${pts[i].x}" y1="${pts[i].y}" x2="${xl}" y2="${ys[i] + hs[i] / 2}" style="stroke:var(${GROUP_COLOR[list[i].group]})"/>`; });
  } else calls.forEach(c => { c.style.display = 'none'; });
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.innerHTML = lines;
}

/* ---------- Picking ---------- */
function setupPicking(canvas) {
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) { down = null; return; }
    down = null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (three.sleeves?.visible || coordSlvOn()) { const i = pickSleeve(e.clientX - r.left, e.clientY - r.top, r.width, r.height); if (i >= 0) { selectSleeve(i); return; } }
    ray.setFromCamera(ndc, three.camera);
    if (storeOn() && whYard) { // the store first, then what the chosen item goes into
      const wh = ray.intersectObjects(whYard.pick.children.filter(p => p.userData.on !== false), false)[0], end = three.g.groups.length ? three.g.groups[0].count / 3 : 0; // only the layers switched on
      const sh = ray.intersectObject(three.mesh, false).find(x => x.faceIndex < end);
      if (wh && (!sh || wh.distance <= sh.distance)) { whSelect(wh.object.userData.k); return; }
      select(sh ? three.triOwner[sh.faceIndex] : -1); return;
    }
    const cut = coordCut(), under = h => !cut || h.point.y <= cut.top + 0.01; // nothing above the cut can be tapped
    const hits = ray.intersectObject(three.mesh, false).filter(under);
    const solidEnd = three.g.groups.length ? three.g.groups[0].count / 3 : 0;
    if (coordOn() && MEP && MEP.mesh.visible) {
      const mh = ray.intersectObject(MEP.mesh, false).filter(under)[0], sh = hits.find(x => x.faceIndex < solidEnd);
      if (mh && (!sh || mh.distance <= sh.distance + 0.03)) { selectMep(MEP.own[mh.faceIndex]); return; }
    }
    if (!hits.length) { select(-1); return; }
    const h = hits.find(x => x.faceIndex < solidEnd) || hits[0];
    select(three.triOwner[h.faceIndex]);
  });
}
function select(n) { if (S.whSel) { S.whSel = null; if (whYard) { whPaintSel(); whLabelText(); } if (storeOn()) renderModeBody(); } const had = S.selSleeve >= 0; S.sel = n; S.selSleeve = -1; if (S.mepSel >= 0) { S.mepSel = -1; paintMepSel(); } if (had) paint(); paintSelection(); renderCard(); saveHash(); if (n >= 0 && guideStep === GUIDE.length - 1) closeGuide(); }
function selectSleeve(i) { S.selSleeve = i; S.sel = -1; paintSelection(); paint(); renderCard(); saveHash(); if (guideStep === GUIDE.length - 1) closeGuide(); }

/* ---------- Panel rendering ---------- */
function renderKpis() {
  const k = DATA.kpi; const cc = concreteCast();
  const cp = cc.tot ? cc.cast / cc.tot * 100 : null, pp = cc.tot ? cc.plan / cc.tot * 100 : null;
  const gap = (k.actCum ?? 0) - (k.planCum ?? 0);
  const fin = DATA.fcFinish ?? parseDash(k.finish), bl = DATA.blFinish ?? parseDash(k.blFinish);
  const late = fin != null && bl != null ? Math.round((fin - bl) / DAY) : null;
  const p2 = v => v == null || isNaN(v) ? '—' : `${(+v).toFixed(2)}%`; // the programme's own figures, as it shows them
  const mono = v => `<span class="mono">${esc(v)}</span>`;
  const parts = (...ps) => `<span class="pc">${ps.filter(Boolean).map(p => `<span>${p}</span>`).join('')}</span>`; // a line breaks between parts, and the dot before a part at a line start is hidden
  const behind = L('Behind', 'متأخر');
  const cells = [
    { bad: gap < -5, label: L('Whole project', 'المشروع كاملاً'), tag: behind, value: p2(k.actCum),
      sub: parts(`${L('Plan', 'المخطط')} ${mono(p2(k.planCum))}`, k.spi != null && `SPI ${mono((+k.spi).toFixed(2))}`),
      tip: L(`Done ${p2(k.actCum)} against ${p2(k.planCum)} planned at the data date, from the programme.`, `المنجز ${p2(k.actCum)} مقابل ${p2(k.planCum)} مخطط في تاريخ البيانات، من البرنامج الزمني.`) },
    { bad: cp != null && cp < pp - 5, label: L('Structure cast', 'صب الهيكل'), tag: behind, value: cp != null ? Math.round(cp) + '%' : '—',
      sub: parts(`${L('Plan', 'المخطط')} ${mono(pp != null ? Math.round(pp) + '%' : '—')}`, `${mono(Math.round(cc.cast))}/${mono(fmtM3(cc.tot))}`),
      tip: L('Concrete cast in the structural model, by volume, with the site updates.', 'الخرسانة المصبوبة في النموذج الإنشائي حسب الحجم، مع تحديثات الموقع.') },
    { bad: late > 0, label: L('Forecast finish', 'الانتهاء المتوقع'), tag: late > 0 ? L(`+${late} days`, `+${late} يوماً`) : '', value: fmtD(fin),
      sub: parts(fin != null && mono(new Date(fin).getUTCFullYear()), late != null && late < 0 && L(`${mono(-late)} d early`, `أبكر بـ ${esc(cnt(-late, 'day', true)).replace(/\d+/, m => mono(m))}`), `${L('contract', 'العقد')} ${mono(fmtD(bl))}`),
      tip: L(`The programme forecasts the finish on ${fmtD(fin, true)}; the contract finish is ${fmtD(bl, true)}.`, `يتوقع البرنامج الزمني الانتهاء في ${fmtD(fin, true)}؛ وموعد الانتهاء في العقد ${fmtD(bl, true)}.`) },
  ];
  if (M && ELCOST) { // 5D: programme cost, a second row (v12; whole programme since v13)
    const C = costFig(), gap = C.earned - C.planned;
    cells.push(
      { bad: gap < -0.05 * C.budget, label: parts(L('Cost earned', 'التكلفة المكتسبة'), T_SAR()), tag: behind, value: fmtNum(C.earned),
        sub: `${mono(Math.round(C.earned / C.budget * 100) + '%')} ${L('of', 'من')} ${mono(fmtNum(C.budget))}`, tip: L('Whole programme: budgeted cost of each activity times its actual %, with the site updates.', 'البرنامج كاملاً: التكلفة المعتمدة لكل نشاط مضروبة في نسبة إنجازه الفعلية، مع تحديثات الموقع.'), go: 'cost' },
      { bad: false, label: parts(L('Planned to date', 'المخطط حتى الآن'), T_SAR()), value: fmtNum(C.planned), sub: `${mono((gap >= 0 ? '+' : '−') + fmtNum(Math.abs(gap)))} ${gap >= 0 ? L('ahead of plan', 'متقدم على الخطة') : L('behind plan', 'خلف الخطة')}`,
        tip: L('What the plan had planned to have earned by the data date: cost times the plan %.', 'ما خطّطت الخطة لاكتسابه حتى تاريخ البيانات: التكلفة مضروبة في نسبة الخطة.'), go: 'cost' },
      { bad: false, label: parts(L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), T_SAR()), value: fmtNum(C.next3), sub: C.over > 0 ? `${L('incl.', 'منها')} ${mono(fmtNum(C.over))} ${L('overdue', 'متأخر')}` : L('planned cost', 'تكلفة مخططة'),
        tip: L('Cost planned to be earned in the next 3 weeks on the current dates.', 'التكلفة المخطط اكتسابها في الأسابيع الثلاثة القادمة حسب التواريخ الحالية.'), go: 'cost' });
  }
  const anyTag = cells.some(c => c.bad || c.good);
  $('#kpis').innerHTML = cells.map(c => `<div class="kpi${c.bad ? ' bad' : ''}${c.go ? ' go' : ''}" title="${esc(c.tip)}"${c.go ? ` data-view-go="${c.go}" role="button" tabindex="0"` : ''}><span class="kl">${c.label}</span>${anyTag ? `<span class="kt${c.bad ? '' : c.good ? ' good' : ' none'}">${esc(c.bad || c.good ? c.tag : '—')}</span>` : ''}<b>${esc(c.value)}</b><span class="ks">${c.sub}</span></div>`).join('');
  renderCurve();
}
/* ---------- S-curve: the programme's cumulative plan and actual, week by week ---------- */
function curvePoints() {
  const C = DATA.curve; const out = []; if (!C) return out;
  C.t.forEach((t, i) => {
    if (t == null) return;
    const first = !out.length;
    out.push({ t, i, p: C.plan[i] ?? (first ? 0 : null), a: t <= DATA.dataDate ? (C.act[i] ?? (first ? 0 : null)) : null });
  });
  return out;
}
function renderCurve() {
  const fig = $('#curve'), sec = $('#curveSec'); if (!fig) return;
  const pts = curvePoints(), P = pts.filter(q => q.p != null), A = pts.filter(q => q.a != null);
  if (P.length < 3) { sec.hidden = true; return; }
  sec.hidden = false;
  const W = Math.max(260, Math.round(fig.clientWidth || 320)), H = 172, m = { l: 34, r: 14, t: 16, b: 22 };
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, DATA.fcFinish || 0);
  const X = t => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r), Y = v => m.t + (1 - v / 100) * (H - m.t - m.b);
  const path = (arr, k) => arr.map((q, j) => `${j ? 'L' : 'M'}${X(q.t).toFixed(1)} ${Y(q[k]).toFixed(1)}`).join('');
  let g = '';
  for (const v of [0, 25, 50, 75, 100]) g += `<line class="gl${v ? '' : ' base'}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>${v % 50 ? '' : `<text class="yl" x="${m.l - 6}" y="${Y(v) + 3.5}">${v}%</text>`}`;
  const months = []; for (let d = new Date(t0), mt = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); mt <= t1; d = new Date(mt), mt = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)) months.push(mt);
  const every = AR() || (W - m.l - m.r) / Math.max(1, months.length) < 30 ? 2 : 1;
  months.forEach((t, j) => {
    g += `<line class="tk" x1="${X(t)}" x2="${X(t)}" y1="${H - m.b}" y2="${H - m.b + 4}"/>`;
    if (j % every === 0 && X(t) < W - m.r - 14) g += `<text class="xl" x="${X(t) + 3}" y="${H - 7}">${esc(new Date(t).toLocaleDateString(LOC(), { month: 'short', timeZone: 'UTC' }))}</text>`;
  });
  const xd = X(DATA.dataDate), right = xd > W - 70;
  g += `<line class="dd" x1="${xd}" x2="${xd}" y1="${m.t - 6}" y2="${H - m.b}"/><text class="ddl" x="${xd + (right ? -4 : 4)}" y="${m.t - 6}" text-anchor="${right ? 'end' : 'start'}">${esc(fmtD(DATA.dataDate))}</text>`;
  g += `<path class="pl" d="${path(P, 'p')}"/><path class="al" d="${path(A, 'a')}"/>`;
  const ac = DATA.kpi.actCum, pc = DATA.kpi.planCum;
  const lastP = P[P.length - 1];
  g += `<text class="lab mute" x="${X(lastP.t) - 4}" y="${Y(lastP.p) + 15}" text-anchor="end">${L('Plan', 'المخطط')}</text>`;
  if (A.length) { const la = A[A.length - 1]; g += `<circle class="dot al" cx="${X(la.t)}" cy="${Y(la.a)}" r="3.5"/><text class="lab" x="${X(la.t) + 6}" y="${Y(la.a) + 4}">${L('Actual', 'الفعلي')} ${esc(pct(la.a))}</text>`; }
  if (pc != null) g += `<circle class="dot pl" cx="${xd}" cy="${Y(pc)}" r="3"/>`;
  const label = L(`S-curve. At ${fmtD(DATA.dataDate, true)} the plan is ${pct(pc)} and the work done is ${pct(ac)}.`, `منحنى S. في ${fmtD(DATA.dataDate, true)} المخطط ${pct(pc)} والمنجز ${pct(ac)}.`);
  fig.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${g}<line class="hx" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/><rect class="hit" x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}"/></svg><div class="tip" hidden></div>`;
  const svg = fig.querySelector('svg'), hx = fig.querySelector('.hx'), tip = fig.querySelector('.tip');
  const show = ev => {
    const r = svg.getBoundingClientRect(); const x = (ev.clientX - r.left) * W / r.width;
    let best = pts[0]; for (const q of pts) if (Math.abs(X(q.t) - x) < Math.abs(X(best.t) - x)) best = q;
    const bx = X(best.t); hx.setAttribute('x1', bx); hx.setAttribute('x2', bx); hx.setAttribute('visibility', 'visible');
    const gapTxt = best.a != null && best.p != null ? (best.a - best.p < 0 ? L(`Behind by ${(best.p - best.a).toFixed(2)} points`, `متأخر بفارق ${(best.p - best.a).toFixed(2)} نقطة`) : L(`Ahead by ${(best.a - best.p).toFixed(2)} points`, `متقدم بفارق ${(best.a - best.p).toFixed(2)} نقطة`)) : '';
    tip.innerHTML = `<b>${L('Week to', 'الأسبوع حتى')} ${esc(fmtD(best.t, true))}</b><span><i class="pl"></i>${L('Plan', 'المخطط')} <span class="mono">${best.p != null ? best.p.toFixed(2) + '%' : '—'}</span></span>${best.a != null ? `<span><i class="al"></i>${L('Actual', 'الفعلي')} <span class="mono">${best.a.toFixed(2)}%</span></span>` : ''}${gapTxt ? `<span class="g">${esc(gapTxt)}</span>` : ''}`;
    tip.hidden = false;
    const fx = bx * r.width / W; const tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(r.width - tw, fx < r.width / 2 ? fx + 10 : fx - tw - 10)) + 'px'; tip.style.top = '6px';
  };
  const hide = () => { hx.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', hide);
  $('#curveTable').innerHTML = `<table class="acts"><thead><tr><th>${L('Week to', 'الأسبوع حتى')}</th><th class="r">${L('Plan', 'المخطط')}</th><th class="r">${L('Actual', 'الفعلي')}</th></tr></thead><tbody>${pts.filter(q => q.i > 0).map(q => `<tr${q.t === DATA.dataDate ? ' class="dd"' : ''}><td>${esc(fmtD(q.t, true))}</td><td class="r">${q.p != null ? q.p.toFixed(2) + '%' : '—'}</td><td class="r">${q.a != null ? q.a.toFixed(2) + '%' : ''}</td></tr>`).join('')}</tbody></table>`;
}
function renderFloorProgress() {
  const { rows } = floorProgress();
  const row = r => {
    const a = r.cast / r.tot * 100, p = r.plan / r.tot * 100, on = S.floor === r.p.k, behind = a < p - 5;
    const tip = L(`${r.p.long}: ${fmtM3(r.cast)} of ${fmtM3(r.tot)} concrete cast (${Math.round(a)}%). Plan at ${fmtD(DATA.dataDate)}: ${Math.round(p)}%${behind ? ', so it is behind plan' : ''}. Tap to show it in 3D.`,
      `${r.p.longAr}: صُبّ ${fmtM3(r.cast)} من ${fmtM3(r.tot)} (${Math.round(a)}%). المخطط في ${fmtD(DATA.dataDate)}: ${Math.round(p)}%${behind ? '، أي أنه خلف الخطة' : ''}. اضغط لعرضه في النموذج.`);
    return `<li><button type="button" data-pfloor="${r.p.k}" aria-pressed="${on}" title="${esc(tip)}" aria-label="${esc(tip)}">
      <span class="nm">${esc(pLong(r.p))}</span><span class="mt"><i style="width:${a.toFixed(1)}%"></i><u style="inset-inline-start:${Math.min(99.4, p).toFixed(1)}%"></u></span><span class="fig${behind ? ' late' : ''}">${Math.round(a)}%</span><span class="pl">${L('plan', 'المخطط')} ${Math.round(p)}%</span></button></li>`;
  };
  const h = `<h2><span>${L('Concrete cast by floor', 'الخرسانة المصبوبة حسب الدور')}</span><small><span class="key"><i></i>${L('cast', 'مصبوب')}</span><span class="key"><u></u>${L('plan at', 'المخطط في')} ${esc(fmtD(DATA.dataDate))}</span></small></h2>
    <ul class="meters">${rows.map(row).join('')}</ul>`;
  $('#floorProg').innerHTML = h;
  const sm = $('#siteMeters'); if (sm) sm.innerHTML = h;
}
const srcState = () => DATA.fail ? 'fallback' : DATA.live ? 'live' : 'snapshot';
function shownCopy() { // which data is on screen when the programme is not being read live
  if (DATA.live) return L(`the data read at ${fmtTime(DATA.checked)}`, `البيانات المقروءة الساعة ${fmtTime(DATA.checked)}`);
  if (DATA.source === 'lastGood') return L(`the last copy that loaded on this device (read ${fmtD(DATA.savedAt)} ${fmtTime(DATA.savedAt)})`, `آخر نسخة حُمّلت على هذا الجهاز (قُرئت ${fmtD(DATA.savedAt)} ${fmtTime(DATA.savedAt)})`);
  return L('the copy saved with the 5D', 'النسخة المحفوظة مع النموذج');
}
function renderSource() {
  const b = $('#srcBadge'), ban = $('#banner'), st = srcState(), dd = fmtD(DATA.dataDate, true);
  b.className = 'badge ' + { live: 'live', fallback: 'warn', snapshot: 'snap' }[st];
  const tagTxt = st === 'live' ? L('Live', 'مباشر') : st === 'fallback' ? L('Not live', 'غير مباشر') : L('Saved copy', 'نسخة محفوظة');
  b.innerHTML = `<b class="stag"><i></i>${esc(tagTxt)}</b><span>${L('Data date', 'تاريخ البيانات')} <span class="mono">${esc(dd)}</span>${st === 'live' ? ` · ${L('checked', 'آخر تحقق')} <span class="mono">${esc(fmtTime(DATA.checked))}</span>` : ''}</span>`;
  // the same three facts in the black bar, as on the plan dashboard
  $('#mDate').textContent = dd;
  const ms = $('#mSrc'); ms.className = { live: 'live', fallback: 'warn', snapshot: '' }[st]; ms.innerHTML = `<i></i>${esc(tagTxt)}`;
  $('#mChk').textContent = DATA.checked ? fmtTime(DATA.checked) : '—';
  ban.className = 'banner' + (st === 'fallback' ? ' bad' : '');
  b.title = st === 'live' ? L(`Read from ${DATA.source}. Checked again every ${REFRESH_MINUTES} minutes while the page is open.`, `مقروءة من ${DATA.source}. يُعاد التحقق كل ${REFRESH_MINUTES} دقيقة ما دامت الصفحة مفتوحة.`)
    : st === 'fallback' ? L(`The plan dashboard could not be read, so this shows ${shownCopy()}.`, `تعذّرت قراءة لوحة متابعة الخطة، لذا تُعرض ${shownCopy()}.`) : L('This copy cannot reach the plan dashboard, so it shows the plan dashboard data saved with it.', 'هذه النسخة لا تصل إلى لوحة متابعة الخطة، لذا تعرض بياناتها المحفوظة معها.');
  if (st === 'live') { ban.hidden = true; return; }
  const age = Math.round((localToday() - DATA.dataDate) / DAY);
  const ago = age > 0 ? L(` (${plural(age, 'day')} ago)`, ` (قبل ${cnt(age, 'day', true)})`) : '';
  const su = DATA.siteUsed.length ? L(`, plus ${plural(DATA.siteUsed.length, 'site update')} to ${fmtD(DATA.asOf)}`, `، مع تحديثات الموقع (${DATA.siteUsed.length}) حتى ${fmtD(DATA.asOf)}`) : '';
  ban.hidden = false;
  if (st === 'fallback') {
    const f = DATA.fail;
    const why = f.fail === 'format' ? L(`The plan dashboard was reached, but its data could not be read: ${f.why}. The 5D may need a small update to follow the new format.`, `تم الوصول إلى لوحة متابعة الخطة لكن تعذّرت قراءة بياناتها: ${f.why}. قد يحتاج النموذج إلى تحديث بسيط ليتوافق مع الصيغة الجديدة.`)
      : L(`The plan dashboard could not be reached at ${fmtTime(f.last || f.at)}.`, `تعذّر الوصول إلى لوحة متابعة الخطة الساعة ${fmtTime(f.last || f.at)}.`);
    ban.innerHTML = AR() ? `<b>تُعرض بيانات ${esc(dd)}${esc(ago)}</b>${esc(why)} يستخدم هذا العرض ${esc(shownCopy())}${esc(su)}، ويعيد محاولة قراءة لوحة متابعة الخطة كل ${REFRESH_MINUTES} دقيقة. <a href="#" data-retry>حاول الآن</a>`
      : `<b>Showing data from ${esc(dd)}${esc(ago)}</b>${esc(why)} This view uses ${esc(shownCopy())}${esc(su)}, and tries the plan dashboard again every ${REFRESH_MINUTES} minutes. <a href="#" data-retry>Try now</a>`;
    return;
  }
  ban.innerHTML = AR() ? `<b>هذا الرابط غير مباشر</b>يعرض لوحة متابعة الخطة كما كانت في ${esc(dd)}${esc(ago)}${esc(su)}. لا تصل تغييرات لوحة متابعة الخطة إلى هذا الرابط إلا عند تحديثه. <a href="#healthBox" data-open="healthBox">كيف يصبح مباشراً</a>`
    : `<b>Not live on this link</b>It shows the plan dashboard as of ${esc(dd)}${esc(ago)}${esc(su)}. Dashboard changes reach this link only when it is updated. <a href="#healthBox" data-open="healthBox">How to make it live</a>`;
}
// The data checks, fine or not, each { lv: ok, info, warn or bad, title, html: the detail in the list of checks that are
// fine, text: the detail when it is a problem, keys: the work items to show on the model, go: a section to open }.
function healthRows() {
  const R = []; const st = srcState(); const sh = id => id.replace('FUR.M.C.', '');
  if (st === 'live') R.push({ lv: 'ok', title: L('Plan dashboard read live', 'لوحة متابعة الخطة مقروءة مباشرة'), html: L(`From ${esc(DATA.source)} at ${esc(fmtTime(DATA.checked))}, and again every ${REFRESH_MINUTES} minutes while the page is open.`, `من ${esc(DATA.source)} الساعة ${esc(fmtTime(DATA.checked))}، ويُعاد كل ${REFRESH_MINUTES} دقيقة ما دامت الصفحة مفتوحة.`) });
  else if (st === 'fallback') R.push({ lv: 'bad', id: 'pb:src', retry: true, title: DATA.fail.fail === 'format' ? L('The plan dashboard data could not be read', 'تعذّرت قراءة بيانات لوحة متابعة الخطة') : L('The plan dashboard could not be reached', 'تعذّر الوصول إلى لوحة متابعة الخطة'),
    text: `${DATA.fail.fail === 'format' ? DATA.fail.why.replace(/^./, c => c.toUpperCase()) + '. ' : ''}${L(`Showing ${shownCopy()} instead. The page tries again every ${REFRESH_MINUTES} minutes.`, `تُعرض ${shownCopy()} بدلاً منها. تعيد الصفحة المحاولة كل ${REFRESH_MINUTES} دقيقة.`)}` });
  else R.push({ lv: 'info', title: L('Saved copy of the plan dashboard', 'نسخة محفوظة من لوحة متابعة الخطة'), html: L('This link cannot read the plan dashboard, so it shows the copy saved with the 5D. The GitHub link reads it live.', 'هذا الرابط لا يقرأ لوحة متابعة الخطة، لذا يعرض النسخة المحفوظة مع النموذج. رابط GitHub يقرؤها مباشرة.') });
  const age = Math.round((localToday() - DATA.dataDate) / DAY);
  if (age > 13) R.push({ lv: 'warn', id: 'pb:age', title: L(`The plan dashboard is ${plural(age, 'day')} old`, `بيانات لوحة متابعة الخطة عمرها ${cnt(age, 'day')}`),
    text: L(`Its data date is ${fmtD(DATA.dataDate, true)}, and it is normally updated every week.`, `تاريخ بياناتها ${fmtD(DATA.dataDate, true)}، وتُحدَّث عادة كل أسبوع.`) });
  else R.push({ lv: 'ok', title: L(`Data date ${fmtD(DATA.dataDate, true)}, ${age <= 0 ? 'today' : plural(age, 'day') + ' ago'}`, `تاريخ البيانات ${fmtD(DATA.dataDate, true)}، ${age <= 0 ? 'اليوم' : 'قبل ' + cnt(age, 'day', true)}`),
    html: L('Within the weekly update cycle.', 'ضمن دورة التحديث الأسبوعية.') });
  const want = uniq(Object.values(WORK).filter(w => w.els.length).flatMap(w => w.acts));
  const missing = want.filter(id => !DATA.acts.has(id));
  if (missing.length) R.push({ lv: 'warn', id: 'pb:missing', title: L(`${plural(missing.length, 'linked activity', 'linked activities')} not in the programme`, `أنشطة مرتبطة غير موجودة في البرنامج الزمني: ${missing.length}`),
    text: L(`${missing.slice(0, 8).map(sh).join(', ')}${missing.length > 8 ? ` and ${missing.length - 8} more` : ''}. If they were renamed in the programme, the 5D needs the new IDs; until then their elements show as not in the programme.`,
      `${missing.slice(0, 8).map(sh).join('، ')}${missing.length > 8 ? ` و${missing.length - 8} أخرى` : ''}. إذا تغيّرت رموزها في البرنامج الزمني فيحتاج النموذج الرموز الجديدة؛ وحتى ذلك الحين تظهر عناصرها كأنها خارج البرنامج.`),
    keys: Object.values(WORK).filter(w => w.els.length && w.acts.some(id => missing.includes(id))).map(w => w.key), legend: [['--late', L('Linked to a missing activity', 'مرتبط بنشاط غير موجود')]] });
  else R.push({ lv: 'ok', title: L(`All ${want.length} linked activities are in the programme`, `كل الأنشطة المرتبطة موجودة في البرنامج الزمني (${want.length})`), html: L('Every activity the model is linked to is in the programme.', 'كل الأنشطة المرتبطة بالنموذج موجودة في البرنامج الزمني.') });
  const linkedIds = new Set(want);
  const unl = [...DATA.acts.values()].filter(a => isStruct(a) && !linkedIds.has(a.id));
  R.push(unl.length ? { lv: 'info', title: L(`${plural(unl.length, 'structural activity', 'structural activities')} with no model elements`, `أنشطة إنشائية بلا عناصر في النموذج: ${unl.length}`),
    html: `${AR() ? `أعمال غير مرسومة كعناصر مستقلة في نموذج Revit، مثل ${esc(listJoin(uniq(unl.map(aName)).slice(0, 3)))}. تبقى محسوبة في إنجاز البرنامج الزمني.` : `Work not drawn as separate elements in the Revit model, for example ${esc(listJoin(uniq(unl.map(a => a.name.toLowerCase().replace(/ for .*/, ''))).slice(0, 3)))}. It still counts in the programme's progress.`}
      <details class="more"><summary>${L('Show the list', 'عرض القائمة')}</summary><ul>${unl.map(a => `<li>${esc(a.short)} ${esc(aName(a))}</li>`).join('')}</ul></details>` }
    : { lv: 'ok', title: L('Every structural activity has model elements', 'لكل نشاط إنشائي عناصر في النموذج') });
  const noAct = Object.values(WORK).filter(w => w.els.length && !linked(w).length);
  R.push(noAct.length ? { lv: 'info', title: L(`${plural(noAct.length, 'model work item')} with no programme activity`, `بنود في النموذج بلا نشاط في البرنامج الزمني: ${noAct.length}`),
    html: `${esc(noAct.map(w => `${itemLabel(w)} (${cnt(w.els.length, 'element')})`).join(L('; ', '؛ ')))}${L('. Shown as "not in the programme".', '. تظهر بلون "غير موجود في البرنامج الزمني".')}` }
    : { lv: 'ok', title: L('Every model work item has an activity', 'لكل بند في النموذج نشاط') });
  const sp = siteProblems(); const nLines = sum(SITE, u => Object.keys(u.progress).length);
  if (sp.length) R.push({ lv: 'warn', id: 'pb:sitefile', go: 'siteSec', title: L(`${SITEINFO.file || 'Site updates'}: ${plural(sp.length, 'line')} to fix`, `${SITEINFO.file || 'تحديثات الموقع'}: ${cnt(sp.length, 'line')} للتصحيح`),
    text: sp[0] + (sp.length > 1 ? L(` And ${sp.length - 1} more.`, ` و${sp.length - 1} أخرى.`) : '') });
  else R.push(SITEINFO.file ? { lv: 'ok', title: `${SITEINFO.file}: ${cnt(nLines, 'line')}${L(', no problems', '، بلا مشاكل')}`,
    html: DATA.siteActive.length ? L(`${plural(DATA.siteActive.length, 'update')} newer than the programme ${DATA.siteActive.length === 1 ? 'is' : 'are'} in use.`, `تحديثات أحدث من البرنامج الزمني مستخدمة: ${DATA.siteActive.length}.`) : L('None newer than the programme.', 'لا يوجد ما هو أحدث من البرنامج الزمني.') }
    : { lv: 'info', title: L('No site updates file found', 'لا يوجد ملف تحديثات الموقع'), html: L('Add site-updates.csv next to the 5D page to record progress seen on site.', 'أضف ملف site-updates.csv بجانب صفحة النموذج لتسجيل الإنجاز المشاهد في الموقع.') });
  const nDocs = DOCS.docs.length; const unkDocs = DOCS.docs.filter(d => d.ids.some(id => !DATA.acts.has(id)));
  const docProbs = [...DOCS.problems, ...unkDocs.map(d => L(`Line ${d.line}: ${d.ids.filter(id => !DATA.acts.has(id)).map(id => id.replace('FUR.M.C.', '')).join(', ')} is not an activity in the programme.`, `السطر ${d.line}: ${d.ids.filter(id => !DATA.acts.has(id)).map(id => id.replace('FUR.M.C.', '')).join('، ')} ليس نشاطاً في البرنامج الزمني.`))]
    .sort((a, b) => lineNo(a) - lineNo(b));
  if (docProbs.length) R.push({ lv: 'warn', id: 'pb:docs', title: L(`documents.csv: ${plural(docProbs.length, 'line')} to fix`, `documents.csv: ${cnt(docProbs.length, 'line')} للتصحيح`), text: docProbs[0] + (docProbs.length > 1 ? L(` And ${docProbs.length - 1} more.`, ` و${docProbs.length - 1} أخرى.`) : '') });
  else R.push(DOCS.file ? { lv: 'ok', title: `documents.csv: ${cnt(nDocs, 'link')}`, html: L('WIR, MIR, photos and other links show on the element cards.', 'تظهر طلبات الفحص WIR وMIR والصور والروابط الأخرى في بطاقات العناصر.') }
    : { lv: 'info', title: L('No documents file yet', 'لا يوجد ملف مستندات بعد'), html: L('Add documents.csv next to the 5D page to show WIR, MIR, photos and SharePoint links on the element cards.', 'أضف ملف documents.csv بجانب صفحة النموذج لعرض طلبات WIR وMIR والصور وروابط SharePoint في بطاقات العناصر.') });
  if (SLV.info) {
    const nl = SLV.marks.length;
    if (SLV.problems.length) R.push({ lv: 'warn', id: 'pb:slvfile', title: L(`sleeves.csv: ${plural(SLV.problems.length, 'line')} to fix`, `sleeves.csv: ${cnt(SLV.problems.length, 'line')} للتصحيح`), text: SLV.problems[0] + (SLV.problems.length > 1 ? L(` And ${SLV.problems.length - 1} more.`, ` و${SLV.problems.length - 1} أخرى.`) : '') });
    else R.push({ lv: SLV.file ? 'ok' : 'info', title: SLV.file ? `sleeves.csv: ${cnt(nl, 'line')}` : L('No sleeve register yet', 'لا يوجد سجل للجلب بعد'),
      html: L(`${SLV.list.length} round sleeves from ${esc(String(SLV.info.source || 'the model').replace(/\.rvt$/i, ''))}${parseIso(SLV.info.exported) != null ? `, exported ${esc(fmtD(parseIso(SLV.info.exported), true))}` : ''}. Without a register line, a sleeve shows as cast in once its pour is cast, and as still to provide before that.`,
        `${SLV.list.length} جلبة دائرية من ${esc(String(SLV.info.source || 'النموذج').replace(/\.rvt$/i, ''))}${parseIso(SLV.info.exported) != null ? `، مُصدَّرة في ${esc(fmtD(parseIso(SLV.info.exported), true))}` : ''}. بدون سطر في السجل تظهر الجلبة مصبوبة بعد صب صبتها، وبانتظار التركيب قبل ذلك.`) });
  }
  const behind = siteBehind();
  if (behind.length) { // one short line when the site record is the same for all of them
    const b0 = behind[0], same = behind.every(x => x.v === b0.v && x.u.t === b0.u.t && x.a.dashAct === b0.a.dashAct);
    const names = listJoin(behind.slice(0, 3).map(x => `${x.a.short} ${sLow(x.a.stage)}`)) + (behind.length > 3 ? L(` and ${behind.length - 3} more`, ` و${behind.length - 3} أخرى`) : '');
    R.push({ lv: 'warn', id: 'pb:behind', go: 'siteSec', title: L(`Programme behind the site on ${plural(behind.length, 'activity', 'activities')}`, `البرنامج الزمني خلف الموقع في ${cnt(behind.length, 'activity', true)}`),
    text: `${same ? L(`${names}: ${pct(b0.v)} on site on ${fmtD(b0.u.t)}, ${pct(b0.a.dashAct)} in the programme`, `${names}: ${pct(b0.v)} في الموقع بتاريخ ${fmtD(b0.u.t)}، و${pct(b0.a.dashAct)} في البرنامج الزمني`) : behind.slice(0, 3).map(siteBehindText).join(L('; ', '؛ '))}. ${L('If the site is right, ask for the programme to be updated.', 'إذا كان الموقع هو الصحيح فاطلب تحديث البرنامج الزمني.')}`,
    keys: uniq(behind.flatMap(x => itemsOfAct(x.a.id)).filter(w => w.els.length).map(w => w.key)), legend: [['--late', L('Programme below the site record', 'البرنامج الزمني أقل من سجل الموقع')]] }); }
  if (!CHECKS.some(c => c.kind === 'data')) R.push({ lv: 'ok', title: L('Activity dates read cleanly', 'تواريخ الأنشطة سليمة') }); // otherwise they are in the planner's list
  return R;
}
const lineNo = t => +(/^(?:Line|Entry|السطر|المدخل) (\d+)/.exec(t)?.[1]) || 0;
// Details tab: how this link stays up to date
function renderHealth() {
  $('#health').innerHTML = `${liveHowHtml()}<p class="hint">${L('Problems in the Summary are checked each time the programme or the site files are read.', 'تُفحص «المشكلات» في الملخص في كل مرة تُقرأ فيها البرنامج الزمني أو ملفات الموقع.')} <a href="#" data-howto>${L('Weekly routine', 'الخطوات الأسبوعية')}</a></p>`;
}
/* ---------- What sets the finish date, slab formwork that stays in, key dates (v14, 8 Dec 2026) ---------- */
// The chain that sets the finish date: the unfinished activities with the least total float in the programme.
function finishChain() {
  const open = [...DATA.acts.values()].filter(a => a.act < 99.5 && a.start != null && a.float != null && a.float !== '' && !isNaN(+a.float));
  if (!open.length) return [];
  const least = Math.min(...open.map(a => +a.float));
  return open.filter(a => +a.float <= least + 0.05).sort((x, y) => x.start - y.start || x.finish - y.finish || x.id.localeCompare(y.id));
}
// The chain floor by floor, in the order it is built: its dates, its pours, and formwork that waits before it comes out.
function chainSteps(ch) {
  const by = new Map(), steps = [];
  for (const a of ch) { const k = isStruct(a) ? actPkg(a) || 'SB' : '-'; if (!by.has(k)) by.set(k, []); by.get(k).push(a); }
  for (const [k, xs] of by) {
    const from = Math.min(...xs.map(a => a.start)), to = Math.max(...xs.map(a => a.finish));
    if (k === '-') { steps.push({ k: xs.every(a => /\.GE\.HND\.|\.CM\.GEN\./.test(a.id)) ? L('Handover', 'التسليم') : L('Other activities', 'أنشطة أخرى'), t: fmtRange(from, to), from }); continue; }
    const pd = uniq(xs.filter(a => a.stage === 'cast').map(pourDay)).sort((a, b) => a - b), last = pd[pd.length - 1];
    const wait = last == null ? [] : xs.filter(a => a.stage === 'strip' && (a.start - last) / DAY - 1 >= 6);
    const parts = [fmtRange(from, to)];
    if (pd.length) parts.push(L(`${pd.length === 1 ? 'pour on' : 'pours on'} ${listJoin(pd.map(t => fmtD(t)))}`, `${pd.length === 1 ? 'الصب في' : 'الصبات في'} ${listJoin(pd.map(t => fmtD(t)))}`));
    if (wait.length) parts.push(L('formwork out ', 'فك الشدات ') + fmtRange(Math.min(...wait.map(a => a.start)), Math.max(...wait.map(a => a.finish))));
    steps.push({ k: pLong(PKG[k]), t: parts.join(L(', ', '، ')), from });
  }
  return steps.sort((a, b) => a.from - b.from);
}
/* Slab formwork that stays in after its pour: the programme leaves a week or more between the pour and the removal.
   Listed while it is in place now, or when its pour falls in the next 3 weeks. The slabs of the frame only: beam sides
   and columns come out the next day, and a removal that is simply still open (the ramp) is ordinary work in the lists. */
const FLOOR_SLABS = ['1ST/UB', ...['GF', '1ST', '2ND', 'RF'].flatMap(p => [`${p}/SLAB`, `${p}/HRD`])];
function formworkStays() {
  const W = windows().three, out = [];
  for (const w of FLOOR_SLABS.map(k => WORK[k])) {
    if (!w || !w.els.length) continue;
    const acts = linked(w), c = acts.find(a => a.stage === 'cast'), s = acts.find(a => a.stage === 'strip');
    if (!c || !s || s.act >= 99.5 || s.start == null || c.finish == null || (s.start - c.finish) / DAY - 1 < 6) continue;
    const st = c.act >= 99.5 ? 'in' : pourDay(c) <= W.to ? 'soon' : null;
    if (st) out.push({ w, c, s, st, out: s.start });
  }
  return out.sort((a, b) => a.out - b.out || PKG[a.w.pkg].i - PKG[b.w.pkg].i);
}
// Two floors in slab formwork at once: the next floor's formwork starts before the one below is out, so a second set is
// needed; once it has started (v23) both sets are in use, and the floor after it is named with the set it waits for.
const slabLv = p => p === 'RF' ? L('roof', 'السطح') : FLOORLV[p][1]; // v16: a floor's slab is the top of its columns
function formworkSets() {
  const fl = [];
  for (const p of ['GF', '1ST', '2ND', 'RF']) {
    const acts = [`${p}/SLAB`, `${p}/HRD`].flatMap(k => WORK[k] ? linked(WORK[k]) : []);
    const f = acts.filter(a => a.stage === 'form' && a.start != null), s = acts.filter(a => a.stage === 'strip' && a.finish != null);
    if (!f.length || !s.length || s.every(a => a.act >= 99.5)) continue;
    const from = Math.min(...f.map(a => a.start));
    fl.push({ p, from, to: Math.max(...s.map(a => a.finish)), on: from <= DATA.asOf || f.some(a => a.act > 0), up: f.every(a => a.act >= 99.5) });
  }
  for (let i = 1; i < fl.length; i++) {
    if (fl[i].from > fl[i - 1].to || fl[i - 1].to < localToday()) continue;
    const nx = fl[i + 1] && !fl[i + 1].on && fl[i + 1].from <= fl[i].to ? { p: fl[i + 1].p, from: fl[i + 1].from, free: fl[i + 1].from > fl[i - 1].to } : null;
    return { a: fl[i - 1].p, b: fl[i].p, from: fl[i].from, to: fl[i - 1].to, on: fl[i].on, up: fl[i].up, next: nx };
  }
  return null;
}
function formworkSetsText(x) {
  if (!x.on) return L(`A second set of slab formwork and props is needed by ${fmtD(x.from)}: the ${slabLv(x.b)} slab formwork starts then, and the ${slabLv(x.a)} slab formwork stays in to ${fmtD(x.to)}.`,
    `يلزم طقم ثانٍ من شدات البلاطات والدعامات قبل ${fmtD(x.from)}: تبدأ شدات بلاطة ${slabLv(x.b)} حينها، وتبقى شدات بلاطة ${slabLv(x.a)} حتى ${fmtD(x.to)}.`);
  const two = L(`Two sets of slab formwork are in use: the ${slabLv(x.b)} set ${x.up ? 'is up' : 'has started'}, and the ${slabLv(x.a)} set stays in to ${fmtD(x.to)}.`,
    `يُستخدم طقمان من شدات البلاطات الآن: شدات بلاطة ${slabLv(x.b)} ${x.up ? 'مكتملة' : 'بدأت'}، وتبقى شدات بلاطة ${slabLv(x.a)} حتى ${fmtD(x.to)}.`);
  const nx = !x.next ? '' : x.next.free
    ? L(` The ${slabLv(x.next.p)} slab formwork starts on ${fmtD(x.next.from)}, once the ${slabLv(x.a)} set is out.`, ` وتبدأ شدات بلاطة ${slabLv(x.next.p)} في ${fmtD(x.next.from)}، بعد فك طقم ${slabLv(x.a)}.`)
    : L(` The ${slabLv(x.next.p)} slab formwork starts on ${fmtD(x.next.from)}, before the ${slabLv(x.a)} set is out: a third set is needed by then.`, ` وتبدأ شدات بلاطة ${slabLv(x.next.p)} في ${fmtD(x.next.from)} قبل فك طقم ${slabLv(x.a)}: يلزم طقم ثالث حينها.`);
  return two + nx;
}
/* Key dates: the slab pours still to come, the last slab formwork out and the finish, each against last week's programme. */
function keyDates() {
  const K = [], prevOn = PREV && !PREV.none && PREV.forDate === DATA.dataDate;
  const actsOf = (keys, stage) => keys.flatMap(k => WORK[k] && WORK[k].els.length ? linked(WORK[k]) : []).filter(a => a.stage === stage && a.start != null);
  // v16: the plan casts a level's beams, solid slabs and hordi slab on different days, so a pour line names each open
  // pour day; its date is the last one, and its concrete the items still to cast.
  const add = (name, kind, acts, pick) => {
    const open = acts.filter(a => a.act < 99.5); if (!open.length) return;
    const a = open.reduce((m, x) => pick(x) > pick(m) ? x : m);
    K.push({ name, kind, t: pick(a), a, days: kind === 'pour' ? uniq(open.map(pick)).sort((x, y) => x - y) : [], prev: prevOn ? PREV.fin.get(a.id) ?? null : null,
      m3: kind === 'pour' ? sum(uniq(open.flatMap(x => itemsOfAct(x.id))).filter(w => w.els.length), w => w.m3) : 0 });
  };
  for (const p of ['GF', '1ST', '2ND', 'RF']) {
    add(p === 'RF' ? L('Roof slab and beams', 'بلاطة وكمرات السطح') : L(`Slab and beams at ${slabLv(p)}`, `بلاطة وكمرات منسوب ${slabLv(p)}`), 'pour', actsOf([`${p}/UB`, `${p}/BEAM`, `${p}/SLAB`, `${p}/HRD`], 'cast'), pourDay);
  }
  add(L('Last slab formwork out', 'فك آخر شدات البلاطات'), 'strip', actsOf(FLOOR_SLABS, 'strip'), a => a.finish);
  K.sort((a, b) => a.t - b.t);
  if (DATA.fcFinish != null) K.push({ name: L('Programme finish (handover)', 'نهاية البرنامج (التسليم)'), kind: 'finish', t: DATA.fcFinish, a: null, prev: prevOn ? PREV.finish ?? null : null, m3: 0 });
  return K;
}
function renderKeyDates() {
  const box = $('#keyDates'); if (!box || !DATA) return;
  const K = keyDates(); box.hidden = !K.length; if (!K.length) { box.innerHTML = ''; return; }
  const prevOn = PREV && !PREV.none && PREV.forDate === DATA.dataDate, bl = DATA.blFinish;
  const moved = o => { if (o.prev == null) return ''; const d = Math.round((o.t - o.prev) / DAY);
    return d === 0 ? L('as last week', 'كما في الأسبوع الماضي') : L(`last week ${fmtD(o.prev)}, ${plural(Math.abs(d), 'day')} ${d > 0 ? 'later' : 'earlier'}`, `الأسبوع الماضي ${fmtD(o.prev)}، ${d > 0 ? 'تأخر' : 'تقدّم'} ${cnt(Math.abs(d), 'day', true)}`); };
  const row = o => {
    const late = o.kind === 'finish' && bl != null && o.t > bl, d = o.kind === 'finish' && bl != null ? Math.round((o.t - bl) / DAY) : 0;
    const what = o.kind === 'pour' ? (o.days.length > 1 ? L(`${plural(o.days.length, 'pour')}: ${listJoin(o.days.map(t => fmtD(t)))}`, `${cnt(o.days.length, 'pour')}: ${listJoin(o.days.map(t => fmtD(t)))}`) : L('Pour', 'صب')) + (o.m3 >= 0.5 ? L(`, about ${fmtM3(o.m3)}`, `، حوالي ${fmtM3(o.m3)}`) : '')
      : o.kind === 'strip' ? (itemsOfAct(o.a.id).filter(w => w.els.length).map(itemLabel)[0] || sLabel('strip'))
      : bl == null ? '' : L(`Contract finish ${fmtD(bl)}${d > 0 ? `, ${plural(d, 'day')} later` : d < 0 ? `, ${plural(-d, 'day')} earlier` : ''}`, `موعد العقد ${fmtD(bl)}${d > 0 ? `، بعده بـ ${cnt(d, 'day', true)}` : d < 0 ? `، قبله بـ ${cnt(-d, 'day', true)}` : ''}`);
    return `<li><button type="button" data-keydate="${o.t}" title="${esc(L(`See the model on ${fmtD(o.t, true)} in the 4D timeline`, `شاهد النموذج في ${fmtD(o.t, true)} على الخط الزمني 4D`))}"><span class="dot" style="background:var(${o.kind === 'pour' ? '--cast' : o.kind === 'strip' ? '--built' : late ? '--late' : '--built'})"></span>
      <span class="t">${esc(o.name)}</span><span class="p${late ? ' late' : ''}">${esc(fmtD(o.t))}</span>
      <span class="m">${esc([what, moved(o)].filter(Boolean).join(' · '))}</span></button></li>`;
  };
  box.innerHTML = `<h2><span>${L('Key dates', 'التواريخ الرئيسية')}</span><small>${prevOn ? L(`against the programme of ${esc(fmtD(PREV.dataDate))}`, `مقارنة ببرنامج ${esc(fmtD(PREV.dataDate))}`) : L('from the programme', 'من البرنامج الزمني')}</small></h2>
    <ul class="list">${K.map(row).join('')}</ul>
    <p class="hint">${L('Tap a date to see the model on that day in the 4D timeline.', 'اضغط على تاريخ لرؤية النموذج في ذلك اليوم على الخط الزمني 4D.')}</p>`;
}
/* ---------- Problems: what needs looking at, in plain words, most urgent first, each one shown on the model ----------
   act: red, act now. check: amber, to check. plan: for the planner (the programme's own points). note: for information. */
function problemList() {
  const P = [], k = DATA.kpi, W3 = windows().three;
  const p2 = v => v == null || isNaN(v) ? '—' : `${(+v).toFixed(2)}%`;
  // the red ones in Next 3 weeks: work the programme had finished before this week, not reported done
  const od = threeWeekItems().filter(o => o.group === 'od');
  if (od.length) {
    const names = listJoin(od.slice(0, 4).map(o => itemLabel(o.w))) + (od.length > 4 ? L(` and ${od.length - 4} more`, ` و${od.length - 4} أخرى`) : '');
    P.push({ sev: 'act', id: 'pb:od', title: AR() ? `أعمال متأخرة: ${cnt(od.length, 'item')}` : `${plural(od.length, 'work item')} overdue`,
      text: L(`Due before ${fmtD(W3.from)}, not reported done: ${names}.`, `كانت مستحقة قبل ${fmtD(W3.from)} ولم يُبلَّغ عن إنجازها: ${names}.`),
      keys: od.map(o => o.w.key), legend: [['--late', L('Overdue', 'متأخر')]] });
  }
  const fin = DATA.fcFinish ?? parseDash(k.finish), bl = DATA.blFinish ?? parseDash(k.blFinish), late = fin != null && bl != null ? Math.round((fin - bl) / DAY) : 0;
  if (late > 0) { // v14: why it is late, and Show marks the work that sets the date (it opened Top delays before)
    const ch = finishChain(), on = new Set(ch.flatMap(a => itemsOfAct(a.id)).filter(w => w.els.length).map(w => w.key));
    const rest = Object.values(WORK).filter(w => w.els.length && !on.has(w.key) && linked(w).some(a => a.act < 99.5)).map(w => w.key);
    const m = DATA.meta || {}, wd = +m.rootFloat < 0 ? Math.round(-m.rootFloat) : 0;
    // the revised plan's own finish, when the programme file gives it: is the date the plan's, or has work slipped since?
    const pf = parseIso(m.revisionFinishISO), slip = pf != null ? Math.round((fin - pf) / DAY) : null;
    const why = slip == null ? L(` Done ${p2(k.actCum)} against ${p2(k.planCum)} planned.`, ` المنجز ${p2(k.actCum)} مقابل ${p2(k.planCum)} مخطط.`)
      : slip > 0 ? L(` That is ${plural(slip, 'day')} later than the plan's own finish, ${fmtD(pf)}.`, ` أي بعد انتهاء الخطة نفسها (${fmtD(pf)}) بـ ${cnt(slip, 'day', true)}.`)
      : L(' The plan itself finishes on that date.', ' وهو تاريخ انتهاء الخطة نفسها.');
    const rev = m.revision && m.revisionNote ? L(` Plan revision ${m.revision}: ${m.revisionNote}`, ` المراجعة ${m.revision} للخطة: ${m.revisionNoteAr || m.revisionNote}`) : '';
    const p = { sev: 'act', id: 'pb:late', title: L(`Finish forecast ${plural(late, 'day')} late`, `الانتهاء المتوقع متأخر ${cnt(late, 'day', true)}`),
      text: L(`${fmtD(fin, true)} against the contract finish ${fmtD(bl, true)}${wd ? ` (${plural(wd, 'working day')})` : ''}.`, `${fmtD(fin, true)} مقابل موعد العقد ${fmtD(bl, true)}${wd ? ` (${cnt(wd, 'day')} عمل)` : ''}.`) + why + rev };
    if (on.size) Object.assign(p, { keys: [...on], ctx: rest, ey: L('Finish date', 'تاريخ الانتهاء'), fix: chainSteps(ch),
      fixLabel: AR() ? `ما يحدد التاريخ: ${cnt(ch.length, 'activity')} بلا أيام احتياطية` : `What sets the date: ${plural(ch.length, 'activity', 'activities')} with no spare days`,
      legend: [['--late', L('Sets the finish date: no spare days', 'يحدد تاريخ الانتهاء: بلا أيام احتياطية')], ['--next', L('Other work to come', 'أعمال أخرى قادمة')]] });
    else p.view = 'delays';
    P.push(p);
  }
  if (SLV.list.length) {
    const miss = sleevePins().filter(o => o.group === 'svmiss');
    if (miss.length) {
      const n = sum(miss, o => o.idx.length), lt = miss.filter(svLateAny), pe = miss.filter(o => !svLate(o)), nl = sum(lt, o => o.idx.filter(i => SLV.status[i].late).length);
      const sd = fmtD(Math.max(...lt.flatMap(o => o.idx.map(i => SLV.status[i].seen ?? -Infinity))), true);
      const tl = lt.length ? L(`${lt.length < miss.length ? `${plural(nl, 'sleeve is', 'sleeves are')} new` : 'New'} in the model saved on ${sd}, after the concrete was cast (${listJoin(lt.map(o => wLow(o.w)))}). Check on site that ${nl === 1 ? 'it is' : 'they are'} there, then mark ${nl === 1 ? 'it' : 'them'} in sleeves.csv.`,
        `${lt.length < miss.length ? `${cnt(nl, 'sleeve')} ` : ''}جديدة في النموذج المحفوظ في ${sd}، بعد صب الخرسانة (${listJoin(lt.map(o => wLow(o.w)))}). تحقّق في الموقع من وجودها ثم سجّلها في sleeves.csv.`) : '';
      const tp = pe.some(o => o.idx.some(i => !SLV.status[i].late)) ? L(`${listJoin(pe.map(o => itemLabel(o.w)))}: the concrete is cast, but sleeves.csv still says pending.`, `${listJoin(pe.map(o => itemLabel(o.w)))}: صُبّت الخرسانة وما زال sleeves.csv يقول بانتظار التركيب.`) : '';
      P.push({ sev: 'act', id: 'pb:svmiss', view: 'sleeves', title: AR() ? `جلب للتحقق في الموقع: ${n}` : `${plural(n, 'sleeve')} to check on site`, text: [tl, tp].filter(Boolean).join(' ') });
    }
  }
  for (const r of healthRows()) if (r.lv === 'warn' || r.lv === 'bad') P.push({ ...r, sev: r.lv === 'bad' ? 'act' : 'check' });
  const rank = { act: 0, check: 1 };
  return P.sort((a, b) => rank[a.sev] - rank[b.sev]);
}
// Coming up, not a problem: sleeves to fix before the pours of the next 3 weeks.
function reminderList() {
  const R = [];
  if (SLV.list.length) {
    const soon = soonPins();
    if (soon.length) { const n = sum(soon, o => o.idx.length); R.push({ sev: 'note', id: 'rm:svsoon', view: 'sleeves', soon: true, title: AR() ? `جلب للتركيب قبل الصبات القادمة: ${n}` : `${plural(n, 'sleeve')} to fix before the coming ${soon.length === 1 ? 'pour' : 'pours'}`,
      text: soon.slice(0, 3).map(o => L(`${itemLabel(o.w)}: ${plural(o.idx.length, 'sleeve')} before ${fmtD(o.due)}`, `${itemLabel(o.w)}: ${cnt(o.idx.length, 'sleeve')} قبل ${fmtD(o.due)}`)).join(L('; ', '؛ ')) + (soon.length > 3 ? L(`; and ${plural(soon.length - 3, 'more pour')}`, `؛ و${cnt(soon.length - 3, 'pour')} أخرى`) : '') + '.' }); }
  }
  const fw = formworkStays(), sets = formworkSets();
  if (fw.length || sets) { // v14: slab formwork the plan keeps in after the pour, and the second set that calls for
    const line = x => x.st === 'in' ? L(`${itemLabel(x.w)}: out from ${fmtD(x.out)}`, `${itemLabel(x.w)}: تُفك من ${fmtD(x.out)}`)
      : L(`${itemLabel(x.w)}: cast ${fmtD(pourDay(x.c))}, out from ${fmtD(x.out)}`, `${itemLabel(x.w)}: الصب ${fmtD(pourDay(x.c))}، والفك من ${fmtD(x.out)}`);
    const head = fw.slice(0, 2).map(line).join(L('; ', '؛ ')) + (fw.length > 2 ? L(`; and ${fw.length - 2} more`, `؛ و${fw.length - 2} أخرى`) : '');
    const second = sets ? formworkSetsText(sets) : '';
    const cols = { in: ['--form', L('Formwork in place now', 'الشدات في مكانها الآن')], soon: ['--next', L('Cast in the next 3 weeks: its formwork stays in', 'يُصب خلال 3 أسابيع: تبقى شداته')] };
    R.push({ sev: 'note', id: 'rm:formwork', ey: L('Coming up', 'قادم'), title: fw.length ? L('Slab formwork stays in after the pour', 'شدات البلاطات تبقى بعد الصب') : sets.on ? L('Two sets of slab formwork are in use', 'يُستخدم طقمان من شدات البلاطات') : L('A second set of slab formwork is needed', 'يلزم طقم ثانٍ من شدات البلاطات'),
      text: [head && head + '.', second].filter(Boolean).join(' '), keys: fw.map(x => x.w.key), map: new Map(fw.map(x => [x.w.key, cols[x.st][0]])), legend: ['in', 'soon'].filter(s => fw.some(x => x.st === s)).map(s => cols[s]),
      fix: fw.length > 2 ? fw.map(x => ({ k: itemLabel(x.w), t: (x.st === 'in' ? L('formwork in place, out ', 'الشدات في مكانها، الفك ') : L(`cast ${fmtD(pourDay(x.c))}, formwork out `, `الصب ${fmtD(pourDay(x.c))}، فك الشدات `)) + fmtRange(x.s.start, x.s.finish) })) : null,
      fixLabel: L(`All ${fw.length} dates`, `كل التواريخ (${fw.length})`) });
  }
  return R;
}
// The programme's own points (columns before their slab, odd dates, model items without an activity): for the planner.
const plannerList = () => CHECKS.map(c => ({ sev: c.kind === 'info' ? 'note' : 'plan', id: c.id, title: c.title, text: c.text, keys: c.x, ctx: c.y, legend: c.legend, fix: c.fix || null, ey: L('Programme check', 'تدقيق البرنامج الزمني') }));
const SEV = { act: () => L('Act now', 'يتطلب إجراءً الآن'), check: () => L('To check', 'للتحقق'), plan: () => L('For the planner', 'للمخطِّط'), note: () => L('Note', 'ملاحظة') };
function pbOn(p) { return p.view === 'delays' ? delayOn() : p.view ? curView() === p.view && (p.view !== 'sleeves' || !!p.soon === !!S.svSoon) : S.focusCheck === p.id; }
function pbRow(p, open) {
  const on = pbOn(p);
  const btn = p.retry ? `<button class="btn sm" type="button" data-retry>${L('Try now', 'حاول الآن')}</button>`
    : p.view || p.keys?.length ? `<button class="btn sm${on ? ' on' : ''}" type="button" data-pb="${esc(p.id)}" aria-pressed="${on}" aria-label="${esc((on ? L('Back to the full model: ', 'العودة إلى النموذج كاملاً: ') : L('Show on the model: ', 'اعرض على النموذج: ')) + p.title)}">${on ? L('Showing ×', 'معروض ×') : L('Show', 'اعرض')}</button>`
    : p.go ? `<button class="btn sm" type="button" data-open-sec="${p.go}">${L('Open', 'فتح')}</button>` : '';
  const fix = p.fix ? `<details class="fix" data-k="fix:${esc(p.id)}"${open.has('fix:' + p.id) ? ' open' : ''}><summary>${esc(p.fixLabel || L('Ways to fix it', 'طرق المعالجة'))}</summary>${p.fix.map((f, i) => `<p><b>${i + 1}. ${esc(f.k)}.</b> ${esc(f.t)}</p>`).join('')}</details>` : '';
  return `<li class="pb ${p.sev}${on ? ' on' : ''}"><span class="ic" aria-label="${esc(SEV[p.sev]())}">${p.sev === 'note' ? 'i' : '!'}</span><div class="pt"><b>${esc(p.title)}</b><span class="m">${esc(p.text)}</span>${fix}</div>${btn}</li>`;
}
function renderProblems() {
  const box = $('#probSec'); if (!box || !DATA) return;
  const open = new Set([...box.querySelectorAll('details[data-k]')].filter(d => d.open).map(d => d.dataset.k)); // keep what was opened
  const P = problemList(), plan = plannerList(), rem = reminderList(), fine = healthRows().filter(r => r.lv === 'ok' || r.lv === 'info');
  const act = P.filter(p => p.sev === 'act'), chk = P.filter(p => p.sev === 'check'), n = P.length;
  if (plan.some(p => p.id === S.focusCheck)) open.add('plan');
  const grp = (k, xs) => xs.length ? `<li class="pbg ${k}">${SEV[k]()}</li>${xs.map(p => pbRow(p, open)).join('')}` : '';
  const pn = plan.filter(p => p.sev === 'plan').length;
  box.innerHTML = `<h2><span>${L('Problems', 'المشكلات')}</span><small class="pbn ${act.length ? 'bad' : n ? 'warn' : 'ok'}">${n ? L(`${n} to look at`, `${n} للمتابعة`) : L('none', 'لا توجد')}</small></h2>
    ${n ? `<ul class="pbl">${grp('act', act)}${grp('check', chk)}</ul>` : `<p class="pbok"><span class="ic" aria-hidden="true">✓</span><span>${L('Nothing to look at in the programme, the site updates or the links to the model.', 'لا شيء يحتاج متابعة في البرنامج الزمني أو تحديثات الموقع أو روابط النموذج.')}</span></p>`}
    ${rem.length ? `<ul class="pbl rem"><li class="pbg note">${L('Coming up', 'قادم')}</li>${rem.map(p => pbRow(p, open)).join('')}</ul>` : ''}
    ${plan.length ? `<details class="pbd" data-k="plan"${open.has('plan') ? ' open' : ''}><summary>${L('For the planner', 'للمخطِّط')}<span class="n">${pn ? L(`${pn} in the programme`, `${pn} في البرنامج`) : ''}${pn && plan.length > pn ? ' · ' : ''}${plan.length > pn ? (AR() ? cnt(plan.length - pn, 'note') : plural(plan.length - pn, 'note')) : ''}</span></summary><ul class="pbl">${plan.map(p => pbRow(p, open)).join('')}</ul></details>` : ''}
    <details class="pbd" data-k="fine"${open.has('fine') ? ' open' : ''}><summary>${L('Other checks: all fine', 'باقي الفحوصات: سليمة')}<span class="n">${fine.length}</span></summary><ul class="health">${fine.map(r => `<li class="${r.lv}"><span class="ic" aria-label="${r.lv === 'ok' ? L('OK', 'سليم') : L('Note', 'ملاحظة')}">${r.lv === 'ok' ? '✓' : 'i'}</span><span><b>${esc(r.title)}</b>${r.html ? `<span class="m">${r.html}</span>` : ''}</span></li>`).join('')}</ul></details>`;
}
function hlOf(p) { // a problem or programme check, in red on the model (and what it stands on in blue)
  const map = p.map || new Map([...p.keys.map(k => [k, p.legend[0][0]]), ...(p.ctx || []).map(k => [k, p.legend[1]?.[0] || '--next'])]), used = new Set(map.values());
  return { map, label: p.title, legend: p.legend.filter(l => used.has(l[0])), ey: p.ey || L('Problem', 'مشكلة'), text: p.text, fix: p.fix || null };
}
function showProblem(id) {
  const p = [...problemList(), ...plannerList(), ...reminderList()].find(x => x.id === id); if (!p) return;
  if (p.view === 'delays') { if (delayOn()) setView('three'); else toggleDelays(true); return; }
  if (p.view) {
    if (pbOn(p)) { setView('three'); return; }
    if (p.view === 'sleeves') { if (sleeveOn()) setSvSoon(!!p.soon); else toggleSleeves(true, !!p.soon); return; }
    setView(p.view); return;
  }
  if (!p.keys?.length) return;
  if (S.focusCheck === p.id) { clearFocus(); return; }
  const wasCoord = coordOn(); if (wasCoord) S.mode = 'status'; // the coordination view has no programme colours
  S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.legendFilter = null;
  S.hl = hlOf(p); S.focusCheck = p.id;
  if (wasCoord) renderAll(); else { paint(); rerenderLists(); saveHash(); }
  flyToElements([...S.hl.map.keys()].flatMap(k => WORK[k].els));
  showStage();
}
// The colour key on the model: the colours on screen now, each one a button that shows only those elements.
function stampKey() {
  if (storeOn()) return whStampKey();
  if (virtOn() && !S.hl) return rtStampKey();
  if (coordOn() && !S.hl) return coordStampKey();
  if (S.hl) return S.hl.legend.map(([c, l]) => `<span><i style="background:var(${c})"></i>${esc(l)}</span>`).join('') + `<span><i class="ghost"></i>${esc(T_ELSE())}</span>`;
  const c = S.counts || {};
  return legendDefs().filter(d => (c[d.k] || 0) > 0 || S.legendFilter === d.k).map(d => {
    const sw = d.c === 'ghost' ? '<i class="ghost"></i>' : `<i style="background:var(${d.c})"></i>`, lab = esc(d.s || d.label);
    if (d.k === 'dim') return `<span>${sw}${lab}</span>`;
    const n = c[d.k] || 0, tip = `${d.label}: ${sleeveOn() ? cnt(n, 'sleeve') : cnt(n, 'element')}. ${S.legendFilter === d.k ? L('Tap to show all again.', 'اضغط لإظهار الكل مرة أخرى.') : L('Tap to show only these.', 'اضغط لإظهار هذه فقط.')}`;
    return `<button type="button" data-k="${d.k}" aria-pressed="${S.legendFilter === d.k}" title="${esc(tip)}">${sw}${lab}</button>`;
  }).join('');
}
function renderStamp() {
  let t, plain = false; const how = () => { plain = true; return DATA.siteUsed.length ? '<small>' : '<small class="how">'; }; // phones: the dated views keep the title, date and colour key
  const D = (x, y) => `<span class="mono">${esc(fmtD(x, y))}</span>`;
  const head = (ey, b) => `<span class="ey">${ey}</span><b>${b}</b>`;
  if (S.hl) t = head(esc(S.hl.ey || L('Programme check', 'تدقيق البرنامج الزمني')), esc(S.hl.label));
  else if (storeOn()) t = whStampHead(head);
  else if (virtOn()) t = rbStampHead(head);
  else if (coordOn()) t = coordStampHead(head);
  else if (S.mode === 'time') t = `<span class="tlhead">${head(L('4D timeline', 'الخط الزمني 4D'), `<span class="mono">${esc(fmtDW(S.t))}</span>`)}<small>${L(`Programme dates: recorded to ${esc(fmtD(DATA.dataDate))}, forecast after`, `تواريخ البرنامج الزمني: مسجّلة حتى ${esc(fmtD(DATA.dataDate))}، ومتوقعة بعده`)}</small></span>`; // phones hide the head: the date bar has it
  else if (svSoonOn()) {
    const pins = S.pins || [], n = sum(pins, o => o.idx.length);
    t = `${head(L('MEP sleeves · coming up', 'جلب MEP · القادمة'), AR() ? `جلب للتركيب قبل الصبات القادمة: ${n}` : `${plural(n, 'sleeve')} to fix before the coming ${pins.length === 1 ? 'pour' : 'pours'}`)}<small>${L(`Only the pours up to ${esc(fmtD(windows().three.to))}; the other sleeves are hidden`, `الصبات حتى ${esc(fmtD(windows().three.to))} فقط؛ باقي الجلب مخفية`)}</small>`;
  }
  else if (sleeveOn()) {
    const n = SLV.status.filter(x => x.s === 'pending').length, pins = S.pins || [], nx = pins.find(o => o.group === 'svpend' && o.due != null), nm = SLV.status.filter(x => x.s === 'missed').length;
    t = `${head(L('MEP sleeves', 'جلب الأعمال الكهروميكانيكية'), L(`${plural(n, 'sleeve')} to provide`, `${cnt(n, 'sleeve')} للتركيب`))}<small>${L(`${SLV.list.length} round sleeves from the structural model, drawn larger than real size${nx ? `. Next pour: ${esc(fmtD(nx.due))}` : ''}${nm ? `. ${nm} to check on site` : ''}`, `${SLV.list.length} جلبة دائرية من النموذج الإنشائي، مرسومة أكبر من حجمها الحقيقي${nx ? `. الصبة التالية: ${esc(fmtD(nx.due))}` : ''}${nm ? `. للتحقق في الموقع: ${nm}` : ''}`)}</small>`;
  }
  else if (changeOn()) t = `${head(L('Last week', 'الأسبوع الماضي'), `${L('Done since', 'المنجز منذ')} ${D(PREV.dataDate, true)}`)}${how()}${L(`Programme ${esc(fmtD(PREV.dataDate))} to ${esc(fmtD(DATA.dataDate))}${DATA.siteUsed.length ? `, plus site updates to ${esc(fmtD(DATA.asOf))}` : ''}`, `البرنامج الزمني من ${esc(fmtD(PREV.dataDate))} إلى ${esc(fmtD(DATA.dataDate))}${DATA.siteUsed.length ? `، مع تحديثات الموقع حتى ${esc(fmtD(DATA.asOf))}` : ''}`)}</small>`;
  else if (delayOn()) t = `${head(L('Plan vs actual', 'المخطط والفعلي'), `${L('Top delays at', 'أكبر التأخيرات في')} ${D(DATA.dataDate, true)}`)}<small>${L('Days late against the plan, from the programme', 'أيام التأخير مقارنة بالخطة، من البرنامج الزمني')}</small>`;
  else if (S.mode === 'cost') { const C = costFig(); t = `${head(L('Cost (5D)', 'التكلفة (5D)'), `${L('Earned', 'المكتسب')} ${esc(fmtSAR(C.earned))} ${L('of', 'من')} ${esc(fmtSAR(C.budget))}`)}<small>${L(`Programme cost at ${esc(fmtD(DATA.asOf))}; plan to date ${esc(fmtSAR(C.planned))}. The model carries the structure, ${esc(fmtSAR(C.model.budget))}: tap a work item or an element for its cost`, `تكلفة البرنامج في ${esc(fmtD(DATA.asOf))}؛ المخطط حتى الآن ${esc(fmtSAR(C.planned))}. يحمل النموذج الهيكل، ${esc(fmtSAR(C.model.budget))}: اضغط على بند أو عنصر لرؤية تكلفته`)}</small>`; }
  else if (S.mode === 'pva') t = `${head(L('Plan vs actual', 'المخطط والفعلي'), D(DATA.dataDate, true))}<small>${L("The plan's baseline % against the actual % in the plan dashboard", 'نسبة الخطة الأساسية مقابل النسبة الفعلية في لوحة متابعة الخطة')}</small>`;
  else if (weekOn() && S.win === 'three') {
    const W = windows().three;
    t = `${head(esc(W.title), `<span class="mono">${esc(fmtRange(W.from, W.to, true))}</span>`)}${how()}${L(`Coloured by the week the concrete is cast, or the week work starts. Programme ${esc(fmtD(DATA.dataDate))}${DATA.siteUsed.length ? `, site updates to ${esc(fmtD(DATA.asOf))}` : ''}`, `اللون حسب أسبوع الصب، أو أسبوع بدء العمل. البرنامج الزمني ${esc(fmtD(DATA.dataDate))}${DATA.siteUsed.length ? `، وتحديثات الموقع حتى ${esc(fmtD(DATA.asOf))}` : ''}`)}</small>`;
  }
  else if (weekOn()) {
    const w = curWin();
    t = `${head(esc(w.label), `<span class="mono">${esc(fmtRange(w.from, w.to, true))}</span>`)}${how()}${L(`Structural work, from the programme of ${esc(fmtD(DATA.dataDate))}${DATA.siteUsed.length ? ` and site updates to ${esc(fmtD(DATA.asOf))}` : ''}`, `الأعمال الإنشائية، من البرنامج الزمني بتاريخ ${esc(fmtD(DATA.dataDate))}${DATA.siteUsed.length ? ` وتحديثات الموقع حتى ${esc(fmtD(DATA.asOf))}` : ''}`)}</small>`;
  }
  else {
    t = `${head(L('Site status', 'حالة الموقع'), D(DATA.asOf, true))}${how()}${DATA.siteUsed.length ? L(`Programme ${esc(fmtD(DATA.dataDate))} plus site updates`, `البرنامج الزمني ${esc(fmtD(DATA.dataDate))} مع تحديثات الموقع`) : L('From the programme', 'من البرنامج الزمني')}</small>`;
  }
  if (S.focus) t += `<small>${L('Showing:', 'المعروض:')} ${esc(S.focusLabel)}</small>`;
  else if (coordOn() && coordFloorText()) t += `<small>${esc(coordFloorText())}</small>`;
  else if (floorText() && !S.hl && !storeOn()) t += `<small>${esc(floorText())}</small>`;
  const k = stampKey();
  $('#stage').classList.toggle('plain', plain);
  $('#stamp').innerHTML = t + (k ? `<span class="k${S.legendFilter || coordOn() || virtOn() || storeOn() ? ' on' : ''}" role="group" aria-label="${L('Colour key', 'مفتاح الألوان')}">${k}</span>` : '');
  const ke = $('#stamp .k'); if (ke) { const more = () => ke.classList.toggle('more', ke.scrollWidth - Math.abs(ke.scrollLeft) - ke.clientWidth > 4); more(); ke.onscroll = more; } // phones: the key scrolls sideways
  if (three && narrow() && Math.abs(stampPad($('#stage').clientHeight) - (three.top || 0)) > 2) resize();
}
function toggleLegend(k) {
  if (k.startsWith('mc:')) { const c = +k.slice(3); S.mepCol = S.mepCol === c ? null : c; S.mepSys = null; paint(); renderCoordSec(); saveHash(); return; }
  if (k.startsWith('rt:') || k.startsWith('wh:')) { // v19: a layer or state of Rebar tracking or the Site warehouse, switched on or off as in Coordination
    const set = k.startsWith('rt:') ? S.rtOff : S.whOff, v = k.slice(3);
    if (set.has(v)) set.delete(v); else set.add(v);
    paint(); saveHash(); return;
  }
  S.legendFilter = S.legendFilter === k ? null : k; S.focus = null; S.focusAct = null; S.focusItem = null; paint(); renderModeBody();
}
function renderLegend() {
  if (S.hl) {
    $('#legTitle').textContent = S.hl.ey || L('Programme check', 'تدقيق البرنامج الزمني');
    $('#legNote').textContent = '';
    $('#legend').innerHTML = S.hl.legend.map(([c, l]) => `<li aria-disabled="true"><span class="sw" style="background:var(${c})"></span><span>${esc(l)}</span></li>`).join('') +
      `<li aria-disabled="true"><span class="sw ghost"></span><span>${T_ELSE()}</span></li>`;
    $('#legHint').innerHTML = `<button class="btn" type="button" data-clear>${L('Back to the full model', 'العودة إلى النموذج كاملاً')}</button>`;
    renderStamp(); return;
  }
  if (coordOn()) { renderCoordLegend(); renderStamp(); return; }
  if (virtOn()) { // v19: the layers and the states, each a switch
    const all = rtAmt('all');
    $('#legTitle').textContent = L('Rebar tracking', 'تتبع حديد التسليح');
    $('#legNote').textContent = L('tap to switch on or off', 'اضغط للإظهار أو الإخفاء');
    $('#legend').innerHTML = `<li class="lgrp" aria-disabled="true">${L('Layers', 'الطبقات')}</li>`
      + `<li role="button" tabindex="0" data-k="rt:s" aria-pressed="${rtOn('s')}"><span class="sw rtbar"></span><span>${L('Rebar: the bars of the 3D rebar shop drawing model', 'الحديد: أسياخ نموذج حديد التسليح ثلاثي الأبعاد')}</span><span class="n">${esc(whNum(all.t, 't'))} ${L('t', 'طن')}</span></li>`
      + (all.m3 != null ? `<li role="button" tabindex="0" data-k="rt:c" aria-pressed="${rtOn('c')}"><span class="sw rtcon"></span><span>${L('Concrete: the structural model', 'الخرسانة: النموذج الإنشائي')}</span><span class="n">${esc(fmtM3(all.m3))}</span></li>` : '')
      + `<li class="lgrp" aria-disabled="true">${L('States', 'الحالات')}</li>`
      + rbLegendDefs().map(d => `<li role="button" tabindex="0" data-k="rt:${d.k}" aria-pressed="${rtOn(d.k)}"><span class="sw" style="background:var(${d.c})"></span><span>${esc(d.label)}</span></li>`).join('');
    $('#legHint').textContent = L("Each line is one bar of the 3D rebar shop drawing model, in the state of its steel; with the bars on, the concrete is see-through and tinted by the state of its pour, and with the bars off it is solid. Used steel is approved by a work inspection request (WIR) in the register, or fixed by the plan with no approved WIR on file. The steel of a work item counts as used in step with its steel fixing % in the plan, one element after another, and its concrete all at once when it is cast; which elements are done on site may differ.",
      'كل خط سيخ واحد من نموذج حديد التسليح ثلاثي الأبعاد، بحالة حديده؛ ومع إظهار الأسياخ تكون الخرسانة شفافة وملوّنة بحالة صبّها، ومع إخفائها تكون مصمتة. الحديد المستخدم معتمد بطلب فحص أعمال (WIR) في السجل، أو مركّب حسب الخطة ولا يوجد طلب فحص معتمد له. يُحتسب حديد كل بند مستخدماً مع تقدّم نسبة تركيب الحديد في الخطة، عنصراً بعد عنصر، وخرسانته كلها مرة واحدة عند صبها؛ وقد تختلف العناصر المنفّذة فعلاً في الموقع.');
    renderStamp(); return;
  }
  if (storeOn()) { // v19: each layer a switch, with the colours it holds under it
    $('#legTitle').textContent = L('Site warehouse', 'مستودع الموقع'); $('#legNote').textContent = L('tap a layer to switch it on or off', 'اضغط على طبقة لإظهارها أو إخفائها');
    const defs = whLegendDefs(), sw = d => d.c === 'ghost' ? `<span class="sw ghost ${d.k}"></span>` : `<span class="sw ${d.k}" style="background:var(${d.c})"></span>`;
    $('#legend').innerHTML = whLayDefs().map(l => `<li role="button" tabindex="0" data-k="wh:${l.l}" aria-pressed="${!S.whOff.has(l.l)}"><span class="sw ${l.cls}"></span><span><b>${esc(l.name)}</b></span>${l.t != null ? `<span class="n">${l.l === 'site' ? '≈' : ''}${esc(whNum(l.t, 't'))} ${L('t', 'طن')}</span>` : ''}</li>`
      + defs.filter(d => d.lay === l.l && (l.l !== 'used' || RB)).map(d => `<li class="sub" aria-disabled="true">${sw(d)}<span>${esc(d.label)}</span></li>`).join('')).join('')
      + defs.filter(d => !d.lay).map(d => `<li aria-disabled="true">${sw(d)}<span>${esc(d.label)}</span></li>`).join('');
    $('#legHint').textContent = L('Each bundle, roll, pipe, bin or carton in the store is one unit, drawn in its state. Used units have left the store. The colour of the steel stands for every item.', 'كل حزمة أو لفة أو ماسورة أو صندوق أو كرتونة في المستودع وحدة واحدة، مرسومة بحالتها. الوحدات المستخدمة خرجت من المستودع. لون الحديد يمثّل كل الأصناف.')
      + (RB ? ' ' + L('Steel: what is used (approved by a WIR, or fixed by the plan) has left the yard; blue bundles are the steel on site the next 3 weeks need, red outlines what they need that is still to come, and purple outlines the steel still to order.', 'الحديد: المستخدم (المعتمد بطلب فحص، أو المركّب حسب الخطة) خرج من الساحة؛ الحزم الزرقاء حديد في الموقع تحتاجه الأسابيع الثلاثة القادمة، والإطارات الحمراء ما تحتاجه وما زال متبقياً للتوريد، والبنفسجية الحديد المطلوب طلبه.') : '');
    renderStamp(); return;
  }
  const defs = legendDefs();
  $('#legTitle').textContent = svSoonOn() ? L('Focus: sleeves for the coming pours', 'التركيز: جلب الصبات القادمة') : sleeveOn() ? L('Focus: MEP sleeves', 'التركيز: جلب MEP') : weekOn() ? L(`Focus: ${curWin().name}`, `التركيز: ${curWin().name}`) : delayOn() ? L('Focus: top delays', 'التركيز: أكبر التأخيرات') : changeOn() ? L(`Focus: done since ${prevDate()}`, `التركيز: المنجز منذ ${prevDate()}`)
    : { status: L('Site status colours', 'ألوان حالة الموقع'), pva: L('Plan vs actual colours', 'ألوان المخطط مقابل الفعلي'), time: L('Status on the chosen date', 'الحالة في التاريخ المختار') }[S.mode];
  $('#legNote').textContent = S.legendFilter ? L('tap again to show all', 'اضغط مرة أخرى لإظهار الكل') : L('tap a colour to show only those', 'اضغط على لون لإظهار عناصره فقط');
  $('#legend').innerHTML = defs.filter(d => (S.counts?.[d.k] || 0) > 0 || !svSoonOn() && ['built', 'notcast', 'next', 'none', 'ontrack', 'behind', 'notdue', 'dim', 'wkw1', 'wkw2', 'wkw3', 'svpend', 'svprov', 'svcast'].includes(d.k)).map(d => {
    const n = S.counts?.[d.k] || 0;
    const sw = d.c === 'ghost' ? '<span class="sw ghost"></span>' : `<span class="sw" style="background:var(${d.c})"></span>`;
    return `<li role="button" tabindex="0" data-k="${d.k}" aria-pressed="${S.legendFilter === d.k}">${sw}<span>${esc(d.label)}</span></li>`;
  }).join('');
  const tabName = L('Summary', 'الملخص');
  const pours = L(" Each work item changes colour as a whole. A floor's slab and beams are one pour: they are cast together, on the last of their casting dates in the plan.", ' يتغيّر لون كل بند كاملاً مرة واحدة. بلاطة كل دور وكمراته صبة واحدة: تُصب معاً في آخر تواريخ صبها في الخطة.');
  const whole = L(' Once work starts on a work item, all of it shows as not cast yet; it turns green once all of its concrete is reported cast. The plan gives one % for the item, not for each element.', ' عند بدء العمل في أي بند يظهر كله غير مصبوب بعد، ويتحول إلى الأخضر عند الإبلاغ عن صب خرسانته كلها. تعطي الخطة نسبة واحدة للبند لا لكل عنصر.');
  $('#legHint').textContent = weekOn() && S.win === 'three' ? L(`Each piece of work takes the colour of the week its concrete is cast in, or the week it starts if it is not cast within these 3 weeks. Numbers on the model match the list in the ${tabName} tab.`, `يأخذ كل عمل لون الأسبوع الذي تُصب فيه خرسانته، أو أسبوع بدئه إن لم يُصب خلال هذه الأسابيع الثلاثة. الأرقام على النموذج تطابق القائمة في قسم «${tabName}».`)
    : svSoonOn() ? L('Sleeves are drawn larger than real size so they can be seen. Only the sleeves for the pours of the next 3 weeks are shown, in the pours they go in; the numbers match the list. Tap a sleeve for its details.', 'تُرسم الجلب أكبر من حجمها الحقيقي لتظهر بوضوح. تظهر فقط جلب صبات الأسابيع الثلاثة القادمة، داخل الصبات التي تُركَّب فيها؛ والأرقام تطابق القائمة. اضغط على جلبة لعرض تفاصيلها.')
    : sleeveOn() ? L('Sleeves are drawn larger than real size so they can be seen. Numbers mark the pours that still have sleeves to confirm. Tap a sleeve for its details.', 'تُرسم الجلب أكبر من حجمها الحقيقي لتظهر بوضوح. الأرقام تشير إلى الصبات التي ما زالت فيها جلب بانتظار التأكيد. اضغط على جلبة لعرض تفاصيلها.')
    : pinsOn() ? L(`Numbers on the model match the list in the ${tabName} tab. Tap a number to see that work alone.`, `الأرقام على النموذج تطابق القائمة في قسم «${tabName}». اضغط على رقم لعرض ذلك العمل وحده.`) : {
    status: L(`From each activity's % complete in the programme${DATA.siteUsed.length ? ', updated with the site updates' : ''}.`, `من نسبة إنجاز كل نشاط في البرنامج الزمني${DATA.siteUsed.length ? '، مع تحديثات الموقع' : ''}.`) + whole,
    pva: L('Compares the plan\'s baseline % with the dashboard\'s actual % at its data date. Site updates are not included here.', 'يقارن نسبة الخطة الأساسية بالنسبة الفعلية في لوحة المتابعة بتاريخ البيانات. لا تُحتسب تحديثات الموقع هنا.'),
    time: L('Drag the date bar or press play.', 'اسحب شريط التاريخ أو اضغط تشغيل.') + pours,
  }[S.mode];
  renderStamp();
}
function actRow(a, x = {}) {
  const st = STAGES[a.stage];
  const items = itemsOfAct(a.id).filter(w => w.els.length);
  const where = items.length ? uniq(items.map(itemLabel)).join(L('; ', '؛ ')) : L('not in the structural model', 'غير موجود في النموذج الإنشائي');
  const flags = [];
  if (x.group === 'carried') flags.push(isPast(a.finish) ? `<span class="late">${esc(dueText(a.finish))}</span>` : `<span>${esc(dueText(a.finish))}</span>`);
  else if (x.lateStart && isPast(a.start)) flags.push(`<span class="late">${L('was due to start', 'كان يجب أن يبدأ')} ${esc(fmtD(a.start))}</span>`);
  if (a.site) flags.push(`<span class="tag">${L('site update', 'تحديث الموقع')} ${esc(fmtD(a.site.t))}</span>`);
  if (a.reversed) flags.push(`<span class="late">${L('dates reversed in the programme', 'التواريخ معكوسة في البرنامج الزمني')}</span>`);
  const m3 = castM3(a);
  const fl = a.float != null && a.float !== '' ? ` · ${L('float', 'الفائض')} ${esc(fmtFloat(a.float))}` : '';
  const dot = x.num ? `<span class="num" style="${pinStyle(x.numGroup)}">${x.num}</span>` : `<span class="dot" style="background:var(${st.color})"></span>`;
  return `<li><button type="button" data-act="${esc(a.id)}" aria-pressed="${S.focusAct === a.id}"${AR() ? ` title="${esc(a.name)}"` : ''}>${dot}
    <span class="t">${esc(aName(a))}</span><span class="p">${esc(pct(a.act))}</span>
    <span class="m">${esc(a.short)} · ${esc(where)}<br>${esc(fmtRange(a.start, a.finish))}${fl}${m3 ? ` · ${L('about', 'حوالي')} ${esc(fmtM3(m3))} ${L('concrete', 'خرسانة')}` : ''}${flags.length ? '<br>' + flags.join(' · ') : ''}</span></button></li>`;
}
/* What changed this week: the last two weekly updates of the programme compared, structural activities only, with
   the site updates since. The numbered list (when shown in 3D) matches the pins on the model. */
function weekChanges() {
  if (!PREV || PREV.none || PREV.forDate !== DATA.dataDate) return null;
  const fin = [], started = [], moved = [], slipped = [], earlier = [];
  for (const a of DATA.acts.values()) {
    if (!isStruct(a) || !PREV.acts.has(a.id)) continue;
    const p0 = PREV.acts.get(a.id), p1 = a.dashAct;
    if (p1 >= 99.5 && p0 < 99.5) fin.push(a);
    else if (p0 <= 0 && p1 > 0) started.push(a);
    else if (p1 > p0 + 0.5) moved.push(a);
    const f0 = PREV.fin.get(a.id); // the two programmes compared, so the programme's own dates
    if (p1 < 99.5 && f0 != null && PF(a) != null) {
      const d = Math.round((PF(a) - f0) / DAY);
      if (d >= 1) slipped.push({ a, d, f0 }); else if (d <= -1) earlier.push({ a, d, f0 });
    }
  }
  const byStart = (x, y) => PS(x.a || x) - PS(y.a || y) || (x.a || x).id.localeCompare((y.a || y).id);
  [fin, started, moved, slipped, earlier].forEach(l => l.sort(byStart));
  const W = windows().three;
  return { fin, started, moved, slipped, earlier, soon: slipped.filter(x => PS(x.a) <= W.to), later: slipped.filter(x => PS(x.a) > W.to), W,
    act0: PREV.actCum, act1: DATA.kpi.actCum, plan0: PREV.planCum, plan1: DATA.kpi.planCum, f0: PREV.finish, f1: DATA.fcFinish };
}
const T_CHG = () => L('What changed this week', 'ما تغيّر هذا الأسبوع');
function siteWords(u) {
  const by = new Map();
  for (const [id, v] of Object.entries(u.progress)) {
    const a = DATA.acts.get(id); if (!a) continue;
    const it = itemsOfAct(id).find(w => w.els.length); const k = it ? (AR() ? wName(it) : wLow(it)) : a.short;
    by.set(k, [...(by.get(k) || []), `${sLow(a.stage)} ${Math.round(v)}%`]);
  }
  return [...by].map(([k, xs]) => `${k}: ${listJoin(xs)}`).join(L('; ', '؛ '));
}
const signed = v => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;
function renderChanges() {
  const box = $('#changes'); if (!box || !DATA) return;
  if (!PREV || PREV.forDate !== DATA.dataDate) { box.hidden = false; box.innerHTML = `<h2><span>${T_CHG()}</span></h2><p class="sum">${L("Reading last week's programme…", 'جارٍ قراءة البرنامج الزمني الأسبوع الماضي…')}</p>`; return; }
  if (PREV.none) { box.hidden = false; box.innerHTML = `<h2><span>${T_CHG()}</span></h2><p class="sum">${L("Last week's programme is not available on this link, so there is nothing to compare yet.", 'البرنامج الزمني الأسبوع الماضي غير متاحة على هذا الرابط، لذا لا توجد مقارنة بعد.')}</p>`; return; }
  box.hidden = false;
  const C = weekChanges(); const D2 = t => `<span class="mono">${esc(fmtD(t))}</span>`;
  const gain = C.act1 != null && C.act0 != null ? C.act1 - C.act0 : null, want = C.plan1 != null && C.plan0 != null ? C.plan1 - C.plan0 : null;
  const fd = C.f1 != null && C.f0 != null ? Math.round((C.f1 - C.f0) / DAY) : null;
  const s1 = gain == null ? '' : L(`Work done went from <span class="mono">${C.act0.toFixed(2)}%</span> to <span class="mono">${C.act1.toFixed(2)}%</span>: <span class="mono">${signed(gain)}</span> points${want != null ? `, against <span class="mono">${signed(want)}</span> planned for the week` : ''}.`,
    `ارتفع المنجز من <span class="mono">${C.act0.toFixed(2)}%</span> إلى <span class="mono">${C.act1.toFixed(2)}%</span>: <span class="mono">${signed(gain)}</span> نقطة${want != null ? `، مقابل <span class="mono">${signed(want)}</span> مخطط لهذا الأسبوع` : ''}.`);
  const s2 = fd == null ? '' : fd === 0 ? L(` The forecast finish stayed at ${D2(C.f1)}.`, ` بقي الانتهاء المتوقع ${D2(C.f1)}.`)
    : L(` The forecast finish moved from ${D2(C.f0)} to ${D2(C.f1)} (${fd > 0 ? `${plural(fd, 'day')} later` : `${plural(-fd, 'day')} earlier`}).`, ` تغيّر الانتهاء المتوقع من ${D2(C.f0)} إلى ${D2(C.f1)} (${fd > 0 ? `تأخر ${cnt(fd, 'day', true)}` : `تقدّم ${cnt(-fd, 'day', true)}`}).`);
  const mt = DATA.meta || {}, rd = parseIso(mt.revisionDate); // v14: a plan revision since last week's programme explains moved dates
  const s3 = mt.revision && mt.revisionNote && rd != null && rd > PREV.dataDate ? L(` The plan was revised on ${D2(rd)} (revision ${esc(mt.revision)}): ${esc(mt.revisionNote)}`, ` روجعت الخطة في ${D2(rd)} (المراجعة ${esc(mt.revision)}): ${esc(mt.revisionNoteAr || mt.revisionNote)}`) : '';
  const cell = (n, l, cls) => `<div class="${cls || ''}"><b>${n}</b><span>${l}</span></div>`;
  const slipRow = x => `<li><button type="button" data-act="${esc(x.a.id)}" aria-pressed="${S.focusAct === x.a.id}"><span class="dot" style="background:var(--late)"></span>
      <span class="t">${esc(aName(x.a))}</span><span class="p late">${AR() ? `+${x.d} يوم` : `+${x.d} d`}</span>
      <span class="m">${esc(x.a.short)} · ${L('programme finish', 'الانتهاء في البرنامج')} ${esc(fmtD(x.f0))} ${L('→', '←')} ${esc(fmtD(PF(x.a)))}${x.a.site ? ` · <span class="tag">${L('site update', 'تحديث الموقع')} ${esc(fmtD(x.a.site.t))}: ${esc(pct(x.a.act))}</span>` : ''}</span></button></li>`;
  const laterTxt = () => { const g = new Map(); for (const x of C.later) { const k = PKG[x.a.short.split('.')[0] === 'SB' ? 'SB' : x.a.short.split('.')[1]]?.k || 'SB'; g.set(k, [...(g.get(k) || []), x]); }
    return [...g].sort((p, q) => PKG[p[0]].i - PKG[q[0]].i).map(([k, xs]) => { const lo = Math.min(...xs.map(x => x.d)), hi = Math.max(...xs.map(x => x.d));
      return `<li>${esc(pLong(PKG[k]))}: ${AR() ? cnt(xs.length, 'activity') : plural(xs.length, 'activity', 'activities')}, ${lo === hi ? L(`+${lo} days`, `+${lo} يوم`) : L(`+${lo} to +${hi} days`, `من +${lo} إلى +${hi} يوم`)}</li>`; }).join(''); };
  const det = (open, sumTxt, body) => `<details class="chg"${open ? ' open' : ''}><summary>${sumTxt}</summary>${body}</details>`;
  const su = DATA.siteUsed;
  box.innerHTML = `<h2><span>${T_CHG()}</span><small>${L('programme', 'البرنامج الزمني')} ${esc(fmtD(PREV.dataDate))} ${L('→', '←')} ${esc(fmtD(DATA.dataDate))}</small></h2>
    <p class="sum">${s1}${s2}${s3}</p>
    <div class="chgk">${cell(C.fin.length, L('finished', 'انتهى'), C.fin.length ? 'good' : '')}${cell(C.started.length, L('started', 'بدأ'))}${cell(C.moved.length, L('moved on', 'تقدّم'))}${cell(C.slipped.length, L('pushed back', 'تأجّل'), C.slipped.length ? 'bad' : '')}</div>
    <p class="hint" style="margin:6px 0 10px">${L('Structural activities in the programme.', 'الأنشطة الإنشائية في البرنامج الزمني.')}${C.earlier.length ? ' ' + L(`${plural(C.earlier.length, 'activity', 'activities')} moved earlier.`, `تقدّم موعد ${cnt(C.earlier.length, 'activity')}.`) : ''}</p>
    ${C.fin.length ? det(false, L(`Finished (${C.fin.length})`, `انتهى (${C.fin.length})`), `<ul class="list">${C.fin.map(a => actRow(a)).join('')}</ul>`) : ''}
    ${C.started.length + C.moved.length ? det(false, L(`Started or moved on (${C.started.length + C.moved.length})`, `بدأ أو تقدّم (${C.started.length + C.moved.length})`), `<ul class="list">${[...C.started, ...C.moved].map(a => actRow(a)).join('')}</ul>`) : ''}
    ${C.soon.length ? det(false, L(`Pushed back, due in the next 3 weeks (${C.soon.length})`, `تأجّل، ومستحق خلال 3 أسابيع (${C.soon.length})`), `<ul class="list">${C.soon.map(slipRow).join('')}</ul>`) : ''}
    ${C.later.length ? det(false, L(`Pushed back, later (${C.later.length})`, `تأجّل، لاحقاً (${C.later.length})`), `<ul class="plain">${laterTxt()}</ul>`) : ''}
    ${su.length ? `<p class="sum" style="margin-top:10px">${L(`Site updates since ${esc(fmtD(DATA.dataDate))}:`, `تحديثات الموقع منذ ${esc(fmtD(DATA.dataDate))}:`)} ${su.map(u => `${esc(siteWords(u))} (${esc(fmtD(u.t))})`).join(L('; ', '؛ '))}.</p>` : ''}
    <div class="acts-row" style="margin-top:10px">${changeOn() ? '' : `<button class="btn" type="button" data-changes>${L('Show it on the model', 'اعرضه على النموذج')}</button>`}<button class="btn" type="button" data-copy-week>${L('Copy weekly summary', 'نسخ الملخص الأسبوعي')}</button></div>`;
}
// A short weekly update to paste into an email or chat for management, the client and the designer.
function weeklyText() {
  const k = DATA.kpi, cc = concreteCast(), C = weekChanges(), W = windows().three, P = pours(lookAhead(W));
  const p2 = v => v == null ? '—' : `${(+v).toFixed(2)}%`;
  const items = as => listJoin(uniq(as.flatMap(a => itemsOfAct(a.id).filter(w => w.els.length)).map(w => AR() ? wName(w) : wLow(w))));
  const out = [L(`Al-Furaih Villa, structure: weekly update, data date ${fmtD(DATA.dataDate, true)}`, `فيلا الفريح، الهيكل الإنشائي: التحديث الأسبوعي، تاريخ البيانات ${fmtD(DATA.dataDate, true)}`), ''];
  out.push(L(`Progress: ${p2(k.actCum)} done against ${p2(k.planCum)} planned${k.spi != null ? ` (SPI ${(+k.spi).toFixed(2)})` : ''}.`,
    `الإنجاز: ${p2(k.actCum)} منجز مقابل ${p2(k.planCum)} مخطط${k.spi != null ? ` (SPI ${(+k.spi).toFixed(2)})` : ''}.`));
  if (C && C.act1 != null && C.act0 != null) out.push(L(`This week: ${signed(C.act1 - C.act0)} points${C.plan1 != null && C.plan0 != null ? ` against ${signed(C.plan1 - C.plan0)} planned` : ''}.${C.fin.length ? ` ${plural(C.fin.length, 'structural activity', 'structural activities')} finished${items(C.fin) ? `: ${items(C.fin)}` : ''}.` : ''}`,
    `هذا الأسبوع: ${signed(C.act1 - C.act0)} نقطة${C.plan1 != null && C.plan0 != null ? ` مقابل ${signed(C.plan1 - C.plan0)} مخطط` : ''}.${C.fin.length ? ` الأنشطة الإنشائية المنتهية: ${C.fin.length}${items(C.fin) ? ` (${items(C.fin)})` : ''}.` : ''}`));
  const fd = C && C.f1 != null && C.f0 != null ? Math.round((C.f1 - C.f0) / DAY) : null;
  if (DATA.fcFinish != null) out.push(L(`Forecast finish: ${fmtD(DATA.fcFinish, true)}${fd ? ` (${fd > 0 ? `${plural(fd, 'day')} later` : `${plural(-fd, 'day')} earlier`} than last week)` : ''}${DATA.blFinish != null ? `; contract finish ${fmtD(DATA.blFinish, true)}` : ''}.`,
    `الانتهاء المتوقع: ${fmtD(DATA.fcFinish, true)}${fd ? ` (${fd > 0 ? `بعد ${cnt(fd, 'day', true)}` : `قبل ${cnt(-fd, 'day', true)}`} مقارنة بالأسبوع الماضي)` : ''}${DATA.blFinish != null ? `؛ الخطة ${fmtD(DATA.blFinish, true)}` : ''}.`));
  { const mt = DATA.meta || {}, rd = parseIso(mt.revisionDate);
    if (mt.revision && mt.revisionNote && rd != null && (!C || rd > PREV.dataDate)) out.push(L(`Plan revision ${mt.revision} (${fmtD(rd)}): ${mt.revisionNote}`, `المراجعة ${mt.revision} للخطة (${fmtD(rd)}): ${mt.revisionNoteAr || mt.revisionNote}`)); }
  if (ELCOST) { const K = costFig(); out.push(L(`Cost: ${fmtSAR(K.earned)} earned of ${fmtSAR(K.budget)} (${Math.round(K.earned / K.budget * 100)}%), plan to date ${fmtSAR(K.planned)}; ${fmtSAR(K.next3)} planned in the next 3 weeks.`,
    `التكلفة: المكتسب ${fmtSAR(K.earned)} من ${fmtSAR(K.budget)} (${Math.round(K.earned / K.budget * 100)}%)، والمخطط حتى الآن ${fmtSAR(K.planned)}؛ والمخطط في الأسابيع الثلاثة القادمة ${fmtSAR(K.next3)}.`)); }
  if (cc.tot) out.push(L(`Concrete cast: ${Math.round(cc.cast / cc.tot * 100)}% of ${fmtM3(cc.tot)} (plan ${Math.round(cc.plan / cc.tot * 100)}%).`, `الخرسانة المصبوبة: ${Math.round(cc.cast / cc.tot * 100)}% من ${fmtM3(cc.tot)} (المخطط ${Math.round(cc.plan / cc.tot * 100)}%).`));
  if (DATA.siteUsed.length) out.push(`${L('On site since the data date', 'في الموقع منذ تاريخ البيانات')}: ${DATA.siteUsed.map(u => `${siteWords(u)} (${fmtD(u.t)})`).join(L('; ', '؛ '))}.`);
  out.push('', L(`Next 3 weeks (${fmtRange(W.from, W.to, true)}):`, `الأسابيع الثلاثة القادمة (${fmtRange(W.from, W.to, true)}):`));
  if (P.length) for (const q of P) out.push(`- ${L('Pour', 'صب')} ${fmtD(q.t)}${q.carried ? L(' (overdue)', ' (متأخر)') : ''}: ${q.items.map(itemLabel).join(L(', ', '، '))}${L(', ', '، ')}${fmtM3(q.m3)}`);
  else out.push(L('- No pours planned.', '- لا توجد صبات مخططة.'));
  const pend = SLV.status.filter(x => x.s === 'pending').length, sp = sleevePins()[0];
  if (SLV.list.length) out.push(L(`MEP sleeves: ${pend} to provide before their pours${sp && sp.due != null ? `; next ${itemLabel(sp.w)}, ${plural(sp.idx.length, 'sleeve')} before ${fmtD(sp.due)}` : ''}.`,
    `جلب MEP: ${pend} للتركيب قبل صباتها${sp && sp.due != null ? `؛ التالي ${itemLabel(sp.w)}، ${cnt(sp.idx.length, 'sleeve')} قبل ${fmtD(sp.due)}` : ''}.`));
  out.push('', L(`5D view: ${shareUrl()}`, `رابط النموذج: ${shareUrl()}`));
  return out.join('\n');
}
// The 3-week list: work items grouped by week, each with a strip of the three weeks (grey: work, colour: the pour).
function threeBody(W) {
  const la = lookAhead(W); const items = threeWeekItems(); const P = pours(la);
  const inItems = new Set(items.flatMap(o => o.xs.map(x => x.a.id)));
  const loose = la.filter(x => !inItems.has(x.a.id)); // activities with no elements in the model
  const gOf = x => x.group === 'carried' ? 'od' : WEEK_GROUPS[1 + weekIdx(x.a.start, W)];
  const span = W.to + DAY - W.from;
  const strip = (xs, g) => `<span class="gw" aria-hidden="true"><s style="inset-inline-start:33.333%"></s><s style="inset-inline-start:66.667%"></s>${xs.map(x => {
    if (x.group === 'carried') return '<b></b>';
    const bar = (s, f, c) => { const a = Math.max(s, W.from), b = Math.min(f + DAY, W.to + DAY); return b <= a ? '' : `<i style="inset-inline-start:${((a - W.from) / span * 100).toFixed(2)}%;width:${Math.max(1.6, (b - a) / span * 100).toFixed(2)}%;background:var(${c})"></i>`; };
    if (x.a.stage !== 'cast') return bar(x.a.start, x.a.finish, '--faint');
    const pd = pourDay(x.a); // the coloured bar is the pour itself
    return (pd > x.a.start ? bar(x.a.start, pd - DAY, '--faint') : '') + bar(pd, x.a.finish, GROUP_COLOR[g]);
  }).join('')}</span>`;
  const row = o => `<li><button type="button" data-item="${esc(o.w.key)}" aria-pressed="${S.focusItem === o.w.key}">${weekOn() ? `<span class="num" style="${pinStyle(o.group)}">${o.n}</span>` : `<span class="dot" style="background:var(${GROUP_COLOR[o.group]})"></span>`}
      <span class="t">${esc(itemLabel(o.w))}</span><span class="p">${o.cast ? `<span class="pl">${L('pour', 'صب')}</span> ${esc(fmtD(pourDay(o.cast)))}` : ''}</span>
      <span class="m">${esc(calloutText(o))}${strip(o.xs, o.group)}</span></button></li>`;
  const counts = WEEK_GROUPS.map(g => [g, items.filter(o => o.group === g).length + loose.filter(x => gOf(x) === g).length]).filter(([, n]) => n);
  const sumTxt = counts.map(([g, n]) => g === 'od' ? L(`${n} overdue`, `${n} متأخر`) : L(`${n} in week ${g[1]}`, `${n} في الأسبوع ${g[1]}`));
  const pourWeek = p => p.carried ? 'od' : WEEK_GROUPS[1 + weekIdx(p.t, W)];
  return `<p class="sum">${items.length + loose.length ? L(`${esc(listJoin(sumTxt))}. Tap one to see it in the model.`, `${esc(listJoin(sumTxt))}. اضغط على أي منها لرؤيته في النموذج.`) : L('Nothing is due in these 3 weeks.', 'لا يوجد عمل مستحق في هذه الأسابيع الثلاثة.')}</p>
    <div class="acts-row"><button class="btn" type="button" data-copy>${L('Copy list', 'نسخ القائمة')}</button></div>
    <p class="gkey"><span class="gw" aria-hidden="true"><s style="inset-inline-start:33.333%"></s><s style="inset-inline-start:66.667%"></s><i style="inset-inline-start:4%;width:22%;background:var(--faint)"></i><i style="inset-inline-start:45%;width:5%;background:var(--wk2)"></i></span>${L('The 3 weeks: grey bars are work, a coloured bar is the pour.', 'الأسابيع الثلاثة: الأشرطة الرمادية للأعمال، والشريط الملوّن للصب.')}</p>
    <ul class="list">${WEEK_GROUPS.map(g => {
      const xs = items.filter(o => o.group === g), ls = loose.filter(x => gOf(x) === g);
      if (!xs.length && !ls.length) return '';
      return `<li class="grp wk"><i style="background:var(${GROUP_COLOR[g]})"></i>${esc(weekHead(g, W))}</li>` + xs.map(row).join('') + ls.map(x => actRow(x.a, x)).join('');
    }).join('')}</ul>
    ${P.length ? `<div class="pour"><b>${L('Concrete to pour: about', 'الخرسانة المطلوب صبها: حوالي')} ${esc(fmtM3(sum(P, p => p.m3)))}</b> ${L(`in ${plural(P.length, 'pour')}, from the model volumes:`, `في ${cnt(P.length, 'pour', true)}، من كميات النموذج:`)}<br>${P.map(p => `<span class="wkdot" style="background:var(${GROUP_COLOR[pourWeek(p)]})"></span>${esc(fmtD(p.t))}${p.carried ? ` <span class="late">${L('overdue', 'متأخر')}</span>` : ''}: ${esc(p.items.map(itemLabel).join(L(', ', '، ')))}, ${esc(fmtM3(p.m3))}`).join('<br>')}</div>` : ''}`;
}
const T_FULL = () => L('Show the full model', 'إظهار النموذج كاملاً');
// The list for the view on the model, in the Summary: its numbers match the pins on the model.
function renderModeBody() {
  const box = $('#modeBody'); const v = curView();
  box.hidden = v === 'coord' || v === 'sleeves';
  if (box.hidden) { box.innerHTML = ''; return; }
  const W = windows(), head = (t, s) => `<h2><span>${esc(t)}</span>${s ? `<small>${s}</small>` : ''}</h2>`;
  if (v === 'three') { box.innerHTML = head(viewName('three'), esc(fmtRange(W.three.from, W.three.to, true))) + threeBody(W.three); return; }
  if (v === 'site') {
    const su = DATA.siteUsed;
    box.innerHTML = `<div id="siteMeters"></div>${su.length ? `<p class="sum" style="margin-top:10px">${L(`Site updates since ${esc(fmtD(DATA.dataDate))}:`, `تحديثات الموقع منذ ${esc(fmtD(DATA.dataDate))}:`)} ${su.map(u => `${esc(siteWords(u))} (${esc(fmtD(u.t))})`).join(L('; ', '؛ '))}.</p>` : ''}`;
    renderFloorProgress(); return;
  }
  if (v === 'done') {
    const hd = head(viewName('done'), PREV && !PREV.none && PREV.forDate === DATA.dataDate ? `${L('programme', 'البرنامج الزمني')} ${esc(fmtD(PREV.dataDate))} ${L('→', '←')} ${esc(fmtD(DATA.dataDate))}` : '');
    if (!PREV || PREV.forDate !== DATA.dataDate) { box.innerHTML = hd + `<p class="sum">${L("Reading last week's programme…", 'جارٍ قراءة البرنامج الزمني الأسبوع الماضي…')}</p>`; return; }
    if (PREV.none) { box.innerHTML = hd + `<p class="sum">${L("Last week's programme is not available on this link.", 'البرنامج الزمني الأسبوع الماضي غير متاحة على هذا الرابط.')}</p>`; return; }
    const C = weekChanges(), CH = changeItems(), mono = x => `<span class="mono">${esc(x)}</span>`;
    const gain = C.act1 != null && C.act0 != null ? C.act1 - C.act0 : null, want = C.plan1 != null && C.plan0 != null ? C.plan1 - C.plan0 : null;
    const tx = L(`<b>${C.fin.length} finished</b>, ${C.started.length} started, ${C.moved.length} moved on${C.slipped.length ? `, <span class="late">${C.slipped.length} pushed back</span>` : ''}.${gain != null ? ` Work done ${mono(signed(gain))} points${want != null ? ` against ${mono(signed(want))} planned` : ''}.` : ''}`,
      `<b>انتهى ${C.fin.length}</b>، وبدأ ${C.started.length}، وتقدّم ${C.moved.length}${C.slipped.length ? `، و<span class="late">تأجّل ${C.slipped.length}</span>` : ''}.${gain != null ? ` المنجز ${mono(signed(gain))} نقطة${want != null ? ` مقابل ${mono(signed(want))} مخطط` : ''}.` : ''}`);
    box.innerHTML = hd + `<p class="sum">${tx} ${L('Tap one to see it in the model.', 'اضغط على أي منها لرؤيته في النموذج.')}</p>
      <div class="acts-row"><button class="btn" type="button" data-copy-week>${L('Copy weekly summary', 'نسخ الملخص الأسبوعي')}</button></div>
      ${CH.length ? `<ul class="list">${CH.map(o => `<li><button type="button" data-item="${esc(o.w.key)}" aria-pressed="${S.focusItem === o.w.key}"><span class="num" style="${pinStyle(o.group)}">${o.n}</span><span class="t">${esc(itemLabel(o.w))}</span><span class="p"></span><span class="m">${esc(calloutText(o))}</span></button></li>`).join('')}</ul>` : `<p class="empty">${L('Nothing in the model moved on since then.', 'لم يتقدّم أي عنصر في النموذج منذ ذلك الحين.')}</p>`}`;
    return;
  }
  if (v === 'next') {
    const w = W.next, la = lookAhead(w); const P = pours(la);
    if (weekOn()) { const wm = new Map(weekItems().map(o => [o.w.key, o])); for (const x of la) { const o = itemsOfAct(x.a.id).map(it => wm.get(it.key)).find(Boolean); if (o) { x.num = o.n; x.numGroup = o.group; } } }
    const n = g => la.filter(x => x.group === g).length;
    const past = w.from <= localToday(), nLate = past ? 0 : la.filter(x => x.group === 'carried' && isPast(x.a.finish)).length, nDue = n('carried') - nLate;
    const parts = AR() ? [nLate && `${nLate} متأخر`, nDue && (past ? `${nDue} مرحّل` : `${nDue} مستحق قبل ${fmtD(w.from)}`), n('progress') && `${n('progress')} قيد التنفيذ`, n('starting') && `${n('starting')} تبدأ`].filter(Boolean)
      : [nLate && `${nLate} overdue`, nDue && (past ? `${nDue} carried over` : `${nDue} due before ${fmtD(w.from)}`), n('progress') && `${n('progress')} in progress`, n('starting') && `${n('starting')} starting`].filter(Boolean);
    box.innerHTML = head(viewName('next'), esc(fmtRange(w.from, w.to, true))) + `<p class="sum">${la.length ? L(`${esc(listJoin(parts))} by ${esc(fmtD(w.to, true))}. Tap one to see it in the model.`, `${esc(listJoin(parts))} حتى ${esc(fmtD(w.to, true))}. اضغط على أي منها لرؤيته في النموذج.`) : L('Nothing is due in this window.', 'لا يوجد عمل مستحق في هذه الفترة.')}</p>
      <div class="acts-row"><button class="btn" type="button" data-copy>${L('Copy list', 'نسخ القائمة')}</button></div>
      <ul class="list">${laGroups(la, w).map(o => `<li class="grp">${esc(o.label)}</li>` + o.xs.map(x => actRow(x.a, x)).join('')).join('')}</ul>
      ${P.length ? `<div class="pour"><b>${L('Concrete to pour: about', 'الخرسانة المطلوب صبها: حوالي')} ${esc(fmtM3(sum(P, p => p.m3)))}</b> ${L(`in ${plural(P.length, 'pour')}, from the model volumes:`, `في ${cnt(P.length, 'pour', true)}، من كميات النموذج:`)}<br>${P.map(p => `${esc(fmtD(p.t))}${pourTag(p) ? ` <span${isPast(p.a.finish) ? ' class="late"' : ''}>${esc(pourTag(p))}</span>` : ''}: ${esc(p.items.map(itemLabel).join(L(', ', '، ')))}, ${esc(fmtM3(p.m3))}`).join('<br>')}</div>` : ''}`;
    return;
  }
  if (v === 'cost') {
    box.innerHTML = head(viewName('cost'), esc(fmtD(DATA.asOf, true))) + costBody();
    return;
  }
  if (v === 'store') {
    box.innerHTML = head(viewName('store'), esc(L(`register ${fmtD(parseIso(WH.updated), true)}`, `السجل ${fmtD(parseIso(WH.updated), true)}`))) + whBody();
    return;
  }
  if (v === 'virtual') {
    box.innerHTML = head(viewName('virtual'), esc(L(`plan of ${fmtD(DATA.dataDate, true)}`, `خطة ${fmtD(DATA.dataDate, true)}`))) + rbBody();
    return;
  }
  if (v === 'pva') {
    const DL = delayItems(); const late = DL.filter(o => o.group === 'late').length;
    const row = o => `<li><button type="button" data-item="${esc(o.w.key)}" aria-pressed="${S.focusItem === o.w.key}">${delayOn() ? `<span class="num" style="${pinStyle(o.group)}">${o.n}</span>` : `<span class="dot" style="background:var(${GROUP_COLOR[o.group]})"></span>`}
        <span class="t">${esc(itemLabel(o.w))}</span><span class="p${o.group === 'late' ? ' late' : ''}">${o.days ? AR() ? `${o.days} يوم` : `${o.atLeast ? '≥' : o.exact ? '' : '~'}${o.days} d` : '—'}</span>
        <span class="m">${o.days ? esc(AR() ? daysText(o) : daysText(o).replace(/^./, c => c.toUpperCase())) : L('Behind plan', 'خلف الخطة')}${o.a ? `: ${esc(o.a.short)} ${esc(sLow(o.a.stage))}${L(', forecast to finish ', '، الانتهاء المتوقع ')}${esc(fmtD(PF(o.a)))}` : ''}${o.a && +o.a.float < 0 ? ` · <span title="${L('Negative total float: on the critical path', 'فائض كلي سالب: على المسار الحرج')}">${L('critical, float', 'حرج، الفائض')} ${esc(fmtFloat(o.a.float))}</span>` : ''}
        <span class="pv">${L('Plan', 'المخطط')} ${esc(pct(o.plan))}${L(', done ', '، المنجز ')}${esc(pct(o.act))}</span><span class="bar"><i style="width:${Math.min(100, o.act)}%;background:var(--built)"></i><u style="inset-inline-start:${Math.min(99.5, o.plan)}%"></u></span></span></button></li>`;
    box.innerHTML = `<h2><span>${L('Top delays at', 'أكبر التأخيرات في')} ${esc(fmtD(DATA.dataDate))}</span><small>${DL.length ? L(`${plural(DL.length, 'work item')} behind plan`, `${cnt(DL.length, 'item')} خلف الخطة`) : ''}</small></h2>
      <p class="sum">${DL.length ? L(`${late ? `${plural(late, 'work item')} late, ` : ''}most days late first. Days late compare the dashboard's forecast finish with the baseline.`, `${late ? `المتأخرة: ${late}. ` : ''}الأكثر تأخيراً أولاً. تقارن أيام التأخير الانتهاء المتوقع في لوحة المتابعة بالخطة الأساسية.`) : L('Everything is on plan.', 'كل شيء حسب الخطة.')}</p>
      ${DL.length ? `<div class="acts-row"><button class="btn${S.delayFocus ? ' on' : ''}" type="button" data-delays aria-pressed="${S.delayFocus}">${S.delayFocus ? T_FULL() : L('Show only these in 3D', 'اعرض هذه فقط في النموذج')}</button><button class="btn" type="button" data-copy-delays>${L('Copy list', 'نسخ القائمة')}</button></div>` : ''}
      <ul class="list">${DL.map(row).join('')}</ul>`;
    return;
  }
  {
    const t = S.t;
    const active = [...DATA.acts.values()].filter(a => isStruct(a) && a.start != null && a.start <= t && a.finish + DAY > t).sort((a, b) => a.start - b.start);
    box.innerHTML = `<h2><span>${L('Working on', 'الأعمال الجارية في')} ${esc(fmtD(t, true))}</span><small>${cnt(active.length, 'activity')}</small></h2>
      <ul class="list">${active.length ? active.slice(0, 14).map(a => actRow(a)).join('') : `<li class="empty">${L('No structural activity on this date.', 'لا يوجد نشاط إنشائي في هذا التاريخ.')}</li>`}</ul>`;
  }
}
// The sleeve register in the side panel: pours with sleeves still to provide, soonest first.
function renderSleeves() {
  const box = $('#sleeveSec'); if (!box) return;
  if (!SLV.list.length || !sleeveOn()) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  const by = { pending: [], provided: [], cast: [], missed: [], notneeded: [] };
  SLV.status.forEach((st, i) => by[st.s].push(i));
  const soon = svSoonOn(), pins = svPins(), on = sleeveOn(), next = pins.find(o => o.group === 'svpend');
  const sp = soon ? pins : soonPins(), nSoon = sum(sp, o => o.idx.length), W3 = windows().three;
  const n = k => by[k].length;
  const parts = [n('pending') && L(`${n('pending')} to provide before their pours`, `${n('pending')} للتركيب قبل صباتها`), n('provided') && L(`${n('provided')} provided`, `${n('provided')} مركّبة`),
    n('cast') && L(`${n('cast')} in concrete already cast`, `${n('cast')} في خرسانة مصبوبة`), n('missed') && L(`${n('missed')} to check`, `${n('missed')} للتحقق`), n('notneeded') && L(`${n('notneeded')} not needed`, `${n('notneeded')} غير مطلوبة`)].filter(Boolean);
  const row = o => `<li><button type="button" data-item="${esc(o.w.key)}" aria-pressed="${S.focusItem === o.w.key}">${on ? `<span class="num" style="${pinStyle(o.group)}">${o.n}</span>` : `<span class="dot" style="background:var(${GROUP_COLOR[o.group]})"></span>`}
      <span class="t">${esc(itemLabel(o.w))}</span><span class="p">${o.due != null ? `<span class="pl">${L('pour', 'صب')}</span> ${esc(fmtD(o.due))}` : ''}</span>
      <span class="m">${esc(sleeveRowText(o))}<span class="svtags">${o.idx.map(i => `<i>${esc(SLV.list[i].id)}</i>`).join(' ')}</span></span></button></li>`;
  const byPour = k => { const g = new Map(); for (const i of by[k]) { const p = SLV.list[i].pour; g.set(p, [...(g.get(p) || []), i]); } return [...g].sort((a, b) => PKG[a[0].split('/')[0]].i - PKG[b[0].split('/')[0]].i); };
  const done = k => n(k) ? `<details class="more"><summary>${{ provided: L('Provided', 'مركّبة'), cast: L('In concrete already cast', 'في خرسانة مصبوبة'), notneeded: L('Not needed', 'غير مطلوبة') }[k]} (${n(k)})</summary><ul class="plain">${byPour(k).map(([p, xs]) => `<li>${esc(WORK[p] ? itemLabel(WORK[p]) : p)}: ${esc(sleeveSizes(xs))} <span class="svtags">${xs.map(i => `<i>${esc(SLV.list[i].id)}</i>`).join(' ')}</span></li>`).join('')}</ul></details>` : '';
  box.innerHTML = `<h2><span>${L('MEP sleeves', 'جلب الأعمال الكهروميكانيكية')}</span><small>${L('builder work, from the structural model', 'أعمال الفتحات، من النموذج الإنشائي')}</small></h2>
    ${soon ? `<p class="sum">${L(`Coming up: ${plural(nSoon, 'sleeve')} to fix before the ${pins.length === 1 ? 'pour' : 'pours'} of the next 3 weeks, up to ${esc(fmtD(W3.to, true))}. The other sleeves are hidden.`, `قادم: ${cnt(nSoon, 'sleeve')} للتركيب قبل صبات الأسابيع الثلاثة القادمة، حتى ${esc(fmtD(W3.to, true))}. باقي الجلب مخفية.`)}</p>`
    : `<p class="sum">${L(`${SLV.list.length} round sleeves: ${esc(listJoin(parts))}.`, `${SLV.list.length} جلبة دائرية: ${esc(listJoin(parts))}.`)}${next ? ' ' + L(`Next: ${esc(itemLabel(next.w))}, ${plural(next.idx.length, 'sleeve')}${next.due != null ? ` before the pour on ${esc(fmtD(next.due, true))}` : ''}.`, `التالي: ${esc(itemLabel(next.w))}، ${cnt(next.idx.length, 'sleeve')}${next.due != null ? ` قبل الصب في ${esc(fmtD(next.due, true))}` : ''}.`) : ''}</p>`}
    <div class="acts-row">${nSoon ? `<button class="btn${soon ? ' on' : ''}" type="button" data-svsoon aria-pressed="${soon}">${soon ? L('Show all sleeves', 'إظهار كل الجلب') : L(`Only the coming pours (${nSoon})`, `الصبات القادمة فقط (${nSoon})`)}</button>` : ''}<button class="btn" type="button" data-copy-sleeves>${L('Copy list', 'نسخ القائمة')}</button></div>
    ${pins.length ? `<ul class="list">${pins.map(row).join('')}</ul>` : `<p class="empty">${L('No sleeves are waiting for a pour.', 'لا توجد جلب بانتظار الصب.')}</p>`}
    ${soon ? '' : done('provided') + done('cast') + done('notneeded')}
    ${SLV.problems.length ? `<ul class="probs">${SLV.problems.slice(0, 6).map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="hint">${L('Sleeves are fixed with the formwork and steel, and checked before each pour. Mark them in <code>sleeves.csv</code> (date, sleeve, status, by, note): one line can name a sleeve (GF-07), a pour (GF/BEAM) or a floor (GF).', 'تُركَّب الجلب مع الشدات والحديد وتُفحص قبل كل صبة. سجّلها في <code>sleeves.csv</code> (date, sleeve, status, by, note): يمكن أن يذكر السطر جلبة (GF-07) أو صبة (GF/BEAM) أو دوراً (GF).')}${SLV.info?.rect ? ' ' + L(`The ${SLV.info.rect} rectangular openings are not included yet.`, `الفتحات المستطيلة (${SLV.info.rect}) غير مشمولة بعد.`) : ''}</p>`;
}
function sleevesText() {
  const soon = svSoonOn(), pins = svPins(); const cnts = k => SLV.status.filter(x => x.s === k).length;
  const out = [soon ? L(`Al-Furaih Villa: MEP sleeves to fix before the coming pours (up to ${fmtD(windows().three.to, true)}), ${fmtD(localToday(), true)}`, `فيلا الفريح: جلب الأعمال الكهروميكانيكية المطلوب تركيبها قبل الصبات القادمة (حتى ${fmtD(windows().three.to, true)})، ${fmtD(localToday(), true)}`)
    : L(`Al-Furaih Villa: MEP sleeves to provide before the pours, ${fmtD(localToday(), true)}`, `فيلا الفريح: جلب الأعمال الكهروميكانيكية المطلوب تركيبها قبل الصب، ${fmtD(localToday(), true)}`),
    L(`From the structural model (${SLV.list.length} round sleeves) and the programme of ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `, with site updates to ${fmtD(DATA.asOf, true)}` : ''}.`, `من النموذج الإنشائي (${SLV.list.length} جلبة دائرية) والبرنامج الزمني بتاريخ ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `، مع تحديثات الموقع حتى ${fmtD(DATA.asOf, true)}` : ''}.`), ''];
  for (const o of pins) out.push(`${o.n}. ${itemLabel(o.w)}: ${o.due != null ? L(`pour ${fmtD(o.due)}, `, `الصب ${fmtD(o.due)}، `) : ''}${sleeveRowText(o)}: ${o.idx.map(i => SLV.list[i].id).join(L(', ', '، '))}`);
  if (!pins.length) out.push(L('No sleeves are waiting for a pour.', 'لا توجد جلب بانتظار الصب.'));
  if (!soon) out.push('', L(`Provided: ${cnts('provided')}. In concrete already cast: ${cnts('cast')}.`, `مركّبة: ${cnts('provided')}. في خرسانة مصبوبة: ${cnts('cast')}.`));
  if (SLV.info?.rect) out.push(L(`The ${SLV.info.rect} rectangular openings are not included yet.`, `الفتحات المستطيلة (${SLV.info.rect}) غير مشمولة بعد.`));
  out.push('', L(`5D view: ${shareUrl()}`, `رابط النموذج: ${shareUrl()}`));
  return out.join('\n');
}
function toggleSleeves(on = !S.sleeveFocus, soon = false) {
  S.sleeveFocus = on; S.svSoon = on && soon; S.selSleeve = -1;
  if (on) { S.mode = 'status'; S.weekFocus = false; S.changeFocus = false; S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.hl = null; S.focusCheck = null; S.legendFilter = null; S.sel = -1; play(false); }
  renderAll(); if (on) setPanelTab('sum', { keepScroll: true });
  if (on) { const ps = SLV.list.filter((s, i) => SLV.shown[i]).map(s => s.p3); if (ps.length) flyToBox(ps); showStage(); }
}
function setSvSoon(on) { // in the sleeve view: only the sleeves for the coming pours, or all of them again
  S.svSoon = on; S.selSleeve = -1; S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.legendFilter = null;
  paint(); rerenderLists(); saveHash();
  const ps = SLV.list.filter((s, i) => SLV.shown[i]).map(s => s.p3); if (ps.length) flyToBox(ps);
  showStage();
}
function renderFloors() {
  $('#floors').innerHTML = [{ k: 'ALL', name: 'All', note: 'The whole structure', ar: 'الكل', noteAr: 'الهيكل كاملاً' }, ...[...PKGS].reverse()].map(p => `<button type="button" data-floor="${p.k}" aria-pressed="${S.floor === p.k}" title="${esc(pNote(p))}">${esc(pName(p))}</button>`).join('');
  $('#floorNote').textContent = floorText() || L('showing the whole structure', 'يُعرض الهيكل كاملاً');
}
const floorText = () => S.floor === 'ALL' ? '' : AR() ? (S.only ? `${PKG[S.floor].longAr} فقط` : `حتى ${PKG[S.floor].longAr}`) : (S.only ? 'Only the ' : 'Up to the ') + PKG[S.floor].long.toLowerCase();
// Lines in the site file (and drafts) that need fixing, in line order.
function siteProblems() {
  const where = (u, k) => u.draft ? L('Draft', 'مسودة') : `${L('Line', 'السطر')} ${u.lineOf[k] ?? Object.values(u.lineOf)[0] ?? '?'}`;
  return [...SITEINFO.problems,
    ...DATA.siteUnknown.map(({ u, k }) => L(`${where(u, k)}: "${k.replace('FUR.M.C.', '')}" is not an activity in the programme.`, `${where(u, k)}: "${k.replace('FUR.M.C.', '')}" ليس نشاطاً في البرنامج الزمني.`)),
    ...DATA.siteFuture.map(u => L(`${where(u, Object.keys(u.progress)[0])}: the date ${fmtD(u.t, true)} is after today, so it is not used yet.`, `${where(u, Object.keys(u.progress)[0])}: التاريخ ${fmtD(u.t, true)} بعد اليوم، لذا لن يُستخدم الآن.`))]
    .map(t => [lineNo(t) || (/^(Draft|مسودة)/.test(t) ? 1e9 : -1), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
// Older site updates (up to the data date) are no longer used, because the programme is newer. Where the programme
// shows less than such an update, one of the two is wrong, so it is listed.
function siteBehind() {
  const last = new Map();
  for (const u of DATA.siteOld) for (const [k, v] of Object.entries(u.progress)) if (DATA.acts.has(k)) last.set(k, { u, v });
  return [...last].map(([k, x]) => ({ a: DATA.acts.get(k), ...x })).filter(x => x.a.dashAct < x.v - 0.5).sort((p, q) => PS(p.a) - PS(q.a));
}
const siteBehindText = x => L(`${x.a.short} ${sLow(x.a.stage)}: ${pct(x.a.dashAct)} in the programme, ${pct(x.v)} on site on ${fmtD(x.u.t)}`, `${x.a.short} ${sLow(x.a.stage)}: ${pct(x.a.dashAct)} في البرنامج الزمني، و${pct(x.v)} في الموقع بتاريخ ${fmtD(x.u.t)}`);
function renderSite() {
  const act = DATA.siteActive, old = DATA.siteOld, info = SITEINFO, behind = siteBehind();
  const latest = [...SITE].sort((a, b) => b.t - a.t)[0];
  $('#siteWho').textContent = latest ? `${L('latest', 'الأحدث')} ${fmtD(latest.t, true)}${latest.by ? L(', ', '، ') + latest.by : ''}` : L('none yet', 'لا يوجد بعد');
  const probs = siteProblems();
  const row = (u, i) => `<li><button type="button" data-site="${i}" aria-pressed="${S.focusSite === i}"><span class="d">${esc(fmtD(u.t, true))}${u.by ? ' · ' + esc(u.by) : ''}</span>${u.draft ? ` <span class="tag draft">${L('draft, this screen only', 'مسودة، على هذه الشاشة فقط')}</span>` : ''}<br><span dir="auto">${esc(u.note || L('(no note)', '(بلا ملاحظة)'))}</span><br>
    <span class="m">${esc(Object.entries(u.progress).map(([k, v]) => `${k.replace('FUR.M.C.', '')} ${DATA.acts.get(k) ? sLow(DATA.acts.get(k).stage) : ''} ${L('→', '←')} ${v}%`).join(L(', ', '، ')))}</span></button></li>`;
  $('#siteList').innerHTML = `${probs.length ? `<div class="probs"><b>${AR() ? `أسطر تحتاج تصحيحاً في ${esc(info.file || 'الملف')}: ${probs.length}` : `${plural(probs.length, 'line needs', 'lines need')} fixing in ${esc(info.file || 'the file')}`}</b><ul>${probs.slice(0, 6).map(p => `<li>${esc(p)}</li>`).join('')}</ul>${probs.length > 6 ? `<p>${L(`and ${probs.length - 6} more.`, `و${probs.length - 6} أخرى.`)}</p>` : ''}</div>` : ''}
    ${act.length ? `<ul class="site">${act.map(row).join('')}</ul>` : `<p class="empty">${L('None newer than the programme.', 'لا يوجد ما هو أحدث من البرنامج الزمني.')}</p>`}
    ${behind.length ? `<div class="probs"><b>${L(`The programme of ${esc(fmtD(DATA.dataDate))} shows less than older site updates`, `البرنامج الزمني بتاريخ ${esc(fmtD(DATA.dataDate))} تُظهر أقل من تحديثات أقدم من الموقع`)}</b><ul>${behind.slice(0, 6).map(x => `<li>${esc(siteBehindText(x))}</li>`).join('')}</ul><p>${L("Those updates are no longer used, because the programme is newer. If the site is right, ask for the programme's % to be corrected, or add a new site update with today's date.", 'لم تعد هذه التحديثات مستخدمة لأن البرنامج الزمني أحدث منها. إذا كان الموقع هو الصحيح، فاطلب تصحيح النسبة في البرنامج الزمني، أو أضف تحديثاً جديداً بتاريخ اليوم.')}</p></div>` : ''}
    <p class="hint">${AR() ? `الإنجاز المشاهد في الموقع بعد تاريخ بيانات البرنامج الزمني (${esc(fmtD(DATA.dataDate))}). ${info.file ? `مقروء من <code>${esc(info.file)}</code>${info.modified ? `، آخر تعديل ${esc(fmtD(info.modified, true))} ${esc(fmtTime(info.modified))}` : ''}. ` : ''}يتوقف احتساب كل تحديث بمجرد تحديث البرنامج الزمني لما بعد تاريخه${old.length ? `؛ وتحديثات أقدم لم تعد مستخدمة لأن البرنامج الزمني أحدث منها: ${old.length}` : ''}.`
      : `Progress seen on site after the programme's data date (${esc(fmtD(DATA.dataDate))}). ${info.file ? `Read from <code>${esc(info.file)}</code>${info.modified ? `, last changed ${esc(fmtD(info.modified, true))} ${esc(fmtTime(info.modified))}` : ''}. ` : ''}Each update stops counting once the programme is updated past its date${old.length ? `; ${plural(old.length, 'older update is', 'older updates are')} no longer used, because the programme is newer` : ''}.`}</p>`;
  renderDrafts();
}
// The "Add a site update" form: activities due soon first, then the rest.
function fillSiteForm(pick) {
  const sel = $('#sfAct'); const keep = pick || sel.value;
  const W = windows(); const soon = lookAhead({ from: W.this.from, to: W.three.to }).map(x => x.a);
  const soonIds = new Set(soon.map(a => a.id));
  const rest = [...DATA.acts.values()].filter(a => isStruct(a) && !soonIds.has(a.id)).sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const opt = a => `<option value="${esc(a.id)}">${esc(a.short)} · ${esc(aName(a))} (${esc(fmtRange(a.start, a.finish))}${L(', now ', '، الآن ')}${esc(pct(a.act))})</option>`;
  sel.innerHTML = `<option value="">${L('Choose an activity…', 'اختر نشاطاً…')}</option><optgroup label="${L('Due in the next 3 weeks', 'المستحق خلال الأسابيع الثلاثة القادمة')}">${soon.map(opt).join('')}</optgroup><optgroup label="${L('All structural activities', 'كل الأنشطة الإنشائية')}">${rest.map(opt).join('')}</optgroup>`;
  if (keep && DATA.acts.has(keep)) sel.value = keep;
  const d = $('#sfDate'); if (!d.value) d.value = isoDay(localToday());
  const by = $('#sfBy'); if (!by.value) { try { by.value = localStorage.getItem('fur4d.by') || ''; } catch (e) { /* storage blocked */ } }
}
const csvCell = v => /[",;\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
function draftLines() {
  return DRAFTS.flatMap(u => Object.entries(u.progress).map(([k, v]) => [u.date, k.replace('FUR.M.C.', ''), v, u.by, u.note].map(csvCell).join(',')));
}
function renderDrafts() {
  const out = $('#siteDraftOut'); if (!out) return;
  if (!DRAFTS.length) { out.innerHTML = ''; return; }
  const lines = draftLines();
  out.innerHTML = `<p class="hint" style="color:var(--ink)">${AR() ? `<b>${cnt(lines.length, 'draft')} على هذه الشاشة فقط.</b> لمشاركتها مع الجميع، أضف ${lines.length === 1 ? 'هذا السطر' : 'هذه الأسطر'} إلى نهاية <code>site-updates.csv</code> على GitHub (أيقونة القلم، ثم لصق، ثم Commit changes):`
      : `<b>${plural(lines.length, 'draft line')} on this screen only.</b> To share ${lines.length === 1 ? 'it' : 'them'} with everyone, add ${lines.length === 1 ? 'this line' : 'these lines'} to the end of <code>site-updates.csv</code> on GitHub (pencil icon, paste, Commit changes):`}</p>
    <pre class="csv">${esc(lines.join('\n'))}</pre>
    <div class="acts-row"><button class="btn" type="button" data-draft-copy>${AR() ? (lines.length === 1 ? 'نسخ السطر' : 'نسخ الأسطر') : `Copy ${lines.length === 1 ? 'line' : 'lines'}`}</button><button class="btn" type="button" data-draft-dl>${L('Download the updated file', 'تنزيل الملف المحدّث')}</button><button class="btn" type="button" data-draft-clear>${L('Clear drafts', 'مسح المسودات')}</button></div>`;
}
function renderMapping() {
  const rows = PKGS.flatMap(p => Object.values(WORK).filter(w => w.pkg === p.k).map(w => `<tr><td>${esc(pName(p))}</td><td>${esc(wName(w))}</td><td>${w.acts.length ? esc(w.acts.map(x => x.replace('FUR.M.C.', '')).join(', ')) : '—'}</td><td class="r">${w.els.length}</td><td class="r">${w.m3 ? esc(fmtM3(w.m3)) : '—'}</td></tr>`)).join('');
  const layers = LAYERS.filter(l => l.on).map(l => L(l.name, l.ar)).join(L(', ', '، '));
  $('#mapping').innerHTML = AR() ? `<p>يُصنَّف كل عنصر في Revit ضمن بند حسب رمز البند الفرعي في جدول الكميات (BOQ) والفئة والمنسوب. وكما في الخطة، تتبع الأعمدة والجدران الدور الذي تحمل بلاطته (أعمدة الدور الأرضي من B00 حتى L00)، وأعمدة القبو هي أعمدة المنحدر. أما الدروة على بلاطة L02 (الأعمدة القصيرة والكمرات فوقها والجدران القصيرة) فتتبع أنشطة الدروة، بعد بلاطة السطح. ويرتبط كل بند بأنشطة البرنامج الزمني أدناه، ويتغيّر لونه كاملاً مرة واحدة. تتبع الألوان نسبة الإنجاز الفعلية للأنشطة (حالة الموقع)، أو نسبة الخطة (المخطط مقابل الفعلي)، أو التواريخ (الخط الزمني). وعلى الخط الزمني تُعد كمرات كل دور وبلاطاته وبلوكه صبة واحدة، تُصب في آخر تواريخ صبها. كميات الخرسانة من النموذج ولا تشمل بلوك السيبوركس وأعمال البلوك والعزل المائي.</p>
    <p>الطبقات: ${esc(layers)}. يمكن لاحقاً إضافة نماذج الأعمال الكهروميكانيكية (الصرف، التكييف، تغذية المياه، الكهرباء) كطبقات إضافية لها روابطها الخاصة بالبرنامج الزمني.</p>
    <table class="map"><thead><tr><th>الدور</th><th>البند</th><th>أنشطة البرنامج الزمني</th><th class="r">العناصر</th><th class="r">الخرسانة</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p>Each Revit element goes into a work item by its BOQ subsection code, category and level. As in the plan, columns and walls go with the floor whose slab they carry (the ground floor columns run from B00 up to L00), and the basement columns are the ramp columns. The parapet on the L02 slab (the short columns, the beams on them and the low walls) goes with the parapet activities, after the roof slab. Each work item is tied to the programme activities below and changes colour as a whole. Colours follow the activities' actual % (site status), baseline plan % (plan vs actual) or dates (timeline). On the timeline the beams, slabs and blocks of a floor are one pour, cast on the last of their casting dates. Concrete volumes come from the model and leave out siporex blocks, blockwork and waterproofing.</p>
    <p>Layers: ${esc(layers)}. The MEP models (drainage, HVAC, water supply, electrical) can be added later as extra layers with their own links to the programme.</p>
    <table class="map"><thead><tr><th>Floor</th><th>Work item</th><th>Programme activities</th><th class="r">Elements</th><th class="r">Concrete</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function liveHowHtml() { // how this link stays up to date, shown in Details (v16: the plan dashboard again)
  const live = DATA.live && !DATA.fail;
  if (AR()) return `<p>منذ الإصدار v16 (14 ديسمبر 2026) يقرأ النموذج لوحة متابعة الخطة مباشرة: الإنجاز والتواريخ والتكاليف من تحديث المخطط الأسبوعي. ${live ? `تقرؤها الصفحة في كل مرة تُفتح، ثم كل ${REFRESH_MINUTES} دقيقة، لذا يظهر هنا كل تحديث للوحة المتابعة دون أي خطوة إضافية. آخر قراءة الساعة ${esc(fmtTime(DATA.checked))}.` : `تعرض الآن ${esc(shownCopy())}، بتاريخ بيانات ${esc(fmtD(DATA.dataDate, true))}.`}</p>
       <p>يسمّي المخطط أعمدة كل دور باسم البلاطة التي تحملها: أعمدة الدور الأرضي من اللبشة (B00) حتى بلاطة الدور الأرضي (L00)، وهكذا صعوداً؛ وأعمدة القبو هي أعمدة المنحدر. يتبع النموذج هذه التسمية.</p>
       <p>تحديثات الموقع تأتي من <code>site-updates.csv</code> في نفس المجلد. أضف سطراً لكل تقدّم في الموقع بعد تاريخ البيانات (نموذج "إضافة تحديث من الموقع" يكتب السطر لك)؛ ويتوقف احتسابه تلقائياً عندما تلحق به لوحة المتابعة.</p>
       <p>إذا تعذّرت قراءة لوحة المتابعة (ضعف الشبكة، أو تغيّر صيغتها) تعرض الصفحة آخر نسخة سليمة على هذا الجهاز أو النسخة المحفوظة مع النموذج (<code>dashboard.json</code>)، وتنبّه إلى ذلك، وتعيد المحاولة تلقائياً.</p>`;
  return `<p>Since v16 (14 Dec 2026) the 5D reads the plan dashboard directly: progress, dates and cost come from the planner's weekly update. ${live ? `The page reads it every time it opens and again every ${REFRESH_MINUTES} minutes, so each dashboard update shows here with no extra step. Last read at ${esc(fmtTime(DATA.checked))}.` : `It now shows ${esc(shownCopy())}, data date ${esc(fmtD(DATA.dataDate, true))}.`}</p>
       <p>The planner names a floor's columns by the slab they carry: the ground floor columns run from the raft (B00) up to the ground floor slab (L00), and so on up; the basement columns are the ramp columns. The 5D follows that naming.</p>
       <p>Site updates come from <code>site-updates.csv</code> in the same folder. Add a line for progress seen on site after the data date (the "Add a site update" form writes the line for you); it stops counting by itself once the dashboard catches up.</p>
       <p>If the dashboard cannot be read (no signal, or its format changes), the page shows the last good copy on this device or the copy saved with the 5D (<code>dashboard.json</code>), says so, and tries again by itself.</p>`;
}
function renderModelMeta() {
  const rv = /-([A-Z]{2,4}-\d{2})\.rvt$/i.exec(M.info?.source || '');
  if (rv) { $('#mRev').textContent = rv[1].toUpperCase(); $('#mRev').title = M.info.source; $('#mRev').hidden = false; }
  const ex = /^(\d{4})-(\d{2})-(\d{2})/.exec(M.info?.exported || '');
  if (ex) { $('#mExp').innerHTML = `${L('Exported', 'صُدّر')} <b class="mono">${esc(fmtD(Date.UTC(+ex[1], +ex[2] - 1, +ex[3]), true))}</b>`; $('#mExp').hidden = false; }
}
function renderFoot() {
  renderModelMeta();
  const i = M.info;
  const exp = parseIso(i.exported) != null ? `${fmtD(parseIso(i.exported), true)} ${String(i.exported).slice(11, 16)}` : i.exported;
  const layers = LAYERS.filter(l => l.on).map(l => L(l.name, l.ar)).join(L(', ', '، '));
  $('#foot').innerHTML = AR() ? `النموذج 5D ${VERSION}. النموذج: <bdi>${esc(i.source)}</bdi>، صُدِّر ${esc(exp)} (${M.els.length} عنصراً إنشائياً؛ الطبقات: ${esc(layers)}). البرنامج الزمني: لوحة متابعة الخطة، ${DATA.live ? 'مقروءة مباشرة' : DATA.source === 'lastGood' ? 'آخر نسخة سليمة على هذا الجهاز' : 'نسخة محفوظة'}، <bdi>${esc(DATA.project)}</bdi>. <a href="#" data-tour>جولة سريعة</a>`
    : `5D ${VERSION}. Model: ${esc(i.source)}, exported ${esc(exp)} (${M.els.length} structural elements; layers: ${esc(layers)}). Programme: plan dashboard, ${DATA.live ? 'read live' : DATA.source === 'lastGood' ? 'last good copy on this device' : 'saved copy'}, ${esc(DATA.project)}. <a href="#" data-tour>Quick tour</a>`;
}
// The card shows the state the model shows: on the timeline date in the 4D timeline, otherwise at the data date. It is the
// state of the element's whole work item, which changes colour together (v22).
const cardT = () => S.mode === 'time' && S.t != null ? S.t : null;
function itemStateText(w) {
  const t = cardT(), st = t != null ? timeState(w, t) : S.mode === 'cost' ? itemState(w, a => a.act) : siteState(w);
  if (st.s === 'built') return { label: L('Built: concrete cast', 'منفّذ: تم صب الخرسانة'), c: '--built', s: 'built' };
  if (st.s === 'none') return { label: t != null ? L('Not started', 'لم يبدأ') : L('Not started yet', 'لم يبدأ بعد'), c: '--ghost', s: 'none' };
  if (st.s === 'nolink') return { label: T_NOPROG(), c: '--ghost', s: 'nolink' };
  const lab = sLabel(st.stage), o = { c: STAGES[st.stage].color, s: 'prog' };
  if (st.done) return { ...o, label: AR() ? `${lab}: منتهية${st.next ? `، والتالي ${sLow(st.next.stage)} (${fmtD(pourDay(st.next))})` : ''}` : `${lab} done${st.next ? `, ${sLow(st.next.stage)} next (${fmtD(pourDay(st.next))})` : ''}` };
  if (t == null) return { ...o, label: AR() ? `${lab} قيد التنفيذ، ${pct(st.p)}` : `${lab} in progress, ${pct(st.p)}` };
  const r = fmtRange(st.a.start, st.a.finish);
  return { ...o, label: st.stage !== 'cast' ? `${lab}${L(', ', '، ')}${r}` : wholeJob(st.a) ? L(`Formwork, steel and pour, ${r}`, `شدات وحديد وصب، ${r}`) : L(`Being cast, ${r}`, `جارٍ الصب، ${r}`) };
}
function stateText(w) { // with a line on what the state covers: the floor's one pour on the timeline, the plan's one % elsewhere
  const r = itemStateText(w), d = cardT() != null ? deckOf(w) : null, cs = d ? deckCasts(d) : [];
  if (cs.length) {
    const p = lastCast(cs), own = castsOf(w), days = xs => fmtRange(Math.min(...xs.map(a => a.start)), Math.max(...xs.map(a => a.finish)));
    const same = !own.length || own.some(a => a === p) || days(own) === days([p]);
    return { ...r, itemLab: L('One pour:', 'صبة واحدة:'), item: L(`${deckName(d)}, ${days([p])}${same ? '' : ` (the plan casts this part ${days(own)})`}`, `${deckName(d)}، ${days([p])}${same ? '' : ` (تصب الخطة هذا الجزء في ${days(own)})`}`) };
  }
  if (cardT() == null && r.s === 'prog' && w.els.length > 1) return { ...r, itemLab: L('Work item:', 'البند:'), item: L(`the plan gives one % for all ${w.els.length} elements, not for each one`, `تعطي الخطة نسبة واحدة لكل العناصر (${w.els.length})، لا لكل عنصر على حدة`) };
  return r;
}
function docRows(w) {
  const ds = docsFor(w.acts);
  if (!ds.length) return `<p class="ph">${AR() ? `لا توجد طلبات فحص WIR أو MIR أو صور أو مستندات مرتبطة بعد. ${DOCS.file ? 'أضف سطراً لهذا العمل في <code>documents.csv</code>' : 'أضف ملف <code>documents.csv</code> بجانب صفحة النموذج'} لعرضها هنا.`
    : `No WIR, MIR, photos or documents linked yet. ${DOCS.file ? 'Add a line for this work to <code>documents.csv</code>' : 'Add a <code>documents.csv</code> file next to the 5D page'} to show them here.`}</p>`;
  return `<ul class="docs">${ds.map(d => `<li><span class="dt">${esc(docType(d.type))}</span><span class="dm"><b dir="auto">${esc(d.ref || d.note || docType(d.type))}</b>${d.status ? ` <span class="ds${d.code ? ' c' + d.code : ''}">${esc(d.status)}</span>` : ''}
    <span class="k">${d.t != null ? esc(fmtD(d.t, true)) + ' · ' : ''}${esc(d.ids.map(id => id.replace('FUR.M.C.', '')).join(', '))}${d.ref && d.note ? ' · <span dir="auto">' + esc(d.note) + '</span>' : ''}</span></span>${d.link ? `<a class="btn sm" href="${esc(d.link)}" target="_blank" rel="noopener">${L('Open', 'فتح')}</a>` : ''}</li>`).join('')}</ul>`;
}
function renderSleeveCard(card) {
  const i = S.selSleeve, s = SLV.list[i], st = SLV.status[i], w = WORK[s.pour], m = st.mark;
  const g = SV_GROUP[st.s]; const c = g ? GROUP_COLOR[g] : '--ghost';
  const stTxt = { pending: st.due != null ? L(`To provide before the pour on ${fmtD(st.due, true)}`, `تُركَّب قبل الصب في ${fmtD(st.due, true)}`) : L('To provide before the pour', 'تُركَّب قبل الصب'),
    provided: L('Provided: marked on site', 'مركّبة: مؤكدة من الموقع'), cast: L('In concrete already cast', 'في خرسانة مصبوبة'),
    missed: st.late ? L(`Check on site: new in the model saved on ${fmtD(st.seen, true)}, after its pour was cast (by ${fmtD(st.act.finish, true)})`, `تحقق في الموقع: جديدة في النموذج المحفوظ في ${fmtD(st.seen, true)}، بعد صب خرسانتها (حتى ${fmtD(st.act.finish, true)})`)
      : L('Check on site: the pour is cast while the register says pending', 'تحقق في الموقع: صُبّت الخرسانة والسجل يقول بانتظار التركيب'), notneeded: L('Not needed', 'غير مطلوبة') }[st.s];
  const who = (() => { try { return localStorage.getItem('fur4d.by') || ''; } catch (e) { return ''; } })();
  const line = [isoDay(localToday()), s.id, 'provided', who, ''].map(csvCell).join(',');
  const src = m ? `<span class="tag">sleeves.csv</span> ${L('line', 'السطر')} ${m.line}${m.t != null ? ` · ${esc(fmtD(m.t, true))}` : ''}${m.by ? ` · <bdi>${esc(m.by)}</bdi>` : ''}${m.note ? `: <bdi>${esc(m.note)}</bdi>` : ''}`
    : st.s === 'cast' ? L('Its pour is cast, so it is shown as cast in. There is no line for it in sleeves.csv.', 'صُبّت خرسانة صبتها، لذا تظهر كمصبوبة. لا يوجد لها سطر في sleeves.csv.')
    : st.late ? L('It was not in the model before. Once checked on site, add a line for it in sleeves.csv: provided, or not needed.', 'لم تكن في النموذج من قبل. بعد التحقق في الموقع أضف لها سطراً في sleeves.csv: مركّبة، أو غير مطلوبة.')
    : L('There is no line for it in sleeves.csv yet, so it is shown as still to provide.', 'لا يوجد لها سطر في sleeves.csv بعد، لذا تظهر بانتظار التركيب.');
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${L('Sleeve', 'جلبة')} <span class="mono">${esc(s.id)}</span> · <span class="mono">${isoTxt('Ø' + s.dia)}</span></h3>
    <div class="k">${esc(w ? itemLabel(w) : s.pour)}</div>
    <div class="k">${s.v ? L('Vertical, through the slab', 'رأسية، عبر البلاطة') : L('Horizontal, through a beam or wall', 'أفقية، عبر كمرة أو جدار')} · ${L('length', 'الطول')} <span class="mono">${esc((+s.len || 0).toFixed(2))} ${L('m', 'م')}</span></div>
    <div class="st"><i style="background:var(${c})"></i>${esc(stTxt)}</div>
    <p class="note">${src}</p>
    <h4>${L('Pour', 'الصب')}</h4>
    <p class="note">${st.act ? `<span class="mono">${esc(st.act.short)}</span> ${esc(aName(st.act))}: ${esc(fmtRange(st.act.start, st.act.finish))} · ${esc(pct(st.act.act))}` : L('No casting activity found for this pour in the programme.', 'لا يوجد نشاط صب لهذه الصبة في البرنامج الزمني.')}</p>
    ${st.s === 'pending' || st.s === 'missed' ? `<h4>${L('Mark it on site', 'تأكيدها من الموقع')}</h4><p class="note">${L('Add this line to sleeves.csv once it is fixed:', 'أضف هذا السطر إلى sleeves.csv بعد تركيبها:')}<br><code dir="ltr">${esc(line)}</code></p>` : ''}
    <div class="row">${st.s === 'pending' || st.s === 'missed' ? `<button type="button" data-copy-svline="${esc(line)}">${L('Copy line', 'نسخ السطر')}</button>` : ''}${w && w.els.length ? `<button type="button" data-isolate="${esc(s.pour)}">${L('Show this pour', 'إظهار هذه الصبة')}</button>` : ''}${S.focus ? `<button type="button" data-clear>${L('Show all sleeves', 'إظهار كل الجلب')}</button>` : ''}</div>`;
  card.classList.add('on');
  $('#stage').classList.add('carded');
}
function renderCard() {
  const card = $('#card');
  if (S.selSleeve >= 0 && (sleeveOn() || (coordSlvOn() && slvFloor(S.selSleeve) === S.floor)) && SLV.status[S.selSleeve]) { renderSleeveCard(card); return; }
  if (coordOn() && S.mepSel >= 0 && MEP) { renderMepCard(card); return; }
  if (S.sel < 0 && storeOn() && S.whSel) { renderWhCard(card); return; }
  if (S.sel >= 0 && virtOn()) { renderRbCard(card); return; }
  if (S.sel < 0 && S.mode === 'cost' && S.focusItem && WORK[S.focusItem]?.cost > 0) { renderItemCostCard(card, WORK[S.focusItem]); return; }
  if (S.sel < 0) { card.classList.remove('on'); card.innerHTML = ''; $('#stage').classList.remove('carded'); return; }
  const e = M.els[S.sel]; const w = WORK[e.w];
  const st = stateText(w); const pv = pva(w);
  const CAT_AR = { 'Structural Framing': 'إطار إنشائي (كمرات)', 'Walls': 'جدران', 'Structural Columns': 'أعمدة إنشائية', 'Floors': 'بلاطات', 'Structural Foundations': 'أساسات إنشائية', 'Stairs': 'درج', 'Generic Models': 'نماذج عامة' };
  const dims = [AR() ? (CAT_AR[e.c] || e.c) : e.c, e.l ? L('level ', 'المنسوب ') + e.l : null, e.b && e.tp ? `${e.b} ${L('to', 'إلى')} ${e.tp}` : null, e.q ? 'BOQ ' + e.q : null, e.mk && e.mk !== 'PLANTED COLUMN' ? L('mark ', 'العلامة ') + e.mk : (e.mk ? L('planted column', 'عمود مزروع') : null)].filter(Boolean);
  const acts = linked(w), inCost = S.mode === 'cost' && w.cost > 0;
  const share = a => { const x = (w.parts || []).find(q => q.a === a); return x ? x.c * elVol(S.sel) / w.vol : 0; };
  const rows = acts.map(a => `<tr><td>${esc(sLabel(a.stage))}<span class="id">${esc(a.short)}</span></td><td>${esc(fmtRange(a.start, a.finish))}</td><td class="r${inCost ? ' mono' : ''}">${esc(inCost ? fmtNum(share(a), true) : pct(a.plan))}</td><td class="r">${esc(pct(a.act))}${a.site ? '*' : ''}</td></tr>`).join('');
  const elEarned = w.cost > 0 ? itemEarned(w) * elVol(S.sel) / w.vol : 0;
  const costHtml = w.cost > 0 ? `<h4>${L('Cost', 'التكلفة')}</h4>
    <p class="note">${L(`This element: <b class="mono">${esc(fmtSAR(ELCOST[S.sel], true))}</b>, earned <span class="mono">${esc(fmtSAR(elEarned, true))}</span>. It is its share by volume of ${esc(wName(w))}, <span class="mono">${esc(fmtSAR(w.cost, true))}</span> (earned <span class="mono">${esc(fmtSAR(itemEarned(w), true))}</span>).`,
      `هذا العنصر: <b class="mono">${esc(fmtSAR(ELCOST[S.sel], true))}</b>، المكتسب <span class="mono">${esc(fmtSAR(elEarned, true))}</span>. وهي حصته حسب الحجم من ${esc(wName(w))}، <span class="mono">${esc(fmtSAR(w.cost, true))}</span> (المكتسب <span class="mono">${esc(fmtSAR(itemEarned(w), true))}</span>).`)}</p>` : '';
  const siteActs = acts.filter(a => a.site);
  const note = S.mode === 'pva' ? ({ late: L('Should be finished by the data date.', 'كان يجب أن ينتهي بحلول تاريخ البيانات.'), behind: L('Behind the plan.', 'خلف الخطة.'), ontrack: L('On plan.', 'حسب الخطة.') }[pv.s] || '')
    : cardT() != null ? L(`on ${fmtD(cardT(), true)}`, `في ${fmtD(cardT(), true)}`) : '';
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${esc(pLong(PKG[w.pkg]))} · ${esc(wName(w))}</h3>
    <div class="k"><bdi>${esc(e.t || '')}</bdi></div><div class="k">${esc(dims.join(' · '))}</div>
    <div class="st"><i style="background:var(${st.c})"></i>${esc(st.label)}${note ? ` <span class="k" style="font-weight:500">· ${esc(note)}</span>` : ''}</div>
    ${st.item ? `<div class="k">${esc(st.itemLab)} ${esc(st.item)}</div>` : ''}
    ${siteActs.length ? `<p class="note"><span class="tag">${L('site update', 'تحديث الموقع')}</span> ${uniq(siteActs.map(a => `${esc(fmtD(a.site.t))}${a.site.by ? `${L(', ', '، ')}<bdi>${esc(a.site.by)}</bdi>` : ''}${a.site.note ? `: <bdi>${esc(a.site.note)}</bdi>` : ''}`)).join(' ')}</p>` : ''}
    ${inCost ? costHtml : ''}
    <h4>${L('Programme', 'البرنامج الزمني')}${inCost ? ` · ${L('cost of this element', 'تكلفة هذا العنصر')}, ${T_SAR()}` : ''}</h4>
    ${acts.length ? `<table class="acts"><thead><tr><th>${L('Stage', 'المرحلة')}</th><th>${L('Dates', 'التواريخ')}</th><th class="r">${inCost ? L('Cost', 'التكلفة') : L('Plan', 'المخطط')}</th><th class="r">${L('Actual', 'الفعلي')}</th></tr></thead><tbody>${rows}</tbody></table>${siteActs.length ? `<p class="k" style="margin:4px 0 0">${L('* from a site update; the programme shows', '* من تحديث الموقع؛ البرنامج الزمني تُظهر')} ${esc(siteActs.map(a => `${a.short} ${pct(a.site.from)}`).join(L(', ', '، ')))}.</p>` : ''}` : `<p class="k">${L('This element has no matching activity in the programme yet.', 'لا يوجد لهذا العنصر نشاط مطابق في البرنامج الزمني بعد.')}</p>`}
    <h4>${L('Quantities', 'الكميات')}</h4>
    <p class="note">${e.m3 ? L(`This element: ${esc(fmtM3(e.m3))} concrete. `, `هذا العنصر: ${esc(fmtM3(e.m3))} خرسانة. `) : (e.v ? L(`This element: ${esc(fmtM3(e.v))} (not concrete). `, `هذا العنصر: ${esc(fmtM3(e.v))} (ليست خرسانة). `) : '')}${L('Work item:', 'البند:')} ${cnt(w.els.length, 'element')}${w.m3 ? L(`, ${esc(fmtM3(w.m3))} concrete`, `، ${esc(fmtM3(w.m3))} خرسانة`) : ''}.</p>
    ${inCost ? '' : costHtml}
    <h4>${L('Inspections, photos and documents', 'طلبات الفحص والصور والمستندات')}</h4>
    ${docRows(w)}
    <div class="row"><button type="button" data-isolate="${esc(w.key)}">${L('Show this work item', 'إظهار هذا البند')}</button>${acts.length ? `<button type="button" data-update="${esc(w.key)}">${L('Update progress', 'تحديث الإنجاز')}</button>` : ''}${S.focus || S.hl ? `<button type="button" data-clear>${L('Show everything', 'إظهار الكل')}</button>` : ''}</div>`;
  card.classList.add('on');
  $('#stage').classList.add('carded');
}
/* ---------- Views: Site now, Next week and Next 3 weeks at the top, the others under More views (v11, 3 Dec 2026) ---------- */
const MORE_VIEWS = ['cost', 'store', 'virtual', 'done', 'sleeves', 'pva', 'time', 'coord'];
function curView() {
  if (storeOn()) return 'store';
  if (virtOn()) return 'virtual';
  if (coordOn()) return 'coord';
  if (S.mode === 'time') return 'time';
  if (S.mode === 'pva') return 'pva';
  if (S.mode === 'cost') return 'cost';
  if (sleeveOn()) return 'sleeves';
  if (changeOn()) return 'done';
  if (weekOn()) return S.win === 'three' ? 'three' : 'next';
  return 'site';
}
const viewName = v => ({ site: L('Site now', 'الموقع الآن'), next: L('Next week', 'الأسبوع القادم'), three: L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), done: L('Last week', 'الأسبوع الماضي'),
  sleeves: L('MEP sleeves', 'جلب MEP'), pva: L('Plan vs actual', 'المخطط والفعلي'), time: L('4D timeline', 'الخط الزمني 4D'), coord: L('Coordination', 'التنسيق'), cost: L('Cost (5D)', 'التكلفة (5D)'), store: L('Site warehouse', 'مستودع الموقع'), virtual: L('Rebar tracking', 'تتبع حديد التسليح') }[v]);
function setView(v) {
  closeMore();
  const wasStore = storeOn(); if (v === 'store' && !WH) v = 'three'; if (v === 'virtual' && !RB) v = 'three';
  if (wasStore && v !== 'store') { S.whSel = null; S.whLink = null; requestAnimationFrame(() => fitView('3d')); }
  if (v === 'next' || v === 'three') { toggleWeek(true, v); return; }
  if (v === 'done') { toggleChanges(true); return; }
  if (v === 'sleeves') { toggleSleeves(true); return; }
  S.mode = v === 'site' ? 'status' : v;
  S.weekFocus = false; S.changeFocus = false; S.sleeveFocus = false; S.delayFocus = false;
  S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.hl = null; S.focusCheck = null; S.legendFilter = null; play(false);
  if (S.mode === 'time' && S.t == null) S.t = DATA.asOf;
  renderAll(); setPanelTab('sum', { keepScroll: true });
  if (storeOn() && !wasStore) whFly(null);
  if ((v === 'cost' || v === 'store' || v === 'virtual') && !narrow()) requestAnimationFrame(() => $('#modeBody')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })); // the cost breakdown in view
  if (coordOn() && S.floor !== 'ALL' && MEP) coordFly();
}
function renderViewBar() {
  const v = curView(), more = MORE_VIEWS.includes(v);
  for (const b of document.querySelectorAll('.tabs [data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  const mb = $('#bMore'); mb.classList.toggle('on', more);
  if (more) mb.setAttribute('aria-current', 'true'); else mb.removeAttribute('aria-current');
  $('#moreLab').innerHTML = more ? esc(viewName(v)) : `<span class="l">${L('More views', 'عروض أخرى')}</span><span class="s">${L('More', 'المزيد')}</span>`;
  for (const b of document.querySelectorAll('#moreMenu [data-view]')) { b.setAttribute('aria-checked', String(b.dataset.view === v)); b.hidden = (b.dataset.view === 'sleeves' && !SLV.list.length) || (b.dataset.view === 'store' && !WH) || (b.dataset.view === 'virtual' && !RB); }
}
function openMore(open = $('#moreMenu').hidden) {
  const m = $('#moreMenu'), b = $('#bMore');
  m.hidden = !open; b.setAttribute('aria-expanded', String(open));
  if (!open) return;
  const r = b.getBoundingClientRect(), pr = m.offsetParent.getBoundingClientRect(), w = m.offsetWidth, vw = document.documentElement.clientWidth;
  const x = Math.max(8, Math.min(vw - w - 8, AR() ? r.right - w : r.left));
  m.style.left = (x - pr.left) + 'px'; m.style.top = (r.bottom - pr.top + 1) + 'px';
  (m.querySelector('[aria-checked=true]:not([hidden])') || m.querySelector('button:not([hidden])')).focus({ preventScroll: true });
}
const closeMore = () => { if (!$('#moreMenu').hidden) openMore(false); };
/* ---------- Side panel: Summary first, the rest one tap away ---------- */
const PTABS = ['sum', 'prog', 'more'];
const tabOf = el => el?.closest?.('.ptab')?.id.replace('pp-', '') || null;
function setPanelTab(k, opt = {}) {
  if (!PTABS.includes(k) || $('#pt-' + k).hidden) k = 'sum';
  const was = S.ptab; S.ptab = k;
  for (const b of document.querySelectorAll('#pbar [data-ptab]')) { const on = b.dataset.ptab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
  for (const id of PTABS) $('#pp-' + id).hidden = id !== k;
  if (k === 'prog' && DATA) renderCurve(); // the curve is drawn to the width it has, so once it shows
  if (was !== k && !opt.keepScroll) keepTabInView();
  if (opt.focus) $('#pt-' + k).focus();
}
function keepTabInView() { // when the bar is stuck at the top, the new section starts just under it
  const p = $('#panel'), head = p.querySelector('.phead'), bar = $('#pbar'); if (!head) return;
  const own = getComputedStyle(p).overflowY !== 'visible'; // on phones the page scrolls, not the panel
  const top = own ? p.getBoundingClientRect().top : 0, hb = head.getBoundingClientRect().bottom;
  if (hb < top && bar.getBoundingClientRect().top <= top + 1) { if (own) p.scrollTop += hb - top; else window.scrollBy(0, hb - top); }
}
function renderAll() {
  if (S.mode !== 'status') { S.weekFocus = false; S.changeFocus = false; S.sleeveFocus = false; }
  if (!sleeveOn() && !(coordSlvOn() && slvFloor(S.selSleeve) === S.floor)) S.selSleeve = -1;
  sleeveStatus();
  if (S.mode !== 'pva') S.delayFocus = false;
  if (!coordOn()) { S.mepSel = -1; S.mepCol = null; S.mepSys = null; }
  else if (!MEP && !mepLoad) loadMep().then(() => { if (coordOn()) { renderAll(); if (S.floor !== 'ALL') coordFly(); } }).catch(() => { if (coordOn()) { renderStamp(); renderCoordSec(); } });
  if (!storeOn()) { S.whSel = null; S.whLink = null; }
  renderKpis(); renderChanges(); renderKeyDates(); renderFloorProgress(); renderSource(); renderModeBody(); renderSleeves(); renderFloors(); renderSite(); renderProblems(); renderHealth(); paint(); renderCoordSec(); renderViewBar(); renderWhSec();
  $('#stage').classList.toggle('store', storeOn());
  $('#tl').classList.toggle('on', S.mode === 'time');
  $('#stage').classList.toggle('timeline', S.mode === 'time');
  if (S.mode === 'time') renderTimeline();
  resize();
  renderCard();
  saveHash();
}

/* ---------- Copy and print ---------- */
function threeListText() {
  const W = windows().three; const items = threeWeekItems(); const P = pours(lookAhead(W));
  const out = [L(`Al-Furaih Villa: 3-week look-ahead, ${fmtRange(W.from, W.to, true)}`, `فيلا الفريح: نظرة على 3 أسابيع، ${fmtRange(W.from, W.to, true)}`),
    L(`Structural work from the programme of ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `, with site updates to ${fmtD(DATA.asOf, true)}` : ''}. Coloured by the week the concrete is cast, or the week work starts.`,
      `الأعمال الإنشائية من البرنامج الزمني بتاريخ ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `، مع تحديثات الموقع حتى ${fmtD(DATA.asOf, true)}` : ''}. اللون حسب أسبوع الصب، أو أسبوع بدء العمل.`)];
  for (const g of WEEK_GROUPS) {
    const xs = items.filter(o => o.group === g); if (!xs.length) continue;
    out.push('', weekHead(g, W) + ':');
    for (const o of xs) out.push(`${o.n}. ${itemLabel(o.w)}: ${calloutText(o)}`);
  }
  if (P.length) { out.push('', L(`Concrete to pour (model volumes): about ${fmtM3(sum(P, p => p.m3))}`, `الخرسانة المطلوب صبها (كميات النموذج): حوالي ${fmtM3(sum(P, p => p.m3))}`)); for (const p of P) out.push(`- ${fmtD(p.t)}${p.carried ? L(' (overdue)', ' (متأخر)') : ''}: ${p.items.map(itemLabel).join(L(', ', '، '))}${L(', ', '، ')}${fmtM3(p.m3)}`); }
  out.push('', L(`5D view: ${shareUrl()}`, `رابط النموذج: ${shareUrl()}`));
  return out.join('\n');
}
function listText() {
  if (S.win === 'three') return threeListText();
  if (AR()) return listTextAr();
  const w = curWin(); const la = lookAhead(w); const P = pours(la);
  const out = [`Al-Furaih Villa: structural work, ${w.name} (${fmtRange(w.from, w.to, true)})`,
    `Programme data date ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `, with site updates to ${fmtD(DATA.asOf, true)}` : ''}.`];
  const cc = concreteCast();
  if (cc.tot) out.push(`Concrete cast: ${Math.round(cc.cast / cc.tot * 100)}% of ${fmtM3(cc.tot)} (plan ${Math.round(cc.plan / cc.tot * 100)}% at ${fmtD(DATA.dataDate)}).`);
  for (const { label, xs } of laGroups(la, w)) {
    out.push('', label + ':');
    for (const x of xs) {
      const items = itemsOfAct(x.a.id).filter(v => v.els.length).map(itemLabel);
      out.push(`- ${x.a.short} ${x.a.name}${items.length ? ` [${uniq(items).join('; ')}]` : ''}: ${fmtRange(x.a.start, x.a.finish)}${x.a.act > 0 ? `, ${pct(x.a.act)} done` : ''}`);
    }
  }
  if (P.length) { out.push('', `Concrete to pour (model volumes): about ${fmtM3(sum(P, p => p.m3))}`); for (const p of P) out.push(`- ${fmtD(p.t)}${pourTag(p) ? ` (${pourTag(p)})` : ''}: ${p.items.map(itemLabel).join(', ')}, ${fmtM3(p.m3)}`); }
  const seq = CHECKS.filter(c => c.kind === 'seq');
  if (seq.length) out.push('', `Programme check: ${plural(seq.length, 'sequence clash', 'sequence clashes')}, columns planned before the slab they stand on. The planner should fix the order in P6.`);
  out.push('', `5D view: ${shareUrl()}`);
  return out.join('\n');
}
function listTextAr() { // the same list in Arabic; each line starts with Arabic so chat apps show it right to left
  const w = curWin(); const la = lookAhead(w); const P = pours(la);
  const out = [`فيلا الفريح: الأعمال الإنشائية، ${w.name} (${fmtRange(w.from, w.to, true)})`,
    `تاريخ بيانات البرنامج الزمني ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `، مع تحديثات الموقع حتى ${fmtD(DATA.asOf, true)}` : ''}.`];
  const cc = concreteCast();
  if (cc.tot) out.push(`الخرسانة المصبوبة: ${Math.round(cc.cast / cc.tot * 100)}% من ${fmtM3(cc.tot)} (المخطط ${Math.round(cc.plan / cc.tot * 100)}% في ${fmtD(DATA.dataDate)}).`);
  for (const { label, xs } of laGroups(la, w)) {
    out.push('', label + ':');
    for (const x of xs) {
      const items = uniq(itemsOfAct(x.a.id).filter(v => v.els.length).map(itemLabel));
      out.push(`- ${aName(x.a)} (${x.a.short})${items.length ? ` [${items.join('؛ ')}]` : ''}: ${fmtRange(x.a.start, x.a.finish)}${x.a.act > 0 ? `، منجز ${pct(x.a.act)}` : ''}`);
    }
  }
  if (P.length) { out.push('', `الخرسانة المطلوب صبها (كميات النموذج): حوالي ${fmtM3(sum(P, p => p.m3))}`); for (const p of P) out.push(`- صبة ${fmtD(p.t)}${p.carried ? (isPast(p.a.finish) ? ' (مرحّلة)' : ' (هذا الأسبوع)') : ''}: ${p.items.map(itemLabel).join('، ')}، ${fmtM3(p.m3)}`); }
  const seq = CHECKS.filter(c => c.kind === 'seq');
  if (seq.length) out.push('', `تدقيق البرنامج الزمني: ${cnt(seq.length, 'clash')}، أعمدة مخططة قبل البلاطة التي تقوم عليها. على المخطِّط تصحيح الترتيب في P6.`);
  out.push('', `رابط النموذج: ${shareUrl()}`);
  return out.join('\n');
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* fall back */ }
  try {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
/* ---------- Export: the current view on an A4 sheet with the AHB title block, as a picture or a PDF ---------- */
const SHEET = { w: 2339, h: 1654 }; // A4 landscape at 200 dpi
const MM = SHEET.w / 297;
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = src; });
function viewTitle() {
  if (S.hl) return `${S.hl.ey || L('Programme check', 'تدقيق البرنامج الزمني')}: ${S.hl.label}`;
  if (sleeveOn()) return `${L('MEP sleeves to provide', 'جلب MEP للتركيب')}: ${fmtD(localToday(), true)}`;
  if (weekOn()) { const w = curWin(); return `${w.title}: ${fmtRange(w.from, w.to, true)}`; }
  if (delayOn()) return `${L('Top delays at', 'أكبر التأخيرات في')} ${fmtD(DATA.dataDate, true)}`;
  if (changeOn()) return `${L('Done since', 'المنجز منذ')} ${fmtD(PREV.dataDate, true)}`;
  if (S.mode === 'pva') return `${L('Plan vs actual at', 'المخطط مقابل الفعلي في')} ${fmtD(DATA.dataDate, true)}`;
  if (S.mode === 'time') return `${L('4D timeline', 'الخط الزمني 4D')}: ${fmtDW(S.t)}`;
  if (storeOn()) return `${L('Site warehouse', 'مستودع الموقع')}: ${fmtD(parseIso(WH.updated), true)}`;
  if (virtOn()) return `${L('Rebar tracking: steel and concrete', 'تتبع حديد التسليح: الحديد والخرسانة')} · ${L('plan of', 'خطة')} ${fmtD(DATA.dataDate, true)}${S.rbDia ? ` · ${S.rbDia} mm` : ''}`;
  if (coordOn()) return `${L('Coordination: structure and MEP', 'التنسيق: الإنشائي و MEP')}${S.floor !== 'ALL' ? ` · ${pLong(PKG[S.floor])}` : ''}`;
  return `${L('Site status at', 'حالة الموقع في')} ${fmtD(DATA.asOf, true)}`;
}
// Render the model at the given size in print colours (light, white background) and note where pins and level labels go.
function render3D(wPx, hPx) {
  const { renderer, camera, scene } = three; const root = document.documentElement; const prevTheme = root.getAttribute('data-theme');
  root.setAttribute('data-theme', 'light');
  for (const k in colorCache) delete colorCache[k];
  paint();
  const cols = {}; for (const d of legendDefs()) cols[d.k] = d.c === 'ghost' ? css('--ghost') : css(d.c);
  for (const g in GROUP_COLOR) { cols['g:' + g] = css(GROUP_COLOR[g]); cols['t:' + g] = css(GROUP_INK[g]); }
  const prevBg = scene.background, prevPR = renderer.getPixelRatio();
  scene.background = new THREE.Color(0xffffff);
  three.edgeMat.color.set(0x1b1d1f); three.edgeMat.opacity = 0.34; three.edgeGhostMat.color.set(0x1b1d1f); three.edgeGhostMat.opacity = 0.1; three.ghostMat.opacity = 0.15;
  three.selMesh.visible = false; if (MEP) MEP.selMesh.visible = false;
  renderer.setPixelRatio(1); renderer.setSize(wPx, hPx, false);
  camera.clearViewOffset(); camera.aspect = wPx / hPx; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const img = document.createElement('canvas'); img.width = wPx; img.height = hPx; img.getContext('2d').drawImage(renderer.domElement, 0, 0);
  const v = new THREE.Vector3();
  const proj = p => { v.copy(p).project(camera); return { x: (v.x + 1) / 2 * wPx, y: (1 - v.y) / 2 * hPx, front: v.z < 1 }; };
  const pins = shownPins().map(o => ({ o, ...proj(pinAnchor(o)) }));
  const b = M.box;
  const cut = coordCut();
  const levels = (three.controls.getPolarAngle() < 0.45 ? [] : M.info.levels.filter(l => l.name !== 'STREET LEVEL' && !(cut && l.elev > cut.top + 0.1))).map(l => {
    const best = [[b.minX, b.maxZ], [b.maxX, b.maxZ], [b.minX, b.minZ], [b.maxX, b.minZ]].map(([x, z]) => proj(new THREE.Vector3(x, l.elev, z))).reduce((m, q) => q.x < m.x ? q : m);
    return { ...best, text: levelTag(l) };
  });
  // back to the screen
  if (prevTheme == null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', prevTheme);
  scene.background = prevBg; three.selMesh.visible = true; paintMepSel();
  renderer.setPixelRatio(prevPR); resize(); applyTheme();
  return { img, pins, levels, cols };
}
function wrapText(g, text, maxW, maxLines = 99) {
  const words = String(text).split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (!cur || g.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fitText(g, lines[maxLines - 1] + ' …', maxW); }
  return lines.map(l => fitText(g, l, maxW));
}
function fitText(g, text, maxW) { if (g.measureText(text).width <= maxW) return text; let t = text; while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t.trimEnd() + '…'; }
function sheetList() { // the list beside the picture: what this view is about
  if (S.hl) return { head: S.hl.ey || 'Programme check', items: [{ name: S.hl.label, text: S.hl.text || '' }, ...(S.hl.fix || []).map((f, i) => ({ name: `${i + 1}. ${f.k}`, text: f.t }))] };
  if (pinsOn()) {
    const items = shownPins().map(o => ({ n: o.n, g: o.group, name: itemLabel(o.w), text: calloutText(o) }));
    return { head: weekOn() ? `${curWin().title} · ${fmtRange(curWin().from, curWin().to, true)}` : sleeveOn() ? `Sleeves to provide · ${fmtD(localToday(), true)}` : delayOn() ? `Top delays · data date ${fmtD(DATA.dataDate, true)}` : `Done since ${fmtD(PREV.dataDate, true)}`, items, pins: true };
  }
  if (virtOn()) { const K = ccFigures()?.tot; return { head: `Steel and concrete · plan of ${fmtD(DATA.dataDate, true)}`, items: [...(rbLedger() || []).map(r => ({ c: S.rbDia === r.d ? '--next' : '--built', name: `${r.d} mm bars`, text: `${whNum(r.need, 't')} t · used ${whNum(r.used, 't')} (WIR ${whNum(r.ok, 't')}) · next 3 weeks ${whNum(r.next, 't')} · later ${whNum(r.later, 't')}${r.f && r.ord > 0.005 ? ` · to order ${whNum(r.ord, 't')}` : ''}` })),
    ...(K ? [{ c: '--concrete', name: 'Concrete', text: `${fmtM3(K.need)} · cast ${fmtM3(K.used)} (WIR ${fmtM3(K.ok)}) · next 3 weeks ${fmtM3(K.next)} · later ${fmtM3(K.later)}` }] : [])] }; }
  if (storeOn()) return { head: `Items in the site warehouse · register ${fmtD(parseIso(WH.updated), true)}`, items: [...WHF.values()].map(f => ({ rgb: whHex(f.it), name: `${whShort(f.it)} (${f.it.k})`, text: f.plan ? `${whStatus(f)} · ${whQ(f.used, f.it)} used · ${whQ(f.ordered, f.it)} ordered` : `${f.orders.length ? `${whQ(f.ordered, f.it)} ordered` : `${whQ(f.delivered, f.it)} delivered`} · ${whStatus(f)}` })) };
  if (coordOn()) return { head: `MEP models · saved ${mepDates()}`, items: MEP ? MEP.discs.map((d, i) => ({ rgb: rgbCss(MEP.discCols[i][0] || d.col), name: `${d.name} (${d.k})`, text: `${S.mepOff.has(d.k) ? 'Hidden in this view' : `${MEP.shown[i] || 0} elements shown`} · ${d.file}` })) : [] };
  if (S.mode === 'status') return { head: `Concrete cast by floor · ${fmtD(DATA.asOf, true)}`, items: floorProgress().rows.map(r => ({ c: '--built', name: r.p.long, text: `${Math.round(r.cast / r.tot * 100)}% cast (${fmtM3(r.cast)} of ${fmtM3(r.tot)}); plan ${Math.round(r.plan / r.tot * 100)}% at ${fmtD(DATA.dataDate)}` })) };
  if (S.mode === 'pva') return { head: `Top delays · data date ${fmtD(DATA.dataDate, true)}`, items: delayItems().map(o => ({ g: o.group, name: itemLabel(o.w), text: calloutText(o) })) };
  const t = S.t; const act = [...DATA.acts.values()].filter(a => isStruct(a) && a.start != null && a.start <= t && a.finish + DAY > t).sort((a, b) => a.start - b.start);
  return { head: `Working on ${fmtD(t, true)}`, items: act.map(a => ({ g: null, c: STAGES[a.stage].color, name: `${a.short} ${a.name}`, text: `${fmtRange(a.start, a.finish)} · ${uniq(itemsOfAct(a.id).filter(w => w.els.length).map(itemLabel)).join('; ') || 'not in the model'}` })) };
}
async function buildSheet() {
  const { AHB_LOGO, AHB_LOGO_AR } = await import('./logos.js');
  const [lg1, lg2] = await Promise.all([loadImg(AHB_LOGO), loadImg(AHB_LOGO_AR)]);
  try { await Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 24px Inter`))); } catch (e) { /* the sheet falls back to Arial */ }
  const cv = inEn(() => drawSheet(lg1, lg2)); // the sheet keeps AHB's English title block
  if (AR()) paint(); // the screen goes back to Arabic
  return cv;
}
function drawSheet(lg1, lg2) {
  const W = SHEET.w, H = SHEET.h, m = MM, X0 = 10 * m, X1 = W - 10 * m;
  const pic = { x: X0, y: 33 * m, w: 194 * m, h: 132 * m };
  const r = render3D(Math.round(pic.w), Math.round(pic.h));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const F = (mm, wt = 400) => `${wt} ${Math.round(mm * m)}px Inter, Arial, "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif`;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
  // header: ahb logo left, company logo right, title in the middle
  const h1 = 12 * m, w1 = h1 * lg1.width / lg1.height; g.drawImage(lg1, X0, 10 * m, w1, h1);
  const h2 = 15 * m, w2 = h2 * lg2.width / lg2.height; g.drawImage(lg2, X1 - w2, 8.5 * m, w2, h2);
  const midW = X1 - w2 - X0 - w1 - 16 * m, cx = (X0 + w1 + X1 - w2) / 2;
  g.textAlign = 'center';
  g.fillStyle = '#6f6f6f'; g.font = F(2.5, 700); g.fillText('STRUCTURE 5D  ·  AHB', cx, 13.5 * m);
  g.fillStyle = '#000'; let ts = 5.4; g.font = F(ts, 700); const title = `AL-FURAIH VILLA  ·  ${viewTitle().toUpperCase()}`;
  while (g.measureText(title).width > midW && ts > 3) { ts -= 0.2; g.font = F(ts, 700); }
  g.fillText(title, cx, 20.5 * m);
  g.fillStyle = '#6f6f6f'; g.font = F(2.5);
  g.fillText(fitText(g, `Project 25008  ·  Model ${String(M.info.source || '').replace(/\.rvt$/i, '')}  ·  Programme data date ${fmtD(DATA.dataDate, true)}${DATA.siteUsed.length ? `  ·  Site updates to ${fmtD(DATA.asOf, true)}` : ''}`, midW), cx, 25.5 * m);
  g.fillStyle = '#000'; g.fillRect(X0, 28.6 * m, X1 - X0, 0.5 * m);
  // the picture, with level labels and pins
  g.drawImage(r.img, pic.x, pic.y, pic.w, pic.h);
  g.save(); g.beginPath(); g.rect(pic.x, pic.y, pic.w, pic.h); g.clip();
  g.textAlign = 'right'; g.font = F(2.3, 700); g.fillStyle = '#5f666c'; g.strokeStyle = '#5f666c'; g.lineWidth = 0.3 * m;
  for (const l of r.levels) { if (!l.front) continue; const tw = g.measureText(l.text).width; const x = pic.x + l.x - 2 * m, y = pic.y + l.y; if (x - tw < pic.x + 2 * m || y < pic.y + 4 * m || y > pic.y + pic.h - 2 * m) continue; g.fillText(l.text, x - 1.2 * m, y + 0.8 * m); g.beginPath(); g.moveTo(x, y - 1.6 * m); g.lineTo(x, y + 1.6 * m); g.stroke(); }
  const pinAt = (x, y, n, grp, rad) => { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fillStyle = r.cols['g:' + grp]; g.fill(); g.lineWidth = 0.5 * m; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = r.cols['t:' + grp]; g.textAlign = 'center'; g.font = F(rad / m * 1.05, 700); g.fillText(String(n), x, y + rad * 0.36); };
  const pts = r.pins.map(p => ({ ...p })); const rad = 2.4 * m;
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < rad * 2.1) { pts[i].x += rad * 2.1; j = -1; }
  for (const p of pts) if (p.front) pinAt(pic.x + p.x, pic.y + p.y, p.o.n, p.o.group, rad);
  g.restore();
  g.strokeStyle = '#bdbdbd'; g.lineWidth = 0.25 * m; g.strokeRect(pic.x, pic.y, pic.w, pic.h);
  // right column: colours, then the list for this view
  const cx0 = pic.x + pic.w + 4 * m, cw = X1 - cx0; let y = pic.y;
  const headRow = (text, right) => { g.fillStyle = '#000'; g.fillRect(cx0, y, cw, 6.2 * m); g.font = F(2.2, 400); const rw = right ? g.measureText(right).width + 6 * m : 4 * m; g.fillStyle = '#fff'; g.font = F(2.5, 700); g.textAlign = 'left'; g.fillText(fitText(g, text.toUpperCase(), cw - rw), cx0 + 2 * m, y + 4.3 * m); if (right) { g.textAlign = 'right'; g.font = F(2.2, 400); g.fillText(right, cx0 + cw - 2 * m, y + 4.3 * m); } y += 6.2 * m; };
  const rule = () => { g.fillStyle = '#d6d6d6'; g.fillRect(cx0, y, cw, 0.2 * m); };
  headRow('Colours', S.hl ? '' : sleeveOn() || storeOn() ? 'count' : 'elements');
  const hlc = S.hl ? computeChecks().find(x => x.id === S.focusCheck) : null;
  const defs = S.hl ? [...(hlc ? hlc.legend : S.hl.legend).map(([c, l]) => ({ label: l, col: css(c) })), { label: T_ELSE(), col: null }]
    : coordOn() ? [{ label: 'Structure (concrete)', col: css('--concrete') }, ...(coordSlvOn() ? [{ label: `Sleeves (${S.cSlvN})`, col: '#' + new THREE.Color(CSLV_COL()).getHexString() }] : []), ...(MEP ? MEP.legend.filter(x => !S.mepOff.has(MEP.discs[x.d].k)).slice(0, 14).map(x => ({ label: `${MEP.discs[x.d].k}: ${x.label}`, col: rgbCss(MEP.cols[x.k]), n: x.n })) : [])]
    : legendDefs().filter(d => (S.counts?.[d.k] || 0) > 0).map(d => ({ label: virtOn() ? [d.s, rtQty(d.k)].filter(Boolean).join(' · ') : d.label, col: d.c === 'ghost' ? null : r.cols[d.k], n: S.counts[d.k] }));
  for (const d of defs) {
    g.font = F(2.45); const lines = wrapText(g, d.label, cw - 20 * m, 2); const rh = (2.2 + lines.length * 3.3) * m;
    if (d.col) { g.fillStyle = d.col; g.fillRect(cx0 + 2 * m, y + 1.6 * m, 3.6 * m, 3.6 * m); }
    else { g.strokeStyle = '#9aa0a6'; g.lineWidth = 0.3 * m; g.strokeRect(cx0 + 2 * m, y + 1.6 * m, 3.6 * m, 3.6 * m); g.beginPath(); g.moveTo(cx0 + 2 * m, y + 5.2 * m); g.lineTo(cx0 + 5.6 * m, y + 1.6 * m); g.stroke(); }
    g.fillStyle = '#111'; g.textAlign = 'left'; lines.forEach((l, i) => g.fillText(l, cx0 + 7.5 * m, y + (4.6 + i * 3.3) * m));
    if (d.n != null) { g.textAlign = 'right'; g.fillStyle = '#555'; g.fillText(String(d.n), cx0 + cw - 2 * m, y + 4.6 * m); }
    y += rh; rule();
  }
  y += 4 * m;
  const SL = sheetList(); const bottom = pic.y + pic.h;
  headRow(SL.head, SL.items.length ? String(SL.items.length) : '');
  if (!SL.items.length) { g.font = F(2.45); g.fillStyle = '#555'; g.textAlign = 'left'; g.fillText('Nothing in this list.', cx0 + 2 * m, y + 4.6 * m); }
  // the list: a name line and up to three lines of text each; when that does not fit, two short lines, then one
  const ind = 8 * m, tw = cw - ind - 2 * m;
  const lrows = SL.items.map(it => { g.font = F(2.45, 700); const nl = wrapText(g, it.name, tw, 2); g.font = F(2.25); const tl = wrapText(g, it.text || '', tw, 3); return { it, nl, tl, rh: (1.6 + nl.length * 3.2 + tl.length * 3 + 1.4) * m }; });
  const room = bottom - y, mode = sum(lrows, r => r.rh) <= room ? 0 : lrows.length * 7.3 * m <= room ? 1 : 2;
  for (let i = 0; i < lrows.length; i++) {
    const { it, nl, tl } = lrows[i]; const rh = [lrows[i].rh, 7.3 * m, 5.8 * m][mode];
    if (y + rh > bottom - (i < lrows.length - 1 ? 6 * m : 0)) { g.font = F(2.3, 700); g.fillStyle = '#333'; g.textAlign = 'left'; g.fillText(`+ ${lrows.length - i} more in the 5D view`, cx0 + 2 * m, y + 4.4 * m); break; }
    const cyy = y + [3.9, 3.4, 2.9][mode] * m;
    if (SL.pins) pinAt(cx0 + 3.8 * m, cyy, it.n, it.g, mode ? 1.9 * m : 2.1 * m);
    else { g.beginPath(); g.arc(cx0 + 3.8 * m, mode ? cyy : y + 3.6 * m, 1.2 * m, 0, Math.PI * 2); g.fillStyle = it.rgb || (it.g ? r.cols['g:' + it.g] : css(it.c)); g.fill(); }
    g.textAlign = 'left';
    if (mode === 2) {
      g.fillStyle = '#111'; g.font = F(2.35, 700); const nm = fitText(g, it.name, tw * 0.62); g.fillText(nm, cx0 + ind, y + 3.8 * m);
      const nw = g.measureText(nm).width; g.fillStyle = '#555'; g.font = F(2.2); g.fillText(fitText(g, it.text || '', tw - nw - 2.2 * m), cx0 + ind + nw + 2.2 * m, y + 3.8 * m);
    } else if (mode === 1) {
      g.fillStyle = '#111'; g.font = F(2.3, 700); g.fillText(fitText(g, it.name, tw), cx0 + ind, y + 3.4 * m);
      g.fillStyle = '#555'; g.font = F(2.1); g.fillText(fitText(g, it.text || '', tw), cx0 + ind, y + 6.1 * m);
    } else {
      g.fillStyle = '#111'; g.font = F(2.45, 700); nl.forEach((l, k) => g.fillText(l, cx0 + ind, y + (4.4 + k * 3.2) * m));
      g.fillStyle = '#555'; g.font = F(2.25); tl.forEach((l, k) => g.fillText(l, cx0 + ind, y + (4.4 + nl.length * 3.2 + k * 3) * m));
    }
    y += rh; rule();
  }
  // title block: grey labels, yellow values (AHB form style)
  let by = 169 * m; const rh = 6.6 * m, lw = 27 * m, vw = (X1 - X0 - 2 * lw) / 2;
  const cc = coordCut();
  const fl = S.floor === 'ALL' ? 'Whole structure' : cc ? (cc.slab ? `The ${cc.lv} slab (${PKG[S.floor].long.toLowerCase()}), see-through, with the MEP under it and its sleeves` : 'The basement up to the L00 slab, with its MEP') : floorText();
  const who = (() => { try { return localStorage.getItem('fur4d.by') || ''; } catch (e) { return ''; } })();
  const rows = [
    ['Project', 'Al-Furaih Villa (25008)', 'View', viewTitle()],
    ['Programme', `plan dashboard, data date ${fmtD(DATA.dataDate, true)} (${DATA.live && !DATA.fail ? 'read live' : DATA.source === 'lastGood' ? 'last good copy' : 'saved copy'})`, 'Floors', fl],
    ['Site updates', DATA.siteUsed.length ? `${plural(DATA.siteUsed.length, 'update')}, latest ${fmtD(DATA.asOf, true)}` : 'None after the data date', 'Model', `${String(M.info.source || '').replace(/\.rvt$/i, '')}${parseIso(M.info.exported) != null ? `, exported ${fmtD(parseIso(M.info.exported), true)}` : ''}`],
    ['Issued', `${fmtD(Date.now(), true)} ${fmtTime(Date.now())}`, 'Prepared by', who],
  ];
  for (const row of rows) {
    let x = X0;
    row.forEach((txt, i) => {
      const isL = i % 2 === 0, cwid = isL ? lw : vw;
      g.fillStyle = isL ? '#E4E4E4' : '#FFF7A7'; g.fillRect(x, by, cwid, rh);
      g.strokeStyle = '#c4c4c4'; g.lineWidth = 0.25 * m; g.strokeRect(x, by, cwid, rh);
      g.fillStyle = '#000'; g.textAlign = 'left'; g.font = F(2.5, isL ? 700 : 400);
      g.fillText(fitText(g, txt, cwid - 4 * m), x + 2 * m, by + 4.4 * m);
      x += cwid;
    });
    by += rh;
  }
  // footer
  g.fillStyle = '#000'; g.fillRect(X0, 199.5 * m, X1 - X0, 0.3 * m);
  g.font = F(2.3); g.fillStyle = '#444'; const fy = 203.5 * m;
  g.textAlign = 'left'; g.fillText('Addr. RGHA 7930, Saudi Arabia / UNN. 7014749027', X0, fy);
  g.textAlign = 'center'; g.fillText('www.ahb.sa', W / 2, fy);
  g.textAlign = 'right'; g.fillText(`Structure 5D ${VERSION} · Page 1 of 1`, X1, fy);
  return cv;
}
// A one-page A4 landscape PDF holding the sheet as a JPEG.
function sheetPdf(jpg, wPx, hPx, title) {
  const enc = new TextEncoder(); const parts = []; const offs = []; let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  const PW = 841.89, PH = 595.28; const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
  push('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => { push(`<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push('\nendstream'); });
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const t = String(title).replace(/[^\x20-\x7e]/g, '-').replace(/[()\\]/g, '');
  obj(6, () => push(`<< /Title (${t}) /Producer (Al-Furaih Structure 5D) >>`));
  const xref = len;
  push(`xref\n0 7\n0000000000 65535 f \n${[1, 2, 3, 4, 5, 6].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
const canvasBlob = (cv, type, q) => new Promise(res => cv.toBlob(res, type, q));
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
let SHEETCV = null;
const sheetName = ext => `Al-Furaih-4D_${viewTitle().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}_${isoDay(localToday())}.${ext}`;
async function openExport() {
  const dlg = $('#exportDlg'); const im = $('#exImg');
  dlg.querySelectorAll('[data-ex]').forEach(b => { b.disabled = true; });
  $('#exPrint').hidden = !topLevel;
  $('#exNote').textContent = L('Preparing the sheet…', 'جارٍ تجهيز الورقة…'); im.removeAttribute('src');
  if (!dlg.open) dlg.showModal();
  try {
    await new Promise(r => setTimeout(r, 30));
    SHEETCV = await buildSheet();
    const png = await canvasBlob(SHEETCV, 'image/png');
    if (im.src.startsWith('blob:')) URL.revokeObjectURL(im.src);
    im.src = URL.createObjectURL(png); im.dataset.png = '1'; SHEETCV._png = png;
    dlg.querySelectorAll('[data-ex]').forEach(b => { b.disabled = false; });
    $('#exNote').textContent = L(`${viewTitle()}. A4 landscape with the AHB title block.`, `${viewTitle()}. ورقة A4 أفقية بترويسة AHB (باللغة الإنجليزية).`) + (topLevel ? '' : L(' Inside this preview, downloads may be blocked: if nothing downloads, right-click or press and hold the picture to save it.', ' قد يُمنع التنزيل داخل هذه المعاينة: إذا لم يبدأ التنزيل، انقر بالزر الأيمن على الصورة أو اضغط عليها مطولاً لحفظها.'));
  } catch (err) { console.error(err); $('#exNote').textContent = L('The sheet could not be made in this browser: ', 'تعذّر إنشاء الورقة في هذا المتصفح: ') + (err.message || err); }
}
async function exportAs(kind) {
  if (!SHEETCV) return;
  if (kind === 'png') { download(SHEETCV._png, inEn(() => sheetName('png'))); toast(L('Picture saved to your downloads.', 'حُفظت الصورة في التنزيلات.')); return; }
  if (kind === 'pdf') {
    const jb = await canvasBlob(SHEETCV, 'image/jpeg', 0.9);
    const pdf = sheetPdf(new Uint8Array(await jb.arrayBuffer()), SHEETCV.width, SHEETCV.height, inEn(() => `Al-Furaih Villa 5D - ${viewTitle()}`));
    download(pdf, inEn(() => sheetName('pdf'))); toast(L('PDF saved to your downloads.', 'حُفظ ملف PDF في التنزيلات.')); return;
  }
  if (kind === 'print') {
    $('#print').innerHTML = `<img class="sheet" alt="" src="${$('#exImg').src}">`;
    const st = document.createElement('style'); st.textContent = '@page{size:A4 landscape;margin:0}'; document.head.appendChild(st);
    try { await $('#print img').decode(); } catch (e) { /* print anyway */ }
    window.print(); setTimeout(() => st.remove(), 1000);
  }
}
/* ---------- How to update: the weekly routine ---------- */
function openHow() { const d = $('#howDlg'); d.querySelectorAll('[data-print-how]').forEach(b => { b.hidden = !topLevel; }); if (!d.open) d.showModal(); }
function printHow() {
  const body = $('#howDlg .dlg:not([hidden])').cloneNode(true); body.querySelectorAll('button, .acts-row, .dh, p.hint').forEach(b => b.remove());
  $('#print').className = 'how'; $('#print').dir = AR() ? 'rtl' : 'ltr';
  $('#print').innerHTML = `<h1>${L('Al-Furaih Villa 5D · keeping it up to date', 'فيلا الفريح 5D · إبقاء النموذج محدّثاً')}</h1>${body.innerHTML}`;
  window.print(); setTimeout(() => { $('#print').className = ''; }, 1000);
}


/* ---------- Timeline ---------- */
function renderTimeline() {
  const r = $('#tlRange');
  const days = Math.round((DATA.end - DATA.start) / DAY);
  r.max = String(days); r.value = String(Math.round((S.t - DATA.start) / DAY));
  $('#tlDate').innerHTML = `${esc(fmtDW(S.t))}<small>${S.t <= DATA.dataDate ? L('Recorded progress', 'الإنجاز المسجّل') : L('Forecast from the programme', 'متوقع من البرنامج الزمني')} · ${L('day', 'اليوم')} ${Math.round((S.t - DATA.start) / DAY) + 1} ${L('of', 'من')} ${days + 1}</small>`;
  const tr = $('#track');
  tr.querySelectorAll('.mk').forEach(x => x.remove());
  const mk = (t, cls, label) => { if (t < DATA.start || t > DATA.end) return; const d = document.createElement('div'); d.className = 'mk ' + cls; d.style.left = `${(t - DATA.start) / (DATA.end - DATA.start) * 100}%`; d.innerHTML = `<b>${esc(label)}</b>`; tr.appendChild(d); };
  mk(DATA.dataDate, 'data', L('data date', 'تاريخ البيانات'));
  const today = localToday();
  if (Math.abs(today - DATA.dataDate) > 2 * DAY) mk(today, 'today', L('today', 'اليوم'));
}
let playTimer = null;
function setT(t) {
  S.t = Math.max(DATA.start, Math.min(DATA.end, t));
  paint(); renderModeBody(); renderTimeline();
  if (S.sel >= 0) renderCard(); // the card follows the date
}
function play(on) {
  S.playing = on; $('#play').textContent = on ? '❚❚' : '▶'; $('#play').setAttribute('aria-label', on ? L('Pause', 'إيقاف مؤقت') : L('Play', 'تشغيل'));
  clearInterval(playTimer);
  if (on) {
    if (S.t >= DATA.end) S.t = DATA.start;
    playTimer = setInterval(() => { if (S.t >= DATA.end) { play(false); return; } setT(S.t + DAY); }, 90);
  }
}

/* ---------- Focus helpers ---------- */
function rerenderLists() { renderModeBody(); renderChanges(); renderKeyDates(); renderSleeves(); renderSite(); renderProblems(); renderCard(); }
function focusItems(keys, label, extra = {}) {
  S.hl = null; S.focusCheck = null; S.legendFilter = null;
  S.focus = new Set(keys); S.focusLabel = label; S.focusAct = extra.act || null; S.focusItem = extra.item || null; S.focusSite = extra.site ?? null;
  paint(); rerenderLists();
  flyToElements(keys.flatMap(k => WORK[k].els));
}
function clearFocus() {
  S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.focusCheck = null; S.hl = null; S.legendFilter = null;
  paint(); rerenderLists();
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.tm); toast.tm = setTimeout(() => el.classList.remove('on'), 3200); }
function focusAct(id) {
  const items = itemsOfAct(id).filter(w => w.els.length);
  if (S.focusAct === id) { clearFocus(); return; }
  if (!items.length) { toast(L('This activity has no elements in the structural model.', 'لا توجد لهذا النشاط عناصر في النموذج الإنشائي.')); return; }
  const a = DATA.acts.get(id);
  focusItems(items.map(w => w.key), a ? `${a.short} ${aName(a)}` : id, { act: id });
}

/* ---------- Week focus, drafts and small actions ---------- */
const narrow = () => matchMedia('(max-width:760px)').matches;
function showStage() { if (narrow()) $('#work').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
function toggleWeek(on = !S.weekFocus, win) {
  if (win) S.win = win;
  S.weekFocus = on;
  if (on) { S.mode = 'status'; S.changeFocus = false; S.sleeveFocus = false; S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.hl = null; S.focusCheck = null; S.legendFilter = null; S.sel = -1; play(false); }
  renderAll(); if (on) setPanelTab('sum', { keepScroll: true });
  if (on && S.pins?.length) { flyToElements(S.pins.flatMap(o => o.w.els)); showStage(); }
}
async function toggleChanges(on = !S.changeFocus) {
  if (on) {
    if (!PREV || PREV.forDate !== DATA.dataDate) { toast(L('Reading last week\'s programme…', 'جارٍ قراءة البرنامج الزمني الأسبوع الماضي…')); await loadPrev(); }
    if (PREV.none) { toast(L('Last week\'s programme is not available on this link.', 'البرنامج الزمني الأسبوع الماضي غير متاحة على هذا الرابط.')); S.changeFocus = false; renderAll(); return; }
    S.mode = 'status'; S.weekFocus = false; S.sleeveFocus = false; S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.hl = null; S.focusCheck = null; S.legendFilter = null; S.sel = -1; play(false);
  }
  S.changeFocus = on;
  renderAll(); if (on) setPanelTab('sum', { keepScroll: true });
  if (on && S.pins?.length) { flyToElements(S.pins.flatMap(o => o.w.els)); showStage(); }
}
function toggleDelays(on = !S.delayFocus) {
  S.delayFocus = on;
  if (on) { S.mode = 'pva'; S.focus = null; S.focusAct = null; S.focusItem = null; S.focusSite = null; S.hl = null; S.focusCheck = null; S.legendFilter = null; S.sel = -1; play(false); }
  renderAll(); if (on) setPanelTab('sum', { keepScroll: true });
  if (on && S.pins?.length) { flyToElements(S.pins.flatMap(o => o.w.els)); showStage(); }
}
function delaysText() {
  const DL = delayItems();
  if (AR()) {
    const out = [`فيلا الفريح: أكبر التأخيرات في ${fmtD(DATA.dataDate, true)} (تاريخ بيانات البرنامج الزمني)`, 'تقارن أيام التأخير الانتهاء المتوقع بالخطة.', ''];
    for (const o of DL) out.push(`${o.n}. ${itemLabel(o.w)}: ${daysText(o)}${o.a ? ` (${sLow(o.a.stage)} ${o.a.short}، الانتهاء المتوقع ${fmtD(PF(o.a))}${+o.a.float < 0 ? `، الفائض ${fmtFloat(o.a.float)}` : ''})` : ''}؛ المخطط ${pct(o.plan)}، المنجز ${pct(o.act)}`);
    if (!DL.length) out.push('كل شيء حسب الخطة.');
    out.push('', `رابط النموذج: ${shareUrl()}`);
    return out.join('\n');
  }
  const out = [`Al-Furaih Villa: top delays at ${fmtD(DATA.dataDate, true)} (dashboard data date)`, 'Days late compare the dashboard\'s forecast finish with the baseline.', ''];
  for (const o of DL) out.push(`${o.n}. ${itemLabel(o.w)}: ${daysText(o)}${o.a ? ` (${o.a.short} ${STAGES[o.a.stage].label.toLowerCase()}, forecast to finish ${fmtD(PF(o.a))}${+o.a.float < 0 ? `, float ${fmtFloat(o.a.float)}` : ''})` : ''}; plan ${pct(o.plan)}, done ${pct(o.act)}`);
  if (!DL.length) out.push('Everything is on plan.');
  out.push('', `5D view: ${shareUrl()}`);
  return out.join('\n');
}
function saveDrafts() { try { localStorage.setItem('fur4d.drafts', JSON.stringify(DRAFTS.map(({ t, by, note, progress }) => ({ t, by, note, progress })))); } catch (e) { /* storage blocked */ } }
function loadDrafts() {
  try { const j = JSON.parse(localStorage.getItem('fur4d.drafts') || '[]'); return groupSite(j.flatMap(u => Object.entries(u.progress).map(([id, v]) => ({ t: u.t, id, v, by: u.by, note: u.note, draft: true })))); }
  catch (e) { return []; }
}
function addDraft() {
  const id = $('#sfAct').value, v = parsePct($('#sfPct').value), t = parseIso($('#sfDate').value), by = $('#sfBy').value.trim(), note = $('#sfNote').value.trim();
  if (!id || v == null || t == null) { toast(L('Pick an activity, a % from 0 to 100 and a date.', 'اختر نشاطاً ونسبة من 0 إلى 100 وتاريخاً.')); return; }
  try { localStorage.setItem('fur4d.by', by); } catch (e) { /* storage blocked */ }
  const rows = DRAFTS.flatMap(u => Object.entries(u.progress).map(([k, val]) => ({ t: u.t, id: k, v: val, by: u.by, note: u.note, draft: true })));
  DRAFTS = groupSite([...rows.filter(r => !(r.id === id && r.t === t)), { t, id, v, by, note, draft: true }]);
  saveDrafts(); applySite(); CHECKS = computeChecks(); renderAll(); fillSiteForm(id);
  toast(t <= DATA.dataDate ? L(`Draft kept, but its date is not after the programme's data date (${fmtD(DATA.dataDate)}), so the colours do not change.`, `حُفظت المسودة، لكن تاريخها ليس بعد تاريخ بيانات البرنامج الزمني (${fmtD(DATA.dataDate)})، لذا لن تتغير الألوان.`)
    : L('Draft added: the model shows it now. Share it by adding the line to the file.', 'أُضيفت المسودة وتظهر الآن في النموذج. شاركها بإضافة السطر إلى الملف.'));
}
function clearDrafts() { DRAFTS = []; saveDrafts(); applySite(); CHECKS = computeChecks(); renderAll(); }
function downloadSiteFile() {
  const head = 'date,activity,percent,by,note';
  let base = SITEINFO.file === 'site-updates.csv' && SITEINFO.text.trim() ? SITEINFO.text.replace(/\s+$/, '') : head;
  if (SITEINFO.file && SITEINFO.file !== 'site-updates.csv') base = [head, ...SITE.flatMap(u => Object.entries(u.progress).map(([k, v]) => [u.date, k.replace('FUR.M.C.', ''), v, u.by, u.note].map(csvCell).join(',')))].join('\n');
  const blob = new Blob([base + '\n' + draftLines().join('\n') + '\n'], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'site-updates.csv';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(L('If nothing downloads here, use Copy lines instead.', 'إذا لم يبدأ التنزيل هنا، استخدم نسخ الأسطر.'));
}
function openSiteForm(key) {
  const acts = linked(WORK[key]).sort((a, b) => STAGES[a.stage].order - STAGES[b.stage].order);
  const pick = acts.find(a => a.act < 100) || acts[acts.length - 1];
  fillSiteForm(pick?.id); $('#sfPct').value = '100';
  const d = $('#siteAdd'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#sfAct').focus({ preventScroll: true });
}

/* ---------- Link to this view: the view is kept in the address after # ---------- */
function viewHash() {
  const p = new URLSearchParams();
  const v = curView(); if (v !== 'three') p.set('view', v === 'virtual' ? 'rebar' : v); // v19: Rebar tracking (the Virtual warehouse) links as rebar
  if (S.floor !== 'ALL') p.set('floor', S.floor);
  if (S.only) p.set('only', '1');
  if (delayOn()) p.set('focus', 'delays');
  if (sleeveOn() && S.selSleeve >= 0) p.set('sv', SLV.list[S.selSleeve].id);
  if (svSoonOn()) p.set('soon', '1');
  if (S.mode === 'time' && S.t != null) p.set('date', isoDay(S.t));
  if (coordOn() && S.strSee) p.set('see', '1');
  if (coordOn() && S.cSlvOff) p.set('sl', '0');
  if (coordOn() && S.mepOff.size) p.set('off', [...S.mepOff].join('.'));
  if (storeOn() && S.whSel) p.set('wi', S.whSel);
  if (storeOn() && S.whLink) p.set('wl', '1');
  if (virtOn() && S.rbDia) p.set('d', String(S.rbDia));
  if (virtOn() && S.rtOff.size) p.set('ro', [...S.rtOff].join('.'));
  if (storeOn() && S.whOff.size) p.set('wo', [...S.whOff].join('.'));
  if (S.sel >= 0) p.set('el', String(M.els[S.sel].id));
  if (AR()) p.set('lang', 'ar');
  if (three) { const c = three.camera.position, t = three.controls.target; p.set('cam', [c.x, c.y, c.z, t.x, t.y, t.z].map(x => x.toFixed(1)).join(',')); }
  return p.toString();
}
const shareUrl = () => (topLevel && /^https?:/.test(location.href) ? location.href.split('#')[0] : LIVE_HOME) + '#' + viewHash();
let hashTm = null;
function saveHash() {
  clearTimeout(hashTm);
  hashTm = setTimeout(() => { try { history.replaceState(null, '', '#' + viewHash()); } catch (e) { /* not allowed here */ } }, 300);
}
function readHash() { // returns the camera to restore, if any
  let p; try { p = new URLSearchParams(location.hash.replace(/^#/, '')); } catch (e) { return null; }
  // v11 names the view (Next 3 weeks when none); links made before named a mode and a focus
  const fo = p.get('focus'), old = { week: p.get('week') === 'three' ? 'three' : 'next', done: 'done', sleeves: 'sleeves', delays: 'pva' }[fo];
  const pv = p.get('view') === 'rebar' ? 'virtual' : p.get('view'); // v19: Rebar tracking links as rebar; v18 links name it virtual
  let v = ['site', 'next', 'three', 'done', 'sleeves', 'pva', 'time', 'coord', 'cost', 'store', 'virtual'].includes(pv) ? pv : old || 'three';
  if (v === 'store' && !WH) v = 'three';
  if (v === 'virtual' && !RB) v = 'three';
  S.mode = ['pva', 'time', 'coord', 'cost', 'store', 'virtual'].includes(v) ? v : 'status';
  const dd = +p.get('d'); S.rbDia = v === 'virtual' && RB?.dias.includes(dd) ? dd : null;
  S.rtOff = new Set((p.get('ro') || '').split('.').filter(k => ['s', 'c', ...RT_STATES].includes(k)));
  S.whOff = new Set((p.get('wo') || '').split('.').filter(k => WH_LAYS.includes(k)));
  const wi = p.get('wi'); if (v === 'store' && wi && (wi.startsWith('g:') || WHF?.get(wi))) { S.whSel = wi; if (p.get('wl') === '1' && !wi.startsWith('g:')) S.whLink = wi; }
  S.weekFocus = v === 'next' || v === 'three'; S.win = v === 'next' ? 'next' : 'three';
  S.delayFocus = fo === 'delays' && S.mode === 'pva'; S.changeFocus = v === 'done'; S.sleeveFocus = v === 'sleeves'; S.svSoon = S.sleeveFocus && p.get('soon') === '1';
  S.strSee = p.get('see') === '1'; S.cSlvOff = p.get('sl') === '0'; S.mepOff = new Set((p.get('off') || '').split('.').filter(k => /^(MDR|MWS|MHV|ELP|ELC)$/.test(k)));
  if (PKG[p.get('floor')]) S.floor = p.get('floor');
  S.only = p.get('only') === '1'; $('#tOnly').checked = S.only;
  const sv = SLV.list.findIndex(x => x.id === p.get('sv')); if (S.sleeveFocus && sv >= 0) S.selSleeve = sv;
  const d = parseIso(p.get('date')); if (d != null) S.t = Math.max(DATA.start, Math.min(DATA.end, d));
  const el = +p.get('el'); if (el) { const e = M.els.find(x => x.id === el); if (e) S.sel = e.n; }
  const cam = (p.get('cam') || '').split(',').map(Number);
  return cam.length === 6 && cam.every(isFinite) ? cam : null;
}

/* ---------- The steel of the 3D rebar model: the Virtual warehouse (v18, 17 Dec 2026), Rebar tracking since v19 ----------
   Nabhani, 17 Dec 2026, with the first delivery notes and the 3D rebar shop drawings: "make 2 warehouses - a virtual
   warehouse and a site warehouse - to see what has been used and what will be used in the upcoming work", by the plan.
   rebar.json (Virtual warehouse\Tools\build_rebar.py) holds every rebar set of the shop drawing model
   25008-AHB-ZZZ-XXX-SD-STR-00 in columns, each linked to the element of this model that hosts it; rebar-bars.json holds
   the bars' centre lines (base64, like mep.json) and is read only when the Virtual warehouse first opens. An element's steel is fixed as the steel
   fixing activity of its work item sweeps across it, so the plan gives the steel of each
   diameter in the building, what the next 3 weeks need and what comes later. Weights are the bar bending schedules'
   net weights: no cutting waste. With no rebar.json beside the page the Virtual warehouse is not offered and the Site
   warehouse counts steel use as in v17. */
const RB_FILE = './rebar.json';
let RB = null, RBF = null, RBG = null, rbLoad = null;
const virtOn = () => S.mode === 'virtual' && !!RB;
async function loadRebar() {
  try {
    const r = await fetchWithTimeout(RB_FILE, 15000);
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.sets && Array.isArray(j.sets.el) && j.sets.el.length && j.bin && j.byDia ? j : null;
  } catch (e) { return null; }
}
function prepRebar() { // each element's sets and steel by diameter, its work item, and where each set's bars start among the bars
  const C = RB.sets, n = C.el.length;
  RB.setsOf = new Map(); RB.kgOf = new Map(); RB.bar0 = new Uint32Array(n + 1); RB.itemOf = new Map();
  for (let i = 0; i < n; i++) {
    RB.bar0[i + 1] = RB.bar0[i] + C.nb[i];
    const e = C.el[i]; if (!M.els[e]) continue;
    let s = RB.setsOf.get(e); if (!s) RB.setsOf.set(e, s = []); s.push(i);
    let m = RB.kgOf.get(e); if (!m) RB.kgOf.set(e, m = {}); m[C.d[i]] = (m[C.d[i]] || 0) + C.kg[i];
  }
  for (const w of Object.values(WORK)) w.els.forEach((e, j) => RB.itemOf.set(e, [w, j]));
  RB.dias = Object.keys(RB.byDia).map(Number).filter(d => RB.byDia[d] >= 50).sort((a, b) => a - b);
  RBF = null;
}
const rbAct = w => { const xs = linked(w); return xs.find(a => a.stage === 'rebar') || xs.find(a => a.stage === 'cast') || null; }; // the steel fixing, or the pour where there is none
const rbFrac = (p, b) => { const b0 = b ? b[0] : 0, b1 = b ? b[1] : 1; return p >= 0.995 || p >= b1 - 1e-9 ? 1 : p <= b0 + 1e-9 ? 0 : (p - b0) / Math.max(1e-9, b1 - b0); };
/* v19, Rebar tracking (Nabhani, 17 Dec 2026): "we will change this function to rebar tracking where we can see the rebar
   used the concrete used and the upcoming quantity needed based on the revit models as well as the plan". The view keeps
   the key 'virtual' (links write #view=rebar). Steel is used when a work inspection request (WIR) in the register approved
   its activity, or when the plan has it fixed with no approved WIR on file; the two are kept apart. Concrete is used by
   the plan's pours, the same shares as the Site now figures; since v22 a work item's concrete changes state as a whole. */
const RT_STATES = ['uok', 'uno', 'next', 'later'];
let WIRX = null, CCF = null;
function wirIdx() { // the WIRs in the register (warehouse.json): for each plan activity (short id), the WIRs on it
  const ws = WH?.wirs || [];
  if (WIRX?.ws === ws) return WIRX;
  const by = new Map(), add = (s, o) => { let xs = by.get(s); if (!xs) by.set(s, xs = []); xs.push(o); };
  for (const w of ws) {
    const ok = w.res === 'A' || w.res === 'B';
    for (const s of w.acts || []) add(s, { w, ok, parts: w.parts?.length ? w.parts : null });
    for (const s of w.notActs || []) add(s, { w, ok: false, parts: null });
  }
  return (WIRX = { ws, by });
}
const wirOfAct = a => a ? wirIdx().by.get(a.short) || null : null;
function rbSetWir(xs, i) { // the WIR that approved this rebar set (its activity, and its shop drawing partition where the WIR names some), else one that did not
  if (!xs) return null;
  const pt = RB.parts[RB.sets.pt[i]] || '', fit = xs.filter(x => !x.parts || x.parts.some(p => pt.startsWith(p)));
  return fit.find(x => x.ok) || fit[0] || null;
}
const rtPhase = (u, n) => u >= 0.999 ? 'u' : n > 1e-6 ? 'next' : u >= 0.5 ? 'u' : 'later'; // used, next 3 weeks or later, from the used and next shares
// The steel of each element, diameter and work item, in kilograms: used (approved by a WIR, or fixed by the plan of the
// data date), to fix in the next 3 weeks (to the end of the look-ahead window, with work already overdue), and later.
// Each set takes its element's state; a used set is approved or not by its own WIR.
function rbFigures() {
  if (!RB?.itemOf || !DATA) return null;
  const W = windows().three, key = `${DATA.dataDate}|${W.to}|${sum([...DATA.acts.values()], a => +a.act || 0)}|${(WH?.wirs || []).length}`;
  if (RBF?.key === key) return RBF;
  const C = RB.sets, z = () => ({ need: 0, used: 0, ok: 0, next: 0, later: 0 }), els = new Map(), dia = {}, items = new Map(), tot = z();
  const setSt = new Uint8Array(C.el.length), setW = new Map(), wk = new Map(), noW = new Map(); // set state: 1 used and approved, 2 used, 3 next, 4 later
  const add = (o, x) => { o.need += x.need; o.used += x.used; o.ok += x.ok; o.next += x.next; };
  for (const [n, m] of RB.kgOf) {
    const [w, j] = RB.itemOf.get(n) || [], a = w ? rbAct(w) : null, b = w?.band?.[j], xs = wirOfAct(a), sets = RB.setsOf.get(n) || [];
    const f0 = a ? rbFrac((+a.act || 0) / 100, b) : 0, f3 = a ? Math.max(f0, rbFrac(Math.max(+a.act || 0, plannedAt(a, W.to + DAY)) / 100, b)) : 0;
    const okD = {};
    for (const i of sets) { const x = rbSetWir(xs, i); if (!x) continue; setW.set(i, x); if (x.ok) okD[C.d[i]] = (okD[C.d[i]] || 0) + C.kg[i]; }
    const r = { n, w, a, f0, f3, m, xs, ...z(), byNext: {} };
    for (const d in m) {
      const ok = Math.min(m[d], okD[d] || 0), used = Math.max(m[d] * f0, ok), next = Math.max(0, m[d] * f3 - used), x = { need: m[d], used, ok, next };
      add(r, x); add(dia[d] || (dia[d] = z()), x); if (next > 0) r.byNext[d] = next;
    }
    const ph = rtPhase(r.need > 0 ? r.used / r.need : 0, r.need > 0 ? r.next / r.need : 0);
    r.st = ph === 'u' ? (r.ok >= 0.5 * r.used ? 'uok' : 'uno') : ph;
    for (const i of sets) {
      const x = setW.get(i);
      setSt[i] = ph === 'u' ? (x?.ok ? 1 : 2) : ph === 'next' ? 3 : 4;
      if (ph === 'u' && x?.ok) { const o = wk.get(x.w) || { kg: 0, items: new Set() }; o.kg += C.kg[i]; if (w) o.items.add(w.key); wk.set(x.w, o); }
    }
    const no = r.used - r.ok;
    if (no > 0.5 && a) { const o = noW.get(a.id) || { a, kg: 0, w: (xs || []).find(x => !x.ok)?.w || null, items: new Set() }; o.kg += no; if (w) o.items.add(w.key); noW.set(a.id, o); }
    add(tot, r); els.set(n, r);
    if (w) {
      let it = items.get(w.key); if (!it) items.set(w.key, it = { w, a, ...z(), byDia: {} });
      add(it, r); for (const d in r.byNext) it.byDia[d] = (it.byDia[d] || 0) + r.byNext[d];
    }
  }
  for (const o of [tot, ...Object.values(dia), ...items.values(), ...els.values()]) { o.later = Math.max(0, o.need - o.used - o.next); o.fixed = o.used; }
  return (RBF = { key, els, dia, items, tot, W, setSt, setW, wk, noW });
}
// Concrete in m³, as the Site now figures: each work item by its pours' % at the data date, all of its elements in one
// state (v22); next 3 weeks to the end of the look-ahead window. Used concrete counts as approved where its element's steel was
// approved by a WIR (or its work item's steel fixing, where the rebar model has no bars in the element).
function ccFigures() {
  const F = rbFigures(); if (!F) return null;
  if (CCF?.key === F.key) return CCF;
  const W = F.W, z = () => ({ need: 0, used: 0, ok: 0, next: 0, later: 0 }), els = new Map(), pkg = {}, items = new Map(), tot = z();
  const v3 = a => Math.max(+a.act || 0, plannedAt(a, W.to + DAY));
  for (const w of Object.values(WORK)) {
    if (!w.els.length || !(w.m3 > 0)) continue;
    const c0 = castFrac(w, a => a.act), c3 = Math.max(c0, castFrac(w, v3)), wok = !!wirOfAct(rbAct(w))?.some(x => x.ok && !x.parts);
    const xs = [], ph = rtPhase(c0, c3 - c0);
    for (const n of w.els) {
      const m3 = M.els[n].m3; if (!(m3 > 0)) continue;
      const r = F.els.get(n), ok = r && r.used > 0 ? r.ok >= 0.5 * r.used : wok;
      const o = { n, w, m3, f0: c0, f3: c3, ok, st: ph === 'u' ? (ok ? 'uok' : 'uno') : ph }; els.set(n, o); xs.push(o);
    }
    // the work item's totals as the Site now figures (its volume times its pours' share); the approved part by element
    const u = sum(xs, o => o.m3 * o.f0), uOk = sum(xs, o => o.ok ? o.m3 * o.f0 : 0), it = { w, ...z() };
    it.need = w.m3; it.used = w.m3 * c0; it.next = w.m3 * (c3 - c0); it.ok = u > 1e-9 ? it.used * uOk / u : 0;
    items.set(w.key, it);
    for (const T of [tot, pkg[w.pkg] || (pkg[w.pkg] = z())]) { T.need += it.need; T.used += it.used; T.ok += it.ok; T.next += it.next; }
  }
  for (const o of [tot, ...Object.values(pkg), ...items.values()]) o.later = Math.max(0, o.need - o.used - o.next);
  return (CCF = { key: F.key, els, pkg, items, tot, W });
}
const rbT = kg => whNum(kg / 1000, 't'); // tonnes, as the register writes them
function rbDia(d) { const x = rbFigures()?.dia[d]; return x ? { need: x.need / 1000, used: x.used / 1000, fixed: x.used / 1000, ok: x.ok / 1000, next: x.next / 1000, later: x.later / 1000 } : null; }
// Steel by diameter, the building against the orders, in tonnes. The yard is what was delivered less what is used and
// what was damaged (or the last count); it can go below zero when more is used than was delivered.
function rbLedger() {
  const F = rbFigures(); if (!F) return null;
  const st = WHF ? [...WHF.values()].filter(f => f.it.shape === 'rebar' && f.it.unit === 't') : [];
  return RB.dias.map(d => {
    const x = F.dia[d] || { need: 0, used: 0, ok: 0, next: 0, later: 0 }, f = st.find(q => diaOf(q.it) === d) || null;
    const r = { d, f, need: x.need / 1000, used: x.used / 1000, fixed: x.used / 1000, ok: x.ok / 1000, next: x.next / 1000, later: x.later / 1000 };
    if (f) {
      Object.assign(r, { ordered: f.ordered, delivered: f.delivered, toCome: f.toCome || 0, damaged: f.damaged, yard: f.yard, ord: f.ord || 0 });
      r.after = r.yard - r.next; r.end = r.yard + r.toCome - r.next - r.later;
    }
    return r;
  });
}

/* ---------- The bars in 3D ---------- */
async function fetchBinProgress(url, expected, onp) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(L(`${url.replace('./', '')} could not be loaded (${r.status})`, `تعذّر تحميل ${url.replace('./', '')} (${r.status})`));
  const len = +r.headers.get('content-length') || 0, total = !r.headers.get('content-encoding') && len ? len : expected;
  if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); onp(1); return b; }
  const rd = r.body.getReader(), chunks = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onp(Math.min(0.99, got / total)); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  onp(1); return all.buffer;
}
function loadRebarBin() {
  if (RBG) return Promise.resolve(RBG);
  if (!rbLoad) {
    S.rbErr = null; S.rbPct = 0; let last = 0;
    const onp = f => { S.rbPct = f; const now = performance.now(); if (virtOn() && now - last > 150) { last = now; renderStamp(); } };
    const url = './' + RB.bin.file, get = /\.json$/i.test(url) // the bars as base64 in JSON (as mep.json), or as a plain binary file
      ? fetchJsonProgress(url, RB.bin.bytes, onp).then(j => { const s = atob(j.bin), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return u8.buffer; })
      : fetchBinProgress(url, RB.bin.bytes, onp);
    rbLoad = get.then(buf => { RBG = buildRebarLines(buf); S.rbPct = null; return RBG; })
      .catch(err => { console.error(err); rbLoad = null; S.rbPct = null; S.rbErr = err.message || String(err); throw err; });
  }
  return rbLoad;
}
function buildRebarLines(buf) { // Revit (x, y, z) in mm from the model's origin -> the 3D view (x, z, -y), centred like the structure
  const P = RB.bin.points, B = RB.bin.bars;
  if (buf.byteLength < P * 6 + B) throw new Error(L('The bars file is incomplete', 'ملف الأسياخ غير مكتمل'));
  const q = new Uint16Array(buf, 0, P * 3), np = new Uint8Array(buf, P * 6, B);
  const [ox, oy, oz] = RB.origin, U = RB.unit || 0.001, pos = new Float32Array(P * 3);
  for (let i = 0; i < P; i++) { pos[3 * i] = ox + q[3 * i] * U - M.cx; pos[3 * i + 1] = oz + q[3 * i + 2] * U; pos[3 * i + 2] = -(oy + q[3 * i + 1] * U) - M.cz; }
  const p0 = new Uint32Array(B + 1); for (let b = 0; b < B; b++) p0[b + 1] = p0[b] + np[b];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const col = new THREE.BufferAttribute(new Uint8Array(P * 3), 3, true); col.setUsage(THREE.DynamicDrawUsage); g.setAttribute('color', col);
  const idx = new THREE.BufferAttribute(new Uint32Array(2 * Math.max(0, P - B)), 1); idx.setUsage(THREE.DynamicDrawUsage); g.setIndex(idx);
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
  lines.frustumCulled = false; lines.renderOrder = 3; lines.visible = false;
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', g.getAttribute('position')); sg.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
  const sel = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xfbeb96, depthTest: false, transparent: true }));
  sel.frustumCulled = false; sel.renderOrder = 12; sel.visible = false;
  three.scene.add(lines, sel);
  return { lines, g, col, idx, p0, sel, sg };
}
function rbPushSet(arr, p, i) { // the bars of set i as line segments, point to point
  const p0 = RBG.p0;
  for (let b = RB.bar0[i]; b < RB.bar0[i + 1]; b++) for (let v = p0[b]; v < p0[b + 1] - 1; v++) { arr[p++] = v; arr[p++] = v + 1; }
  return p;
}
const RT_SET = ['', 'uok', 'uno', 'next', 'later']; // rbFigures().setSt: the state of each rebar set
const rtOn = k => !S.rtOff.has(k); // Rebar tracking: a layer (s the bars, c the concrete) or a state switched on
const rbShown = (r, d, st) => { // is this set shown: floor, waterproofing, a chosen work item, the diameter, the bars layer and the set's state
  const w = r.w;
  if (w && (S.focus ? !S.focus.has(w.key) : !floorVisible(w.pkg) || (w.wp && !S.wp))) return false;
  return (!S.rbDia || d === S.rbDia) && rtOn('s') && rtOn(st);
};
function paintRebar() {
  if (!RBG) return;
  const on = virtOn(); RBG.lines.visible = on;
  if (!on) { RBG.sel.visible = false; three.need = true; return; }
  const F = rbFigures(), C = RB.sets, col = RBG.col.array, idx = RBG.idx.array, p0 = RBG.p0, defs = new Map(rbLegendDefs().map(d => [d.k, d])), rgb = {};
  for (const k of RT_STATES) { const c = colorFor(k, defs); rgb[k] = [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]; }
  let p = 0, shown = 0;
  for (let i = 0; i < C.el.length; i++) {
    const r = F.els.get(C.el[i]), st = RT_SET[F.setSt[i]]; if (!r || !st || !rbShown(r, C.d[i], st)) continue;
    const c = rgb[st];
    for (let v = p0[RB.bar0[i]]; v < p0[RB.bar0[i + 1]]; v++) { col[3 * v] = c[0]; col[3 * v + 1] = c[1]; col[3 * v + 2] = c[2]; }
    p = rbPushSet(idx, p, i); shown += C.kg[i];
  }
  RBG.g.setDrawRange(0, p); RBG.idx.needsUpdate = true; RBG.col.needsUpdate = true; RBG.shown = shown;
  rbPaintSel();
}
function rbPaintSel() { // the chosen element's bars, on top of everything
  if (!RBG) return;
  const sets = virtOn() && rtOn('s') && S.sel >= 0 ? RB.setsOf.get(S.sel) || [] : [];
  let n = 0; for (const i of sets) for (let b = RB.bar0[i]; b < RB.bar0[i + 1]; b++) n += 2 * Math.max(0, RBG.p0[b + 1] - RBG.p0[b] - 1);
  const a = new Uint32Array(n); let p = 0; for (const i of sets) p = rbPushSet(a, p, i);
  RBG.sg.setIndex(new THREE.BufferAttribute(a, 1)); RBG.sel.visible = n > 0;
  three.need = true;
}
// Rebar tracking on the model: every bar in the state of its steel, the concrete in the state of its pour. With the bars
// on, the concrete is see-through and tinted; with the bars off it is solid. A state switched off is left plain.
function paintVirtual() {
  const F = rbFigures(), CC = ccFigures(), solid = [], ghost = [], counts = {}, { colors } = three, defs = new Map(rbLegendDefs().map(d => [d.k, d])), cGhost = colorFor('hl--ghost');
  const sOn = rtOn('s'), cOn = rtOn('c');
  S.elKey = new Map();
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const asked = !!S.focus?.has(w.key);
    if (w.wp && !S.wp && !asked) continue;
    if (!floorVisible(w.pkg) && !asked) continue;
    for (const n of w.els) {
      const r = F?.els.get(n), c = CC?.els.get(n), e = M.els[n], mine = !S.focus || asked;
      let col = cGhost, sol = false;
      if (c || r) S.elKey.set(n, c ? c.st : r.st);
      if (cOn && c && rtOn(c.st) && mine) { col = colorFor(c.st, defs); sol = !sOn; counts[c.st] = (counts[c.st] || 0) + 1; }
      else if (!cOn && sOn && r && rtOn(r.st) && mine) counts[r.st] = (counts[r.st] || 0) + 1;
      for (let v = e.vo; v < e.vo + e.vn; v++) { colors[3 * v] = col.r; colors[3 * v + 1] = col.g; colors[3 * v + 2] = col.b; }
      (sol ? solid : ghost).push(n);
    }
  }
  three.ghostMat.opacity = three.dark ? 0.09 : 0.11;
  setStrClip(null); if (three.csleeves) three.csleeves.visible = false;
  drawStr(solid, ghost);
  S.pins = null; S.pinMap = null; paintSleeves({}, new Map());
  S.counts = counts;
  paintRebar();
  renderLegend(); paintSelection(); paintMep();
  if (sOn && !RBG && !S.rbErr) loadRebarBin().then(() => { if (virtOn()) { paintRebar(); renderStamp(); } }).catch(() => { if (virtOn()) renderStamp(); });
}
// The steel (t) and the concrete (m³) of one state of Rebar tracking ('all' for the whole building), for the layers on
function rtAmt(k) {
  const F = rbFigures(), C = ccFigures(); if (!F) return null;
  const v = o => !o ? 0 : k === 'uok' ? o.ok : k === 'uno' ? Math.max(0, o.used - o.ok) : k === 'next' ? o.next : k === 'later' ? o.later : k === 'used' ? o.used : o.need;
  return { t: v((S.rbDia && F.dia[S.rbDia]) || F.tot) / 1000, m3: C ? v(C.tot) : null };
}
function rtQty(k, both, short) {
  const x = rtAmt(k); if (!x) return '';
  const xs = [];
  if (both || rtOn('s')) xs.push(`${short ? tShort(x.t) : whNum(x.t, 't')} ${L('t', 'طن')}`);
  if ((both || rtOn('c')) && x.m3 != null) xs.push(short ? m3Short(x.m3) : fmtM3(x.m3));
  return xs.join(' · ');
}
// the figures on a switch: tonnes to one decimal, cubic metres whole (one decimal under 10)
const tShort = v => (Math.abs(v) < 0.05 ? 0 : v).toLocaleString('en-GB', { minimumFractionDigits: Math.abs(v) < 0.05 ? 0 : 1, maximumFractionDigits: 1 });
const m3Short = v => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-GB') + L(' m³', ' م³');
function rbLegendDefs() {
  const W = rbFigures()?.W || windows().three, q = k => { const x = rtQty(k); return x ? ` · ${x}` : ''; };
  return [
    { k: 'uok', label: L(`Used, approved by a WIR: steel fixed and approved by a work inspection request, and the concrete cast over it${q('uok')}`, `مستخدم ومعتمد بطلب فحص (WIR): حديد مركّب ومعتمد بطلب فحص أعمال، والخرسانة المصبوبة عليه${q('uok')}`), s: L('Used · WIR approved', 'مستخدم · WIR معتمد'), c: '--built' },
    { k: 'uno', label: L(`Used, no approved WIR: fixed or cast by the plan of ${fmtD(DATA.dataDate)}, with no approved WIR on file${q('uno')}`, `مستخدم بلا WIR معتمد: مركّب أو مصبوب حسب خطة ${fmtD(DATA.dataDate)}، ولا يوجد طلب فحص معتمد في السجل${q('uno')}`), s: L('Used · no approved WIR', 'مستخدم · بلا WIR معتمد'), c: '--rt-no' },
    { k: 'next', label: L(`Next 3 weeks: to fix or cast by ${fmtD(W.to)}${q('next')}`, `الأسابيع الثلاثة القادمة: للتركيب أو الصب حتى ${fmtD(W.to)}${q('next')}`), s: L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), c: '--next' },
    { k: 'later', label: L(`Later: after ${fmtD(W.to)}${q('later')}`, `لاحقاً: بعد ${fmtD(W.to)}${q('later')}`), s: L('Later', 'لاحقاً'), c: '--rlater' },
  ];
}
// The key over the model, as in Coordination: the two layers, then the four states, each a switch with its quantities
function rtStampKey() {
  const F = rbFigures(), C = ccFigures(); if (!F) return '';
  const all = rtAmt('all'), tip = (k, what) => `${what} ${rtOn(k) ? L('Tap to hide.', 'اضغط للإخفاء.') : L('Tap to show.', 'اضغط للإظهار.')}`;
  const lay = (k, cls, name, n, what) => `<button type="button" data-k="rt:${k}" aria-pressed="${rtOn(k)}" title="${esc(tip(k, what))}"><i class="${cls}"></i>${esc(name)}<span class="kn">${esc(n)}</span></button>`;
  return lay('s', 'rtbar', L('Rebar', 'الحديد'), `${tShort(all.t)} ${L('t', 'طن')}`, L(`The bars of the 3D rebar shop drawing model${S.rbDia ? `, ${S.rbDia} mm only` : ''}.`, `أسياخ نموذج حديد التسليح ثلاثي الأبعاد${S.rbDia ? `، ${S.rbDia} مم فقط` : ''}.`))
    + (C ? lay('c', 'rtcon', L('Concrete', 'الخرسانة'), m3Short(all.m3), L('The concrete of the structural model.', 'خرسانة النموذج الإنشائي.')) : '')
    + '<span class="sep" aria-hidden="true"></span>'
    + rbLegendDefs().map(d => { const n = rtQty(d.k, false, true); return `<button type="button" data-k="rt:${d.k}" aria-pressed="${rtOn(d.k)}" title="${esc(tip(d.k, d.label + '.'))}"><i style="background:var(${d.c})"></i>${esc(d.s)}${n ? `<span class="kn">${esc(n)}</span>` : ''}</button>`; }).join('');
}
function rbStampHead(head) {
  const F = rbFigures(), C = ccFigures(), T = (S.rbDia && F.dia[S.rbDia]) || F.tot, K = C?.tot, pc = o => Math.round(o.used / Math.max(1e-9, o.need) * 100), mono = x => `<span class="mono">${esc(x)}</span>`;
  const load = rtOn('s') && S.rbPct != null ? L(`Loading the bars… ${Math.round(S.rbPct * 100)}%`, `جارٍ تحميل الأسياخ… ${Math.round(S.rbPct * 100)}%`) : rtOn('s') && S.rbErr ? L('The bars could not be loaded: the figures still stand. Try Refresh.', 'تعذّر تحميل الأسياخ: الأرقام صحيحة. جرّب التحديث.') : '';
  const fil = S.rbDia ? L(`Only the ${S.rbDia} mm bars: ${rbT(T.next)} t to fix by ${fmtD(F.W.to)}. Tap All in the panel to see every bar.`, `أسياخ ${S.rbDia} مم فقط: ${rbT(T.next)} طن للتركيب حتى ${fmtD(F.W.to)}. اضغط «الكل» في اللوحة لعرض كل الأسياخ.`) : '';
  const b = `${L('Used', 'المستخدم')} ${mono(rbT(T.used))} ${L('of', 'من')} ${mono(rbT(T.need))} ${L('t', 'طن')} (${pc(T)}%)${K && !S.rbDia ? ` · ${mono(fmtM3(K.used))} ${L('of', 'من')} ${mono(fmtM3(K.need))}` : ''}`;
  return `${head(L(`Rebar tracking · ${S.rbDia ? `${S.rbDia} mm bars` : 'steel and concrete'}`, `تتبع حديد التسليح · ${S.rbDia ? `أسياخ ${S.rbDia} مم` : 'الحديد والخرسانة'}`), b)}<small>${esc(load || fil || L(`The Revit models against the plan of ${fmtD(DATA.dataDate)} and the WIRs. Next 3 weeks: ${rbT(T.next)} t of steel${K ? ` and ${fmtM3(K.next)} of concrete` : ''} by ${fmtD(F.W.to)}. Switch the layers and states below; tap an element for its bars.`,
    `نماذج Revit مقابل خطة ${fmtD(DATA.dataDate)} وطلبات الفحص. الأسابيع الثلاثة القادمة: ${rbT(T.next)} طن حديد${K ? ` و${fmtM3(K.next)} خرسانة` : ''} حتى ${fmtD(F.W.to)}. شغّل الطبقات والحالات أدناه أو أطفئها؛ واضغط على عنصر لعرض أسياخه.`))}</small>`;
}

/* ---------- Rebar tracking in the side panel ---------- */
const rbDiaChips = (cls = '') => `<div class="rbdia${cls}" role="group" aria-label="${L('Bar diameter', 'قطر السيخ')}"><button type="button" data-rbdia="0" aria-pressed="${!S.rbDia}">${L('All', 'الكل')}</button>${RB.dias.map(d => `<button type="button" data-rbdia="${d}" aria-pressed="${S.rbDia === d}"><span class="mono">${d}</span> ${L('mm', 'مم')}</button>`).join('')}</div>`;
// A WIR's result, as the consultant's codes: A approved, B approved with comments, C revise and resubmit, D rejected
const wirRes = r => ({ A: L('approved', 'معتمد'), B: L('approved with comments', 'معتمد مع ملاحظات'), C: L('revise and resubmit', 'يُعدّل ويُعاد تقديمه'), D: L('rejected', 'مرفوض'), R: L('for record', 'للعلم') }[r] || r);
const wirTag = (w, no) => no ? `<span class="wres d" title="${esc(L(`${w.res} overall, but not approved for this steel`, `${w.res} إجمالاً، لكنه غير معتمد لهذا الحديد`))}">✕</span>` : `<span class="wres ${esc(String(w.res).toLowerCase())}" title="${esc(`${w.res}: ${wirRes(w.res)}`)}">${esc(w.res)}</span>`;
const wirWhat = w => L(w.what, w.whatAr || w.what);
const castDay = w => { const c = linked(w).filter(a => a.stage === 'cast' && a.start != null); return c.length ? Math.min(...c.map(pourDay)) : null; }; // the plan's first pour of a work item
function wirEarly(w0, keys) { // the work items the plan pours before the WIR that approved their steel
  const d0 = parseIso(w0.date);
  return d0 == null ? [] : [...keys].map(k => ({ w: WORK[k], t: castDay(WORK[k]) })).filter(o => o.t != null && o.t < d0).sort((a, b) => a.t - b.t);
}
function rbBody() {
  const F = rbFigures(), CC = ccFigures(); if (!F) return `<p class="sum">${L('The rebar model could not be read with the plan.', 'تعذّرت قراءة نموذج الحديد مع الخطة.')}</p>`;
  const T = F.tot, K = CC?.tot, W = F.W, mono = x => `<span class="mono">${esc(x)}</span>`, t = kg => `${mono(rbT(kg))} ${L('t', 'طن')}`;
  const fig = (k, v, s) => `<div><span class="kl">${k}</span><b>${v}</b>${s ? `<span class="k">${s}</span>` : ''}</div>`, pc = o => Math.round(o.used / Math.max(1e-9, o.need) * 100) + '%';
  const tiles = `<div class="whfig">
    ${fig(L('Rebar used', 'الحديد المستخدم'), t(T.used), esc(L(`${pc(T)} of ${rbT(T.need)} t: ${rbT(T.ok)} t approved by WIRs, ${rbT(T.used - T.ok)} t with no approved WIR`, `${pc(T)} من ${rbT(T.need)} طن: ${rbT(T.ok)} طن معتمد بطلبات فحص، و${rbT(T.used - T.ok)} طن بلا طلب فحص معتمد`)))}
    ${K ? fig(L('Concrete used', 'الخرسانة المستخدمة'), mono(fmtM3(K.used)), esc(L(`${pc(K)} of ${fmtM3(K.need)}, cast by the plan of ${fmtD(DATA.dataDate)}`, `${pc(K)} من ${fmtM3(K.need)}، مصبوبة حسب خطة ${fmtD(DATA.dataDate)}`))) : ''}
    ${fig(L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), t(T.next), esc(L(`steel to fix by ${fmtD(W.to)}${K ? `; ${fmtM3(K.next)} of concrete to cast` : ''}`, `حديد للتركيب حتى ${fmtD(W.to)}${K ? `؛ و${fmtM3(K.next)} خرسانة للصب` : ''}`)))}
    ${fig(L('Later', 'لاحقاً'), t(T.later), esc(L(`steel after ${fmtD(W.to)}${K ? `; ${fmtM3(K.later)} of concrete` : ''}`, `حديد بعد ${fmtD(W.to)}${K ? `؛ و${fmtM3(K.later)} خرسانة` : ''}`)))}
  </div>`;
  const led = rbLedger(), hasWh = led.some(r => r.f), n2 = x => whNum(x, 't'), on = d => S.rbDia === d ? ' class="on"' : '';
  const cell = (x, bad, tip) => `<td class="r mono${bad ? ' bad' : ''}"${tip ? ` title="${esc(tip)}"` : ''}><bdi dir="ltr">${esc(x)}</bdi></td>`;
  const tot = k => sum(led, r => r[k] || 0), noTip = r => r.used - r.ok > 0.005 ? L(`${n2(r.ok)} t approved by WIRs, ${n2(r.used - r.ok)} t with no approved WIR`, `${n2(r.ok)} طن معتمد، و${n2(r.used - r.ok)} طن بلا طلب فحص معتمد`) : '';
  const t1 = `<table class="acts rbt"><thead><tr><th>${L('Bar', 'السيخ')}</th><th class="r">${L('Building', 'المبنى')}</th><th class="r">${L('Used', 'المستخدم')}</th><th class="r">${L('Next 3 wks', '3 أسابيع')}</th><th class="r">${L('Later', 'لاحقاً')}</th>${hasWh ? `<th class="r">${L('Orders', 'الطلبات')}</th>` : ''}</tr></thead><tbody>
    ${led.map(r => { const cover = r.f ? r.delivered + r.toCome - r.need : null; return `<tr${on(r.d)}><td><button type="button" class="lk" data-rbdia="${r.d}">${r.d} ${L('mm', 'مم')}</button></td>${cell(n2(r.need))}${cell(n2(r.used) + (r.used - r.ok > 0.005 ? '*' : ''), false, noTip(r))}${cell(n2(r.next))}${cell(n2(r.later))}${hasWh ? cell(cover == null ? '—' : (cover >= 0 ? '+' : '−') + n2(Math.abs(cover)), cover != null && cover < -0.05) : ''}</tr>`; }).join('')}
    <tr class="dd"><td>${L('All', 'الكل')}</td>${cell(n2(T.need / 1000))}${cell(n2(T.used / 1000) + '*', false, noTip({ used: T.used / 1000, ok: T.ok / 1000 }))}${cell(n2(T.next / 1000))}${cell(n2(T.later / 1000))}${hasWh ? (() => { const c = tot('delivered') + tot('toCome') - sum(led.filter(r => r.f), r => r.need); return cell((c >= 0 ? '+' : '−') + n2(Math.abs(c)), c < -0.05); })() : ''}</tr></tbody></table>
    <p class="hint" style="margin:6px 0 10px">${L(`Tonnes. Used: approved by WIRs, or fixed by the plan; * part of it has no approved WIR (below). ${hasWh ? 'Orders: delivered and still to come on the purchase orders, less all the steel the building takes; red is short. ' : ''}Tap a diameter to see only its bars.`, `بالطن. المستخدم: المعتمد بطلبات الفحص، أو المركّب حسب الخطة؛ * جزء منه بلا طلب فحص معتمد (أدناه). ${hasWh ? 'الطلبات: المستلم والمتبقي للتوريد على أوامر الشراء، ناقص كل حديد المبنى؛ الأحمر نقص. ' : ''}اضغط على قطر لعرض أسياخه فقط.`)}</p>`;
  const short = led.filter(r => r.f && r.end < -0.05), tight = led.filter(r => r.f && r.after < -0.05);
  const notes = [
    ...short.map(r => L(`<b>${r.d} mm:</b> the building takes ${n2(r.need)} t; ${n2(r.delivered)} t is delivered and ${n2(r.toCome)} t still to come, so the orders are <b>${n2(-r.end)} t short</b>.`, `<b>${r.d} مم:</b> يحتاج المبنى ${n2(r.need)} طن؛ المستلم ${n2(r.delivered)} طن والمتبقي للتوريد ${n2(r.toCome)} طن، فالطلبات <b>تنقص ${n2(-r.end)} طن</b>.`)),
    ...tight.filter(r => !short.includes(r)).map(r => L(`<b>${r.d} mm:</b> the next 3 weeks need ${n2(r.next)} t and the site should have ${n2(Math.max(0, r.yard))} t: ${n2(-r.after)} t of the ${n2(r.toCome)} t still to come is needed by ${esc(fmtD(W.to))}.`, `<b>${r.d} مم:</b> تحتاج الأسابيع الثلاثة القادمة ${n2(r.next)} طن ويُفترض أن في الموقع ${n2(Math.max(0, r.yard))} طن: يلزم ${n2(-r.after)} طن من ${n2(r.toCome)} طن المتبقية للتوريد قبل ${esc(fmtD(W.to))}.`)),
  ];
  // concrete by floor, the same shares as the Site now figures
  const m = v => whNum(Math.round(v), 'm3');
  const t2 = CC ? `<h3 class="hh">${L('Concrete by floor', 'الخرسانة حسب الدور')}</h3>
    <table class="acts rbt"><thead><tr><th>${L('Floor', 'الدور')}</th><th class="r">${L('Building', 'المبنى')}</th><th class="r">${L('Used', 'المستخدم')}</th><th class="r">${L('Next 3 wks', '3 أسابيع')}</th><th class="r">${L('Later', 'لاحقاً')}</th></tr></thead><tbody>
    ${PKGS.filter(p => CC.pkg[p.k]?.need > 0).map(p => { const o = CC.pkg[p.k]; return `<tr><td>${esc(pLong(p))}</td>${cell(m(o.need))}${cell(m(o.used) + (o.used - o.ok > 0.5 ? '*' : ''))}${cell(m(o.next))}${cell(m(o.later))}</tr>`; }).join('')}
    <tr class="dd"><td>${L('All', 'الكل')}</td>${cell(m(K.need))}${cell(m(K.used))}${cell(m(K.next))}${cell(m(K.later))}</tr></tbody></table>
    <p class="hint" style="margin:6px 0 10px">${L(`m³, from the structural model. Used: cast by the plan of ${esc(fmtD(DATA.dataDate))} (${esc(fmtM3(K.ok))} over steel approved by a WIR; * part of it over steel with no approved WIR).`, `م³، من النموذج الإنشائي. المستخدم: المصبوب حسب خطة ${esc(fmtD(DATA.dataDate))} (${esc(fmtM3(K.ok))} فوق حديد معتمد بطلب فحص؛ * جزء منه فوق حديد بلا طلب فحص معتمد).`)}</p>` : '';
  // the WIRs: steel used with no approved WIR first (open), then the WIRs that approved steel
  const noW = [...F.noW.values()].sort((a, b) => b.kg - a.kg), noKg = sum(noW, o => o.kg);
  const noList = noW.length ? `<details class="cfl whg" data-whg="nowir"${WH_OPEN.has('nowir') ? ' open' : ''}><summary><span class="t">${L('Used, no approved WIR', 'مستخدم بلا طلب فحص معتمد')}</span><span class="v mono">${esc(rbT(noKg))} ${L('t', 'طن')}</span><span class="k">${esc(L('fixed by the plan with no approved WIR on file: check the WIR, or the plan', 'مركّب حسب الخطة ولا يوجد طلب فحص معتمد في السجل: راجع طلب الفحص أو الخطة'))}</span></summary>
    <ul class="list whitems">${noW.map(o => { const k = [...o.items][0], c = CC ? sum([...o.items], x => CC.items.get(x)?.used || 0) : 0;
      return `<li><button type="button" data-item="${esc(k)}" aria-pressed="${S.focusItem === k}"><span class="dot" style="background:var(--rt-no)"></span><span class="t">${esc(o.a.short)} ${esc(aName(o.a))}<span class="k">${esc(o.w ? L(`not approved by ${o.w.no} (${fmtD(parseIso(o.w.date))})${o.w.exc ? `: ${o.w.exc}` : ''}`, `غير معتمد في ${o.w.no} (${fmtD(parseIso(o.w.date))})${o.w.excAr || o.w.exc ? `: ${o.w.excAr || o.w.exc}` : ''}`) : L('no WIR on file', 'لا يوجد طلب فحص في السجل'))}${c > 0.05 ? ` · ${esc(L(`${fmtM3(c)} cast over it`, `${fmtM3(c)} مصبوبة عليه`))}` : ''}</span></span><span class="v"><span class="mono">${esc(rbT(o.kg))}</span><span class="k">${L('t', 'طن')}</span></span></button></li>`; }).join('')}</ul></details>` : '';
  const ws = (WH?.wirs || []).filter(w => w.acts?.length || w.notActs?.length);
  const wList = ws.length ? `<details class="cfl whg" data-whg="rbwirs"${WH_OPEN.has('rbwirs') ? ' open' : ''}><summary><span class="t">${L('WIRs for the steel', 'طلبات فحص الحديد')}</span><span class="v mono">${ws.length}</span><span class="k">${esc(L(`${rbT(T.ok)} t approved; tap a line for its work`, `${rbT(T.ok)} طن معتمد؛ اضغط على سطر لعرض أعماله`))}</span></summary>
    <ul class="whmv">${[...ws].reverse().map(w0 => { const o = F.wk.get(w0), early = o ? wirEarly(w0, o.items) : [], k = o ? [...o.items][0] : null;
      return `<li><span class="d mono">${esc(fmtD(parseIso(w0.date)))}</span><span class="w">${wirTag(w0)} <bdi>${esc(w0.no)}</bdi> · ${k ? `<button type="button" class="lk" data-item="${esc(k)}">${esc(wirWhat(w0))}</button>` : esc(wirWhat(w0))}${o ? ` · <b class="mono">${esc(rbT(o.kg))}</b> ${L('t', 'طن')}` : ''}<span class="k">${esc([w0.exc ? L(w0.exc, w0.excAr || w0.exc) : '', early.length ? L(`The plan has ${early.map(x => `${wName(x.w)} cast on ${fmtD(x.t)}`).join(', ')}: before this WIR.`, `الخطة تُظهر صب ${early.map(x => `${wName(x.w)} في ${fmtD(x.t)}`).join('، ')}: قبل طلب الفحص هذا.`) : ''].filter(Boolean).join(' '))}</span></span></li>`; }).join('')}</ul></details>` : '';
  // the next 3 weeks: steel to fix and concrete to cast, by work item
  const keys = uniq([...[...F.items.values()].filter(o => o.next >= 1).map(o => o.w.key), ...(CC ? [...CC.items.values()].filter(o => o.next >= 0.05).map(o => o.w.key) : [])]);
  const t0 = o => Math.min(o.s?.next >= 1 ? o.s.a?.start ?? Infinity : Infinity, o.c?.next >= 0.05 ? castDay(o.w) ?? Infinity : Infinity);
  const list = keys.map(k => ({ w: WORK[k], s: F.items.get(k), c: CC?.items.get(k) })).sort((a, b) => t0(a) - t0(b) || (b.s?.next || 0) - (a.s?.next || 0));
  const row = o => { const a = o.s?.next >= 1 ? o.s.a : null, cd = o.c?.next >= 0.05 ? castDay(o.w) : null, ds = a ? Object.entries(o.s.byDia).filter(([, kg]) => kg >= 1).sort((x, y) => y[1] - x[1]) : [];
    const bits = [a ? `${a.short} ${sLabel(a.stage)}, ${fmtRange(a.start, a.finish)}` : '', cd != null && cd >= DATA.dataDate ? L(`cast ${fmtD(cd)}`, `الصب ${fmtD(cd)}`) : cd != null ? L('cast overdue', 'الصب متأخر') : '', ds.length ? ds.map(([d, kg]) => `${d} ${L('mm', 'مم')} ${rbT(kg)}`).join(L(', ', '، ')) : ''].filter(Boolean);
    return `<li><button type="button" data-item="${esc(o.w.key)}" aria-pressed="${S.focusItem === o.w.key}"><span class="dot" style="background:var(--next)"></span><span class="t">${esc(itemLabel(o.w))}<span class="k">${esc(bits.join(' · '))}</span></span><span class="v"><span class="mono">${esc(a ? rbT(o.s.next) : '—')}</span><span class="k">${L('t', 'طن')}${o.c?.next >= 0.05 ? ` · ${esc(fmtM3(o.c.next))}` : ''}</span></span></button></li>`; };
  const mv = (RB.moved || []).length, mvKg = sum(RB.moved || [], x => +x.kg || 0), nW = (WH?.wirs || []).length;
  return `<p class="sum">${L(`The steel and the concrete of the building, from the Revit models (the 3D rebar shop drawing model and the structural model), against the plan of ${esc(fmtD(DATA.dataDate))} and the WIRs: what is used, what the next 3 weeks need and what comes later. Switch the layers and states on the key over the model, as in Coordination. Tap an element for its bars and WIR.`,
      `الحديد والخرسانة في المبنى، من نماذج Revit (نموذج حديد التسليح ثلاثي الأبعاد والنموذج الإنشائي)، مقابل خطة ${esc(fmtD(DATA.dataDate))} وطلبات الفحص: ما استُخدم، وما تحتاجه الأسابيع الثلاثة القادمة، وما يأتي لاحقاً. شغّل الطبقات والحالات من المفتاح فوق النموذج أو أطفئها، كما في التنسيق. اضغط على عنصر لعرض أسياخه وطلب فحصه.`)}</p>
    ${tiles}${rbDiaChips()}
    <h3 class="hh">${L('Steel by diameter', 'الحديد حسب القطر')}</h3>${t1}
    ${notes.length ? `<div class="whnote warn">${notes.map(x => `<p style="margin:0 0 4px">${x}</p>`).join('')}</div>` : ''}
    ${t2}
    <h3 class="hh">${L('WIRs', 'طلبات الفحص')}</h3>${noList}${wList}
    <h3 class="hh">${L(`Next 3 weeks: steel to fix and concrete to cast by ${fmtD(W.to)}`, `الأسابيع الثلاثة القادمة: الحديد للتركيب والخرسانة للصب حتى ${fmtD(W.to)}`)}</h3>
    ${list.length ? `<ul class="list whitems">${list.map(row).join('')}</ul>` : `<p class="hint">${L('No steel fixing or pours in the next 3 weeks.', 'لا يوجد تركيب حديد أو صب في الأسابيع الثلاثة القادمة.')}</p>`}
    <p class="hint" style="margin-top:10px">${L(`Steel from the shop drawing model ${esc(RB.source)} (${esc(RB.issue || '')}); concrete from the structural model. Weights are the bar bending schedules' net weights, so cutting waste comes on top. The steel of a work item counts as used in step with its steel fixing % in the plan, one element after another, and its concrete all at once when it is cast; which elements are done on site may differ. WIRs: the register's WIR sheet (${nW}), each tied to the plan activities it approves.${mv ? ` ${mv} elements of the shop drawing model (${rbT(mvKg)} t) are not in this model and are shown on the nearest element.` : ''}`,
      `الحديد من نموذج مخططات التنفيذ ${esc(RB.source)}، والخرسانة من النموذج الإنشائي. الأوزان هي الأوزان الصافية في جداول ثني الحديد، وهدر القص يُضاف عليها. يُحتسب حديد كل بند مستخدماً مع تقدّم نسبة تركيب الحديد في الخطة، عنصراً بعد عنصر، وخرسانته كلها مرة واحدة عند صبها؛ وقد تختلف العناصر المنفّذة فعلاً في الموقع. طلبات الفحص: ورقة WIR في السجل (${nW})، وكل طلب مربوط بأنشطة الخطة التي يعتمدها.${mv ? ` ${mv} عنصراً من نموذج التنفيذ (${rbT(mvKg)} طن) غير موجودة في هذا النموذج وتظهر على أقرب عنصر.` : ''}`)}</p>`;
}
// The card of an element in Rebar tracking: its steel by diameter, its WIR, its concrete and its bar marks.
function renderRbCard(card) {
  const n = S.sel, e = M.els[n], w = WORK[e.w], F = rbFigures(), r = F?.els.get(n), c = ccFigures()?.els.get(n), C = RB.sets, sets = RB.setsOf.get(n) || [];
  const stName = { uok: L('Used, approved by a WIR', 'مستخدم، معتمد بطلب فحص'), uno: L('Used, with no approved WIR on file', 'مستخدم، بلا طلب فحص معتمد في السجل'), next: L(`To fix in the next 3 weeks, by ${fmtD(F.W.to)}`, `للتركيب في الأسابيع الثلاثة القادمة، حتى ${fmtD(F.W.to)}`), later: L('Later', 'لاحقاً') };
  const stC = { uok: '--built', uno: '--rt-no', next: '--next', later: '--rlater' };
  const a = r?.a, kg = x => `${fmtNum(Math.round(x))} ${L('kg', 'كغ')}`;
  const byMark = new Map(), mks = uniq(sets.map(i => String(C.mk[i] ?? '')).filter(Boolean));
  for (const i of sets) { const k = `${C.pt[i]}|${C.d[i]}|${C.sh[i]}`; const o = byMark.get(k) || { d: C.d[i], sh: String(RB.shapes[C.sh[i]] || '').replace(/^SOFiSTiK_RebarShape_/, 'SOFiSTiK ').replace(/^Rebar Shape /, ''), pt: RB.parts[C.pt[i]] || '', n: 0, kg: 0 }; o.n += +C.n[i] || 0; o.kg += +C.kg[i] || 0; byMark.set(k, o); }
  const marks = [...byMark.values()].sort((x, y) => y.d - x.d || y.kg - x.kg);
  const dias = r ? Object.entries(r.m).map(([d, x]) => [+d, x]).sort((x, y) => x[0] - y[0]) : [];
  const done = r ? Math.round(r.used / Math.max(1e-9, r.need) * 100) : 0;
  // the WIRs on this element's steel, and the plan's pour against them
  const byW = new Map(); for (const i of sets) { const x = F.setW.get(i); if (!x) continue; const o = byW.get(x.w) || { x, kg: 0 }; o.kg += C.kg[i]; if (x.ok) o.x = x; byW.set(x.w, o); }
  const cd = w ? castDay(w) : null, ca = w ? linked(w).find(q => q.stage === 'cast') : null;
  const wl = [...byW.values()].map(({ x, kg: k }) => { const w0 = x.w, d0 = parseIso(w0.date);
    return `<p class="note wirl">${wirTag(w0, !x.ok)} <b><bdi>${esc(w0.no)}</bdi></b> ${esc(L(`rev ${w0.rev}`, `مراجعة ${w0.rev}`))}, ${esc(fmtD(d0, true))}: ${esc(x.ok ? wirRes(w0.res) : L('not approved for this steel', 'غير معتمد لهذا الحديد'))} · ${esc(wirWhat(w0))}${x.ok ? ` · ${esc(kg(k))}` : ''}${w0.exc ? `<span class="k">${esc(L(w0.exc, w0.excAr || w0.exc))}</span>` : ''}${x.ok && cd != null && d0 != null && cd < d0 ? `<span class="k bad">${esc(L(`The plan has it cast on ${fmtD(cd)}, before this WIR.`, `الخطة تُظهر صبّه في ${fmtD(cd)}، قبل طلب الفحص هذا.`))}</span>` : ''}</p>`; }).join('');
  const noWir = r && !byW.size && r.used > 0.5 ? `<p class="note wirl">${esc(L(`No WIR on file for this steel${a ? ` (${a.short})` : ''}: it counts as used by the plan.`, `لا يوجد طلب فحص في السجل لهذا الحديد${a ? ` (${a.short})` : ''}: يُحتسب مستخدماً حسب الخطة.`))}</p>` : '';
  const cLine = c ? `<p class="k" style="margin:0 0 6px">${L('Concrete', 'الخرسانة')} <b class="mono">${esc(fmtM3(c.m3))}</b>: ${esc(c.f0 >= 0.999 ? L('cast by the plan', 'مصبوبة حسب الخطة') : c.f3 > c.f0 + 1e-6 ? L(`to cast by ${fmtD(F.W.to)}`, `للصب حتى ${fmtD(F.W.to)}`) : c.f0 > 0.001 ? L(`${Math.round(c.f0 * 100)}% cast`, `${Math.round(c.f0 * 100)}% مصبوبة`) : L('to cast later', 'تُصب لاحقاً'))}${ca ? ` · ${esc(ca.short)} ${esc(fmtRange(ca.start, ca.finish))}` : ''}</p>` : '';
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${w ? `${esc(pLong(PKG[w.pkg]))} · ${esc(wName(w))}` : esc(e.c || '')}</h3>
    <div class="k"><bdi>${esc(e.t || '')}</bdi>${e.l ? ` · ${L('level', 'المنسوب')} ${esc(e.l)}` : ''}${mks.length === 1 ? ` · ${L('mark', 'العلامة')} <bdi>${esc(mks[0])}</bdi>` : ''}</div>
    ${r ? `<div class="st"><i style="background:var(${stC[r.st]})"></i>${esc(stName[r.st])}${done > 0 && done < 100 ? ` <span class="k" style="font-weight:500">· ${done}% ${L('used', 'مستخدم')}</span>` : ''}</div>` : c ? `<div class="st"><i style="background:var(${stC[c.st]})"></i>${esc(L('No steel for this element in the 3D rebar model', 'لا يوجد حديد لهذا العنصر في نموذج الحديد ثلاثي الأبعاد'))}</div>` : ''}
    ${r ? `<div class="cfig whc">${[[L('Steel', 'الحديد'), kg(r.need), cnt(sets.length, 'set')], [L('Used', 'المستخدم'), kg(r.used), r.used > 0.5 ? (r.ok >= r.used - 0.5 ? L('WIR approved', 'معتمد بطلب فحص') : r.ok > 0.5 ? L(`${kg(r.ok)} WIR approved`, `${kg(r.ok)} معتمد`) : L('no approved WIR', 'بلا طلب فحص معتمد')) : ''], [L('Next 3 weeks', '3 أسابيع'), kg(r.next), '']].map(([k, v, s]) => `<div><span class="kl">${k}</span><b class="mono">${esc(v)}</b>${s ? `<span class="k">${esc(s)}</span>` : ''}</div>`).join('')}</div>
      <p class="note">${dias.map(([d, x]) => `<span class="mono">${d}</span> ${L('mm', 'مم')} <b class="mono">${esc(kg(x))}</b>`).join(' · ')}</p>
      ${wl || noWir}${cLine}
      ${a ? `<p class="k" style="margin:0 0 6px">${L('Steel fixing:', 'تركيب الحديد:')} ${esc(a.short)} ${esc(aName(a))}, ${esc(fmtRange(a.start, a.finish))}, ${L('actual', 'الفعلي')} ${esc(pct(a.act))}</p>` : `<p class="k">${L('No steel fixing activity in the plan for this element.', 'لا يوجد نشاط تركيب حديد في الخطة لهذا العنصر.')}</p>`}
      <h4>${L('Bars, by shop drawing partition and shape', 'الأسياخ حسب جزء المخطط والشكل')}</h4>
      <table class="acts rbm"><thead><tr><th>${L('Partition · shape', 'الجزء · الشكل')}</th><th class="r">${L('Bar', 'السيخ')}</th><th class="r">${L('No.', 'العدد')}</th><th class="r">${L('kg', 'كغ')}</th></tr></thead><tbody>${marks.slice(0, 40).map(o => `<tr><td><bdi>${esc(o.pt || '—')}</bdi><span class="id">${esc(o.sh ? L(`shape ${o.sh}`, `الشكل ${o.sh}`) : '')}</span></td><td class="r mono">${o.d}</td><td class="r mono">${esc((+o.n).toLocaleString('en-GB'))}</td><td class="r mono">${esc((Math.round(o.kg)).toLocaleString('en-GB'))}</td></tr>`).join('')}</tbody></table>
      ${marks.length > 40 ? `<p class="hint">${L(`and ${marks.length - 40} more lines`, `و${marks.length - 40} سطراً آخر`)}</p>` : ''}`
    : `${cLine}<p class="note">${L('No steel for this element in the 3D rebar model.', 'لا يوجد حديد لهذا العنصر في نموذج الحديد ثلاثي الأبعاد.')}</p>`}
    <div class="row">${w ? `<button type="button" data-isolate="${esc(w.key)}">${L('Show this work item', 'إظهار هذا البند')}</button>` : ''}${S.focus ? `<button type="button" data-clear>${L('Show everything', 'إظهار الكل')}</button>` : ''}</div>`;
  card.classList.add('on'); $('#stage').classList.add('carded');
}

/* ---------- Site warehouse (v17, 16 Dec 2026; named Site warehouse in v18) ----------
   Nabhani, 16 Dec 2026: "a virtual warehouse where we can see all the items and materials that were supplied to the
   project", with what has been used, what is left and what was damaged. warehouse.json is made from the Excel register
   in the Virtual warehouse folder (build_warehouse.py): items, purchase orders and movements (delivered, used, damaged,
   returned, stock count, still to deliver). The view is a site store beside the building, one stack per item and each
   unit (a bundle, a roll, a carton) drawn in its state. With no warehouse.json beside the page the view is not offered. */
const WH_FILE = './warehouse.json', WH_DRAFT_KEY = 'fur4d.wh.drafts';
let WH = null, WHF = null, WH_DRAFTS = [], whYard = null;
const storeOn = () => S.mode === 'store' && !!WH;
const WH_FORM_TYPES = ['delivered', 'used', 'damaged', 'returned', 'count'];
const WH_XL = { delivered: 'Delivered', used: 'Used', damaged: 'Damaged', returned: 'Returned', count: 'Stock count', balance: 'Still to deliver' }; // the register's words
const whTypeName = t => ({ delivered: L('Delivered', 'استلام'), used: L('Used', 'استخدام'), damaged: L('Damaged', 'تالف'), returned: L('Returned to the supplier', 'مرتجع للمورد'),
  count: L('Stock count', 'جرد'), balance: L('Still to deliver, from procurement', 'المتبقي للتوريد، من المشتريات') }[t] || t);
const whStateName = (k, short) => ({
  site: short ? L('On site', 'في الموقع') : L('On site: counted', 'في الموقع: مجرود'),
  dlv: short ? L('Delivered', 'مستلم') : L('Delivered, not counted: in the store or built in', 'مستلم ولم يُجرد: في المستودع أو استُخدم'),
  dmg: L('Damaged', 'تالف'),
  due: short ? L('Still to come', 'متبقٍ للتوريد') : L('Still to come on the order', 'متبقٍ للتوريد على أمر الشراء'),
  res: short ? L('For the next 3 weeks', 'للأسابيع الثلاثة القادمة') : L("On site: steel the next 3 weeks' work needs, by the plan", 'في الموقع: حديد تحتاجه أعمال الأسابيع الثلاثة القادمة حسب الخطة'),
  need: short ? L(`Needed by ${fmtD(windows().three.to)}`, `مطلوب حتى ${fmtD(windows().three.to)}`) : L(`Still to come and needed by ${fmtD(windows().three.to)}: not on site yet`, `متبقٍ للتوريد ومطلوب حتى ${fmtD(windows().three.to)}: ليس في الموقع بعد`),
  unk: short ? L('No delivery note yet', 'بلا إشعار تسليم') : L('Ordered, no delivery note yet', 'مطلوب، ولا يوجد إشعار تسليم بعد'),
  used: L('Used', 'مستخدم'),
  ord: short ? L('To order', 'للطلب') : L('To order: the rest of the building needs it, and it is neither on site nor on the orders', 'للطلب: يحتاجه باقي المبنى، وليس في الموقع ولا في أوامر الشراء'),
  uok: short ? L('Used · WIR approved', 'مستخدم · WIR معتمد') : L('Used, in the building: steel approved by a WIR', 'مستخدم في المبنى: حديد معتمد بطلب فحص'),
  uno: short ? L('Used · no approved WIR', 'مستخدم · بلا WIR معتمد') : L('Used, in the building: steel fixed by the plan with no approved WIR', 'مستخدم في المبنى: حديد مركّب حسب الخطة بلا طلب فحص معتمد'),
}[k]);
const WH_HEX = { rebar: '#9b5532', roll: '#d4b02a', strip: '#3d7fd6', pipe: '#8fa3b8', carton: '#c49a63', board: '#e4e0d4', dpipe: '#9aa3ab', rod: '#b8733f', coil: '#b8733f', bin: '#6f8291' };
const WH_RED = '#d64545', WH_BLUE = '#2f6fdc', WH_PURPLE = '#7d3c98';
// v19: the layers of the Site warehouse key, switched on and off as in Coordination, and the layer of each unit's state
const WH_LAYS = ['site', 'used', 'due', 'ord'];
const WH_LAY = { res: 'site', site: 'site', dlv: 'site', dmg: 'site', need: 'due', due: 'due', unk: 'due', ord: 'ord' };
const WH_MEP = ['dpipe', 'bin', 'coil', 'rod']; // drainage and earthing (v18): a rack, shelves of bins and pallets beside the steel yard
const whHex = it => it.shape === 'bin' ? (/orange/i.test(it.name) ? '#e07a2e' : /white/i.test(it.name) ? '#e9e9e4' : /gr[ae]y/i.test(it.name) ? '#9aa3ab' : WH_HEX.bin)
  : it.shape === 'coil' && /yellow/i.test(it.name) ? '#9bbf3b' : WH_HEX[it.shape] || WH_HEX.carton;
const whName = it => L(it.name, it.ar || it.name);
const whShort = it => L(it.short || String(it.name).replace(/\s*\(.*?\)/g, '').split(',')[0], it.shortAr || String(it.ar || it.name).replace(/\s*\(.*?\)/g, '').split('،')[0]);
const whGroupName = k => { const g = WH.groups.find(x => x.k === k); return g ? L(g.name, g.ar || g.name) : k; };
const WH_UNIT = { t: ['t', 't', 'طن'], roll: ['roll', 'rolls', 'لفة'], pcs: ['pc', 'pcs', 'قطعة'], ea: ['no.', 'no.', 'عدد'], m: ['m', 'm', 'م'], m2: ['m²', 'm²', 'م²'], m3: ['m³', 'm³', 'م³'], bag: ['bag', 'bags', 'كيس'], kg: ['kg', 'kg', 'كغ'] };
const WH_PACK = { bundle: ['bundle', 'bundles', 'حزمة'], roll: ['roll', 'rolls', 'لفة'], bag: ['bag', 'bags', 'كيس'], carton: ['carton', 'cartons', 'كرتون'], box: ['box', 'boxes', 'علبة'], board: ['board', 'boards', 'لوحة'], pallet: ['pallet', 'pallets', 'طبلية'] };
function whNum(q, unit) {
  if (q == null || !isFinite(q)) return '—';
  const d = unit === 't' ? (Math.abs(q) < 10 ? 2 : 1) : (Math.abs(q - Math.round(q)) < 1e-6 ? 0 : 2);
  return (+q).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
}
const whUnitWord = (u, q) => { const w = WH_UNIT[u]; return !w ? (u || '') : AR() ? w[2] : (Math.abs(q - 1) < 1e-9 ? w[0] : w[1]); };
const whQ = (q, it) => `${whNum(q, it.unit)} ${whUnitWord(it.unit, q)}`.trim();
const whQs = (q, it) => `${(+q).toLocaleString('en-GB', { maximumFractionDigits: 3 })} ${whUnitWord(it.unit, q)}`.trim(); // a pack size: no trailing zeros
const whPack = (it, n) => { const w = WH_PACK[it.pack]; return !w ? (it.pack || '') : AR() ? w[2] : (n === 1 ? w[0] : w[1]); };
const diaOf = it => +(/RB0?(\d+)/.exec(it.k)?.[1] || /(\d+)\s*mm/.exec(it.name)?.[1] || 12);
const barLen = it => +(/(\d+(?:\.\d+)?)\s*m bars/.exec(it.name)?.[1] || 12);

async function loadWarehouse() {
  try {
    const r = await fetchWithTimeout(WH_FILE, 8000);
    if (!r.ok) return null;
    const j = await r.json();
    return j && Array.isArray(j.items) && Array.isArray(j.orders) && Array.isArray(j.moves) && j.items.length ? j : null;
  } catch (e) { return null; }
}
function loadWhDrafts() { try { const a = JSON.parse(localStorage.getItem(WH_DRAFT_KEY) || '[]'); return Array.isArray(a) ? a.filter(d => d && d.item && d.type) : []; } catch (e) { return []; } }
function saveWhDrafts() { try { localStorage.setItem(WH_DRAFT_KEY, JSON.stringify(WH_DRAFTS)); } catch (e) { /* storage blocked */ } }

/* Each item's figures, the same way as the register's Stock sheet: ordered from the purchase orders; delivered from the
   delivery notes less returns, or from procurement's "still to deliver" balance when that says more; on site from the
   last stock count and what came and went after it. After a count, what was delivered and is neither on site nor
   damaged has been used, so the site does not have to record every use. Lines typed into this page count too. */
function whFigures() {
  const F = new Map();
  for (const it of WH.items) F.set(it.k, { it, ordered: 0, amount: 0, orders: [], ms: [] });
  for (const o of WH.orders) { const f = F.get(o.item); if (!f) continue; f.ordered += +o.qty || 0; f.amount += +o.amount || 0; f.orders.push(o); }
  for (const m of WH.moves) { const f = F.get(m.item); if (f) f.ms.push(m); }
  WH_DRAFTS.forEach((d, i) => { const f = F.get(d.item); if (f) f.ms.push({ ...d, draft: i }); });
  for (const f of F.values()) {
    const ms = f.ms.map(m => ({ ...m, t: parseIso(m.date) })).filter(m => m.t != null).sort((a, b) => a.t - b.t || (a.draft ?? -1) - (b.draft ?? -1));
    const tot = (type, after = -Infinity) => sum(ms.filter(m => m.type === type && m.t > after), m => +m.qty || 0);
    const latest = type => { const xs = ms.filter(m => m.type === type); if (!xs.length) return null; const t = xs[xs.length - 1].t; return { t, q: sum(xs.filter(m => m.t === t), m => +m.qty || 0) }; };
    let delivered = tot('delivered') - tot('returned'), src = delivered > 0 ? 'notes' : null, toCome = null;
    const bal = latest('balance');
    if (bal) { // procurement's balance is taken as at the start of its day: deliveries that day come on top of it
      const after = tot('delivered', bal.t - 1) - tot('returned', bal.t - 1);
      toCome = Math.max(0, bal.q - after);
      const implied = Math.max(0, f.ordered - bal.q) + after;
      if (implied > delivered + 1e-9) { delivered = implied; src = 'balance'; }
    }
    const usedRec = tot('used'), damaged = tot('damaged'), count = latest('count');
    const onSite = count ? Math.max(0, count.q + tot('delivered', count.t) - tot('returned', count.t) - tot('used', count.t) - tot('damaged', count.t)) : null;
    // v18: for steel, what the plan has fixed (the 3D rebar model) has been used, until a stock count says otherwise.
    // v19: and what a WIR approved; usedOk is the part approved by a WIR, the rest the plan has fixed with no approved WIR.
    const plan = f.it.shape === 'rebar' && f.it.unit === 't' ? rbDia(diaOf(f.it)) : null;
    const used = count ? Math.max(usedRec, delivered - damaged - onSite) : Math.max(usedRec, plan ? plan.used : 0);
    const notRec = bal || !f.orders.length ? 0 : Math.max(0, f.ordered - delivered);
    const yard = count ? onSite : delivered - used - damaged; // below zero when more is used than was delivered
    const inStore = Math.max(0, yard), next = plan ? plan.next : 0, later = plan ? plan.later : 0, need = Math.max(0, next - inStore), tc = toCome || 0;
    Object.assign(f, { ms, delivered, src, toCome, bal, used, usedRec, damaged, count, onSite, notRec, inStore, plan, yard, next, later,
      usedOk: plan ? Math.min(used, plan.ok) : 0, res: Math.min(inStore, next), need,
      // v19, to order: the steel the rest of the building takes that is neither on site nor still to come on the orders
      ord: plan ? Math.max(0, next + later - inStore - tc) : 0, ordNow: plan ? Math.max(0, need - tc) : 0,
      usedSrc: count ? 'count' : plan && plan.used > usedRec + 1e-9 ? 'plan' : 'rec',
      nDraft: ms.filter(m => m.draft != null).length, nNotes: ms.filter(m => m.type === 'delivered' && m.draft == null).length });
  }
  return F;
}
// The units to draw, in order: steel the next 3 weeks need, counted on site, delivered and not counted, damaged, needed
// by the end of the 3 weeks (still to come), the rest still to come, no delivery note, and to order (v19). Used units are not in the store
// any more. Largest remainder, so the units add up, with one unit at least for each state.
function whUnits(f) {
  const pack = +f.it.packQty > 0 ? +f.it.packQty : 1, res = f.res || 0, toCome = f.toCome || 0, need = Math.min(toCome, f.need || 0);
  const parts = [['res', res], ['site', f.count ? f.inStore - res : 0], ['dlv', f.count ? 0 : f.inStore - res], ['dmg', f.damaged], ['need', need], ['due', toCome - need], ['unk', f.notRec], ['ord', f.ord || 0]].filter(p => p[1] > 1e-9);
  if (!parts.length) return [];
  const raw = parts.map(p => p[1] / pack), N = Math.max(parts.length, Math.ceil(sum(raw, x => x) - 1e-6));
  const n = raw.map(x => Math.floor(x + 1e-9)); let left = N - sum(n, x => x);
  const order = raw.map((x, i) => [x - Math.floor(x + 1e-9), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k++, left--) n[order[k % order.length][1]]++;
  for (let i = 0; i < n.length; i++) if (!n[i]) { const j = n.indexOf(Math.max(...n)); if (n[j] > 1) { n[j]--; n[i]++; } }
  return parts.flatMap((p, i) => Array(n[i]).fill(p[0]));
}
const whCap = (f, units) => Math.max(Math.ceil(f.ordered / (+f.it.packQty > 0 ? +f.it.packQty : 1) - 1e-6), units.length, 1);
function whStatus(f, short) { // one short line for a list, or shorter for a label on the store
  const it = f.it;
  const ord = f.ord > 0.005 && !short ? L(` · ${whQ(f.ord, it)} to order`, ` · ${whQ(f.ord, it)} للطلب`) : '';
  if (f.plan && !f.count) return (f.yard < -0.005 ? L(`${whQ(-f.yard, it)} more used than delivered`, `المستخدم يزيد ${whQ(-f.yard, it)} عن المستلم`)
    : L(`≈${whQ(f.inStore, it)} on site${f.need > 0.005 && !short ? ` · ${whQ(f.need, it)} more needed by ${fmtD(windows().three.to)}` : ''}`, `≈${whQ(f.inStore, it)} في الموقع${f.need > 0.005 && !short ? ` · يلزم ${whQ(f.need, it)} إضافية حتى ${fmtD(windows().three.to)}` : ''}`)) + ord;
  if (!f.orders.length && !f.count) return f.delivered > 1e-9 ? L(`${whQ(f.delivered, it)} delivered`, `${whQ(f.delivered, it)} مستلم`) : L('nothing recorded yet', 'لم يُسجل شيء بعد');
  if (f.count) return L(`${whQ(f.onSite, it)} on site`, `${whQ(f.onSite, it)} في الموقع`);
  if (f.delivered > 1e-9 && f.toCome > 1e-9) return L(`${whQ(f.toCome, it)} still to come`, `${whQ(f.toCome, it)} متبقٍ للتوريد`);
  if (f.delivered > 1e-9) return f.delivered >= f.ordered - 1e-6 ? L('all delivered', 'استُلم بالكامل') : L(`${whQ(f.delivered, it)} delivered`, `${whQ(f.delivered, it)} مستلم`);
  if (f.toCome > 1e-9) return L('still to come', 'متبقٍ للتوريد');
  return L('no delivery note yet', 'بلا إشعار تسليم بعد');
}
function whRefresh() { RBF = null; CCF = null; WHF = whFigures(); if (whYard) whYard.dirty = true; }
// Where an item goes in the building: steel and cast-in conduits in the reinforced concrete, waterstops in the joints
// of the raft, the basement walls and the water tank.
function whLinkKeys(it) {
  if (!it) return null;
  const rc = w => w.els.length && w.m3 > 0 && !w.wp && !/\/(PCC|BLKF|BLKW|BLK)$/.test(w.key);
  if (it.link === 'concrete') return new Set(Object.values(WORK).filter(rc).map(w => w.key));
  if (it.link === 'castin') return new Set(Object.values(WORK).filter(w => rc(w) && /\/(SLAB|HRD|COL|WALL|SWALL|SOG|WTS|WTW|RSLB|UB|BEAM)$/.test(w.key)).map(w => w.key));
  if (it.link === 'joints') return new Set(['SB/FND', 'SB/SWALL', 'SB/WTF', 'SB/WTW'].filter(k => WORK[k]?.els.length));
  return null;
}

/* ---------- The site store in 3D ---------- */
const WH_CONT = { L: 6.06, W: 2.44, H: 2.59 }; // a 20 ft container
const whMats = new Map();
function whMat(hex, st) {
  const key = hex + ':' + st; let m = whMats.get(key); if (m) return m;
  m = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
  if (st === 'dlv') { m.transparent = true; m.opacity = 0.42; m.depthWrite = false; }
  if (st === 'glass') { m.transparent = true; m.opacity = 0.2; m.depthWrite = false; }
  if (st === 'faint') { m.transparent = true; m.opacity = 0.16; m.depthWrite = false; }
  whMats.set(key, m); return m;
}
let whLines = null;
function whLineMats() {
  if (whLines) return whLines;
  whLines = {
    due: new THREE.LineDashedMaterial({ color: 0x1b1d1f, dashSize: 0.14, gapSize: 0.09 }),
    need: new THREE.LineDashedMaterial({ color: 0xd64545, dashSize: 0.14, gapSize: 0.09 }),
    unk: new THREE.LineDashedMaterial({ color: 0x8a9096, dashSize: 0.08, gapSize: 0.1, transparent: true, opacity: 0.9 }),
    ord: new THREE.LineDashedMaterial({ color: 0x7d3c98, dashSize: 0.14, gapSize: 0.09 }),
    edge: new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.3 }),
    paint: new THREE.LineBasicMaterial({ color: 0xe3b23c }),
    sel: new THREE.LineBasicMaterial({ color: 0x2f6fdc, depthTest: false, transparent: true }),
  };
  return whLines;
}
function whTheme() {
  if (!whYard) return;
  const dk = three.dark, ln = whLineMats();
  ln.due.color.set(dk ? 0xe8ebed : 0x1b1d1f); ln.unk.color.set(dk ? 0x6f7880 : 0x9aa0a6); ln.ord.color.set(dk ? 0xc39bd3 : 0x7d3c98);
  ln.edge.color.set(dk ? 0xe8ebed : 0x1b1d1f); ln.edge.opacity = dk ? 0.18 : 0.3;
  ln.sel.color.set(dk ? 0x84b9f3 : 0x2f6fdc);
  whYard.pad.material.color.set(dk ? 0x232323 : 0xdedcd6);
}
const whGeoCache = new Map();
function whGeo(key, make) { let g = whGeoCache.get(key); if (!g) { g = make(); whGeoCache.set(key, g); } return g; }
function whMerge(gs) { // merge cylinders into one geometry (a bundle of bars)
  const ps = [], ns = [];
  for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; ps.push(g.getAttribute('position').array); ns.push(g.getAttribute('normal').array); if (g !== g0) g.dispose(); g0.dispose(); }
  const cat = arrs => { const out = new Float32Array(sum(arrs, a => a.length)); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; };
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(cat(ps), 3)); m.setAttribute('normal', new THREE.BufferAttribute(cat(ns), 3)); return m;
}
const whBox = (x, y, z) => whGeo(`box${x}|${y}|${z}`, () => { const g = new THREE.BoxGeometry(x, y, z); g.translate(0, y / 2, 0); return g; }); // standing on y = 0
const whCyl = (r, h, s = 24) => whGeo(`cyl${r}|${h}|${s}`, () => { const g = new THREE.CylinderGeometry(r, r, h, s); g.translate(0, h / 2, 0); return g; });
const whPipe = (r, len) => whGeo(`pipe${r}|${len}`, () => { const g = new THREE.CylinderGeometry(r, r, len, 12, 1); g.rotateZ(Math.PI / 2); g.translate(0, r, 0); return g; }); // lying along X on y = 0
const whTorus = (R, t) => whGeo(`tor${R}|${t}`, () => { const g = new THREE.TorusGeometry(R, t, 8, 28); g.rotateX(Math.PI / 2); g.translate(0, t, 0); return g; }); // a coil lying flat
const whEdges = g => whGeo('edge' + g.uuid, () => new THREE.EdgesGeometry(g, 25));
function whBundle(len, r) { // seven bars, hexagonal, along X, standing on y = 0
  return whGeo(`bdl${len}|${r}`, () => {
    const s = Math.sqrt(3) * r, pts = [[0, 0], [2 * r, 0], [-2 * r, 0], [r, s], [-r, s], [r, -s], [-r, -s]];
    return whMerge(pts.map(([z, y]) => { const c = new THREE.CylinderGeometry(r * 0.94, r * 0.94, len, 8, 1); c.rotateZ(Math.PI / 2); c.translate(0, y + s + r, z); return c; }));
  });
}
function whBuildYard() {
  if (!three || !WH || !M) return;
  if (whYard) { three.scene.remove(whYard.g); whYard.sel.geometry.dispose(); whYard.pad.material.dispose(); }
  if (!WHF) WHF = whFigures();
  const g = new THREE.Group(), pick = new THREE.Group(), anchors = [], boxes = new Map(), ln = whLineMats();
  const b = M.box, y0 = levelElev('STREET LEVEL') ?? -0.5;
  const x0 = b.maxX + 2.4; // the store runs along the building's long side, seen from beyond it
  const grow = (k, x, y, z, geo) => { geo.computeBoundingBox(); const bb = geo.boundingBox.clone().translate(new THREE.Vector3(x, y, z)); const cur = boxes.get(k); boxes.set(k, cur ? cur.union(bb) : bb); };
  const put = (geo, mat, x, y, z, k, edges) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m);
    if (edges) { const e = new THREE.LineSegments(whEdges(geo), ln.edge); e.position.set(x, y, z); g.add(e); m.userData.edge = e; }
    if (k) { const p = new THREE.Mesh(geo, mat); p.position.set(x, y, z); p.userData.k = k; pick.add(p); grow(k, x, y, z, geo); }
    return m;
  };
  const units = [], lays = new Map(); // v19: each unit's objects and layer, to switch the layers on and off
  const unit = (k, st, geo, env, hex, x, y, z, edges) => { // one bundle, roll or carton in its state
    const objs = [];
    if (st === 'due' || st === 'unk' || st === 'need' || st === 'ord') { // not in the store: an outline; with no delivery note, a faint fill as well (it may be on site); needed soon: red; to order: purple
      if (st !== 'due') { const m = new THREE.Mesh(geo, whMat(st === 'need' ? WH_RED : st === 'ord' ? WH_PURPLE : hex, 'faint')); m.position.set(x, y, z); g.add(m); objs.push(m); }
      const l = new THREE.LineSegments(whEdges(env), ln[st]); l.position.set(x, y, z); l.computeLineDistances(); g.add(l); objs.push(l);
    }
    else { const m = put(geo, whMat(st === 'dmg' ? WH_RED : st === 'res' ? WH_BLUE : hex, st === 'dlv' ? 'dlv' : 'site'), x, y, z, null, edges && st !== 'dlv'); objs.push(m); if (m.userData.edge) objs.push(m.userData.edge); }
    const p = new THREE.Mesh(env, whMat('#000000', 'site')); p.position.set(x, y, z); p.userData.k = k; pick.add(p); grow(k, x, y, z, env);
    const lay = WH_LAY[st] || 'site'; units.push({ lay, objs, pick: p }); let ls = lays.get(k); if (!ls) lays.set(k, ls = new Set()); ls.add(lay);
  };
  const label = (k, x, y, z, pri, group) => anchors.push({ k, p: new THREE.Vector3(x, y, z), pri, group });
  const items = WH.items.filter(it => WHF.get(it.k)), wood = whMat('#8a6a45', 'site'), grp = new Map(); let cont = null;
  const inBox = items.filter(it => !['rebar', 'roll', 'strip', 'board', ...WH_MEP].includes(it.shape));
  const rolls = items.filter(x => x.shape === 'roll' || x.shape === 'strip'), steel = items.filter(x => x.shape === 'rebar').sort((a, c) => diaOf(a) - diaOf(c));
  // the steel rows first, to know how long the store is: bars along X, rows side by side along Z
  const rows = steel.map(it => {
    const f = WHF.get(it.k), us = whUnits(f), cap = whCap(f, us), r = 0.045 + diaOf(it) * 0.0019, len = barLen(it), w = 6 * r, h = (2 * Math.sqrt(3) + 2) * r, cols = Math.ceil(cap / 3);
    return { it, f, us, cap, r, len, w, h, cols, rowW: cols * (w + 0.05) - 0.05 };
  });
  const steelW = sum(rows, o => o.rowW + 1.05) - (rows.length ? 1.05 : 0);
  const C = WH_CONT, backD = inBox.length ? C.W : rolls.length ? 1.3 : 0; // the back strip, along the building: the container and the pallets
  const zMid = (b.minZ + b.maxZ) / 2, zLen = Math.max(steelW, inBox.length ? C.L + 0.8 : 0) + 1.2;
  const z0 = zMid - zLen / 2; // the low-Z end of the store
  // 1. at the back, along the building: the store container (open towards the steel), then the waterproofing pallets
  let bz = z0 + 0.6;
  if (inBox.length) {
    const cm = whMat('#50677a', 'site'), gk = 'g:' + (uniq(inBox.map(it => it.g)).length === 1 ? inBox[0].g : 'store'), cx0 = x0 + 0.4, cz0 = bz, L = C.L, D = C.W;
    put(whBox(D, 0.1, L), cm, cx0 + D / 2, y0, cz0 + L / 2, null, true);
    put(whBox(0.06, C.H, L), cm, cx0 + 0.03, y0, cz0 + L / 2, gk, true);
    put(whBox(D, C.H, 0.06), cm, cx0 + D / 2, y0, cz0 + 0.03, gk, true);
    put(whBox(D, C.H, 0.06), cm, cx0 + D / 2, y0, cz0 + L - 0.03, gk, true);
    put(whBox(D, 0.06, L), whMat('#50677a', 'glass'), cx0 + D / 2, y0 + C.H - 0.06, cz0 + L / 2, null, true);
    const shelf = whMat('#8c959c', 'site'), sd = 0.6, levels = [0.82, 1.56];
    for (const h of levels) put(whBox(sd, 0.04, L - 0.3), shelf, cx0 + 0.06 + sd / 2, y0 + h, cz0 + L / 2, null, true);
    for (const z of [0.2, L / 2, L - 0.2]) for (const x of [0.08, sd]) put(whBox(0.05, levels[1] + 0.04, 0.05), shelf, cx0 + 0.06 + x, y0 + 0.1, cz0 + z, null, false);
    label(gk, cx0 + D / 2, y0 + C.H + 0.15, cz0 + L / 2, 2, true); grp.set(gk, inBox.map(it => it.k)); cont = gk;
    // conduit bundles: 3 m long, along Z on the floor in front of the shelves
    let fx = cx0 + 0.06 + sd + 0.2;
    for (const it of inBox.filter(x => x.shape === 'pipe')) {
      const f = WHF.get(it.k), us = whUnits(f), cap = whCap(f, us), r = 0.035, len = 3, w = 6 * r + 0.03, h = (2 * Math.sqrt(3) + 2) * r, cols = Math.ceil(cap / 2);
      const geo = whGeo(`bdlz${len}|${r}`, () => whBundle(len, r).clone().rotateY(Math.PI / 2)), env = whBox(6 * r, h, len);
      us.forEach((st, i) => unit(it.k, st, geo, env, whHex(it), fx + (i % cols) * w + w / 2, y0 + 0.1 + Math.floor(i / cols) * (h + 0.01), cz0 + 0.25 + len / 2, false));
      label(it.k, fx + cols * w / 2, y0 + 0.1 + 2 * h + 0.25, cz0 + 0.25 + len / 2, 0);
      fx += cols * w + 0.15;
    }
    // cartons, bags and boxes on the shelves, one item after another
    const cw = 0.42, ch = 0.3, cd = 0.36, slots = []; for (const h of levels) for (let z = 0.3; z + cw <= L - 0.3; z += cw + 0.04) slots.push([z, h]);
    let s = 0; const perShelf = slots.filter(q => q[1] === levels[0]).length;
    for (const it of inBox.filter(x => x.shape !== 'pipe')) {
      const f = WHF.get(it.k), us = whUnits(f), cap = whCap(f, us), geo = whBox(cd, ch, cw);
      if (s < slots.length && cap <= perShelf && (s % perShelf) + cap > perShelf) s = Math.min(slots.length, Math.ceil(s / perShelf) * perShelf);
      const first = s;
      for (let i = 0; i < cap; i++) { const [z, h] = slots[Math.min(s, slots.length - 1)] || [0.3, levels[0]]; if (i < us.length) unit(it.k, us[i], geo, geo, whHex(it), cx0 + 0.06 + sd / 2, y0 + h + 0.04 + (s >= slots.length ? (s - slots.length + 1) * ch : 0), cz0 + z + cw / 2, true); s++; }
      const [za, ha] = slots[Math.min(first, slots.length - 1)], [zb] = slots[Math.min(s - 1, slots.length - 1)];
      label(it.k, cx0 + 0.06 + sd, y0 + ha + 0.04 + ch + 0.08, cz0 + (za + zb + cw) / 2, 0);
      if (s < slots.length && slots[s][1] === slots[s - 1]?.[1]) s++; // a gap between items on the same shelf
    }
    bz = cz0 + L + 0.8;
  }
  for (const it of rolls) { // rolls stacked on pallets
    const f = WHF.get(it.k), us = whUnits(f), cap = whCap(f, us), small = it.shape === 'strip';
    const R = small ? 0.19 : 0.42, H = small ? 0.12 : 0.26, per = small ? 6 : 5, k1 = small ? 2 : 1, onPal = k1 * k1, pal = 1.2;
    const cols = Math.ceil(cap / per), nPal = Math.ceil(cols / onPal), geo = whCyl(R, H), env = whCyl(R, H, 16), px = x0 + 0.4 + (backD - pal) / 2;
    for (let p = 0; p < nPal; p++) put(whBox(pal, 0.14, pal), wood, px + pal / 2, y0, bz + p * (pal + 0.3) + pal / 2, null, true);
    us.forEach((st, i) => {
      const c = Math.floor(i / per), lev = i % per, p = Math.floor(c / onPal), q = c % onPal;
      const x = px + (k1 === 1 ? pal / 2 : 0.3 + Math.floor(q / 2) * 0.6), z = bz + p * (pal + 0.3) + (k1 === 1 ? pal / 2 : 0.3 + (q % 2) * 0.6);
      unit(it.k, st, geo, env, whHex(it), x, y0 + 0.14 + lev * (H + 0.01), z, false);
    });
    label(it.k, px + pal / 2, y0 + 0.14 + Math.min(per, cap) * (H + 0.01) + 0.25, bz + (nPal * (pal + 0.3) - 0.3) / 2, 1);
    bz += nPal * (pal + 0.3) + 0.8;
  }
  // 2. the steel yard: one row per diameter on three timber sleepers, bundles side by side and up to 3 high
  const sx0 = x0 + 0.4 + (backD ? backD + 1.4 : 0);
  let z = zMid - steelW / 2, steelEnd = sx0;
  for (const o of [...rows].reverse()) { // seen from beyond the store the small bars come first, on the left
    const { it, us, cap, len, w, h, cols, rowW } = o, geo = whBundle(len, o.r), env = whBox(len, h, w), xs = sx0 + (12 - len) / 2;
    for (const sx of [0.7, len / 2, len - 0.7]) put(whBox(0.14, 0.12, rowW + 0.3), wood, xs + sx, y0, z + rowW / 2, null, true);
    us.forEach((st, i) => unit(it.k, st, geo, env, whHex(it), xs + len / 2, y0 + 0.12 + Math.floor(i / cols) * (h + 0.015), z + (i % cols) * (w + 0.05) + w / 2, false));
    label(it.k, xs + len * (rows.indexOf(o) % 2 ? 0.38 : 0.78), y0 + 0.12 + Math.min(3, Math.ceil(cap / cols)) * (h + 0.015) + 0.2, z + rowW / 2, 1);
    steelEnd = Math.max(steelEnd, xs + len); z += rowW + 1.05;
  }

  // 2b. drainage and earthing (v18), on the low side of the steel yard: pipes and rods on a rack, fittings and small
  // items in bins on shelves (one bin an item), cable and copper on pallets
  const mep = items.filter(it => WH_MEP.includes(it.shape)); let zMlow = Infinity;
  if (mep.length) {
    const zTop = zMid - (rows.length ? steelW / 2 + 1.2 : 0), gOf = it => 'g:' + it.g;
    for (const it of mep) { const k = gOf(it); if (!grp.has(k)) grp.set(k, []); grp.get(k).push(it.k); }
    const unitG = (it, st, geo, env, hex, x, y, z, edges) => { unit(it.k, st, geo, env, hex, x, y, z, edges); grow(gOf(it), x, y, z, env); };
    const odOf = it => +(/(\d+)\s*mm/.exec(it.name)?.[1] || 50) / 1000, lenOf = it => Math.min(6, +(/(\d+(?:\.\d+)?)\s*m\b/.exec(it.name)?.[1] || 6));
    const stacks = mep.filter(it => it.shape === 'dpipe' || it.shape === 'rod').sort((a, c) => lenOf(c) - lenOf(a) || odOf(c) - odOf(a)).map(it => {
      const f = WHF.get(it.k), us = whUnits(f), cap = whCap(f, us), d = odOf(it), lay = cap <= 3 ? 1 : cap <= 12 ? 2 : 3, cols = Math.ceil(cap / lay);
      return { it, us, d, len: lenOf(it), lay, cols, w: cols * (d + 0.012) };
    });
    const xs = sx0 + 0.3, rackW = sum(stacks, o => o.w + 0.25) - (stacks.length ? 0.25 : 0); let pz = zTop;
    if (stacks.length) for (const bx of [0.5, 2.75, 5.5]) put(whBox(0.12, 0.12, rackW + 0.3), wood, xs + bx, y0, zTop - rackW / 2, null, true);
    for (const o of stacks) {
      const { it, us, d, len, cols } = o, geo = whPipe(d / 2, len), env = whBox(len, d, d);
      us.forEach((st, i) => unitG(it, st, geo, env, whHex(it), xs + len / 2, y0 + 0.12 + Math.floor(i / cols) * d, pz - (i % cols) * (d + 0.012) - d / 2, false));
      label(it.k, xs + len * 0.62, y0 + 0.12 + o.lay * d + 0.2, pz - o.w / 2, 0);
      pz -= o.w + 0.25;
    }
    if (stacks.length) zMlow = Math.min(zMlow, zTop - rackW - 0.15);
    const bins = mep.filter(it => it.shape === 'bin');
    if (bins.length) {
      const lv = [0.1, 0.55, 1.0, 1.45], bw = 0.4, bp = bw + 0.06, sd = 0.5, shx = sx0 + 9.6, nSlots = bins.length + uniq(bins.map(it => it.g)).length - 1;
      const nLv = Math.min(lv.length, Math.ceil(nSlots / 10)), nPer = Math.ceil(nSlots / nLv), shL = nPer * bp + 0.2, shelf = whMat('#8c959c', 'site');
      for (let l = 0; l < nLv; l++) put(whBox(sd, 0.04, shL), shelf, shx + sd / 2, y0 + lv[l], zTop - shL / 2, null, true);
      for (const z of [zTop - 0.03, zTop - shL + 0.03]) for (const x of [0.03, sd - 0.03]) put(whBox(0.05, lv[nLv - 1] + 0.4, 0.05), shelf, shx + x, y0, z, null, false);
      let s = 0, gPrev = bins[0].g;
      for (const it of bins) {
        if (it.g !== gPrev) { s++; gPrev = it.g; } // an empty slot between the groups
        const us = whUnits(WHF.get(it.k)), st = us.includes('dmg') ? 'dmg' : us[0] || 'unk', l = Math.min(nLv - 1, Math.floor(s / nPer)), zc = zTop - 0.1 - (s % nPer) * bp - bw / 2;
        const geo = whBox(sd - 0.08, 0.26, bw);
        unitG(it, st, geo, geo, whHex(it), shx + sd / 2, y0 + lv[l] + 0.04, zc, true);
        label(it.k, shx + sd, y0 + lv[l] + 0.4, zc, 0);
        s++;
      }
      zMlow = Math.min(zMlow, zTop - shL);
    }
    mep.filter(it => it.shape === 'coil').forEach((it, i) => {
      const us = whUnits(WHF.get(it.k)), pal = 1.1, R = 0.3, t = 0.07, px = sx0 + 7.0 + pal / 2, pzc = zTop - 0.1 - pal / 2 - i * (pal + 0.35), geo = whTorus(R, t), env = whCyl(R + t, 2 * t, 16);
      put(whBox(pal, 0.14, pal), wood, px, y0, pzc, null, true); grow(gOf(it), px, y0, pzc, whBox(pal, 0.14, pal));
      us.forEach((st, j) => unitG(it, st, geo, env, whHex(it), px, y0 + 0.14 + j * (2 * t + 0.01), pzc, false));
      label(it.k, px, y0 + 0.14 + Math.max(1, us.length) * (2 * t + 0.01) + 0.25, pzc, 0);
      zMlow = Math.min(zMlow, pzc - pal / 2);
    });
    for (const k of uniq(mep.map(gOf))) { const bb = boxes.get(k); if (bb) { const c = bb.getCenter(new THREE.Vector3()); label(k, c.x, bb.max.y + 0.35, c.z, 2, true); } }
  }
  const zA = Math.min(z0, zMid - steelW / 2 - 0.6, zMlow - 0.5), zB = Math.max(bz - 0.2, zMid + steelW / 2 + 0.6, z0 + zLen);
  // 3. boards at the front end, facing out
  let bzz = zB + 0.6;
  for (const it of items.filter(x => x.shape === 'board')) {
    const f = WHF.get(it.k), us = whUnits(f), post = whMat('#4a4f55', 'site'), bx = sx0 + 2.0;
    for (let i = 0; i < Math.max(1, whCap(f, us)); i++) {
      for (const dz of [-0.55, 0.55]) put(whBox(0.08, 2.2, 0.08), post, bx, y0, bzz + 0.75 + dz, null, false);
      if (us[i]) unit(it.k, us[i], whBox(0.05, 0.95, 1.3), whBox(0.05, 0.95, 1.3), whHex(it), bx + 0.06, y0 + 1.2, bzz + 0.75, true);
      label(it.k, bx, y0 + 2.45, bzz + 0.75, 1);
      bzz += 2;
    }
  }
  const zEnd = Math.max(zB, bzz), xEnd = Math.max(steelEnd, x0 + 0.4 + backD) + 0.6;
  // the ground: a pad, with a painted line round the steel yard
  const pad = put(whBox(xEnd - x0 + 0.4, 0.08, zEnd - zA + 0.6), new THREE.MeshLambertMaterial({ color: 0xdedcd6 }), (x0 - 0.2 + xEnd + 0.2) / 2, y0 - 0.08, (zA - 0.3 + zEnd + 0.3) / 2, null, false);
  const yl = y0 + 0.006, ring = [[sx0 - 0.5, zMid - steelW / 2 - 0.5], [steelEnd + 0.4, zMid - steelW / 2 - 0.5], [steelEnd + 0.4, zMid + steelW / 2 + 0.5], [sx0 - 0.5, zMid + steelW / 2 + 0.5]];
  if (rows.length) { const pts = ring.flatMap((p, i) => { const q = ring[(i + 1) % 4]; return [p[0], yl, p[1], q[0], yl, q[1]]; }); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.add(new THREE.LineSegments(lg, ln.paint)); }
  // the chosen item: a blue box round it
  const sel = new THREE.LineSegments(new THREE.BufferGeometry(), ln.sel); sel.renderOrder = 11; sel.visible = false; g.add(sel);
  pick.updateMatrixWorld(true);
  three.scene.add(g);
  const box = new THREE.Box3(new THREE.Vector3(x0 - 0.2, y0, zA - 0.3), new THREE.Vector3(xEnd + 0.2, y0 + (inBox.length ? C.H : 1.5) + 0.3, zEnd + 0.3));
  whYard = { g, pick, anchors, boxes, pad, sel, box, y0, inBox: inBox.map(it => it.k), grp, cont, units, lays, dirty: false };
  whTheme();
  whLabels();
}
function whPaintSel() {
  if (!whYard) return;
  const k = S.whSel, bb = k && whYard.boxes.get(k), s = whYard.sel;
  s.visible = !!bb && storeOn();
  if (s.visible) {
    const v = bb.getSize(new THREE.Vector3()).addScalar(0.16), c = bb.getCenter(new THREE.Vector3());
    s.geometry.dispose(); s.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(v.x, v.y, v.z)); s.position.copy(c);
  }
  three.need = true;
}
// Labels over the stacks: the item's short name and where it stands; a tap opens its card.
function whLabels() {
  const box = $('#whTags'); if (!box || !whYard) return;
  box.innerHTML = '';
  for (const a of whYard.anchors) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.whk = a.k; if (a.group) b.className = 'grp';
    box.appendChild(b); a.el = b; a.txt = '';
  }
  whLabelText();
}
function whLabelText() {
  if (!whYard) return;
  for (const a of whYard.anchors) {
    let t;
    if (a.k.startsWith('g:')) { const xs = whYard.grp.get(a.k) || []; t = `<b>${esc(whGroupTitle(a.k))}</b><small>${esc(L(`${xs.length} items`, cnt(xs.length, 'whitem')))}</small>`; }
    else { const f = WHF.get(a.k), off = S.whOff; t = `<b>${esc(whShort(f.it))}</b>${off.has('site') && f.plan ? '' : `<small>${esc(whStatus(f, true))}</small>`}${f.need > 0.005 && !off.has('due') ? `<small class="nd">${esc(L(`needs ${whQ(f.need, f.it)} more by ${fmtD(windows().three.to)}`, `مطلوب ${whQ(f.need, f.it)} حتى ${fmtD(windows().three.to)}`))}</small>` : ''}${f.ord > 0.005 && !off.has('ord') ? `<small class="od">${esc(L(`to order: ${whQ(f.ord, f.it)}`, `للطلب: ${whQ(f.ord, f.it)}`))}</small>` : ''}`; }
    if (t !== a.txt) { a.el.innerHTML = t; a.txt = t; a.w = 0; }
    a.el.setAttribute('aria-pressed', String(S.whSel === a.k));
  }
  three.need = true;
}
const whTagOn = a => { const ls = whYard?.lays.get(a.k); return a.k.startsWith('g:') || !ls || [...ls].some(l => !S.whOff.has(l)); }; // v19: a label shows while one of its item's layers is on
function placeWhTags() {
  const box = $('#whTags'); if (!box) return;
  if (!storeOn() || !whYard) { if (box.style.display !== 'none') box.style.display = 'none'; return; }
  box.style.display = '';
  const W = box.clientWidth, H = box.clientHeight, v = new THREE.Vector3(), sb = box.getBoundingClientRect();
  const avoid = ['#stamp', '#card.on'].map(s => $(s)).filter(Boolean).map(el => { const r = el.getBoundingClientRect(); return { l: r.left - sb.left - 4, t: r.top - sb.top - 4, r: r.right - sb.left + 4, b: r.bottom - sb.top + 4 }; });
  const xs = whYard.anchors.map(a => {
    v.copy(a.p).project(three.camera);
    if (!a.w) { a.w = a.el.offsetWidth || 90; a.h = a.el.offsetHeight || 34; }
    const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    return { a, x, y, z: v.z, pri: (S.whSel === a.k ? 10 : 0) + a.pri, rect: { l: x - a.w / 2, t: y - a.h - 6, r: x + a.w / 2, b: y - 6 } };
  }).sort((p, q) => q.pri - p.pri || p.z - q.z);
  const placed = [];
  const hit = (r, o) => r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t;
  // places to try for a label, in order: just above its stack, slid sideways, higher up on a longer leader line, then under it
  const tries = []; for (const below of [0, 1]) for (let k = 0; k < (below ? 2 : 3); k++) for (const sh of [0, 1, -1]) tries.push({ below, k, sh });
  for (const o of xs) {
    const { a, x, y } = o, near = a.pri > 0 || S.whSel === a.k || three.camera.position.distanceTo(a.p) < 9; // items in the container: named when close
    const ok = near && whTagOn(a) && o.z < 1 && x > 2 && x < W - 2 && y > 2 && y < H - 2;
    let r = null, p = null;
    if (ok) for (const q of tries) {
      const lead = 6 + q.k * (a.h + 4), dx = q.sh * Math.max(0, a.w / 2 - 12), l = x - a.w / 2 + dx, t = q.below ? y + lead : y - a.h - lead;
      const c = { l, r: l + a.w, t, b: t + a.h };
      if (c.l > 2 && c.r < W - 2 && c.t > 2 && c.b < H - 2 && !avoid.some(v => hit(c, v)) && !placed.some(v => hit(c, v))) { r = c; p = { lead, lx: a.w / 2 - dx, below: q.below }; break; }
    }
    a.el.style.visibility = r ? '' : 'hidden';
    if (r) {
      placed.push(r); a.el.style.transform = `translate(${Math.round(r.l)}px,${Math.round(r.t)}px)`;
      a.el.style.setProperty('--lead', p.lead + 'px'); a.el.style.setProperty('--lx', Math.round(p.lx) + 'px'); a.el.classList.toggle('under', !!p.below);
    }
  }
}
function whFly(k) {
  if (!three || !whYard) return;
  const bb = k ? whYard.boxes.get(k) : whYard.box; if (!bb) return;
  const pts = []; for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z));
  if (k) { flyToBox(pts); return; }
  // the whole store from beyond it, the building behind, from above; framed under the key at the top
  const c = bb.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(1.0, 0.95, 0.32).normalize(), fwd = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
  const t = Math.tan(THREE.MathUtils.degToRad(three.camera.fov / 2)), asp = three.camera.aspect;
  const st = $('#stage').getBoundingClientRect(), kb = $('#stamp')?.getBoundingClientRect();
  // the key box at the top of the picture, in screen units (-1 to 1); corners under it must stay below it
  const kOn = st.height > 0 && st.width > 0 && kb && kb.height > 0 && kb.bottom - st.top < 0.6 * st.height;
  const kTop = kOn ? 1 - 2 * (kb.bottom - st.top) / st.height - 0.04 : 0.88, kL = kOn ? 2 * (kb.left - st.left) / st.width - 1.08 : 9, kR = kOn ? 2 * (kb.right - st.left) / st.width - 0.92 : 9;
  const qs = pts.map(q => q.clone().sub(c)).map(q => ({ u: q.dot(up), r: q.dot(right), f: q.dot(fwd) }));
  // for a distance D, each corner allows a band of pans o along "up" (sideways place does not depend on o)
  const fit = D => { let lo = -1e9, hi = 1e9;
    for (const q of qs) {
      const dp = D + q.f; if (dp <= 0.5) return null;
      const x = q.r / (t * asp * dp); if (Math.abs(x) > 0.95) return null;
      const top = x > kL && x < kR ? kTop : 0.88; // room for the labels above the stacks
      lo = Math.max(lo, q.u - top * t * dp); hi = Math.min(hi, q.u + 0.95 * t * dp);
    }
    return lo <= hi ? (lo + hi) / 2 : null; };
  let dist = 4, o = fit(dist); while (o == null && dist < 400) { dist *= 1.03; o = fit(dist); }
  const off = up.clone().multiplyScalar(o ?? 0);
  moveCamera(c.clone().add(dir.multiplyScalar(dist)).add(off), c.clone().add(off));
}
function whSelect(k, fly = false) {
  S.whSel = k || null; S.sel = -1; S.selSleeve = -1;
  if (k && !k.startsWith('g:') && S.whLink && S.whLink !== k) S.whLink = null;
  paintSelection(); whPaintSel(); whLabelText(); renderCard(); renderModeBody(); saveHash();
  if (S.whLink === null) paint();
  if (fly && k) whFly(k);
}
function whToggleLink(k) {
  S.whLink = S.whLink === k ? null : k; paint(); renderCard(); renderStamp(); saveHash();
  if (S.whLink) { const keys = whLinkKeys(WHF.get(k)?.it); if (keys?.size) flyToElements([...keys].flatMap(x => WORK[x].els)); }
  else whFly(null);
}
function paintStore() {
  if (!whYard || whYard.dirty) whBuildYard();
  whYard.g.visible = true;
  for (const u of whYard.units) { const on = !S.whOff.has(u.lay); for (const o of u.objs) o.visible = on; u.pick.userData.on = on; } // v19: only the layers switched on
  const solid = [], ghost = [], { colors } = three, f = S.whLink ? WHF.get(S.whLink) : null, keys = f ? whLinkKeys(f.it) : null, counts = {};
  const cDone = colorFor('hl--built'), cTodo = colorFor('hl--next'), cGhost = colorFor('hl--ghost'), cNo = colorFor('hl--rt-no');
  const R = !keys && !S.whOff.has('used') && RB && [...WHF.values()].some(x => x.plan) ? rbFigures() : null; // v19, Used: the steel in the building, approved by a WIR or not
  for (const w of Object.values(WORK)) {
    if (!w.els.length || (w.wp && !S.wp)) continue;
    const on = !!keys?.has(w.key), done = on && itemState(w, a => a.act).s === 'built';
    w.els.forEach(n => {
      let col = cGhost, sol = false, ck = null;
      if (on) { col = done ? cDone : cTodo; sol = true; ck = done ? 'whdone' : 'whtodo'; }
      else if (R) { const r = R.els.get(n); if (r && (r.st === 'uok' || r.st === 'uno')) { col = r.st === 'uok' ? cDone : cNo; sol = true; ck = 'wh' + r.st; } }
      const e = M.els[n];
      for (let v = e.vo; v < e.vo + e.vn; v++) { colors[3 * v] = col.r; colors[3 * v + 1] = col.g; colors[3 * v + 2] = col.b; }
      (sol ? solid : ghost).push(n);
      if (ck) counts[ck] = (counts[ck] || 0) + 1;
    });
  }
  three.ghostMat.opacity = three.dark ? 0.1 : 0.12;
  setStrClip(null); if (three.csleeves) three.csleeves.visible = false;
  drawStr(solid, ghost);
  S.elKey = new Map(); S.pins = null; S.pinMap = null;
  paintSleeves({}, new Map());
  for (const x of WHF.values()) for (const st of whUnits(x)) if (!S.whOff.has(WH_LAY[st])) counts['wh' + st] = (counts['wh' + st] || 0) + 1;
  S.counts = counts;
  whTheme(); whPaintSel(); whLabelText();
  renderLegend(); paintSelection(); paintMep();
}
function whLegendDefs() { // swatches: the steel's colour for the states, the site colours for the building; lay: the layer each belongs to
  const link = S.whLink && WHF.get(S.whLink);
  return [
    { k: 'whres', label: whStateName('res'), s: whStateName('res', true), c: '--next', lay: 'site' },
    { k: 'whsite', label: whStateName('site'), s: whStateName('site', true), c: '--wh-site', lay: 'site' },
    { k: 'whdlv', label: whStateName('dlv'), s: whStateName('dlv', true), c: '--wh-dlv', lay: 'site' },
    { k: 'whdmg', label: whStateName('dmg'), s: whStateName('dmg', true), c: '--late', lay: 'site' },
    { k: 'whuok', label: whStateName('uok'), s: whStateName('uok', true), c: '--built', lay: 'used' },
    { k: 'whuno', label: whStateName('uno'), s: whStateName('uno', true), c: '--rt-no', lay: 'used' },
    { k: 'whneed', label: whStateName('need'), s: whStateName('need', true), c: '--late', lay: 'due' },
    { k: 'whdue', label: whStateName('due'), s: whStateName('due', true), c: '--wh-due', lay: 'due' },
    { k: 'whunk', label: whStateName('unk'), s: whStateName('unk', true), c: 'ghost', lay: 'due' },
    { k: 'whord', label: whStateName('ord'), s: whStateName('ord', true), c: '--wh-ord', lay: 'ord' },
    ...(link ? [{ k: 'whdone', label: L(`Built: ${whShort(link.it)} is in it`, `منفّذ: ${whShort(link.it)} مستخدم فيه`), s: L('Built: has it', 'منفّذ: مستخدم فيه'), c: '--built' },
      { k: 'whtodo', label: L(`Still to build: needs ${whShort(link.it)}`, `لم يُنفّذ بعد: يحتاج ${whShort(link.it)}`), s: L('Still to build: needs it', 'لم يُنفّذ: يحتاجه'), c: '--next' }] : []),
  ];
}
function whLayDefs() { // v19: the layers of the Site warehouse, with the steel in each (t)
  const st = [...WHF.values()].filter(f => f.plan), on = !!st.length;
  const t = l => on ? sum(st, f => l === 'site' ? f.inStore : l === 'used' ? f.used : l === 'due' ? f.toCome || 0 : f.ord || 0) : null;
  return [
    { l: 'site', cls: 'whlsite', name: L('On site now', 'في الموقع الآن'), t: t('site'), tip: L('What is on site now: delivered, less what is used and damaged. Blue: steel the next 3 weeks need; red: damaged.', 'الموجود في الموقع الآن: المستلم ناقص المستخدم والتالف. الأزرق: حديد تحتاجه الأسابيع الثلاثة القادمة؛ الأحمر: تالف.') },
    ...(on && RB ? [{ l: 'used', cls: 'whlused', name: L('Used', 'مستخدم'), t: t('used'), tip: L('The steel used, in the building: green approved by a WIR, amber fixed by the plan with no approved WIR.', 'الحديد المستخدم في المبنى: الأخضر معتمد بطلب فحص، والكهرماني مركّب حسب الخطة بلا طلب فحص معتمد.') }] : []),
    { l: 'due', cls: 'whldue', name: L('Still to come', 'متبقٍ للتوريد'), t: t('due'), tip: L('Still to come on the purchase orders (red: needed by the end of the next 3 weeks), and items with no delivery note yet.', 'المتبقي للتوريد على أوامر الشراء (الأحمر: مطلوب قبل نهاية الأسابيع الثلاثة القادمة)، والأصناف التي لا يوجد لها إشعار تسليم بعد.') },
    ...(on ? [{ l: 'ord', cls: 'whlord', name: L('To order', 'للطلب'), t: t('ord'), tip: L('Steel the rest of the building takes that is neither on site nor still to come on the orders (net weights, no cutting waste).', 'حديد يحتاجه باقي المبنى وليس في الموقع ولا متبقياً على أوامر الشراء (أوزان صافية، دون هدر القص).') }] : []),
  ];
}
function whStampKey() { // v19: the layers as switches, as in Coordination, each with its steel
  return whLayDefs().map(d => { const on = !S.whOff.has(d.l); return `<button type="button" data-k="wh:${d.l}" aria-pressed="${on}" title="${esc(`${d.tip} ${on ? L('Tap to hide.', 'اضغط للإخفاء.') : L('Tap to show.', 'اضغط للإظهار.')}`)}"><i class="${d.cls}"></i>${esc(d.name)}${d.t != null ? `<span class="kn">${d.l === 'site' ? '≈' : ''}${esc(tShort(d.t))} ${L('t', 'طن')}</span>` : ''}</button>`; }).join('');
}
function whStampHead(head) {
  const link = S.whLink && WHF.get(S.whLink), nW = (WH.wirs || []).length;
  const notes = WH.dns?.length || sum([...WHF.values()], f => f.nNotes), counted = [...WHF.values()].filter(f => f.count).length;
  const st = [...WHF.values()].filter(f => f.plan), P = k => sum(st, f => f[k] || 0), t = q => whNum(q, 't');
  return `${head(L('Site warehouse · the store on site', 'مستودع الموقع · المخزن في الموقع'), esc(L(`${WH.items.length} items · ${plural(notes, 'delivery note')}${nW ? ` · ${plural(nW, 'WIR')}` : ''}`, `${cnt(WH.items.length, 'whitem')} · ${cnt(notes, 'dn')}${nW ? ` · ${cnt(nW, 'wir')}` : ''}`)))}<small>${link
    ? esc(L(`Where ${whShort(link.it)} goes in the building: green is built, blue still needs it`, `أين يُستخدم ${whShort(link.it)} في المبنى: الأخضر منفّذ، والأزرق ما زال يحتاجه`))
    : st.length ? esc(L(`Steel: ≈${t(P('inStore'))} t on site now; ${t(P('used'))} t used (${t(P('usedOk'))} t approved by WIRs); ${t(P('toCome'))} t still to come; ${t(P('ord'))} t to order${P('ordNow') > 0.005 ? `, ${t(P('ordNow'))} t of it by ${fmtD(windows().three.to)}` : ''}. ${counted ? `${plural(counted, 'item')} counted` : 'No stock count yet'}. Switch the layers below; tap a stack for its details.`,
      `الحديد: ≈${t(P('inStore'))} طن في الموقع الآن؛ ${t(P('used'))} طن مستخدم (${t(P('usedOk'))} طن معتمد بطلبات فحص)؛ ${t(P('toCome'))} طن متبقٍ للتوريد؛ ${t(P('ord'))} طن للطلب${P('ordNow') > 0.005 ? `، منها ${t(P('ordNow'))} طن حتى ${fmtD(windows().three.to)}` : ''}. ${counted ? `جُرد ${cnt(counted, 'whitem')}` : 'لا يوجد جرد بعد'}. شغّل الطبقات أدناه أو أطفئها؛ واضغط على أي كومة لعرض تفاصيلها.`))
    : esc(L(`Register of ${fmtD(parseIso(WH.updated), true)}. ${notes ? `${plural(notes, 'delivery note')}` : 'No delivery notes yet'}, ${counted ? `${plural(counted, 'item')} counted` : 'no stock count yet'}. Tap a stack for its details.`,
      `السجل بتاريخ ${fmtD(parseIso(WH.updated), true)}. ${notes ? cnt(notes, 'dn') : 'لا توجد إشعارات تسليم بعد'}، ${counted ? `جُرد ${cnt(counted, 'whitem')}` : 'ولا يوجد جرد بعد'}. اضغط على أي كومة لعرض تفاصيلها.`))}</small>`;
}

/* ---------- The warehouse in the side panel ---------- */
const WH_OPEN = new Set(['steel', 'nowir']);
function whBar(xs) { // a stacked bar: used, damaged, in the store, still to come, no delivery note
  const tot = sum(xs, x => x.v); if (tot <= 0) return '<span class="whbar" aria-hidden="true"></span>';
  return `<span class="whbar" aria-hidden="true">${xs.filter(x => x.v > 1e-9).map(x => `<i class="${x.k}" style="width:${(x.v / tot * 100).toFixed(2)}%${x.c ? `;--c:${x.c}` : ''}"></i>`).join('')}</span>`;
}
const WH_BAR_KEYS = ['used', 'dmg', 'res', 'store', 'need', 'due', 'unk', 'ord'];
function whBarParts(f) { // used, damaged, on site for the next 3 weeks, in the store, needed soon, still to come, no delivery note, to order
  const res = f.res || 0, toCome = f.toCome || 0, need = Math.min(toCome, f.need || 0);
  return [{ k: 'used', v: f.used }, { k: 'dmg', v: f.damaged }, { k: 'res', v: res }, { k: f.count ? 'site' : 'dlv', g: 'store', v: Math.max(0, f.inStore - res), c: whHex(f.it) }, { k: 'need', v: need }, { k: 'due', v: toCome - need }, { k: 'unk', v: f.notRec }, { k: 'ord', v: f.ord || 0 }];
}
function whSteelNote() { // the steel against the model: how much of it should be in the concrete by now
  const st = [...WHF.values()].filter(f => f.it.link === 'concrete' && f.it.unit === 't');
  if (!st.length || st.some(f => f.count)) return '';
  const cc = concreteCast(); if (!cc.tot) return '';
  const ord = sum(st, f => f.ordered), dl = sum(st, f => f.delivered), frac = cc.cast / cc.tot, inC = ord * frac, left = dl - inC;
  const t = q => whNum(q, 't');
  return `<p class="whnote">${L(`<b>Checked against the model:</b> ${Math.round(frac * 100)}% of the structure's concrete is cast (${esc(fmtM3(cc.cast))} of ${esc(fmtM3(cc.tot))}). If the ${t(ord)} t of steel on the orders is all the steel for the structure, about <b>${t(inC)} t</b> is in the concrete now${left > 0 ? `, so about <b>${t(left)} t</b> of the ${t(dl)} t delivered should still be in the yard` : ''}. A stock count of the steel yard will confirm it.`,
    `<b>مقارنة بالنموذج:</b> صُبّ ${Math.round(frac * 100)}% من خرسانة الهيكل (${esc(fmtM3(cc.cast))} من ${esc(fmtM3(cc.tot))}). إذا كانت كمية الحديد في أوامر الشراء (${t(ord)} طن) هي كل حديد الهيكل، فحوالي <b>${t(inC)} طن</b> منها داخل الخرسانة الآن${left > 0 ? `، ويُفترض أن يكون حوالي <b>${t(left)} طن</b> من ${t(dl)} طن المستلمة ما زال في ساحة الحديد` : ''}. جرد ساحة الحديد يؤكد ذلك.`)}</p>`;
}
function whBody() {
  const F = WHF, all = [...F.values()], mono = x => `<span class="mono">${esc(x)}</span>`;
  const nPo = uniq(WH.orders.map(o => o.po)).length, total = sum(WH.orders, o => +o.amount || 0);
  const notes = sum(all, f => f.nNotes), counted = all.filter(f => f.count), drafts = WH_DRAFTS.length;
  const steel = all.filter(f => f.it.shape === 'rebar' && f.it.unit === 't');
  const fig = (k, v, s) => `<div><span class="kl">${k}</span><b>${v}</b>${s ? `<span class="k">${s}</span>` : ''}</div>`;
  const plan = steel.filter(f => f.plan).sort((a, b) => diaOf(a.it) - diaOf(b.it)), W3 = windows().three, t2 = q => whNum(q, 't'), tt = q => `${mono(t2(q))} ${L('t', 'طن')}`;
  const dns = WH.dns || [], conf = d => /confirm/i.test(`${d.read || ''} ${d.note || ''}`), nConf = dns.filter(conf).length;
  const wirs = WH.wirs || [], nBad = wirs.filter(w => w.res === 'C' || w.res === 'D').length, lastW = wirs.length ? Math.max(...wirs.map(w => parseIso(w.date) || 0)) : null;
  const P = k => sum(plan, f => f[k] || 0), ordNow = P('ordNow');
  const tiles = plan.length ? `<div class="whfig">
    ${WH.prices && total ? `${fig(L('Purchase orders', 'أوامر الشراء'), mono(nPo), `${mono(fmtSAR(total, true))} ${L('excl. VAT', 'بدون الضريبة')}`)}${fig(L('Steel ordered', 'الحديد المطلوب'), tt(sum(steel, f => f.ordered)), `${mono(t2(sum(steel, f => f.toCome || 0)))} ${L('t still to come', 'طن متبقٍ للتوريد')}`)}` : ''}
    ${fig(L('Steel on site now', 'الحديد في الموقع الآن'), `≈${tt(P('inStore'))}`, esc(L(`${t2(P('delivered'))} t delivered, less ${t2(P('used'))} t used${P('damaged') > 0.005 ? ` and ${t2(P('damaged'))} t damaged` : ''}`, `${t2(P('delivered'))} طن مستلم، ناقص ${t2(P('used'))} طن مستخدم${P('damaged') > 0.005 ? ` و${t2(P('damaged'))} طن تالف` : ''}`)))}
    ${fig(L('Steel used', 'الحديد المستخدم'), tt(P('used')), esc(L(`${t2(P('usedOk'))} t approved by WIRs, ${t2(P('used') - P('usedOk'))} t fixed by the plan with no approved WIR`, `${t2(P('usedOk'))} طن معتمد بطلبات فحص، و${t2(P('used') - P('usedOk'))} طن مركّب حسب الخطة بلا طلب فحص معتمد`)))}
    ${fig(L('Still to come', 'المتبقي للتوريد'), tt(P('toCome')), esc(L('on the purchase orders, by procurement', 'على أوامر الشراء، حسب المشتريات')))}
    ${fig(L('Steel to order', 'الحديد المطلوب طلبه'), tt(P('ord')), esc(ordNow > 0.005 ? L(`${t2(ordNow)} t of it needed by ${fmtD(W3.to)}`, `منها ${t2(ordNow)} طن مطلوبة حتى ${fmtD(W3.to)}`) : L('for the rest of the building; net weights', 'لباقي المبنى؛ أوزان صافية')))}
    ${fig(L('Next 3 weeks', 'الأسابيع الثلاثة القادمة'), tt(P('next')), P('need') > 0.005 ? `${mono(t2(P('need')))} ${L('t not on site yet', 'طن ليست في الموقع بعد')}` : esc(L('the site covers it', 'الموقع يكفيها')))}
    ${fig(L('Delivery notes', 'إشعارات التسليم'), mono(dns.length || notes), esc(nConf ? L(`${nConf} to confirm`, `${nConf} للتأكيد`) : L('in the register', 'في السجل')))}
    ${wirs.length ? fig(L('WIRs', 'طلبات الفحص'), mono(wirs.length), esc(L(`to ${fmtD(lastW)}${nBad ? `; ${nBad} not approved (C or D)` : ''}`, `حتى ${fmtD(lastW)}${nBad ? `؛ ${nBad} غير معتمدة (C أو D)` : ''}`))) : ''}
    ${fig(L('Stock count', 'الجرد'), counted.length ? mono(fmtD(Math.max(...counted.map(f => f.count.t)), true)) : esc(L('None yet', 'لا يوجد بعد')), esc(counted.length ? L(`${counted.length} of ${all.length} items`, `${counted.length} من ${all.length} صنفاً`) : L('first count needed', 'يلزم أول جرد')))}
  </div>` : `<div class="whfig">
    ${fig(L('Purchase orders', 'أوامر الشراء'), mono(nPo), WH.prices && total ? `${mono(fmtSAR(total, true))} ${L('excl. VAT', 'بدون الضريبة')}` : esc(L(`${WH.orders.length} lines`, cnt(WH.orders.length, 'line'))))}
    ${steel.length ? fig(L('Steel ordered', 'الحديد المطلوب'), `${mono(whNum(sum(steel, f => f.ordered), 't'))} ${L('t', 'طن')}`, `${mono(whNum(sum(steel, f => f.delivered), 't'))} ${L('delivered', 'مستلم')} · ${mono(whNum(sum(steel, f => f.toCome || 0), 't'))} ${L('to come', 'متبقٍ')}`) : ''}
    ${fig(L('Delivery notes', 'إشعارات التسليم'), mono(notes), esc(notes ? L('in the register', 'في السجل') : L('waiting for the site team', 'بانتظار فريق الموقع')))}
    ${fig(L('Stock count', 'الجرد'), counted.length ? mono(fmtD(Math.max(...counted.map(f => f.count.t)), true)) : esc(L('None yet', 'لا يوجد بعد')), esc(counted.length ? L(`${counted.length} of ${all.length} items`, `${counted.length} من ${all.length} صنفاً`) : L('first count needed', 'يلزم أول جرد')))}
  </div>`;
  const cell = (x, cls, tip) => `<td class="r mono${cls ? ' ' + cls : ''}"${tip ? ` title="${esc(tip)}"` : ''}><bdi dir="ltr">${esc(x)}</bdi></td>`, sg = (x, pre = '') => (x < -0.005 ? '−' : pre) + t2(Math.abs(x));
  const noTip = f => f.used - f.usedOk > 0.005 ? L(`${t2(f.usedOk)} t approved by WIRs, ${t2(f.used - f.usedOk)} t with no approved WIR`, `${t2(f.usedOk)} طن معتمد، و${t2(f.used - f.usedOk)} طن بلا طلب فحص معتمد`) : L('all approved by WIRs', 'كله معتمد بطلبات فحص');
  const steelTab = plan.length ? `<h3 class="hh">${L('Steel: on site, used, to come and to order', 'الحديد: في الموقع، المستخدم، المتبقي، وللطلب')}</h3>
    <table class="acts rbt"><thead><tr><th>${L('Bar', 'السيخ')}</th><th class="r">${L('On site', 'في الموقع')}</th><th class="r">${L('Used', 'المستخدم')}</th><th class="r">${L('Next 3 wks', '3 أسابيع')}</th><th class="r">${L('To come', 'متبقٍ')}</th><th class="r">${L('To order', 'للطلب')}</th></tr></thead><tbody>
    ${plan.map(f => `<tr${S.whSel === f.it.k ? ' class="on"' : ''}><td><button type="button" class="lk" data-wh="${esc(f.it.k)}">${diaOf(f.it)} ${L('mm', 'مم')}</button></td>${cell(sg(f.yard, f.count ? '' : '≈'), f.yard < -0.005 ? 'bad' : '')}${cell(t2(f.used) + (f.used - f.usedOk > 0.005 ? '*' : ''), '', noTip(f))}${cell(t2(f.next), f.need > 0.005 ? 'tight' : '')}${cell(t2(f.toCome || 0))}${cell(f.ord > 0.005 ? t2(f.ord) : '—', f.ordNow > 0.005 ? 'bad' : f.ord > 0.005 ? 'tight' : '', f.ord > 0.005 ? L(`${t2(f.ordNow)} t needed by ${fmtD(W3.to)}`, `${t2(f.ordNow)} طن مطلوبة حتى ${fmtD(W3.to)}`) : '')}</tr>`).join('')}
    <tr class="dd"><td>${L('All', 'الكل')}</td>${cell('≈' + t2(P('inStore')))}${cell(t2(P('used')) + (P('used') - P('usedOk') > 0.005 ? '*' : ''))}${cell(t2(P('next')))}${cell(t2(P('toCome')))}${cell(P('ord') > 0.005 ? t2(P('ord')) : '—')}</tr></tbody></table>
    <p class="hint" style="margin:6px 0 10px">${L(`Tonnes. On site: delivered (the delivery notes) less what is used and damaged, until a stock count. Used: approved by WIRs, or fixed by the plan (the 3D rebar model); * part of it has no approved WIR. To order: what the rest of the building takes, less what is on site and still to come (net weights, no cutting waste); red: needed by ${fmtD(W3.to)}.`,
      `بالطن. في الموقع: المستلم (إشعارات التسليم) ناقص المستخدم والتالف، حتى الجرد. المستخدم: المعتمد بطلبات الفحص، أو المركّب حسب الخطة (نموذج الحديد ثلاثي الأبعاد)؛ * جزء منه بلا طلب فحص معتمد. للطلب: ما يحتاجه باقي المبنى، ناقص ما في الموقع والمتبقي للتوريد (أوزان صافية، دون هدر القص)؛ الأحمر: مطلوب حتى ${fmtD(W3.to)}.`)}</p>
    ${(() => { const xs = [...plan.filter(f => f.yard < -0.005).map(f => L(`<b>${diaOf(f.it)} mm:</b> ${t2(f.used)} t is used but ${t2(f.delivered)} t is delivered: a delivery note may be missing, or other bars were used.`, `<b>${diaOf(f.it)} مم:</b> المستخدم ${t2(f.used)} طن والمستلم ${t2(f.delivered)} طن: قد يكون إشعار تسليم ناقصاً، أو استُخدمت أسياخ أخرى.`)),
      ...plan.filter(f => f.ordNow > 0.005).map(f => L(`<b>${diaOf(f.it)} mm:</b> the next 3 weeks need ${t2(f.need)} t more than the site holds, and only ${t2(f.toCome || 0)} t is still to come: <b>order ${t2(f.ordNow)} t now</b>.`, `<b>${diaOf(f.it)} مم:</b> تحتاج الأسابيع الثلاثة القادمة ${t2(f.need)} طن أكثر مما في الموقع، والمتبقي للتوريد ${t2(f.toCome || 0)} طن فقط: <b>اطلب ${t2(f.ordNow)} طن الآن</b>.`)),
      ...plan.filter(f => f.yard >= -0.005 && f.need > 0.005 && f.ordNow <= 0.005).map(f => L(`<b>${diaOf(f.it)} mm:</b> ${t2(f.need)} t of the ${t2(f.toCome)} t still to come is needed by ${fmtD(W3.to)}.`, `<b>${diaOf(f.it)} مم:</b> يلزم ${t2(f.need)} طن من ${t2(f.toCome)} طن المتبقية للتوريد قبل ${fmtD(W3.to)}.`)),
      ...plan.filter(f => f.ord > 0.005 && f.ordNow <= 0.005).map(f => L(`<b>${diaOf(f.it)} mm:</b> after the orders, the rest of the building still needs <b>${t2(f.ord)} t</b>, after ${fmtD(W3.to)}.`, `<b>${diaOf(f.it)} مم:</b> بعد أوامر الشراء، يحتاج باقي المبنى <b>${t2(f.ord)} طن</b> أخرى، بعد ${fmtD(W3.to)}.`))];
      return xs.length ? `<div class="whnote warn">${xs.map(x => `<p style="margin:0 0 4px">${x}</p>`).join('')}</div>` : ''; })()}
    ${RB ? `<div class="acts-row"><button class="btn" type="button" data-rbgo="0">${L('Open Rebar tracking: the steel and concrete in the building', 'افتح تتبع حديد التسليح: الحديد والخرسانة في المبنى')}</button></div>` : ''}` : '';
  const dnList = dns.length ? `<details class="cfl whg" data-whg="dns"${WH_OPEN.has('dns') ? ' open' : ''}><summary><span class="t">${L('Delivery notes', 'إشعارات التسليم')}</span><span class="v mono">${dns.length}</span><span class="k">${esc(nConf ? L(`${nConf} handwritten or partly handwritten: to confirm`, `${nConf} مكتوبة باليد كلياً أو جزئياً: للتأكيد`) : L('all printed', 'كلها مطبوعة'))}</span></summary>
    <ul class="whmv">${[...dns].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(d => `<li><span class="d mono">${esc(fmtD(parseIso(d.date)))}</span><span class="w"><bdi>${esc(d.ref)}</bdi> · ${esc(d.what || '')}${conf(d) ? ` <span class="tag">${L('to confirm', 'للتأكيد')}</span>` : ''}<span class="k"><bdi>${esc(d.note || d.read || '')}</bdi></span></span></li>`).join('')}</ul></details>` : '';
  // v19: the WIRs in the register, newest first; for steel, the tonnes each one approved
  const R = RB ? rbFigures() : null;
  const wirList = wirs.length ? `<details class="cfl whg" data-whg="wirs"${WH_OPEN.has('wirs') ? ' open' : ''}><summary><span class="t">${L('Work inspection requests (WIRs)', 'طلبات فحص الأعمال (WIR)')}</span><span class="v mono">${wirs.length}</span><span class="k">${esc(L(`A approved, B approved with comments, C revise and resubmit, D rejected${R ? `; ${t2(R.tot.ok / 1000)} t of steel approved` : ''}`, `A معتمد، B معتمد مع ملاحظات، C يُعدّل ويُعاد، D مرفوض${R ? `؛ ${t2(R.tot.ok / 1000)} طن حديد معتمد` : ''}`))}</span></summary>
    <ul class="whmv">${[...wirs].reverse().map(w0 => { const o = R?.wk.get(w0);
      return `<li><span class="d mono">${esc(fmtD(parseIso(w0.date)))}</span><span class="w">${wirTag(w0)} <bdi>${esc(w0.no)}</bdi> · ${esc(wirWhat(w0))}${o ? ` · <b class="mono">${esc(t2(o.kg / 1000))}</b> ${L('t', 'طن')}` : w0.grp ? ` · ${esc(whGroupName(w0.grp))}` : ''}<span class="k">${esc(L(w0.exc || w0.note || '', w0.excAr || w0.noteAr || w0.exc || w0.note || ''))}</span></span></li>`; }).join('')}</ul></details>` : '';
  const first = !notes && !counted.length ? `<p class="whnote">${L('So far the store shows the <b>purchase orders</b>. Steel deliveries come from procurement\'s remaining-quantity sheet; the other items wait for their delivery notes. Once the site team\'s delivery notes and a first stock count are in, the store shows what is on site, and a count every two weeks shows what was used.',
    'يعرض المستودع حتى الآن <b>أوامر الشراء</b>. كميات الحديد المستلمة من كشف الكميات المتبقية لدى المشتريات، وباقي الأصناف بانتظار إشعارات التسليم. بعد إدخال إشعارات التسليم من فريق الموقع وأول جرد، يعرض المستودع الموجود في الموقع، ويُظهر الجرد كل أسبوعين ما تم استخدامه.')}</p>` : '';
  const row = f => { const it = f.it, on = S.whSel === it.k;
    return `<li><button type="button" data-wh="${esc(it.k)}" aria-pressed="${on}"><span class="dot" style="background:${whHex(it)}"></span><span class="t">${esc(whShort(it))}<span class="k">${esc(whStatus(f))}${f.nDraft ? ` · <span class="tag">${L('draft', 'مسودة')}</span>` : ''}</span>${whBar(whBarParts(f))}</span><span class="v"><span class="mono">${esc(whQ(f.orders.length ? f.ordered : f.delivered, it))}</span><span class="k">${esc(f.orders.length ? L('ordered', 'مطلوب') : L('delivered', 'مستلم'))}</span></span></button></li>`; };
  const groups = WH.groups.map(gr => {
    const fs = all.filter(f => f.it.g === gr.k); if (!fs.length) return '';
    const oneUnit = uniq(fs.map(f => f.it.unit)).length === 1, it0 = fs[0].it;
    const parts = WH_BAR_KEYS.map(k => ({ k: k === 'store' ? 'dlv' : k, v: sum(fs, f => { const ps = whBarParts(f), p = ps.find(x => (x.g || x.k) === k)?.v || 0; return oneUnit ? p : p / Math.max(sum(ps, x => x.v), 1e-9); }), c: k === 'store' ? whHex(it0) : null }));
    const noPo = fs.every(f => !f.orders.length), nDn = uniq(fs.flatMap(f => f.ms.filter(m => m.type === 'delivered' && m.draft == null).map(m => m.ref || m.date))).length;
    const val = oneUnit && !noPo ? whQ(sum(fs, f => f.ordered), it0) : L(`${fs.length} items`, cnt(fs.length, 'whitem'));
    const gw = whWirsOf(gr.k);
    const sub = noPo ? L(`Delivered on ${plural(nDn, 'delivery note')}; no purchase order in the register`, `مستلم بموجب ${cnt(nDn, 'dn')}؛ ولا يوجد أمر شراء في السجل`)
      : oneUnit && it0.unit === 't' ? L(`${whNum(sum(fs, f => f.delivered), 't')} t delivered · ${whNum(sum(fs, f => f.toCome || 0), 't')} t still to come`, `${whNum(sum(fs, f => f.delivered), 't')} طن مستلم · ${whNum(sum(fs, f => f.toCome || 0), 't')} طن متبقٍ للتوريد`)
      : listJoin(uniq(fs.map(whStatus)));
    const amt = WH.prices ? sum(fs, f => f.amount) : 0;
    return `<details class="cfl whg" data-whg="${esc(gr.k)}"${WH_OPEN.has(gr.k) || fs.some(f => f.it.k === S.whSel) ? ' open' : ''}><summary><span class="t">${esc(whGroupName(gr.k))}</span><span class="v mono">${esc(val)}</span>${whBar(parts)}<span class="k">${esc(sub)}${gw.length ? ` · ${esc(L(`${plural(gw.length, 'WIR')}: installed and inspected`, `${cnt(gw.length, 'wir')}: رُكّبت وفُحصت`))}` : ''}${amt ? ` · ${mono(fmtSAR(amt, true))}` : ''}</span></summary>
      ${gw.length ? whWirLines(gw) : ''}<ul class="list whitems">${fs.map(row).join('')}</ul></details>`;
  }).join('');
  const key = `<p class="whkey"><span><i class="used"></i>${L('Used', 'مستخدم')}</span>${plan.length ? `<span><i class="res"></i>${L('For the next 3 weeks', 'للأسابيع الثلاثة القادمة')}</span><span><i class="need"></i>${esc(whStateName('need', true))}</span>` : ''}<span><i class="dlv"></i>${L('Delivered, not counted', 'مستلم ولم يُجرد')}</span><span><i class="site"></i>${L('On site (counted)', 'في الموقع (مجرود)')}</span><span><i class="dmg"></i>${L('Damaged', 'تالف')}</span><span><i class="due"></i>${L('Still to come', 'متبقٍ للتوريد')}</span><span><i class="unk"></i>${L('No delivery note yet', 'بلا إشعار تسليم')}</span>${plan.length ? `<span><i class="ord"></i>${L('To order', 'للطلب')}</span>` : ''}</p>`;
  return `<p class="sum">${L(`The store on site: ${plural(WH.items.length, 'item')} from ${plural(nPo, 'purchase order')}, ${plural(dns.length || notes, 'delivery note')}${wirs.length ? ` and ${plural(wirs.length, 'WIR')}` : ''}${plan.length ? '. On site now = delivered less used less damaged; used = the steel approved by WIRs and the steel the plan has fixed with no approved WIR; to order = what the rest of the building takes beyond what is on site and still to come' : ''}. Switch the layers on the key over the model, as in Coordination. Tap an item, or a stack, for its details.`,
      `المخزن في الموقع: ${cnt(WH.items.length, 'whitem')} من ${cnt(nPo, 'po', true)} و${cnt(dns.length || notes, 'dn')}${wirs.length ? ` و${cnt(wirs.length, 'wir')}` : ''}${plan.length ? '. الموجود في الموقع = المستلم ناقص المستخدم والتالف؛ المستخدم = الحديد المعتمد بطلبات الفحص والحديد الذي ركّبته الخطة بلا طلب فحص معتمد؛ للطلب = ما يحتاجه باقي المبنى زيادة على ما في الموقع والمتبقي للتوريد' : ''}. شغّل الطبقات من المفتاح فوق النموذج أو أطفئها، كما في التنسيق. اضغط على صنف أو كومة لعرض تفاصيله.`)}</p>
    ${tiles}${first}
    <div class="acts-row"><button class="btn pri" type="button" data-wh-add>${L('Record a delivery, use or count', 'تسجيل استلام أو استخدام أو جرد')}</button><button class="btn" type="button" data-wh-copy>${L('Copy stock list', 'نسخ قائمة المخزون')}</button></div>
    ${drafts ? `<p class="whnote warn">${L(`${plural(drafts, 'line')} typed on this device, not in the register yet: see <a href="#whSec" data-wh-add>Record</a> below to send them.`, `${cnt(drafts, 'line')} مكتوبة على هذا الجهاز وليست في السجل بعد: انظر <a href="#whSec" data-wh-add>التسجيل</a> أدناه لإرسالها.`)}</p>` : ''}
    ${steelTab}
    <h3 class="hh">${L('The store, by group', 'المستودع حسب المجموعة')}</h3>${key}${groups}${dnList}${wirList}
    ${plan.length ? '' : whSteelNote()}
    <p class="hint" style="margin-top:10px">${L('The Excel register in the 4D project folder (Virtual warehouse) is the master: purchase orders, delivery notes, WIRs, use, damage and stock counts. Delivery notes go in its Delivery notes folder and are entered in the register; the 5D shows the register once it is refreshed. Lines recorded here stay on this device until they are in the register.',
      'السجل (Excel) في مجلد مشروع 4D (Virtual warehouse) هو المرجع: أوامر الشراء وإشعارات التسليم وطلبات الفحص والاستخدام والتالف والجرد. تُحفظ إشعارات التسليم في مجلد Delivery notes وتُدخل في السجل، ويعرض النموذج السجل بعد تحديثه. الأسطر المسجلة هنا تبقى على هذا الجهاز حتى تُدخل في السجل.')}</p>`;
}
// v19: the WIRs of a store group (drainage, earthing, electrical): they carry no quantities, so what is left needs a count
const whWirsOf = g => (WH.wirs || []).filter(w => w.grp === g);
const whWirLines = ws => `<ul class="whmv whwir">${ws.map(w0 => `<li><span class="d mono">${esc(fmtD(parseIso(w0.date)))}</span><span class="w">${wirTag(w0)} <bdi>${esc(w0.no)}</bdi> · ${esc(wirWhat(w0))}<span class="k">${esc(L(`${wirRes(w0.res)}${w0.note ? `: ${w0.note}` : ''}`, `${wirRes(w0.res)}${w0.noteAr || w0.note ? `: ${w0.noteAr || w0.note}` : ''}`))}</span></span></li>`).join('')}</ul><p class="hint" style="margin:0 0 6px">${L('The WIRs carry no quantities: what is still in the store needs a stock count.', 'طلبات الفحص لا تذكر كميات: يلزم جرد لمعرفة الباقي في المستودع.')}</p>`;
function whCopyText() {
  const date = fmtD(parseIso(WH.updated), true), F = WHF;
  const lines = [L(`Al-Furaih Villa · site warehouse · ${date}`, `فيلا الفريح · مستودع الموقع · ${date}`)];
  for (const gr of WH.groups) {
    const fs = [...F.values()].filter(f => f.it.g === gr.k); if (!fs.length) continue;
    lines.push('', `${whGroupName(gr.k)}:`);
    for (const f of fs) {
      const it = f.it, bits = [f.orders.length ? L(`${whQ(f.ordered, it)} ordered`, `المطلوب ${whQ(f.ordered, it)}`) : L('no purchase order', 'بلا أمر شراء')];
      if (f.delivered > 1e-9) bits.push(L(`${whQ(f.delivered, it)} delivered`, `المستلم ${whQ(f.delivered, it)}`));
      if (f.toCome > 1e-9) bits.push(L(`${whQ(f.toCome, it)} still to come`, `المتبقي للتوريد ${whQ(f.toCome, it)}`));
      if (f.notRec > 1e-9 && f.delivered <= 1e-9) bits.push(L('no delivery note yet', 'لا يوجد إشعار تسليم بعد'));
      if (f.plan && !f.count) {
        bits.push(L(`${whQ(f.used, it)} used (${whQ(f.usedOk, it)} approved by WIRs)`, `المستخدم ${whQ(f.used, it)} (منها ${whQ(f.usedOk, it)} معتمدة بطلبات فحص)`), L(`about ${whQ(f.yard, it)} on site`, `في الموقع حوالي ${whQ(f.yard, it)}`), L(`${whQ(f.next, it)} for the next 3 weeks`, `للأسابيع الثلاثة القادمة ${whQ(f.next, it)}`));
        if (f.need > 0.005) bits.push(L(`${whQ(f.need, it)} of it not on site yet`, `منها ${whQ(f.need, it)} ليست في الموقع بعد`));
        if (f.ord > 0.005) bits.push(L(`${whQ(f.ord, it)} to order${f.ordNow > 0.005 ? ` (${whQ(f.ordNow, it)} by ${fmtD(windows().three.to)})` : ''}`, `للطلب ${whQ(f.ord, it)}${f.ordNow > 0.005 ? ` (${whQ(f.ordNow, it)} حتى ${fmtD(windows().three.to)})` : ''}`));
      }
      else if (f.used > 1e-9) bits.push(L(`${whQ(f.used, it)} used`, `المستخدم ${whQ(f.used, it)}`));
      if (f.damaged > 1e-9) bits.push(L(`${whQ(f.damaged, it)} damaged`, `التالف ${whQ(f.damaged, it)}`));
      if (f.count) bits.push(L(`${whQ(f.onSite, it)} on site (count of ${fmtD(f.count.t)})`, `في الموقع ${whQ(f.onSite, it)} (جرد ${fmtD(f.count.t)})`));
      lines.push(`- ${whShort(it)}: ${bits.join(L(', ', '، '))}`);
    }
    const gw = whWirsOf(gr.k);
    if (gw.length) lines.push(L(`  WIRs: ${gw.map(w => `${w.no} (${fmtD(parseIso(w.date))}, ${w.res})`).join(', ')}; what is left needs a count.`, `  طلبات الفحص: ${gw.map(w => `${w.no} (${fmtD(parseIso(w.date))}، ${w.res})`).join('، ')}؛ يلزم جرد لمعرفة الباقي.`));
  }
  const R = RB && (WH.wirs || []).length ? rbFigures() : null, noW = R ? [...R.noW.values()].sort((a, b) => b.kg - a.kg) : [];
  if (noW.length) lines.push('', L(`Steel used with no approved WIR: ${rbT(sum(noW, o => o.kg))} t (${noW.map(o => `${o.a.short} ${rbT(o.kg)} t`).join(', ')}).`, `حديد مستخدم بلا طلب فحص معتمد: ${rbT(sum(noW, o => o.kg))} طن (${noW.map(o => `${o.a.short} ${rbT(o.kg)} طن`).join('، ')}).`));
  if (![...F.values()].some(f => f.count)) lines.push('', L('No stock count yet.', 'لا يوجد جرد بعد.'));
  if (WH_DRAFTS.length) lines.push(L(`Includes ${plural(WH_DRAFTS.length, 'line')} typed on this device, not in the register yet.`, `يشمل ${cnt(WH_DRAFTS.length, 'line')} مكتوبة على هذا الجهاز وليست في السجل بعد.`));
  return lines.join('\n');
}

/* ---------- The card of an item, or of the container ---------- */
function renderWhCard(card) {
  const k = S.whSel;
  if (k.startsWith('g:')) { renderWhGroupCard(card, k); return; }
  const f = WHF.get(k); if (!f) { S.whSel = null; card.classList.remove('on'); return; }
  const it = f.it, q = v => whQ(v, it), mono = x => `<span class="mono">${esc(x)}</span>`;
  const W3 = windows().three, dia = f.plan ? diaOf(it) : 0;
  const st = f.plan && !f.count ? { c: f.yard < -0.005 ? '--late' : '--wh-dlv', t: f.yard < -0.005 ? L(`${q(f.used)} is used but ${q(f.delivered)} is delivered: a delivery note may be missing, or other bars were used.`, `المستخدم ${q(f.used)} والمستلم ${q(f.delivered)}: قد يكون إشعار تسليم ناقصاً، أو استُخدمت أسياخ أخرى.`)
      : L(`About ${q(f.inStore)} should be on site: ${q(f.delivered)} delivered less ${q(f.used)} used${f.damaged > 1e-9 ? ` and ${q(f.damaged)} damaged` : ''}. Not counted on site yet.`, `يُفترض أن في الموقع حوالي ${q(f.inStore)}: المستلم ${q(f.delivered)} ناقص ${q(f.used)} مستخدمة${f.damaged > 1e-9 ? ` و${q(f.damaged)} تالفة` : ''}. لم يُجرد في الموقع بعد.`) }
    : f.count ? { c: '--wh-site', t: L(`On site: ${q(f.onSite)} at the count of ${fmtD(f.count.t, true)}${f.ms.some(m => m.t > f.count.t && m.type !== 'count') ? ', with what came and went since' : ''}`, `في الموقع: ${q(f.onSite)} حسب جرد ${fmtD(f.count.t, true)}${f.ms.some(m => m.t > f.count.t && m.type !== 'count') ? '، مع ما استُلم وصُرف بعده' : ''}`) }
    : f.delivered > 1e-9 ? { c: '--wh-dlv', t: f.src === 'balance' ? L(`Delivered: ${q(f.delivered)}, worked out from procurement's remaining quantity. Not counted on site yet.`, `المستلم: ${q(f.delivered)}، محسوب من الكمية المتبقية لدى المشتريات. لم يُجرد في الموقع بعد.`) : L(`Delivered: ${q(f.delivered)} on ${plural(f.nNotes, 'delivery note')}. Not counted on site yet.`, `المستلم: ${q(f.delivered)} حسب ${cnt(f.nNotes, 'dn')}. لم يُجرد في الموقع بعد.`) }
    : f.toCome > 1e-9 ? { c: '--wh-due', t: L('Still to come on the order.', 'متبقٍ للتوريد على أمر الشراء.') }
    : { c: null, t: L('Ordered; no delivery note recorded yet.', 'مطلوب؛ ولم يُسجل إشعار تسليم بعد.') };
  const fig = (lab, v, s) => `<div><span class="kl">${lab}</span><b class="mono">${esc(v)}</b>${s ? `<span class="k">${esc(s)}</span>` : ''}</div>`;
  const pack = +it.packQty > 0 ? +it.packQty : 1, nPack = Math.ceil(f.ordered / pack - 1e-6);
  const figs = `<div class="cfig whc">${f.orders.length ? fig(L('Ordered', 'المطلوب'), q(f.ordered), pack === 1 ? '' : L(`${nPack} ${whPack(it, nPack)} of ${whQs(pack, it)}`, `${nPack} ${whPack(it, nPack)} × ${whQs(pack, it)}`)) : fig(L('Ordered', 'المطلوب'), '—', L('no purchase order in the register', 'لا يوجد أمر شراء في السجل'))}${fig(L('Delivered', 'المستلم'), f.delivered > 1e-9 || f.bal ? q(f.delivered) : '—', f.src === 'balance' ? L('from procurement', 'من المشتريات') : f.nNotes ? L(plural(f.nNotes, 'delivery note'), cnt(f.nNotes, 'dn')) : L('no delivery note yet', 'بلا إشعار تسليم'))}${fig(L('Still to come', 'المتبقي للتوريد'), f.toCome != null ? q(f.toCome) : '—', f.bal ? L(`procurement, ${fmtD(f.bal.t)}`, `المشتريات، ${fmtD(f.bal.t)}`) : L('not given', 'غير محدد'))}${f.plan && !f.count ? fig(L('Used', 'المستخدم'), q(f.used), !(WH.wirs || []).length ? L('fixed by the plan', 'مركّب حسب الخطة') : f.used - f.usedOk > 0.005 ? L(`${q(f.usedOk)} WIR approved, ${q(f.used - f.usedOk)} by the plan only`, `${q(f.usedOk)} معتمد، و${q(f.used - f.usedOk)} حسب الخطة فقط`) : L('approved by WIRs', 'معتمد بطلبات فحص')) : fig(L('Used', 'المستخدم'), f.used > 1e-9 ? q(f.used) : '—', f.count ? L('worked out from the count', 'محسوب من الجرد') : f.usedRec ? '' : L('not recorded', 'غير مسجل'))}${fig(L('Damaged', 'التالف'), q(f.damaged), '')}${f.plan && !f.count ? fig(L('On site now', 'في الموقع الآن'), (f.yard < -0.005 ? '−' : '≈') + q(Math.abs(f.yard)), L('estimate until a count', 'تقدير حتى الجرد')) : fig(L('On site now', 'في الموقع الآن'), f.count ? q(f.onSite) : L('count needed', 'يلزم الجرد'), f.count ? L(`count of ${fmtD(f.count.t)}`, `جرد ${fmtD(f.count.t)}`) : '')}${f.plan ? fig(L('To order', 'للطلب'), f.ord > 0.005 ? q(f.ord) : '—', f.ordNow > 0.005 ? L(`${q(f.ordNow)} needed by ${fmtD(W3.to)}`, `${q(f.ordNow)} مطلوبة حتى ${fmtD(W3.to)}`) : f.ord > 0.005 ? L(`after ${fmtD(W3.to)}`, `بعد ${fmtD(W3.to)}`) : L('the orders cover the building', 'الطلبات تكفي المبنى')) : ''}</div>`;
  const nx = f.plan ? `<h4>${L('Next 3 weeks', 'الأسابيع الثلاثة القادمة')}</h4><p class="note">${L(`The plan fixes <b class="mono">${esc(q(f.next))}</b> of ${dia} mm bars by ${esc(fmtD(W3.to))}. ${f.need > 0.005 ? `The site should hold ${esc(q(f.inStore))}, so <b>${esc(q(f.need))}</b> must come from the ${esc(q(f.toCome || 0))} still to come${f.ordNow > 0.005 ? `, and <b>${esc(q(f.ordNow))}</b> is on no order: order it now` : ''}.` : `The site should cover it, with about ${esc(q(f.inStore - f.next))} left.`} The whole building takes ${esc(q(f.plan.need))}: ${esc(q(f.plan.used))} used (${esc(q(f.plan.ok))} approved by WIRs), ${esc(q(f.plan.later))} after ${esc(fmtD(W3.to))} (net weights of the 3D rebar model).${f.ord > 0.005 ? ` After what is on site and still to come, <b>${esc(q(f.ord))}</b> is to order.` : ''}`,
      `تركّب الخطة <b class="mono">${esc(q(f.next))}</b> من أسياخ ${dia} مم حتى ${esc(fmtD(W3.to))}. ${f.need > 0.005 ? `يُفترض أن في الموقع ${esc(q(f.inStore))}، فيلزم <b>${esc(q(f.need))}</b> من ${esc(q(f.toCome || 0))} المتبقية للتوريد${f.ordNow > 0.005 ? `، و<b>${esc(q(f.ordNow))}</b> غير موجودة في أي أمر شراء: اطلبها الآن` : ''}.` : `يُفترض أن الموقع يكفيها، ويتبقى حوالي ${esc(q(f.inStore - f.next))}.`} يحتاج المبنى كله ${esc(q(f.plan.need))}: ${esc(q(f.plan.used))} مستخدمة (${esc(q(f.plan.ok))} معتمدة بطلبات فحص)، و${esc(q(f.plan.later))} بعد ${esc(fmtD(W3.to))} (الأوزان الصافية في نموذج الحديد ثلاثي الأبعاد).${f.ord > 0.005 ? ` بعد ما في الموقع والمتبقي للتوريد، يلزم طلب <b>${esc(q(f.ord))}</b>.` : ''}`)}</p>` : '';
  const gw = whWirsOf(it.g), wirSec = gw.length ? `<h4>${L('WIRs', 'طلبات الفحص')}</h4>${whWirLines(gw)}` : '';
  const pr = WH.prices;
  const poRows = f.orders.map(o => `<tr><td><bdi>${esc(o.po)}</bdi>${pr && o.supplier ? `<span class="id">${esc(o.supplier)}</span>` : ''}</td><td>${esc(fmtD(parseIso(o.date), true))}</td><td class="r mono">${esc(whNum(+o.qty, it.unit))}</td>${pr ? `<td class="r mono">${esc(whNum(+o.rate, ''))}</td><td class="r mono">${esc(fmtNum(+o.amount, true))}</td>` : ''}</tr>`).join('');
  const poTable = f.orders.length ? `<table class="acts"><thead><tr><th>${L('Purchase order', 'أمر الشراء')}</th><th>${L('Date', 'التاريخ')}</th><th class="r">${esc(whUnitWord(it.unit, 2))}</th>${pr ? `<th class="r">${L('Rate', 'السعر')}</th><th class="r">${T_SAR()}</th>` : ''}</tr></thead><tbody>${poRows}</tbody></table>${pr && f.orders.length > 1 ? `<p class="k" style="margin:4px 0 0">${L('Total', 'الإجمالي')} ${mono(fmtSAR(f.amount, true))} ${L('excl. VAT', 'بدون الضريبة')}</p>` : ''}` : `<p class="k">${L('Not on a purchase order in the register.', 'غير موجود في أوامر الشراء بالسجل.')}</p>`;
  const mv = [...f.ms].reverse().map(m => `<li><span class="d mono">${esc(fmtD(m.t))}</span><span class="w">${esc(whTypeName(m.type))} <b class="mono">${esc(q(+m.qty || 0))}</b>${m.draft != null ? ` <span class="tag">${L('draft', 'مسودة')}</span>` : ''}<span class="k">${[m.ref, m.where, m.by, m.note].filter(Boolean).map(x => `<bdi>${esc(x)}</bdi>`).join(' · ')}</span></span></li>`).join('');
  const keys = whLinkKeys(it), linkOn = S.whLink === k;
  let where = esc(L(it.use || '', it.useAr || it.use || ''));
  if (keys?.size) {
    const ws = [...keys].map(x => WORK[x]), m3 = sum(ws, w => w.m3), done = sum(ws, w => w.m3 * castFrac(w, a => a.act));
    where += m3 > 0 ? esc(L(`. In the model: ${Math.round(done / m3 * 100)}% of that concrete is cast (${fmtM3(done)} of ${fmtM3(m3)}).`, `. في النموذج: صُبّ ${Math.round(done / m3 * 100)}% من هذه الخرسانة (${fmtM3(done)} من ${fmtM3(m3)}).`)) : '';
  }
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${esc(whName(it))}</h3>
    <div class="k">${esc(whGroupName(it.g))} · ${L('code', 'الرمز')} <bdi>${esc(it.k)}</bdi></div>
    <div class="st wh">${st.c ? `<i style="background:var(${st.c})"></i>` : '<i class="ghost"></i>'}<span>${esc(st.t)}</span></div>
    ${figs}${nx}${wirSec}
    <h4>${L('Purchase orders', 'أوامر الشراء')}</h4>${poTable}
    <h4>${L('Deliveries, use and counts', 'الاستلام والاستخدام والجرد')}</h4>
    ${mv ? `<ul class="whmv">${mv}</ul>` : `<p class="k">${L('Nothing recorded yet. Delivery notes from the site team go in the Delivery notes folder.', 'لم يُسجل شيء بعد. تُحفظ إشعارات التسليم من فريق الموقع في مجلد Delivery notes.')}</p>`}
    <h4>${L('Where it goes', 'أين يُستخدم')}</h4><p class="note">${where}</p>
    <div class="row">${f.plan && RB ? `<button type="button" data-rbgo="${dia}">${L(`Show the ${dia} mm bars in the building`, `إظهار أسياخ ${dia} مم في المبنى`)}</button>` : ''}${keys?.size ? `<button type="button" data-wh-link="${esc(k)}" aria-pressed="${linkOn}">${linkOn ? L('Back to the store', 'العودة إلى المستودع') : L('Show where it goes on the model', 'اعرض أين يُستخدم في النموذج')}</button>` : ''}<button type="button" data-wh-add="${esc(k)}">${L('Record a movement', 'تسجيل حركة')}</button></div>`;
  card.classList.add('on'); $('#stage').classList.add('carded');
}
const whGroupTitle = k => k === whYard?.cont ? (k === 'g:store' ? L('Store container', 'حاوية المستودع') : L(`${whGroupName(k.slice(2))} store`, `مستودع ${whGroupName(k.slice(2))}`)) : whGroupName(k.slice(2));
function renderWhGroupCard(card, k) {
  const fs = (whYard?.grp.get(k) || []).map(x => WHF.get(x)).filter(Boolean), box = k === whYard?.cont, noPo = fs.length && fs.every(f => !f.orders.length);
  card.innerHTML = `<button class="x" type="button" aria-label="${L('Close', 'إغلاق')}" data-close>×</button>
    <h3>${esc(whGroupTitle(k))}</h3>
    <div class="k">${esc(box ? L(`A 20 ft container: ${plural(fs.length, 'item')} on shelves and on the floor. Tap one for its details.`, `حاوية 20 قدماً: ${cnt(fs.length, 'whitem')} على الرفوف وعلى الأرض. اضغط على أي صنف لعرض تفاصيله.`)
      : (() => { const has = s => fs.some(f => s.includes(f.it.shape)), en = [has(['dpipe', 'rod']) && 'pipes and rods on the rack', has(['bin']) && 'fittings and small items in bins on the shelves', has(['coil']) && 'cable on pallets'].filter(Boolean), ar = [has(['dpipe', 'rod']) && 'المواسير والأسياخ على الحامل', has(['bin']) && 'الوصلات والأصناف الصغيرة في صناديق على الرفوف', has(['coil']) && 'الكابلات على الطبليات'].filter(Boolean);
        return L(`${plural(fs.length, 'item')}: ${listJoin(en)}${noPo ? '. Delivered on delivery notes; no purchase order in the register' : ''}. Tap one for its details.`, `${cnt(fs.length, 'whitem')}: ${ar.join('، ')}${noPo ? '. مستلمة بموجب إشعارات تسليم؛ ولا يوجد أمر شراء في السجل' : ''}. اضغط على أي صنف لعرض تفاصيله.`); })())}</div>
    ${(() => { const gw = uniq(fs.map(f => f.it.g)).flatMap(whWirsOf); return gw.length ? `<h4>${L('WIRs', 'طلبات الفحص')}</h4>${whWirLines(gw)}` : ''; })()}
    <ul class="list whitems" style="margin-top:8px">${fs.map(f => `<li><button type="button" data-wh="${esc(f.it.k)}"><span class="dot" style="background:${whHex(f.it)}"></span><span class="t">${esc(whShort(f.it))}<span class="k">${esc(whStatus(f))}</span></span><span class="v"><span class="mono">${esc(whQ(f.orders.length ? f.ordered : f.delivered, f.it))}</span></span></button></li>`).join('')}</ul>`;
  card.classList.add('on'); $('#stage').classList.add('carded');
}

/* ---------- Recording a movement: lines on this device, to paste into the register's Movements sheet ---------- */
function fillWhForm(k) {
  const ty = $('#wfType'), sel = $('#wfItem'); if (!ty || !WH) return;
  const tv = ty.value || 'delivered', iv = k || sel.value || S.whSel && !S.whSel.startsWith('g:') && S.whSel || WH.items[0].k;
  ty.innerHTML = WH_FORM_TYPES.map(t => `<option value="${t}">${esc(whTypeName(t))}</option>`).join('');
  ty.value = tv;
  sel.innerHTML = WH.groups.map(g => { const xs = WH.items.filter(it => it.g === g.k); return xs.length ? `<optgroup label="${esc(whGroupName(g.k))}">${xs.map(it => `<option value="${esc(it.k)}">${esc(whShort(it))} (${esc(it.k)})</option>`).join('')}</optgroup>` : ''; }).join('');
  sel.value = iv;
  if (!$('#wfDate').value) $('#wfDate').value = isoDay(localToday());
  whFormUnit();
}
function whFormUnit() {
  const it = WH?.items.find(x => x.k === $('#wfItem')?.value); if (!it) return;
  const t = $('#wfType').value;
  $('#wfQtyLab').textContent = `${t === 'count' ? L('Quantity on site', 'الكمية في الموقع') : L('Quantity', 'الكمية')} (${whUnitWord(it.unit, 2)})`;
  $('#wfQty').step = it.unit === 't' ? '0.01' : '1';
}
function addWhDraft() {
  const d = { date: $('#wfDate').value, type: $('#wfType').value, item: $('#wfItem').value, qty: +$('#wfQty').value, ref: $('#wfRef').value.trim(), where: $('#wfWhere').value.trim(), by: $('#wfBy').value.trim(), note: $('#wfNote').value.trim() };
  if (!d.date || !WH_FORM_TYPES.includes(d.type) || !WHF.get(d.item) || !(d.qty >= 0) || $('#wfQty').value === '') { toast(L('Fill in the date, item and quantity.', 'أدخل التاريخ والصنف والكمية.')); return; }
  if (parseIso(d.date) > localToday()) { toast(L('The date is after today.', 'التاريخ بعد اليوم.')); return; }
  WH_DRAFTS.push(d); saveWhDrafts(); try { localStorage.setItem('fur4d.wh.by', d.by); } catch (e) { /* storage blocked */ }
  $('#wfQty').value = ''; $('#wfRef').value = ''; $('#wfWhere').value = ''; $('#wfNote').value = '';
  whRefresh(); paint(); renderModeBody(); renderWhDrafts(); if (S.whSel) renderCard();
  toast(L('Added to the store on this device. Copy the lines to put them in the register.', 'أُضيف إلى المستودع على هذا الجهاز. انسخ الأسطر لإدخالها في السجل.'));
}
const whDraftTsv = () => WH_DRAFTS.map(d => [d.date, WH_XL[d.type], d.item, d.qty, d.ref, d.where, d.by, d.note].map(v => String(v ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'));
function whDraftMsg() {
  return [L('Site warehouse, Al-Furaih Villa: lines for the register', 'مستودع الموقع، فيلا الفريح: أسطر للسجل'), ...WH_DRAFTS.map(d => {
    const it = WHF.get(d.item)?.it; return `- ${fmtD(parseIso(d.date), true)} · ${whTypeName(d.type)} · ${it ? whShort(it) : d.item} (${d.item}) · ${it ? whQ(d.qty, it) : d.qty}${[d.ref, d.where, d.by, d.note].filter(Boolean).map(x => ' · ' + x).join('')}`; })].join('\n');
}
function renderWhDrafts() {
  const out = $('#whDraftOut'); if (!out) return;
  if (!WH_DRAFTS.length) { out.innerHTML = ''; return; } // the lines stay in sight when the form is closed
  out.innerHTML = `<p class="hint" style="margin:10px 0 6px"><b>${esc(L(`${plural(WH_DRAFTS.length, 'line')} on this device, not in the register yet:`, `${cnt(WH_DRAFTS.length, 'line')} على هذا الجهاز وليست في السجل بعد:`))}</b></p>
    <ul class="whmv">${WH_DRAFTS.map(d => { const it = WHF.get(d.item)?.it; return `<li><span class="d mono">${esc(fmtD(parseIso(d.date)))}</span><span class="w">${esc(whTypeName(d.type))} · ${esc(it ? whShort(it) : d.item)} <b class="mono">${esc(it ? whQ(d.qty, it) : d.qty)}</b><span class="k">${[d.ref, d.where, d.by, d.note].filter(Boolean).map(x => `<bdi>${esc(x)}</bdi>`).join(' · ')}</span></span></li>`; }).join('')}</ul>
    <div class="acts-row" style="margin-top:8px"><button class="btn pri" type="button" data-wh-tsv>${L('Copy lines for Excel', 'نسخ الأسطر لـ Excel')}</button><button class="btn" type="button" data-wh-msg>${L('Copy as a message', 'نسخ كرسالة')}</button><button class="btn" type="button" data-wh-clear>${L('Clear', 'مسح')}</button></div>`;
}
function renderWhSec() {
  const sec = $('#whSec'); if (!sec) return;
  sec.hidden = !storeOn();
  if (sec.hidden) return;
  if ($('#whAdd').open) fillWhForm();
  renderWhDrafts();
}

/* ---------- Events ---------- */
const T_COPIED = () => L('List copied. Paste it into WhatsApp, Teams or an email.', 'نُسخت القائمة. الصقها في واتساب أو Teams أو بريد إلكتروني.');
const T_NOCOPY = () => L('Copy did not work in this browser.', 'لم ينجح النسخ في هذا المتصفح.');
function bind() {
  document.querySelector('.tabs').addEventListener('click', e => {
    if (e.target.closest('#bMore')) { openMore(); return; }
    const b = e.target.closest('button[data-view]'); if (!b) return;
    setView(b.dataset.view);
    const tb = b.closest('.tabs'); if (tb.scrollWidth > tb.clientWidth + 1) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); // phones: the tab row scrolls
  });
  $('#moreMenu').addEventListener('click', e => { const b = e.target.closest('button[data-view]'); if (b) { setView(b.dataset.view); $('#bMore').focus({ preventScroll: true }); } });
  $('#moreMenu').addEventListener('keydown', e => {
    const items = [...$('#moreMenu').querySelectorAll('button:not([hidden])')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); items[e.key === 'Home' ? 0 : items.length - 1].focus(); }
    else if (e.key === 'Tab') closeMore();
  });
  document.addEventListener('pointerdown', e => { if (!$('#moreMenu').hidden && !e.target.closest('#moreMenu,#bMore')) closeMore(); });
  window.addEventListener('resize', closeMore);
  $('#legend').addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) toggleLegend(li.dataset.k); });
  $('#modeBody').addEventListener('toggle', e => { const d = e.target; if (d.matches?.('details[data-cf]')) { if (d.open) COST_OPEN.add(d.dataset.cf); else COST_OPEN.delete(d.dataset.cf); } }, true); // cost view: keep opened floors open
  $('#stamp').addEventListener('click', e => {
    const b = e.target.closest('button[data-k]'); if (b) { toggleLegend(b.dataset.k); return; }
    const dz = e.target.closest('button[data-disc]');
    if (dz && MEP) { const k = dz.dataset.disc; if (S.mepOff.has(k)) S.mepOff.delete(k); else S.mepOff.add(k); if (S.mepSel >= 0 && MEP.discs[MEP.els[S.mepSel].d].k === k) select(-1); paint(); renderCoordSec(); saveHash(); return; }
    if (e.target.closest('button[data-strsee]')) { S.strSee = !S.strSee; paint(); saveHash(); }
    if (e.target.closest('button[data-cslv]')) { S.cSlvOff = !S.cSlvOff; if (S.selSleeve >= 0) { S.selSleeve = -1; renderCard(); } paint(); saveHash(); }
  });
  $('#kpis').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-view-go]')) { e.preventDefault(); e.target.click(); } });
  $('#legend').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li[data-k]')) { e.preventDefault(); e.target.click(); } });
  $('#pbar').addEventListener('click', e => { const b = e.target.closest('button[data-ptab]'); if (b) setPanelTab(b.dataset.ptab); });
  $('#pbar').addEventListener('keydown', e => {
    const tabs = [...document.querySelectorAll('#pbar [data-ptab]')].filter(b => !b.hidden);
    const i = tabs.findIndex(b => b.dataset.ptab === S.ptab), fwd = AR() ? 'ArrowLeft' : 'ArrowRight', back = AR() ? 'ArrowRight' : 'ArrowLeft';
    const j = e.key === fwd ? (i + 1) % tabs.length : e.key === back ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (j < 0) return; e.preventDefault(); setPanelTab(tabs[j].dataset.ptab, { focus: true });
  });
  $('#panel').addEventListener('click', async e => {
    const t = e.target;
    // the warehouse
    const whb = t.closest('button[data-wh]');
    if (whb) { const k = whb.dataset.wh; if (S.whSel === k) { select(-1); return; } whSelect(k, true); showStage(); return; }
    const rbd = t.closest('button[data-rbdia]'); // the Virtual warehouse: one diameter
    if (rbd) { const d = +rbd.dataset.rbdia || null; S.rbDia = d && S.rbDia !== d ? d : null; paint(); renderModeBody(); saveHash(); return; }
    const rbg = t.closest('[data-rbgo]');
    if (rbg) { S.rbDia = +rbg.dataset.rbgo || null; setView('virtual'); showStage(); return; }
    const wha = t.closest('[data-wh-add]');
    if (wha) { e.preventDefault(); const d = $('#whAdd'); d.open = true; fillWhForm(wha.dataset.whAdd || undefined); $('#whSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#wfQty').focus({ preventScroll: true }), 350); return; }
    if (t.closest('button[data-wh-copy]')) { const ok = await copyText(whCopyText()); toast(ok ? T_COPIED() : T_NOCOPY()); return; }
    if (t.closest('button[data-wh-tsv]')) { const ok = await copyText(whDraftTsv().join('\n')); toast(ok ? L('Copied. In the register, click column A of the first empty row of the Movements sheet and paste.', 'تم النسخ. في السجل اضغط العمود A في أول صف فارغ من ورقة Movements والصق.') : T_NOCOPY()); return; }
    if (t.closest('button[data-wh-msg]')) { const ok = await copyText(whDraftMsg()); toast(ok ? T_COPIED() : T_NOCOPY()); return; }
    if (t.closest('button[data-wh-clear]')) { WH_DRAFTS = []; saveWhDrafts(); whRefresh(); paint(); renderModeBody(); renderWhDrafts(); renderCard(); toast(L('Lines cleared from this device.', 'مُسحت الأسطر من هذا الجهاز.')); return; }
    const open = t.closest('[data-open]');
    if (open) { e.preventDefault(); const d = document.getElementById(open.dataset.open); setPanelTab(tabOf(d) || S.ptab); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const pb = t.closest('button[data-pb]');
    if (pb) { showProblem(pb.dataset.pb); return; }
    const vg = t.closest('[data-view-go]');
    if (vg) { setView(vg.dataset.viewGo); return; }
    if (t.closest('[data-clear]')) { clearFocus(); return; }
    const win = t.closest('button[data-win]');
    if (win) { S.win = win.dataset.win; renderModeBody(); paint(); saveHash(); return; }
    if (t.closest('button[data-copy]')) { const ok = await copyText(listText()); toast(ok ? T_COPIED() : T_NOCOPY()); return; }
    if (t.closest('button[data-delays]')) { toggleDelays(); return; }
    if (t.closest('button[data-changes]')) { setView('done'); return; }
    if (t.closest('button[data-copy-week]')) { if (!PREV || PREV.forDate !== DATA.dataDate) await loadPrev(); const ok = await copyText(weeklyText()); toast(ok ? T_COPIED() : T_NOCOPY()); return; }
    if (t.closest('button[data-svsoon]')) { setSvSoon(!S.svSoon); return; }
    if (t.closest('button[data-copy-sleeves]')) { const ok = await copyText(sleevesText()); toast(ok ? T_COPIED() : T_NOCOPY()); return; }
    if (t.closest('button[data-copy-delays]')) { const ok = await copyText(delaysText()); toast(ok ? T_COPIED() : T_NOCOPY()); return; }
    if (t.closest('[data-retry]')) { e.preventDefault(); toast(L('Trying the plan dashboard again…', 'جارٍ إعادة محاولة قراءة لوحة متابعة الخطة…')); refresh(true); return; }
    if (t.closest('[data-howto]')) { e.preventDefault(); openHow(); return; }
    if (t.closest('[data-tour]')) { e.preventDefault(); openGuide(0); return; }
    const os = t.closest('[data-open-sec]');
    if (os) { e.preventDefault(); const sec = document.getElementById(os.dataset.openSec); setPanelTab(tabOf(sec) || S.ptab); sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const pf = t.closest('button[data-pfloor]');
    if (pf) { const k = pf.dataset.pfloor; S.floor = S.floor === k ? 'ALL' : k; renderFloors(); renderFloorProgress(); if (S.mode === 'cost') renderModeBody(); paint(); saveHash(); if (coordOn()) { renderCoordSec(); coordFly(); } showStage(); return; }
    if (t.closest('[data-mepall]')) { S.mepSys = null; S.mepCol = null; paint(); renderCoordSec(); renderCard(); return; }
    if (t.closest('[data-mepretry]')) { renderAll(); return; }
    if (t.closest('button[data-draft-copy]')) { const ok = await copyText(draftLines().join('\n')); toast(ok ? L('Copied. Paste at the end of site-updates.csv on GitHub.', 'تم النسخ. الصقه في نهاية site-updates.csv على GitHub.') : T_NOCOPY()); return; }
    if (t.closest('button[data-draft-dl]')) { downloadSiteFile(); return; }
    if (t.closest('button[data-draft-clear]')) { clearDrafts(); return; }
    const kd = t.closest('button[data-keydate]');
    if (kd) { S.t = Math.max(DATA.start, Math.min(DATA.end, +kd.dataset.keydate)); setView('time'); showStage(); return; }
    const act = t.closest('button[data-act]');
    if (act) { focusAct(act.dataset.act); showStage(); return; }
    const item = t.closest('button[data-item]');
    if (item) { const k = item.dataset.item; if (S.focusItem === k) { clearFocus(); return; } if (S.mode === 'cost' && S.sel >= 0) { S.sel = -1; paintSelection(); } focusItems([k], itemLabel(WORK[k]), { item: k }); showStage(); return; }
    const site = t.closest('button[data-site]');
    if (site) {
      const i = +site.dataset.site; if (S.focusSite === i) { clearFocus(); return; }
      const u = DATA.siteActive[i]; const ids = Object.keys(u.progress).map(k => k.startsWith('FUR.') ? k : 'FUR.M.C.' + k);
      const keys = uniq(ids.flatMap(id => itemsOfAct(id)).filter(w => w.els.length).map(w => w.key));
      if (!keys.length) { toast(L('This update has no elements in the structural model.', 'لا توجد لهذا التحديث عناصر في النموذج الإنشائي.')); return; }
      focusItems(keys, `${L('Site update', 'تحديث الموقع')} ${fmtD(u.t)}`, { site: i }); showStage(); return;
    }
  });
  $('#siteForm').addEventListener('submit', e => { e.preventDefault(); addDraft(); });
  $('#siteAdd').addEventListener('toggle', () => { if ($('#siteAdd').open) fillSiteForm(); });
  $('#callouts').addEventListener('click', e => {
    const b = e.target.closest('[data-pin]'); if (!b) return;
    const k = b.dataset.pin; focusItems([k], itemLabel(WORK[k]), { item: k });
  });
  const copyLink = async () => {
    const ok = await copyText(shareUrl());
    toast(!ok ? T_NOCOPY() : topLevel && /^https?:/.test(location.href) ? L('Link to this view copied.', 'نُسخ رابط هذا العرض.') : L('Link copied. It opens this view once the 5D is on GitHub.', 'نُسخ الرابط. سيفتح هذا العرض بعد رفع النموذج على GitHub.'));
  };
  three.controls.addEventListener('end', saveHash);
  $('#panel').addEventListener('change', e => {
  });
  $('#floors').addEventListener('click', e => {
    const fl = e.target.closest('button[data-floor]'); if (!fl) return;
    S.floor = fl.dataset.floor;
    if (coordOn() && S.selSleeve >= 0 && !(coordSlvOn() && slvFloor(S.selSleeve) === S.floor)) { S.selSleeve = -1; renderCard(); }
    renderFloors(); renderFloorProgress(); paint(); saveHash(); if (coordOn()) { renderCoordSec(); coordFly(); }
  });
  $('#tOnly').addEventListener('change', e => { S.only = e.target.checked; renderFloors(); paint(); saveHash(); });
  $('#tPlan').addEventListener('change', e => { fitView(e.target.checked ? 'top' : '3d'); });
  $('#card').addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { select(-1); return; }
    const wl = e.target.closest('[data-wh-link]'); if (wl) { whToggleLink(wl.dataset.whLink); return; }
    const wa = e.target.closest('[data-wh-add]'); if (wa) { const d = $('#whAdd'); d.open = true; fillWhForm(wa.dataset.whAdd); setPanelTab('sum'); $('#whSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#wfQty').focus({ preventScroll: true }), 350); return; }
    const wi = e.target.closest('[data-wh]'); if (wi) { whSelect(wi.dataset.wh, true); return; }
    const rg = e.target.closest('[data-rbgo]'); if (rg) { S.rbDia = +rg.dataset.rbgo || null; setView('virtual'); return; }
    const ms = e.target.closest('[data-mepsys]'); if (ms) { const v = +ms.dataset.mepsys; S.mepSys = S.mepSys === v ? null : v; S.mepCol = null; paint(); renderCard(); renderCoordSec(); return; }
    const cl = e.target.closest('[data-copy-svline]'); if (cl) { copyText(cl.dataset.copySvline).then(ok => toast(ok ? L('Line copied. Paste it at the end of sleeves.csv.', 'نُسخ السطر. الصقه في نهاية sleeves.csv.') : T_NOCOPY())); return; }
    const iso = e.target.closest('[data-isolate]'); if (iso) { const k = iso.dataset.isolate; focusItems([k], itemLabel(WORK[k]), { item: k }); return; }
    const up = e.target.closest('[data-update]'); if (up) { openSiteForm(up.dataset.update); return; }
    if (e.target.closest('[data-clear]')) { clearFocus(); }
  });
  $('#bFit').addEventListener('click', () => { clearFocus(); select(-1); $('#tPlan').checked = false; if (storeOn()) { S.whLink = null; paint(); renderStamp(); whFly(null); } else fitView('3d'); });
  $('#whTags').addEventListener('click', e => { const b = e.target.closest('button[data-whk]'); if (b) { if (S.whSel === b.dataset.whk) select(-1); else whSelect(b.dataset.whk); } });
  $('#whForm').addEventListener('submit', e => { e.preventDefault(); addWhDraft(); });
  $('#whAdd').addEventListener('toggle', () => { if ($('#whAdd').open) { fillWhForm(); if (!$('#wfBy').value) try { $('#wfBy').value = localStorage.getItem('fur4d.wh.by') || ''; } catch (x) { /* storage blocked */ } } });
  $('#wfItem').addEventListener('change', whFormUnit); $('#wfType').addEventListener('change', whFormUnit);
  $('#modeBody').addEventListener('toggle', e => { const d = e.target; if (d.matches?.('details[data-whg]')) { if (d.open) WH_OPEN.add(d.dataset.whg); else WH_OPEN.delete(d.dataset.whg); } }, true); // warehouse: keep opened groups open
  $('#bExport').addEventListener('click', openExport);
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-close-dlg]')) { d.close(); return; } // a click on the dark backdrop closes it too
    const ex = e.target.closest('[data-ex]'); if (ex && !ex.disabled) exportAs(ex.dataset.ex);
    if (e.target.closest('[data-print-how]')) printHow();
    if (e.target.closest('[data-link]')) copyLink();
    if (e.target.closest('[data-tour]')) { e.preventDefault(); d.close(); openGuide(0); }
  });
  const q = $('#q');
  q.addEventListener('input', () => {
    const s = q.value.trim().toLowerCase();
    if (s.length < 2) { $('#qres').innerHTML = ''; return; }
    const hits = [...DATA.acts.values()].filter(a => a.id.toLowerCase().includes(s) || a.name.toLowerCase().includes(s) || (actNameAr(a.name) || '').includes(q.value.trim())).slice(0, 8);
    $('#qres').innerHTML = hits.length ? hits.map(a => actRow(a)).join('') : `<li class="empty">${L('No activity matches.', 'لا يوجد نشاط مطابق.')}</li>`;
  });
  $('#play').addEventListener('click', () => play(!S.playing));
  $('#tlRange').addEventListener('input', e => { play(false); setT(DATA.start + (+e.target.value) * DAY); });
  document.querySelector('.tl .sp').addEventListener('click', e => {
    const b = e.target.closest('button[data-jump]'); if (!b) return; play(false);
    const j = b.dataset.jump;
    setT({ start: DATA.start, end: DATA.end, data: DATA.dataDate, today: localToday(), next: S.t + 7 * DAY }[j]);
  });
  $('#guide').addEventListener('click', e => {
    if (e.target.closest('#gClose')) { closeGuide(); return; }
    if (e.target.closest('#gLang')) { setLang(AR() ? 'en' : 'ar'); return; }
    if (e.target.closest('#gNext')) { if (guideStep >= GUIDE.length - 1) closeGuide(); else { guideStep++; showGuideStep(); } return; }
    if (e.target.closest('#gBack')) { if (guideStep === 0) closeGuide(); else { guideStep--; showGuideStep(); } }
  });
  window.addEventListener('keydown', e => {
    if (guideStep >= 0 && e.key === 'Escape') { closeGuide(); return; }
    if (e.key === 'Escape' && !$('#moreMenu').hidden) { closeMore(); $('#bMore').focus({ preventScroll: true }); return; }
    if (document.querySelector('dialog[open]')) return; // Escape closes the open card by itself
    if (e.key === 'Escape') { if (S.sel >= 0 || S.selSleeve >= 0 || S.whSel) select(-1); else if (S.whLink) whToggleLink(S.whLink); else if (S.focus || S.hl || S.legendFilter) clearFocus(); }
    if (S.mode === 'time' && !e.target.closest('input,textarea')) {
      if (e.key === 'ArrowRight') { play(false); setT(S.t + DAY); }
      if (e.key === 'ArrowLeft') { play(false); setT(S.t - DAY); }
    }
  });
}

/* ---------- Language switch ---------- */
let arFont = false;
function loadArFont() { // the Arabic typeface is only fetched when Arabic is chosen
  if (arFont) return; arFont = true;
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);
}
// Static text in the page carries its Arabic in data-ar (and data-ar-title, -placeholder, -aria-label, -alt).
function applyLang() {
  const ar = AR(), root = document.documentElement;
  root.lang = ar ? 'ar' : 'en'; root.dir = ar ? 'rtl' : 'ltr';
  document.title = L('Al-Furaih Villa 5D', 'فيلا الفريح 5D');
  for (const el of document.querySelectorAll('[data-ar]')) {
    if (el.dataset.en == null) el.dataset.en = el.innerHTML;
    el.innerHTML = ar ? el.dataset.ar : el.dataset.en;
  }
  for (const at of ['title', 'placeholder', 'aria-label', 'alt']) for (const el of document.querySelectorAll(`[data-ar-${at}]`)) {
    if (!el.hasAttribute('data-en-' + at)) el.setAttribute('data-en-' + at, el.getAttribute(at) || '');
    el.setAttribute(at, el.getAttribute(ar ? 'data-ar-' + at : 'data-en-' + at));
  }
  for (const el of document.querySelectorAll('[data-lang]')) el.hidden = el.dataset.lang !== LANG;
  const b = $('#bLang'); b.textContent = ar ? 'English' : 'العربية'; b.lang = ar ? 'en' : 'ar'; b.title = ar ? 'Show the 5D in English' : 'اعرض النموذج بالعربية';
  renderThemeBtn();
  if (ar) loadArFont();
}
// Messages read from the site and documents files were written in the old language: read them again.
function reparseFiles() {
  parseSleeveReg();
  if (SITEINFO.file && SITEINFO.text) {
    try { const r = SITEINFO.file.endsWith('.csv') ? siteFromCsv(SITEINFO.text) : siteFromJson(SITEINFO.text); SITEINFO = { ...SITEINFO, problems: r.problems }; }
    catch (e) { SITEINFO = { ...SITEINFO, problems: [L(`The file could not be read: ${e.message}.`, `تعذّرت قراءة الملف: ${e.message}.`)] }; }
  }
  if (DOCS.file && DOCS.text) {
    try { DOCS = { ...DOCS, ...docsFromCsv(DOCS.text) }; }
    catch (e) { DOCS = { ...DOCS, docs: [], problems: [L(`The file could not be read: ${e.message}.`, `تعذّرت قراءة الملف: ${e.message}.`)] }; }
  }
}
function setLang(l) {
  if (l === LANG) return;
  LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* storage blocked */ }
  applyLang();
  if (!DATA || !M || !three) return;
  reparseFiles(); applySite(); CHECKS = computeChecks();
  if (S.focusCheck && S.hl) { const p = [...problemList(), ...plannerList(), ...reminderList()].find(x => x.id === S.focusCheck); if (p?.keys?.length) S.hl = hlOf(p); else { S.hl = null; S.focusCheck = null; } }
  if (S.focusAct) { const a = DATA.acts.get(S.focusAct); if (a) S.focusLabel = `${a.short} ${aName(a)}`; }
  else if (S.focusItem) S.focusLabel = itemLabel(WORK[S.focusItem]);
  else if (S.focusSite != null) { const u = DATA.siteActive[S.focusSite]; if (u) S.focusLabel = `${L('Site update', 'تحديث الموقع')} ${fmtD(u.t)}`; }
  $('#play').setAttribute('aria-label', S.playing ? L('Pause', 'إيقاف مؤقت') : L('Play', 'تشغيل'));
  renderAll(); renderMapping(); renderFoot();
  if ($('#siteAdd').open) fillSiteForm();
  if ($('#q').value.trim().length >= 2) $('#q').dispatchEvent(new Event('input'));
  if (guideStep >= 0) showGuideStep();
  placeTags(); three.need = true;
}

/* ---------- First-time guide: three short steps, shown once on each device ---------- */
const GUIDE_KEY = 'fur4d.guide.v11';
let guideStep = -1, guideBack = null, guideSeenHere = false;
const GUIDE = [
  { target: () => $('#stage'), title: () => L('Turn and zoom the building', 'دوّر المبنى وكبّره'),
    body: () => L('Drag to turn it. Scroll or pinch to zoom, and drag with the right button or two fingers to move it. The floor buttons on the model show the building up to one floor.',
      'اسحب لتدويره. استخدم عجلة الفأرة أو إصبعين للتكبير، واسحب بالزر الأيمن أو بإصبعين لتحريكه. أزرار الأدوار على النموذج تعرض المبنى حتى دور معيّن.') },
  { target: () => $('.tabs'), title: () => L('Pick a view', 'اختر طريقة العرض'),
    body: () => L("Next 3 weeks opens first: what is built in green, the coming weeks in blue, overdue work in red. Site now shows what is built today, and Next week only next week's work. More views has Last week, MEP sleeves, Plan vs actual, the 4D timeline and Coordination. The key on the model explains each colour: tap one to show only those.",
      '«الأسابيع الثلاثة القادمة» يُفتح أولاً: المنفّذ بالأخضر، والأسابيع القادمة بالأزرق، والمتأخر بالأحمر. «الموقع الآن» يعرض ما نُفّذ حتى اليوم، و«الأسبوع القادم» أعمال الأسبوع القادم فقط. وفي «عروض أخرى»: الأسبوع الماضي، وجلب MEP، والمخطط والفعلي، والخط الزمني 4D، والتنسيق. ويشرح المفتاح على النموذج كل لون: اضغط على أي لون لإظهار عناصره فقط.') },
  { target: () => $('#pbar'), title: () => L('The side panel', 'اللوحة الجانبية'),
    body: () => L('Summary has three headline figures, the problems to look at (Show puts one on the model) and the list for the view on the model. Progress has the S-curve and what changed. Details has the colours, site updates, search and how the 5D is kept up to date.',
      '«الملخص» فيه ثلاثة أرقام رئيسية، والمشكلات التي تحتاج متابعة (زر «اعرض» يُظهر كل واحدة على النموذج)، وقائمة العرض الحالي. «الإنجاز» فيه منحنى S وما تغيّر. «التفاصيل» فيه الألوان وتحديثات الموقع والبحث وطريقة إبقاء النموذج محدّثاً.') },
  { target: () => $('#stage'), title: () => L('Tap any element', 'اضغط على أي عنصر'),
    body: () => L('Tap a column, beam or slab to see its activities, dates and progress, with WIR, MIR and photo links. Reset brings the whole building back.',
      'اضغط على عمود أو كمرة أو بلاطة لترى أنشطتها وتواريخها ونسبة إنجازها، مع روابط طلبات الفحص WIR وMIR والصور. زر «إعادة الضبط» يعيد المبنى كاملاً.') },
];
function guideSeen() { try { return !!localStorage.getItem(GUIDE_KEY); } catch (e) { return guideSeenHere; } }
function openGuide(i = 0) {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (guideStep < 0) guideBack = document.activeElement;
  guideStep = i; $('#guide').hidden = false;
  showGuideStep();
  window.addEventListener('resize', placeGuide); window.addEventListener('scroll', placeGuide, true);
}
function closeGuide() {
  if (guideStep < 0) return;
  guideStep = -1; $('#guide').hidden = true; guideSeenHere = true;
  try { localStorage.setItem(GUIDE_KEY, 'done'); } catch (e) { /* storage blocked */ }
  window.removeEventListener('resize', placeGuide); window.removeEventListener('scroll', placeGuide, true);
  if (guideBack && guideBack.focus && document.contains(guideBack) && guideBack !== document.body) guideBack.focus({ preventScroll: true });
}
function showGuideStep() {
  const g = GUIDE[guideStep], last = guideStep === GUIDE.length - 1;
  $('#gStep').textContent = L(`Quick tour · ${guideStep + 1} of ${GUIDE.length}`, `جولة سريعة · ${guideStep + 1} من ${GUIDE.length}`);
  $('#gT').textContent = g.title(); $('#gBody').textContent = g.body();
  $('#gBack').textContent = guideStep ? L('Back', 'السابق') : L('Skip', 'تخطٍّ');
  $('#gNext').textContent = last ? L('Done', 'تم') : L('Next', 'التالي');
  const gl = $('#gLang'); gl.textContent = AR() ? 'English' : 'العربية'; gl.lang = AR() ? 'en' : 'ar';
  $('#gClose').setAttribute('aria-label', L('Close the tour', 'إغلاق الجولة'));
  const t = g.target();
  if (narrow() && t) { const r = t.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) t.scrollIntoView({ block: r.height > innerHeight * 0.6 ? 'start' : 'center' }); }
  placeGuide(); requestAnimationFrame(placeGuide);
  $('#gNext').focus({ preventScroll: true });
}
function placeGuide() {
  if (guideStep < 0) return;
  const g = GUIDE[guideStep], t = g.target(); if (!t) return;
  const vw = document.documentElement.clientWidth, vh = innerHeight, r = t.getBoundingClientRect(), pad = 5;
  const ring = $('#gRing'), card = $('#gCard');
  const x0 = Math.max(3, r.left - pad), y0 = Math.max(3, r.top - pad), x1 = Math.min(vw - 3, r.right + pad), y1 = Math.min(vh - 3, r.bottom + pad);
  ring.hidden = y1 - y0 < 8;
  Object.assign(ring.style, { left: x0 + 'px', top: y0 + 'px', width: Math.max(0, x1 - x0) + 'px', height: Math.max(0, y1 - y0) + 'px' });
  const ex = g.extra ? g.extra() : null, r2 = $('#gRing2');
  const q = ex && !ex.hidden ? ex.getBoundingClientRect() : null;
  r2.hidden = !q || !q.width || q.bottom < 0 || q.top > vh;
  if (!r2.hidden) Object.assign(r2.style, { left: q.left - 4 + 'px', top: q.top - 4 + 'px', width: q.width + 8 + 'px', height: q.height + 8 + 'px' });
  const cw = card.offsetWidth, ch = card.offsetHeight; let x, y;
  if (r.width > vw * 0.45 && r.height > vh * 0.35) { // the model: the card sits inside it, at the bottom
    x = r.left + (r.width - cw) / 2; y = Math.min(r.bottom, vh) - ch - 18;
  } else {
    const side = AR() ? r.left - cw - 18 : r.right + 18;
    if (!narrow() && (AR() ? side >= 8 : side + cw <= vw - 8)) { x = side; y = r.top - 10; }
    else { x = r.left + (r.width - cw) / 2; y = r.bottom + 14; if (y + ch > vh - 8) y = r.top - ch - 14; }
  }
  card.style.left = Math.max(8, Math.min(vw - cw - 8, x)) + 'px'; card.style.top = Math.max(8, Math.min(vh - ch - 8, y)) + 'px';
}

/* ---------- Live refresh ---------- */
async function refresh(asked = false) {
  const [r, site, docs, sreg, wh] = await Promise.all([loadLive(), loadSiteFile(), loadDocsFile(), loadSleeveReg(), loadWarehouse()]);
  if (wh && JSON.stringify(wh) !== JSON.stringify(WH)) { WH = wh; whRefresh(); if (storeOn() || virtOn()) { paint(); renderModeBody(); renderCard(); } renderViewBar(); }
  const siteChanged = site.text !== SITEINFO.text || docs.text !== DOCS.text || sreg.text !== SLV.text;
  DOCS = docs; Object.assign(SLV, sreg); parseSleeveReg();
  let next = null;
  if (r.D) { saveLastGood(r.D, r.source); next = prepData(r.D, true, r.source); }
  const recovered = !!next && !!DATA.fail;
  const dashChanged = !!next && (next.hash !== DATA.hash || recovered || !DATA.live);
  if (!next && (DATA.live || DATA.fail || liveExpected())) {
    // could not read the programme this time: keep what is on screen and say so
    DATA.fail = { ...r, at: DATA.fail?.at || Date.now(), last: Date.now() };
  }
  if (dashChanged || siteChanged) {
    if (dashChanged) { const newWeek = next.dataDate !== DATA.dataDate; DATA = next; prepCost(); if (newWeek) { PREV = null; loadPrev().then(() => { renderChanges(); renderKeyDates(); if (S.mode === 'status') { renderModeBody(); paint(); } }); } }
    SITE = site.updates; SITEINFO = site; applySite(); CHECKS = computeChecks();
    if (WH) whRefresh(); // the steel used follows the plan
    S.t = Math.max(DATA.start, Math.min(DATA.end, S.t ?? DATA.asOf));
    renderAll(); renderFoot();
    if ($('#siteAdd').open) fillSiteForm();
    toast(recovered ? L(`Plan dashboard reached again · data date ${fmtD(DATA.dataDate, true)}`, `عادت لوحة متابعة الخطة · تاريخ البيانات ${fmtD(DATA.dataDate, true)}`) : dashChanged ? L(`Plan dashboard updated · data date ${fmtD(DATA.dataDate, true)}`, `حُدّثت لوحة متابعة الخطة · تاريخ البيانات ${fmtD(DATA.dataDate, true)}`) : L('Site updates changed', 'تغيّرت تحديثات الموقع'));
  } else {
    if (next) DATA.checked = next.checked;
    renderSource(); renderHealth();
    if (asked) toast(next ? L('Programme read: no change.', 'قُرئت البرنامج الزمني: لا تغيير.') : !(DATA.live || DATA.fail || liveExpected()) ? L('This link shows the copy saved with the 5D. The GitHub link reads the programme live.', 'هذا الرابط يعرض النسخة المحفوظة مع النموذج. رابط GitHub يقرأ البرنامج الزمني مباشرة.') : L('The programme still cannot be read. Showing the last good data.', 'ما زالت قراءة البرنامج الزمني متعذّرة. تُعرض آخر بيانات سليمة.'));
  }
}

/* ---------- Start ---------- */
async function main() {
  const msg = $('#msg'), bar = $('#msgBar'), lab = $('#msgLab');
  const T = { t0: performance.now() }; window.__4d.t0 = T.t0;
  const step = (f, text) => { bar.style.width = Math.round(f * 100) + '%'; if (text) lab.textContent = text; };
  try {
    const [model, data, site, docs, sleeves, sreg, wh, rb] = await Promise.all([
      loadModel(f => step(f * 0.85, `${L('Loading the structure…', 'جارٍ تحميل الهيكل…')} ${Math.round(f * 100)}%`)).then(m => { T.model = performance.now(); return m; }),
      loadData().then(d => { T.data = performance.now(); return d; }),
      loadSiteFile(),
      loadDocsFile(),
      loadSleeves(),
      loadSleeveReg(),
      loadWarehouse(),
      loadRebar(),
    ]);
    if (wh) { WH = wh; WH_DRAFTS = loadWhDrafts(); }
    M = model; DATA = data; SITE = site.updates; SITEINFO = site; DOCS = docs; DRAFTS = loadDrafts();
    prepSweep(); prepCost();
    Object.assign(SLV, sleeves, sreg); placeSleeves(); parseSleeveReg();
    step(0.9, L('Building the 3D view…', 'جارٍ تجهيز العرض ثلاثي الأبعاد…'));
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    applySite(); CHECKS = computeChecks(); S.t = DATA.asOf;
    if (rb) { RB = rb; prepRebar(); }
    if (WH) WHF = whFigures(); // after the plan and the rebar model: the steel used is what the plan has fixed
    initThree(); buildSleeveMesh(); T.three = performance.now();
    const cam = readHash();
    if (S.changeFocus) await loadPrev();
    bind(); renderMapping(); renderFoot(); renderAll();
    setPanelTab('sum', { keepScroll: true });
    if (cam) moveCamera(new THREE.Vector3(cam[0], cam[1], cam[2]), new THREE.Vector3(cam[3], cam[4], cam[5]), false);
    else if (storeOn()) whFly(S.whSel && !S.whSel.startsWith('g:') && !S.whLink ? S.whSel : null);
    else if (pinsOn() && S.pins?.length && /[#&](view|focus)=/.test(location.hash)) flyToElements(S.pins.flatMap(o => o.w.els)); // a shared view; the plain link shows the whole building
    msg.hidden = true; T.ready = performance.now();
    window.__4d.timing = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v - T.t0)]));
    if (DATA.live || DATA.fail || liveExpected()) setInterval(refresh, REFRESH_MINUTES * 60000);
    if (!PREV) setTimeout(() => loadPrev().then(() => { renderChanges(); renderKeyDates(); if (S.mode === 'status') renderModeBody(); }), 1200); // for "What changed this week"
    if (!guideSeen()) setTimeout(() => { if (guideStep < 0 && !document.querySelector('dialog[open]')) openGuide(0); }, 700);
  } catch (err) {
    console.error(err);
    msg.hidden = false;
    msg.innerHTML = `<p><b>${L('The 5D view could not open', 'تعذّر فتح النموذج')}</b>${esc(err.message || String(err))}</p>`;
  }
}
let refreshing = false;
async function refreshNow() {
  if (refreshing || !DATA || !M || !three) return;
  refreshing = true; const b = $('#bRefresh'); b.setAttribute('aria-busy', 'true');
  try { await refresh(true); } catch (e) { console.error(e); } finally { refreshing = false; b.removeAttribute('aria-busy'); }
}
$('#top').addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#bLang')) { setLang(AR() ? 'en' : 'ar'); return; }
  if (t.closest('#bTheme')) { setTheme(THEME === 'dark' ? 'light' : 'dark'); return; }
  if (t.closest('#bRefresh')) refreshNow();
});
window.__4d = { S, get MEP() { return MEP; }, selectMep, coordFly, get three() { return three; }, get DATA() { return DATA; }, get PREV() { return PREV; }, get M() { return M; }, get CHECKS() { return CHECKS; }, WORK, select, selectSleeve, refresh, setLang, setTheme, openGuide, setPanelTab, curView, setView, problemList, plannerList, reminderList, costFig, get WH() { return WH; }, get WHF() { return WHF; }, get whYard() { return whYard; }, whSelect, whUnits, whFly, get RB() { return RB; }, get RBG() { return RBG; }, rbFigures, rbLedger, ccFigures, rtAmt, wirIdx, toggleLegend, concreteCast, linked, windows, plannedAt };
applyLang();
main();
