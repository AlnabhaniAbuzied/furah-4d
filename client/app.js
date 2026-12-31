/* Al-Furaih Villa: the client's progress page (v2, 8 Dec 2026).
   Reads the team 5D's programme (../programme.json: the floor-order programme with the planner's progress) and its
   structural model (../model.json). The plan in seven parts: start-up (site set-up, shop drawings, procurement),
   five structural milestones (the basement with its foundations and walls, then each floor's frame, then the roof)
   and handover. Percentages only (13 Dec 2026: no money on the page or in its data files; each activity counts by
   its share of the plan, in points out of 100, field w in a release). Site photos come from photos.json beside
   this page. The building stands on its site (site.js): excavation, hoarding, cabins, crane, machines and workers,
   which follow the programme's dates; machines and people are illustrative. So is the slab formwork: props stand
   under each slab from the day its formwork goes up to the day the programme removes it.
   v3 (13 Dec 2026): the site is the real plot from the survey (SURVEY: plot, street, side street opposite, planters;
   local metres only), a compass, and the Final look (final.js): the villa as designed, from the architectural model
   (named by releases.json as finalLook; it is the client's design, so it is published only behind the client's code), with a slider from
   today's structure to the finished villa.
   v3.1 (13 Dec 2026): the real surroundings, when releases.json names them (siteContext): every plot round the villa
   with its wall and house, and the streets between them. They show where the villa is, so, like the design, they are
   published only behind the client's code; without them the site keeps its plain neighbours.
   The design's pictures (renders.json, named by releases.json as renders; private the same way): a short intro on the
   first visit after each update (the villa outside, a few rooms, the progress), with Skip, then the structure builds up
   to today; and in the Final look a strip of the pictures that opens them full screen.
   v3.2 (13 Dec 2026): no money: percentages only (Nabhani). Inside, floor by floor: the Final look cut at a floor
   (rooms.json, named by releases.json as rooms; private the same way), its rooms named, a room's pictures on a tap.
   v4 (13 Dec 2026): four places, light first. Today: one sentence on what was finished and what comes next, the
   handover date, the stages in a line, the newest site photo. Site: the 3D in three states (built, new since the last
   update, still to come) with the photos taken near the slider's date under it, then the milestones. Your villa: the
   design's pictures, large and in groups, then the Final look and its floors (the 3D moves there while it is open).
   Reports: the reports issued to the client, to open or print. The printed report is as before. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSite } from './site.js';

const FILES = { releases: 'data/releases.json', model: 'data/model.json', photos: './photos.json', arc: null, context: null, renders: null, rooms: null, project: null, // arc: the Final look's model, context: the surroundings, renders: the design's pictures, rooms: the villa's rooms, project: the parties for the report, when releases.json names them
  programme: '../programme.json', prev: '../programme-prev.json', teamModel: '../model.json' }; // the team 5D's files: used only while the page has no release
const MODEL_BYTES = 1065108; // the team model.json; a release says the size of its own copy (modelBytes)
let modelExpect = MODEL_BYTES;
const DAY = 86400000;
const GROUND = -0.5; // street level in the model (Revit level STREET LEVEL)
/* The site from the survey (13 Dec 2026) in the model's own metres (Revit X, Y: the street side is Y = 0, the plot's
   west corner X = 0): the 22.0 x 25.5 m plot, the 15 m street (2 m pavements), the side street that ends opposite
   (its property lines and the ends of its corner splays, with their depth into it), and where the design has its
   planters. Local metres only: no coordinates, plot or plan numbers. North: the street side faces N25.5°W. */
const SURVEY = {
  plot: { x0: -21.88, x1: 0.12, y0: 0, y1: 25.5 },
  street: { pavement: 2, carriage: 11, width: 15 },
  side: { x0: -18.61, x1: -4.17, l: -20.83, r: -0.54, dl: 2.02, dr: 3.45 },
  floors: { east: 3, west: 3, rear: 2 },  // the neighbours' storeys (from the site photos and the renders; to confirm)
  trees: [{ X: -8.43, Y: 2.85, Z: 0.11, kind: 'tree' }, { X: -14.8, Y: 1.3, Z: -0.03, kind: 'palm' }, { X: -13.2, Y: 1.4, Z: -0.03, kind: 'palm' }, { X: -19.5, Y: 2.8, Z: -0.33, kind: 'palm' }],
};
const NORTH = { x: -0.42988, z: 0.90288 }; // true north in the scene (x, z), from the model's survey point
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
};
const hashArgs = () => new URLSearchParams(location.hash.slice(1));
const OPENED = hashArgs(); // the link as it was opened: "print" and "intro" are read from it, because the page rewrites its link once the place is set

/* ---------- language, theme, formats ---------- */
let LANG = (() => { const h = hashArgs().get('lang'); if (h === 'ar' || h === 'en') return h; return store.get('furClient.lang') === 'ar' ? 'ar' : 'en'; })();
const AR = () => LANG === 'ar';
const L = (en, ar) => (AR() && ar != null ? ar : en);
const LOC = () => (AR() ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
let THEME = store.get('furClient.theme') === 'dark' ? 'dark' : 'light'; // light first (v4)
const T = {
  app: ['Al-Furaih Villa', 'فيلا الفريح'], cl: ['Progress', 'تقرير الإنجاز'], hDate: ['Progress date', 'تاريخ الإنجاز'], hDone: ['Done', 'المنجز'],
  hFin: ['Handover', 'التسليم'], present: ['Present', 'عرض'], msHead: ['Milestones', 'المراحل'], msHint: ['Tap one to see it on the model', 'اضغط على مرحلة لعرضها على النموذج'],
  nextHead: ['Next 3 weeks', 'الأسابيع الثلاثة القادمة'], repHead: ['Reports', 'التقارير'], repHint: ['Every update, ready to print', 'كل تحديث جاهز للطباعة'],
  cProgress: ['Progress', 'الإنجاز'],
  cMilestone: ['Milestones', 'المراحل'], reset: ['Reset view', 'إعادة العرض'], print: ['Print', 'طباعة'], toStart: ['Start', 'البداية'],
  toToday: ['Progress date', 'تاريخ الإنجاز'], toEnd: ['Handover', 'التسليم'], exit: ['Exit', 'خروج'], loading: ['Loading the model', 'جارٍ تحميل النموذج'],
  finalToday: ['Today', 'اليوم'], finalDone: ['Finished', 'بعد الاكتمال'],
  navToday: ['Today', 'اليوم'], navSite: ['Site', 'الموقع'], navVilla: ['Your villa', 'فيلتك'], navReports: ['Reports', 'التقارير'],
  phHead: ['Site photos', 'صور الموقع'], repLede: ['Every report stays here, to open again or to print.', 'يبقى كل تقرير هنا، يمكن فتحه من جديد أو طباعته.'],
  display: ['Display', 'المظهر'], vl3dHead: ['From today to finished', 'من اليوم إلى الاكتمال'],
  vl3dSub: ["Move the slider to watch the villa grow from today's structure. Choose a floor to look inside.", 'حرّك الشريط لمشاهدة الفيلا تكتمل انطلاقًا من هيكل اليوم. اختر دورًا لرؤيته من الداخل.'],
  vlWait: ['Loading the 3D…', 'جارٍ تحميل النموذج…'],
};
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseDash(s) { const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/.exec(String(s || '').trim()); if (!m) return null; const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return Date.UTC(y, MON[m[2].toLowerCase()], +m[1]); }
function parseIso(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
function parseActDate(s) { const t = parseIso(s); return t != null ? t : parseDash(String(s || '').trim().replace(/\s*[A*]$/i, '')); }
const isoOf = t => new Date(t).toISOString().slice(0, 10);
const fmtD = (t, y) => (t == null || !isFinite(t) ? '—' : new Date(t).toLocaleDateString(LOC(), { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}), timeZone: 'UTC' }));
const fmtMon = t => new Date(t).toLocaleDateString(LOC(), { month: 'short', timeZone: 'UTC' });
const fmtMY = t => new Date(t).toLocaleDateString(LOC(), { month: 'short', year: 'numeric', timeZone: 'UTC' });
function fmtRange(a, b, y = true) {
  if (a == null) return '—';
  if (b == null || a === b) return fmtD(a, y);
  const x = new Date(a), z = new Date(b);
  if (x.getUTCFullYear() !== z.getUTCFullYear()) return `${fmtD(a, true)} – ${fmtD(b, true)}`;
  if (x.getUTCMonth() === z.getUTCMonth() && !AR()) return `${x.getUTCDate()}–${fmtD(b, y)}`;
  return `${fmtD(a)} – ${fmtD(b, y)}`;
}
function pc(v) { if (v == null || isNaN(v)) return '—'; if (v >= 99.95) return '100%'; if (v > 0 && v < 1) return '<1%'; return `${Math.min(99, Math.round(v))}%`; }
function days(n) { n = Math.abs(Math.round(n)); if (!AR()) return `${n} day${n === 1 ? '' : 's'}`; if (n === 1) return 'يوم واحد'; if (n === 2) return 'يومان'; if (n <= 10) return `${n} أيام`; return `${n} يومًا`; }

/* ---------- the seven parts of the plan ---------- */
const AHEAD_WEEKS = 3; // the look-ahead the client reads: the next three weeks, from today (Nabhani, 16 Dec 2026)
const riyadhDay = () => { const d = new Date(Date.now() + 3 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
// the look-ahead starts today, never before the day after the progress date: work the plan has finished before today is not shown as
// coming (Nabhani, 16 Dec 2026: "we want to follow the plan dashboard but also ... be logical"). A report's starts on the day the report
// was issued, the newest one's too: a report does not change once it is issued (Nabhani, 21 Dec 2026: "once we issue and approve a
// report, we fix it with no change, and we move to the report after"). A report still being prepared (draft) counts from today, as the
// page does. AWAY: a report is open over the page.
const lookFrom = (dd = D.dd) => Math.max(dd + DAY, REL?.draft || (isLatest() && !AWAY) ? riyadhDay() : (parseIso(REL?.date) ?? 0));
const repCut = r => Math.max(parseIso(r.date) ?? 0, parseIso(r.dataDate) ?? 0) + DAY; // the last day of the photos of a report without its own list (reportPhotos)
const prevRep = () => (REL && RELS.length ? RELS.filter(r => r.no < REL.no).pop() || null : null); // the report before this one
const repFrom = () => { const p = prevRep(); return p ? parseIso(p.dataDate) : null; }; // Report 1 tells the work from its start; each later one from where the one before it ended (Nabhani, 16 Dec 2026)
let NAMING = 'boq'; // how the model's columns are grouped: by the BOQ sections, or the planner's way (release meta.naming 'planner', from 15 Dec 2026)
let REL = null, RELS = [], PLANHIST = []; // the client update shown, and all of them (client/data/releases.json); the planner's figures by date (its "planner")
// The last of RELS may be a draft: the next report, which each planner update rewrites. The page is live with its figures, and Reports does
// not list it until it is issued, on Nabhani's word (24 Dec 2026: "The next report is Report 2. The only report that was published is report
// 1 ... Report 2 will take over from where Report 1 stopped"). SHOWDRAFT: his private preview lists it too, marked Draft
let SHOWDRAFT = false;
const listedReps = () => RELS.filter(r => !r.draft || SHOWDRAFT);
// RELDATA: the file of the update the page shows. AWAY: while a report opened from Reports shows over the page (its own newest one too, drawn
// as on the day it was issued), the page's own update, to come back to when it closes (Nabhani, 21 Dec 2026: a report opens from the list
// at once, the page does not change)
let RELDATA = null, AWAY = null;
const MS = [
  { k: 'S', name: 'Site set-up, design and procurement', ar: 'تجهيز الموقع والتصاميم والمشتريات', short: 'Start-up', shortAr: 'البدء',
    note: 'Mobilisation, site offices and hoarding, shop drawings for every floor, and ordering the materials.',
    noteAr: 'التجهيز ومكاتب الموقع والسياج، والمخططات التنفيذية لكل الأدوار، وطلب المواد.' },
  { k: '1', n: 1, name: 'Basement, foundations and walls', ar: 'القبو والأساسات والجدران', short: 'Basement', shortAr: 'القبو', pkgs: ['SB', 'B1'], lv: -2.3,
    note: 'Excavation, raft foundation, grade beams, basement walls with their waterproofing, slab on grade, water tank, ramp and stair.',
    noteAr: 'الحفر، واللبشة، والميدات، وجدران القبو مع العزل المائي، والبلاطة الأرضية، وخزان المياه، والمنحدر والدرج.',
    notePl: 'Excavation, raft foundation, grade beams, basement walls with their waterproofing, slab on grade, water tank, the ramp with its columns, and the basement stair.',
    notePlAr: 'الحفر، واللبشة، والميدات، وجدران القبو مع العزل المائي، والبلاطة الأرضية، وخزان المياه، والمنحدر وأعمدته، ودرج القبو.' },
  { k: '2', n: 2, name: 'Ground floor frame', ar: 'هيكل الدور الأرضي', short: 'Ground floor', shortAr: 'الدور الأرضي', pkgs: ['GF'], lv: 1.9,
    note: 'The ground floor slab and beams, and the columns and walls up to the first floor.', noteAr: 'بلاطة وكمرات الدور الأرضي، والأعمدة والجدران حتى الدور الأول.',
    notePl: 'The columns from the basement up to the ground floor, the main stair, and the ground floor slab and beams.', notePlAr: 'الأعمدة من القبو حتى الدور الأرضي، والدرج الرئيسي، وبلاطة وكمرات الدور الأرضي.' },
  { k: '3', n: 3, name: 'First floor frame', ar: 'هيكل الدور الأول', short: 'First floor', shortAr: 'الدور الأول', pkgs: ['1ST'], lv: 5.8,
    note: 'The first floor slab and beams, and the columns and walls up to the second floor.', noteAr: 'بلاطة وكمرات الدور الأول، والأعمدة والجدران حتى الدور الثاني.',
    notePl: 'The columns and walls from the ground floor up to the first floor, and the first floor slab and beams.', notePlAr: 'الأعمدة والجدران من الدور الأرضي حتى الدور الأول، وبلاطة وكمرات الدور الأول.' },
  { k: '4', n: 4, name: 'Second floor frame', ar: 'هيكل الدور الثاني', short: 'Second floor', shortAr: 'الدور الثاني', pkgs: ['2ND'], lv: 9.6,
    note: 'The second floor slab and beams, and the columns up to the roof.', noteAr: 'بلاطة وكمرات الدور الثاني، والأعمدة حتى السطح.',
    notePl: 'The columns and walls from the first floor up to the second floor, and the second floor slab and beams.', notePlAr: 'الأعمدة والجدران من الدور الأول حتى الدور الثاني، وبلاطة وكمرات الدور الثاني.' },
  { k: '5', n: 5, name: 'Roof and parapet', ar: 'السطح والدروة', short: 'Roof', shortAr: 'السطح', pkgs: ['RF'], lv: 12.3,
    note: 'The roof slab, the parapet and the lift walls above the roof.', noteAr: 'بلاطة السطح، والدروة، وجدران المصعد فوق السطح.',
    notePl: 'The columns and walls from the second floor up to the roof, the roof slab, the parapet and the lift walls above the roof.', notePlAr: 'الأعمدة والجدران من الدور الثاني حتى السطح، وبلاطة السطح، والدروة، وجدران المصعد فوق السطح.' },
  { k: 'H', name: 'Handover', ar: 'التسليم', short: 'Handover', shortAr: 'التسليم',
    note: 'As-built drawings, test records, snagging, final clean, demobilisation and taking over.',
    noteAr: 'المخططات النهائية، وتقارير الاختبارات، ومعالجة الملاحظات، والتنظيف النهائي، وإخلاء الموقع، والاستلام.' },
];
MS.forEach((m, i) => { m.i = i; m.model = !!m.pkgs; m.c = m.n ? `--m${m.n}` : '--m0'; });
const MSK = Object.fromEntries(MS.map(m => [m.k, m]));
const STRUCT = MS.filter(m => m.model);
const msName = m => L(m.name, m.ar), msShort = m => L(m.short, m.shortAr), msNote = m => (NAMING === 'planner' && m.notePl ? L(m.notePl, m.notePlAr) : L(m.note, m.noteAr));
const moreWords = n => L(`and ${n} more`, n === 1 ? 'وعمل آخر' : n === 2 ? 'وعملان آخران' : n <= 10 ? `و${n} أعمال أخرى` : `و${n} عملًا آخر`); // "and N more" (Arabic counts 1, 2, 3-10, 11+)
const worksWord = n => L(n === 1 ? '1 work' : `${n} works`, n === 1 ? 'عمل واحد' : n === 2 ? 'عملان' : n <= 10 ? `${n} أعمال` : `${n} عملًا`);
function msOfAct(id) {
  if (/^FUR\.M\.(M|E|P)\./.test(id)) return 'S';
  if (/^FUR\.M\.C\.GE\.HND\./.test(id)) return 'H';
  if (/^FUR\.M\.C\.(SB\.|SP\.B1\.)/.test(id)) return '1';
  const m = /^FUR\.M\.C\.SP\.(GF|1ST|2ND|RF)\./.exec(id);
  return m ? { GF: '2', '1ST': '3', '2ND': '4', RF: '5' }[m[1]] : null;
}
const MS_OF_PKG = { SB: '1', B1: '1', GF: '2', '1ST': '3', '2ND': '4', RF: '5' };
const ICON = {
  check: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.6 9.2L1.7 6.3l1-1 1.9 1.9 4.7-4.7 1 1z"/></svg>',
  flag: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1h1v10h-1zM4 1.5h6l-1.6 2.2L10 6H4z"/></svg>',
  play: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5l9 5.5-9 5.5z"/></svg>',
  pause: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5h3v11H3zM8 1.5h3v11H8z"/></svg>',
  cam: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2.5h5l1 2H14a1 1 0 011 1v7a1 1 0 01-1 1H2a1 1 0 01-1-1v-7a1 1 0 011-1h2.5zM8 6a2.6 2.6 0 100 5.2A2.6 2.6 0 008 6z"/></svg>',
};
const badge = m => `<span class="num${m.n ? '' : ' k0'}">${m.n ? m.n : m.k === 'S' ? ICON.check : ICON.flag}</span>`;

/* ---------- model work items: which programme activities build which model elements (from the team 5D) ---------- */
const A = id => 'FUR.M.C.' + id;
const two = n => String(n).padStart(2, '0');
const SB = n => A('SB.CW.' + two(n));
const SP = (p, n) => A(`SP.${p}.${two(n)}`);
const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => SP(p, a + i));
function floorItems(p) {
  return {
    [`${p}/COL`]: { acts: range(p, 1, 4) }, [`${p}/BEAM`]: { acts: range(p, 5, 8) }, [`${p}/UB`]: { acts: range(p, 1, 4) },
    [`${p}/SLAB`]: { acts: range(p, 9, 12) }, [`${p}/HRD`]: { acts: [SP(p, 13), SP(p, 15), SP(p, 16), SP(p, 17)] },
    [`${p}/BLK`]: { acts: [SP(p, 14)] }, [`${p}/STR`]: { acts: [SP(p, 18)] },
  };
}
const WORK = {
  'SB/PCC': { acts: [SB(1), SB(2), A('SB.THE.01')] }, 'SB/FND': { acts: [SB(5), SB(6), SB(7), SB(8)] }, 'SB/BLKF': { acts: [SB(4), SB(3)] },
  'SB/GB': { acts: [SB(9), SB(10), SB(11), SB(12)] }, 'SB/SWALL': { acts: [SB(13), SB(14), SB(15), SB(16)] }, 'SB/BLKW': { acts: [SB(17), A('SB.THE.05')] },
  'SB/SOG': { acts: [SB(18), SB(19), SB(20), SB(21)] }, 'SB/RAMP': { acts: [SB(22), SB(23), SB(24), SB(25)] }, 'SB/WTF': { acts: [SB(26), SB(27), SB(28), SB(29)] },
  'SB/WTW': { acts: [SB(30), SB(31), SB(32), SB(33)] }, 'SB/WTS': { acts: [SB(34), SB(35), SB(36), SB(37)] }, 'SB/MH': { acts: [SB(38), SB(39), SB(40), SB(41)] },
  'SB/WP': { acts: [A('SB.THE.02')], hide: true }, 'SB/WPPL': { acts: [A('SB.THE.04')], hide: true },
  'SB/SPF': { acts: [] }, 'SB/SPW': { acts: [] }, 'SB/SPS': { acts: [] }, // the sump pit: its activities are set in prep()
  'B1/COL': { acts: range('B1', 1, 4) }, 'B1/RBM': { acts: range('B1', 5, 8) }, 'B1/WALL': { acts: range('B1', 9, 12) }, 'B1/RSLB': { acts: range('B1', 13, 16) }, 'B1/STR': { acts: [SP('B1', 17)] },
  ...floorItems('GF'), ...floorItems('1ST'), ...floorItems('2ND'),
  'RF/COL': { acts: range('RF', 1, 4) }, 'RF/BEAM': { acts: range('RF', 5, 8) }, 'RF/SLAB': { acts: range('RF', 9, 12) }, 'RF/HRD': { acts: range('RF', 13, 16) },
  'RF/BLK': { acts: [SP('RF', 13)] }, 'RF/PAR': { acts: range('RF', 17, 20) }, 'RF/WP': { acts: [], hide: true }, '2ND/WPPL': { acts: [], hide: true },
  'RF/LIFT': { acts: range('RF', 17, 20) }, // the planner's naming only: the lift walls above the roof go up with the parapet
  'RF/PARL2': { acts: range('RF', 17, 20) }, // and the low parapet on the second floor slab (groupOf)
  'GF/ENT': { acts: [] }, 'GF/SLABX': { acts: [] }, // in the model since 22 Dec 2026, with no activity in the plan yet: planned, without a date, until the handover (statesBy)
};
for (const [k, w] of Object.entries(WORK)) { w.key = k; w.pkg = k.split('/')[0]; w.els = []; w.ms = MS_OF_PKG[w.pkg]; }
// as the team 5D v13 (8 Dec 2026): the 180 mm slab at +2.45 belongs with the beams between L00 and L01, two stair landing
// beams belong with their stairs, and the L02 planter membranes are a finish outside the structural programme
const REGROUP = { 5019836: 'GF/UB', 5148990: 'GF/STR', 5148998: '1ST/STR',
  5886013: 'GF/ENT', 5906719: 'GF/SLABX' }; // the entrance steps, and a 40 cm strip of the ground floor slab at the back (as the team 5D v20)
// the model export files the sump pit with the water tank; the plan gives it activities of its own from revision 3 (8 Dec 2026)
const SUMP = { 'SB/WTF': 'SB/SPF', 'SB/WTW': 'SB/SPW', 'SB/WTS': 'SB/SPS' };
const groupBoq = e => REGROUP[e.id] || (/SUMP PIT/i.test(e.t || '') && SUMP[e.w]) || (e.w === 'RF/WP' || (e.w === 'SB/WPPL' && e.l === 'L02') ? '2ND/WPPL' : e.w);
// The planner's naming (the plan dashboard, which the team 5D v16 follows since 14 Dec 2026 and the client page since
// 15 Dec): a floor's columns are the columns below its slab ("GF columns" = raft to L00, 1ST = L00 to L01, 2ND = L01 to
// L02, RF = L02 to the roof); the basement columns are the ramp columns; the stair from B00 goes with the ground floor,
// each stair above with the floor it reaches, the beams and slab between L00 and L01 with the first floor's beams, and
// the lift walls above the roof with the parapet. The same lists as the team 5D's.
// low: the low parapet on the second floor slab is on its own (Nabhani, 24 Dec 2026: "the parapet columns at L02 will be separated from the
// columns at L02 to TRL"). It is the columns and low walls there that stop at +9.55 or lower, well under the roof's beams, with the beams on
// top of the columns (the second floor's own beams stop at +7.70). The plan has no date for it, so it goes with the plan's parapet, after
// the roof slab (his card, 24 Dec 2026). A report issued before that keeps them where they were (reportModel)
const RAMP_COLS = new Set([4939126, 4939190, 4939227, 4939249, 4949069, 4971741, 4940060, 4940152, 4940179, 4939401]);
const MAIN_STAIR_B00 = new Set([5789630, 5789697]);
const COL_FLOOR = { B00: 'GF', L00: '1ST', L01: '2ND', L02: 'RF' };
const UP_ONE = { 'GF/UB': '1ST/UB', '1ST/UB': '2ND/BEAM', 'GF/STR': '1ST/STR', '1ST/STR': '2ND/STR' };
function groupOf(e, low) {
  const g = groupBoq(e);
  if (NAMING !== 'planner') return g;
  if (RAMP_COLS.has(e.id)) return 'B1/COL';
  if (MAIN_STAIR_B00.has(e.id)) return 'GF/STR';
  if (g === 'RF/COL') return 'RF/LIFT';
  const f = /\/COL$/.test(g) && COL_FLOOR[e.b || e.l], w = f ? `${f}/COL` : UP_ONE[g] || g;
  return low && (w === 'RF/COL' ? e.max[1] < 10 : w === '2ND/BEAM' && e.max[1] > 9) ? 'RF/PARL2' : w;
}
/* What is cast together (Nabhani, 24 Dec 2026, on the 4D: "the work is not cast at once, which is wrong; all columns from L01 to L02 are
   cast at once / then the slab and beams of L02 at once"; for this page and the team 5D, which has the same groups). Each pour shows as one,
   on every floor: under way from its first activity, built when its last casting activity is done. A work item is a pour. A floor's beams,
   slabs, hordi slab and its blocks are one pour together, its deck (the first floor's with the beams and slab between L00 and L01): the plan
   casts them on days of their own, and the deck is cast on the last of these. A report issued before this keeps the drawing it was
   approved with: pours in its release says that it has this one */
const DECK = ['BEAM', 'SLAB', 'HRD', 'BLK'];
const pourOf = k => { const [p, g] = k.split('/'); return DECK.includes(g) || (k === '1ST/UB' && NAMING === 'planner') ? `${p}/DECK` : k; };
const PART = { // what the client reads in "Finished since": plain words, no trade terms
  'SB/PCC': ['concrete base layer', 'خرسانة النظافة'], 'SB/FND': ['foundation slab', 'اللبشة'], 'SB/BLKF': ['foundation edge protection', 'حماية أطراف اللبشة'], 'SB/GB': ['ground beams', 'الميدات'],
  'SB/SWALL': ['basement walls', 'جدران القبو'], 'SB/BLKW': ['wall protection', 'حماية الجدران'], 'SB/SOG': ['basement floor', 'أرضية القبو'], 'SB/RAMP': ['ramp', 'المنحدر'],
  'SB/WTF': ['water tank base', 'قاعدة خزان المياه'], 'SB/WTW': ['water tank walls', 'جدران خزان المياه'], 'SB/WTS': ['water tank slab', 'بلاطة خزان المياه'], 'SB/MH': ['manhole', 'غرفة التفتيش'],
  'SB/WP': ['waterproofing', 'العزل المائي'], 'SB/WPPL': ['manhole and planter waterproofing', 'عزل غرفة التفتيش وأحواض الزراعة'],
  'SB/SPF': ['sump pit', 'حفرة تجميع المياه'], 'SB/SPW': ['sump pit', 'حفرة تجميع المياه'], 'SB/SPS': ['sump pit cover slab', 'غطاء حفرة تجميع المياه'],
  COL: ['columns and walls', 'الأعمدة والجدران'], BEAM: ['beams', 'الكمرات'], UB: ['beams', 'الكمرات'], SLAB: ['slab', 'البلاطة'], HRD: ['slab', 'البلاطة'],
  BLK: ['slab blocks', 'بلوك السقف'], STR: ['stairs', 'الدرج'], PAR: ['parapet', 'الدروة'], RBM: ['ramp beams', 'كمرات المنحدر'], WALL: ['walls and lift shaft', 'الجدران وبئر المصعد'],
  RSLB: ['ramp slab', 'بلاطة المنحدر'], 'RF/COL': ['lift walls', 'جدران المصعد'], 'GF/UB': ['mid-level beams and slab', 'الكمرات والبلاطة الوسطية'],
  'GF/ENT': ['entrance steps', 'درج المدخل'], 'GF/SLABX': ['slab edge at the back', 'حافة البلاطة الخلفية'],
};
const PART_PL = { // the same under the planner's naming, where it differs; a third item 1: the words say where the part is, so no floor name goes before them
  'B1/COL': ['ramp columns', 'أعمدة المنحدر'], 'RF/LIFT': ['lift walls', 'جدران المصعد'], '1ST/UB': PART['GF/UB'],
  'GF/COL': ['columns up to the ground floor', 'الأعمدة حتى الدور الأرضي', 1], '1ST/COL': ['columns and walls up to the first floor', 'الأعمدة والجدران حتى الدور الأول', 1],
  '2ND/COL': ['columns and walls up to the second floor', 'الأعمدة والجدران حتى الدور الثاني', 1], 'RF/COL': ['columns and walls up to the roof', 'الأعمدة والجدران حتى السطح', 1],
};
const partOf = w => (NAMING === 'planner' && PART_PL[w.key]) || PART[w.key] || PART[w.key.split('/')[1]];
const STAGE = {
  form: { o: 1, en: 'formwork', ar: 'الشدات' }, block: { o: 2, en: 'blocks', ar: 'البلوك' }, blockwork: { o: 2, en: 'blockwork', ar: 'أعمال البلوك' },
  wp: { o: 2, en: 'waterproofing', ar: 'العزل المائي' }, rebar: { o: 3, en: 'steel fixing', ar: 'تركيب الحديد' }, cast: { o: 4, en: 'concrete', ar: 'صب الخرسانة' },
  strip: { o: 5, en: 'formwork removal', ar: 'فك الشدات' }, other: { o: 0, en: '', ar: '' },
};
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
const DEFINING = ['cast', 'block', 'blockwork', 'wp'];
const HND_WORDS = [[/clean/i, 'final clean', 'التنظيف النهائي'], [/as built/i, 'as-built drawings', 'المخططات النهائية'], [/snag/i, 'snagging', 'معالجة الملاحظات'],
  [/demobil/i, 'demobilisation', 'إخلاء الموقع'], [/test/i, 'test records', 'تقارير الاختبارات'], [/\btoc\b|taking over/i, 'taking over', 'الاستلام']];
const itemsOfAct = id => Object.values(WORK).filter(w => w.acts.includes(id));
function actPart(a) {
  const w = itemsOfAct(a.id)[0];
  if (w) { const p = partOf(w); if (p) return L(p[0], p[1]); }
  const n = a.name;
  if (/excavat/i.test(n)) return L('excavation', 'الحفر');
  if (/termite/i.test(n)) return L('termite treatment', 'المعالجة ضد النمل الأبيض');
  if (/backfill/i.test(n)) return L('backfilling', 'الردم');
  if (/epoxy/i.test(n)) return L('water tank coating', 'دهان خزان المياه');
  if (/waterstop/i.test(n)) return /tank/i.test(n) ? L('water stops in the water tank walls', 'شرائط منع التسرب في جدران خزان المياه') : L('water stops in the basement walls', 'شرائط منع التسرب في جدران القبو');
  if (/waterproof|membrane/i.test(n)) return L('waterproofing', 'العزل المائي');
  const h = HND_WORDS.find(([re]) => re.test(n)); if (h) return L(h[1], h[2]);
  return n.toLowerCase();
}
const LEVELS = { B00: ['Basement', 'القبو'], 'STREET LEVEL': ['Street level', 'منسوب الشارع'], L00: ['Ground floor', 'الدور الأرضي'], L01: ['First floor', 'الدور الأول'], L02: ['Second floor', 'الدور الثاني'], TRL: ['Roof', 'السطح'] };
function elName(e) {
  const t = String(e.t || ''), c = e.c, dim = (/(\d{2,4})\s*X\s*(\d{2,4})/i.exec(t) || []).slice(1), mm = (/(\d{2,4})\s*mm/i.exec(t) || [])[1];
  const size = dim.length ? ` ${dim[0]} × ${dim[1]}` : mm ? ` ${mm} mm` : '';
  const par = e.w === 'RF/PARL2';
  if (c === 'Structural Columns') return par ? L(`Parapet column${size}`, `عمود الدروة${size}`) : L(`Column${size}`, `عمود${size}`);
  if (c === 'Structural Framing') { if (par) return L(`Parapet beam${size}`, `كمرة الدروة${size}`); if (/_RB/.test(t)) return L(`Hordi rib${size}`, `عصب هوردي${size}`); if (/_HB/.test(t)) return L(`Hidden beam${size}`, `كمرة مخفية${size}`); return L(`Beam${size}`, `كمرة${size}`); }
  if (c === 'Floors') { if (/SIPOREX/i.test(t)) return L(`Hordi blocks${size}`, `بلوك هوردي${size}`); if (/HORDI/i.test(t)) return L(`Hordi slab${size}`, `بلاطة هوردي${size}`); if (/RAMP/i.test(t)) return L(`Ramp slab${size}`, `بلاطة منحدر${size}`); return L(`Slab${size}`, `بلاطة${size}`); }
  if (c === 'Walls') { if (/LIFT/i.test(t)) return L(`Lift wall${size}`, `جدار مصعد${size}`); if (/UPSTAND/i.test(t)) return L(`Upstand wall${size}`, `جدار قائم${size}`); if (/BLOCK/i.test(t)) return L('Protection blockwork', 'بلوك حماية'); if (/LEAN/i.test(t)) return L('Lean concrete protection', 'حماية بالخرسانة العادية'); if (/SUB STRUCTURE|SUMP/i.test(t)) return L(`Basement wall${size}`, `جدار قبو${size}`); return L(`Wall${size}`, `جدار${size}`); }
  if (c === 'Structural Foundations') { if (/RAFT/i.test(t)) return L(`Raft foundation${size}`, `لبشة${size}`); return L('Blinding (lean concrete)', 'خرسانة النظافة'); }
  if (c === 'Stairs') return e.w === 'GF/ENT' ? L('Entrance steps', 'درج المدخل') : L('Stair', 'درج');
  if (/MANHOLE/i.test(t)) return L('Manhole cover', 'غطاء غرفة التفتيش');
  return L('Structure', 'عنصر إنشائي');
}

/* ---------- programme and values ---------- */
let D = null;
function prep(P, prevP) {
  const meta = P.meta || {};
  const dd = parseActDate(meta.dataDate) ?? parseIso(meta.dataDateISO);
  if (dd == null) throw new Error('The programme has no data date.');
  const acts = [];
  for (const r of P.activities || []) {
    const ms = msOfAct(r.id); if (!ms) continue;
    let s = parseActDate(r.start), f = parseActDate(r.finish);
    if (s == null && f == null) continue;
    if (s == null) s = f; if (f == null) f = s;
    const act = clamp(+r.act || 0, 0, 100);
    if (act > 0 && s > dd) s = dd;                        // reported as started: it started by the data date
    if (f < s) f = s;
    const len = f - s;
    if (act >= 100 && f >= dd) f = Math.max(s, dd - DAY); // reported done: done by the data date
    if (act < 100 && f < dd) f = dd;                      // not done yet: it finishes after the data date
    if (act <= 0 && s < dd) { s = dd; f = Math.max(f, s + len); }
    const tS = parseIso(r.tStart) ?? s, tF = Math.max(parseIso(r.tFinish) ?? f, tS);
    const struct = /^FUR\.M\.C\.(SB|SP)\./.test(r.id);
    acts.push({ id: r.id, name: String(r.name || '').replace(/\s+/g, ' ').trim(), ms, cost: +(r.w ?? r.cost) || 0, act, s, f, tS, tF, stage: struct ? stageOf(r.name) : 'other', struct });
  }
  const byId = new Map(acts.map(a => [a.id, a]));
  NAMING = meta.naming === 'planner' ? 'planner' : 'boq';
  // the planner's naming: the beams and slab between L00 and L01 go up with the first floor's beams (SP.1ST.05 to .08)
  WORK['1ST/UB'].acts = NAMING === 'planner' ? range('1ST', 5, 8) : range('1ST', 1, 4);
  // from the 8 Dec 2026 programme the beams and slab between L00 and L01 have activities of their own (SP.GF.19 to .22)
  WORK['GF/UB'].acts = byId.has(SP('GF', 19)) ? range('GF', 19, 22) : range('GF', 1, 4);
  // from revision 3 of the plan the sump pit has activities of its own (SB.CW.42 to .49: base and walls, then the cover
  // slab); an earlier programme built it with the water tank
  const sump = byId.has(SB(42)), sumpBase = [SB(42), SB(43), SB(44), SB(45)];
  WORK['SB/SPF'].acts = sump ? sumpBase : WORK['SB/WTF'].acts; WORK['SB/SPW'].acts = sump ? sumpBase : WORK['SB/WTW'].acts;
  WORK['SB/SPS'].acts = sump ? [SB(46), SB(47), SB(48), SB(49)] : WORK['SB/WTS'].acts;
  // from revision 4 the roof hordi blocks have an activity of their own (SP.RF.21), as on the floors below (SP.xx.14);
  // before that they went up with the roof hordi formwork (SP.RF.13)
  WORK['RF/BLK'].acts = byId.has(SP('RF', 21)) ? [SP('RF', 21)] : [SP('RF', 13)];
  const total = sum(acts, a => a.cost);
  const start = Math.min(...acts.map(a => Math.min(a.s, a.tS)));
  const finish = Math.max(...acts.map(a => a.f)), tFinish = Math.max(...acts.map(a => a.tF));
  const bl = parseIso(meta.blFinishISO) ?? parseActDate(meta.blFinish);
  // the handover's day (Nabhani, 31 Dec 2026: "Keep all handovers at 17 / and add a forecasting line saying 8"): with handover: 'baseline' in the
  // release it is the baseline's finish, and the day the plan now ends on stands beside it as the forecast (handNote). Without the key, as in
  // Reports 1 and 2, it is the plan's last day
  const hand = REL?.handover === 'baseline' && bl != null && acts.some(a => a.ms === 'H' && a.act < 100) ? bl : finish;
  D = { meta, dd, acts, byId, total, start, finish, hand, tFinish, bl, T0: start - 4 * DAY, T1: Math.max(finish, tFinish, bl ?? 0) + 6 * DAY, prev: null };
  if (prevP?.activities) D.prev = { dd: parseActDate(prevP.meta?.dataDate) ?? parseIso(prevP.meta?.dataDateISO), act: new Map(prevP.activities.map(r => [r.id, clamp(+r.act || 0, 0, 100)])) };
  D.del = sum(acts, a => a.cost * a.act / 100);
  D.plan = sum(acts, a => a.cost * planAt(a, dd) / 100);
  D.structFinish = Math.max(...acts.filter(a => a.struct).map(a => a.f));
  const from = lookFrom(dd); D.next = { from, to: from + (AHEAD_WEEKS * 7 - 1) * DAY }; // the look-ahead the client reads: from today, three weeks
  const wEnd = D.next.to + DAY;
  for (const m of MS) {
    const list = acts.filter(a => a.ms === m.k);
    m.acts = list; m.cost = sum(list, a => a.cost); m.del = sum(list, a => a.cost * a.act / 100); m.pct = m.cost ? 100 * m.del / m.cost : 0;
    m.s = Math.min(...list.map(a => a.s)); m.f = m.k === 'H' ? hand : Math.max(...list.map(a => a.f)); m.tF = Math.max(...list.map(a => a.tF));
    m.st = m.pct >= 99.95 ? 'done' : m.pct > 0.05 ? 'prog' : m.s < wEnd ? 'next' : 'later';
    // its concrete: the day of the last pour (and that day in the programme as issued), and whether the milestone
    // ends on the removal of formwork
    const cast = list.filter(a => a.stage === 'cast');
    m.pour = cast.length ? Math.max(...cast.map(a => a.f)) : null; m.tPour = cast.length ? Math.max(...cast.map(a => a.tF)) : null;
    m.poured = cast.length > 0 && cast.every(a => a.act >= 100);
    m.endsOnStrip = list.length > 0 && list.filter(a => a.f === m.f).some(a => a.stage === 'strip');
  }
  const casts = acts.filter(a => a.stage === 'cast');
  D.castStart = Math.min(...casts.map(a => a.s)); D.castEnd = Math.max(...casts.map(a => a.f)) + DAY; D.lastPour = Math.max(...casts.map(a => a.f));
  // the pours (pourOf): per work item the activities of its pour (pour; null in a report with the drawing before, where each part of a floor
  // follows its own), and all of them with their day. Of a deck's casting activities the last one is its pour
  const atOnce = !AWAY || !!REL?.pours, together = new Map(), castBy = new Map();
  for (const w of Object.values(WORK)) { const k = pourOf(w.key); together.set(k, new Set([...(together.get(k) || []), ...linked(w)])); }
  for (const w of Object.values(WORK)) w.pour = atOnce ? [...together.get(pourOf(w.key))] : null;
  for (const a of casts) { const k = (atOnce && itemsOfAct(a.id).map(w => pourOf(w.key)).find(x => x.endsWith('/DECK'))) || a.id; castBy.set(k, [...(castBy.get(k) || []), a]); }
  D.pours = [...castBy.values()].map(list => {
    const f = Math.max(...list.map(a => a.f)), last = list.filter(a => a.f === f);
    return { last, s: Math.min(...last.map(a => a.s)), f, done: list.every(a => a.act >= 100) };
  });
  // a revision of the programme: the date and one line on what changed (programme.json meta, in both languages)
  const note = String(meta.revisionNote || '').trim();
  D.rev = note ? { date: parseIso(meta.revisionDate), note, noteAr: String(meta.revisionNoteAr || '').trim() || note } : null;
}
const revNote = () => L(D.rev.note, D.rev.noteAr);
const revLead = y => (D.rev.date != null ? L(`Programme revised ${fmtD(D.rev.date, y)}`, `تحديث البرنامج الزمني في ${fmtD(D.rev.date, y)}`) : L('Programme revised', 'تحديث البرنامج الزمني'));
// % complete of an activity at day t: actual up to the data date, then the forecast dates
function valueAt(a, t) {
  const dd = D.dd;
  if (a.act >= 100) { // done: complete by the data date at the latest (also when it started on that day)
    const e = Math.min(dd, Math.max(a.s + DAY / 2, a.f + DAY)), s0 = Math.min(a.s, e - DAY / 2);
    return t >= e ? 100 : t <= s0 ? 0 : 100 * (t - s0) / (e - s0);
  }
  if (t <= dd) { if (a.act <= 0) return 0; if (t >= dd) return a.act; if (t <= a.s) return 0; return a.act * (t - a.s) / (dd - a.s); }
  const s = Math.max(a.s, dd), e = Math.max(s + DAY, a.f + DAY);
  if (t >= e) return 100;
  return t <= s ? a.act : a.act + (100 - a.act) * (t - s) / (e - s);
}
// the programme as issued: % planned by day t
function planAt(a, t) { const e = a.tF + DAY; return t >= e ? 100 : t <= a.tS ? 0 : 100 * (t - a.tS) / (e - a.tS); }
const valueSum = (list, t) => sum(list, a => a.cost * valueAt(a, t) / 100);

/* ---------- model ---------- */
// M: the structural model the 3D shows. The page has its own (HOME, data/model.json). A report is drawn with the model it was issued
// with: its release names that file (model) once the page has taken a newer one (tools/release.py --take-model), because an issued
// report does not change (Nabhani, 21 Dec 2026). What is worked out from a model stays with it: its elements by work item (work), its
// meshes (gl), its formwork props (props) and what was selected on it (hold)
let M = null, HOME = null;
async function fetchJsonProgress(url, expected, onp) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} (${r.status})`);
  const len = +r.headers.get('content-length') || 0, total = !r.headers.get('content-encoding') && len ? len : expected;
  if (!r.body || !r.body.getReader) { const j = await r.json(); onp(1); return j; }
  const rd = r.body.getReader(), chunks = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onp(Math.min(0.99, got / total)); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  onp(1);
  return JSON.parse(new TextDecoder().decode(all));
}
function readModel(mj, { at = null, low = true } = {}) { // at: the centre it is placed by; a report's model goes by the page's own, so the two stand on the same spot of the site. low: see groupOf
  const raw = atob(mj.bin); const u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  const H = mj.header, [ox, oy, oz] = H.origin;
  const q = new Uint16Array(u8.buffer, 0, H.vertexCount * 3), li = new Uint16Array(u8.buffer, H.posBytes, H.indexCount);
  const pos = new Float32Array(H.vertexCount * 3);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < H.vertexCount; i++) {
    const x = q[3 * i] * H.unit + ox, y = q[3 * i + 1] * H.unit + oy, z = q[3 * i + 2] * H.unit + oz;
    pos[3 * i] = x; pos[3 * i + 1] = z; pos[3 * i + 2] = -y;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minY) minY = z; if (z > maxY) maxY = z; if (-y < minZ) minZ = -y; if (-y > maxZ) maxZ = -y;
  }
  const { cx, cz } = at || { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
  for (let i = 0; i < H.vertexCount; i++) { pos[3 * i] -= cx; pos[3 * i + 2] -= cz; }
  const gidx = new Uint32Array(H.indexCount);
  const els = mj.elements, work = Object.fromEntries(Object.keys(WORK).map(k => [k, { els: [] }]));
  els.forEach((e, n) => {
    for (let j = 0; j < e.in; j++) gidx[e.io + j] = e.vo + li[e.io + j];
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (let v = e.vo; v < e.vo + e.vn; v++) for (let k = 0; k < 3; k++) { const c = pos[3 * v + k]; if (c < a[k]) a[k] = c; if (c > b[k]) b[k] = c; }
    e.min = a; e.max = b; e.n = n; e.w = groupOf(e, low);
    const w = WORK[e.w]; e.ms = w ? w.ms : null; e.hide = !w || !!w.hide || /WATER ?PROOF|MEMBRANE/i.test(e.t || '');
    if (w && !e.hide) work[e.w].els.push(n);
  });
  const m = { info: mj.info, pos, gidx, els, work, centre: { cx, cz }, box: { minX: minX - cx, maxX: maxX - cx, minY, maxY, minZ: minZ - cz, maxZ: maxZ - cz }, gl: null, props: null, hold: null };
  sweep(m);
  return m;
}
function holdModel(m) { // the work items take this model's elements
  M = m;
  for (const [k, w] of Object.entries(WORK)) Object.assign(w, { els: m.work[k].els, band: m.work[k].band, pos: m.work[k].pos });
}
function useModel(m) { // the 3D shows this model from now on: a report's own while it is open, the page's when it closes
  if (M === m) return;
  M.hold = { sel: S.sel, hl: S.hl }; // element numbers, which mean nothing in the other model
  for (const o of M.gl.all) o.visible = false;
  holdModel(m); Object.assign(three, m.gl, { shown: null, finalN: -1 });
  for (const o of m.gl.all) o.visible = true;
  S.sel = m.hold ? m.hold.sel : -1; S.hl = m.hold ? m.hold.hl : null; S.states = S.fresh = null;
  if (m.props) { PROPS = m.props; relinkProps(); site.setProps(PROPS); } else buildProps();
}
const REPMODELS = new Map(); // the reports' own models, by file and grouping: read once
function reportModel(rel) { // the model a report is drawn with, ready to use; null when its file could not be read
  const f = typeof rel?.model === 'string' && /^[\w-]+\.json$/.test(rel.model) ? `data/${rel.model}` : null;
  if (!f) return HOME;
  const k = `${f}|${!!rel.pours}`;
  if (!REPMODELS.has(k)) REPMODELS.set(k, (async () => {
    const r = await fetch(f, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f} (${r.status})`);
    const m = readModel(await r.json(), { at: HOME.centre, low: !!rel.pours });
    m.gl = modelMeshes(m, false); await buildEdges(m, false);
    return m;
  })().catch(e => { console.warn('The model of this report is not available:', e); REPMODELS.delete(k); return null; })); // asked again the next time
  return REPMODELS.get(k);
}
const linked = w => w.acts.map(id => D.byId.get(id)).filter(Boolean);
/* The drawing before the pours (pourOf), which Report 1 keeps: inside each work item an activity at p% has reached the
   first p% of its elements (by volume) along the building's long side, so a part-done floor shows part of its elements
   done. A report with startedWhole in its release shows the whole of a started item as under way from its progress date
   on (Nabhani, 24 Dec 2026, on the second floor columns: "Show all started columns"). */
function sweep(m) {
  const b = m.box, alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
  for (const w of Object.values(m.work)) {
    if (!w.els.length) continue;
    const o = w.els.map((n, j) => { const e = m.els[n], x = (e.min[0] + e.max[0]) / 2, z = (e.min[2] + e.max[2]) / 2; return { j, u: Math.round((alongX ? x : z) / 0.6), v: alongX ? z : x, m: Math.max(0, +e.v || 0) }; })
      .sort((p, q) => p.u - q.u || p.v - q.v);
    const byVol = o.every(x => x.m > 0), tot = byVol ? sum(o, x => x.m) : o.length;
    let acc = 0; w.band = new Array(w.els.length);
    for (const x of o) { const m = byVol ? x.m : 1; w.band[x.j] = [acc / tot, (acc + m) / tot]; acc += m; }
    w.pos = new Map(w.els.map((n, j) => [n, j]));
  }
}
const started = (w, t) => t >= D.dd && !!REL?.startedWhole && linked(w).some(a => valueAt(a, D.dd) > 0);
function elemStates(w, valueOf, whole = false) { // whole: the item has started, so none of it is still to come
  const acts = w.pour || linked(w); if (!acts.length) return null;
  const vals = acts.map(a => ({ a, p: clamp(valueOf(a), 0, 100) / 100 }));
  const def = vals.filter(v => DEFINING.includes(v.a.stage)), set = def.length ? def : vals;
  if (w.pour) { // one pour, one state
    const st = { s: set.every(v => v.p >= 0.995) ? 'built' : vals.some(v => v.p > 0) ? 'prog' : 'none' };
    return w.els.map(() => st);
  }
  return w.els.map((n, j) => {
    const [b0, b1] = w.band?.[j] || [0, 1];
    const reach = p => (p >= 0.995 || p >= b1 - 1e-9 ? 2 : p > b0 + 1e-9 ? 1 : 0);
    if (set.every(v => reach(v.p) === 2)) return { s: 'built' };
    let cur = null;
    for (const v of vals) { const r = reach(v.p); if (r && (!cur || STAGE[v.a.stage].o > STAGE[cur.a.stage].o)) cur = { a: v.a }; }
    return cur ? { s: 'prog', stage: cur.a.stage } : { s: whole ? 'prog' : 'none' };
  });
}
function statesBy(t, soon) { // on day t, from the programme, per element: built, prog (under way), next (starts by the day soon), later; null when not shown. Without soon, nothing is "next"
  const now = a => valueAt(a, t), then = a => valueAt(a, soon);
  const out = new Array(M.els.length).fill(null);
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const st = elemStates(w, now, started(w, t)), nx = soon != null ? elemStates(w, then, started(w, soon)) : null;
    if (!st) { for (const n of w.els) out[n] = t > D.hand ? 'built' : 'later'; continue; } // no activity in the plan yet: planned, and there when the villa is handed over
    w.els.forEach((n, j) => {
      const s = st[j].s;
      out[n] = s === 'built' ? 'built' : s === 'prog' ? 'prog' : nx && nx[j].s !== 'none' ? 'next' : 'later';
    });
  }
  return out;
}
function statesAt(t) { return statesBy(t, t + AHEAD_WEEKS * 7 * DAY); }
const showsNew = t => t === D.dd && !S.playing && hasPrev(); // the yellow at the progress date: new since the last update. On any other day, and while the slider plays, it is the work under way, so each pour is seen to turn to concrete on its day
function freshAt(t) { // per element, 1 while it was not yet built at the last update: what the model shows as new (null: nothing is)
  if (!showsNew(t)) return null;
  const at = a => D.prev.act.get(a.id) ?? valueAt(a, D.prev.dd);
  const out = new Uint8Array(M.els.length);
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const st = elemStates(w, at);
    w.els.forEach((n, j) => { if (!st || st[j].s !== 'built') out[n] = 1; });
  }
  return out;
}
function elemWhen(n) { // the plan's day an element starts and the day it is built (searched day by day: the work of a day shows from the next one)
  const e = M.els[n], w = WORK[e.w], j = w.pos.get(n);
  const at = t => { const s = elemStates(w, a => valueAt(a, t), started(w, t)); return s ? s[j].s : 'none'; };
  const find = ok => { let lo = D.T0, hi = D.T1 + 60 * DAY; if (!ok(hi)) return null; while (hi - lo > DAY) { const mid = lo + Math.floor((hi - lo) / 2 / DAY) * DAY; if (ok(mid)) hi = mid; else lo = mid; } return hi; };
  const day = (t, k) => (t == null || (t === D.dd && linked(w).some(a => a[k] === t)) ? t : t - DAY); // work of the progress date itself already shows on it
  return { start: day(find(t => at(t) !== 'none'), 's'), built: day(find(t => at(t) === 'built'), 'f') };
}

/* ---------- state ---------- */
const S = { t: null, focus: null, open: null, col: 'progress', hl: null, hlLabel: '', hlKey: null, sel: -1, live: true, playing: false, playTo: null, states: null, present: -1, propsOn: 0, final: false, reveal: 1, floor: null, hoverRoom: null, shot: null }; // shot: while a still is drawn off the page, its own states ({ states, plain })
let three = null, site = null, PHOTOS = [], FIN = null, CTX = null, RENDERS = [], RINTRO = []; // FIN: the Final look (final.js), once data/arc.json is there; CTX: the surroundings; RENDERS: the design's pictures
const VIEWS = ['today', 'site', 'villa', 'reports'], PHONE = matchMedia('(max-width:900px)'); // PHONE: the one-column layout (a phone, a tablet held upright)
let VIEW = (() => { const h = hashArgs(), v = h.get('v'); return VIEWS.includes(v) ? v : h.get('m') || h.get('t') ? 'site' : 'today'; })(); // the place shown; a link to a milestone or a date opens Site
const hasVilla = () => RENDERS.length > 0 || !!FILES.arc; // Your villa needs the design (private files, named by releases.json)

/* ---------- three.js scene ---------- */
const css = (() => { let probe = null; return v => { if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }; })();
const colorCache = new Map();
function col3(v) { if (!colorCache.has(v)) { const c = new THREE.Color(); c.setStyle(v, THREE.SRGBColorSpace); colorCache.set(v, c); } return colorCache.get(v); }
const msCol = k => col3(css(`--m${k}`));
// the model's key: colours set in index.html (--built, --k-prog, --k-next); the faint 'later' grey is the brand #95969A
const KEY = { built: () => col3(css('--built')), prog: () => col3(css('--k-prog')), next: () => col3(css('--k-next')), ghost: () => col3('#95969A') };
function skyTexture(dark) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  // brand colours: black to the darkest warm grey at night; PANTONE 2716U to the lightest blue and the lightest olive by day
  if (dark) { g.addColorStop(0, '#000000'); g.addColorStop(0.55, '#171615'); g.addColorStop(1, '#2C2A29'); }
  else { g.addColorStop(0, '#AAC5E7'); g.addColorStop(0.55, '#E2EFFF'); g.addColorStop(1, '#EEEDDC'); }
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function siteContext() { // SURVEY in the scene's metres (x = X - cx, z = -Y - cz, as readModel places the model)
  const { cx, cz } = M.centre, sx = X => X - cx, sz = Y => -Y - cz, P = SURVEY.plot, Sd = SURVEY.side, St = SURVEY.street;
  return {
    plot: { minX: sx(P.x0), maxX: sx(P.x1), minZ: sz(P.y1), maxZ: sz(P.y0) },
    context: {
      pavement: St.pavement, carriage: St.carriage, street: St.width, floors: SURVEY.floors,
      side: { x0: sx(Sd.x0), x1: sx(Sd.x1), l: sx(Sd.l), r: sx(Sd.r), dl: Sd.dl, dr: Sd.dr },
      trees: SURVEY.trees.map(t => ({ x: sx(t.X), z: sz(t.Y), y: t.Z, kind: t.kind })),
      ...(CTX && Array.isArray(CTX.blocks) ? surroundings(sx, sz) : {}),
    },
  };
}
function surroundings(sx, sz) { // data/context.json (model metres) in the scene; the three neighbours take their storeys from SURVEY
  const pts = a => (Array.isArray(a) ? a.filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).map(p => [sx(+p[0]), sz(+p[1])]) : []);
  return {
    blocks: CTX.blocks.map(b => ({ plot: pts(b.plot), house: pts(b.house), floors: clamp(+(SURVEY.floors[b.side] ?? b.floors) || 2, 1, 8) })),
    roads: (Array.isArray(CTX.roads) ? CTX.roads : []).map(r => ({ o: pts(r.o), h: (Array.isArray(r.h) ? r.h : []).map(pts) })),
  };
}
function initThree() {
  const canvas = $('#c');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
  catch (e) { throw new Error(L('This browser could not start 3D graphics (WebGL).', 'تعذّر على هذا المتصفح تشغيل الرسوم ثلاثية الأبعاد (WebGL).')); }
  const coarse = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2));
  const shadows = !coarse;
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 900);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
  controls.maxPolarAngle = Math.PI * 0.486; controls.minDistance = 5; controls.maxDistance = 260;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.65); sun.position.set(36, 64, 30); scene.add(sun); scene.add(sun.target);
  if (shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 10; sc.far = 190;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  }
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(-40, 25, -30); scene.add(fill);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.36 });
  const edgeGhostMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.08, depthWrite: false });
  const selMat = new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.42, depthTest: false });
  three = { renderer, scene, camera, controls, hemi, sun, edgeMat, edgeGhostMat, selMat, need: true, shadows, coarse, refit: true };
  Object.assign(three, M.gl = modelMeshes(M));
  const pitBox = basementBox();
  site = createSite({ box: M.box, pit: pitBox, groundY: GROUND, shadows, logo: 'ahb-logo.png', stand: standAt, onChange: () => { three.need = true; }, ...siteContext() });
  scene.add(site.group); three.pitBox = pitBox;
  controls.addEventListener('change', () => { three.need = true; });
  applyTheme3D();
  const ro = new ResizeObserver(resize); ro.observe($('#stage')); ro.observe($('#tl')); ro.observe($('#fbar')); resize();
  fitView(false);
  let last = performance.now();
  three.lastTick = last; three.onScreen = true;
  new IntersectionObserver(es => { three.onScreen = es[es.length - 1].isIntersecting; if (three.onScreen) three.need = true; }).observe(canvas);
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (S.playing) stepPlay(dt);
    controls.update();
    const shown = three.onScreen && !document.hidden && !PV, moving = S.live && shown && !RM.matches; // PV: a 360° view covers the page
    if (moving && now - three.lastTick >= 33) { site.tick(Math.min(0.1, (now - three.lastTick) / 1000)); three.lastTick = now; three.need = true; }
    if (!moving) three.lastTick = now;
    if (three.need && shown) { three.need = false; renderer.render(scene, camera); placePins(); placeRooms(); updateCompass(); }
  };
  requestAnimationFrame(loop);
  setupPicking(canvas);
  setTimeout(async () => {
    await buildEdges(HOME); paint();
    await Promise.race([site.ready, new Promise(r => setTimeout(r, 4000))]); // the workers' logo is in the stills too
    three.ready = true; ready3d(true); takeShots();
  }, 60);
}
function modelMeshes(m, on = true) { // a structural model in the scene: one set of vertices, four meshes (solid, coming next, context, later) and the selection; its edges follow (buildEdges)
  const { scene, shadows, selMat } = three, all = [];
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  base.setIndex(new THREE.BufferAttribute(m.gidx, 1)); base.computeVertexNormals();
  const colors = new Float32Array(m.pos.length), colAttr = new THREE.BufferAttribute(colors, 3); colAttr.setUsage(THREE.DynamicDrawUsage);
  const layer = (mat, cast, order) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', base.getAttribute('position')); g.setAttribute('normal', base.getAttribute('normal')); g.setAttribute('color', colAttr);
    const ix = new THREE.BufferAttribute(new Uint32Array(m.gidx.length), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = on;
    if (shadows) { mesh.castShadow = cast; mesh.receiveShadow = cast; }
    scene.add(mesh); all.push(mesh);
    const o = { m: mesh, g, ix, owner: new Int32Array(m.gidx.length / 3), n: 0 }; mesh.userData.layer = o; return o;
  };
  const po = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, vertexColors: true, flatShading: true };
  const solid = layer(new THREE.MeshLambertMaterial(po), true, 0);
  const next = layer(new THREE.MeshLambertMaterial({ ...po, transparent: true, opacity: 0.55, depthWrite: false }), false, 2);
  const ctx = layer(new THREE.MeshLambertMaterial({ ...po, transparent: true, opacity: 0.3, depthWrite: false }), false, 3);
  const ghost = layer(new THREE.MeshLambertMaterial({ ...po, transparent: true, opacity: 0.1, depthWrite: false }), false, 4);
  const selGeo = new THREE.BufferGeometry(); selGeo.setAttribute('position', base.getAttribute('position')); selGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
  const selMesh = new THREE.Mesh(selGeo, selMat); selMesh.renderOrder = 10; selMesh.visible = on; scene.add(selMesh); all.push(selMesh);
  return { all, colors, colAttr, solid, next, ctx, ghost, selGeo, selMesh, edges: null, eGeo: null, eIdx: null, edgeRange: null };
}
const RM = matchMedia('(prefers-reduced-motion: reduce)'), reducedMotion = () => RM.matches;
async function buildEdges(m, on = true) { // the edges of a model's elements, a few at a time so the page stays quick
  const edgePos = [], edgeRange = new Array(m.els.length);
  let ev = 0, t = performance.now();
  for (const e of m.els) {
    if (e.hide) continue;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(m.pos.subarray(e.vo * 3, (e.vo + e.vn) * 3), 3));
    const local = new Uint32Array(e.in); for (let j = 0; j < e.in; j++) local[j] = m.gidx[e.io + j] - e.vo;
    sg.setIndex(new THREE.BufferAttribute(local, 1));
    const eg = new THREE.EdgesGeometry(sg, 28), p = eg.getAttribute('position').array;
    edgeRange[e.n] = [ev, p.length / 3];
    for (let k = 0; k < p.length; k++) edgePos.push(p[k]);
    ev += p.length / 3; sg.dispose(); eg.dispose();
    if (performance.now() - t > 30) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); }
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePos), 3));
  const eIdx = new THREE.BufferAttribute(new Uint32Array(ev), 1); eIdx.setUsage(THREE.DynamicDrawUsage); eGeo.setIndex(eIdx);
  const edges = new THREE.LineSegments(eGeo, [three.edgeMat, three.edgeGhostMat]); edges.frustumCulled = false; edges.raycast = () => {}; edges.visible = on;
  three.scene.add(edges); m.gl.all.push(edges);
  Object.assign(m.gl, { edges, eGeo, eIdx, edgeRange });
  if (M === m) Object.assign(three, m.gl);
}
const SKIES = {};
function sceneTheme(dark) { // the sky, the haze and the light of the scene, by day or by night
  three.dark = dark;
  three.scene.background = SKIES[dark] || (SKIES[dark] = skyTexture(dark));
  three.scene.fog = new THREE.Fog(dark ? 0x2C2A29 : 0xEEEDDC, 110, 330);
  three.hemi.intensity = dark ? 1.65 : 2.0; three.sun.intensity = dark ? 1.35 : 1.65;
}
function applyTheme3D() {
  if (!three) return;
  const dark = THEME === 'dark';
  sceneTheme(dark);
  three.selMat.color.set(dark ? 0xffffff : 0x111316);
  colorCache.clear();
  if (S.final) finalLights(true);
  paint();
  if (FIN) { FIN.setDark(dark); if (S.floor) buildRooms(levelOf(S.floor)); }
  takeShots();
}
function resize() {
  if (!three) return;
  const stage = $('#stage'), { renderer, camera } = three, w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return; // hidden (printing)
  renderer.setSize(w, h, false);
  const tl = S.final ? $('#fbar') : $('#tl'), bar = tl.offsetHeight + 14;
  stage.style.setProperty('--tlh', bar + 'px'); stage.style.setProperty('--toolsh', $('#tools').offsetHeight + 'px');
  // the picture is centred in the free part of the window: above the slider and, on a narrow window, under the label
  const st = $('#stamp'), top = PHONE.matches && S.present < 0 && st.offsetHeight ? Math.min(st.offsetTop + st.offsetHeight, Math.round(h * 0.28)) : 0;
  const low = bar + (PHONE.matches && S.final && !$('#floors').hidden ? $('#floors').offsetHeight + 10 : 0); // and above the row of floors
  const free = h - low - top > h * 0.4 ? [top, h - low - top] : h - bar > h * 0.45 ? [0, h - bar] : null;
  if (free) { camera.aspect = w / Math.max(1, free[1]); camera.setViewOffset(w, free[1], 0, -free[0], w, h); }
  else { camera.clearViewOffset(); camera.aspect = w / Math.max(1, h); }
  camera.updateProjectionMatrix(); three.need = true;
  if (D && $('#track').clientWidth !== renderTimeline.w) renderTimeline();
}
let camAnim = null;
function moveCamera(pos, target, animate = true, dur = 750) {
  const { camera, controls } = three;
  cancelAnimationFrame(camAnim);
  if (!animate || reducedMotion()) { camera.position.copy(pos); controls.target.copy(target); controls.update(); three.need = true; return; }
  const p0 = camera.position.clone(), t0 = controls.target.clone(), start = performance.now();
  const step = now => {
    const k = Math.min(1, (now - start) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); controls.update(); three.need = true;
    if (k < 1) camAnim = requestAnimationFrame(step);
  };
  camAnim = requestAnimationFrame(step);
}
function viewDir() { return new THREE.Vector3(0.82, 0.6, 1.0).normalize(); }
function fitView(animate = true) {
  const narrow = three.camera.aspect < 1.15 ? Math.min(1.9, 1.15 / three.camera.aspect) : 1;
  const target = new THREE.Vector3(-1.5, 4.5, 0), far = $('#stage').clientWidth < 560 ? 62 : 84; // a phone: nearer, the structure fills the window
  moveCamera(target.clone().add(viewDir().multiplyScalar(far * narrow)), target, animate);
}
function flyToBox(a, b, pad = 1.9) {
  const c = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const size = Math.max(b[0] - a[0], (b[1] - a[1]) * 1.4, b[2] - a[2], 6);
  const narrow = three.camera.aspect < 1.15 ? Math.min(1.9, 1.15 / three.camera.aspect) : 1;
  moveCamera(c.clone().add(viewDir().multiplyScalar((size * pad + 6) * narrow)), c);
}
function boxOf(list) {
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (const n of list) { const e = M.els[n]; for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], e.min[k]); b[k] = Math.max(b[k], e.max[k]); } }
  return [a, b];
}
const msEls = k => M.els.filter(e => !e.hide && e.ms === k).map(e => e.n);

/* ---------- painting ---------- */
function paint() {
  if (!three || !D) return;
  if (S.final && FIN) { paintFinal(); return; }
  if (three.edges) three.edges.visible = true;
  three.finalN = -1;
  const shot = S.shot, plain = !!shot?.plain, mark = shot?.mark; // a still with states of its own; plain: what is built and what is not, nothing marked as new; mark: the elements to show in yellow (the milestone report)
  const st = S.states = shot?.states || statesAt(S.t);
  const fm = S.focus && MSK[S.focus].model ? MSK[S.focus] : null;
  const hue = S.col === 'milestone';
  const fresh = S.fresh = !S.hl && !hue && !plain && !mark ? freshAt(S.t) : null;
  const cols = three.colors, layers = [three.solid, three.next, three.ctx, three.ghost];
  for (const l of layers) l.n = 0;
  const shown = new Int8Array(M.els.length).fill(-1);
  for (const e of M.els) {
    if (e.hide || !e.ms) continue;
    const m = MSK[e.ms], s = st[e.n] || 'later';
    if (fm && m.i > fm.i) continue;
    if (S.bare && (s === 'later' || s === 'none')) continue; // the excavation step: only the site and the work under way
    let c, li;
    if (S.hl) {
      if (S.hl.has(e.n)) { c = KEY.next(); li = 0; }
      else if (s === 'built' || s === 'prog') { c = KEY.built(); li = 2; }
      else { c = KEY.ghost(); li = 3; }
    } else if (fm && m !== fm) {
      if (s === 'built' || s === 'prog') { c = KEY.built(); li = 2; } else { c = KEY.ghost(); li = 3; }
    } else if (hue) {
      c = msCol(m.n); li = s === 'built' || s === 'prog' ? 0 : 3;
    } else if (mark) { // the marked work in yellow, the rest built in grey, the still to come as outline
      if (s === 'built' || s === 'prog') { c = mark[e.n] ? KEY.prog() : KEY.built(); li = 0; } else { c = KEY.ghost(); li = 3; }
    } else { // three states: built, new (built since the last update, or under way), still to come
      if (s === 'built') { c = fresh?.[e.n] ? KEY.prog() : KEY.built(); li = 0; }
      else if (s === 'prog' && !plain) { c = KEY.prog(); li = 0; }
      else { c = KEY.ghost(); li = 3; }
    }
    for (let v = e.vo; v < e.vo + e.vn; v++) { cols[3 * v] = c.r; cols[3 * v + 1] = c.g; cols[3 * v + 2] = c.b; }
    const L_ = layers[li], arr = L_.ix.array, own = L_.owner;
    for (let j = 0; j < e.in; j++) arr[L_.n + j] = M.gidx[e.io + j];
    for (let j = 0; j < e.in / 3; j++) own[L_.n / 3 + j] = e.n;
    L_.n += e.in;
    shown[e.n] = li;
  }
  for (const l of layers) { l.g.setDrawRange(0, l.n); l.ix.needsUpdate = true; l.ix.clearUpdateRanges?.(); }
  three.colAttr.needsUpdate = true;
  if (three.edges) {
    const arr = three.eIdx.array; let k = 0;
    for (const pass of [0, 1]) {
      const from = k;
      for (const e of M.els) {
        const li = shown[e.n]; if (li < 0 || !three.edgeRange[e.n]) continue;
        if ((li <= 1) !== (pass === 0)) continue;
        const [o, n] = three.edgeRange[e.n]; for (let j = 0; j < n; j++) arr[k++] = o + j;
      }
      if (pass === 0) three.ePass = k - from;
    }
    three.eGeo.clearGroups(); three.eGeo.addGroup(0, three.ePass, 0); three.eGeo.addGroup(three.ePass, k - three.ePass, 1);
    three.eGeo.setDrawRange(0, k); three.eIdx.needsUpdate = true;
  }
  three.shown = shown;
  paintSelection();
  updateSite();
  three.need = true;
}
function paintSelection() {
  if (!three) return;
  const n = S.sel;
  if (n < 0 || !three.shown || three.shown[n] < 0) { three.selGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1)); three.need = true; return; }
  const e = M.els[n]; three.selGeo.setIndex(new THREE.BufferAttribute(M.gidx.slice(e.io, e.io + e.in), 1)); three.need = true;
}
function basementBox() { // the basement's footprint and depth (its elements on the basement level): the excavation
  const b = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, minY: 1e9 };
  M.els.forEach(e => {
    if (e.ms !== '1' || e.l !== 'B00') return;
    b.minX = Math.min(b.minX, e.min[0]); b.maxX = Math.max(b.maxX, e.max[0]); b.minZ = Math.min(b.minZ, e.min[2]); b.maxZ = Math.max(b.maxZ, e.max[2]); b.minY = Math.min(b.minY, e.min[1]);
  });
  return b.minX < b.maxX ? b : null;
}
function workAreas(st) { // where people work at this date: on the elements under way, grouped by the level they stand on
  const groups = new Map();
  M.els.forEach(e => {
    if (e.hide || st[e.n] !== 'prog' || (three?.shown && three.shown[e.n] < 0)) return;
    const upright = e.c === 'Structural Columns' || e.c === 'Walls';
    const y = upright ? e.min[1] : e.max[1], k = Math.round(y * 2) / 2;
    if (!groups.has(k)) groups.set(k, { y, n: 0, minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 });
    const g = groups.get(k); g.n++; g.y = Math.max(g.y, y);
    g.minX = Math.min(g.minX, e.min[0]); g.maxX = Math.max(g.maxX, e.max[0]); g.minZ = Math.min(g.minZ, e.min[2]); g.maxZ = Math.max(g.maxZ, e.max[2]);
  });
  return [...groups.values()].sort((a, b) => b.n - a.n).slice(0, 3).map(g => {
    const sx = Math.min(1.2, (g.maxX - g.minX) / 4), sz = Math.min(1.2, (g.maxZ - g.minZ) / 4);
    return { minX: g.minX + sx, maxX: g.maxX - sx, minZ: g.minZ + sz, maxZ: g.maxZ - sz, y: g.y, deck: true };
  });
}
function siteState(t) {
  const v = id => { const a = D.byId.get(id); return a ? valueAt(a, t) / 100 : 1; };
  const exc = D.byId.get('FUR.M.C.SB.SC.01');
  const excav = exc ? valueAt(exc, t) / 100 : 1, excEnd = exc ? exc.f + DAY : D.T0;
  // the working space round the basement is filled back. The programme has no activity for it, so it is shown over
  // the 10 days before the manhole in front of the house is built, as the manhole sits in the fill (else after the
  // basement milestone)
  const mh = (WORK['SB/MH']?.acts || []).map(id => D.byId.get(id)).filter(Boolean);
  const fillEnd = mh.length ? Math.min(...mh.map(a => a.s)) : (MSK['1']?.f ?? Infinity) + 11 * DAY;
  const fill = clamp((t - (fillEnd - 10 * DAY)) / (10 * DAY), 0, 1);
  const filling = fill > 0 && fill < 1;
  const st = S.states || statesAt(t);
  const areas = workAreas(st);
  let top = GROUND;
  M.els.forEach(e => { if (!e.hide && (st[e.n] === 'built' || st[e.n] === 'prog')) top = Math.max(top, e.max[1]); });
  const big = areas[0];
  return {
    excav, fill, blind: v('FUR.M.C.SB.CW.02'), spoil: excav < 1 ? excav : clamp(1 - (t - excEnd) / (25 * DAY), 0, 1),
    setup: { fence: v('FUR.M.M.GE.GEN.04'), office: v('FUR.M.M.GE.GEN.02'), warehouse: v('FUR.M.M.GE.GEN.03'), generator: v('FUR.M.M.GE.GEN.05'), baladia: v('FUR.M.M.GE.GEN.07') },
    demob: v('FUR.M.C.GE.HND.05') >= 1,
    structure: t >= excEnd && t <= Math.max(D.castEnd + 7 * DAY, D.structFinish + 2 * DAY),
    crane: t >= excEnd && t <= Math.max(D.castEnd + 5 * DAY, D.structFinish + 2 * DAY), // it stays until the last formwork is down
    props: propsAt(t),
    excavator: (excav > 0 && excav < 1) || filling ? 'dig' : excav >= 1 && t <= D.castEnd ? 'park' : null,
    tipper: (excav > 0 && excav < 1) || filling,
    mixer: t >= D.castStart && t <= D.castEnd,
    pour: D.pours.some(p => t >= p.s && t < p.f + DAY),
    areas, travelY: top,
    craneTarget: big ? { x: (big.minX + big.maxX) / 2, y: big.y, z: (big.minZ + big.maxZ) / 2 } : null,
  };
}
function updateSite() { if (site && D) { site.update(siteState(S.t)); three.need = true; } }

/* ---------- the faces of the model ---------- */
function facesOf(e) { // an element's faces that look up and down, as triangles (kept with it)
  if (e.faces) return e.faces;
  const P = M.pos, I = M.gidx, up = [], dn = [];
  for (let j = e.io; j < e.io + e.in; j += 3) {
    const a = I[j] * 3, b = I[j + 1] * 3, c = I[j + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny === 0 || Math.abs(ny) < 0.5 * Math.hypot(nx, ny, nz)) continue;
    (ny > 0 ? up : dn).push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
  }
  return (e.faces = { up, dn });
}
function faceY(e, x, z, list, lowest, cap = Infinity) { // the height of a face over the point (x, z): the lowest, or the highest one not above cap
  if (x < e.min[0] || x > e.max[0] || z < e.min[2] || z > e.max[2]) return null;
  let best = null;
  for (let k = 0; k < list.length; k += 9) {
    const x1 = list[k], z1 = list[k + 2], x2 = list[k + 3], z2 = list[k + 5], x3 = list[k + 6], z3 = list[k + 8];
    const d = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(d) < 1e-9) continue;
    const a = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / d, b = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / d, c = 1 - a - b;
    if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
    const y = a * list[k + 1] + b * list[k + 4] + c * list[k + 7];
    if (y <= cap && (best == null || (lowest ? y < best : y > best))) best = y;
  }
  return best;
}
function standAt(x, z, y) { // the height of the concrete a worker on the level y stands on at this point; null over an opening, at an edge, by a wall or a column
  const st = S.states; if (!M || !st) return y;
  const floor = (px, pz) => {
    let h = null;
    for (const e of M.els) {
      if (px < e.min[0] || px > e.max[0] || pz < e.min[2] || pz > e.max[2] || e.max[1] < y - 0.55 || e.min[1] > y + 1.9 || e.hide || (st[e.n] !== 'built' && st[e.n] !== 'prog')) continue;
      const f = facesOf(e), up = faceY(e, px, pz, f.up, false); if (up == null) continue;
      if (up > y + 0.3) { if ((faceY(e, px, pz, f.dn, true) ?? e.min[1]) < y + 1.9) return null; } // something stands here, or hangs too low
      else if (up > y - 0.55 && (h == null || up > h)) h = up;
    }
    return h;
  };
  const at = floor(x, z); if (at == null) return null;
  for (const [dx, dz] of [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) { const n = floor(x + dx, z + dz); if (n == null || Math.abs(n - at) > 0.25) return null; }
  return at;
}

/* ---------- slab formwork on the model ---------- */
// A suspended slab keeps its formwork from the programme's carpentry activity to its removal activity. The props are
// placed from the model: on a grid under the slab, each one down to the floor below. Illustrative, like the site.
const PROP_STEP = 1.5;
let PROPS = [];
function buildProps() {
  const deckEls = keys => keys.flatMap(k => (WORK[k]?.els || []).map(n => M.els[n])).filter(e => e.c === 'Floors' || e.c === 'Structural Framing');
  // one deck of formwork per floor (its slabs, its hordi slab with the blocks, and its beams), and one each for the
  // slab between L00 and L01 and for the ramp slab; the props follow the slab's formwork activities
  const decks = [...['GF', '1ST', '2ND', 'RF'].map(p => [`${p}/SLAB`, `${p}/HRD`, `${p}/BLK`, `${p}/BEAM`]), ['GF/UB'], ['1ST/UB'], ['B1/RSLB']];
  const bases = M.els.filter(e => !e.hide && (e.c === 'Floors' || e.c === 'Structural Foundations'));
  const s = PROP_STEP, edge = 0.3, alongX = M.box.maxX - M.box.minX >= M.box.maxZ - M.box.minZ, out = [];
  for (const keys of decks) {
    const els = deckEls(keys); if (!els.some(e => e.c === 'Floors')) continue;
    const under = (x, z) => { // the deck's underside over this point, and the slab there (none where a beam cuts through it)
      let y = null, slab = null, ys = null;
      for (const e of els) {
        const v = faceY(e, x, z, facesOf(e).dn, true); if (v == null) continue;
        if (y == null || v < y) y = v;
        if (e.c === 'Floors' && (ys == null || v < ys)) { ys = v; slab = e; }
      }
      return y == null ? null : { y, slab };
    };
    const minX = Math.min(...els.map(e => e.min[0])), maxX = Math.max(...els.map(e => e.max[0])), minZ = Math.min(...els.map(e => e.min[2])), maxZ = Math.max(...els.map(e => e.max[2]));
    const at = new Map();
    for (let gx = Math.ceil((minX + edge) / s); gx * s <= maxX - edge; gx++) for (let gz = Math.ceil((minZ + edge) / s); gz * s <= maxZ - edge; gz++) {
      const x = gx * s, z = gz * s, top = under(x, z);
      if (!top || [[edge, 0], [-edge, 0], [0, edge], [0, -edge]].some(([dx, dz]) => !under(x + dx, z + dz))) continue; // under the deck, clear of its edge
      const item = WORK[(top.slab ? top.slab.w : keys[0]).replace('/BLK', '/HRD')], acts = item ? linked(item) : [];
      const form = acts.find(a => a.stage === 'form'), strip = acts.find(a => a.stage === 'strip'); if (!form || !strip) continue;
      let y0 = null; // the floor it stands on
      for (const f of bases) { if (f.min[1] > top.y - 1) continue; const y = faceY(f, x, z, facesOf(f).up, false, top.y - 1); if (y != null && (y0 == null || y > y0)) y0 = y; }
      if (y0 == null || top.y - y0 > 5.5) continue;
      at.set(`${gx},${gz}`, { x, z, y0, y1: top.y, gx, gz, form, strip, ms: item.ms, w: item.key });
    }
    const span = new Map(); // each item's extent along the building: its props go up and come down along it
    for (const q of at.values()) { const c = alongX ? q.x : q.z, m = span.get(q.w) || [c, c]; span.set(q.w, [Math.min(m[0], c), Math.max(m[1], c)]); }
    for (const q of at.values()) {
      const [lo, hi] = span.get(q.w), nb = d => at.has(`${q.gx + d},${q.gz}`);
      out.push({ x: q.x, z: q.z, y0: q.y0, y1: q.y1, hx0: nb(-1) ? s / 2 : 0.3, hx1: nb(1) ? s / 2 : 0.3, u: hi > lo ? ((alongX ? q.x : q.z) - lo) / (hi - lo) : 0, form: q.form, strip: q.strip, ms: q.ms, w: q.w });
    }
  }
  PROPS = M.props = out; site.setProps(out);
}
function relinkProps() { // the props follow the formwork activities of the update in D: a report opened from the list brings its own (buildProps keeps the activities)
  for (const q of PROPS || []) { q.form = D.byId.get(q.form.id) || q.form; q.strip = D.byId.get(q.strip.id) || q.strip; }
}
function propsAt(t) { // the props standing on day t: put up as the formwork carpentry reaches them, taken down by its removal
  S.propsOn = 0;
  if (!PROPS.length || S.bare) return null;
  const fm = S.focus && MSK[S.focus].model ? MSK[S.focus] : null, memo = new Map(), on = new Uint8Array(PROPS.length);
  const val = a => { let v = memo.get(a); if (v == null) { v = valueAt(a, t) / 100; memo.set(a, v); } return v; };
  PROPS.forEach((q, i) => {
    if (fm && q.ms !== fm.k) return; // a milestone in focus shows its own formwork only
    const up = val(q.form), down = val(q.strip);
    if ((up >= 0.995 || up > q.u) && !(down >= 0.995 || down > q.u)) { on[i] = 1; S.propsOn++; }
  });
  return S.propsOn ? on : null;
}

/* ---------- milestone pins on the model ---------- */
const v3 = new THREE.Vector3();
function spread(items, gap, lo = -Infinity, hi = Infinity) { // items {p}, sorted by p: overlapping runs are spaced by gap around their mean
  let groups = items.map(v => ({ list: [v], p0: v.p }));
  for (let again = true; again; ) {
    again = false;
    for (let i = 1; i < groups.length; i++) {
      const a = groups[i - 1], b = groups[i];
      if (b.p0 < a.p0 + a.list.length * gap - 0.01) {
        const list = a.list.concat(b.list), mean = sum(list, v => v.p) / list.length;
        groups.splice(i - 1, 2, { list, p0: mean - (list.length - 1) * gap / 2 }); again = true; break;
      }
    }
  }
  for (const g of groups) { const span = (g.list.length - 1) * gap, p0 = clamp(g.p0, lo, Math.max(lo, hi - span)); g.list.forEach((v, j) => { v.p = p0 + j * gap; }); }
  return items;
}
function placePins() {
  const box = $('#pins'); if (!three || !M) return;
  box.hidden = S.final; if (S.final) return;
  const stage = $('#stage'), W = stage.clientWidth, H = stage.clientHeight, cam = three.camera, b = M.box;
  const proj = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z]; };
  const corners = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]].map(([x, z]) => ({ x, z, p: proj(x, 4, z) }));
  const right = corners.reduce((p, q) => (q.p[0] > p.p[0] ? q : p)), left = corners.reduce((p, q) => (q.p[0] < p.p[0] ? q : p));
  const useLeft = left.p[0] > 190 && (W - right.p[0] < 190 || (AR() && S.present >= 0 && W > 900)); // in an Arabic presentation the card sits on the right
  const cn = useLeft ? left : right;
  if (!box.children.length) {
    box.innerHTML = STRUCT.map(m => `<button type="button" class="pin" data-ms="${m.k}" style="--c:var(${m.c});--ct:var(${m.c}t)">${badge(m)}<span class="plb"><b></b><span></span></span></button>`).join('');
    box.querySelectorAll('.pin').forEach(p => p.addEventListener('click', () => focusMilestone(p.dataset.ms)));
  }
  const fm = S.focus && MSK[S.focus].model ? MSK[S.focus] : null, shown = [];
  box.querySelectorAll('.pin').forEach(p => {
    const m = MSK[p.dataset.ms];
    const hidden = !!fm && m.i > fm.i;
    const q = proj(cn.x + Math.sign(cn.x) * 1.2, m.lv, cn.z + Math.sign(cn.z) * 1.2);
    const off = q[2] > 1 || q[0] < -40 || q[0] > W + 40 || q[1] < 10 || q[1] > H - 10;
    p.hidden = hidden || off;
    if (!p.hidden) shown.push({ el: p, x: q[0], p: q[1] });
  });
  spread(shown.sort((a, b) => a.p - b.p), 30, 14, H - 14); // floors close together on screen (far views, phones): keep the pins apart
  shown.forEach(({ el: p }) => {
    const m = MSK[p.dataset.ms];
    p.classList.toggle('dim', !!fm && m !== fm);
    p.setAttribute('aria-pressed', String(S.focus === m.k));
    const name = msShort(m), state = msStateShort(m), nb = p.querySelector('.plb b'), ns = p.querySelector('.plb span');
    if (nb.textContent !== name) nb.textContent = name;
    if (ns.textContent !== state) ns.textContent = state;
  });
  // a close view puts the corner at the edge of the stage: keep the badges inside it and turn the labels inwards
  shown.forEach(v => { v.x = clamp(v.x, 19, W - 19); });
  const cut = shown.some(v => (useLeft ? v.x + 13 - v.el.offsetWidth < 4 : v.x - 13 + v.el.offsetWidth > W - 4));
  shown.forEach(({ el: p, x, p: y }) => {
    p.style.left = `${x}px`; p.style.top = `${y}px`;
    p.classList.toggle('left', useLeft !== cut);
  });
}
function msStateShort(m) {
  const at = S.t ?? D.dd, p = m.cost ? 100 * valueSum(m.acts, at) / m.cost : 0;
  if (p >= 99.95) return L('done', 'مُنجز');
  if (p > 0.05) return pc(p);
  return fmtD(Math.min(...m.acts.map(a => a.s)));
}

/* ---------- the Final look ---------- */
// The villa as designed (final.js, from the architectural model), on the real site without the works. The slider goes
// from today's structure to the finished villa: the frame grows to its full height over the first part, and the
// finishes follow it from the ground up. It is the 3D of Your villa (v4): shown while that place is open.
let revealAnim = null;
const ease = k => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
async function loadFinal() { // only when the release names the architectural model (the client's design, not public)
  if (!FILES.arc) return;
  try {
    const r = await fetch(FILES.arc, { cache: 'no-store' });
    if (!r.ok) return;
    const [mj, mod] = await Promise.all([r.json(), import('./final.js')]);
    FIN = mod.createFinal(mj, { centre: M.centre, renderer: three.renderer, scene: three.scene, shadows: three.shadows });
    FIN.setDark(THEME === 'dark');
  } catch (e) { console.warn('The Final look is not available:', e); FIN = null; }
  if (!FIN) { FILES.arc = null; renderVilla(); renderTabs(); renderTodayPics(); return; }
  renderFloors(); placeStage(); takeShots();
}
function todayTop() { // the top of the structure as it stands at the progress date
  const st = statesAt(D.dd); let top = GROUND;
  for (const e of M.els) if (!e.hide && e.ms && (st[e.n] === 'built' || st[e.n] === 'prog')) top = Math.max(top, e.max[1]);
  return top;
}
function paintFinal() { // the structure in plain concrete: today's, and above it the rest up to the height the slider has reached
  const v = S.reveal, top = FIN.todayTop ?? (FIN.todayTop = todayTop()), lv = S.floor ? levelOf(S.floor) : null;
  const hS = v <= 0 ? -Infinity : top + (M.box.maxY + 0.5 - top) * ease(v / 0.55);
  const st = S.states = statesAt(D.dd), L0 = three.solid, arr = L0.ix.array, own = L0.owner;
  const list = lv ? M.els.filter(e => !e.hide && e.ms && e.min[1] < lv.cut) // a floor: the structure below its cut, cut with the villa
    : M.els.filter(e => !e.hide && e.ms && (st[e.n] === 'built' || st[e.n] === 'prog' || e.min[1] < hS));
  if (lv) FIN.setCut(lv.cut); else { FIN.setCut(null); FIN.setReveal(ease((v - 0.3) / 0.7)); }
  cutStructure(!!lv);
  finalGarden(v, !!lv);
  if (three.edges) three.edges.visible = false;
  const key = `${lv ? lv.k : ''}|${list.length}`;
  if (key !== three.finalN) { // the set only grows with the slider, so its size (and the floor) says whether it changed
    three.finalN = key;
    const c = KEY.built(), cols = three.colors, shown = new Int8Array(M.els.length).fill(-1);
    for (const l of [three.solid, three.next, three.ctx, three.ghost]) l.n = 0;
    for (const e of list) {
      for (let k = e.vo; k < e.vo + e.vn; k++) { cols[3 * k] = c.r; cols[3 * k + 1] = c.g; cols[3 * k + 2] = c.b; }
      for (let j = 0; j < e.in; j++) arr[L0.n + j] = M.gidx[e.io + j];
      for (let j = 0; j < e.in / 3; j++) own[L0.n / 3 + j] = e.n;
      L0.n += e.in; shown[e.n] = 0;
    }
    for (const l of [three.solid, three.next, three.ctx, three.ghost]) { l.g.setDrawRange(0, l.n); l.ix.needsUpdate = true; }
    three.colAttr.needsUpdate = true; three.shown = shown;
  }
  three.need = true;
}
function finalGarden(v, plan) { // the planting of the finished villa: the design's own (it comes with the finishes, and a floor's plan has it cut with the villa), else the page's few trees, never over a plan
  const own = FIN?.garden; if (own) own.visible = v > 0.75 || plan;
  site.setFinal(true, !own && v > 0.75 && !plan);
}
function finalView(aspect = three.camera.aspect, dist = $('#stage').clientWidth < 560 ? 35 : 40) { // from the side street opposite, facing the front, as on the renders; nearer on a phone
  const narrow = aspect < 1.15 ? Math.min(1.9, 1.15 / aspect) : 1;
  const target = new THREE.Vector3(0.4, 4.6, 4), dir = new THREE.Vector3(-0.1, 0.19, 1).normalize();
  return { pos: target.clone().add(dir.multiplyScalar(dist * narrow)), target };
}
function finalLights(on) { // a lower sun from the front left models the facade, as on the renders
  const { sun, hemi } = three, dark = three.dark;
  if (on) { sun.position.set(-34, 46, 44); sun.intensity = dark ? 1.35 : 1.55; hemi.intensity = dark ? 1.15 : 1.25; }
  else { sun.position.set(36, 64, 30); sun.intensity = dark ? 1.35 : 1.65; hemi.intensity = dark ? 1.65 : 2.0; }
}
function setReveal(v) {
  S.reveal = clamp(v, 0, 1); $('#fR').value = String(Math.round(S.reveal * 1000));
  $('#fR').setAttribute('aria-valuetext', S.reveal < 0.02 ? L('Today', 'اليوم') : S.reveal > 0.98 ? L('Finished', 'بعد الاكتمال') : pc(100 * S.reveal));
  if (S.final) paint();
}
function animateReveal(a, b, dur) {
  cancelAnimationFrame(revealAnim);
  if (reducedMotion() || dur < 50) { revealAnim = null; setReveal(b); renderFinalPlay(); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    setReveal(a + (b - a) * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2));
    revealAnim = k < 1 ? requestAnimationFrame(step) : null;
    if (!revealAnim) renderFinalPlay();
  };
  revealAnim = requestAnimationFrame(step); renderFinalPlay();
}
function renderFinalPlay() {
  const b = $('#fPlay'); if (!b) return;
  b.querySelector('svg').innerHTML = revealAnim ? '<path d="M3 1.5h3v11H3zM8 1.5h3v11H8z"/>' : '<path d="M3 1.5l9 5.5-9 5.5z"/>';
  b.setAttribute('aria-label', revealAnim ? L('Pause', 'إيقاف مؤقت') : L('Play', 'تشغيل'));
}
function enterFinal(animate = true) {
  if (!FIN || S.final) return;
  stopPresentIfAny(); stopPlay(); select(-1);
  S.hl = null; S.hlKey = null; S.focus = null; S.open = null; S.t = D.dd;
  renderMilestones(); renderNextPressed(); updateTimeline(); saveHash();
  S.final = true; FIN.todayTop = todayTop(); three.finalN = -1;
  document.body.classList.add('final'); $('#tl').hidden = true; $('#fbar').hidden = false;
  FIN.setShown(true); finalLights(true); updateSite();
  const anim = animate && !reducedMotion();
  setReveal(anim ? 0 : 1);
  renderStamp(); renderFloors(); resize();
  const v = finalView(); moveCamera(v.pos, v.target, animate, 1200);
  if (anim) setTimeout(() => { if (S.final) animateReveal(0, 1, 4200); }, 500);
}
function exitFinal(animate = true) {
  if (!S.final) return;
  cancelAnimationFrame(revealAnim); revealAnim = null; renderFinalPlay();
  if (S.floor) setFloor(null, false);
  S.final = false; FIN.setShown(false); site.setFinal(false); finalLights(false);
  document.body.classList.remove('final'); $('#tl').hidden = false; $('#fbar').hidden = true;
  paint(); renderStamp(); renderFloors(); resize(); fitView(animate);
}
/* ---------- inside the villa, floor by floor (in the Final look) ---------- */
// The architectural model's rooms (rooms.json: each room's outline, floor height, plain name and the design's pictures
// of it), named by releases.json as rooms: the client's design, so published only behind the client's code. A floor
// cuts the villa 1.3 m above it, as in a plan (the cut walls dark), and names its rooms; a room with pictures opens them.
let ROOMS = null;
const ROOM_PIC = 0xE0C23E; // the brand yellow, deeper for the 3D (the light one washes out)
async function loadRooms() {
  if (!FILES.rooms) return;
  try {
    const r = await fetch(FILES.rooms, { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json();
    if (!Array.isArray(j.levels) || !Array.isArray(j.rooms)) return;
    const pics = new Set(RENDERS.map(x => x.f)), num = v => typeof v === 'number' && isFinite(v);
    const levels = j.levels.filter(l => l && /^[\w]+$/.test(l.k) && num(l.z) && num(l.cut));
    const rooms = j.rooms.filter(x => x && levels.some(l => l.k === x.k) && num(x.y) && Array.isArray(x.lp) && Array.isArray(x.loops) && x.loops.length && x.loops.every(lp => Array.isArray(lp) && lp.length >= 3))
      .map((x, i) => ({ ...x, i, r: (Array.isArray(x.r) ? x.r : []).filter(f => pics.has(f)) }));
    if (!rooms.length) return;
    ROOMS = { levels, rooms };
  } catch (e) { ROOMS = null; return; }
  renderFloors();
}
const levelOf = k => ROOMS?.levels.find(l => l.k === k) || null;
const sqm = () => L('m²', 'م²');
const roomName = r => L(r.en, r.ar || r.en);
const roomHas = r => r.r.length > 0 || roomPanos(r).length > 0; // stills of the room, or a 360° picture
function roomPics(r) { // the design's pictures of a room; a picture of one of several alike rooms says so
  if (!r) return [];
  return r.r.map(f => RENDERS.find(x => x.f === f)).filter(Boolean).map(p => (r.typical ? { ...p, en: `${p.en} (typical)`, ar: `${p.ar || p.en} (نموذجية)` } : p));
}
function renderFloors() {
  const box = $('#floors'); if (!box) return;
  box.hidden = !ROOMS || !S.final;
  if (box.hidden) return;
  const pics = k => ROOMS.rooms.some(r => r.k === k && roomHas(r));
  const SHORT = { B01: ['Basement', 'القبو'], L00: ['Ground', 'الأرضي'], L01: ['1st', 'الأول'], L02: ['2nd', 'الثاني'] }; // on a phone
  const rows = [['', L('Whole villa', 'الفيلا كاملة'), L('Villa', 'الفيلا')], ...ROOMS.levels.slice().reverse().map(l => [l.k, L(l.en, l.ar), SHORT[l.k] ? L(...SHORT[l.k]) : L(l.en, l.ar)])];
  box.innerHTML = `<span class="fh">${esc(L('Inside', 'من الداخل'))}</span>` + rows.map(([k, t, sh]) => `<button type="button" data-fl="${k}" aria-pressed="${(S.floor || '') === k}" aria-label="${esc(t)}"><span class="lg">${esc(t)}</span><span class="sh">${esc(sh)}</span>${k && pics(k) ? `<i title="${esc(L('Has pictures', 'فيه صور'))}">${ICON.cam}</i>` : ''}</button>`).join('');
  box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => setFloor(b.dataset.fl || null)));
}
function floorView(lv, aspect = three.camera.aspect) { // from the street, high: the whole floor, the front at the bottom
  const narrow = aspect < 1.15 ? Math.min(2.2, 1.15 / aspect) : 1, P = SURVEY.plot, { cx, cz } = M.centre;
  const target = new THREE.Vector3((P.x0 + P.x1) / 2 - cx, lv.z + 0.6, -(P.y0 + P.y1) / 2 - cz);
  target.z += 1.5; // a little to the front: the street side is nearer the camera and runs off first
  return { pos: target.clone().add(new THREE.Vector3(-0.14, 1.75, 1).normalize().multiplyScalar(42 * narrow)), target };
}
function cutStructure(on) { // on a floor the structure is cut with the villa, its cut walls and columns dark the same way
  const m = three.solid.m.material;
  if (on && !three.solidCap) {
    three.solidCap = new THREE.Mesh(three.solid.g, FIN.capMat); three.solidCap.frustumCulled = false; three.solidCap.raycast = () => {};
    three.scene.add(three.solidCap);
  }
  if (three.solidCap) three.solidCap.visible = on;
  // below the street the plot is earth round the basement: a box of it, seen only where it is cut (dark, as the walls)
  const under = on && S.floor && levelOf(S.floor).z < GROUND - 1;
  if (under && !three.soil) {
    const P = SURVEY.plot, { cx, cz } = M.centre, y0 = levelOf(S.floor).z - 0.6, y1 = GROUND + 0.2;
    const X0 = P.x0 - 1.5, X1 = P.x1 + 1.5, Y0 = P.y0, Y1 = P.y1 + 1.5; // to the neighbours' ground on the three built sides
    const g = new THREE.BoxGeometry(X1 - X0, y1 - y0, Y1 - Y0); g.translate((X0 + X1) / 2 - cx, (y0 + y1) / 2, -(Y0 + Y1) / 2 - cz);
    three.soil = new THREE.Mesh(g, FIN.capMat); three.soil.raycast = () => {}; three.scene.add(three.soil);
  }
  if (three.soil) three.soil.visible = !!under;
  if (!!m.clippingPlanes?.length === on) return;
  m.clippingPlanes = on ? [FIN.plane] : []; m.needsUpdate = true;
}
function setFloor(k, animate = true) {
  if (!FIN || !ROOMS || !S.final) return;
  const lv = k ? levelOf(k) : null;
  cancelAnimationFrame(revealAnim); revealAnim = null; renderFinalPlay();
  S.floor = lv ? lv.k : null; S.hoverRoom = null; closePhotos();
  document.body.classList.toggle('floor', !!lv);
  if (lv && S.reveal < 1) setReveal(1);
  buildRooms(lv);
  three.finalN = -1; paint(); renderStamp(); renderFloors(); resize();
  const v = lv ? floorView(lv) : finalView(); moveCamera(v.pos, v.target, animate, 1000);
}
function buildRooms(lv) { // the rooms of the floor shown: a fill each (for pointing at it) and a label
  if (!three.roomsG) { three.roomsG = new THREE.Group(); three.roomsG.name = 'rooms'; three.scene.add(three.roomsG); }
  const g = three.roomsG;
  for (const c of g.children.splice(0)) { c.geometry.dispose(); c.material.dispose(); }
  const box = $('#rooms'); box.innerHTML = '';
  g.visible = !!lv; three.roomLabels = [];
  if (!lv) return;
  const { cx, cz } = M.centre, dark = THEME === 'dark';
  for (const r of ROOMS.rooms.filter(x => x.k === lv.k)) {
    const v2 = ([X, Y]) => new THREE.Vector2(X - cx, Y + cz);
    const shp = new THREE.Shape(r.loops[0].map(v2));
    for (const h of r.loops.slice(1)) shp.holes.push(new THREE.Path(h.map(v2)));
    const geo = new THREE.ShapeGeometry(shp); geo.rotateX(-Math.PI / 2); geo.translate(0, r.y + 0.03, 0);
    const pic = roomHas(r), v360 = roomPanos(r).length > 0;
    const mat = new THREE.MeshBasicMaterial({ color: pic ? ROOM_PIC : dark ? 0xffffff : 0xfaf8f2, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 6; m.userData.room = r; r.mesh = m;
    g.add(m);
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(r.loops[0].map(([X, Y]) => new THREE.Vector3(X - cx, r.y + 0.04, -Y - cz))),
      new THREE.LineBasicMaterial({ color: pic ? ROOM_PIC : dark ? 0xffffff : 0x2c2a29, transparent: true, opacity: 0, depthWrite: false }));
    line.renderOrder = 7; line.raycast = () => {}; r.line = line; g.add(line);
    paintRoom(r);
    if (r.kind === 'service' && !pic) continue; // stairs, lift, tanks: named when pointed at
    const b = document.createElement('button');
    b.type = 'button'; b.className = `rlab${pic ? ' pics' : ''}${r.kind === 'outdoor' ? ' out' : ''}`;
    b.innerHTML = `<b>${esc(roomName(r))}</b>${pic ? `<i>${v360 ? '<span class="v3">360°</span>' : ''}${r.r.length ? ICON.cam : ''}${r.r.length > 1 ? `<span>${r.r.length}</span>` : ''}</i>` : `<small>${esc(r.a.toFixed(r.a < 10 ? 1 : 0))} ${esc(sqm())}</small>`}`;
    b.setAttribute('aria-label', `${roomName(r)}, ${r.a} ${sqm()}${v360 ? `, ${L('opens in 360°', 'تُعرض بزاوية 360°')}` : ''}${r.r.length ? `, ${L(`${r.r.length} picture${r.r.length > 1 ? 's' : ''}`, `${r.r.length} صورة`)}` : ''}`);
    b.addEventListener('click', () => openRoom(r));
    b.addEventListener('pointerenter', () => hoverRoom(r)); b.addEventListener('pointerleave', () => hoverRoom(null));
    box.appendChild(b); three.roomLabels.push({ r, b, w: 0, h: 0 });
  }
  // a label for every room it fits: the rooms with pictures first, then the big ones
  three.roomLabels.sort((a, b) => roomHas(b.r) - roomHas(a.r) || b.r.a - a.r.a);
  three.need = true;
}
function paintRoom(r) {
  const hov = S.hoverRoom === r, pic = roomHas(r), out = r.kind === 'outdoor';
  r.mesh.material.opacity = hov ? (pic ? 0.5 : 0.3) : pic ? 0.26 : 0;
  r.line.material.opacity = hov ? 0.95 : pic ? 0.85 : 0;
}
function hoverRoom(r) {
  if (S.hoverRoom === r) return;
  const was = S.hoverRoom; S.hoverRoom = r;
  if (was?.mesh) paintRoom(was); if (r?.mesh) paintRoom(r);
  $('#c').style.cursor = r ? 'pointer' : '';
  for (const l of three.roomLabels || []) l.b.classList.toggle('hov', l.r === r);
  showRoomTip(r);
  three.need = true;
}
function showRoomTip(r) { // a room with no label (small, or the stairs) is named when pointed at
  const tip = $('#roomTip');
  if (!r || (three.roomLabels || []).some(l => l.r === r && !l.b.hidden)) { tip.hidden = true; tip.dataset.i = ''; return; }
  tip.innerHTML = `<b>${esc(roomName(r))}</b><small>${esc(r.a.toFixed(1))} ${esc(sqm())}</small>`;
  tip.dataset.i = String(r.i); tip.hidden = false; three.need = true;
}
function roomAt(e) {
  if (!three.roomsG?.children.length || !e) return null;
  const c = $('#c'), b = c.getBoundingClientRect(), ray = three.roomRay || (three.roomRay = new THREE.Raycaster());
  ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), three.camera);
  const hit = ray.intersectObjects(three.roomsG.children.filter(o => o.isMesh), false)[0];
  return hit ? hit.object.userData.room : null;
}
function openRoom(r) {
  if (!r) return;
  const pics = roomPics(r), pv = roomPanos(r);
  if (pv.length) openPano(pv[0]);
  else if (pics.length) openList(pics, 0);
  else toast(`${roomName(r)} · ${r.a.toFixed(1)} ${sqm()} · ${L('No pictures of this room yet', 'لا صور لهذه الغرفة بعد')}`);
}
function placeRooms() { // the labels follow the view; one that would cover another is left out (pointing at its room names it)
  const box = $('#rooms'); if (!box) return;
  const on = !!(S.final && S.floor && three.roomLabels?.length);
  box.hidden = !on; if (!on) { $('#roomTip').hidden = true; return; }
  const stage = $('#stage'), W = stage.clientWidth, H = stage.clientHeight, cam = three.camera, { cx, cz } = M.centre, done = [];
  for (const l of three.roomLabels) {
    v3.set(l.r.lp[0] - cx, l.r.y + 0.05, -l.r.lp[1] - cz).project(cam);
    const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
    if (!l.w) { l.b.hidden = false; l.w = l.b.offsetWidth; l.h = l.b.offsetHeight; }
    const rc = [x - l.w / 2 - 2, y - l.h / 2 - 2, x + l.w / 2 + 2, y + l.h / 2 + 2];
    const hide = v3.z > 1 || rc[0] < 4 || rc[2] > W - 4 || rc[1] < 4 || rc[3] > H - 4 || done.some(d => rc[0] < d[2] && rc[2] > d[0] && rc[1] < d[3] && rc[3] > d[1]);
    l.b.hidden = hide;
    if (!hide) { done.push(rc); l.b.style.left = `${x}px`; l.b.style.top = `${y}px`; }
  }
  const tip = $('#roomTip'), r = !tip.hidden && ROOMS.rooms[+tip.dataset.i];
  if (r) { v3.set(r.lp[0] - cx, r.y + 0.05, -r.lp[1] - cz).project(cam); tip.style.left = `${(v3.x + 1) / 2 * W}px`; tip.style.top = `${(1 - v3.y) / 2 * H}px`; }
}
const compassEl = () => three.compassEl || (three.compassEl = $('#compass'));
function updateCompass() { // the needle points to true north as the view turns
  const el = compassEl(); if (!el) return;
  const { camera, controls } = three, fx = controls.target.x - camera.position.x, fz = controls.target.z - camera.position.z, l = Math.hypot(fx, fz);
  if (l < 1e-6) return;
  const f = { x: fx / l, z: fz / l }, r = { x: -f.z, z: f.x };
  const a = Math.atan2(NORTH.x * r.x + NORTH.z * r.z, NORTH.x * f.x + NORTH.z * f.z) * 180 / Math.PI;
  if (Math.abs(a - (three.compassA ?? 1e9)) < 0.3) return;
  three.compassA = a; el.style.setProperty('--a', `${a.toFixed(1)}deg`);
}

/* ---------- picking and the element card ---------- */
function setupPicking(canvas) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  let hovQ = null; // the room under the pointer, on a floor of the Final look (checked once a frame)
  canvas.addEventListener('pointermove', e => {
    if (!S.floor || e.pointerType === 'touch' || e.buttons) return;
    if (!hovQ) requestAnimationFrame(() => { const ev = hovQ; hovQ = null; hoverRoom(roomAt(ev)); });
    hovQ = e;
  });
  canvas.addEventListener('pointerleave', () => { if (S.floor) hoverRoom(null); });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 6) return;
    if (S.final) { if (S.floor) { const room = roomAt(e); if (room) openRoom(room); } return; }
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, three.camera);
    const hits = ray.intersectObjects([three.solid.m, three.next.m, three.ctx.m, three.ghost.m], false);
    const of = h => h.object.userData.layer.owner[h.faceIndex];
    const pick = hits.find(h => h.object === three.solid.m || h.object === three.next.m) || hits.find(h => h.object === three.ctx.m) || hits[0];
    select(pick ? of(pick) : -1);
  });
}
function select(n) { S.sel = n; paintSelection(); renderCard(); }
function renderCard() {
  const card = $('#card');
  if (S.sel < 0 || !M) { card.hidden = true; return; }
  const e = M.els[S.sel], m = MSK[e.ms], s = S.states?.[S.sel] || 'later', w = elemWhen(S.sel);
  const lv = LEVELS[e.l] ? L(...LEVELS[e.l]) : '';
  const word = { built: L('Built', 'تم التنفيذ'), prog: L('Under construction', 'قيد الإنشاء'), next: L(`Coming in the next ${AHEAD_WEEKS} weeks`, ['', 'خلال الأسبوع القادم', 'خلال الأسبوعين القادمين', 'خلال الأسابيع الثلاثة القادمة', 'خلال الأسابيع الأربعة القادمة'][AHEAD_WEEKS] || 'قريبًا'), later: L('Planned', 'مخطط') }[s];
  const sw = { built: S.fresh?.[S.sel] ? 'var(--k-prog)' : 'var(--built)', prog: 'var(--k-prog)', next: 'transparent', later: 'transparent' }[s];
  const when = s === 'built' ? (w.built ? L(`on ${fmtD(w.built, true)}`, `في ${fmtD(w.built, true)}`) : '')
    : s === 'prog' ? (w.built ? L(`to finish by ${fmtD(w.built, true)}`, `ينتهي بحلول ${fmtD(w.built, true)}`) : '')
      : w.start ? L(`starts ${fmtD(w.start, true)}`, `يبدأ ${fmtD(w.start, true)}`) : '';
  card.innerHTML = `<button class="x" type="button" aria-label="${esc(L('Close', 'إغلاق'))}">×</button>
    <h3>${esc(elName(e))}</h3><div class="k">${esc(lv)}</div>
    <div class="st"><i style="background:${sw};box-shadow:inset 0 0 0 1px var(--edge)"></i>${esc(word)} <span class="k" style="font-weight:400">${esc(when)}</span></div>
    ${linked(WORK[e.w]).length ? `<div class="k" style="margin-top:8px;display:flex;gap:8px;align-items:center;--c:var(${m.c});--ct:var(${m.c}t)">${badge(m)}<span>${esc(L('Part of', 'ضمن'))} <b style="color:var(--ink)">${esc(msName(m))}</b></span></div>
    <div class="row"><button class="btn" type="button" data-go="${m.k}">${esc(L('Show this milestone', 'عرض هذه المرحلة'))}</button></div>` : ''}`; // no activity in the plan yet: no milestone counts it
  card.hidden = false;
  card.querySelector('.x').onclick = () => select(-1);
  const go = card.querySelector('[data-go]'); if (go) go.onclick = () => { select(-1); focusMilestone(m.k, true); };
}

/* ---------- the panel ---------- */
function renderHeader() {
  const pct = wholePct();
  $('#hDate').textContent = fmtD(D.dd, true);
  const rep = $('#hRep'); if (rep) { rep.textContent = REL ? L('Progress report', 'تقرير الإنجاز') : ''; $('.brand').classList.toggle('hasrep', !!REL); } // printed: the page is live, so it has no report number
  $('#hDone').innerHTML = `<i></i>${esc(wholeTxt(pct))}`;
  $('#hFin').textContent = fmtD(D.hand, true);
}
function renderHero() {
  const pct = wholePct();
  $('#eyebrow').innerHTML = eyebrowHtml();
  $('#heroPct').textContent = wholeTxt(pct);
  $('#heroLbl').textContent = L('of the structural works done', 'من الأعمال الإنشائية مُنجزة');
  $('#heroBar i').style.width = `${clamp(pct, 0, 100)}%`;
  $('#heroBar').title = L(`${wholeTxt(pct)} done`, `${wholeTxt(pct)} مُنجز`);
  const was = wholeWas(), hasPrev = was != null; // the figure at the last update, counted the same way
  const up = !hasPrev ? 0 : byPlanner() ? Math.round((pct - was) * 10) / 10 : (parseInt(pc(pct), 10) || 0) - (parseInt(pc(was), 10) || 0); // as the two updates show them
  const nDone = MS.filter(m => m.st === 'done').length, onNow = MS.filter(m => m.st === 'prog');
  $('#kpis').innerHTML = [
    hasPrev ? [L('Since the last update', 'منذ التحديث السابق'), up > 0 ? `+${byPlanner() ? up.toFixed(1) : up}%` : pct > was + 0.05 ? '+<1%' : '0%', L(`up from ${wholeTxt(was)} on ${fmtD(D.prev.dd)}`, `ارتفاعًا من ${wholeTxt(was)} في ${fmtD(D.prev.dd)}`)]
      : [L('Done so far', 'المنجز حتى الآن'), wholeTxt(pct), L('of the structural works', 'من الأعمال الإنشائية')],
    [L('Milestones done', 'المراحل المنجزة'), L(`${nDone} of ${MS.length}`, `${nDone} من ${MS.length}`), onNow.length ? L(`Under way: ${onNow.map(msShort).join(', ')}`, `قيد التنفيذ: ${onNow.map(msShort).join('، ')}`) : ''],
    [L('Handover', 'التسليم'), fmtD(D.hand, true), handNote()],
  ].map(([k, v, sub]) => `<div class="kpi"><span class="kl">${esc(k)}</span><b>${esc(v)}</b><span class="ks">${esc(sub)}</span></div>`).join('');
  // what is new at this update: the work finished since the last one, one plain line per milestone
  let news = '';
  if (hasPrev) {
    const done = D.acts.filter(a => a.act >= 100 && prevPct(a) < 100 && a.ms !== 'S');
    const by = new Map(); for (const g of groupLines(done)) { if (!by.has(g.ms)) by.set(g.ms, []); by.get(g.ms).push(partDone(g)); }
    const sep = L(', ', '، ');
    const lines = [...by].map(([k, parts]) => `<li><span><b style="font-weight:500">${esc(msShort(MSK[k]))}:</b> ${esc(parts.length > 4 ? `${parts.slice(0, 3).join(sep)} ${moreWords(parts.length - 3)}` : parts.join(sep))}</span></li>`);
    if (lines.length) news += `<div><b>${esc(L(`Finished since ${fmtD(D.prev.dd)}`, `ما اكتمل منذ ${fmtD(D.prev.dd)}`))}</b><ul>${lines.join('')}</ul></div>`;
  }
  // the site photos of this update (taken since the last one), newest first
  const recent = PHOTOS.filter(p => p.t != null && p.t <= D.dd + DAY && (!hasPrev || p.t > D.prev.dd)).slice(-4).reverse();
  if (recent.length) news += `<div class="photos nph">${recent.map((p, i) => `<button type="button" data-nph="${i}" style="background-image:url('${esc(p.thumb || p.file)}')" aria-label="${esc(photoCap(p) || L('Site photo', 'صورة من الموقع'))}"><span>${esc(fmtD(p.t))}</span></button>`).join('')}</div>`;
  // a revision made since the last update is news, also when it is dated after the data date (issued the next day)
  if (D.rev && D.rev.date != null && D.rev.date > (D.prev?.dd ?? D.dd - 7 * DAY))
    news += `<div><b>${esc(revLead(false))}</b><ul><li class="n"><span>${esc(revNote())}</span></li></ul></div>`;
  $('#since').innerHTML = news;
  $$('#since [data-nph]').forEach(b => b.addEventListener('click', () => openList(recent, +b.dataset.nph)));
}
// From Report 3 on a floor's beams and its slab are one line, as they are one pour (pourOf), and their formwork is off once the last of it is
// down. The plan takes the beams' own formwork off on the very day the slab over them is cast (6 and 14 January in the plan of 31 Dec 2026, which
// Nabhani asked to check), so that removal gets no day of its own (nextWorks). apart: each part by itself, as the reports count them
const deckOf = a => { const [p, k] = (itemsOfAct(a.id)[0]?.key || '').split('/'); return k === 'BEAM' ? { p, beam: true } : k === 'SLAB' || k === 'HRD' ? { p, beam: false } : null; };
function groupLines(list, apart = false) { // activities -> one line per milestone and part, with their stages, biggest first
  const by = new Map();
  for (const a of list) {
    const part = actPart(a), k = a.ms + '|' + part;
    if (!by.has(k)) by.set(k, { ms: a.ms, part, acts: [], cost: 0 });
    const g = by.get(k); g.acts.push(a); g.cost += a.cost;
  }
  let lines = [...by.values()];
  if (!apart && repLook() >= 3) {
    const deck = new Map(); for (const g of lines) { const k = deckOf(g.acts[0]); if (k) deck.set(k.p, [...(deck.get(k.p) || []), g]); }
    for (const [x, y] of deck.values()) if (y) lines = lines.filter(g => g !== y).map(g => (g === x ? { ms: x.ms, part: L('beams and slab', 'الكمرات والبلاطة'), acts: [...x.acts, ...y.acts], cost: x.cost + y.cost } : g));
  }
  return lines.map(g => {
    const st = [...new Set(g.acts.map(a => a.stage))].filter(s => s !== 'other' && !(s === 'wp' && /waterproof|عزل/i.test(g.part))).sort((x, y) => STAGE[x].o - STAGE[y].o);
    return { ...g, st, stages: st.map(s => L(STAGE[s].en, STAGE[s].ar)).join(L(', ', '، ')) };
  }).sort((x, y) => MSK[x.ms].i - MSK[y.ms].i || y.cost - x.cost);
}
// A part counts as finished once its concrete (or its own defining work) is in or its formwork is off; with only earlier
// stages done, the words say which (17 Dec 2026: the planner had the first floor beams' formwork done, their steel half
// done and no concrete yet, and "Finished since" read "First floor: beams").
const partWhole = g => !g.st.length || g.st.some(s => s === 'strip' || DEFINING.includes(s));
const partDone = g => (partWhole(g) ? g.part : `${g.part} (${g.stages})`);
function msWhen(m) {
  if (m.st === 'done') return m.k === 'S' ? L(`Finished ${fmtMon(m.s)} – ${fmtMY(m.f)}`, `اكتمل ${fmtMon(m.s)} – ${fmtMY(m.f)}`) : L(`Finished ${fmtD(m.f, true)}`, `اكتمل ${fmtD(m.f, true)}`);
  if (m.st === 'prog') return L(`Finishing ${fmtD(m.f, true)}`, `ينتهي ${fmtD(m.f, true)}`);
  if (m.k === 'H') return L(`${fmtD(m.f, true)}`, `${fmtD(m.f, true)}`);
  return fmtRange(m.s, m.f);
}
const CHIP = { done: ['Done', 'مُنجز'], almost: ['Almost done', 'على وشك الانتهاء'], prog: ['In progress', 'قيد التنفيذ'], next: ['Next', 'التالي'], later: ['Planned', 'مخطط'] };
const chipKey = m => (m.st === 'prog' && m.pct >= 95 ? 'almost' : m.st); // 95% and up: only small works left
const chip = m => `<span class="chip ${m.st}">${m.st === 'done' ? ICON.check.replace('<svg', '<svg style="width:9px;height:9px;fill:currentColor"') : ''}${esc(L(...CHIP[chipKey(m)]))}</span>`;
function renderMilestones() {
  $('#ms').innerHTML = MS.map(m => {
    const open = S.open === m.k, ph = photosOf(m.k);
    return `<li style="--c:var(${m.c});--ct:var(${m.c}t)"><button class="mrow" type="button" data-ms="${m.k}" aria-expanded="${open}">
      ${badge(m)}<span class="nm">${esc(msName(m))}</span><span class="v">${esc(pc(m.pct))}</span>
      <span class="sub"><span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">${chip(m)}<span>${esc(msWhen(m))}</span></span><span style="display:inline-flex;gap:10px;align-items:center">${ph.length ? `<span class="cam">${ICON.cam}${ph.length}</span>` : ''}</span></span>
      <span class="mb"><i style="width:${clamp(m.pct, 0, 100)}%"></i></span></button>${open ? msDetail(m) : ''}</li>`;
  }).join('');
  $('#msTot').innerHTML = `<span>${esc(L('Overall progress', 'نسبة الإنجاز الإجمالية'))}</span><span class="mono">${esc(wholeTxt(wholePct()))}</span>`;
  $$('#ms .mrow').forEach(b => b.addEventListener('click', () => toggleMilestone(b.dataset.ms)));
  $$('#ms [data-play]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); playMilestone(b.dataset.play); }));
  $$('#ms .photos button[data-ph]').forEach(b => b.addEventListener('click', () => openPhotos(b.dataset.k, +b.dataset.ph)));
}
function msDateRows(m) { // the dates a client follows: the start, the last concrete pour, the finish (the handover: the last pour, the structure, the forecast finish when the handover has a day of its own, the handover); Site shows them when a milestone is opened in the list
  if (m.k === 'H') return [[L('Last concrete pour', 'آخر صبة خرسانة'), D.lastPour], [L('Structure finished', 'اكتمال الهيكل'), D.structFinish],
    ...(m.st !== 'done' && D.hand !== D.finish ? [[FCFIN(), D.finish]] : []), [m.st === 'done' ? L('Handed over', 'تم التسليم') : L('Handover', 'التسليم'), m.f]];
  const rows = [[m.s <= D.dd ? L('Started', 'البداية') : L('Starts', 'تبدأ'), m.s]];
  if (m.model && m.pour != null) rows.push([m.poured ? L('Concrete finished', 'اكتمل الصب') : L('Last concrete pour', 'آخر صبة خرسانة'), m.pour]);
  rows.push([m.st === 'done' ? L('Finished', 'اكتمل') : L('Finishes', 'ينتهي'), m.f]);
  return rows;
}
function msDates(m) { // the dates a client follows (for the handover also the baseline's finish, when it is another day)
  const rows = msDateRows(m);
  if (m.k === 'H' && m.st !== 'done' && D.bl != null && D.hand === D.finish && D.bl !== m.f) rows.at(-1).push(handNote().replace(/^./, c => c.toLowerCase()));
  const why = m.k === 'H' && D.rev && m.st !== 'done' ? `<p class="why">${esc(revLead(true))}: ${esc(revNote())}</p>` : '';
  return `<table class="dates"><tbody>${rows.map(([k, d, note]) => `<tr><th scope="row">${esc(k)}</th><td class="d">${esc(fmtD(d, true))}</td><td class="v">${note ? `<span>${esc(note)}</span>` : ''}</td></tr>`).join('')}</tbody></table>${why}`;
}
function msDetail(m) {
  const ph = photosOf(m.k);
  const playable = m.model || m.k === 'S';
  return `<div class="mdet"><p>${esc(msNote(m))}</p>
    ${msDates(m)}
    ${ph.length ? `<div><div class="eyebrow" style="margin-bottom:6px">${esc(L('Site photos', 'صور الموقع'))}</div><div class="photos">${ph.slice(0, ph.length > 6 ? 5 : 6).map((p, i) => `<button type="button" data-k="${m.k}" data-ph="${i}" style="background-image:url('${esc(p.thumb || p.file)}')" aria-label="${esc(photoCap(p))}"><span>${esc(fmtD(p.t, true))}</span></button>`).join('')}${ph.length > 6 ? `<button type="button" class="more" data-k="${m.k}" data-ph="5">+${ph.length - 5}</button>` : ''}</div></div>` : ''}
    ${playable ? `<div class="btns"><button class="btn pri" type="button" data-play="${m.k}">${ICON.play}${esc(L('Watch it being built', 'شاهد مراحل التنفيذ'))}</button></div>` : ''}</div>`;
}
const dayList = ts => { // "14, 19 Dec": days of one month share its name
  const out = []; ts.forEach((t, i) => { const nx = ts[i + 1]; out.push(nx != null && new Date(nx).getUTCMonth() === new Date(t).getUTCMonth() && !AR() ? String(new Date(t).getUTCDate()) : fmtD(t)); });
  return out.join(L(', ', '، '));
};
const nextHead = () => L(`Next ${AHEAD_WEEKS} weeks`, { 1: 'الأسبوع القادم', 2: 'الأسبوعان القادمان', 3: 'الأسابيع الثلاثة القادمة', 4: 'الأسابيع الأربعة القادمة' }[AHEAD_WEEKS] || `الأسابيع الـ${AHEAD_WEEKS} القادمة`);
function nextPlain() { // the look-ahead in plain words: one line per milestone with work in it (starts, concrete pours, finish)
  const { from, to } = D.next;
  return MS.filter(m => m.k !== 'S').map(m => {
    const acts = D.acts.filter(a => a.ms === m.k && a.act < 100 && Math.max(a.s, from) <= to && a.f + DAY > from);
    if (!acts.length) return null;
    const pours = [...new Set(D.pours.filter(p => p.f >= from && p.f <= to && p.last.some(a => acts.includes(a))).map(p => p.f))].sort((x, y) => x - y);
    const said = [];
    if (m.s >= from && m.s <= to) said.push(L(`work starts ${fmtD(m.s)}`, `تبدأ الأعمال ${fmtD(m.s)}`));
    if (pours.length) said.push(L(`concrete pour${pours.length > 1 ? 's' : ''} ${dayList(pours)}`, `صب الخرسانة ${dayList(pours)}`));
    if (m.f >= from && m.f <= to) said.push(m.k === 'H' ? L(`handover ${fmtD(m.f)}`, `التسليم ${fmtD(m.f)}`)
      : m.pct >= 95 ? L(`last small works, finished by ${fmtD(m.f)}`, `آخر الأعمال البسيطة، وتنتهي ${fmtD(m.f)}`) : L(`finished by ${fmtD(m.f)}`, `ينتهي ${fmtD(m.f)}`));
    if (!said.length) said.push(L('work continues', 'تستمر الأعمال'));
    const text = said.join(L('; ', '؛ '));
    return { ms: m.k, acts, pours, text, Text: AR() ? text : text[0].toUpperCase() + text.slice(1), key: `n|${m.k}`, wk: { from, to } };
  }).filter(Boolean);
}
function elsOf(acts) { // the model elements of these activities (asked when needed: the list is drawn before the model has loaded)
  const els = new Set(); for (const a of acts) for (const w of itemsOfAct(a.id)) for (const n of w.els) els.add(n);
  return els;
}
function renderNext() {
  const lines = nextPlain();
  $('[data-t=nextHead]').textContent = nextHead();
  $('#nextWin').textContent = fmtRange(D.next.from, D.next.to, false);
  const box = $('#next');
  if (!lines.length) { box.innerHTML = `<p class="empty">${esc(L('Nothing planned in this period.', 'لا أعمال مخططة في هذه الفترة.'))}</p>`; return; }
  box.innerHTML = `<ul class="nx">${lines.map(g => `<li><button type="button" data-nx="${esc(g.key)}" aria-pressed="${S.hlKey === g.key}" style="--c:var(${MSK[g.ms].c});--ct:var(${MSK[g.ms].c}t)">
    <span class="sw"></span><span class="t">${esc(msShort(MSK[g.ms]))}</span><span></span><span class="m">${esc(g.Text)}</span></button></li>`).join('')}</ul>`;
  $$('#next [data-nx]').forEach(b => b.addEventListener('click', () => { const g = lines.find(x => x.key === b.dataset.nx); if (g) highlight(g); }));
}
const isLatest = () => !REL || !RELS.length || REL.no === RELS[RELS.length - 1].no;
function renderReports() {
  const box = $('#secRep'), list = listedReps(), out = list.filter(r => !r.draft); box.hidden = !list.length; if (!list.length) return;
  const newest = out.length > 1 ? out[out.length - 1].no : null; // each report opens (or prints) straight from its line, over the page (Nabhani, 21 Dec 2026)
  $('#reps').innerHTML = list.slice().reverse().map(r => {
    const at = fmtD(parseIso(r.dataDate), true).replace(/ /g, '\u00a0'); // on a phone the line breaks before the date, not in it
    const cur = REL && r.no === REL.no, tag = r.draft ? L('Draft', 'مسودة') : r.no === newest ? L('Latest', 'الأحدث') : '';
    return `<li${cur ? ' class="cur"' : ''}><span class="rn">${esc(L(`Report ${r.no}`, `التقرير ${r.no}`))}</span><span class="rd">${esc(L(`progress at ${at}`, `الإنجاز حتى ${at}`))}</span>
      <span class="rb">${tag ? `<span class="here">${esc(tag)}</span>` : ''}<button type="button" data-open="${r.no}">${esc(L('Open', 'فتح'))}</button><button type="button" data-print="${r.no}">${esc(L('Print', 'طباعة'))}</button></span></li>`;
  }).join('');
  $$('#reps [data-open]').forEach(b => b.addEventListener('click', () => openPicReport(+b.dataset.open)));
  $$('#reps [data-print]').forEach(b => b.addEventListener('click', () => printReport(+b.dataset.print)));
}
function printReport(no) { // Print on a report's line: that report, to save as a PDF or print
  if (!canSizePaper) { if (REL && no === REL.no) window.print(); else openPicReport(no); return; } // a browser that cannot size the sheet: the live update's A4 figures, an older report to read
  openPicReport(no, true);
}
function highlight(g) {
  if (S.final) exitFinal(false);
  const els = elsOf(g.acts);
  if (S.hlKey === g.key || !els.size) { clearHighlight(); return; }
  stopPresentIfAny(); S.focus = null; S.hl = els; S.hlKey = g.key; S.hlLabel = `${msShort(MSK[g.ms])} · ${fmtRange(g.wk.from, g.wk.to, false)}`; S.t = D.dd;
  paint(); updateTimeline(); renderStamp(); renderNextPressed();
  const [a, b] = boxOf([...els]); flyToBox(a, b);
}
function clearHighlight() { S.hl = null; S.hlKey = null; S.hlLabel = ''; paint(); renderStamp(); renderNextPressed(); }
const renderNextPressed = () => $$('#next [data-nx]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nx === S.hlKey)));
function renderFoot() {
  const url = liveLink();
  $('#foot').textContent = L(
    `Figures from the project plan, progress at ${fmtD(D.dd, true)}. Each percentage counts every piece of work by its share of the whole plan. The 3D shows the same progress; the site set-up, machines and people on it are for illustration.`,
    `الأرقام من الخطة الزمنية للمشروع، الإنجاز حتى ${fmtD(D.dd, true)}. تُحتسب كل نسبة بوزن كل عمل حسب حصته من الخطة كاملة. النموذج ثلاثي الأبعاد يعرض الإنجاز نفسه، وتجهيزات الموقع والمعدات والعمال عليه للتوضيح فقط.`);
  $('#foot').insertAdjacentHTML('beforeend', `<span class="purl">${esc(L('Live page', 'الصفحة المباشرة'))}: <span dir="ltr">${esc(url)}</span></span>`);
}
function preparePrint() { // the printed page gets a still of the model (a WebGL canvas does not print) and the key under it
  if (!three || !M || PICREP) return; // the report brings its own pictures
  if (S.final) exitFinal(false); // the report shows the progress
  const { renderer, camera, scene } = three, pc = $('#pc'), src = renderer.domElement;
  renderer.setSize(1500, 640, false); camera.clearViewOffset(); camera.aspect = 1500 / 640; camera.updateProjectionMatrix();
  const cam = new THREE.PerspectiveCamera(36, 1500 / 640, 0.3, 900), v = repCam(); // every printed picture uses the reports' one view (on the line through the middle of the land), whatever view is on screen
  cam.position.copy(v.pos); cam.lookAt(v.target);
  renderer.render(scene, cam);
  pc.width = src.width; pc.height = src.height; pc.getContext('2d').drawImage(src, 0, 0);
  three.need = true; resize();
  const st = $('#stamp');
  const s2 = st.querySelector('.s2')?.textContent;
  $('#pcap').innerHTML = `<b>${esc(st.querySelector('b')?.textContent)}</b>${s2 ? `<span>${esc(s2)}</span>` : ''}<span>${esc(st.querySelector('.ey')?.textContent)}</span><span class="k">${st.querySelector('.k')?.innerHTML || ''}</span>`;
}
function renderStamp() {
  const st = $('#stamp'); if (!D) return;
  if (S.final) {
    const lv = S.floor ? levelOf(S.floor) : null;
    const seen = new Set(), list = lv ? ROOMS.rooms.filter(r => r.k === lv.k).flatMap(r => roomPics(r)).filter(p => !seen.has(p.f) && seen.add(p.f)) : [];
    const pvs = lv ? ROOMS.rooms.filter(r => r.k === lv.k).flatMap(r => roomPanos(r)) : [];
    const n = list.length, shown = Math.max(0, (n + pvs.length > 5 ? 4 : n + pvs.length) - pvs.length);
    const strip = n + pvs.length ? `<div class="rnd"><span>${esc(L('Pictures of this floor, from the design', 'صور هذا الدور، من التصميم'))}</span><div>${pvs.map((p, i) => `<button type="button" class="v3" data-pv="${i}" style="background-image:url('${p.thumb}')" aria-label="${esc(`${panoName(p)}, 360°`)}" title="${esc(`${panoName(p)} · 360°`)}"><span>360°</span></button>`).join('')}${list.slice(0, shown).map((r, i) => `<button type="button" data-i="${i}" style="background-image:url('${r.thumb}')" aria-label="${esc(renderName(r))}" title="${esc(renderName(r))}"></button>`).join('')}${n > shown ? `<button type="button" class="more" dir="ltr" data-i="${shown}" aria-label="${esc(L(`All ${n} pictures`, `كل الصور (${n})`))}">+${n - shown}</button>` : ''}</div></div>` : '';
    const head = lv ? [L('Inside', 'من الداخل'), L(lv.en, lv.ar), pvs.length ? L('Tap a room with a camera to see its pictures. A room marked 360° opens all around you.', 'اضغط على غرفة عليها كاميرا لعرض صورها. والغرفة المعلّمة بـ 360° تُعرض من حولك.') : L('Tap a room with a camera to see its pictures.', 'اضغط على غرفة عليها كاميرا لعرض صورها.')]
      : [L('From the design', 'من التصميم'), L('The finished villa', 'الفيلا بعد الاكتمال'), L('Materials and colours may still change.', 'قد تتغير المواد والألوان.')];
    st.innerHTML = `<span class="ey">${esc(head[0])}</span><b>${esc(head[1])}</b><span class="s2">${esc(head[2])}</span>${lv ? `<div class="frow">${strip}<button class="x" type="button">${esc(L('Whole villa', 'الفيلا كاملة'))}</button></div>` : ''}`;
    const x = st.querySelector('.x'); if (x) x.onclick = () => setFloor(null);
    st.querySelectorAll('.rnd button').forEach(b => { b.onclick = () => (b.dataset.pv != null ? openPano(pvs[+b.dataset.pv]) : openList(list, +b.dataset.i)); });
    return;
  }
  const t = S.t ?? D.dd, fm = S.focus ? MSK[S.focus] : null;
  const ey = t === D.dd ? L(`Progress at ${fmtD(t, true)}`, `الإنجاز حتى ${fmtD(t, true)}`) : t < D.dd ? L(`On site · ${fmtD(t, true)}`, `في الموقع · ${fmtD(t, true)}`) : L(`Planned for ${fmtD(t, true)}`, `المخطط في ${fmtD(t, true)}`);
  let title, sub = '';
  if (S.hl) title = L(`Coming next: ${S.hlLabel}`, `القادم: ${S.hlLabel}`);
  else if (fm) { title = `${fm.n ? fm.n + '. ' : ''}${msName(fm)}`; if (fm.model && waitsOnFormwork(fm, t)) sub = L(`Concrete poured, supports stay until ${fmtD(fm.f)}`, `اكتمل الصب، والشدات قائمة حتى ${fmtD(fm.f)}`); }
  else [title, sub] = nowText(t);
  const fw = S.propsOn ? `<span><i class="fw"></i>${esc(L('Supports in place', 'الشدات قائمة'))}</span>` : '';
  const key = S.col === 'milestone' && !S.hl
    ? STRUCT.map(m => `<span><i style="background:var(${m.c})"></i>${esc(msShort(m))}</span>`).join('') + fw + `<span><i class="ghost"></i>${esc(L('Faint: still to build', 'الباهت: لم يُنفذ بعد'))}</span>`
    : [['var(--built)', L('Built', 'تم التنفيذ')], S.hl ? ['var(--k-next)', L('Highlighted', 'المحدد')] : ['var(--k-prog)', freshWord(t)], [null, L('Still to come', 'لم يُنفذ بعد')]]
      .map(([c, w]) => `<span>${c ? `<i style="background:${c}"></i>` : '<i class="ghost"></i>'}${esc(w)}</span>`).join('') + fw;
  st.innerHTML = `<span class="ey">${esc(ey)}</span><b>${esc(title)}</b>${sub ? `<span class="s2">${esc(sub)}</span>` : ''}<div class="k">${key}</div>${fm || S.hl ? `<button class="x" type="button">${esc(L('Show the whole building', 'عرض المبنى كاملاً'))}</button>` : ''}`;
  const x = st.querySelector('.x'); if (x) x.onclick = () => { if (S.hl) clearHighlight(); else focusMilestone(null, true); };
}
const freshWord = t => (showsNew(t) ? L(`New since ${fmtD(D.prev.dd)}`, `الجديد منذ ${fmtD(D.prev.dd)}`) : L('Under way', 'قيد التنفيذ')); // the yellow on the model
// a floor whose concrete is all cast and that only waits for its formwork to come out
const waitsOnFormwork = (m, t) => { const p = valueSum(m.acts, t) / m.cost; return p > 0.0005 && p < 0.9995 && m.acts.every(a => a.stage === 'strip' || valueAt(a, t) >= 100); };
function nowText(t) { // what is happening on site on day t: [headline, second line]
  const exc = D.byId.get('FUR.M.C.SB.SC.01');
  const mob = MSK.S.acts.filter(a => a.id.startsWith('FUR.M.M.'));
  if (t < Math.min(...mob.map(a => a.s))) return [L('Before the start', 'قبل بدء الأعمال'), ''];
  if (exc) { const v = valueAt(exc, t); if (v > 0 && v < 100) return [L(`Excavation ${pc(v)}`, `الحفر ${pc(v)}`), '']; if (v <= 0) return [L('Setting up the site', 'تجهيز الموقع'), '']; }
  const on = STRUCT.filter(m => { const p = valueSum(m.acts, t) / m.cost; return p > 0.0005 && p < 0.9995; });
  const wait = on.filter(m => waitsOnFormwork(m, t)), work = on.filter(m => !wait.includes(m));
  const names = list => list.map(m => msShort(m)).join(L(', ', '، '));
  const until = wait.length === 1 ? L(`, until ${fmtD(wait[0].f)}`, ` حتى ${fmtD(wait[0].f)}`) : '';
  const waiting = wait.length ? L(`Supports in place: ${names(wait)}${until}`, `بانتظار فك الشدات: ${names(wait)}${until}`) : '';
  if (work.length) return [L(`Under way: ${names(work)}`, `قيد التنفيذ: ${names(work)}`), waiting];
  if (wait.length) return [waiting, ''];
  if (t >= D.hand + DAY) return [L('Structure complete and handed over', 'اكتمل الهيكل وتم التسليم'), ''];
  if (t >= D.structFinish + DAY) return [L('Structure complete', 'اكتمل الهيكل'), ''];
  return [L('The structure so far', 'الهيكل حتى الآن'), ''];
}
function renderPanel() { renderHeader(); renderHero(); renderMilestones(); renderNext(); renderReports(); renderFoot(); renderStamp(); renderToday(); renderWeekPhotos(true); renderVilla(); renderTabs(); }

/* ---------- the four places ---------- */
// Today (how far, what is new, the date), Site (the 3D and the photos on one slider), Your villa (the design's
// pictures, then the 3D and its floors) and Reports. The one 3D window stands in Site; while Your villa is open it
// moves there and shows the Final look.
function setView(v, opt = {}) {
  if (!VIEWS.includes(v) || (v === 'villa' && !hasVilla())) v = 'today';
  if (!opt.pop && D && v !== VIEW) { // the page's own entry for Back (see onPop): there while another place than Today is open
    if (VIEW === 'today' && !backView) { try { history.pushState({ fur: 'view' }, ''); backView = true; } catch (e) { /* a frame that keeps no history */ } }
    else if (v === 'today' && backView) { backView = false; history.back(); }
  }
  VIEW = v; document.body.dataset.view = v;
  $$('#tabs [data-view]').forEach(b => { if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (v !== 'site') { stopPresentIfAny(); stopPlay(); }
  placeStage();
  if (!opt.keepScroll) { $('#views').scrollTop = 0; if (PHONE.matches) scrollTo(0, 0); }
  if (D) saveHash();
  firstSite();
}
function placeStage() { // the 3D's place: Your villa while it is open (the Final look), else Site (the progress)
  if (!three) return;
  const work = $('#work'), inVilla = VIEW === 'villa' && !!FIN, home = inVilla ? $('#villaStage') : $('#vSite .app');
  if (work.parentNode !== home) home.appendChild(work);
  $('#vlWait').hidden = inVilla;
  resize();
  if (inVilla && !S.final) { enterFinal(false); villaReveal(); }
  else if (!inVilla && S.final) { exitFinal(false); three.refit = true; }
  if (VIEW === 'site' && three.refit && $('#stage').clientWidth) { three.refit = false; if (!S.focus && !S.hl) fitView(false); }
}
// The Back button. Away from Today, Back returns to Today before it leaves the page; with a picture open large, Back
// closes the picture, and the milestone report the same way. Two history entries of the page's own serve that, told
// apart by their state: one while another place than Today is open ('view'), one while a picture or the picture
// report is open ('pic').
let backView = history.state?.fur === 'view', backPic = false;
if (history.state?.fur === 'pic') history.back(); // reloaded with a picture open: step off the picture's entry
function onPop(e) {
  const st = e.state && e.state.fur;
  if (st === 'pano') { // back from a picture opened over a 360° view: the view stays; forward onto one that is closed: on
    backPic = false; if (LB) closePhotos();
    if (!PV) { history.back(); return; }
    backPano = true; backView = !!e.state.view; return;
  }
  if (st === 'pic' && !LB && !PICREP) { history.back(); return; } // forward onto a picture (or the milestone report) that is no longer open
  backPic = false; if (LB) closePhotos(); if (PICREP) closePicReport();
  if (PV) closePano(true);
  backView = st === 'view';
  const h = hashArgs(), v = h.get('v'), to = VIEWS.includes(v) ? v : h.get('m') || h.get('t') ? 'site' : 'today';
  if (to !== VIEW) setView(to, { pop: true }); else if (D) saveHash();
}
let siteSeen = false;
function firstSite() { // the first time Site is opened, the structure goes up from the first day to the progress date
  if (siteSeen || !three || VIEW !== 'site' || INTRO) return;
  siteSeen = true;
  for (const p of PHOTOS) if (p.thumb) new Image().src = p.thumb; // the small photos, ahead of the slider: none arrives late while it plays
  if (!hashArgs().get('t') && !S.focus && !S.hl && S.present < 0 && S.t === D.dd && !reducedMotion()) { wkHold = true; buildUp(); wkHold = S.playing; }
}
function renderTabs() {
  const b = $('#tabs [data-view=villa]'); if (b) b.hidden = !hasVilla();
  if (VIEW === 'villa' && !hasVilla()) setView('today');
}

/* ---------- Today ---------- */
// The sentence at the top: what was finished since the last update, and the next thing to watch for. A release may
// carry its own wording, approved with the update (releases.json: headline, headlineAr).
const hasPrev = () => !!(D.prev && D.prev.dd != null && D.prev.dd < D.dd);
const prevPct = a => D.prev.act.get(a.id) ?? valueAt(a, D.prev.dd); // where an activity stood at the last update; one added to the plan since then is placed by its own dates
// The whole structure's figure (his card, 14 Dec 2026): the planner's actual progress when the release gives it (progress, from the
// weekly report of the same date), the same in every place, with one decimal as in the weekly reports; else the page's own figure,
// each work counted by its share of the plan. The milestones keep their own figures (each milestone's share done).
const plannerOf = r => { const q = r?.progress, a = q?.actual == null ? NaN : +q.actual; return isFinite(a) && a >= 0 && a <= 100 ? a : null; };
const byPlanner = () => plannerOf(REL) != null;
const wholePct = () => plannerOf(REL) ?? 100 * D.del / D.total;
const wholeTxt = v => (byPlanner() ? `${(Math.round(v * 10) / 10).toFixed(1)}%` : pc(v));
function wholeWas() { // the figure at the last update, counted the same way; null when there is none
  if (!hasPrev()) return null;
  if (byPlanner()) return PLANHIST.find(q => q.t === D.prev.dd)?.actual ?? plannerOf(RELS.find(x => parseIso(x.dataDate) === D.prev.dd)); // the planner's own figure of that date: the page compares with the update before, a report with the report before
  return 100 * sum(D.acts, a => a.cost * prevPct(a) / 100) / D.total;
}
const plannerSays = () => L("as measured for the project's progress reports", 'كما يُقاس في تقارير إنجاز المشروع');
const MS_THE = { S: ['site set-up', 'تجهيز الموقع'], 1: ['the basement', 'القبو'], 2: ['the ground floor', 'الدور الأرضي'], 3: ['the first floor', 'الدور الأول'], 4: ['the second floor', 'الدور الثاني'], 5: ['the roof', 'السطح'], H: ['handover', 'التسليم'] };
const theMs = m => L(...MS_THE[m.k]);
const capFirst = s => (AR() || !s ? s : s[0].toUpperCase() + s.slice(1));
function finishedSince() { // the work finished since the last update: per milestone, its parts in plain words
  if (!hasPrev()) return [];
  const done = D.acts.filter(a => a.act >= 100 && prevPct(a) < 100 && a.ms !== 'S');
  const by = new Map(); for (const g of groupLines(done)) { if (!by.has(g.ms)) by.set(g.ms, []); by.get(g.ms).push(g); }
  return [...by].map(([ms, groups]) => ({ ms, groups, parts: groups.map(partDone) }));
}
function headline() {
  if (REL?.headline) return L(REL.headline, REL.headlineAr || REL.headline);
  const onNow = MS.filter(m => m.st === 'prog'), top = onNow.filter(m => m.pct < 95).pop() || onNow[onNow.length - 1];
  let a = null, said = null;
  if (hasPrev()) {
    const closed = MS.filter(m => m.st === 'done' && !msWasDone(m)).pop(), fin = finishedSince().filter(f => f.groups.some(partWhole)).pop(); // only a part that is itself finished makes the headline
    if (closed) a = closed.k === 'H' ? L('The structure is handed over', 'تم تسليم الهيكل') : closed.k === 'S' ? L('The site is set up', 'اكتمل تجهيز الموقع') : L(`${theMs(closed)} is finished`, `اكتملت أعمال ${theMs(closed)}`);
    else if (fin) {
      const g = fin.groups.filter(partWhole).sort((x, y) => y.cost - x.cost)[0], m = MSK[fin.ms];
      const w = itemsOfAct(g.acts[0].id)[0], named = !!(w && (PART[w.key] || (NAMING === 'planner' && PART_PL[w.key]))); // a part with a name of its own (the ramp, the water tank)
      const place = m.model && !(w && partOf(w)?.[2]) && (m.k !== '1' || !named); // no floor name before words that say where the part is
      const en = `the ${place ? `${m.short.toLowerCase()} ` : ''}${g.part}`, plural = /s$| and /.test(g.part);
      a = L(`${en} ${plural ? 'are' : 'is'} finished`, `اكتمل تنفيذ ${g.part}${place ? ` في ${m.shortAr}` : ''}`);
    }
  }
  if (!a) {
    if (top) { a = L(`work is under way on ${theMs(top)}`, `الأعمال جارية في ${theMs(top)}`); said = top; }
    else a = MS.every(m => m.st === 'done') ? L('the structural works are complete', 'اكتملت الأعمال الإنشائية') : L('the works are about to start', 'الأعمال على وشك البدء');
  }
  const { from, to } = D.next, inWin = t => t >= from && t <= to, open = MS.filter(m => m.k !== 'S' && m.st !== 'done');
  const starts = open.filter(m => m.k !== 'H' && m.pct < 0.05 && inWin(m.s))[0], hand = open.find(m => m.k === 'H' && inWin(m.f));
  const pours = [...new Set(D.pours.filter(p => !p.done && inWin(p.f)).map(p => p.f))].sort((x, y) => x - y), ends = open.filter(m => m.k !== 'H' && inWin(m.f))[0];
  let b = null;
  if (starts) b = L(`${theMs(starts)} starts on ${fmtD(starts.s)}`, `تبدأ أعمال ${theMs(starts)} في ${fmtD(starts.s)}`);
  else if (hand) b = L(`handover is on ${fmtD(hand.f)}`, `التسليم في ${fmtD(hand.f)}`);
  else if (pours.length) b = L(`the next concrete pour is on ${fmtD(pours[0])}`, `صب الخرسانة القادم في ${fmtD(pours[0])}`);
  else if (ends) b = L(`${theMs(ends)} will be finished by ${fmtD(ends.f)}`, `تنتهي أعمال ${theMs(ends)} في ${fmtD(ends.f)}`);
  else if (top && top !== said) b = L(`work continues on ${theMs(top)}`, `تستمر الأعمال في ${theMs(top)}`);
  return b ? L(`${capFirst(a)}, and ${b}.`, `${a}، و${b}.`) : `${capFirst(a)}.`;
}
// the page's update, by its progress date: only the reports have numbers (24 Dec 2026)
const eyebrowHtml = () => esc(L(`Progress at ${fmtD(D.dd, true)}`, `الإنجاز حتى ${fmtD(D.dd, true)}`))
  + (REL && isLatest() && parseIso(REL.next) + DAY > Date.now() ? ` <span class="nextu">· ${esc(L(`next update ${fmtD(parseIso(REL.next))}`, `التحديث القادم ${fmtD(parseIso(REL.next))}`))}</span>` : '');
const photosNow = () => PHOTOS.filter(p => p.t != null); // the page shows every photo; a report, the ones it was issued with (reportPhotos)
const picHtml = (p, attr, cls = '') => `<button type="button" class="pic${cls}" ${attr} style="background-image:url('${esc(p.thumb || p.file)}')" aria-label="${esc(`${photoCap(p) || L('Site photo', 'صورة من الموقع')}, ${fmtD(p.t, true)}`)}"><span class="cap">${cls ? '' : `<span>${esc(photoCap(p))}</span>`}<small>${esc(fmtD(p.t))}</small></span></button>`;
const STRIP = { S: ['Start', 'البدء'], 1: ['Basement', 'القبو'], 2: ['Ground', 'الأرضي'], 3: ['First', 'الأول'], 4: ['Second', 'الثاني'], 5: ['Roof', 'السطح'], H: ['Handover', 'التسليم'] };
const fmtDM = t => (AR() ? `${new Date(t).getUTCDate()}/${new Date(t).getUTCMonth() + 1}` : fmtD(t));
// the two facts under the sentence, each as [name, figure, note]
function factHandover() {
  return [L('Handover', 'التسليم'), fmtD(D.hand, true), handNote()];
}
function factDone() {
  const pct = wholePct(), was = wholeWas();
  return [L('Structural works done', 'المنجز من الأعمال الإنشائية'), wholeTxt(pct), was == null ? '' : wholeTxt(was) === wholeTxt(pct) ? L(`as on ${fmtD(D.prev.dd)}`, `كما في ${fmtD(D.prev.dd)}`) : L(`up from ${wholeTxt(was)} on ${fmtD(D.prev.dd)}`, `ارتفاعًا من ${wholeTxt(was)} في ${fmtD(D.prev.dd)}`)];
}
function renderToday() {
  if (!D || !$('#tdHead')) return;
  $('#tdEy').innerHTML = eyebrowHtml();
  $('#tdHead').textContent = headline();
  const fact = (k, v, sub) => `<div class="fact"><span>${esc(k)}</span><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  $('#tdFacts').innerHTML = fact(...factHandover()) + fact(...factDone());
  // the stages in one line: done, under way with its figure, and the day each of the others starts
  $('#tdStrip').innerHTML = MS.map(m => {
    const v = m.st === 'done' ? ICON.check : m.st === 'prog' ? esc(pc(m.pct)) : esc(fmtDM(m.k === 'H' ? m.f : m.s));
    const say = `${msName(m)}: ${m.st === 'done' ? L('done', 'مُنجز') : m.st === 'prog' ? pc(m.pct) : m.k === 'H' ? fmtD(m.f, true) : L(`starts ${fmtD(m.s, true)}`, `تبدأ ${fmtD(m.s, true)}`)}`;
    return `<li class="${m.st}"><button type="button" data-ms="${m.k}" aria-label="${esc(say)}" title="${esc(say)}"><i><b style="width:${m.st === 'done' ? 100 : clamp(m.pct, 0, 100)}%"></b></i><span>${esc(L(...STRIP[m.k]))}</span><small>${v}</small></button></li>`;
  }).join('');
  $$('#tdStrip [data-ms]').forEach(b => b.addEventListener('click', () => { setView('site'); const k = b.dataset.ms; if (S.open !== k) toggleMilestone(k); }));
  // what is new, and what comes next
  const sep = L(', ', '، '), fin = finishedSince(), nx = nextPlain();
  const finLines = fin.map(f => `<li><span><b>${esc(msShort(MSK[f.ms]))}:</b> ${esc(f.parts.length > 4 ? `${f.parts.slice(0, 3).join(sep)} ${moreWords(f.parts.length - 3)}` : f.parts.join(sep))}</span></li>`);
  if (D.rev && D.rev.date != null && D.rev.date > (D.prev?.dd ?? D.dd - 7 * DAY)) finLines.push(`<li><span><b>${esc(revLead(false))}:</b> ${esc(revNote())}</span></li>`);
  const nowLines = MS.filter(m => m.st === 'prog').map(m => `<li><span><b>${esc(msShort(m))}:</b> ${esc(pc(m.pct))}, ${esc(msWhen(m).replace(/^./, c => c.toLowerCase()))}</span></li>`);
  $('#tdLists').innerHTML = (finLines.length ? `<section class="blk"><h2><span>${esc(L(`Finished since ${fmtD(D.prev.dd)}`, `ما اكتمل منذ ${fmtD(D.prev.dd)}`))}</span></h2><ul>${finLines.join('')}</ul></section>`
    : nowLines.length ? `<section class="blk"><h2><span>${esc(L('Under way now', 'قيد التنفيذ الآن'))}</span></h2><ul>${nowLines.join('')}</ul></section>` : '')
    + `<section class="blk nxt"><h2><span>${esc(nextHead())}</span><small>${esc(fmtRange(D.next.from, D.next.to, false))}</small></h2>${nx.length ? `<ul>${nx.map(g => `<li><span><b>${esc(msShort(MSK[g.ms]))}:</b> ${esc(g.text)}</span></li>`).join('')}</ul>` : `<p class="empty">${esc(L('Nothing planned in this period.', 'لا أعمال مخططة في هذه الفترة.'))}</p>`}</section>`;
  // how the figure is counted, said once
  const big = MS.filter(m => m.model).sort((x, y) => y.cost - x.cost)[0], share = big && D.total ? Math.round(100 * big.cost / D.total) : 0;
  $('#tdFoot').textContent = byPlanner() ? L(`The percentage is the progress of the structural works, ${plannerSays()}. Dates are from the project plan.`,
    `النسبة هي إنجاز الأعمال الإنشائية ${plannerSays()}. التواريخ من الخطة الزمنية للمشروع.`) : L(`The percentage counts every piece of work by its share of the plan${share >= 35 ? `. ${capFirst(theMs(big))}, with its foundations, is ${share}% of it, so the figure runs ahead of the floors still to come` : ''}. Dates are from the project plan.`,
    `تُحتسب النسبة بوزن كل عمل حسب حصته من الخطة${share >= 35 ? `. ويمثل ${theMs(big)} مع أساساته ${share}% منها، ولذلك تتقدم النسبة على الأدوار التي لم تُنفذ بعد` : ''}. التواريخ من الخطة الزمنية للمشروع.`);
  renderTodayPics();
}
function renderTodayPics() { // the newest site photo on top (before any photo: the 3D at the progress date), the latest photos, and the ways on
  if (!D || !$('#tdHero')) return;
  const ph = photosNow().slice().reverse(), hero = ph[0], rest = ph.slice(1, 4);
  const still = SHOTS.today, box = $('#tdHero');
  if (hero) { box.innerHTML = picHtml({ ...hero, thumb: hero.file }, 'data-i="0"'); box.firstChild.onclick = () => openList(ph, 0); }
  else {
    box.innerHTML = `<button type="button" class="pic" ${still ? `style="background-image:url(${still})"` : ''} aria-label="${esc(L('See the site in 3D', 'عرض الموقع ثلاثي الأبعاد'))}"><span class="cap"><span>${esc(SHOTS.fresh ? L('The structure in 3D, with the new work in yellow', 'الهيكل ثلاثي الأبعاد، والجديد باللون الأصفر') : L('The structure in 3D, on its site', 'الهيكل ثلاثي الأبعاد في موقعه'))}</span><small>${esc(fmtD(D.dd))}</small></span></button>`;
    box.firstChild.onclick = () => setView('site');
  }
  const sec = $('#tdPhotos'); sec.hidden = rest.length < 2;
  if (!sec.hidden) {
    sec.innerHTML = `<h2><span>${esc(L('Latest photos', 'أحدث الصور'))}</span><button type="button" class="lnk">${esc(L(`All ${ph.length} photos`, `كل الصور (${ph.length})`))}</button></h2><div class="td-ph">${rest.map((p, i) => picHtml(p, `data-i="${i + 1}"`, ' sm')).join('')}</div>`;
    sec.querySelectorAll('.pic').forEach(b => { b.onclick = () => openList(ph, +b.dataset.i); });
    sec.querySelector('.lnk').onclick = () => { setView('site', { keepScroll: true }); showAllPhotos(true); $('#secPh').scrollIntoView({ block: 'start' }); };
  }
  const cards = [];
  if (hero) cards.push(['site', still, L('See it in 3D', 'شاهده ثلاثي الأبعاد'), SHOTS.fresh ? L(`The structure on ${fmtD(D.dd)}, with the new work in yellow`, `الهيكل في ${fmtD(D.dd)}، والجديد باللون الأصفر`) : L(`The structure on ${fmtD(D.dd)}, on its site`, `الهيكل في ${fmtD(D.dd)} في موقعه`)]);
  if (hasVilla()) { const r = villaHero(); cards.push(['villa', r ? r.thumb : SHOTS.final, L('Your villa', 'فيلتك'), L('The finished design, inside and out', 'التصميم النهائي من الداخل والخارج')]); }
  $('#tdCards').innerHTML = cards.map(([v, img, t, s]) => `<button type="button" class="go" data-go="${v}"><span class="im"${img ? ` style="background-image:url(${img})"` : ''}></span><span class="tx"><b>${esc(t)}</b><span>${esc(s)}</span></span></button>`).join('');
  $$('#tdCards [data-go]').forEach(b => { b.onclick = () => setView(b.dataset.go); });
}

/* ---------- Site: the photos near the slider's date, and all of them ---------- */
function photosNear(t) { // the photos of the three weeks up to day t, newest first; at the progress date also the ones taken since
  if (t > D.dd) return null; // ahead of the progress date: the plan, no photos yet
  const to = t >= D.dd ? Infinity : t + DAY;
  return PHOTOS.filter(p => p.t != null && p.t <= to && p.t > t - 21 * DAY).reverse().slice(0, 8);
}
let wkKey = null, wkAt = 0, wkHold = false; // wkHold: while the structure first goes up, the newest photos stay
function renderWeekPhotos(force) {
  const sec = $('#secPh'); if (!sec || !D) return;
  if (wkHold && !force) { if (S.playing) return; wkHold = false; }
  const all = photosNow(); sec.hidden = !all.length; if (sec.hidden) return;
  const t = S.t ?? D.dd, list = photosNear(t), key = `${LANG}|${list && list.length ? list.map(p => p.file).join(',') : `${list ? 'none' : 'plan'}${t}`}`;
  if (!force && key === wkKey) return;
  if (!force && S.playing && performance.now() - wkAt < 450) return; // while the slider plays: not on every day
  wkKey = key; wkAt = performance.now();
  const box = $('#wkph');
  if (!list) { $('#phWin').textContent = ''; box.className = ''; box.innerHTML = `<p class="wknote">${esc(L(`${fmtD(t, true)} is still ahead: this part of the slider shows the plan. Photos come with each update.`, `${fmtD(t, true)} لم يحن بعد: هذا الجزء من الشريط يعرض الخطة. تُضاف الصور مع كل تحديث.`))}</p>`; }
  else if (!list.length) { $('#phWin').textContent = ''; box.className = ''; box.innerHTML = `<p class="wknote">${esc(L(`No photos from the three weeks before ${fmtD(t, true)}.`, `لا صور من الأسابيع الثلاثة السابقة لتاريخ ${fmtD(t, true)}.`))}</p>`; }
  else {
    $('#phWin').textContent = fmtRange(list[list.length - 1].t, list[0].t, false);
    box.className = 'wkph'; box.innerHTML = list.map((p, i) => picHtml(p, `data-i="${i}"`)).join(''); box.scrollLeft = 0;
    box.querySelectorAll('.pic').forEach(b => { b.onclick = () => openList(list, +b.dataset.i); });
  }
  const btn = $('#bAllPh'); btn.hidden = all.length < 2;
  btn.textContent = btn.getAttribute('aria-expanded') === 'true' ? L('Hide the photos', 'إخفاء الصور') : L(`All ${all.length} photos`, `كل الصور (${all.length})`);
  if (!$('#allph').hidden) showAllPhotos(true);
}
function showAllPhotos(on) { // every photo, month by month, the newest first
  const box = $('#allph'), btn = $('#bAllPh'), all = photosNow().slice().reverse();
  box.hidden = !on; btn.setAttribute('aria-expanded', String(on));
  btn.textContent = on ? L('Hide the photos', 'إخفاء الصور') : L(`All ${all.length} photos`, `كل الصور (${all.length})`);
  if (!on) { box.innerHTML = ''; return; }
  const months = new Map(); all.forEach((p, i) => { const k = new Date(p.t).toLocaleDateString(LOC(), { month: 'long', year: 'numeric', timeZone: 'UTC' }); if (!months.has(k)) months.set(k, []); months.get(k).push([p, i]); });
  box.innerHTML = [...months].map(([k, list]) => `<div><h3>${esc(k)}</h3><div class="td-ph">${list.map(([p, i]) => picHtml(p, `data-i="${i}"`, ' sm')).join('')}</div></div>`).join('');
  box.querySelectorAll('.pic').forEach(b => { b.onclick = () => openList(all, +b.dataset.i); });
}

/* ---------- Your villa ---------- */
// The design's pictures, large and in groups: outside, then each floor with the rooms the pictures show (from the rooms
// file), then any left over. The 3D follows the first group: the Final look with its slider and its floors.
const villaHero = () => RENDERS.find(r => r.f === RINTRO[RINTRO.length - 1]?.f && r.kind === 'out') || RENDERS.find(r => r.kind === 'out') || RENDERS[0] || null;
function villaGroups() {
  const used = new Set(), groups = [], out = RENDERS.filter(r => r.kind === 'out');
  if (out.length) { groups.push({ k: 'out', name: L('Outside', 'من الخارج'), pics: out }); out.forEach(r => used.add(r.f)); }
  for (const lv of ROOMS ? ROOMS.levels.slice().sort((a, b) => (a.z < -1) - (b.z < -1) || a.z - b.z) : []) { // from the ground up, the basement last
    const rooms = ROOMS.rooms.filter(r => r.k === lv.k && roomHas(r)), pics = [], names = [], panos = rooms.flatMap(r => roomPanos(r));
    for (const r of rooms) for (const p of roomPics(r)) if (!used.has(p.f)) { used.add(p.f); pics.push(p); if (!names.includes(roomName(r))) names.push(roomName(r)); }
    for (const r of rooms) if (roomPanos(r).length && !names.includes(roomName(r))) names.push(roomName(r));
    if (pics.length || panos.length) groups.push({ k: lv.k, floor: lv.k, name: L(lv.en, lv.ar), sub: names.join(L(', ', '، ')), pics, panos });
  }
  const rest = RENDERS.filter(r => !used.has(r.f));
  if (rest.length) groups.push({ k: 'in', name: groups.length > (out.length ? 1 : 0) ? L('More rooms', 'غرف أخرى') : L('Inside', 'من الداخل'), pics: rest });
  return groups;
}
function renderVilla() {
  const top = $('#vlTop'); if (!top || !D) return;
  const groups = villaGroups(), hero = villaHero(), has3d = !!FILES.arc;
  const note = L('From the architectural design. Materials and colours may still change.', 'من التصميم المعماري. قد تتغير المواد والألوان.');
  top.innerHTML = (hero ? `<div class="vl-hero"><img src="${hero.file}" alt="${esc(renderName(hero))}"><div class="tx"><span class="ey">${esc(L('From the design', 'من التصميم'))}</span><h1>${esc(L('Your villa when it is finished', 'فيلتك عند اكتمالها'))}</h1><p>${esc(note)}</p></div><button type="button" class="hit" aria-label="${esc(L('Open this picture', 'فتح الصورة'))}"></button></div>` : '')
    + (groups.length + (has3d ? 1 : 0) > 1 ? `<nav class="vl-chips" aria-label="${esc(L('Parts of the villa', 'أجزاء الفيلا'))}">${groups.map((g, i) => `<button type="button" data-to="vlg-${g.k}">${esc(g.name)}</button>${i === 0 && has3d ? `<button type="button" data-to="vl3d">${esc(L('In 3D', 'ثلاثي الأبعاد'))}</button>` : ''}`).join('')}</nav>` : '');
  const sizes = '(max-width:600px) 100vw, (max-width:1340px) 46vw, 600px';
  const sec = g => {
    const list = g.pics, shown = g.k === 'out' && hero && list.length > 1 ? list.filter(p => p !== hero) : list; // the opening picture is not repeated under it
    return `<section class="vl-g" id="vlg-${g.k}"><header><h2>${esc(g.name)}</h2>${g.floor && has3d ? `<button type="button" class="btn" data-floor="${g.floor}">${esc(L('See this floor in 3D', 'عرض هذا الدور ثلاثي الأبعاد'))}</button>` : ''}${g.sub ? `<p>${esc(g.sub)}</p>` : ''}</header>
      <div class="vl-pics${shown.length + (g.panos || []).length < 2 ? ' one' : ''}">${(g.panos || []).map((p, i) => `<figure class="vl-360"><button type="button" data-pv="${i}" data-pg="${g.k}" aria-label="${esc(L(`${panoName(p)}: look around in 360°`, `${panoName(p)}: انظر حولك بزاوية 360°`))}"><span class="pan" aria-hidden="true"><img src="${p.thumb}" alt=""><img src="${p.thumb}" alt=""></span><span class="b3">360°</span><span class="go">${esc(L('Look around', 'انظر حولك'))}</span></button><figcaption>${esc(`${panoName(p)} · 360°`)}</figcaption></figure>`).join('')}${shown.map(p => `<figure style="--ar:${((p.w || 16) / (p.h || 9)).toFixed(3)}"><button type="button" data-g="${g.k}" data-i="${list.indexOf(p)}" aria-label="${esc(renderName(p))}"><img loading="lazy" decoding="async" src="${p.thumb}" srcset="${p.thumb} 720w, ${p.file} 2000w" sizes="${sizes}" alt="${esc(renderName(p))}"></button><figcaption>${esc(renderName(p))}</figcaption></figure>`).join('')}</div></section>`;
  };
  $('#vlFirst').innerHTML = groups.slice(0, 1).map(sec).join('');
  $('#vlRest').innerHTML = groups.slice(1).map(sec).join('');
  $('#vl3d').hidden = !has3d;
  $('#vlFoot').textContent = groups.length ? L('Pictures from the design, not photos.', 'الصور من التصميم، وليست صورًا من الموقع.') : '';
  const byK = Object.fromEntries(groups.map(g => [g.k, g]));
  if (hero) top.querySelector('.hit').onclick = () => { const g = groups.find(x => x.pics.includes(hero)); openList(g ? [hero, ...g.pics.filter(p => p !== hero)] : [hero], 0); };
  $$('#vVilla [data-g]').forEach(b => { b.onclick = () => openList(byK[b.dataset.g].pics, +b.dataset.i); });
  $$('#vVilla [data-pv]').forEach(b => { b.onclick = () => openPano(byK[b.dataset.pg].panos[+b.dataset.pv]); });
  const go = el => el?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  const to3d = () => go(PHONE.matches || $('#vl3d').offsetHeight > $('#views').clientHeight - 50 ? $('#villaStage') : $('#vl3d')); // the whole 3D in view; its heading too where there is room
  $$('#vVilla [data-to]').forEach(b => { b.onclick = () => (b.dataset.to === 'vl3d' ? to3d() : go($(`#${b.dataset.to}`))); });
  $$('#vVilla [data-floor]').forEach(b => { b.onclick = () => { to3d(); if (S.final) setFloor(b.dataset.floor); }; });
}
let villaSeen = false;
function villaReveal() { // the first time the villa's 3D is in view, it grows from today's structure to the finished villa
  if (villaSeen || VIEW !== 'villa' || !S.final || S.floor) return;
  const r = $('#villaStage').getBoundingClientRect(), vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  if (vis < 0.5 * Math.min(r.height, innerHeight)) return;
  villaSeen = true; if (!reducedMotion()) animateReveal(0, 1, 4200);
}

/* ---------- stills of the 3D, drawn off the page ---------- */
// The structure at the progress date with the new work in yellow (Today: "See it in 3D"), and the finished villa (the
// card to Your villa, while the design has no pictures).
const SHOTS = { today: null, final: null, fresh: false }; // fresh: the picture of today has new work on it
// A still is drawn with the page's own renderer, at another size and from a camera of its own; the page's view is then
// put back as it was. draw(grab, mode): mode(final) shows the progress or the finished villa, grab(pos, target) takes
// the picture. opt.ratio: device pixels to a picture pixel; opt.day: by day also on a dark page (a picture for paper).
function offscreen(W, H, draw, opt = {}) {
  const { renderer, scene } = three, src = renderer.domElement, ratio = renderer.getPixelRatio(), dark = three.dark;
  const keep = { t: S.t, focus: S.focus, hl: S.hl, sel: S.sel, bare: S.bare, col: S.col, final: S.final, reveal: S.reveal, floor: S.floor, shot: S.shot, playing: S.playing };
  const cam = new THREE.PerspectiveCamera(36, W / H, 0.3, 900);
  const grab = (pos, target, q = 0.86) => {
    cam.position.copy(pos); cam.lookAt(target); renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    return c.toDataURL('image/jpeg', q);
  };
  const mode = fin => { S.final = fin; if (FIN) FIN.setShown(fin); if (fin) finalGarden(S.reveal, !!S.floor); else site.setFinal(false); finalLights(fin); three.finalN = -1; paint(); };
  if (opt.day && dark) sceneTheme(false);
  if (opt.ratio) renderer.setPixelRatio(opt.ratio);
  renderer.setSize(W, H, false);
  if (three.roomsG) three.roomsG.visible = false;
  Object.assign(S, { t: D.dd, focus: null, hl: null, sel: -1, bare: false, col: 'progress', floor: null, reveal: 1, shot: null, playing: false });
  try { draw(grab, mode); } finally {
    Object.assign(S, keep);
    if (opt.day && dark) sceneTheme(true);
    if (opt.ratio) renderer.setPixelRatio(ratio);
    if (three.roomsG) three.roomsG.visible = !!S.floor;
    mode(keep.final);
    resize(); renderer.render(scene, three.camera); // back to the page's own size at once: no empty frame
  }
}
function takeShots() {
  if (!three || !three.ready || !D || !M || S.present >= 0) return;
  const W = 880, H = 550;
  offscreen(W, H, (grab, mode) => {
    mode(false);
    const target = new THREE.Vector3(-1.5, 2.4, 1); // near: what is built and what is new fill the picture
    SHOTS.today = grab(target.clone().add(viewDir().multiplyScalar(46)), target);
    SHOTS.fresh = M.els.some(e => !e.hide && e.ms && (S.states[e.n] === 'prog' || (S.states[e.n] === 'built' && !!S.fresh?.[e.n])));
    if (FIN) { mode(true); const v = finalView(W / H, 44); SHOTS.final = grab(v.pos, v.target); }
  });
  renderTodayPics();
}
// The reports' one view (Nabhani, 16 Dec 2026: "fix the angle to be centered in the middle of the land", the same
// "for all the coming reports for all kinds of views"): from over the street, on the line through the middle of the
// plot, facing its middle, far and high enough to hold the finished villa. Every 3D picture of every report is taken
// from it at 16:9, so the pictures of one report and the next line up; the A4 print's still uses it too.
const REP_CAM = { el: 40, y: 3, dist: 48 }; // degrees above the ground, the height looked at (m), how far (m); the lens is offscreen()'s 36°
function repCam() {
  const P = SURVEY.plot, { cx, cz } = M.centre, r = REP_CAM.el * Math.PI / 180;
  const target = new THREE.Vector3((P.x0 + P.x1) / 2 - cx, REP_CAM.y, -(P.y0 + P.y1) / 2 - cz);
  return { target, pos: target.clone().add(new THREE.Vector3(0, Math.sin(r), Math.cos(r)).multiplyScalar(REP_CAM.dist)) };
}
const REP_SHOT = { big: [704, 396], step: [384, 216], cover: [1280, 720] }; // the pictures' sizes, all 16:9
const REP_AHEAD = AHEAD_WEEKS * 7; // "What comes next": the days it looks at, from the day the report was issued (lookFrom)

/* ---------- the report ---------- */
// Report 1, 2, 3 … (Nabhani, 16 Dec 2026, in place of one report per finished milestone): each report tells the whole
// work from the start of the project to its progress date: the work so far, how it was built (the 3D at six moments),
// the works done and under way, where the whole structure stands (the figure, the curve, the seven milestones on a time
// line), the site photos, what comes next, the finished villa and the way to the live page. The next report is a draft
// that follows each planner update until Nabhani says to issue it (release.py --issue); then it does not change. Wide
// pages (1280 x 720 px) that read on a screen and print one to a sheet, in the house style of the company's progress
// reports (deck PRJ-DECK-TMPL-003): a title and a line under it top left, the logo top right, a small foot, warm grey
// table heads, olive for work done. The brand yellow marks only the new work in the 3D. It opens over the page; while
// it is open, printing (or saving as a PDF) gives the report. The A4 report of figures stays "Print this update".
let PICREP = false, picRun = 0, REL_LINK = null, picFrom = null; // picFrom: the list's button that opened the report, which takes the focus back when it closes. REL_LINK: the page's public address, when releases.json gives one (link)
let pageTitle = null; // the page's own title, kept while the report is open under its own
let PROJ; // the project's parties for the summary (releases.json "project", a private file like the design's); undefined until asked, null when there is none
const reportName = () => (REL ? L(`Report ${REL.no}`, `التقرير ${REL.no}`) : L('Report', 'التقرير'));
// How a report is laid out, kept in its release (look) so that an issued report stays as it was: 2 since 24 Dec 2026, from
// Nabhani's comments on Report 2: a plain cover, the logo straight on a picture, dark or light to suit it (inkPages), the
// caption and the page number of a photo in white on one black shade that rises from the bottom (.pr-shade), and the ahb
// logo on the workers of the 3D. Report 1 has no look: it keeps the first one. 3 since 31 Dec 2026, for Report 3, the first
// over a single week: the same pages, but "How it was built" starts from where the last report ended, shows no moment twice and
// names first what moved (projStory), a list of the coming weeks that is one or two lines too long stays on its page, and on
// "Progress over time" no milestone's number stands between the progress date's point and its % done (curveSvg).
const repLook = () => (REL ? clamp(+REL.look || 1, 1, 3) : 3);
// The plan's own finish, by its name: 17 Feb 2027 is the finish of the recovery baseline, not "as first planned" (Nabhani, 31 Dec 2026). So the
// pages and the reports from Report 3 on; Reports 1 and 2 are issued and keep their words. The day the plan now ends on is the forecast
const BLFIN = () => L('Recovery baseline finish', 'نهاية خطة التعافي الأساسية'), FCFIN = () => L('Forecast finish', 'النهاية المتوقعة');
function handNote() { // beside the handover's day (D.hand): the forecast when the plan now ends on another day, else the baseline's finish
  if (repLook() >= 3) return D.hand !== D.finish ? `${FCFIN()} ${fmtD(D.finish, true)}` : D.bl == null ? '' : D.bl === D.hand ? BLFIN() : `${BLFIN()} ${fmtD(D.bl, true)}`;
  return D.bl == null ? '' : D.bl === D.finish ? L('As first planned', 'كما خُطط من البداية') : L(`First planned for ${fmtD(D.bl, true)}`, `الموعد الأول ${fmtD(D.bl, true)}`);
}
const liveLink = () => REL_LINK || location.origin + location.pathname.replace(/index\.html$/, '');
let ready3d = null; const READY3D = new Promise(r => { ready3d = r; }); // true once the 3D can draw stills, false when it could not start
// a browser that can print on a sheet of the report's own size (@page size); without it the report is read on screen
const canSizePaper = (() => { try { const s = new CSSStyleSheet(); s.replaceSync('@page{size:10in 5in}'); const d = s.cssRules[0]?.style; return !!(d && (d.size || d.getPropertyValue('size'))); } catch (e) { return false; } })();
// the company, as on the last page of its reports
const AHB_CO = { name: 'Arabian Housing and Building Contracting Company', addr: ['Grand Tower, 17th Floor', 'King Fahad Branch Road', 'RGHA 7930, Riyadh', 'Kingdom of Saudi Arabia'], web: 'www.ahb.sa', mail: 'hello@ahb.sa' };
const msWasDone = m => hasPrev() && m.cost > 0 && 100 * sum(m.acts, a => a.cost * prevPct(a) / 100) / m.cost >= 99.95; // done already at the last update
function msStatus(m) { // "98% done · finishing 19 Dec 2026"
  if (m.st === 'done') return msWhen(m);
  if (m.st === 'prog') return L(`${pc(m.pct)} done · finishing ${fmtD(m.f, true)}`, `المنجز ${pc(m.pct)} · ينتهي ${fmtD(m.f, true)}`);
  return m.k === 'H' ? L(`Planned for ${fmtD(m.f, true)}`, `مخطط في ${fmtD(m.f, true)}`) : L(`Starts ${fmtD(m.s, true)} · finishing ${fmtD(m.f, true)}`, `يبدأ ${fmtD(m.s, true)} · ينتهي ${fmtD(m.f, true)}`);
}
const pct1 = v => `${(Math.round(v * 10) / 10).toFixed(1)}%`;
function overall() { // the figure for the whole structure: the planner's when the release gives it (progress: { actual, planned }), else the page's own, from the programme
  const a = plannerOf(REL), pl = REL?.progress?.planned == null ? NaN : +REL.progress.planned;
  if (a != null) return { pct: a, txt: pct1(a), planned: isFinite(pl) && pl >= 0 && pl <= 100 ? pl : null, planner: true };
  const v = 100 * D.del / D.total; return { pct: v, txt: pc(v), planned: null, planner: false };
}
function timeFacts() { // the days from the start to the finish first planned, and how many of them have passed at the progress date
  const end = D.bl ?? D.finish, all = Math.max(1, Math.round((end - D.start) / DAY)), past = clamp(Math.round((D.dd - D.start) / DAY), 0, all);
  return { all, past, left: all - past, pct: 100 * past / all };
}
const stageWord = a => (a.stage === 'other' || (a.stage === 'wp' && !/waterproof|membrane/i.test(a.name)) ? null : a.stage); // a work's stage, when its name says one
const workRow = g => { // a part of the works as a row: part, stages, last day, state
    const st = [...new Set(g.acts.map(stageWord).filter(Boolean))].filter(s => !(s === 'wp' && /waterproof|عزل/i.test(g.part))).sort((x, y) => STAGE[x].o - STAGE[y].o);
    return { ms: MSK[g.ms], part: capFirst(g.part), acts: g.acts, works: st.map(s => L(STAGE[s].en, STAGE[s].ar)).join(L(', ', '، ')), t: Math.max(...g.acts.map(a => a.f)),
      st: g.acts.every(a => a.act >= 100) ? 'done' : g.acts.some(a => a.act > 0) ? 'prog' : 'later', before: hasPrev() && g.acts.every(a => prevPct(a) >= 100) }; // before: done already at the progress it is compared with
};
const allWorks = () => MS.flatMap(m => groupLines(m.acts, true).map(workRow).sort((x, y) => x.t - y.t)); // every part of the work, milestone by milestone, in the order they finish
const workRows = acts => groupLines(acts).map(workRow).sort((x, y) => MSK[x.ms.k].i - MSK[y.ms.k].i || x.t - y.t); // these works as the report lists them
function nextWorks(t0, t1) { // the works planned between day t0 and t1 as the plan now stands, one row per part: the stages still to do in those days, and when they end
  let acts = D.acts.filter(a => a.act < 100 && a.f >= t0 && a.s < t1); // an activity the plan ends before t0 is taken as done
  if (repLook() >= 3) { // the beams' formwork is not told while the slab's beside it comes off only after these days (groupLines)
    const stands = p => D.acts.some(a => a.stage === 'strip' && a.act < 100 && a.s >= t1 && deckOf(a)?.p === p);
    acts = acts.filter(a => { const k = a.stage === 'strip' ? deckOf(a) : null; return !(k?.beam && stands(k.p)); });
  }
  return groupLines(acts).map(g => {
    const st = [...new Set(g.acts.map(stageWord).filter(Boolean))].filter(x => !(x === 'wp' && /waterproof|عزل/i.test(g.part))).sort((x, y) => STAGE[x].o - STAGE[y].o);
    return { ms: MSK[g.ms], part: capFirst(g.part), works: st.map(x => L(STAGE[x].en, STAGE[x].ar)).join(L(', ', '، ')), t: Math.max(...g.acts.map(a => a.f)) };
  }).sort((x, y) => x.t - y.t || MSK[x.ms.k].i - MSK[y.ms.k].i);
}
function foldStart(rows) { // the start-up works (site set-up, shop drawings ...) as one line, so the works table is about the structure
  const s = rows.filter(x => x.ms.k === 'S'); if (s.length < 3) return rows;
  const all = s.every(x => x.st === 'done'), m = s[0].ms;
  const row = { ms: m, part: L('Site set-up, shop drawings and the other start-up works', 'تجهيز الموقع والمخططات التنفيذية وبقية أعمال البدء'), works: worksWord(s.length), t: Math.max(...s.map(x => x.t)), st: all ? 'done' : 'prog', span: all ? msWhen(m) : '' };
  const at = rows.indexOf(s[0]); return [...rows.slice(0, at), row, ...rows.filter((x, i) => i > at && x.ms.k !== 'S')];
}
function projStory(n = 6, from = null) { // the structure at n moments from `from` (null: the start of the work) to the progress date, spread evenly over the work done in between (a sixth, a third ... the end): the day, the 3D states, what is new since the moment before, and the parts finished in between
  if (!M || !D) return [];
  const acts = D.acts.filter(a => MSK[a.ms]?.model), all = valueSum(acts, D.dd);
  const at0 = from != null && D.prev?.dd === from ? prevPct : null; // a later report starts from the progress the report before it showed, not from the plan's own days
  const t00 = from ?? Math.min(...acts.map(a => a.s)) - DAY, base = from == null ? 0 : sum(acts, a => a.cost * (at0 ? at0(a) : valueAt(a, from)) / 100); if (all - base <= 0 || t00 >= D.dd) return [];
  const find = goal => { let lo = t00, hi = D.dd; while (hi - lo > DAY) { const mid = lo + Math.max(1, Math.floor((hi - lo) / 2 / DAY)) * DAY; if (valueSum(acts, mid) >= goal) hi = mid; else lo = mid; } return hi; };
  const ts = [...new Set([...Array.from({ length: n - 1 }, (_, i) => find(base + (all - base) * (i + 1) / n)), D.dd])].sort((a, b) => a - b);
  const els = M.els.filter(e => !e.hide && e.ms && MSK[e.ms]?.model).map(e => e.n);
  const lastDay = g => Math.max(...g.acts.map(a => a.f)), groups = groupLines(acts), whole = (g, t) => g.acts.every(a => (at0 && t === from ? at0(a) : valueAt(a, t)) >= 99.95);
  let first = statesBy(t00); if (at0) { const f = freshAt(D.dd) || []; first = first.map((s, k) => (f[k] ? (s === 'built' ? 'prog' : s) : s && 'built')); }
  const later = repLook() >= 3;
  const steps = days => { let t0 = t00, was = first; return days.map(t => {
    const st = statesBy(t), mark = new Uint8Array(M.els.length);
    for (const k of els) if ((st[k] === 'built' || st[k] === 'prog') && was[k] !== 'built') mark[k] = 1;
    const done = groups.filter(g => whole(g, t) && !whole(g, t0)).sort((x, y) => lastDay(x) - lastDay(y)); // each part once: in the step where its last work finished
    let on = done.length && !(later && n <= 3 && t === D.dd) ? [] : groups.filter(g => !whole(g, t) && g.acts.some(a => valueAt(a, t) > 0.5));
    if (later) { // what moved in this step first; a part that only waits (for its formwork to come off, say) is named when nothing moved
      const was0 = a => (at0 && t0 === from ? at0(a) : valueAt(a, t0)), gain = new Map(on.map(g => [g, sum(g.acts, a => a.cost * (valueAt(a, t) - was0(a)))]));
      const moved = on.filter(g => gain.get(g) > 0); on = (moved.length ? moved : on).sort((x, y) => gain.get(y) - gain.get(x));
    }
    const s = { t, st, mark, done, on }; t0 = t; was = st; return s;
  }); };
  if (from == null || !later) return steps(ts);
  const news = l => l.every(s => s.mark.some(Boolean)); // each picture has something new to show
  const start = { t: from, st: first.map(s => (s === 'prog' ? 'later' : s)), mark: new Uint8Array(M.els.length), done: [], on: [], start: true }; // where the report before ended
  if (D.dd - from <= 10 * DAY) { // a report over a week or so: that, the day in between that best parts what is new, and the progress date; when no day does, the first and the last
    let l = steps([D.dd]), top = 0; if (!news(l)) return [];
    for (let t = from + DAY; t < D.dd; t += DAY) { // of the parts new in one step only, the fewer of the two; then as few as can be new in both; then the later day
      const two = steps([t, D.dd]), n = [0, 0, 0, 0]; for (const k of els) n[two[0].mark[k] + 2 * two[1].mark[k]]++;
      const v = Math.min(n[1], n[2]) - n[3] / 1e6; if (v > 0 && v >= top) { top = v; l = two; }
    }
    return [start, ...l];
  }
  let out = steps(ts); // longer: a moment that shows nothing new is left out (the progress date stays, so the one before it goes)
  for (let i; ts.length > 1 && (i = out.findIndex(s => !s.mark.some(Boolean))) >= 0;) { ts.splice(i === ts.length - 1 ? i - 1 : i, 1); out = steps(ts); }
  return out.length < 3 ? [start, ...out] : out;
}
function reportShots(story, cover) { // the report's 3D pictures, all from the reports' one view: the structure at the progress date (new since the last update in yellow), the next weeks as planned (their work in yellow), the moments of the story, the cover when there is no photo
  if (!three || !three.ready || !D || !M) return null;
  const out = { hero: null, cover: null, story: [], next: null }, v = repCam(), ratio = repLook() >= 2 ? 3 : 2; // finer since the workers wear the logo
  const take = ([W, H], list) => offscreen(W, H, (grab, mode) => { for (const [t, shot, put] of list) { S.t = t; S.focus = null; S.shot = shot; mode(false); if (repLook() >= 2) site.pose(v.pos); put(grab(v.pos, v.target, 0.9)); } }, { ratio, day: true });
  const now = statesBy(D.dd), t0 = lookFrom(), t1 = t0 + REP_AHEAD * DAY, at0 = statesBy(t0), then = statesBy(t1), soon = new Uint8Array(M.els.length);
  for (const e of M.els) if (!e.hide && e.ms && (then[e.n] === 'built' || then[e.n] === 'prog') && at0[e.n] !== 'built') soon[e.n] = 1; // the work planned in the report's three weeks
  const moment = s => [s.t, { states: s.st, mark: s.mark }, src => out.story.push(src)], large = story.length === 3 ? 1 : story.length === 2 ? 2 : 0; // of three moments the last is shown large, of two both
  site.setLook(repLook());
  try {
    take(REP_SHOT.big, [[D.dd, { states: now }, src => { out.hero = src; }], [t1, { states: then, mark: soon }, src => { out.next = src; }]]);
    if (cover) take(REP_SHOT.cover, [[D.dd, { states: now, plain: true }, src => { out.cover = src; }]]);
    if (story.length > large) take(REP_SHOT.step, story.slice(0, story.length - large).map(moment));
    if (large) take(REP_SHOT.big, story.slice(-large).map(moment));
  } finally { site.setLook(2); }
  return out;
}
function reportPhotos() { // the report's site photos, the oldest first: all of them, or 24 spread over the work; the newest goes on the cover (unless the release names one)
  // the ones it was issued with (photos: their files, set by release.py), so a photo added later goes to the next report, whatever day it
  // was taken on, and none shows in two (Nabhani, 21 Dec 2026: an issued report does not change). A draft: every photo no report before it
  // has. A release without the list: by their days, after the report before it (Report 1: from the start) up to its own
  const own = Array.isArray(REL?.photos) ? new Set(REL.photos) : null, p = prevRep(), had = new Set(RELS.filter(r => r.no < REL?.no).flatMap(r => r.photos || []));
  const cut0 = p && !p.photos ? repCut(p) : -Infinity, cut1 = REL && !REL.draft ? repCut(REL) : Infinity;
  const all = photosNow().filter(x => (own ? own.has(x.file) : !had.has(x.file) && x.t > cut0 && x.t <= cut1)), N = 24;
  const pages = all.length <= N ? all : Array.from({ length: N }, (_, i) => all[Math.round(i * (all.length - 1) / (N - 1))]);
  const pin = REL?.cover ? all.find(p => p.file === REL.cover || p.file.split('/').pop() === String(REL.cover)) : null; // the release may name the cover photo (cover)
  return { cover: pin || all[all.length - 1] || null, pages };
}
async function loadProject() { // the project's parties (private): asked once, when the report is first opened
  if (PROJ !== undefined) return PROJ;
  PROJ = null;
  if (FILES.project) try { const r = await fetch(FILES.project, { cache: 'no-store' }); if (r.ok) PROJ = await r.json(); } catch (e) { /* the summary names the villa and ahb only */ }
  return PROJ;
}
const monthStart = (t, k = 0) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1); };
const monthName = (t, first) => { const d = new Date(t); return d.getUTCMonth() === 0 || first ? fmtMY(t) : fmtMon(t); };
const lerp = (pts, d) => { // a value on a line through [day, value] points
  if (d <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (d <= pts[i][0]) { const [a0, v0] = pts[i - 1], [a1, v1] = pts[i]; return v0 + (v1 - v0) * (d - a0) / Math.max(1, a1 - a0); }
  return pts[pts.length - 1][1];
};
const planHist = list => (Array.isArray(list) ? list : []).map(q => ({ t: parseIso(q?.date), actual: q?.actual == null ? NaN : +q.actual, planned: q?.planned == null || !isFinite(+q.planned) ? null : +q.planned }))
  .filter(q => q.t != null && isFinite(q.actual) && q.actual >= 0 && q.actual <= 100).sort((a, b) => a.t - b.t); // the planner's figures by date, as data/releases.json and an issued report's own file keep them ("planner")
function plannerLines() { // the planner's figures up to the progress date, from 0 at the start: actual, and planned where the reports give it. An issued report has its own copy, so a change of the planner's later on does not reach it
  const kept = AWAY ? planHist(RELDATA?.planner) : [], hist = (kept.length ? kept : PLANHIST).filter(q => q.t > D.start && q.t < D.dd), pl = REL?.progress?.planned == null ? NaN : +REL.progress.planned;
  const plan = [[D.start, 0], ...hist.filter(q => q.planned != null).map(q => [q.t, q.planned]), ...(isFinite(pl) ? [[D.dd, pl]] : [])];
  return { act: [[D.start, 0], ...hist.map(q => [q.t, q.actual]), [D.dd, wholePct()]], plan: plan.length > 1 ? plan : null };
}
function curveSvg(me) { // the whole structure, day by day: as built to the progress date, then as planned to handover, with the milestones' finish days on it
  const later = repLook() >= 3, W = 1168, H = later ? 460 : 452, l = 52, r = 178, t = later ? 38 : 30, b = 40, w = W - l - r, h = H - t - b; // the marks clear of the page's heading
  const t0 = monthStart(D.start), t1 = monthStart(Math.max(D.finish, D.bl ?? 0) + DAY, 1), fcast = D.hand !== D.finish; // fcast: the line ends on the forecast, the handover has a day of its own
  const X = d => l + w * (d - t0) / (t1 - t0), Y = v => t + h * (1 - v / 100);
  // with the planner's figure: the progress reports' figures up to the progress date, then the plan's own course from that figure to the finish
  const own = d => 100 * valueSum(D.acts, d) / D.total, PL = byPlanner() ? plannerLines() : null, vd0 = own(D.dd), a0 = PL ? wholePct() : vd0;
  const val = !PL ? own : d => (d >= D.dd ? (vd0 >= 99.999 ? 100 : a0 + (own(d) - vd0) * (100 - a0) / (100 - vd0)) : lerp(PL.act, d));
  const tx = s => esc(AR() ? `\u202B${s}\u202C` : s); // Arabic in the drawing: embedded right to left
  const days = []; for (let d = D.start; d < D.finish + DAY; d += 2 * DAY) days.push(d);
  const pts = [...new Set([...days, D.dd, D.finish + DAY])].sort((x, y) => x - y);
  const path = list => list.map((d, i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(val(d)).toFixed(1)}`).join('');
  const out = [];
  for (const v of [0, 25, 50, 75, 100]) out.push(`<line x1="${l}" x2="${l + w}" y1="${Y(v)}" y2="${Y(v)}" class="g${v ? '' : ' z'}"/><text x="${l - 10}" y="${Y(v) + 4}" class="ya">${v}%</text>`);
  for (let d = t0; d < t1; d = monthStart(d, 1)) out.push(`<line x1="${X(d)}" x2="${X(d)}" y1="${t + h}" y2="${t + h + 6}" class="g"/><text x="${X(d) + 4}" y="${t + h + 22}" class="xa">${tx(monthName(d, d === t0))}</text>`);
  const xd = X(D.dd), xb = D.bl != null ? X(D.bl + DAY) : null;
  // the milestones' finish days on the line, numbered as on the page; a mark stands clear of the planned line too, and one too near
  // another is lifted just clear of it, so none reaches the page's heading. Report 1 keeps the marks it was approved with (an issued report does not change)
  let last = -1e9, lift = 0;
  const marks = MS.filter(q => q.model || q.k === 'H').map(x => { const d = x.f + DAY, cx = X(d), cy = Y(val(d)); lift = cx - last < 26 ? lift + 28 : 0; last = cx; return { x, d, cx, cy, y: cy - 22 - lift }; });
  if (REL?.no !== 1) [...marks].sort((p, q) => p.cx - q.cx).forEach((m, i, all) => {
    m.y = Math.min(m.cy, PL?.plan && m.d <= D.dd ? Y(lerp(PL.plan, m.d)) : m.cy) - 22;
    for (const q of all.slice(0, i)) if (m.cx - q.cx < 26) m.y = Math.min(m.y, q.y - Math.sqrt(26 * 26 - (m.cx - q.cx) ** 2));
  });
  // a label that a mark would cover: the progress date's goes to the left of its line, and a text on the left moves clear of the marks there
  const under = (x0, x1, y0, y1) => marks.filter(m => m.cx + 11 > x0 && m.cx - 11 < x1 && m.y + 11 > y0 && m.y - 11 < y1);
  const leftOf = (x, wide, y0, y1) => { for (let q; (q = under(x - wide, x, y0, y1)).length;) x = Math.min(...q.map(m => m.cx)) - 17; return x; };
  const dLab = L(`Progress date ${fmtD(D.dd, true)}`, `تاريخ الإنجاز ${fmtD(D.dd, true)}`), dW = dLab.length * L(6.8, 5.8), dLeft = under(xd + 6, xd + 6 + dW, t - 22, t - 12).length > 0;
  out.push(`<line x1="${xd}" x2="${xd}" y1="${t - 8}" y2="${t + h}" class="dd"/><text x="${dLeft ? leftOf(xd - 6, dW, t - 22, t - 12) : xd + 6}" y="${t - 12}" class="lbl"${dLeft ? ' text-anchor="end"' : ''}>${tx(dLab)}</text>`);
  const xe = X(D.finish + DAY), cross = later && !fcast && xb > xe + 6 && xb < xe + 96; // the baseline's finish falls on the handover's words: its line starts under them
  if (xb != null) out.push(`<line x1="${xb}" x2="${xb}" y1="${cross ? t + 34 : t}" y2="${t + h}" class="bl"/>`);
  // the planner's lines: dotted from the start to the first report (no figure before it), then through each report's figure
  const dot = (list, cls) => list.map(([d, v]) => `<circle cx="${X(d).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3.5" class="${cls}"/>`).join('');
  const line = (list, cls) => (list.length > 1 ? `<path d="${list.map(([d, v], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('')}" class="${cls}"/>` : '');
  if (PL?.plan) out.push(line(PL.plan.slice(0, 2), 'pl0') + line(PL.plan.slice(1), 'pl') + dot(PL.plan.slice(1), 'hq'));
  out.push(`<path d="${path(pts.filter(d => d >= D.dd))}" class="fc"/>${PL ? line(PL.act.slice(0, 2), 'ab0') + line(PL.act.slice(1), 'ab') + dot(PL.act.slice(1, -1), 'hp') : `<path d="${path(pts.filter(d => d <= D.dd))}" class="ab"/>`}`);
  const vd = val(D.dd), ve = val(D.finish + DAY), xl = leftOf(xd - 10, 92, Y(vd) - 26, Y(vd) - 8), low = later && xl < xd - 10; // a mark between the point and its figure: the figure goes under the point, not beside a milestone's number
  out.push(`<circle cx="${xd}" cy="${Y(vd)}" r="5" class="pt"/><text x="${low ? xd + 12 : xl}" y="${Y(vd) + (low ? (fcast ? 29 : 24) : -12)}" class="vl"${low ? '' : ' text-anchor="end"'}>${tx(L(`${wholeTxt(vd)} done`, `المنجز ${wholeTxt(vd)}`))}</text>`);
  const xh = fcast ? X(D.hand + DAY) : xe; // the forecast's words stand under the end of the line, the handover's beside its own day
  out.push(`<circle cx="${xe}" cy="${Y(ve)}" r="5" class="pe"/><text x="${xh + 12}" y="${Y(ve) + 5}" class="vl">${tx(L('Handover', 'التسليم'))}</text><text x="${xh + 12}" y="${Y(ve) + 23}" class="lbl">${tx(fmtD(D.hand, true))}</text>`);
  if (fcast) out.push(`<text x="${xe + 5}" y="${Y(ve) + 29}" class="lbl" text-anchor="end">${tx(FCFIN())}</text><text x="${xe + 5}" y="${Y(ve) + 46}" class="lbl" text-anchor="end">${tx(fmtD(D.finish, true))}</text>`);
  for (const { x, cx, cy, y } of marks) {
    const done = x.f < D.dd, cls = `mk${done ? ' done' : ''}${x === me ? ' me' : ''}`;
    out.push(`<line x1="${cx}" x2="${cx}" y1="${cy}" y2="${y + 11}" class="ld"/><g class="${cls}"><circle cx="${cx}" cy="${y}" r="11"/>${x.n ? `<text x="${cx}" y="${y + 4.5}">${x.n}</text>` : `<path d="M${cx - 4} ${y - 6}h1.4v12H${cx - 4}zM${cx - 2} ${y - 5.5}h7l-1.8 2.6L${cx + 5} ${y - 0.4}H${cx - 2}z"/>`}</g>`);
  }
  const fit = REL?.no !== 1 && !AR() ? ' one' : ''; // English is the wider: its keys sit a little closer, each on one line, clear of the page's foot (not in Report 1, which is issued)
  const keyRow = MS.filter(q => q.model || q.k === 'H').map(x => `<span class="${x === me ? 'me' : ''}"><i class="pr-num${x.f < D.dd ? ' done' : ''}">${x.n || ICON.flag}</i>${esc(msShort(x))} · ${esc(tie(fmtD(x.f, true)))}</span>`).join('');
  return `<figure class="pr-curve" dir="ltr"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(L('Progress over time', 'الإنجاز عبر الزمن'))}">${out.join('')}</svg></figure>
    <div class="pr-ckey${fit}"><span><i class="ab"></i>${esc(PL ? L('Actual, from the progress reports', 'الفعلي من تقارير الإنجاز') : L('As built', 'كما نُفّذ'))}</span>${PL?.plan ? `<span><i class="pl"></i>${esc(L('Planned, from the progress reports', 'المخطط من تقارير الإنجاز'))}</span>` : ''}<span><i class="fc"></i>${esc(fcast ? L(`Forecast, finish ${fmtD(D.finish, true)}`, `المتوقع، ينتهي ${fmtD(D.finish, true)}`) : PL ? L('As now planned from here', 'حسب الخطة الحالية من هنا') : L('As planned from here', 'حسب الخطة من هنا'))}</span>${PL ? `<span><i class="ab0"></i>${esc(L('Before the first report', 'قبل أول تقرير'))}</span>` : ''}${xb != null ? `<span><i class="bl"></i>${esc(later ? `${BLFIN()} ${fmtD(D.bl, true)}` : L(`Finish first planned ${fmtD(D.bl, true)}`, `النهاية حسب الخطة الأولى ${fmtD(D.bl, true)}`))}</span>` : ''}</div>
    <div class="pr-ckey pr-mkey${fit}">${keyRow}</div>`;
}
function ganttHtml(me) { // the seven milestones on one time line: the bar from start to finish, its done part in olive; the progress date and the finish first planned across
  const t0 = monthStart(D.start), t1 = monthStart(Math.max(D.finish, D.bl ?? 0) + DAY, 1), P = d => `${(100 * (d - t0) / (t1 - t0)).toFixed(2)}%`;
  const months = []; for (let d = t0; d < t1; d = monthStart(d, 1)) months.push(d);
  const mon = (d, i) => { const y = new Date(d).getUTCFullYear() % 100; return i === 0 || new Date(d).getUTCMonth() === 0 ? `${fmtMon(d)} ${y}` : fmtMon(d); };
  const grid = months.map(d => `<i class="mg" style="left:${P(d)}"></i>`).join('');
  const later = repLook() >= 3, fcast = D.hand !== D.finish; // fcast: the handover on the baseline's day, a line for the forecast
  const lines = `<i class="dd" style="left:${P(D.dd)}"></i>${fcast ? `<i class="ff" style="left:${P(D.finish + DAY)}"></i>` : ''}${D.bl != null ? `<i class="cf" style="left:${P(D.bl + DAY)}"></i>` : ''}`;
  const cls = x => ({ done: 'done', prog: 'prog', next: 'later', later: 'later' })[x.st];
  const rows = MS.map(x => `<tr${x === me ? ' class="me"' : ''}><td><span class="pr-nm"><i class="pr-num${x.st === 'done' ? ' done' : ''}">${x.n || (x.k === 'S' ? ICON.check : ICON.flag)}</i><span>${esc(msName(x))}</span></span></td>
    <td class="s-${cls(x)}">${esc(L(...CHIP[chipKey(x)]))}</td><td class="d">${esc(tie(fmtD(x.s, true)))}</td><td class="d">${esc(tie(fmtD(x.f, true)))}</td><td class="v">${esc(pc(x.pct))}</td>
    <td class="pr-tlc"><div class="pr-tl" dir="ltr">${grid}<span class="bar" style="left:${P(x.s)};width:${(100 * (x.f + DAY - x.s) / (t1 - t0)).toFixed(2)}%"><i style="width:${clamp(x.pct, 0, 100).toFixed(1)}%"></i></span>${lines}${x.k === 'H' && D.bl != null ? `<i class="dia" style="left:${P(D.bl + DAY)}"></i>` : ''}</div></td></tr>`).join('');
  return `<table class="pr-tb pr-gantt"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c3"><col class="c4"><col></colgroup>
    <thead><tr><th>${esc(L('Milestone', 'المرحلة'))}</th><th>${esc(L('Status', 'الحالة'))}</th><th>${esc(L('Start', 'البداية'))}</th><th>${esc(L('Finish', 'النهاية'))}</th><th>${esc(L('Done', 'المنجز'))}</th>
    <th class="pr-tlc"><div class="pr-mon" dir="ltr">${months.map((d, i) => `<span style="left:${P(d)}">${esc(mon(d, i))}</span>`).join('')}</div></th></tr></thead><tbody>${rows}</tbody></table>
    <div class="pr-ckey"><span><i class="bd"></i>${esc(L('Done', 'المنجز'))}</span><span><i class="bt"></i>${esc(L('Still to do', 'المتبقي'))}</span><span><i class="dd"></i>${esc(L(`Progress date ${fmtD(D.dd, true)}`, `تاريخ الإنجاز ${fmtD(D.dd, true)}`))}</span>${fcast ? `<span><i class="ff"></i>${esc(`${FCFIN()} ${fmtD(D.finish, true)}`)}</span>` : ''}${D.bl != null ? `<span><i class="dia"></i>${esc(later ? `${BLFIN()} ${fmtD(D.bl, true)}` : L(`Finish first planned ${fmtD(D.bl, true)}`, `النهاية حسب الخطة الأولى ${fmtD(D.bl, true)}`))}</span>` : ''}</div>`;
}
const tie = s => String(s).replace(/(?<!\d)(\d{1,2}) (\p{L}+)(?: (\d{4}))?/gu, (x, d, w, y) => `${d} ${w}${y ? ` ${y}` : ''}`); // a date keeps to one line
function picReportHtml(shots, qr, R) { // R: the story (the moments)
  const { story } = R, title = reportName(), villa = L(...T.app), sep = L(', ', '، ');
  const prev = prevRep(), from = repFrom(), sinceName = prev ? L(`Report ${prev.no}`, `التقرير ${prev.no}`) : ''; // a later report tells the time after the report before it
  const ov = overall(), tm = timeFacts(), all = allWorks(), { cover, pages: photos } = reportPhotos(), hero = villaHero();
  const later = repLook() >= 3, shown = all.filter(x => (from == null ? x.st !== 'later' : x.st === 'prog' || (x.st === 'done' && x.t >= from && !(x.before && D.prev.dd === from))));
  const works = foldStart(later ? workRows(shown.flatMap(x => x.acts)) : shown);
  const edited = p => (p.edited ? L('Edited for presentation', 'مُعدّلة للعرض') : '');
  const plain = repLook() >= 2; // the look of the pages (repLook)
  const logo = '<img class="pr-logo" src="ahb-logo.png" alt="ahb">', ltag = plain ? `<span class="pr-on lg" data-ink="3.2">${logo}</span>` : `<span class="pr-ltag">${logo}</span>`;
  const head = (h, sub) => `<header class="pr-hd"><div><h2>${esc(h)}</h2>${sub ? `<p>${esc(tie(sub))}</p>` : ''}</div>${logo}</header>`;
  const foot = no => `<footer class="pr-ft"><span>ahb</span><span>${esc(title)}</span><span>${esc(villa)}</span><b>${no}</b></footer>`;
  const page = (cls, h, sub, body) => no => `<section class="pr-page pr-in ${cls}">${head(h, sub)}<div class="pr-body">${body}</div>${foot(no)}</section>`;
  const key = (mk, bt = L('Built', 'تم التنفيذ'), rest = true) => `<div class="pr-key">${mk ? `<span><i class="n"></i>${esc(mk)}</span>` : ''}${bt ? `<span><i class="b"></i>${esc(bt)}</span>` : ''}${rest ? `<span><i class="g"></i>${esc(L('Still to come', 'لم يُنفذ بعد'))}</span>` : ''}</div>`;
  const shot = (src, tag) => (src ? `<figure class="pr-shot"><img src="${src}" alt="">${tag ? `<figcaption>${esc(tie(tag))}</figcaption>` : ''}</figure>` : '');
  const kv = (h, rows, cls = '') => `<div class="pr-kv${cls}">${h ? `<h3>${esc(h)}</h3>` : ''}<dl>${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(tie(v))}</dd></div>`).join('')}</dl></div>`;
  const stWord = { done: L('Done', 'مُنجز'), prog: L('In progress', 'قيد التنفيذ'), later: L('Planned', 'مخطط') };
  const link = liveLink(), code = qr ? qr.qrSvg(link) : null;
  const qrCard = `<div class="pr-qr">${code || ''}<div><b>${esc(L('Follow the work as it goes', 'تابع الأعمال أولًا بأول'))}</b><span>${esc(code ? L('Scan the code to open the live page', 'امسح الرمز لفتح الصفحة المباشرة') : L('The live page', 'الصفحة المباشرة'))}</span><small dir="ltr">${esc(link.replace(/^https?:\/\//, ''))}</small></div></div>`;
  const firstPlanned = fmtD(D.bl ?? D.finish, true), fcast = D.hand !== D.finish; // fcast: the handover stands on the baseline's day, the plan's own last day beside it
  const dateRows = [[L('Start', 'البداية'), fmtD(D.start, true)], [later ? BLFIN() : L('Finish, as first planned', 'النهاية حسب الخطة الأولى'), firstPlanned],
    [fcast ? L('Handover', 'التسليم') : L('Handover, as now expected', 'التسليم المتوقع الآن'), fmtD(D.hand, true)], ...(fcast ? [[FCFIN(), fmtD(D.finish, true)]] : [])];
  const span = from == null ? L(`From the start, ${fmtD(D.start, true)}, to ${fmtD(D.dd, true)}`, `من البداية في ${fmtD(D.start, true)} حتى ${fmtD(D.dd, true)}`)
    : L(`From ${fmtD(from, true)}, where ${sinceName} ended, to ${fmtD(D.dd, true)}`, `من ${fmtD(from, true)} حيث انتهى ${sinceName}، حتى ${fmtD(D.dd, true)}`);
  const newKey = hasPrev() ? L(`New since ${fmtD(D.prev.dd, true)}`, `جديد منذ ${fmtD(D.prev.dd, true)}`) : L('Under way', 'قيد التنفيذ');
  const saysOf = (AR() ? REL?.remarksAr || REL?.remarks : REL?.remarks) || [], remarks = Array.isArray(saysOf) ? saysOf.slice(0, 5) : []; // the team's remarks, when the release has them
  const pages = [], add = (f, sec = null) => pages.push({ f, sec });

  // the cover: plain, the villa's name and the report's number, so the work itself is met inside (Nabhani, 24 Dec 2026: "plain cover with no
  // information to make the client more excited for the rest of the report")
  if (plain) add(() => `<section class="pr-page pr-plain">${logo}<div><h1>${esc(villa)}</h1><p>${esc(title)}</p></div></section>`);
  // Report 1's: the newest site photo (the 3D when there is none), the report's number and the span it covers on the band under it
  const cimg = cover ? cover.file : shots?.cover || shots?.hero || null;
  const ctag = cover ? `<div class="pr-tag sm"><b>${esc(L('Site photo', 'صورة من الموقع'))} · ${esc(fmtD(cover.t, true))}</b><span>${esc(photoCap(cover))}${edited(cover) ? ` · ${esc(edited(cover))}` : ''}</span></div>`
    : cimg ? `<div class="pr-tag sm"><b>${esc(L('The structure in 3D', 'الهيكل ثلاثي الأبعاد'))} · ${esc(fmtD(D.dd, true))}</b></div>` : '';
  if (!plain) add(() => `<section class="pr-page pr-cover"><figure class="pr-ph">${cimg ? `<img src="${esc(cimg)}" alt="">` : ''}${ctag}</figure>
    <div class="pr-band"><div class="pr-ctitle"><span class="pr-ey">${esc(title)}</span><h1>${esc(villa)}</h1><h2>${esc(from == null ? L('The whole work so far', 'الأعمال كلها حتى الآن') : L(`The work since ${sinceName}`, `الأعمال منذ ${sinceName}`))}</h2><p>${esc(tie(span))}</p></div>
      <div class="pr-cside">${logo}<dl class="pr-cfacts">${[[L('Structural works done', 'المنجز من الأعمال الإنشائية'), ov.txt], [L('Handover', 'التسليم'), fmtD(D.hand, true)], [L('Progress at', 'الإنجاز حتى'), fmtD(D.dd, true)]].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(tie(v))}</dd></div>`).join('')}</dl></div></div></section>`);

  // the summary: the project and its parties, the key dates, and what is in the report
  add(no => {
    const P = PROJ || {}, who = (en, ar) => (en ? L(String(en), String(ar || en)) : null);
    const proj = [[L('Project', 'المشروع'), villa], [L('Owner', 'المالك'), who(P.owner, P.ownerAr)], [L('Designer', 'المصمم'), who(P.designer || 'ahb', P.designerAr)], [L('Contractor', 'المقاول'), who(P.contractor || 'ahb', P.contractorAr)], [L('Project manager', 'مدير المشروع'), who(P.pm, P.pmAr)]].filter(x => x[1]);
    const dates = [...dateRows, [L('Progress at', 'الإنجاز حتى'), fmtD(D.dd, true)], [L('Days passed', 'الأيام المنقضية'), L(`${tm.past} of ${tm.all}`, `${tm.past} من ${tm.all}`)]];
    const toc = pages.map((p, i) => (p.sec ? `<li><span>${esc(p.sec)}</span><b dir="ltr">${i + 1}</b></li>` : '')).join('');
    return `<section class="pr-page pr-in pr-sum">${head(L('Summary', 'الملخص'), L('Project, parties and key dates', 'المشروع والأطراف والتواريخ الرئيسية'))}
      <div class="pr-body"><div class="pr-cols"><div>${kv(L('Project', 'المشروع'), proj)}${kv(L('Key dates', 'التواريخ الرئيسية'), dates)}</div>
      <nav class="pr-toc"><h3>${esc(L('In this report', 'في هذا التقرير'))}</h3><ol>${toc}</ol></nav></div></div>${foot(no)}</section>`;
  });

  // the work so far: the figure, the milestones under way and finished, and the whole structure at the progress date
  {
    const pours = D.pours, poured = pours.filter(p => p.done).length, fin = all.filter(x => x.st === 'done').length;
    const nums = [[ov.txt, L('of the whole structure done', 'من الهيكل كاملًا منجز')], [L(`${fin} of ${all.length}`, `${fin} من ${all.length}`), L('parts finished', 'أجزاء مكتملة')]];
    if (pours.length) nums.push([L(`${poured} of ${pours.length}`, `${poured} من ${pours.length}`), L('concrete pours', 'صبات الخرسانة')]);
    const was = from == null ? null : wholeWas();
    const lede = from == null ? L(`The work started on ${fmtD(D.start, true)}. By ${fmtD(D.dd, true)} the whole structure is ${ov.txt} done; each milestone stands as below.`,
      `بدأت الأعمال في ${fmtD(D.start, true)}. وحتى ${fmtD(D.dd, true)} بلغ المنجز من الهيكل كاملًا ${ov.txt}، وموقف كل مرحلة كما يلي.`)
      : was != null && wholeTxt(was) === ov.txt ? L(`Since ${sinceName} (progress at ${fmtD(from, true)}) the whole structure stays at ${ov.txt} done; each milestone stands as below.`,
        `منذ ${sinceName} (الإنجاز حتى ${fmtD(from, true)}) بقي المنجز من الهيكل كاملًا ${ov.txt}، وموقف كل مرحلة كما يلي.`)
      : was != null ? L(`Since ${sinceName} (progress at ${fmtD(from, true)}) the whole structure went from ${wholeTxt(was)} to ${ov.txt} done; each milestone stands as below.`,
        `منذ ${sinceName} (الإنجاز حتى ${fmtD(from, true)}) ارتفع المنجز من الهيكل كاملًا من ${wholeTxt(was)} إلى ${ov.txt}، وموقف كل مرحلة كما يلي.`)
      : L(`By ${fmtD(D.dd, true)} the whole structure is ${ov.txt} done; each milestone stands as below.`, `حتى ${fmtD(D.dd, true)} بلغ المنجز من الهيكل كاملًا ${ov.txt}، وموقف كل مرحلة كما يلي.`);
    const rows = MS.filter(x => x.k !== 'H').map(x => `<li${x.st === 'later' || x.st === 'next' ? ' class="later"' : ''}><span><i class="pr-num${x.st === 'done' ? ' done' : ''}">${x.n || ICON.check}</i>${esc(msShort(x))}</span><b>${esc(tie(x.st === 'done' ? msWhen(x) : x.pct > 0.05 ? L(`${pc(x.pct)} · finishing ${fmtD(x.f, true)}`, `${pc(x.pct)} · ينتهي ${fmtD(x.f, true)}`) : L(`Starts ${fmtD(x.s, true)}`, `يبدأ ${fmtD(x.s, true)}`)))}</b></li>`).join('');
    add(page('pr-msp pr-sofar', L('The work so far', 'الأعمال حتى الآن'), span, `<div class="pr-split${shots?.hero ? '' : ' one'}"><div class="pr-txt">
      <p class="pr-lede">${esc(tie(lede))}</p><div class="pr-left pr-mss"><ul>${rows}</ul></div>
      <div class="pr-nums">${nums.map(([v, k]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div></div>
      ${shots?.hero ? `<div class="pr-pic">${shot(shots.hero, L(`The structure at ${fmtD(D.dd, true)}`, `الهيكل حتى ${fmtD(D.dd, true)}`))}${key(newKey)}</div>` : ''}</div>`), L('The work so far', 'الأعمال حتى الآن'));
  }

  // how it was built: the whole structure at its moments, from the start to the progress date, the work of each step in yellow
  if (story.length > 1 && shots?.story?.length === story.length) {
    const words = s => { // "Finished: Basement excavation, backfilling; Ground floor columns and 2 more"; under the last, large picture of a short report also what is under way
      if (s.start) return esc(L(`Where ${sinceName} ended`, `حيث انتهى ${sinceName}`));
      const room = story.length === 3 && s.t === D.dd ? 105 : L(70, 78); // two lines under the picture, longer ones under the large last picture of three
      const w = [s.done.length ? some(s.done, L('Finished: ', 'اكتمل: '), room) : '', s.on.length ? some(s.on, L('Under way: ', 'قيد التنفيذ: '), room) : ''].filter(Boolean);
      return w.join('<br>');
    };
    const some = (list, head, room) => {
      const by = new Map(); for (const g of list) { if (!by.has(g.ms)) by.set(g.ms, []); by.get(g.ms).push(g.part); }
      // each milestone's first part, then more while they fit, then "and N more"
      const ms = [...by], pick = ms.map(() => []);
      ms.forEach(([k, parts], i) => { const n = msShort(MSK[k]).length + 2 + parts[0].length; if (!i || n <= room) { pick[i].push(parts[0]); room -= n; } });
      ms.forEach(([, parts], i) => { for (const p of parts.slice(1)) if (pick[i].length && sep.length + p.length <= room) { pick[i].push(p); room -= sep.length + p.length; } });
      const more = list.length - pick.reduce((n, x) => n + x.length, 0);
      const bits = ms.map(([k], i) => (pick[i].length ? `<b>${esc(msShort(MSK[k]))}</b> ${esc(pick[i].join(sep))}` : '')).filter(Boolean);
      return `${esc(head)}${bits.join(L('; ', '؛ '))}${more ? esc(' ' + moreWords(more)) : ''}`;
    };
    add(page('pr-story', L('How it was built', 'كيف نُفّذت'), from == null ? L(`The whole structure, in the 3D at ${story.length} moments from the start to ${fmtD(D.dd, true)}`, `الهيكل كاملًا في النموذج ثلاثي الأبعاد على ${story.length} لقطات من البداية حتى ${fmtD(D.dd, true)}`)
      : story.length === 2 ? L(`The structure, in the 3D on ${fmtD(story[0].t, true)} and on ${fmtD(D.dd, true)}`, `الهيكل في النموذج ثلاثي الأبعاد في ${fmtD(story[0].t, true)} وفي ${fmtD(D.dd, true)}`)
      : L(`The structure, in the 3D at ${story.length} moments from ${fmtD(from, true)} to ${fmtD(D.dd, true)}`, `الهيكل في النموذج ثلاثي الأبعاد على ${story.length} لقطات من ${fmtD(from, true)} حتى ${fmtD(D.dd, true)}`),
      `<div class="pr-grid ${story.length === 2 ? 'two' : story.length === 3 ? 'three' : 'six'}">${story.map((s, i) => `<figure class="pr-step"><div class="pr-shot"><img src="${shots.story[i]}" alt=""><span class="pr-stag"><b>${i + 1}</b>${esc(tie(fmtD(s.t, true)))}${s.t === D.dd ? esc(L(' · progress date', ' · تاريخ الإنجاز')) : ''}</span></div><figcaption>${words(s)}</figcaption></figure>`).join('')}</div>
      ${key(L('New in this step', 'جديد في هذه الخطوة'), L('Built before', 'منفذ قبلها'))}`), L('How it was built', 'كيف نُفّذت'));
  }

  // the works from the start: every part finished or under way, milestone by milestone, as many pages as they need
  if (works.length) {
    const parts = Math.ceil(works.length / 14), per = Math.ceil(works.length / Math.max(1, parts)), wk = works.some(x => x.works); // no Works column when no part has any
    const wTitle = from == null ? L('Works so far', 'الأعمال حتى الآن') : L(`Works since ${sinceName}`, `الأعمال منذ ${sinceName}`);
    for (let i = 0, k = 0; i < works.length; i += per, k++) {
      const rows = works.slice(i, i + per);
      add(page('pr-works', wTitle, `${from == null ? L(`Finished and under way, from the start to ${fmtD(D.dd, true)}`, `المكتمل وقيد التنفيذ من البداية حتى ${fmtD(D.dd, true)}`) : L(`Finished and under way, from ${fmtD(from, true)} to ${fmtD(D.dd, true)}`, `المكتمل وقيد التنفيذ من ${fmtD(from, true)} حتى ${fmtD(D.dd, true)}`)}${parts > 1 ? L(` · ${k + 1} of ${parts}`, ` · ${k + 1} من ${parts}`) : ''}`,
        `<table class="pr-tb"><thead><tr><th class="n">#</th><th>${esc(L('Milestone', 'المرحلة'))}</th><th>${esc(L('Part', 'الجزء'))}</th>${wk ? `<th>${esc(L('Works', 'الأعمال'))}</th>` : ''}<th>${esc(L('Finished or due', 'الانتهاء'))}</th><th>${esc(L('Status', 'الحالة'))}</th></tr></thead>
        <tbody>${rows.map((x, j) => `<tr><td class="n">${i + j + 1}</td><td class="m">${esc(msShort(x.ms))}</td><td>${esc(x.part)}</td>${wk ? `<td>${esc(x.works)}</td>` : ''}<td class="d">${esc(tie(x.span ? x.span.replace(/^(Finished|اكتمل) /, '') : fmtD(x.t, true)))}</td><td class="s-${x.st}">${esc(stWord[x.st])}</td></tr>`).join('')}</tbody></table>`),
        k === 0 ? wTitle : null);
    }
  }

  // where the whole structure stands: the figure, the time, the seven milestones, the team's remarks when the release has them
  {
    const meter = (k, v, txt, c) => `<div class="pr-meter"><div><span>${esc(k)}</span><b>${esc(txt)}</b></div><i style="--w:${clamp(v, 0, 100).toFixed(1)}%;--c:${c}"></i></div>`;
    const meters = [];
    if (ov.planned != null) meters.push(meter(L('Planned', 'المخطط'), ov.planned, pct1(ov.planned), '#4B4B4C'));
    meters.push(meter(L('Done', 'المنجز'), ov.pct, ov.txt, '#868258'), meter(L('Time passed', 'المدة المنقضية'), tm.pct, L(`${pc(tm.pct)} · ${tm.past} of ${tm.all} days`, `${pc(tm.pct)} · ${tm.past} من ${tm.all} يومًا`), '#95969A'));
    const vs = ov.planned != null ? ov.pct - ov.planned : null;
    const verdict = vs == null ? '' : Math.abs(vs) < 0.05 ? `<em>${esc(L('On plan', 'حسب الخطة'))}</em>` : vs < 0 ? `<em class="late">${esc(L(`Behind plan by ${(-vs).toFixed(1)} points`, `متأخر عن الخطة بـ ${(-vs).toFixed(1)} نقطة`))}</em>` : `<em class="ahead">${esc(L(`Ahead of plan by ${vs.toFixed(1)} points`, `متقدم على الخطة بـ ${vs.toFixed(1)} نقطة`))}</em>`;
    const strip = [...dateRows, [L('Days passed', 'الأيام المنقضية'), String(tm.past)], [L('Days left', 'الأيام المتبقية'), String(tm.left)], [L('Done', 'المنجز'), ov.txt]];
    if (vs != null) strip.push([L('Planned', 'المخطط'), pct1(ov.planned)], [L('Difference', 'الفرق'), `⁦${vs > 0 ? '+' : vs < 0 ? '−' : ''}${Math.abs(vs).toFixed(1)}⁩`]);
    const tiles = MS.map(x => `<div class="pr-tile ${x.st === 'next' ? 'later' : x.st}"><span>${esc(msShort(x))}</span><b>${esc(pc(x.pct))}</b><i style="--w:${clamp(x.pct, 0, 100).toFixed(1)}%"></i></div>`).join('');
    const rem = later ? [] : remarks, since = finishedSince().slice(0, 4);
    const lists = later ? workRows(D.acts) : all;
    if (from != null) for (const x of since) x.parts = x.groups.map(g => (g.st.length && lists.some(w => w.ms.k === x.ms && w.part === capFirst(g.part) && w.st !== 'done') ? `${g.part} (${g.stages})` : partDone(g))); // a part the works table still has in progress: which of its stages are finished
    add(page('pr-ov', L('Overall progress', 'الإنجاز الإجمالي'), L(`The whole structure at ${fmtD(D.dd, true)}`, `الهيكل كاملًا حتى ${fmtD(D.dd, true)}`),
      `<div class="pr-ovtop"><div class="pr-big"><b dir="ltr">${esc(ov.txt.replace('%', ''))}<small>%</small></b><span>${esc(ov.planner ? L(`Actual progress, ${plannerSays()}`, `الإنجاز الفعلي ${plannerSays()}`) : L('Structural works done, each work counted by its share of the plan', 'المنجز من الأعمال الإنشائية بحسب حصة كل عمل من الخطة'))}</span>${verdict}</div><div class="pr-meters">${meters.join('')}</div></div>
      <table class="pr-tb pr-strip${later ? ' low' : ''}"><thead><tr>${strip.map(([k]) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody><tr>${strip.map(([, v]) => `<td>${esc(tie(v))}</td>`).join('')}</tr></tbody></table>
      <h3 class="pr-h3">${esc(L('The seven milestones', 'المراحل السبع'))}</h3><div class="pr-tiles">${tiles}</div>
      <div class="pr-low">${since.length ? `<div class="pr-rem"><h3>${esc(from != null && from === D.prev.dd ? L(`Finished since ${sinceName}, ${fmtD(from, true)}`, `ما اكتمل منذ ${sinceName} في ${fmtD(from, true)}`) : L(`Finished since the last update, ${fmtD(D.prev.dd, true)}`, `ما اكتمل منذ التحديث السابق في ${fmtD(D.prev.dd, true)}`))}</h3><ul>${since.map(x => `<li><b>${esc(msShort(MSK[x.ms]))}:</b> ${esc(x.parts.join(sep))}</li>`).join('')}</ul></div>` : ''}
      ${rem.length ? `<div class="pr-rem"><h3>${esc(L('Remarks', 'ملاحظات'))}</h3><ul>${rem.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div>`), L('Overall progress', 'الإنجاز الإجمالي'));
  }

  // progress over time, and the seven milestones on the programme
  add(page('pr-cv', L('Progress over time', 'الإنجاز عبر الزمن'), byPlanner() ? (fcast ? L('The whole structure, as measured for the progress reports, then as forecast from here', 'الهيكل كاملًا كما يُقاس في تقارير الإنجاز، ثم حسب المتوقع من هنا')
    : L('The whole structure, as measured for the progress reports, then as now planned up to handover', 'الهيكل كاملًا كما يُقاس في تقارير الإنجاز، ثم حسب الخطة الحالية حتى التسليم')) : L('The whole structure: as built up to the progress date, then as planned up to handover', 'الهيكل كاملًا: كما نُفّذ حتى تاريخ الإنجاز، ثم حسب الخطة حتى التسليم'), curveSvg(null)), L('Progress over time', 'الإنجاز عبر الزمن'));
  const says = later && remarks.length ? `<div class="pr-rem pr-why"><ul>${remarks.map(x => `<li>${esc(tie(x)).replace(/^([^:.]{2,24}:)/, '<b>$1</b>')}</li>`).join('')}</ul></div>` : ''; // "Basement: the finish moved ... because ..."
  add(page('pr-pg', L('Milestones programme', 'برنامج المراحل'), L(`The seven milestones, with their progress at ${fmtD(D.dd, true)}`, `المراحل السبع وإنجازها حتى ${fmtD(D.dd, true)}`), ganttHtml(null) + says), L('Milestones programme', 'برنامج المراحل'));

  // the site photos from the start, a photo to a page
  if (photos.length) {
    // the divider shows all of them at a glance, oldest first, each with the page it is on
    const n = photos.length, cols = n <= 2 ? 2 : n === 3 ? 3 : n === 4 ? 4 : n <= 6 ? 3 : n <= 8 ? 4 : n <= 18 ? 6 : 8;
    const cw = n <= 2 ? 576 : n === 3 ? 378 : n === 4 ? 280 : n <= 6 ? 340 : n <= 8 ? 280 : n <= 18 ? 176 : 130;
    add(no => `<section class="pr-page pr-div"><header class="pr-hd"><div><h2>${esc(L('Site photos', 'صور الموقع'))}</h2><p>${esc(from == null ? L('From the start', 'من البداية') : L(`Since ${sinceName}`, `منذ ${sinceName}`))} · ${esc(tie(fmtRange(photos[0].t, photos[n - 1].t)))}</p></div>${logo}</header>
      <ol class="pr-phs${n > 8 ? ' many' : ''}" style="--c:${cols};--w:${cw}px">${photos.map((p, i) => `<li><img src="${esc(p.thumb || p.file)}" alt=""><div><b>${esc(tie(fmtD(p.t, true)))}</b><i>${esc(L(`Page ${+no + 1 + i}`, `صفحة ${+no + 1 + i}`))}</i></div><span>${esc(photoCap(p))}</span></li>`).join('')}</ol>${foot(no)}</section>`, L('Site photos', 'صور الموقع'));
    const on = plain ? ['pr-on cap"', 'pr-on no"'] : ['pr-tag"', 'pr-tag2"'], shade = plain ? `<i class="pr-shade"><img src="${shadePng()}" alt=""></i>` : ''; // white on one shade over the photo, or Report 1's black tags
    for (const p of photos) add(no => `<section class="pr-page pr-photo"><img src="${esc(p.file)}" alt="">${shade}${ltag}
      <div class="${on[0]}><b>${MSK[p.milestone] ? `${esc(msShort(MSK[p.milestone]))} · ` : ''}${esc(fmtD(p.t, true))}</b><span>${esc(photoCap(p))}</span></div>
      <div class="${on[1]}>${edited(p) && !plain ? `<span>${esc(edited(p))}</span>` : ''}<b>${no}</b></div></section>`);
  }

  // what comes next (Nabhani, 16 Dec 2026: "the expected work to be done in the coming 3 weeks", "logical with the updates"): every
  // work the plan has in the three weeks from the day the report was issued (the page counts from today), under the week it is due, on as
  // many pages as it takes; then the structure as planned at their end, the work of those weeks in yellow
  {
    const t0 = lookFrom(), tEnd = t0 + REP_AHEAD * DAY, last = tEnd - DAY, rows = nextWorks(t0, tEnd), nextNo = (REL?.no || 1) + 1;
    const weeks = [0, 1, 2].map(i => [t0 + i * 7 * DAY, Math.min(t0 + (i * 7 + 6) * DAY, last)]);
    const groups = [...weeks.map(([a, b], i) => ({ h: L(`Week ${i + 1} · ${fmtRange(a, b, false)}`, `الأسبوع ${i + 1} · ${fmtRange(a, b, false)}`), rows: rows.filter(x => x.t >= a && x.t < b + DAY) })),
      { h: L('Starting in these weeks, finishing later', 'تبدأ في هذه الأسابيع وتنتهي بعدها'), rows: rows.filter(x => x.t >= tEnd) }].filter(g => g.rows.length);
    const nxSpan = L(`The next three weeks, ${fmtD(t0, true)} to ${fmtD(last, true)}`, `الأسابيع الثلاثة القادمة، من ${fmtD(t0, true)} حتى ${fmtD(last, true)}`);
    const items = groups.flatMap(g => [{ h: g.h }, ...g.rows.map(x => ({ x, g }))]), chunks = []; // a week's heading takes a row
    const tight = later && items.length > 15 && items.length <= 17, per = tight ? 17 : 15; // one or two lines too many: closer rows, not a page of their own
    for (let i = 0; i < items.length;) {
      const c = items[i].h ? [] : [{ h: items[i].g.h, more: true }]; // a week carried over to the next page: its heading again
      while (i < items.length && c.length < per) c.push(items[i++]);
      if (c.length > 1 && c[c.length - 1].h && !c[c.length - 1].more) { c.pop(); i--; } // never a heading alone at the foot of a page
      chunks.push(c);
    }
    const row = x => `<tr><td><b>${esc(x.part)}</b></td><td class="m">${esc(msShort(x.ms))}</td><td>${esc(x.works)}</td><td class="d">${esc(tie(fmtD(x.t, true)))}</td></tr>`;
    chunks.forEach((c, k) => add(page('pr-nx pr-nxt', L('What comes next', 'ما القادم'), `${nxSpan}${chunks.length > 1 ? L(` · ${k + 1} of ${chunks.length}`, ` · ${k + 1} من ${chunks.length}`) : ''}`,
      `${k === 0 ? `<p class="pr-lede">${esc(tie(later ? L('The works planned in these three weeks, as the plan now stands, under the week they are due.', 'الأعمال المخططة في هذه الأسابيع الثلاثة حسب الخطة الحالية، تحت أسبوع انتهائها.')
        : L('Every work planned in these three weeks, as the plan now stands, under the week it is due.', 'كل الأعمال المخططة في هذه الأسابيع الثلاثة حسب الخطة الحالية، تحت أسبوع انتهائها.')))}</p>` : ''}
      <table class="pr-tb pr-wk${tight ? ' tight' : ''}"><thead><tr><th>${esc(L('Work', 'العمل'))}</th><th>${esc(L('Milestone', 'المرحلة'))}</th><th>${esc(L('Planned works', 'الأعمال المخططة'))}</th><th>${esc(L('Due', 'الموعد'))}</th></tr></thead>
      <tbody>${c.map(l => (l.h ? `<tr class="pr-wkh"><td colspan="4">${esc(tie(l.h))}${l.more ? esc(L(' (continued)', ' (تابع)')) : ''}</td></tr>` : row(l.x))).join('')}</tbody></table>`),
      k === 0 ? L('What comes next', 'ما القادم') : null));
    // the structure as planned at the end of the three weeks, what they hold in brief, and where the next report starts
    const pours = [...new Set(D.pours.filter(p => !p.done && p.f >= t0 && p.f < tEnd).map(p => p.f))].sort((a, b) => a - b);
    const ends = MS.filter(m => m.st !== 'done' && m.f >= t0 && m.f < tEnd), starts = MS.filter(m => !ends.includes(m) && m.s >= t0 && m.s < tEnd);
    const facts = [...(rows.length ? [[L('Works planned', 'الأعمال المخططة'), String(rows.length)]] : []), ...(pours.length ? [[L(pours.length > 1 ? 'Concrete pours' : 'Concrete pour', 'صب الخرسانة'), dayList(pours)]] : []),
      ...ends.map(m => [msShort(m), m.k === 'H' ? L(`handover ${fmtD(m.f, true)}`, `التسليم ${fmtD(m.f, true)}`) : L(`finishing ${fmtD(m.f, true)}`, `ينتهي ${fmtD(m.f, true)}`)]),
      ...starts.map(m => [msShort(m), L(`starts ${fmtD(m.s, true)}`, `يبدأ ${fmtD(m.s, true)}`)])];
    const note = L(`Report ${nextNo} will pick up from here: the work after ${fmtD(D.dd, true)}.`, `سيبدأ التقرير ${nextNo} من هنا: الأعمال بعد ${fmtD(D.dd, true)}.`);
    if (rows.length || shots?.next) add(page('pr-nx', L('In three weeks', 'بعد ثلاثة أسابيع'), L(`As planned for ${fmtD(last, true)}`, `حسب الخطة في ${fmtD(last, true)}`), `<div class="pr-split${shots?.next ? '' : ' one'}"><div class="pr-txt">
      <p class="pr-lede">${esc(tie(L(`The structure as the plan now stands for ${fmtD(last, true)}, the end of the three weeks: the work planned in them is in yellow.`, `الهيكل حسب الخطة الحالية في ${fmtD(last, true)}، نهاية الأسابيع الثلاثة: الأعمال المخططة فيها باللون الأصفر.`)))}</p>
      ${facts.length ? `<div class="pr-left"><ul>${facts.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(tie(v))}</b></li>`).join('')}</ul></div>` : ''}<p class="pr-note">${esc(tie(note))}</p></div>
      ${shots?.next ? `<div class="pr-pic">${shot(shots.next, L(`As planned for ${fmtD(last, true)}`, `حسب الخطة في ${fmtD(last, true)}`))}${key(L('Planned in these three weeks', 'مخطط في هذه الأسابيع الثلاثة'), L('Built before', 'منفذ قبلها'))}</div>` : ''}</div>`), rows.length ? null : L('What comes next', 'ما القادم'));
  }

  // the finished villa, from the design, with the way to the live page
  if (hero) add(() => `<section class="pr-page pr-villa"><img src="${esc(hero.file)}" alt="">${ltag}
    <div class="${plain ? 'pr-on pan" data-ink' : 'pr-panel"'}><span class="pr-ey">${esc(L('From the design', 'من التصميم'))}</span><h2>${esc(L('Your villa when it is finished', 'فيلتك عند اكتمالها'))}</h2><p>${esc(L('A picture from the architectural design, not a photo. Materials and colours may still change.', 'صورة من التصميم المعماري، وليست صورة من الموقع. قد تتغير المواد والألوان.'))}</p></div>
    ${qrCard}</section>`, L('Your villa when it is finished', 'فيلتك عند اكتمالها'));

  // thank you, and the company
  add(() => `<section class="pr-page pr-end">${logo}<div class="pr-endm"><h2>${esc(L('Thank you', 'شكرًا لكم'))}</h2>
    <div class="pr-co"><div lang="en" dir="ltr"><b>${esc(AHB_CO.name)}</b>${AHB_CO.addr.map(esc).join('<br>')}</div><div><b>${esc(L('Contact us', 'تواصل معنا'))}</b><span dir="ltr">${esc(AHB_CO.web)}</span><br><span dir="ltr">${esc(AHB_CO.mail)}</span></div></div></div>
    ${hero ? '' : qrCard}</section>`);
  return { n: pages.length, html: pages.map((p, i) => p.f(String(i + 1))).join('') };
}
let shadeSrc = null;
function shadePng() { // the black shade of a photo page (.pr-shade) as a picture: black, its strength in the alpha, 54% at the bottom and
  // clear by the top third. A picture and not a CSS gradient, because Chrome writes a gradient with see-through stops into a saved PDF as a
  // shading that PDF.js cannot draw: the viewer of the Claude app, of Firefox and others paint it pink (Nabhani, 24 Dec 2026: "Why is the
  // shade pink? It should be black"). client-tests/pdf_pink.py finds such a shading in a PDF
  if (shadeSrc) return shadeSrc;
  const at = [[0, 0], [0.35, 0.014], [0.415, 0.045], [0.48, 0.08], [0.545, 0.12], [0.61, 0.165], [0.675, 0.215], [0.74, 0.27], [0.805, 0.33], [0.87, 0.395], [0.935, 0.465], [1, 0.54]];
  const w = 64, h = 720, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) {
    const t = (y + 0.5) / h; while (t > at[i + 1][0]) i++;
    const [a, p] = at[i], [b, q] = at[i + 1], v = Math.round(255 * (p + (q - p) * (t - a) / (b - a)));
    for (let x = 0; x < w; x++) d.data[4 * (y * w + x) + 3] = v;
  }
  g.putImageData(d, 0, 0); return (shadeSrc = c.toDataURL('image/png'));
}
function inkPages(root) { // the logo on a picture, and the words on the finished villa: black or white, by the picture under them
  // (Nabhani, 24 Dec 2026: "instead of having a background ... adaptive logo so it goes darker or lighter based on the image background").
  // Black where the picture is light under a mark (less than a third of it too dark for black ink) and white would ask for more help, else
  // white. Only the words on the villa may ask for a shade: a little darker, or lighter, towards their corner, as far as the ink needs
  // (--a). The caption and the page number of a photo need none of this: they are white on the black shade of the page (.pr-shade)
  const W = 640, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const srgb = l => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);
  for (const pg of root.querySelectorAll('.pr-page')) {
    const marks = [...pg.querySelectorAll('[data-ink]')], img = marks.length ? pg.querySelector(':scope > img') : null; if (!img) continue;
    let drawn = false; const box = pg.getBoundingClientRect(), nw = img.naturalWidth, nh = img.naturalHeight;
    try { if (nw && box.width) { const s = Math.max(W / nw, H / nh); g.drawImage(img, (W - nw * s) / 2, (H - nh * s) / 2, nw * s, nh * s); drawn = true; } } catch (e) { /* white, with the shade */ }
    for (const m of marks) {
      const r = m.getBoundingClientRect(), k = W / (box.width || 1), x0 = clamp(Math.floor((r.left - box.left) * k) - 3, 0, W - 1), y0 = clamp(Math.floor((r.top - box.top) * k) - 3, 0, H - 1);
      const w = clamp(Math.ceil(r.width * k) + 6, 1, W - x0), h = clamp(Math.ceil(r.height * k) + 6, 1, H - y0);
      let dark = false, a = 0.45;
      if (drawn) try {
        const d = g.getImageData(x0, y0, w, h).data, l = []; for (let i = 0; i < d.length; i += 4) l.push(0.2126 * lin[d[i]] + 0.7152 * lin[d[i + 1]] + 0.0722 * lin[d[i + 2]]);
        l.sort((p, q) => p - q); const at = q => srgb(l[Math.floor(l.length * q)]), want = +m.dataset.ink || 4.5; // the contrast asked for
        const forBlack = Math.max(0, (srgb(0.05 * want - 0.05) - at(0.02)) / (1 - at(0.02))), forWhite = 1 - Math.min(1, srgb(1.05 / want - 0.05) / at(0.95)); // the darkest and the lightest specks left out
        dark = l.filter(v => v < 0.175).length < l.length / 3 && forBlack <= forWhite; a = dark ? forBlack : forWhite;
      } catch (e) { /* a picture that cannot be read back: white, with the shade */ }
      m.classList.toggle('dk', dark); m.style.setProperty('--a', a.toFixed(3));
    }
  }
}
function fitPicReport() { // the pages take the window's width (a little more than their own size at most)
  const el = $('#picrep'); if (!PICREP) return;
  el.style.setProperty('--prz', clamp((el.clientWidth - (el.clientWidth < 700 ? 16 : 48)) / 1280, 0.2, 1.25).toFixed(4));
}
function reportPaper(on, name = reportName()) { // while the milestone report is open, printing means the report: sheets of its own size, no margin, no A4 letterhead
  const lh = $('#lhCss'); if (lh) lh.media = on ? 'not all' : 'print';
  let st = $('#prPaper');
  if (on && !st) { st = document.createElement('style'); st.id = 'prPaper'; st.textContent = '@page{size:1280px 720px;margin:0}'; document.head.appendChild(st); }
  else if (!on && st) st.remove();
  document.documentElement.classList.toggle('picrep-on', on);
  if (on && pageTitle == null) { pageTitle = document.title; document.title = `${L(...T.app)} · ${name}`; } // a saved PDF takes the page's title as its file name
  else if (!on && pageTitle != null) { document.title = pageTitle; pageTitle = null; }
}
async function openPicReport(no = null, print = false) { // no: a report from the list other than the page's own, which opens over the page while the page stays as it is
  if (PICREP || !D) return;
  picFrom = typeof no === 'number' ? `#reps [data-${print ? 'print' : 'open'}="${no}"]` : null;
  const want = typeof no === 'number' && REL && no !== REL.no ? RELS.find(r => r.no === no) || null : null, R = want || REL;
  stopPresentIfAny(); stopPlay();
  PICREP = true; const run = ++picRun, el = $('#picrep'), name = R ? L(`Report ${R.no}`, `التقرير ${R.no}`) : reportName();
  el.setAttribute('aria-label', name);
  const wide = s => `<span class="pr-wide">${esc(s)}</span>`; // words a narrow phone leaves out, so the bar keeps its buttons whole
  const pv = R ? RELS.filter(r => r.no < R.no).pop() || null : null, span = pv ? L(`the work since Report ${pv.no}`, `الأعمال منذ التقرير ${pv.no}`) : L('the whole work so far', 'الأعمال كلها حتى الآن'); // as its cover says
  const draft = R?.draft ? L('draft', 'مسودة') : ''; // said in the bar and the saved file's name; its pages are as they will be issued
  el.innerHTML = `<div class="pr-bar"><b>${esc(name)}${draft ? ` · ${esc(draft)}` : ''}${wide(` · ${span}`)}</b><span id="prCount"></span>${canSizePaper ? `<button type="button" class="pri" id="prPrint" disabled>${esc(L('Save', 'حفظ'))}${wide(L(' as PDF', ' PDF'))}${esc(L(' or print', ' أو طباعة'))}</button>` : ''}<button type="button" id="prClose">${esc(L('Close', 'إغلاق'))}</button></div>
    <p class="pr-turn">${esc(L('Turn the phone sideways for larger pages.', 'أدر الهاتف أفقيًا لعرض الصفحات بحجم أكبر.'))}</p>
    <div class="pr-pages" id="prPages"><p class="pr-wait">${esc(L('Preparing the report…', 'جارٍ إعداد التقرير…'))}</p></div>`;
  el.hidden = false; el.scrollTop = 0; reportPaper(true, draft ? `${name} (${draft})` : name); fitPicReport();
  $('#prClose').onclick = closePicReport; if ($('#prPrint')) $('#prPrint').onclick = printPicReport;
  $('#prClose').focus();
  if (!backPic) { try { history.pushState({ fur: 'pic' }, ''); backPic = true; } catch (e) { /* a frame that keeps no history */ } }
  const [ok, qr] = await Promise.all([Promise.race([READY3D, new Promise(r => setTimeout(() => r(false), 20000))]), import('./qr.js').catch(() => null), loadProject()]);
  if (want) { // the other report's figures, in place of the page's own until it closes (closePicReport: backHome)
    const data = await fetch(`data/${want.file}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (!PICREP || run !== picRun) return; // closed meanwhile
    if (!data) { $('#prPages').innerHTML = `<p class="pr-wait">${esc(L('This report could not be opened. Please try again.', 'تعذّر فتح هذا التقرير. حاول مرة أخرى.'))}</p>`; return; }
    AWAY = { rel: REL, data: RELDATA, t: S.t };
    REL = want; RELDATA = data; prep(data, data.since || data.prev); relinkProps(); // since: where the report before it stopped (prev: the planner update before)
  } else if (REL && RELDATA && !AWAY) { // the page's own report: the same figures, looked at from the day it was issued (lookFrom); the page goes on from today
    AWAY = { rel: REL, data: RELDATA, t: S.t };
    prep(RELDATA, RELDATA.since || RELDATA.prev); relinkProps();
  }
  if (ok && REL) { // and the model it was issued with
    const m = await reportModel(REL);
    if (!PICREP || run !== picRun) return; // closed meanwhile
    if (!m) { $('#prPages').innerHTML = `<p class="pr-wait">${esc(L('This report could not be opened. Please try again.', 'تعذّر فتح هذا التقرير. حاول مرة أخرى.'))}</p>`; return; }
    useModel(m);
  }
  await new Promise(r => setTimeout(r, 40)); // the line above is on screen before the 3D pictures are drawn
  if (!PICREP || run !== picRun) return; // closed meanwhile
  const from = repFrom(), story = ok ? projStory(from == null ? 6 : clamp(Math.round((D.dd - from) / (7 * DAY)), 3, 6), from) : []; // a later report: 3 to 6 moments, one a week
  const rep = picReportHtml(ok ? reportShots(story, repLook() < 2 && !reportPhotos().cover) : null, qr, { story });
  $('#prPages').innerHTML = rep.html;
  $('#prCount').textContent = L(`${rep.n} pages`, `${rep.n} ${rep.n >= 3 && rep.n <= 10 ? 'صفحات' : 'صفحة'}`);
  await Promise.all($$('#prPages img').map(i => i.decode().catch(() => { /* a picture that did not load leaves its place empty */ })));
  if (PICREP && run === picRun) inkPages($('#prPages'));
  if (PICREP && run === picRun && $('#prPrint')) { $('#prPrint').disabled = false; if (print) printPicReport(); } // every picture is there: ready for paper (Print on its line: at once)
}
function closePicReport() {
  if (!PICREP) return;
  PICREP = false; const el = $('#picrep'); el.hidden = true; el.innerHTML = ''; reportPaper(false);
  backHome();
  const back = picFrom && $(picFrom); picFrom = null; if (back) back.focus(); // the list may be drawn again (backHome): its button for the same report
  if (backPic) { backPic = false; history.back(); }
}
function backHome() { // a report opened from the list has closed: the page's own update, as it was, from today
  if (!AWAY) return;
  const a = AWAY; AWAY = null;
  REL = a.rel; RELDATA = a.data; prep(a.data, a.data.prev); if (three) useModel(HOME); relinkProps(); S.t = a.t;
  renderPanel(); renderTimeline(); updateTimeline(); paint(); updateSite(); takeShots(); saveHash();
  if (three) three.need = true;
}
function printPicReport() {
  let seen = false; const on = () => { seen = true; };
  addEventListener('beforeprint', on, { once: true });
  window.print();
  setTimeout(() => { removeEventListener('beforeprint', on); if (!seen) toast(L('This window cannot print. Open the page in a browser to save the report.', 'لا يمكن الطباعة من هذه النافذة. افتح الصفحة في المتصفح لحفظ التقرير.')); }, 1500);
}


/* ---------- milestones on the model ---------- */
function toggleMilestone(k) {
  if (S.open === k) { S.open = null; renderMilestones(); focusMilestone(null, true); return; }
  S.open = k; renderMilestones(); focusMilestone(k, false);
  const li = $(`#ms .mrow[data-ms="${k}"]`); li?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
}
function focusMilestone(k, syncList = false, keepT = false) {
  if (S.final) exitFinal(false);
  stopPlay(); S.hl = null; S.hlKey = null; S.focus = k; select(-1);
  if (syncList) { S.open = k; renderMilestones(); }
  if (S.present < 0 && !keepT) S.t = D.dd;
  paint(); updateTimeline(); renderStamp(); renderNextPressed(); saveHash();
  if (!three) return;
  const m = k ? MSK[k] : null;
  if (!m) { fitView(); return; }
  if (m.model) { const [a, b] = boxOf(msEls(k)); flyToBox(a, b, m.k === '1' ? 1.45 : 1.6); }
  else if (m.k === 'S') { const F = site.fence; moveCamera(new THREE.Vector3(F.minX + 34, 22, F.minZ + 52), new THREE.Vector3(F.minX + 14, 0, F.minZ + 6)); }
  else fitView();
}
function playMilestone(k) {
  const m = MSK[k]; stopPresentIfAny();
  S.focus = m.model ? k : null; S.hl = null; S.hlKey = null;
  S.t = Math.max(D.T0, (k === 'S' ? Math.min(...m.acts.map(a => a.s)) : m.s) - 3 * DAY);
  S.playTo = Math.min(D.T1, (k === 'S' ? D.byId.get('FUR.M.C.SB.SC.01')?.f ?? m.f : m.f) + 3 * DAY);
  paint(); updateTimeline(); renderStamp();
  if (m.model) { const [a, b] = boxOf(msEls(k)); flyToBox(a, b, 1.6); } else fitView();
  startPlay();
}

/* ---------- timeline ---------- */
const tOf = v => Math.round((D.T0 + (D.T1 - D.T0) * v / 1000) / DAY) * DAY;
const vOf = t => Math.round((t - D.T0) / (D.T1 - D.T0) * 1000);
function renderTimeline() {
  const tr = $('#track'), pos = t => `${clamp((t - D.T0) / (D.T1 - D.T0) * 100, 0, 100)}%`;
  tr.querySelectorAll('.mk,.ms2,.mo').forEach(n => n.remove());
  let html = `<span class="mk" style="left:${pos(D.dd)}"><b>${esc(fmtD(D.dd))}</b></span>`;
  const tw = tr.clientWidth, dots = MS.map(m => ({ m, p: clamp((m.f - D.T0) / (D.T1 - D.T0), 0, 1) * tw })).sort((a, b) => a.p - b.p); // by their days: the ground floor finished before the basement (24 Dec 2026)
  if (tw > 0) spread(dots, 17, 8, tw - 8);
  for (const { m, p } of dots) html += `<span class="ms2${m.n ? '' : ' k0'}" style="left:${tw > 0 ? `${p.toFixed(1)}px` : pos(m.f)};--c:var(${m.c});--ct:var(${m.c}t)" title="${esc(msName(m))}">${m.n || (m.k === 'S' ? ICON.check : ICON.flag)}</span>`;
  renderTimeline.w = tw;
  const d = new Date(D.T0); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
  for (let t = d.getTime(); t < D.T1; ) { html += `<span class="mo" style="left:${pos(t)}">${esc(fmtMon(t))}</span>`; const n = new Date(t); n.setUTCMonth(n.getUTCMonth() + 1); t = n.getTime(); }
  tr.insertAdjacentHTML('beforeend', html);
}
function updateTimeline() {
  if (!D) return;
  const t = S.t ?? D.dd;
  $('#tlR').value = vOf(t);
  const tag = t === D.dd ? L('Progress date', 'تاريخ الإنجاز') : t < D.dd ? L('Actual', 'فعلي') : L('Forecast', 'متوقع');
  $('#tlDate').innerHTML = `${esc(fmtD(t, true))}<small>${esc(tag)}</small>`;
  const v = valueSum(D.acts, t), own = !byPlanner(); // with the planner's figure the page has a figure for the progress date only
  $('#tlValL').textContent = t <= D.dd ? L('Done by then', 'المنجز حتى ذلك التاريخ') : L('Planned by then', 'المخطط حتى ذلك التاريخ');
  $('#tlVal').textContent = own ? pc(100 * v / D.total) : wholeTxt(wholePct());
  $('#tlVal').parentElement.hidden = !own && t !== D.dd;
  $('#playIco').innerHTML = S.playing ? '<path d="M3 1.5h3v11H3zM8 1.5h3v11H8z"/>' : '<path d="M3 1.5l9 5.5-9 5.5z"/>';
  $('#bPlay').setAttribute('aria-label', S.playing ? L('Pause', 'إيقاف مؤقت') : L('Play', 'تشغيل'));
  renderWeekPhotos();
}
function setT(t, opt = {}) {
  t = clamp(Math.round(t / DAY) * DAY, D.T0, D.T1);
  if (t === S.t && !opt.force) return;
  S.t = t; paint(); updateTimeline(); renderStamp(); if (S.sel >= 0) renderCard();
  if (!opt.keepHash) saveHash();
}
let playAcc = 0;
function startPlay() {
  if (!three) return;
  if (S.t >= (S.playTo ?? D.T1)) S.t = S.playTo ? S.t : D.T0;
  S.playRate = S.playTo ? Math.max(2 * DAY, (S.playTo - S.t) / 12) : (D.T1 - D.T0) / 28; // days per second: a milestone in 12 s, the whole job in 28 s
  S.playing = true; playAcc = S.t; updateTimeline();
}
function playOver() { S.playing = false; S.playTo = null; if (S.t === D.dd) { paint(); renderStamp(); } updateTimeline(); saveHash(); } // stopped on the progress date: what is new shows again (showsNew)
function stopPlay() { if (S.playing) playOver(); }
function stepPlay(dt) {
  const end = S.playTo ?? D.T1;
  playAcc = Math.min(end, playAcc + S.playRate * dt);
  const t = Math.round(playAcc / DAY) * DAY;
  if (t !== S.t) setT(t, { keepHash: true });
  if (playAcc >= end) { playOver(); if (S.present >= 0) presentPlayDone(); }
}

/* ---------- present mode ---------- */
let STEPS = [];
function buildSteps() {
  const pct = wholePct(), beside = D.hand !== D.finish || (D.bl != null && D.bl !== D.finish) ? ` (${handNote().replace(/^./, c => c.toLowerCase())})` : '';
  const fig = (k, v) => ({ k, v });
  const exc = D.byId.get('FUR.M.C.SB.SC.01');
  const steps = [{
    k: 'intro', c: '--accent', ey: L(`Progress update · ${fmtD(D.dd, true)}`, `تحديث الإنجاز · ${fmtD(D.dd, true)}`),
    title: L('Al-Furaih Villa', 'فيلا الفريح'),
    text: L(`<b>${wholeTxt(pct)} of the structural works done</b>. Handover is planned for <b>${fmtD(D.hand, true)}</b>${beside}.`,
      `<b>${wholeTxt(pct)} من الأعمال الإنشائية مُنجزة</b>. التسليم ${D.hand !== D.finish ? '' : 'المتوقع '}في <b>${fmtD(D.hand, true)}</b>${beside}.`),
    figs: [fig(L('Done', 'المنجز'), wholeTxt(pct)), fig(L('Milestones done', 'المراحل المنجزة'), L(`${MS.filter(m => m.st === 'done').length} of ${MS.length}`, `${MS.filter(m => m.st === 'done').length} من ${MS.length}`)), fig(L('Handover', 'التسليم'), fmtD(D.hand, true))],
    t: D.dd, focus: null, view: 'all',
  }];
  for (const m of MS) {
    const s = { k: m.k, c: m.c, ey: `${m.n ? L(`Milestone ${m.n} of 5`, `المرحلة ${m.n} من 5`) : m.k === 'S' ? L('Before the structure', 'قبل الهيكل') : L('After the structure', 'بعد الهيكل')} · ${L(...CHIP[chipKey(m)])}`,
      title: msName(m), text: esc(msNote(m)), photos: photosOf(m.k),
      figs: [fig(L('Complete', 'نسبة الإنجاز'), pc(m.pct)), ...(m.k === 'H' ? [] : [fig(m.s <= D.dd ? L('Started', 'البداية') : L('Starts', 'تبدأ'), fmtD(m.s, true))]), fig(m.st === 'done' ? L('Finished', 'اكتمل') : L('Finishes', 'ينتهي'), fmtD(m.f, true))],
      t: D.dd, focus: m.model ? m.k : null };
    if (m.k === 'S') { s.t = exc ? Math.round((exc.s + (exc.f - exc.s) * 0.55) / DAY) * DAY : D.dd; s.view = 'S'; s.bare = true; s.ey = L('Before the structure · Done', 'قبل الهيكل · مُنجز'); }
    if (m.k === 'H') {
      s.t = D.hand + DAY; s.view = 'all';
      if (m.st !== 'done' && D.rev) s.text += ` ${esc(revNote())}`;
      if (m.st !== 'done') s.text += ` <b>${esc(L(`Last concrete pour ${fmtD(D.lastPour)}, structure finished ${fmtD(D.structFinish)}, handover ${fmtD(m.f, true)}.`, `آخر صبة ${fmtD(D.lastPour)}، واكتمال الهيكل ${fmtD(D.structFinish)}، والتسليم ${fmtD(m.f, true)}.`))}</b>`;
    }
    if (m.model && m.pour != null && m.st !== 'done') s.figs.splice(s.figs.length - 1, 0, fig(m.poured ? L('Concrete finished', 'اكتمل الصب') : L('Last concrete pour', 'آخر صبة خرسانة'), fmtD(m.pour, true)));
    steps.push(s);
    if (m.k === '5') {
      const lines = nextPlain(), els = elsOf(lines.flatMap(g => g.acts));
      steps.push({ k: 'next', c: '--next', ey: `${nextHead()} · ${fmtRange(D.next.from, D.next.to, false)}`,
        title: L('Coming next', 'الأعمال القادمة'),
        text: lines.length ? lines.map(g => `<b>${esc(msShort(MSK[g.ms]))}:</b> ${esc(g.text)}`).join(L('. ', '. ')) + '.' : esc(L('Nothing planned in this period.', 'لا أعمال مخططة في هذه الفترة.')),
        figs: [], t: D.dd, hl: els, hlLabel: nextHead() });
    }
  }
  steps.push({ k: 'play', c: '--accent', ey: L('From the first day to handover', 'من اليوم الأول حتى التسليم'), title: L('Watch the build', 'شاهد مراحل البناء'),
    text: L('The whole job in about half a minute: site set-up, excavation, then the structure floor by floor, as in the plan.', 'المشروع كاملاً في نصف دقيقة تقريبًا: تجهيز الموقع، ثم الحفر، ثم الهيكل دورًا بعد دور، كما في الخطة الزمنية.'),
    figs: [], t: D.T0, play: true, view: 'all' });
  return steps;
}
const presentStep = () => STEPS[S.present];
function enterPresent() {
  if (!three) return;
  siteSeen = true; setView('site', { keepScroll: true });
  if (S.final) exitFinal(false);
  STEPS = buildSteps(); S.present = 0; document.body.classList.add('presenting'); $('#present').hidden = false; renderPresentBtn();
  try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) { /* not allowed */ }
  setTimeout(() => { resize(); showStep(0); }, 80);
}
function exitPresent() {
  if (S.present < 0) return;
  S.present = -1; S.bare = false; stopPlay(); document.body.classList.remove('presenting'); $('#present').hidden = true; renderPresentBtn();
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  S.hl = null; S.hlKey = null; S.focus = null; setT(D.dd, { force: true }); renderStamp(); setTimeout(() => { resize(); fitView(); }, 80);
}
const stopPresentIfAny = () => { if (S.present >= 0) exitPresent(); };
function showStep(i) {
  i = clamp(i, 0, STEPS.length - 1); S.present = i; const s = STEPS[i];
  stopPlay(); select(-1);
  S.focus = s.focus || null; S.hl = s.hl || null; S.hlKey = s.hl ? 'present' : null; S.hlLabel = s.hlLabel || ''; S.bare = !!s.bare;
  S.t = clamp(s.t, D.T0, D.T1); paint(); updateTimeline(); renderStamp();
  const p = $('#present'); p.style.setProperty('--c', `var(${s.c})`);
  $('#pEy').textContent = s.ey; $('#pTitle').textContent = s.title; $('#pText').innerHTML = s.text;
  $('#pFigs').innerHTML = (s.figs || []).map(f => `<div><span>${esc(f.k)}</span><b>${esc(f.v)}</b></div>`).join('');
  const ph = s.photos || [];
  $('#pPhotos').innerHTML = ph.slice(0, 4).map((x, j) => `<button type="button" data-ph="${j}" style="background-image:url('${esc(x.thumb || x.file)}')" aria-label="${esc(photoCap(x))}"></button>`).join('');
  $('#pPhotos').hidden = !ph.length;
  $$('#pPhotos button').forEach(b => b.addEventListener('click', () => openPhotos(s.k, +b.dataset.ph)));
  $('#pDots').innerHTML = STEPS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
  $('#pPrev').disabled = i === 0; $('#pNext').textContent = i === STEPS.length - 1 ? L('Done', 'إنهاء') : '›';
  if (s.view === 'S') { // the dig: the pit, the excavator and the trucks
    const P = three.pitBox || M.box, narrow = three.camera.aspect < 1.15 ? Math.min(1.9, 1.15 / three.camera.aspect) : 1;
    const c = new THREE.Vector3((P.minX + P.maxX) / 2 + 3, GROUND - 2, (P.minZ + P.maxZ) / 2 + 2);
    moveCamera(c.clone().add(viewDir().multiplyScalar(64 * narrow)), c, true, 1100);
  }
  else if (s.focus) { const [a, b] = boxOf(msEls(s.focus)); flyToBox(a, b, s.focus === '1' ? 1.45 : 1.6); }
  else if (s.hl && s.hl.size) { const [a, b] = boxOf([...s.hl]); flyToBox(a, b, 1.5); }
  else fitView();
  if (s.play) { S.t = D.T0; S.playTo = null; setTimeout(() => { if (S.present === i) startPlay(); }, 900); }
}
function presentPlayDone() { /* the build sequence ends on the finished building; the presenter moves on */ }

/* ---------- photos ---------- */
async function loadPhotos() {
  try {
    const r = await fetch(FILES.photos, { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json();
    PHOTOS = (j.photos || []).filter(p => p && p.file && MSK[String(p.milestone)]).map(p => ({ ...p, milestone: String(p.milestone), t: parseIso(p.date) })).sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  } catch (e) { PHOTOS = []; }
}
const photosOf = k => PHOTOS.filter(p => p.milestone === k);
const photoCap = p => L(p.caption || '', p.captionAr || p.caption || '');
let LB = null;
function openList(list, i) {
  if (!list.length) return;
  const was = !!LB; LB = { list, i: clamp(i, 0, list.length - 1) }; $('#lb').hidden = false; showPhoto(); $('#lbX').focus();
  if (!was && !backPic) { try { history.pushState({ fur: 'pic' }, ''); backPic = true; } catch (e) { /* a frame that keeps no history */ } }
}
const openPhotos = (k, i) => openList(photosOf(k), i);
function showPhoto() {
  const p = LB.list[LB.i], img = $('#lbImg');
  if (img.getAttribute('src') !== p.file) { img.classList.remove('on'); img.src = p.file; } else lbLayout(true); // a new picture shows once it has loaded, whole (lbLayout)
  img.alt = p.render ? renderName(p) : photoCap(p);
  $('#lbCap').innerHTML = p.render
    ? `${esc(renderName(p))}<small>${esc(L('From the design, not a photo', 'من التصميم، وليست صورة من الموقع'))} · ${LB.i + 1}/${LB.list.length}</small>`
    : `${esc(photoCap(p))}<small>${esc(msName(MSK[p.milestone]))} · ${esc(fmtD(p.t, true))} · ${LB.i + 1}/${LB.list.length}${p.edited ? ` · ${esc(L('edited for presentation', 'مُعدّلة للعرض'))}` : ''}</small>`;
  $('#lbPrev').hidden = $('#lbNext').hidden = LB.list.length < 2;
}
function closePhotos() { LB = null; LZ.z = 1; LZ.ptrs.clear(); LZ.pinch = LZ.pan = LZ.tap = null; $('#lb').hidden = true; $('#lbStage').classList.remove('zoomed', 'drag'); $('#lbImg').classList.remove('on'); $('#lbImg').removeAttribute('src'); if (backPic) { backPic = false; history.back(); } }
// The large picture (Nabhani, 17 Dec 2026: "it does not show the full images, just part of it ... also i want to zoom in
// and out"): it opens whole, fitted to the space between the buttons; the + and - buttons, the mouse wheel, a pinch or a
// double tap zoom it (on a computer a click zooms in there, another click shows it whole again); once it is larger than
// the space, a drag moves it. lbLayout fits it, lbZoom zooms about a point, lbClamp keeps it on the screen.
const LZ = { z: 1, x: 0, y: 0, fit: 1, w: 0, h: 0, ptrs: new Map(), pinch: null, pan: null, moved: false, tap: null, noClick: false };
const lbMax = () => Math.max(2, Math.min(6, 2.5 / Math.max(LZ.fit, 0.05))); // up to 2.5 picture pixels a screen pixel, and at least twice the whole picture
function lbBox() { // the stage, and the space inside its padding where the whole picture fits
  const f = $('#lbStage'), cs = getComputedStyle(f), W = f.clientWidth, H = f.clientHeight;
  const l = parseFloat(cs.paddingLeft) || 0, r = parseFloat(cs.paddingRight) || 0, t = parseFloat(cs.paddingTop) || 0, b = parseFloat(cs.paddingBottom) || 0;
  return { W, H, l, t, w: Math.max(1, W - l - r), h: Math.max(1, H - t - b) };
}
const lbAt = e => { const r = $('#lbStage').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const lbHit = p => { const s = LZ.fit * LZ.z; return p[0] >= LZ.x && p[0] <= LZ.x + LZ.w * s && p[1] >= LZ.y && p[1] <= LZ.y + LZ.h * s; };
function lbClamp(B) { // smaller than the space: centred in it; larger: no empty band on a side it could fill
  const s = LZ.fit * LZ.z, dw = LZ.w * s, dh = LZ.h * s;
  LZ.x = dw <= B.w ? B.l + (B.w - dw) / 2 : clamp(LZ.x, Math.min(0, B.W - dw), Math.max(0, B.W - dw));
  LZ.y = dh <= B.h ? B.t + (B.h - dh) / 2 : clamp(LZ.y, Math.min(0, B.H - dh), Math.max(0, B.H - dh));
}
function lbApply() {
  const img = $('#lbImg'), s = LZ.fit * LZ.z;
  img.style.width = `${LZ.w * s}px`; img.style.height = `${LZ.h * s}px`; img.style.transform = `translate(${LZ.x}px,${LZ.y}px)`;
  $('#lbStage').classList.toggle('zoomed', LZ.z > 1.001);
  $('#lbOut').disabled = $('#lbFit').disabled = LZ.z <= 1.001; $('#lbIn').disabled = LZ.z >= lbMax() - 0.001;
}
function lbLayout(reset) { // a new picture (reset) or a new window size: the whole picture fits; a zoomed one keeps its zoom
  const img = $('#lbImg'); if (!LB || !img.naturalWidth) return;
  const B = lbBox(); LZ.w = img.naturalWidth; LZ.h = img.naturalHeight; LZ.fit = Math.min(B.w / LZ.w, B.h / LZ.h);
  LZ.z = reset ? 1 : clamp(LZ.z, 1, lbMax());
  lbClamp(B); lbApply(); img.classList.add('on');
}
function lbZoom(z, px, py) { // to zoom z (1: the whole picture), keeping the point (px, py) of the stage where it is (default: the middle)
  if (!LB || !LZ.w) return;
  const B = lbBox(); if (px == null) { px = B.l + B.w / 2; py = B.t + B.h / 2; }
  const z1 = clamp(z, 1, lbMax()), k = z1 / LZ.z;
  LZ.x = px - (px - LZ.x) * k; LZ.y = py - (py - LZ.y) * k; LZ.z = z1; lbClamp(B); lbApply();
}
function setupLightbox() {
  const st = $('#lbStage'), img = $('#lbImg');
  img.addEventListener('load', () => lbLayout(true));
  st.addEventListener('wheel', e => {
    if (!LB) return; e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1), p = lbAt(e);
    lbZoom(LZ.z * Math.exp(-clamp(d, -240, 240) * 0.0022), p[0], p[1]);
  }, { passive: false });
  st.addEventListener('pointerdown', e => {
    if (!LB || e.button > 0) return;
    LZ.noClick = false; try { st.setPointerCapture(e.pointerId); } catch (_) { /* no capture */ }
    LZ.ptrs.set(e.pointerId, lbAt(e)); LZ.moved = false;
    if (LZ.ptrs.size === 2) { const [a, b] = [...LZ.ptrs.values()]; LZ.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z: LZ.z, x: LZ.x, y: LZ.y }; LZ.pan = null; }
    else if (LZ.ptrs.size === 1) LZ.pan = { p: lbAt(e), x: LZ.x, y: LZ.y, type: e.pointerType };
  });
  st.addEventListener('pointermove', e => {
    if (!LZ.ptrs.has(e.pointerId)) return;
    const p = lbAt(e); LZ.ptrs.set(e.pointerId, p);
    if (LZ.pinch && LZ.ptrs.size >= 2) { // two fingers: zoom about the point between them, and follow it
      const [a, b] = [...LZ.ptrs.values()], P = LZ.pinch, d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const z = clamp(P.z * d / P.d, 1, lbMax()), k = z / P.z;
      LZ.z = z; LZ.x = m[0] - (P.m[0] - P.x) * k; LZ.y = m[1] - (P.m[1] - P.y) * k; lbClamp(lbBox()); lbApply(); LZ.moved = true; return;
    }
    const P = LZ.pan; if (!P) return;
    const dx = p[0] - P.p[0], dy = p[1] - P.p[1];
    if (!LZ.moved && Math.hypot(dx, dy) > 6) LZ.moved = true;
    if (LZ.moved && LZ.z > 1.001) { LZ.x = P.x + dx; LZ.y = P.y + dy; lbClamp(lbBox()); lbApply(); st.classList.add('drag'); }
  });
  const up = e => {
    if (!LZ.ptrs.has(e.pointerId)) return;
    const p = lbAt(e); LZ.ptrs.delete(e.pointerId); st.classList.remove('drag');
    if (LZ.pinch) { // the end of a pinch: a finger left on the picture moves it on
      if (LZ.ptrs.size < 2) { LZ.pinch = null; LZ.noClick = true; const q = [...LZ.ptrs.values()][0]; LZ.pan = q ? { p: q, x: LZ.x, y: LZ.y, type: 'touch' } : null; LZ.moved = true; }
      return;
    }
    const P = LZ.pan; LZ.pan = null;
    if (!P || e.type === 'pointercancel' || !LB) return;
    const dx = p[0] - P.p[0], dy = p[1] - P.p[1];
    if (LZ.moved) { // a drag is not a click (the click on the space round the picture closes it)
      LZ.noClick = true;
      if (LZ.z <= 1.001 && P.type !== 'mouse') { // the whole picture on a phone: a swipe turns the pictures, a swipe down closes them
        if (Math.abs(dx) > 44 && Math.abs(dx) > 1.5 * Math.abs(dy)) $((dx < 0) !== AR() ? '#lbNext' : '#lbPrev').click();
        else if (dy > 90 && dy > 2 * Math.abs(dx)) closePhotos();
      }
      return;
    }
    if (!lbHit(p)) return;
    if (P.type === 'mouse') { LZ.noClick = true; if (LZ.z > 1.001) lbZoom(1); else lbZoom(2.5, p[0], p[1]); return; }
    const now = performance.now(), T = LZ.tap; // a double tap zooms in there, or shows the whole picture again
    if (T && now - T.t < 320 && Math.hypot(p[0] - T.p[0], p[1] - T.p[1]) < 32) { LZ.tap = null; LZ.noClick = true; if (LZ.z > 1.001) lbZoom(1); else lbZoom(2.5, p[0], p[1]); }
    else LZ.tap = { t: now, p };
  };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  $('#lbIn').onclick = () => lbZoom(LZ.z * 1.6); $('#lbOut').onclick = () => lbZoom(LZ.z / 1.6); $('#lbFit').onclick = () => lbZoom(1);
  addEventListener('resize', () => { if (LB) lbLayout(false); });
}

/* ---------- a room all around: the design's 360° pictures ---------- */
// A room's 360° picture from the design (renders.json: panos; private, the same way as the other pictures): the visitor
// stands where the render camera stood and looks around by dragging, with the arrow keys, or by moving the phone; two
// fingers, the wheel or + and − zoom. The floor's plan in the corner shows the spot and the part of the room in view,
// and the room's still pictures open over it. A pano: { f, room: its number in the rooms file, en, ar, at: [x, y] in
// the model's metres, yaw: the plan direction of the picture's middle (degrees, anticlockwise from the model's x axis),
// start: where the view opens (degrees right of the middle) }.
let PANOS = [], PV = null, PG = null, backPano = false;
const D2R = Math.PI / 180;
const panoName = p => L(p.en || '', p.ar || p.en || '');
const roomOfPano = p => ROOMS?.rooms.find(r => r.no && r.no === p.room) || null;
const roomPanos = r => (r && r.no ? PANOS.filter(p => p.room === r.no) : []);
const wrap180 = a => ((a % 360) + 540) % 360 - 180;
function panoGL() { // one canvas for every 360° view, made the first time one opens
  if (PG) return PG;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#panoC'), antialias: false }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.1, 50);
  const geo = new THREE.SphereGeometry(10, 96, 64); geo.scale(-1, 1, 1); // the picture on the inside of a ball, the camera at its centre
  const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
  scene.add(new THREE.Mesh(geo, mat));
  const cap = renderer.capabilities;
  PG = { renderer, scene, camera, mat, tex: new Map(), big: cap.maxTextureSize >= 8192, aniso: Math.min(8, cap.getMaxAnisotropy()) };
  return PG;
}
function panoTex(src) { // a picture as a texture, decoded before it goes to the graphics card
  if (PG.tex.has(src)) return PG.tex.get(src);
  const pr = new Promise((ok, no) => {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => Promise.resolve(img.decode ? img.decode().catch(() => {}) : 0).then(() => {
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = PG.aniso; t.needsUpdate = true; // the two ends meet without a seam
      ok(t);
    });
    img.onerror = () => { PG.tex.delete(src); no(new Error(src)); };
    img.src = src;
  });
  PG.tex.set(src, pr); return pr;
}
function panoSrc(p) { // the sharp picture this screen can hold: the largest on a computer, the middle size on a phone
  const px = Math.max(screen.width || 0, screen.height || 0) * (devicePixelRatio || 1);
  return PG.big && !PHONE.matches && !matchMedia('(pointer:coarse)').matches && px >= 1200 ? p.file : p.mid;
}
function openPano(p) {
  const g = panoGL(), room = roomOfPano(p), pics = room ? roomPics(room) : [];
  if (!g) { if (pics.length) openList(pics, 0); else toast(L('This device cannot show the 360° view.', 'لا يدعم هذا الجهاز عرض 360°.')); return; }
  if (PV) panoStop(); // another room's view: it takes the open one's place, and its Back entry
  for (const [src, pr] of g.tex) if (![p.thumb, p.mid, p.file].includes(src)) { pr.then(t => t.dispose()).catch(() => {}); g.tex.delete(src); } // one room's pictures kept at a time
  const el = $('#pano');
  PV = { p, room, lon: +p.start || 0, lat: 0, zoom: 1, need: true, auto: !reducedMotion(), vx: 0, vy: 0, drag: null, pts: new Map(), pinch: null, gyro: null, map: null, last: 0, sharp: false };
  el.hidden = false; el.dataset.f = p.f; document.documentElement.classList.add('pano-on');
  $('#panoT').textContent = `${panoName(p)} · 360°`;
  $('#panoS').textContent = L('From the design, not a photo', 'من التصميم، وليست صورة من الموقع');
  const pb = $('#panoPics'); pb.hidden = !pics.length; pb.textContent = L(`Pictures (${pics.length})`, `الصور (${pics.length})`);
  pb.setAttribute('aria-label', L(`The ${pics.length} pictures of this room`, `صور هذه الغرفة (${pics.length})`));
  $('#panoMap').innerHTML = panoMap(p, room); $('#panoMapB').hidden = !PV.map;
  const gy = $('#panoGyro'); gy.hidden = !canGyro(); gy.setAttribute('aria-pressed', 'false'); gy.textContent = L('Move your phone', 'حرّك هاتفك');
  const hint = $('#panoHint'); hint.textContent = L('Drag to look around', 'اسحب للنظر حولك'); hint.hidden = false;
  clearTimeout(panoHintT); panoHintT = setTimeout(panoHideHint, 6000);
  panoMsg(L('Loading the 360° view…', 'جارٍ تحميل عرض 360°…'));
  g.mat.map = null; g.mat.color.set(0x1a1a1a); g.mat.needsUpdate = true;
  const show = (t, sharp) => { if (!PV || PV.p !== p || (PV.sharp && !sharp)) return; g.mat.map = t; g.mat.color.set(0xffffff); g.mat.needsUpdate = true; PV.sharp = sharp; PV.need = true; };
  const big = panoSrc(p);
  panoTex(p.thumb).then(t => { show(t, false); if (PV && PV.p === p && !PV.sharp) panoMsg(L('Loading the sharp picture…', 'جارٍ تحميل الصورة بدقة أعلى…')); }).catch(() => {});
  panoTex(big).then(t => { show(t, true); if (PV && PV.p === p) panoMsg(''); })
    .catch(() => { if (PV && PV.p === p) panoMsg(PV.sharp || g.mat.map ? '' : L('The 360° view could not be loaded.', 'تعذّر تحميل عرض 360°.')); });
  if (!backPano) { try { history.pushState({ fur: 'pano', view: backView }, ''); backPano = true; } catch (e) { /* a frame that keeps no history */ } }
  panoSize(); requestAnimationFrame(panoLoop);
  $('#panoX').focus({ preventScroll: true });
}
function panoStop() { // the view's own work ends (its Back entry stays)
  if (!PV) return;
  if (PV.gyro) removeEventListener('deviceorientation', PV.gyro.fn);
  PV = null; clearTimeout(panoHintT);
}
function closePano(fromPop) {
  if (!PV) return;
  panoStop();
  const el = $('#pano'); el.hidden = true; delete el.dataset.f; document.documentElement.classList.remove('pano-on');
  if (PG) { PG.mat.map = null; PG.mat.needsUpdate = true; }
  if (three) three.need = true;
  if (backPano && !fromPop) { backPano = false; history.back(); } else if (fromPop) backPano = false;
}
let panoHintT = 0;
function panoHideHint() { const h = $('#panoHint'); if (h) h.hidden = true; }
function panoMsg(t) { const m = $('#panoLd'); m.textContent = t; m.hidden = !t; }
function panoSize() {
  if (!PV || !PG) return;
  const c = $('#panoC'), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  PG.renderer.setSize(w, h, false); PG.camera.aspect = w / h; PV.need = true;
}
function panoTouch() { if (!PV) return; PV.auto = false; panoHideHint(); }
function panoTurn(dlon, dlat) {
  const v = PV;
  if (v.gyro && v.gyro.q) v.gyro.off -= v.gyro.s * dlon * D2R; // with the phone steering, a drag turns the room under it
  else { v.lon += dlon; v.lat = clamp(v.lat + dlat, -85, 85); }
  v.need = true;
}
function panoZoom(f) { PV.zoom = clamp(PV.zoom * f, 0.3, 1.2); PV.need = true; }
function panoAim() {
  const v = PV, cam = PG.camera;
  const base = clamp(2 * Math.atan(Math.tan(50 * D2R) / cam.aspect) / D2R, 62, 100); // about 100° across a wide screen; an upright phone sees less across, more up and down
  cam.fov = clamp(base * v.zoom, 22, 110); cam.updateProjectionMatrix();
  if (v.gyro && v.gyro.q) { cam.quaternion.copy(v.gyro.q); const d = panoDir(cam.quaternion); v.lon = d.lon; v.lat = d.lat; return; }
  v.lon = wrap180(v.lon);
  const a = Math.PI + v.lon * D2R, la = v.lat * D2R; // the picture's middle is seen towards −x; turning right moves along the picture
  cam.lookAt(Math.cos(la) * Math.cos(a), Math.sin(la), Math.cos(la) * Math.sin(a));
}
const panoV = new THREE.Vector3();
function panoDir(q) { // where a camera turned by q looks, as degrees right of the picture's middle and up
  panoV.set(0, 0, -1).applyQuaternion(q);
  return { lon: wrap180(Math.atan2(panoV.z, panoV.x) / D2R - 180), lat: Math.asin(clamp(panoV.y, -1, 1)) / D2R };
}
function panoLoop(now) {
  if (!PV) return;
  requestAnimationFrame(panoLoop);
  const v = PV, dt = v.last ? Math.min(0.1, (now - v.last) / 1000) : 0; v.last = now;
  if (v.auto) { v.lon += 3 * dt; v.need = true; } // a slow turn until the first touch: the picture goes all the way round
  if (!v.drag && !v.pinch && (Math.abs(v.vx) > 0.5 || Math.abs(v.vy) > 0.5)) { panoTurn(v.vx * dt, v.vy * dt); const k = Math.exp(-5 * dt); v.vx *= k; v.vy *= k; }
  if (!v.need) return;
  v.need = false; panoAim(); PG.renderer.render(PG.scene, PG.camera); panoCone();
}
function panoMap(p, room) { // the floor's plan, the front (the street) at the bottom as in the 3D; the room, the spot, the view
  const lv = room ? levelOf(room.k) : null, rooms = lv ? ROOMS.rooms.filter(r => r.k === lv.k) : [];
  if (!rooms.length || !Array.isArray(p.at)) { PV.map = null; return ''; }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const r of rooms) for (const lp of r.loops) for (const [x, y] of lp) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const W = 100, pad = 3, s = (W - 2 * pad) / Math.max(x1 - x0, y1 - y0), ox = pad + (W - 2 * pad - (x1 - x0) * s) / 2, oy = pad + (W - 2 * pad - (y1 - y0) * s) / 2;
  const X = x => ox + (x - x0) * s, Y = y => oy + (y1 - y) * s, f = n => n.toFixed(1);
  const d = r => r.loops.map(lp => `M${lp.map(([x, y]) => `${f(X(x))} ${f(Y(y))}`).join('L')}Z`).join('');
  const cx = X(p.at[0]), cy = Y(p.at[1]), bottom = oy + (y1 - y0) * s;
  PV.map = { cx, cy };
  return `<path class="fl" d="${rooms.filter(r => r !== room).map(d).join('')}"/><path class="rm" d="${d(room)}"/><path id="panoCone" class="cone" d=""/>`
    + `<circle class="me" cx="${f(cx)}" cy="${f(cy)}" r="2.4"/><text class="st" x="50" y="${f(Math.min(108, bottom + 7))}">${esc(L('Street', 'الشارع'))}</text>`;
}
function panoCone() {
  const m = PV.map, el = m && $('#panoCone'); if (!el) return;
  const cam = PG.camera, th = ((+PV.p.yaw || 0) - PV.lon) * D2R, hf = Math.atan(Math.tan(cam.fov * D2R / 2) * cam.aspect); // the plan direction looked at, half the width seen
  const R = 15, P = a => `${(m.cx + R * Math.cos(a)).toFixed(1)} ${(m.cy - R * Math.sin(a)).toFixed(1)}`;
  el.setAttribute('d', `M${m.cx.toFixed(1)} ${m.cy.toFixed(1)}L${P(th + hf)}A${R} ${R} 0 0 1 ${P(th - hf)}Z`);
}
/* the phone's movement turns the view (as three.js's former DeviceOrientationControls) */
const GYZ = new THREE.Vector3(0, 0, 1), GYE = new THREE.Euler(), GYQ0 = new THREE.Quaternion(), GYQ1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
function gyroQ(q, alpha, beta, gamma, orient) {
  GYE.set(beta, alpha, -gamma, 'YXZ'); q.setFromEuler(GYE); q.multiply(GYQ1); q.multiply(GYQ0.setFromAxisAngle(GYZ, -orient));
}
const canGyro = () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer:coarse)').matches;
async function panoGyro(on) {
  const v = PV; if (!v) return;
  const btn = $('#panoGyro');
  if (!on) { if (v.gyro) removeEventListener('deviceorientation', v.gyro.fn); v.gyro = null; btn.setAttribute('aria-pressed', 'false'); v.need = true; return; }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') { panoMsgFor(L('Movement was not allowed on this phone.', 'لم يُسمح باستخدام حركة الهاتف.')); return; }
  } catch (e) { panoMsgFor(L('Movement was not allowed on this phone.', 'لم يُسمح باستخدام حركة الهاتف.')); return; }
  if (PV !== v) return;
  const g = { q: null, off: null, s: 1, fn: null };
  g.fn = e => {
    if (PV !== v || e.alpha == null) return;
    const o = (screen.orientation ? screen.orientation.angle : +window.orientation || 0) * D2R, al = e.alpha * D2R, be = e.beta * D2R, ga = e.gamma * D2R;
    const q = g.q || new THREE.Quaternion();
    if (g.off == null) { // the view stays where it was: the phone's heading is offset to it
      gyroQ(q, al, be, ga, o); g.off = (panoDir(q).lon - v.lon) * D2R;
      gyroQ(q, al + g.off, be, ga, o); if (Math.abs(wrap180(panoDir(q).lon - v.lon)) > 2) { g.s = -1; g.off = -g.off; }
    }
    gyroQ(q, al + g.off, be, ga, o); g.q = q; v.need = true;
  };
  addEventListener('deviceorientation', g.fn);
  v.gyro = g; panoTouch(); btn.setAttribute('aria-pressed', 'true');
  setTimeout(() => { if (PV === v && v.gyro === g && !g.q) { panoGyro(false); panoMsgFor(L('This phone does not report its movement.', 'هذا الهاتف لا يرسل حركته.')); } }, 1500);
}
let panoMsgT = 0;
function panoMsgFor(t) { panoMsg(t); clearTimeout(panoMsgT); panoMsgT = setTimeout(() => panoMsg(''), 3000); }
function panoKey(e) {
  const k = e.key;
  if (k === 'Escape') closePano();
  else if (k === 'ArrowLeft') panoTurn(-6, 0); else if (k === 'ArrowRight') panoTurn(6, 0);
  else if (k === 'ArrowUp') panoTurn(0, 6); else if (k === 'ArrowDown') panoTurn(0, -6);
  else if (k === '+' || k === '=') panoZoom(1 / 1.2); else if (k === '-' || k === '_') panoZoom(1.2);
  else return;
  e.preventDefault(); panoTouch();
}
function setupPano() {
  const c = $('#panoC'), dist = () => { const [a, b] = [...PV.pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  c.addEventListener('pointerdown', e => {
    if (!PV) return;
    try { c.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has gone */ }
    PV.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); panoTouch(); PV.vx = PV.vy = 0;
    if (PV.pts.size === 1) PV.drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    else if (PV.pts.size === 2) { PV.pinch = { d: Math.max(10, dist()), z: PV.zoom }; PV.drag = null; }
  });
  c.addEventListener('pointermove', e => {
    if (!PV || !PV.pts.has(e.pointerId)) return;
    PV.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (PV.pinch && PV.pts.size >= 2) { PV.zoom = clamp(PV.pinch.z * PV.pinch.d / Math.max(10, dist()), 0.3, 1.2); PV.need = true; return; }
    if (!PV.drag) return;
    const k = PG.camera.fov / Math.max(1, c.clientHeight), now = performance.now(); // degrees a pixel: the point under the finger stays under it
    const dlon = -(e.clientX - PV.drag.x) * k, dlat = (e.clientY - PV.drag.y) * k, ms = Math.max(8, now - PV.drag.t);
    panoTurn(dlon, dlat);
    PV.vx = 0.6 * PV.vx + 0.4 * dlon / ms * 1000; PV.vy = 0.6 * PV.vy + 0.4 * dlat / ms * 1000;
    PV.drag = { x: e.clientX, y: e.clientY, t: now };
  });
  const up = e => {
    if (!PV) return;
    PV.pts.delete(e.pointerId);
    if (PV.pts.size < 2) PV.pinch = null;
    if (!PV.pts.size) { if (!PV.drag || performance.now() - PV.drag.t > 90) PV.vx = PV.vy = 0; PV.drag = null; } // a finger that stopped before lifting does not glide
    else if (PV.pts.size === 1) { const [q] = PV.pts.values(); PV.drag = { x: q.x, y: q.y, t: performance.now() }; PV.vx = PV.vy = 0; }
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { if (!PV) return; e.preventDefault(); panoTouch(); panoZoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0015)); }, { passive: false });
  c.addEventListener('dblclick', () => { if (PV) { panoTouch(); PV.zoom = PV.zoom > 0.7 ? 0.55 : 1; PV.need = true; } });
  $('#panoX').onclick = () => closePano();
  $('#panoIn').onclick = () => { panoTouch(); panoZoom(1 / 1.25); };
  $('#panoOut').onclick = () => { panoTouch(); panoZoom(1.25); };
  $('#panoGyro').onclick = () => panoGyro(!(PV && PV.gyro));
  $('#panoPics').onclick = () => { if (PV && PV.room) openList(roomPics(PV.room), 0); };
  addEventListener('resize', panoSize);
  if (window.ResizeObserver) new ResizeObserver(panoSize).observe(c);
}

/* ---------- the design's pictures: intro on entry, and the Final look's strip ---------- */
const renderName = r => L(r.en || '', r.ar || r.en || '');
async function loadRenders() {
  if (!FILES.renders) return;
  try {
    const r = await fetch(FILES.renders, { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json(), ok = f => typeof f === 'string' && /^[\w-]+$/.test(f);
    const all = (j.renders || []).filter(x => x && ok(x.f)).map(x => ({ f: x.f, kind: x.kind === 'out' ? 'out' : 'in', en: x.en, ar: x.ar, w: +x.w || 16, h: +x.h || 9, render: true, file: `data/renders/${x.f}.jpg`, thumb: `data/renders/${x.f}-s.jpg` }));
    RENDERS = [...all.filter(x => x.kind === 'in'), ...all.filter(x => x.kind === 'out')]; // rooms first: the outside is in the 3D
    const num = v => typeof v === 'number' && isFinite(v), at = v => Array.isArray(v) && v.length === 2 && v.every(num);
    PANOS = (Array.isArray(j.panos) ? j.panos : []).filter(x => x && ok(x.f) && typeof x.room === 'string' && at(x.at)) // a room's 360° picture: <f>-s (small, shown first), <f>-m (a phone's), <f> (a computer's)
      .map(x => ({ f: x.f, room: x.room, en: x.en, ar: x.ar, at: x.at, yaw: num(x.yaw) ? x.yaw : 0, start: num(x.start) ? x.start : 0, thumb: `data/renders/${x.f}-s.jpg`, mid: `data/renders/${x.f}${+x.w > 4096 ? '-m' : ''}.jpg`, file: `data/renders/${x.f}.jpg` }));
    const by = new Map(all.map(x => [x.f, x]));
    RINTRO = (Array.isArray(j.intro) ? j.intro.map(f => by.get(f)).filter(Boolean) : []);
    if (RINTRO.length < 2) { const o = all.filter(x => x.kind === 'out'); RINTRO = [o[0], ...all.filter(x => x.kind === 'in').slice(0, 4), o[1]].filter(Boolean); }
  } catch (e) { RENDERS = []; RINTRO = []; PANOS = []; }
}
let INTRO = null; // the intro while it plays: { end() }
function playIntro() { // the first visit after each update (or #intro=1): the villa, a few rooms, the progress; about 8 s, Skip ends it
  // it greets the newest update once, known by its progress date; a report opened from the list (or back to the newest) does not play it again (21 Dec 2026)
  const h = OPENED, key = RELS.length ? `u${RELS[RELS.length - 1].dataDate}` : 'team';
  if (RINTRO.length < 2 || h.get('print') === '1' || (h.get('intro') !== '1' && (store.get('furClient.intro') === key || !isLatest()))) return Promise.resolve(false);
  const el = $('#intro'), sl = $('#inSlides'), tx = $('#inTxt'), bar = $('#inBar');
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const last = RINTRO.length - 1, dur = i => (i === 0 ? 2300 : i === last ? 2300 : 850);
  const pct = wholePct();
  const text = i => i === 0
    ? `<img src="ahb-logo.png" alt="ahb"><h1>${esc(L('Al-Furaih Villa', 'فيلا الفريح'))}</h1><p>${esc(L(`Progress at ${fmtD(D.dd, true)}`, `الإنجاز حتى ${fmtD(D.dd, true)}`))}</p>`
    : i === last
      ? `<span class="big">${esc(wholeTxt(pct))}</span><p>${esc(L(`of the structural works done · handover ${fmtD(D.hand, true)}`, `من الأعمال الإنشائية مُنجزة · التسليم ${fmtD(D.hand, true)}`))}</p>`
      : `<span class="ey">${esc(L('From the design', 'من التصميم'))}</span><h2>${esc(renderName(RINTRO[i]))}</h2>`;
  return new Promise(resolve => {
    const first = new Image(); let started = false, timer = null, k = -1;
    const end = () => {
      if (!INTRO) return; INTRO = null; clearTimeout(timer); store.set('furClient.intro', key);
      el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out'); sl.innerHTML = tx.innerHTML = bar.innerHTML = ''; }, 700);
      document.removeEventListener('visibilitychange', vis); resolve(started);
    };
    const vis = () => { if (document.hidden) end(); };
    INTRO = { end };
    const show = i => {
      if (!INTRO) return;
      if (i > last) { end(); return; }
      k = i;
      const d = sl.children[i]; d.style.setProperty('--d', `${dur(i) + 700}ms`); d.classList.add('on');
      if (i > 0) setTimeout(() => sl.children[i - 1]?.classList.remove('on'), 650);
      tx.innerHTML = text(i); tx.className = `itxt ${i === 0 ? 'first' : i === last ? 'last' : 'room'}`;
      [...bar.children].forEach((b, j) => { const f = b.firstChild; f.getAnimations().forEach(a => a.cancel()); f.style.transform = j < i ? 'scaleX(1)' : 'scaleX(0)'; if (j === i && !quiet) f.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: dur(i), fill: 'forwards' }); else if (j === i) f.style.transform = 'scaleX(1)'; });
      timer = setTimeout(() => show(i + 1), dur(i));
    };
    first.onload = () => {
      if (started || !INTRO) return; started = true;
      sl.innerHTML = RINTRO.map(r => `<div class="sl" style="background-image:url('${r.file}')"></div>`).join('');
      bar.innerHTML = RINTRO.map(() => '<i><b></b></i>').join('');
      el.hidden = false; $('#inSkip').textContent = L('Skip', 'تخطي');
      RINTRO.slice(1).forEach(r => { new Image().src = r.file; });
      requestAnimationFrame(() => show(0));
    };
    first.onerror = () => { if (!started) { INTRO = null; resolve(false); } };
    setTimeout(() => { if (!started && INTRO) { INTRO = null; resolve(false); } }, 3000); // a slow connection: no intro rather than a wait
    document.addEventListener('visibilitychange', vis);
    first.src = RINTRO[0].file;
  });
}
function buildUp(sec = 3.5) { // after the intro: the structure goes up from the start to today
  if (!three || !D || S.focus || S.final || S.present >= 0) return;
  S.t = D.T0; S.playTo = D.dd; S.playRate = Math.max(DAY, (D.dd - D.T0) / sec); S.playing = true; playAcc = S.t;
  setT(D.T0, { keepHash: true, force: true });
}

/* ---------- link, language, theme ---------- */
function saveHash() {
  if (!D) return;
  const h = new URLSearchParams();
  if (S.focus) h.set('m', S.focus);
  if (S.t != null && S.t !== D.dd && !S.playing) h.set('t', isoOf(S.t));
  if (S.col !== 'progress') h.set('c', S.col);
  if (LANG === 'ar') h.set('lang', 'ar');
  if (VIEW !== 'site') { h.delete('m'); h.delete('t'); } // a milestone or a date belongs to Site: the link from another place opens that place
  if (VIEW !== 'today' && !(VIEW === 'site' && (h.has('m') || h.has('t')))) h.set('v', VIEW);
  const s = h.toString();
  try { history.replaceState(history.state, '', s ? `#${s}` : location.pathname + location.search); } // the entry keeps its state (see onPop)
  catch (e) { /* a browser that limits how often the link may change, or a frame that keeps no history */ }
}
function readHash() {
  const h = hashArgs();
  const m = h.get('m'); if (m && MSK[m]) { S.focus = m; S.open = m; }
  const t = parseIso(h.get('t')); if (t != null) S.t = clamp(t, D.T0, D.T1);
  if (h.get('c') === 'milestone') S.col = 'milestone';
}
function applyLang() {
  const root = document.documentElement;
  root.lang = LANG; root.dir = AR() ? 'rtl' : 'ltr';
  $$('[data-t]').forEach(n => { const v = T[n.dataset.t]; if (v) n.textContent = L(v[0], v[1]); });
  $('#bLang').textContent = AR() ? 'English' : 'العربية'; $('#bLang').lang = AR() ? 'en' : 'ar';
  renderPresentBtn();
  $('#c').setAttribute('aria-label', L('3D model of the building and its site', 'نموذج ثلاثي الأبعاد للمبنى وموقعه'));
  for (const [id, en, ar] of [['#pPrev', 'Back', 'السابق'], ['#pNext', 'Next', 'التالي'], ['#lbX', 'Close', 'إغلاق'], ['#lbPrev', 'Previous', 'السابق'], ['#lbNext', 'Next', 'التالي'], ['#lbIn', 'Zoom in', 'تكبير'], ['#lbOut', 'Zoom out', 'تصغير'], ['#lbFit', 'Whole picture', 'الصورة كاملة'], ['#panoX', 'Close the 360° view', 'إغلاق عرض 360°'], ['#panoIn', 'Zoom in', 'تكبير'], ['#panoOut', 'Zoom out', 'تصغير'], ['#tlR', 'Date', 'التاريخ'], ['#fR', 'From today to finished', 'من اليوم إلى الاكتمال']]) $(id).setAttribute('aria-label', L(en, ar));
  if (FIN) renderFinalPlay();
  $('#bTheme').textContent = THEME === 'dark' ? L('Light', 'فاتح') : L('Dark', 'داكن');
  $('#bTheme2').textContent = THEME === 'dark' ? L('Switch to light', 'التحويل إلى الفاتح') : L('Switch to dark', 'التحويل إلى الداكن');
  $('#tabs').setAttribute('aria-label', L('Sections', 'الأقسام'));
  document.title = L('Al-Furaih Villa · Progress', 'فيلا الفريح · تقرير الإنجاز');
  renderLive();
  $$('#colSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.col === S.col)));
}
function renderPresentBtn() {
  const on = S.present >= 0, b = $('#bPresent');
  b.querySelector('.l').textContent = on ? L('Exit', 'خروج') : L('Present', 'عرض');
  b.querySelector('svg').innerHTML = on ? '<path d="M3 3h8v8H3z"/>' : '<path d="M3 1.5l9 5.5-9 5.5z"/>';
  b.setAttribute('aria-label', on ? L('Exit the presentation', 'إنهاء العرض') : L('Present', 'عرض'));
}
function setLang(l) {
  LANG = l; store.set('furClient.lang', l); applyLang();
  if (D) { renderPanel(); renderTimeline(); updateTimeline(); renderCard(); }
  if ($('#pins')) $('#pins').innerHTML = '';
  if (S.floor) buildRooms(levelOf(S.floor));
  if (FIN && ROOMS) renderFloors();
  if (S.present >= 0) { STEPS = buildSteps(); showStep(S.present); }
  if (three) { resize(); three.need = true; }
  saveHash();
}
function setTheme(t) { THEME = t; store.set('furClient.theme', t); document.documentElement.dataset.theme = t; applyLang(); colorCache.clear(); if (three) applyTheme3D(); }
function renderLive() {
  const b = $('#bLive'); if (!b) return;
  b.setAttribute('aria-pressed', String(S.live));
  b.innerHTML = `${S.live ? ICON.pause : ICON.play}<span>${esc(S.live ? L('Live site', 'الموقع حي') : L('Site paused', 'الموقع متوقف'))}</span>`;
  b.title = L('Machines and people on site move (illustrative)', 'حركة المعدات والعمال في الموقع (للتوضيح)');
}
let toastT = null;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200); }

/* ---------- events ---------- */
function bind() {
  $('#bLang').onclick = () => setLang(AR() ? 'en' : 'ar');
  $('#bTheme').onclick = $('#bTheme2').onclick = () => setTheme(THEME === 'dark' ? 'light' : 'dark');
  $$('#tabs [data-view]').forEach(b => { b.onclick = () => setView(b.dataset.view); });
  $('#bAllPh').onclick = () => showAllPhotos($('#allph').hidden);
  $('#bPresent').onclick = () => (S.present >= 0 ? exitPresent() : enterPresent());
  $('#bLive').onclick = () => { S.live = !S.live; renderLive(); if (three) three.need = true; };
  $$('#colSeg button').forEach(b => b.onclick = () => { S.col = b.dataset.col; $$('#colSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); paint(); renderStamp(); saveHash(); });
  $('#bReset').onclick = () => { if (S.final) { const v = S.floor ? floorView(levelOf(S.floor)) : finalView(); moveCamera(v.pos, v.target); return; } stopPlay(); S.hl = null; S.hlKey = null; S.focus = null; S.open = null; select(-1); setT(D.dd, { force: true }); renderMilestones(); renderNextPressed(); renderStamp(); fitView(); };
  addEventListener('resize', fitPicReport);
  addEventListener('beforeprint', preparePrint);
  addEventListener('afterprint', () => placeStage()); // the report shows the progress: back to the villa's own 3D after it
  addEventListener('popstate', onPop);
  $('#bPlay').onclick = () => { if (S.playing) stopPlay(); else { if (S.t >= D.T1) S.t = D.T0; S.playTo = null; startPlay(); } };
  $('#tlR').addEventListener('input', e => { stopPlay(); setT(tOf(+e.target.value)); });
  $('#bStart').onclick = () => { stopPlay(); setT(D.T0); };
  $('#bToday').onclick = () => { stopPlay(); setT(D.dd); };
  $('#bEnd').onclick = () => { stopPlay(); setT(D.hand + DAY); };
  $('#pPrev').onclick = () => showStep(S.present - 1);
  $('#pNext').onclick = () => (S.present >= STEPS.length - 1 ? exitPresent() : showStep(S.present + 1));
  $('#pExit').onclick = exitPresent;
  $('#fR').addEventListener('input', e => { cancelAnimationFrame(revealAnim); revealAnim = null; renderFinalPlay(); setReveal(+e.target.value / 1000); });
  $('#fPlay').onclick = () => { if (revealAnim) { cancelAnimationFrame(revealAnim); revealAnim = null; renderFinalPlay(); return; } animateReveal(S.reveal >= 0.999 ? 0 : S.reveal, 1, 4200 * (1 - (S.reveal >= 0.999 ? 0 : S.reveal))); };
  setupPano();
  $('#lbX').onclick = closePhotos; setupLightbox();
  $('#lb').addEventListener('click', e => { // a click on the space round the whole picture closes it
    if (LZ.noClick) { LZ.noClick = false; return; }
    if (e.target.id === 'lb' || (e.target.closest('#lbStage') && LZ.z <= 1.001 && !lbHit(lbAt(e)))) closePhotos();
  });
  $('#lbPrev').onclick = () => { LB.i = (LB.i - 1 + LB.list.length) % LB.list.length; showPhoto(); };
  $('#lbNext').onclick = () => { LB.i = (LB.i + 1) % LB.list.length; showPhoto(); };
  $('#inSkip').onclick = () => INTRO?.end();
  new IntersectionObserver(() => villaReveal(), { threshold: [0.5] }).observe($('#villaStage'));
  document.addEventListener('keydown', e => {
    if (INTRO) { if (e.key === 'Escape') INTRO.end(); return; }
    if (PICREP) { if (e.key === 'Escape') closePicReport(); return; }
    if (LB) { if (e.key === 'Escape') closePhotos(); else if (e.key === '+' || e.key === '=') lbZoom(LZ.z * 1.6); else if (e.key === '-' || e.key === '_') lbZoom(LZ.z / 1.6); else if (e.key === '0') lbZoom(1); else if (e.key === 'ArrowLeft') $(AR() ? '#lbNext' : '#lbPrev').click(); else if (e.key === 'ArrowRight') $(AR() ? '#lbPrev' : '#lbNext').click(); return; }
    if (PV) { panoKey(e); return; }
    if (S.present >= 0) {
      if (e.key === 'Escape') exitPresent();
      else if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); AR() && e.key === 'ArrowRight' ? showStep(S.present - 1) : $('#pNext').click(); }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); AR() && e.key === 'ArrowLeft' ? $('#pNext').click() : showStep(S.present - 1); }
      return;
    }
    if (e.key === 'Escape') { if (S.floor) setFloor(null); else if (S.sel >= 0) select(-1); else if (S.hl) clearHighlight(); else if (S.focus) focusMilestone(null, true); }
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && S.present >= 0) { /* presenter left full screen: keep the story */ } setTimeout(resize, 60); });
}

/* ---------- start ---------- */
async function loadRelease() { // the client update to show: always the latest, every place is live (a report opens over it from Reports: Nabhani, 21 Dec 2026); null while there is none
  const r = await fetch(FILES.releases, { cache: 'no-store' }).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json();
  RELS = (j.releases || []).filter(x => x && x.file && x.no).sort((a, b) => a.no - b.no);
  if (!RELS.length) return null;
  if (j.modelBytes > 0) modelExpect = j.modelBytes;
  if (typeof j.finalLook === 'string' && /^[\w.-]+$/.test(j.finalLook)) FILES.arc = `data/${j.finalLook}`; // the architectural model (private: published only with the client's code)
  if (typeof j.siteContext === 'string' && /^[\w.-]+$/.test(j.siteContext)) FILES.context = `data/${j.siteContext}`; // the surroundings (private, the same way)
  if (typeof j.renders === 'string' && /^[\w.-]+$/.test(j.renders)) FILES.renders = `data/${j.renders}`; // the design's pictures (private, the same way)
  if (typeof j.rooms === 'string' && /^[\w.-]+$/.test(j.rooms)) FILES.rooms = `data/${j.rooms}`; // the villa's rooms, floor by floor (private, the same way)
  if (typeof j.project === 'string' && /^[\w.-]+$/.test(j.project)) FILES.project = `data/${j.project}`; // the project's parties for the milestone report (private, the same way)
  PLANHIST = planHist(j.planner); // the planner's figures by date, for the reports' curve and "since the last update"
  SHOWDRAFT = j.showDraft === true; // the private preview's own copy of releases.json only: the client's never has it
  if (typeof j.link === 'string' && /^https:\/\/[^\s"'<>]{4,200}$/.test(j.link)) REL_LINK = j.link; // the address the client was given: printed on the reports, and behind the milestone report's code
  const rel = RELS[RELS.length - 1]; // an old link's #r=N is not followed
  const f = await fetch(`data/${rel.file}`, { cache: 'no-store' });
  if (!f.ok) throw new Error(`${rel.file} (${f.status})`);
  return { rel, data: await f.json() };
}
// The printed report goes on the ahb A4 letterhead, which needs @page margin boxes: Chromium browsers from version 131.
// Others (Safari, Firefox) keep the logo in the report's header row.
const LH_PICS = []; // the letterhead's two logos, held loaded: a print does not wait for a picture it first meets in the page margins, and would leave it out
(() => {
  const v = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent);
  if (!v || +v[1] < 131) return;
  const l = document.createElement('link'); l.id = 'lhCss'; l.rel = 'stylesheet'; l.media = 'print'; l.href = 'print-letterhead.css';
  l.onload = () => {
    try {
      for (const r of l.sheet.cssRules) for (const m of r.cssRules || []) {
        const u = /url\(["']?(data:image\/[^"')]+)["']?\)/.exec(m.style?.content || '');
        if (u) { const i = new Image(); i.src = u[1]; LH_PICS.push(i); }
      }
    } catch (e) { /* the letterhead still prints; its logos may miss the first print */ }
  };
  document.head.appendChild(l); document.documentElement.classList.add('pagebox');
})();
async function main() {
  document.documentElement.dataset.theme = THEME;
  applyLang(); bind();
  const msgP = $('#msgP'), lbar = $('#lbar');
  try {
    const [got] = await Promise.all([loadRelease(), loadPhotos()]);
    if (got) { REL = got.rel; RELDATA = got.data; prep(got.data, got.data.prev); }
    else { // no release yet: the team programme as it is
      FILES.model = FILES.teamModel;
      const [P, prev] = await Promise.all([
        fetch(FILES.programme, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(`programme.json (${r.status})`); return r.json(); }),
        fetch(FILES.prev, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      prep(P, prev);
    }
  } catch (e) {
    $('#msg').innerHTML = `<p><b>${esc(L('The programme could not be loaded', 'تعذّر تحميل البرنامج الزمني'))}</b>${esc(String(e.message || e))}</p>`;
    return;
  }
  S.t = D.dd; readHash();
  renderPanel(); renderTimeline(); updateTimeline();
  await loadRenders(); await loadRooms();
  renderVilla(); renderTabs(); renderTodayPics(); setView(VIEW, { keepScroll: true });
  playIntro().then(() => firstSite());
  const ctxP = FILES.context ? fetch(FILES.context, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null);
  try {
    HOME = readModel(await fetchJsonProgress(FILES.model, modelExpect, p => { lbar.style.width = `${Math.round(p * 100)}%`; msgP.textContent = `${Math.round(p * 100)}%`; }));
    holdModel(HOME);
    CTX = await ctxP;
    initThree();
    buildProps();
    paint(); updateTimeline(); renderStamp();
    $('#msg').hidden = true;
    placeStage();
    if (S.focus) setTimeout(() => focusMilestone(S.focus, true, true), 150);
    firstSite();
    loadFinal();
  } catch (e) {
    $('#msg').innerHTML = `<p><b>${esc(L('The 3D model could not be shown', 'تعذّر عرض النموذج ثلاثي الأبعاد'))}</b>${esc(String(e.message || e))}</p>`;
    console.error(e);
    ready3d(false);
  }
  window.__client = { S, D: () => D, M: () => M, three: () => three, site: () => site, props: () => PROPS, fin: () => FIN, rooms: () => ROOMS, setT, focusMilestone, enterPresent, showStep, exitPresent, enterFinal, exitFinal, setReveal, setFloor, openRoom, setView, view: () => VIEW, takeShots, shots: () => SHOTS, openPicReport, closePicReport, reportShots, projStory, REP_CAM, repCam, statesBy, valueAt, select, elemWhen, picrep: () => PICREP };
}
main();
