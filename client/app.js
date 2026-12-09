/* Al-Furaih Villa: the client's progress page (v2, 8 Dec 2026).
   Reads the team 5D's programme (../programme.json: the floor-order programme with the planner's progress) and its
   structural model (../model.json). The whole value of the plan, SAR 1.97M, in seven parts: start-up (site set-up,
   shop drawings, procurement), five structural milestones (the basement with its foundations and walls, then each
   floor's frame, then the roof) and handover. Totals only, no BOQ lines. Site photos come from photos.json beside
   this page. The building stands on its site (site.js): excavation, hoarding, cabins, crane, machines and workers,
   which follow the programme's dates; machines and people are illustrative. So is the slab formwork: props stand
   under each slab from the day its formwork goes up to the day the programme removes it. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSite } from './site.js';

const FILES = { programme: '../programme.json', prev: '../programme-prev.json', model: '../model.json', photos: './photos.json' };
const MODEL_BYTES = 1065108;
const DAY = 86400000;
const GROUND = -0.5; // street level in the model (Revit level STREET LEVEL)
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

/* ---------- language, theme, formats ---------- */
let LANG = (() => { const h = hashArgs().get('lang'); if (h === 'ar' || h === 'en') return h; return store.get('furClient.lang') === 'ar' ? 'ar' : 'en'; })();
const AR = () => LANG === 'ar';
const L = (en, ar) => (AR() && ar != null ? ar : en);
const LOC = () => (AR() ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
let THEME = store.get('furClient.theme') === 'light' ? 'light' : 'dark';
const T = {
  app: ['Al-Furaih Villa', 'فيلا الفريح'], cl: ['Progress', 'تقرير الإنجاز'], hDate: ['Progress date', 'تاريخ الإنجاز'], hDone: ['Delivered', 'المنجز'],
  hFin: ['Handover', 'التسليم'], present: ['Present', 'عرض'], msHead: ['Milestones', 'المراحل'], msHint: ['Tap one to see it on the model', 'اضغط على مرحلة لعرضها على النموذج'],
  nextHead: ['Coming next', 'الأعمال القادمة'], curveHead: ['Value delivered over time', 'قيمة الأعمال المنجزة عبر الزمن'], curveUnit: ['SAR, cumulative', 'ر.س، تراكمي'],
  kDelivered: ['Delivered', 'المنجز'], kForecast: ['Forecast', 'المتوقع'], kPlanned: ['Programme', 'البرنامج الزمني'], cProgress: ['Progress', 'الإنجاز'],
  cMilestone: ['Milestones', 'المراحل'], reset: ['Reset view', 'إعادة العرض'], share: ['Share', 'مشاركة'], print: ['Print', 'طباعة'], toStart: ['Start', 'البداية'],
  toToday: ['Progress date', 'تاريخ الإنجاز'], toEnd: ['Handover', 'التسليم'], exit: ['Exit', 'خروج'], loading: ['Loading the model', 'جارٍ تحميل النموذج'],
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
const num = v => Math.round(v).toLocaleString('en-US');
const SARW = () => L('SAR', 'ر.س');
const sar = v => (AR() ? `${num(v)} ${SARW()}` : `${SARW()} ${num(v)}`);
function sarM(v) { const s = Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)}${L('M', ' مليون')}` : `${Math.round(v / 1e3)}${L('k', ' ألف')}`; return AR() ? `${s} ${SARW()}` : `${SARW()} ${s}`; }
function pc(v) { if (v == null || isNaN(v)) return '—'; if (v >= 99.95) return '100%'; if (v > 0 && v < 1) return '<1%'; return `${Math.min(99, Math.round(v))}%`; }
function days(n) { n = Math.abs(Math.round(n)); if (!AR()) return `${n} day${n === 1 ? '' : 's'}`; if (n === 1) return 'يوم واحد'; if (n === 2) return 'يومان'; if (n <= 10) return `${n} أيام`; return `${n} يومًا`; }

/* ---------- the seven parts of the plan ---------- */
const MS = [
  { k: 'S', name: 'Site set-up, design and procurement', ar: 'تجهيز الموقع والتصاميم والمشتريات', short: 'Start-up', shortAr: 'البدء',
    note: 'Mobilisation, site offices and hoarding, shop drawings for every floor, and ordering the materials.',
    noteAr: 'التجهيز ومكاتب الموقع والسياج، والمخططات التنفيذية لكل الأدوار، وطلب المواد.' },
  { k: '1', n: 1, name: 'Basement, foundations and walls', ar: 'القبو والأساسات والجدران', short: 'Basement', shortAr: 'القبو', pkgs: ['SB', 'B1'], lv: -2.3,
    note: 'Excavation, raft foundation, grade beams, basement walls with their waterproofing, slab on grade, water tank, ramp and stair.',
    noteAr: 'الحفر، واللبشة، والميدات، وجدران القبو مع العزل المائي، والبلاطة الأرضية، وخزان المياه، والمنحدر والدرج.' },
  { k: '2', n: 2, name: 'Ground floor frame', ar: 'هيكل الدور الأرضي', short: 'Ground floor', shortAr: 'الدور الأرضي', pkgs: ['GF'], lv: 1.9,
    note: 'The ground floor slab and beams, and the columns and walls up to the first floor.', noteAr: 'بلاطة وكمرات الدور الأرضي، والأعمدة والجدران حتى الدور الأول.' },
  { k: '3', n: 3, name: 'First floor frame', ar: 'هيكل الدور الأول', short: 'First floor', shortAr: 'الدور الأول', pkgs: ['1ST'], lv: 5.8,
    note: 'The first floor slab and beams, and the columns and walls up to the second floor.', noteAr: 'بلاطة وكمرات الدور الأول، والأعمدة والجدران حتى الدور الثاني.' },
  { k: '4', n: 4, name: 'Second floor frame', ar: 'هيكل الدور الثاني', short: 'Second floor', shortAr: 'الدور الثاني', pkgs: ['2ND'], lv: 9.6,
    note: 'The second floor slab and beams, and the columns up to the roof.', noteAr: 'بلاطة وكمرات الدور الثاني، والأعمدة حتى السطح.' },
  { k: '5', n: 5, name: 'Roof and parapet', ar: 'السطح والدروة', short: 'Roof', shortAr: 'السطح', pkgs: ['RF'], lv: 12.3,
    note: 'The roof slab, the parapet and the lift walls above the roof.', noteAr: 'بلاطة السطح، والدروة، وجدران المصعد فوق السطح.' },
  { k: 'H', name: 'Handover', ar: 'التسليم', short: 'Handover', shortAr: 'التسليم',
    note: 'As-built drawings, test records, snagging, final clean, demobilisation and taking over.',
    noteAr: 'المخططات النهائية، وتقارير الاختبارات، ومعالجة الملاحظات، والتنظيف النهائي، وإخلاء الموقع، والاستلام.' },
];
MS.forEach((m, i) => { m.i = i; m.model = !!m.pkgs; m.c = m.n ? `--m${m.n}` : '--m0'; });
const MSK = Object.fromEntries(MS.map(m => [m.k, m]));
const STRUCT = MS.filter(m => m.model);
const msName = m => L(m.name, m.ar), msShort = m => L(m.short, m.shortAr), msNote = m => L(m.note, m.noteAr);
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
};
for (const [k, w] of Object.entries(WORK)) { w.key = k; w.pkg = k.split('/')[0]; w.els = []; w.ms = MS_OF_PKG[w.pkg]; }
// as the team 5D v13 (8 Dec 2026): the 180 mm slab at +2.45 belongs with the beams between L00 and L01, two stair landing
// beams belong with their stairs, and the L02 planter membranes are a finish outside the structural programme
const REGROUP = { 5019836: 'GF/UB', 5148990: 'GF/STR', 5148998: '1ST/STR' };
// the model export files the sump pit with the water tank; the plan gives it activities of its own from revision 3 (8 Dec 2026)
const SUMP = { 'SB/WTF': 'SB/SPF', 'SB/WTW': 'SB/SPW', 'SB/WTS': 'SB/SPS' };
const groupOf = e => REGROUP[e.id] || (/SUMP PIT/i.test(e.t || '') && SUMP[e.w]) || (e.w === 'RF/WP' || (e.w === 'SB/WPPL' && e.l === 'L02') ? '2ND/WPPL' : e.w);
const PART = { // what the client reads in "Coming next"
  'SB/PCC': ['blinding', 'خرسانة النظافة'], 'SB/FND': ['raft foundation', 'اللبشة'], 'SB/BLKF': ['raft edge protection', 'حماية أطراف اللبشة'], 'SB/GB': ['grade beams', 'الميدات'],
  'SB/SWALL': ['basement walls', 'جدران القبو'], 'SB/BLKW': ['wall protection', 'حماية الجدران'], 'SB/SOG': ['slab on grade', 'البلاطة الأرضية'], 'SB/RAMP': ['ramp', 'المنحدر'],
  'SB/WTF': ['water tank base', 'قاعدة خزان المياه'], 'SB/WTW': ['water tank walls', 'جدران خزان المياه'], 'SB/WTS': ['water tank slab', 'بلاطة خزان المياه'], 'SB/MH': ['manhole', 'غرفة التفتيش'],
  'SB/WP': ['waterproofing', 'العزل المائي'], 'SB/WPPL': ['manhole and planter waterproofing', 'عزل غرفة التفتيش وأحواض الزراعة'],
  'SB/SPF': ['sump pit', 'حفرة تجميع المياه'], 'SB/SPW': ['sump pit', 'حفرة تجميع المياه'], 'SB/SPS': ['sump pit cover slab', 'غطاء حفرة تجميع المياه'],
  COL: ['columns and walls', 'الأعمدة والجدران'], BEAM: ['beams', 'الكمرات'], UB: ['beams', 'الكمرات'], SLAB: ['slabs', 'البلاطات'], HRD: ['hordi slab', 'بلاطة الهوردي'],
  BLK: ['hordi blocks', 'بلوك الهوردي'], STR: ['stairs', 'الدرج'], PAR: ['parapet', 'الدروة'], RBM: ['ramp beams', 'كمرات المنحدر'], WALL: ['walls and lift core', 'الجدران وبئر المصعد'],
  RSLB: ['ramp slab', 'بلاطة المنحدر'], 'RF/COL': ['lift walls', 'جدران المصعد'], 'GF/UB': ['intermediate beams and slab', 'الكمرات والبلاطة الوسطية'],
};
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
  if (w) { const p = PART[w.key] || PART[w.key.split('/')[1]]; if (p) return L(p[0], p[1]); }
  const n = a.name;
  if (/excavat/i.test(n)) return L('excavation', 'الحفر');
  if (/termite/i.test(n)) return L('termite treatment', 'المعالجة ضد النمل الأبيض');
  if (/backfill/i.test(n)) return L('backfilling', 'الردم');
  if (/epoxy/i.test(n)) return L('water tank coating', 'دهان خزان المياه');
  if (/waterproof|membrane/i.test(n)) return L('waterproofing', 'العزل المائي');
  const h = HND_WORDS.find(([re]) => re.test(n)); if (h) return L(h[1], h[2]);
  return n.toLowerCase();
}
const LEVELS = { B00: ['Basement', 'القبو'], 'STREET LEVEL': ['Street level', 'منسوب الشارع'], L00: ['Ground floor', 'الدور الأرضي'], L01: ['First floor', 'الدور الأول'], L02: ['Second floor', 'الدور الثاني'], TRL: ['Roof', 'السطح'] };
function elName(e) {
  const t = String(e.t || ''), c = e.c, dim = (/(\d{2,4})\s*X\s*(\d{2,4})/i.exec(t) || []).slice(1), mm = (/(\d{2,4})\s*mm/i.exec(t) || [])[1];
  const size = dim.length ? ` ${dim[0]} × ${dim[1]}` : mm ? ` ${mm} mm` : '';
  if (c === 'Structural Columns') return L(`Column${size}`, `عمود${size}`);
  if (c === 'Structural Framing') { if (/_RB/.test(t)) return L(`Hordi rib${size}`, `عصب هوردي${size}`); if (/_HB/.test(t)) return L(`Hidden beam${size}`, `كمرة مخفية${size}`); return L(`Beam${size}`, `كمرة${size}`); }
  if (c === 'Floors') { if (/SIPOREX/i.test(t)) return L(`Hordi blocks${size}`, `بلوك هوردي${size}`); if (/HORDI/i.test(t)) return L(`Hordi slab${size}`, `بلاطة هوردي${size}`); if (/RAMP/i.test(t)) return L(`Ramp slab${size}`, `بلاطة منحدر${size}`); return L(`Slab${size}`, `بلاطة${size}`); }
  if (c === 'Walls') { if (/LIFT/i.test(t)) return L(`Lift wall${size}`, `جدار مصعد${size}`); if (/UPSTAND/i.test(t)) return L(`Upstand wall${size}`, `جدار قائم${size}`); if (/BLOCK/i.test(t)) return L('Protection blockwork', 'بلوك حماية'); if (/LEAN/i.test(t)) return L('Lean concrete protection', 'حماية بالخرسانة العادية'); if (/SUB STRUCTURE|SUMP/i.test(t)) return L(`Basement wall${size}`, `جدار قبو${size}`); return L(`Wall${size}`, `جدار${size}`); }
  if (c === 'Structural Foundations') { if (/RAFT/i.test(t)) return L(`Raft foundation${size}`, `لبشة${size}`); return L('Blinding (lean concrete)', 'خرسانة النظافة'); }
  if (c === 'Stairs') return L('Stair', 'درج');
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
    acts.push({ id: r.id, name: String(r.name || '').replace(/\s+/g, ' ').trim(), ms, cost: +r.cost || 0, act, s, f, tS, tF, stage: struct ? stageOf(r.name) : 'other', struct });
  }
  const byId = new Map(acts.map(a => [a.id, a]));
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
  D = { meta, dd, acts, byId, total, start, finish, tFinish, bl, T0: start - 4 * DAY, T1: Math.max(finish, tFinish, bl ?? 0) + 6 * DAY, prev: null };
  if (prevP?.activities) D.prev = { dd: parseActDate(prevP.meta?.dataDate) ?? parseIso(prevP.meta?.dataDateISO), act: new Map(prevP.activities.map(r => [r.id, clamp(+r.act || 0, 0, 100)])) };
  D.del = sum(acts, a => a.cost * a.act / 100);
  D.plan = sum(acts, a => a.cost * planAt(a, dd) / 100);
  D.structFinish = Math.max(...acts.filter(a => a.struct).map(a => a.f));
  D.weeks = [0, 1, 2].map(k => ({ from: dd + DAY + k * 7 * DAY, to: dd + DAY + k * 7 * DAY + 6 * DAY }));
  const wEnd = D.weeks[2].to + DAY;
  for (const m of MS) {
    const list = acts.filter(a => a.ms === m.k);
    m.acts = list; m.cost = sum(list, a => a.cost); m.del = sum(list, a => a.cost * a.act / 100); m.pct = m.cost ? 100 * m.del / m.cost : 0;
    m.s = Math.min(...list.map(a => a.s)); m.f = Math.max(...list.map(a => a.f)); m.tF = Math.max(...list.map(a => a.tF));
    m.st = m.pct >= 99.95 ? 'done' : m.pct > 0.05 ? 'prog' : m.s < wEnd ? 'next' : 'later';
    // its concrete: the day of the last pour (and that day in the programme as issued), and whether the milestone
    // ends on the removal of formwork
    const cast = list.filter(a => a.stage === 'cast');
    m.pour = cast.length ? Math.max(...cast.map(a => a.f)) : null; m.tPour = cast.length ? Math.max(...cast.map(a => a.tF)) : null;
    m.poured = cast.length > 0 && cast.every(a => a.act >= 100);
    m.endsOnStrip = list.length > 0 && list.filter(a => a.f === m.f).some(a => a.stage === 'strip');
  }
  const casts = acts.filter(a => a.stage === 'cast');
  D.castStart = Math.min(...casts.map(a => a.s)); D.castEnd = Math.max(...casts.map(a => a.f)) + DAY;
  D.casts = casts; D.lastPour = Math.max(...casts.map(a => a.f));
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
const planSum = (list, t) => sum(list, a => a.cost * planAt(a, t) / 100);

/* ---------- model ---------- */
let M = null;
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
async function loadModel(onp) {
  const mj = await fetchJsonProgress(FILES.model, MODEL_BYTES, onp);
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
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  for (let i = 0; i < H.vertexCount; i++) { pos[3 * i] -= cx; pos[3 * i + 2] -= cz; }
  const gidx = new Uint32Array(H.indexCount);
  const els = mj.elements;
  els.forEach((e, n) => {
    for (let j = 0; j < e.in; j++) gidx[e.io + j] = e.vo + li[e.io + j];
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (let v = e.vo; v < e.vo + e.vn; v++) for (let k = 0; k < 3; k++) { const c = pos[3 * v + k]; if (c < a[k]) a[k] = c; if (c > b[k]) b[k] = c; }
    e.min = a; e.max = b; e.n = n; e.w = groupOf(e);
    const w = WORK[e.w]; e.ms = w ? w.ms : null; e.hide = !w || !!w.hide || /WATER ?PROOF|MEMBRANE/i.test(e.t || '');
    if (w && !e.hide) w.els.push(n);
  });
  return { info: mj.info, pos, gidx, els, box: { minX: minX - cx, maxX: maxX - cx, minY, maxY, minZ: minZ - cz, maxZ: maxZ - cz } };
}
const linked = w => w.acts.map(id => D.byId.get(id)).filter(Boolean);
/* Inside each work item an activity at p% has reached the first p% of its elements (by volume) along the building's
   long side, so a part-done floor shows part of its elements done (as in the team 5D). */
function prepSweep() {
  const b = M.box, alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const o = w.els.map((n, j) => { const e = M.els[n], x = (e.min[0] + e.max[0]) / 2, z = (e.min[2] + e.max[2]) / 2; return { j, u: Math.round((alongX ? x : z) / 0.6), v: alongX ? z : x, m: Math.max(0, +e.v || 0) }; })
      .sort((p, q) => p.u - q.u || p.v - q.v);
    const byVol = o.every(x => x.m > 0), tot = byVol ? sum(o, x => x.m) : o.length;
    let acc = 0; w.band = new Array(w.els.length);
    for (const x of o) { const m = byVol ? x.m : 1; w.band[x.j] = [acc / tot, (acc + m) / tot]; acc += m; }
    w.pos = new Map(w.els.map((n, j) => [n, j]));
  }
}
function elemStates(w, valueOf) {
  const acts = linked(w); if (!acts.length) return null;
  const vals = acts.map(a => ({ a, p: clamp(valueOf(a), 0, 100) / 100 }));
  const def = vals.filter(v => DEFINING.includes(v.a.stage)), set = def.length ? def : vals;
  return w.els.map((n, j) => {
    const [b0, b1] = w.band?.[j] || [0, 1];
    const reach = p => (p >= 0.995 || p >= b1 - 1e-9 ? 2 : p > b0 + 1e-9 ? 1 : 0);
    if (set.every(v => reach(v.p) === 2)) return { s: 'built' };
    let cur = null;
    for (const v of vals) { const r = reach(v.p); if (r && (!cur || STAGE[v.a.stage].o > STAGE[cur.a.stage].o)) cur = { a: v.a }; }
    return cur ? { s: 'prog', stage: cur.a.stage } : { s: 'none' };
  });
}
function statesAt(t) { // per element: built, prog (under way), next (starts within 3 weeks), later; null when not shown
  const out = new Array(M.els.length).fill(null);
  const now = a => valueAt(a, t), soon = a => valueAt(a, t + 21 * DAY);
  for (const w of Object.values(WORK)) {
    if (!w.els.length) continue;
    const st = elemStates(w, now), nx = elemStates(w, soon);
    w.els.forEach((n, j) => {
      const s = st ? st[j].s : 'none';
      out[n] = s === 'built' ? 'built' : s === 'prog' ? 'prog' : nx && nx[j].s !== 'none' ? 'next' : 'later';
    });
  }
  return out;
}
function elemWhen(n) { // the day an element starts and the day it is built, from the programme (searched day by day)
  const e = M.els[n], w = WORK[e.w], j = w.pos.get(n);
  const at = t => { const s = elemStates(w, a => valueAt(a, t)); return s ? s[j].s : 'none'; };
  const find = ok => { let lo = D.T0, hi = D.T1 + 60 * DAY; if (!ok(hi)) return null; while (hi - lo > DAY) { const mid = lo + Math.floor((hi - lo) / 2 / DAY) * DAY; if (ok(mid)) hi = mid; else lo = mid; } return hi; };
  return { start: find(t => at(t) !== 'none'), built: find(t => at(t) === 'built') };
}

/* ---------- state ---------- */
const S = { t: null, focus: null, open: null, col: 'progress', hl: null, hlLabel: '', hlKey: null, sel: -1, live: true, playing: false, playTo: null, states: null, present: -1, propsOn: 0 };
let three = null, site = null, PHOTOS = [];

/* ---------- three.js scene ---------- */
const css = (() => { let probe = null; return v => { if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }; })();
const colorCache = new Map();
function col3(v) { if (!colorCache.has(v)) { const c = new THREE.Color(); c.setStyle(v, THREE.SRGBColorSpace); colorCache.set(v, c); } return colorCache.get(v); }
const msCol = k => col3(css(`--m${k}`));
const KEY = { built: () => col3('#c9c4b9'), prog: () => col3('#e9a23b'), next: () => col3('#2f6fdc'), ghost: () => col3(three?.dark ? '#7d8790' : '#9aa1a8') };
function skyTexture(dark) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  if (dark) { g.addColorStop(0, '#090c10'); g.addColorStop(0.55, '#161b21'); g.addColorStop(1, '#262b30'); }
  else { g.addColorStop(0, '#a9c6e3'); g.addColorStop(0.55, '#dbe7f0'); g.addColorStop(1, '#f1eee6'); }
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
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
  // the structure: one set of vertices, four meshes (solid, coming next, context, later)
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.BufferAttribute(M.pos, 3));
  base.setIndex(new THREE.BufferAttribute(M.gidx, 1)); base.computeVertexNormals();
  const colors = new Float32Array(M.pos.length), colAttr = new THREE.BufferAttribute(colors, 3); colAttr.setUsage(THREE.DynamicDrawUsage);
  const layer = (mat, cast, order) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', base.getAttribute('position')); g.setAttribute('normal', base.getAttribute('normal')); g.setAttribute('color', colAttr);
    const ix = new THREE.BufferAttribute(new Uint32Array(M.gidx.length), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order;
    if (shadows) { m.castShadow = cast; m.receiveShadow = cast; }
    scene.add(m);
    const o = { m, g, ix, owner: new Int32Array(M.gidx.length / 3), n: 0 }; m.userData.layer = o; return o;
  };
  const po = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, vertexColors: true, flatShading: true };
  const solid = layer(new THREE.MeshLambertMaterial(po), true, 0);
  const next = layer(new THREE.MeshLambertMaterial({ ...po, transparent: true, opacity: 0.55, depthWrite: false }), false, 2);
  const ctx = layer(new THREE.MeshLambertMaterial({ ...po, transparent: true, opacity: 0.3, depthWrite: false }), false, 3);
  const ghost = layer(new THREE.MeshLambertMaterial({ ...po, transparent: true, opacity: 0.1, depthWrite: false }), false, 4);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.36 });
  const edgeGhostMat = new THREE.LineBasicMaterial({ color: 0x1b1d1f, transparent: true, opacity: 0.08, depthWrite: false });
  const selGeo = new THREE.BufferGeometry(); selGeo.setAttribute('position', base.getAttribute('position')); selGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
  const selMesh = new THREE.Mesh(selGeo, new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.42, depthTest: false })); selMesh.renderOrder = 10; scene.add(selMesh);
  const pitBox = basementBox();
  site = createSite({ box: M.box, pit: pitBox, groundY: GROUND, shadows });
  scene.add(site.group);
  three = { renderer, scene, camera, controls, hemi, sun, colors, colAttr, solid, next, ctx, ghost, edgeMat, edgeGhostMat, selMesh, selGeo, edges: null, need: true, shadows, coarse, pitBox };
  controls.addEventListener('change', () => { three.need = true; });
  applyTheme3D();
  const ro = new ResizeObserver(resize); ro.observe($('#stage')); ro.observe($('#tl')); resize();
  fitView(false);
  let last = performance.now();
  three.lastTick = last; three.onScreen = true;
  new IntersectionObserver(es => { three.onScreen = es[es.length - 1].isIntersecting; if (three.onScreen) three.need = true; }).observe(canvas);
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (S.playing) stepPlay(dt);
    controls.update();
    const shown = three.onScreen && !document.hidden, moving = S.live && shown && !RM.matches;
    if (moving && now - three.lastTick >= 33) { site.tick(Math.min(0.1, (now - three.lastTick) / 1000)); three.lastTick = now; three.need = true; }
    if (!moving) three.lastTick = now;
    if (three.need && shown) { three.need = false; renderer.render(scene, camera); placePins(); }
  };
  requestAnimationFrame(loop);
  setupPicking(canvas);
  setTimeout(buildEdges, 60);
}
const RM = matchMedia('(prefers-reduced-motion: reduce)'), reducedMotion = () => RM.matches;
async function buildEdges() {
  const edgePos = [], edgeRange = new Array(M.els.length);
  let ev = 0, t = performance.now();
  for (const e of M.els) {
    if (e.hide) continue;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(M.pos.subarray(e.vo * 3, (e.vo + e.vn) * 3), 3));
    const local = new Uint32Array(e.in); for (let j = 0; j < e.in; j++) local[j] = M.gidx[e.io + j] - e.vo;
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
  const edges = new THREE.LineSegments(eGeo, [three.edgeMat, three.edgeGhostMat]); edges.frustumCulled = false; edges.raycast = () => {};
  three.scene.add(edges);
  Object.assign(three, { edges, eGeo, eIdx, edgeRange });
  paint();
}
function applyTheme3D() {
  if (!three) return;
  const dark = THEME === 'dark';
  three.dark = dark;
  three.scene.background = skyTexture(dark);
  three.scene.fog = new THREE.Fog(dark ? 0x262b30 : 0xf1eee6, 110, 330);
  three.hemi.intensity = dark ? 1.65 : 2.0; three.sun.intensity = dark ? 1.35 : 1.65;
  three.selMesh.material.color.set(dark ? 0xffffff : 0x111316);
  colorCache.clear();
  paint();
}
function resize() {
  if (!three) return;
  const stage = $('#stage'), { renderer, camera } = three, w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return; // hidden (printing)
  renderer.setSize(w, h, false);
  const tl = $('#tl'), bar = tl.offsetHeight + 14;
  stage.style.setProperty('--tlh', bar + 'px');
  const fh = h - bar > h * 0.45 ? h - bar : h;
  if (fh < h) { camera.aspect = w / Math.max(1, fh); camera.setViewOffset(w, fh, 0, 0, w, h); }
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
  const target = new THREE.Vector3(-1.5, 4.5, 0);
  moveCamera(target.clone().add(viewDir().multiplyScalar(84 * narrow)), target, animate);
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
  const st = S.states = statesAt(S.t);
  const fm = S.focus && MSK[S.focus].model ? MSK[S.focus] : null;
  const hue = S.col === 'milestone';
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
    } else {
      if (s === 'built') { c = KEY.built(); li = 0; }
      else if (s === 'prog') { c = KEY.prog(); li = 0; }
      else if (s === 'next') { c = KEY.next(); li = 1; }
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
    return { minX: g.minX + sx, maxX: g.maxX - sx, minZ: g.minZ + sz, maxZ: g.maxZ - sz, y: g.y };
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
    pour: D.casts.some(a => t >= a.s && t < a.f + DAY),
    areas, travelY: top,
    craneTarget: big ? { x: (big.minX + big.maxX) / 2, y: big.y, z: (big.minZ + big.maxZ) / 2 } : null,
  };
}
function updateSite() { if (site && D) { site.update(siteState(S.t)); three.need = true; } }

/* ---------- slab formwork on the model ---------- */
// A suspended slab keeps its formwork from the programme's carpentry activity to its removal activity. The props are
// placed from the model: on a grid under the slab, each one down to the floor below. Illustrative, like the site.
const PROP_STEP = 1.5;
let PROPS = [];
function buildProps() {
  const P = M.pos, I = M.gidx, faces = new Map();
  const facesOf = e => { // an element's faces that look up and down, as triangles
    let f = faces.get(e.n); if (f) return f;
    const up = [], dn = [];
    for (let j = e.io; j < e.io + e.in; j += 3) {
      const a = I[j] * 3, b = I[j + 1] * 3, c = I[j + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny === 0 || Math.abs(ny) < 0.5 * Math.hypot(nx, ny, nz)) continue;
      (ny > 0 ? up : dn).push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
    }
    f = { up, dn }; faces.set(e.n, f); return f;
  };
  const faceY = (e, x, z, list, lowest, cap = Infinity) => { // the height of a face over the point (x, z): the lowest, or the highest one not above cap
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
  };
  const deckEls = keys => keys.flatMap(k => (WORK[k]?.els || []).map(n => M.els[n])).filter(e => e.c === 'Floors' || e.c === 'Structural Framing');
  // one deck of formwork per floor (its slabs, its hordi slab with the blocks, and its beams), and one each for the
  // slab between L00 and L01 and for the ramp slab; the props follow the slab's formwork activities
  const decks = [...['GF', '1ST', '2ND', 'RF'].map(p => [`${p}/SLAB`, `${p}/HRD`, `${p}/BLK`, `${p}/BEAM`]), ['GF/UB'], ['B1/RSLB']];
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
  PROPS = out; site.setProps(out);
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
  const stage = $('#stage'), W = stage.clientWidth, H = stage.clientHeight, cam = three.camera, b = M.box;
  const proj = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z]; };
  const corners = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]].map(([x, z]) => ({ x, z, p: proj(x, 4, z) }));
  const right = corners.reduce((p, q) => (q.p[0] > p.p[0] ? q : p)), left = corners.reduce((p, q) => (q.p[0] < p.p[0] ? q : p));
  const useLeft = left.p[0] > 190 && (W - right.p[0] < 190 || (AR() && S.present >= 0 && W > 900)); // in an Arabic presentation the card sits on the right
  const cn = useLeft ? left : right;
  if (!box.children.length) {
    box.innerHTML = STRUCT.map(m => `<button type="button" class="pin" data-ms="${m.k}" style="--c:var(${m.c})">${badge(m)}<span class="plb"><b></b><span></span></span></button>`).join('');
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

/* ---------- picking and the element card ---------- */
function setupPicking(canvas) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 6) return;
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
  const word = { built: L('Built', 'تم التنفيذ'), prog: L('Under construction', 'قيد الإنشاء'), next: L('Coming in the next 3 weeks', 'خلال الأسابيع الثلاثة القادمة'), later: L('Planned', 'مخطط') }[s];
  const sw = { built: '#c9c4b9', prog: '#e9a23b', next: '#2f6fdc', later: 'transparent' }[s];
  const when = s === 'built' ? (w.built ? L(`on ${fmtD(w.built - DAY, true)}`, `في ${fmtD(w.built - DAY, true)}`) : '')
    : s === 'prog' ? (w.built ? L(`to finish by ${fmtD(w.built, true)}`, `ينتهي بحلول ${fmtD(w.built, true)}`) : '')
      : w.start ? L(`starts ${fmtD(w.start, true)}`, `يبدأ ${fmtD(w.start, true)}`) : '';
  card.innerHTML = `<button class="x" type="button" aria-label="${esc(L('Close', 'إغلاق'))}">×</button>
    <h3>${esc(elName(e))}</h3><div class="k">${esc(lv)}</div>
    <div class="st"><i style="background:${sw};box-shadow:inset 0 0 0 1px var(--edge)"></i>${esc(word)} <span class="k" style="font-weight:400">${esc(when)}</span></div>
    <div class="k" style="margin-top:8px;display:flex;gap:8px;align-items:center;--c:var(${m.c})">${badge(m)}<span>${esc(L('Part of', 'ضمن'))} <b style="color:var(--ink)">${esc(msName(m))}</b></span></div>
    <div class="row"><button class="btn" type="button" data-go="${m.k}">${esc(L('Show this milestone', 'عرض هذه المرحلة'))}</button></div>`;
  card.hidden = false;
  card.querySelector('.x').onclick = () => select(-1);
  card.querySelector('[data-go]').onclick = () => { select(-1); focusMilestone(m.k, true); };
}

/* ---------- the panel ---------- */
function renderHeader() {
  const pct = 100 * D.del / D.total, ok = D.bl == null || D.finish <= D.bl;
  $('#hDate').textContent = fmtD(D.dd, true);
  $('#hDone').innerHTML = `<i></i>${esc(pc(pct))} · ${esc(sarM(D.del))}`;
  $('#hFin').innerHTML = `<i class="${ok ? '' : 'bad'}"></i>${esc(fmtD(D.finish, true))}`;
}
function renderHero() {
  const pct = 100 * D.del / D.total, ppct = 100 * D.plan / D.total, diff = pct - ppct;
  $('#eyebrow').textContent = L(`Structural works · progress at ${fmtD(D.dd, true)}`, `الأعمال الإنشائية · الإنجاز حتى ${fmtD(D.dd, true)}`);
  $('#heroPct').textContent = pc(pct);
  $('#heroLbl').textContent = L(`of the works delivered: ${sar(D.del)} of ${sar(D.total)}`, `من الأعمال منجزة: ${sar(D.del)} من ${sar(D.total)}`);
  $('#heroBar i').style.width = `${clamp(pct, 0, 100)}%`; $('#heroBar u').style.insetInlineStart = `${clamp(ppct, 0, 100)}%`;
  $('#heroBar').title = L(`Delivered ${pc(pct)}; the programme had ${pc(ppct)} by this date`, `المنجز ${pc(pct)}؛ المخطط حتى هذا التاريخ ${pc(ppct)}`);
  const v = diff >= 1 ? ['', L('Progress ahead of programme', 'الإنجاز متقدم على البرنامج الزمني')] : diff <= -1 ? ['bad', L('Progress behind programme', 'الإنجاز متأخر عن البرنامج الزمني')] : ['even', L('Progress on programme', 'الإنجاز حسب البرنامج الزمني')];
  $('#verdict').innerHTML = `<b class="${v[0]}">${esc(v[1])}</b><span>${esc(L(`the programme had ${pc(ppct)} done by this date (the line on the bar)`, `كان المخطط ${pc(ppct)} حتى هذا التاريخ (الخط على الشريط)`))}</span>`;
  const early = D.bl != null ? Math.round((D.bl - D.finish) / DAY) : null;
  const finSub = early == null ? '' : early > 0 ? L(`${days(early)} before the original programme (${fmtD(D.bl, true)})`, `قبل البرنامج الأصلي (${fmtD(D.bl, true)}) بـ ${days(early)}`)
    : early < 0 ? L(`${days(-early)} after the original programme (${fmtD(D.bl, true)})`, `بعد البرنامج الأصلي (${fmtD(D.bl, true)}) بـ ${days(-early)}`) : L('On the original programme date', 'في موعد البرنامج الأصلي');
  let sinceTxt = '';
  // where an activity stood at the last update; one added to the programme since then is placed by its own dates
  const prevPct = a => D.prev.act.get(a.id) ?? valueAt(a, D.prev.dd);
  if (D.prev && D.prev.dd != null && D.prev.dd < D.dd) { const pd = sum(D.acts, a => a.cost * prevPct(a) / 100); if (D.del - pd >= 500) sinceTxt = L(`+${sarM(D.del - pd)} since ${fmtD(D.prev.dd)}`, `+${sarM(D.del - pd)} منذ ${fmtD(D.prev.dd)}`); }
  $('#kpis').innerHTML = [
    [L('Total value', 'القيمة الإجمالية'), sarM(D.total), L('The whole plan', 'كامل البرنامج'), ''],
    [L('Delivered', 'المنجز'), sarM(D.del), sinceTxt || pc(pct), ''],
    [L('Handover', 'التسليم'), fmtD(D.finish, true), finSub, early == null ? '' : early >= 0 ? 'good' : 'bad'],
  ].map(([k, v, s, c]) => `<div class="kpi"><span class="kl">${esc(k)}</span><b>${esc(v)}</b><span class="ks ${c}">${esc(s)}</span></div>`).join('');
  // what is new at this update: the work finished since the last one, and a revision of the programme made since then
  let news = '';
  if (D.prev && D.prev.dd != null && D.prev.dd < D.dd) {
    const done = D.acts.filter(a => a.act >= 100 && prevPct(a) < 100 && a.ms !== 'S');
    const groups = groupLines(done);
    if (groups.length) news += `<div><b>${esc(L(`Finished since ${fmtD(D.prev.dd)}`, `ما أُنجز منذ ${fmtD(D.prev.dd)}`))}</b><ul>${groups.slice(0, 4).map(g => `<li><span><b style="font-weight:500">${esc(msShort(MSK[g.ms]))}</b> · ${esc(g.part)}${g.stages ? ` <span style="color:var(--faint)">(${esc(g.stages)})</span>` : ''}</span></li>`).join('')}${groups.length > 4 ? `<li><span>${esc(L(`and ${groups.length - 4} more`, `و${groups.length - 4} أعمال أخرى`))}</span></li>` : ''}</ul></div>`;
  }
  // a revision made since the last update is news, also when it is dated after the data date (issued the next day)
  if (D.rev && D.rev.date != null && D.rev.date > (D.prev?.dd ?? D.dd - 7 * DAY))
    news += `<div><b>${esc(revLead(false))}</b><ul><li class="n"><span>${esc(revNote())}</span></li></ul></div>`;
  $('#since').innerHTML = news;
}
function groupLines(list) { // activities -> one line per milestone and part, with their stages, biggest first
  const by = new Map();
  for (const a of list) {
    const part = actPart(a), k = a.ms + '|' + part;
    if (!by.has(k)) by.set(k, { ms: a.ms, part, acts: [], cost: 0 });
    const g = by.get(k); g.acts.push(a); g.cost += a.cost;
  }
  return [...by.values()].map(g => {
    const st = [...new Set(g.acts.map(a => a.stage))].filter(s => s !== 'other' && !(s === 'wp' && /waterproof|عزل/i.test(g.part))).sort((x, y) => STAGE[x].o - STAGE[y].o);
    return { ...g, st, stages: st.map(s => L(STAGE[s].en, STAGE[s].ar)).join(L(', ', '، ')) };
  }).sort((x, y) => MSK[x.ms].i - MSK[y.ms].i || y.cost - x.cost);
}
function msWhen(m) {
  if (m.st === 'done') return m.k === 'S' ? L(`Delivered ${fmtMon(m.s)} – ${fmtMY(m.f)}`, `أُنجز ${fmtMon(m.s)} – ${fmtMY(m.f)}`) : L(`Delivered ${fmtD(m.f, true)}`, `أُنجز ${fmtD(m.f, true)}`);
  if (m.st === 'prog') return L(`Finishing ${fmtD(m.f, true)}`, `ينتهي ${fmtD(m.f, true)}`);
  if (m.k === 'H') return L(`${fmtD(m.f, true)}`, `${fmtD(m.f, true)}`);
  return fmtRange(m.s, m.f);
}
const CHIP = { done: ['Delivered', 'مُنجز'], prog: ['In progress', 'قيد التنفيذ'], next: ['Next', 'التالي'], later: ['Planned', 'مخطط'] };
const chip = m => `<span class="chip ${m.st}">${m.st === 'done' ? ICON.check.replace('<svg', '<svg style="width:9px;height:9px;fill:currentColor"') : ''}${esc(L(...CHIP[m.st]))}</span>`;
function renderMilestones() {
  $('#ms').innerHTML = MS.map(m => {
    const open = S.open === m.k, ph = photosOf(m.k);
    return `<li style="--c:var(${m.c})"><button class="mrow" type="button" data-ms="${m.k}" aria-expanded="${open}">
      ${badge(m)}<span class="nm">${esc(msName(m))}</span><span class="v">${esc(sar(m.cost))}</span>
      <span class="sub"><span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">${chip(m)}<span>${esc(msWhen(m))}</span></span><span style="display:inline-flex;gap:10px;align-items:center">${ph.length ? `<span class="cam">${ICON.cam}${ph.length}</span>` : ''}<span class="p">${esc(pc(m.pct))}</span></span></span>
      <span class="mb"><i style="width:${clamp(m.pct, 0, 100)}%"></i></span></button>${open ? msDetail(m) : ''}</li>`;
  }).join('');
  $('#msTot').innerHTML = `<span>${esc(L('Total, the whole plan', 'الإجمالي، كامل البرنامج'))}</span><span class="mono">${esc(sar(D.total))}</span>`;
  $$('#ms .mrow').forEach(b => b.addEventListener('click', () => toggleMilestone(b.dataset.ms)));
  $$('#ms [data-play]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); playMilestone(b.dataset.play); }));
  $$('#ms .photos button[data-ph]').forEach(b => b.addEventListener('click', () => openPhotos(b.dataset.k, +b.dataset.ph)));
}
function msDates(m) { // the dates a client follows: the start, the last concrete pour and the finish; a date still ahead is set against the programme
  const ahead = d => d > D.dd, rows = [];
  if (m.k === 'H') {
    rows.push([L('Last pour', 'آخر صبة'), D.lastPour], [L('Structure complete', 'اكتمال الهيكل'), D.structFinish],
      [m.st === 'done' ? L('Handed over', 'تم التسليم') : L('Handover', 'التسليم'), m.f, m.st !== 'done' && D.bl != null ? D.bl : null]);
  } else {
    rows.push([L('Start', 'البداية'), m.s]);
    if (m.model && m.pour != null) rows.push([m.poured ? L('Concrete finished', 'اكتمال الصب') : L('Last pour', 'آخر صبة'), m.pour, !m.poured && ahead(m.pour) ? m.tPour : null]);
    rows.push([m.st === 'done' ? L('Finished', 'الانتهاء') : m.endsOnStrip ? L('Formwork out', 'فك الشدات') : L('Finish', 'الانتهاء'), m.f, m.st !== 'done' && ahead(m.f) ? m.tF : null]);
  }
  const vs = (d, ref) => {
    const n = Math.round((d - ref) / DAY), tip = esc(L(`Programme: ${fmtD(ref, true)}`, `البرنامج: ${fmtD(ref, true)}`));
    return n > 0 ? `<span class="bad" title="${tip}">${esc(L(`${days(n)} later`, `بعد الموعد بـ ${days(n)}`))}</span>` : n < 0 ? `<span class="good" title="${tip}">${esc(L(`${days(-n)} earlier`, `قبل الموعد بـ ${days(-n)}`))}</span>` : `<span title="${tip}">${esc(L('on time', 'في الموعد'))}</span>`;
  };
  const any = rows.some(r => r[2] != null);
  const head = m.k === 'H' ? L('Against the original programme', 'مقارنةً بالبرنامج الأصلي') : L('Against the programme', 'مقارنةً بالبرنامج');
  const why = m.k === 'H' && D.rev && m.st !== 'done' ? `<p class="why">${esc(revLead(true))}: ${esc(revNote())}</p>` : '';
  return `<table class="dates">${any ? `<thead><tr><th scope="col" colspan="3">${esc(head)}</th></tr></thead>` : ''}<tbody>${rows.map(([k, d, ref]) => `<tr><th scope="row">${esc(k)}</th><td class="d">${esc(fmtD(d, true))}</td><td class="v">${ref != null ? vs(d, ref) : ''}</td></tr>`).join('')}</tbody></table>${why}`;
}
function msDetail(m) {
  const ph = photosOf(m.k);
  const facts = [[L('Value', 'القيمة'), sar(m.cost)], [L('Delivered', 'المنجز'), sar(m.del)], [L('Complete', 'نسبة الإنجاز'), pc(m.pct)]];
  const playable = m.model || m.k === 'S';
  return `<div class="mdet"><p>${esc(msNote(m))}</p>
    ${msDates(m)}
    <div class="facts">${facts.map(([k, v]) => `<div>${esc(k)}<b>${esc(v)}</b></div>`).join('')}</div>
    ${ph.length ? `<div><div class="eyebrow" style="margin-bottom:6px">${esc(L('Site photos', 'صور الموقع'))}</div><div class="photos">${ph.slice(0, ph.length > 6 ? 5 : 6).map((p, i) => `<button type="button" data-k="${m.k}" data-ph="${i}" style="background-image:url('${esc(p.thumb || p.file)}')" aria-label="${esc(photoCap(p))}"><span>${esc(fmtD(p.t, true))}</span></button>`).join('')}${ph.length > 6 ? `<button type="button" class="more" data-k="${m.k}" data-ph="5">+${ph.length - 5}</button>` : ''}</div></div>` : ''}
    ${playable ? `<div class="btns"><button class="btn pri" type="button" data-play="${m.k}">${ICON.play}${esc(L('Watch it being built', 'شاهد مراحل التنفيذ'))}</button></div>` : ''}</div>`;
}
const dayList = ts => { // "14, 19 Dec": days of one month share its name
  const out = []; ts.forEach((t, i) => { const nx = ts[i + 1]; out.push(nx != null && new Date(nx).getUTCMonth() === new Date(t).getUTCMonth() && !AR() ? String(new Date(t).getUTCDate()) : fmtD(t)); });
  return out.join(L(', ', '، '));
};
function nextLines() { // the next three weeks: one line per milestone and week, with its parts (biggest first), stages and pour days
  return D.weeks.map((wk, i) => {
    const acts = D.acts.filter(a => a.act < 100 && a.ms !== 'S' && Math.max(a.s, D.dd) <= wk.to + DAY - 1 && a.f + DAY > wk.from && (i === 0 || Math.max(a.s, D.dd) >= wk.from));
    const by = new Map();
    for (const g of groupLines(acts)) { if (!by.has(g.ms)) by.set(g.ms, []); by.get(g.ms).push(g); }
    const lines = [...by].map(([ms, items]) => {
      const all = items.flatMap(g => g.acts);
      const pours = [...new Set(all.filter(a => a.stage === 'cast' && a.f >= wk.from && a.f <= wk.to).map(a => a.f))].sort((x, y) => x - y);
      const st = [...new Set(items.flatMap(g => g.st))].sort((x, y) => STAGE[x].o - STAGE[y].o);
      return { ms, items, acts: all, parts: items.map(g => g.part), stages: st.map(s => L(STAGE[s].en, STAGE[s].ar)).join(L(', ', '، ')),
        pours, wk, key: `${i}|${ms}` };
    });
    return { ...wk, i, lines };
  });
}
function elsOf(acts) { // the model elements of these activities (asked when needed: the list is drawn before the model has loaded)
  const els = new Set(); for (const a of acts) for (const w of itemsOfAct(a.id)) for (const n of w.els) els.add(n);
  return els;
}
function partsHtml(parts, n = 3) { // "a, b, c +2 more": the biggest parts, then how many others
  const sep = L(', ', '، ');
  if (parts.length <= n + 1) return esc(parts.join(sep));
  return `${esc(parts.slice(0, n).join(sep))} <span class="more">${esc(L(`+${parts.length - n} more`, `و${parts.length - n} أعمال أخرى`))}</span>`;
}
function renderNext() {
  const W = nextLines();
  $('#nextWin').textContent = fmtRange(D.weeks[0].from, D.weeks[2].to, false);
  const box = $('#next');
  if (!W.some(w => w.lines.length)) { box.innerHTML = `<p class="empty">${esc(L('Nothing planned in the next three weeks.', 'لا أعمال مخططة في الأسابيع الثلاثة القادمة.'))}</p>`; return; }
  box.innerHTML = W.map(w => `<div class="wk">${esc(L(`Week ${w.i + 1}`, `الأسبوع ${w.i + 1}`))} <small>${esc(fmtRange(w.from, w.to, false))}</small></div>
    <ul class="nx">${w.lines.length ? w.lines.map(g => `<li><button type="button" data-nx="${esc(g.key)}" aria-pressed="${S.hlKey === g.key}" style="--c:var(${MSK[g.ms].c})">
      <span class="sw"></span><span class="t">${esc(msShort(MSK[g.ms]))}</span>${g.pours.length ? `<span class="pour">${esc(L(`Pour ${dayList(g.pours)}`, `صب ${dayList(g.pours)}`))}</span>` : '<span></span>'}
      <span class="m">${partsHtml(g.parts)}</span>${g.stages ? `<span class="m s">${esc(g.stages)}</span>` : ''}</button></li>`).join('') : `<li class="empty" style="padding:6px 8px">${esc(L('No new work this week', 'لا أعمال جديدة هذا الأسبوع'))}</li>`}</ul>`).join('');
  const all = W.flatMap(w => w.lines);
  $$('#next [data-nx]').forEach(b => b.addEventListener('click', () => { const g = all.find(x => x.key === b.dataset.nx); if (g) highlight(g); }));
}
function highlight(g) {
  const els = elsOf(g.acts);
  if (S.hlKey === g.key || !els.size) { clearHighlight(); return; }
  stopPresentIfAny(); S.focus = null; S.hl = els; S.hlKey = g.key; S.hlLabel = `${msShort(MSK[g.ms])} · ${fmtRange(g.wk.from, g.wk.to, false)}`; S.t = D.dd;
  paint(); updateTimeline(); renderStamp(); renderNextPressed();
  const [a, b] = boxOf([...els]); flyToBox(a, b);
}
function clearHighlight() { S.hl = null; S.hlKey = null; S.hlLabel = ''; paint(); renderStamp(); renderNextPressed(); }
const renderNextPressed = () => $$('#next [data-nx]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nx === S.hlKey)));
function renderCurve() {
  const box = $('#curve'), W = 360, H = 176, pl = 44, pr = 12, pt = 14, pb = 22;
  const t0 = D.T0, t1 = D.T1, x = t => pl + (t - t0) / (t1 - t0) * (W - pl - pr), y = v => pt + (1 - v / D.total) * (H - pt - pb);
  const pts = []; for (let t = t0; t < t1; t += 7 * DAY) pts.push(t); pts.push(t1);
  if (!pts.includes(D.dd)) { pts.push(D.dd); pts.sort((a, b) => a - b); }
  const act = pts.filter(t => t <= D.dd), fc = pts.filter(t => t >= D.dd);
  const val = t => valueSum(D.acts, t), pln = t => planSum(D.acts, t);
  const path = (list, f) => list.map((t, i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(f(t)).toFixed(1)}`).join('');
  const grid = [0, 0.5e6, 1e6, 1.5e6, 2e6].filter(v => v <= D.total * 1.02);
  const months = []; { const d = new Date(t0); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); for (let t = d.getTime(); t < t1; ) { months.push(t); const n = new Date(t); n.setUTCMonth(n.getUTCMonth() + 1); t = n.getTime(); } }
  const vd = val(D.dd);
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(L('Value delivered over time', 'قيمة الأعمال المنجزة عبر الزمن'))}">
    ${grid.map(v => `<line class="gl${v ? '' : ' base'}" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="yl" x="${pl - 6}" y="${y(v) + 3.5}">${v ? (v / 1e6).toFixed(1) + 'M' : '0'}</text>`).join('')}
    ${months.map((t, i) => (i % (months.length > 7 ? 2 : 1) ? '' : `<text class="xl" x="${x(t)}" y="${H - 6}" text-anchor="middle">${esc(fmtMon(t))}</text>`)).join('')}
    <path class="area" d="${path(act, val)}L${x(D.dd)},${y(0)}L${x(act[0])},${y(0)}Z"/>
    <path class="pl" d="${path(pts, pln)}"/>
    <path class="fc" d="${path(fc, val)}"/>
    <path class="al" d="${path(act, val)}"/>
    <line class="dd" x1="${x(D.dd)}" x2="${x(D.dd)}" y1="${pt - 4}" y2="${y(0)}"/>
    <circle class="dot pl" cx="${x(D.dd)}" cy="${y(pln(D.dd))}" r="4"/>
    <circle class="dot" cx="${x(D.dd)}" cy="${y(vd)}" r="4.5"/>
    <text class="lab" x="${x(D.dd) - 8}" y="${y(vd) - 9}" text-anchor="end">${esc(sarM(vd))}</text>
    <text class="lab mute" x="${W - pr}" y="${y(D.total) - 6}" text-anchor="end">${esc(sarM(D.total))}</text>
    <line class="hx" x1="0" x2="0" y1="${pt}" y2="${y(0)}" visibility="hidden"/>
    <rect class="hit" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}"/></svg><div class="tip" hidden></div>`;
  const svg = box.querySelector('svg'), hx = svg.querySelector('.hx'), tip = box.querySelector('.tip');
  const move = e => {
    const r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * W;
    const t = clamp(Math.round((t0 + (sx - pl) / (W - pl - pr) * (t1 - t0)) / DAY) * DAY, t0, t1);
    hx.setAttribute('x1', x(t)); hx.setAttribute('x2', x(t)); hx.setAttribute('visibility', 'visible');
    const a = val(t), p = pln(t);
    tip.innerHTML = `<b>${esc(fmtD(t, true))}</b><span><i></i>${esc(t <= D.dd ? L('Delivered', 'المنجز') : L('Forecast', 'المتوقع'))}<span class="mono">${esc(sarM(a))}</span></span><span><i class="pl"></i>${esc(L('Programme', 'البرنامج الزمني'))}<span class="mono">${esc(sarM(p))}</span></span>`;
    tip.hidden = false;
    const px = x(t) / W * r.width, w = tip.offsetWidth;
    tip.style.left = `${clamp(px + 12, 0, r.width - w)}px`; tip.style.top = '0px';
    if (px + 12 + w > r.width) tip.style.left = `${Math.max(0, px - w - 12)}px`;
  };
  svg.querySelector('.hit').addEventListener('pointermove', move);
  svg.querySelector('.hit').addEventListener('pointerleave', () => { hx.setAttribute('visibility', 'hidden'); tip.hidden = true; });
}
function renderFoot() {
  const url = location.origin + location.pathname;
  $('#foot').textContent = L(
    `Figures from the project programme, progress update of ${fmtD(D.dd, true)}. Each part's value is its total in the programme; the 3D shows the progress from the same programme. The site set-up, formwork, machines and people on the model are illustrative.`,
    `الأرقام من البرنامج الزمني للمشروع، تحديث الإنجاز بتاريخ ${fmtD(D.dd, true)}. قيمة كل مرحلة هي إجماليها في البرنامج، والنموذج ثلاثي الأبعاد يعرض الإنجاز من البرنامج نفسه. تجهيزات الموقع والشدات والمعدات والعمال على النموذج للتوضيح فقط.`);
  $('#foot').insertAdjacentHTML('beforeend', `<span class="purl">${esc(L('Live page', 'الصفحة المباشرة'))}: <span dir="ltr">${esc(url)}</span></span>`);
}
function preparePrint() { // the printed page gets a still of the model (a WebGL canvas does not print) and the key under it
  if (!three || !M) return;
  const { renderer, camera, scene } = three, pc = $('#pc'), src = renderer.domElement;
  renderer.setSize(1500, 640, false); camera.clearViewOffset(); camera.aspect = 1500 / 640; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  pc.width = src.width; pc.height = src.height; pc.getContext('2d').drawImage(src, 0, 0);
  three.need = true; resize();
  const st = $('#stamp');
  const s2 = st.querySelector('.s2')?.textContent;
  $('#pcap').innerHTML = `<b>${esc(st.querySelector('b')?.textContent)}</b>${s2 ? `<span>${esc(s2)}</span>` : ''}<span>${esc(st.querySelector('.ey')?.textContent)}</span><span class="k">${st.querySelector('.k')?.innerHTML || ''}</span>`;
}
function renderStamp() {
  const st = $('#stamp'); if (!D) return;
  const t = S.t ?? D.dd, fm = S.focus ? MSK[S.focus] : null;
  const ey = t === D.dd ? L(`Progress at ${fmtD(t, true)}`, `الإنجاز حتى ${fmtD(t, true)}`) : t < D.dd ? L(`On site · ${fmtD(t, true)}`, `في الموقع · ${fmtD(t, true)}`) : L(`Planned for ${fmtD(t, true)}`, `المخطط في ${fmtD(t, true)}`);
  let title, sub = '';
  if (S.hl) title = L(`Coming next: ${S.hlLabel}`, `القادم: ${S.hlLabel}`);
  else if (fm) { title = `${fm.n ? fm.n + '. ' : ''}${msName(fm)}`; if (fm.model && waitsOnFormwork(fm, t)) sub = L(`Concrete cast, formwork in place until ${fmtD(fm.f)}`, `اكتمل الصب، والشدات قائمة حتى ${fmtD(fm.f)}`); }
  else [title, sub] = nowText(t);
  const fw = S.propsOn ? `<span><i class="fw"></i>${esc(L('Formwork in place', 'شدات قائمة'))}</span>` : '';
  const key = S.col === 'milestone' && !S.hl
    ? STRUCT.map(m => `<span><i style="background:var(${m.c})"></i>${esc(msShort(m))}</span>`).join('') + fw + `<span><i class="ghost"></i>${esc(L('Faint: still to build', 'الباهت: لم يُنفذ بعد'))}</span>`
    : [['#c9c4b9', L('Built', 'تم التنفيذ')], ['#e9a23b', L('Under construction', 'قيد الإنشاء')], ['#2f6fdc', S.hl ? L('Highlighted', 'المحدد') : L('Next 3 weeks', 'خلال 3 أسابيع')], [null, L('Later', 'لاحقًا')]]
      .map(([c, w]) => `<span>${c ? `<i style="background:${c}"></i>` : '<i class="ghost"></i>'}${esc(w)}</span>`).join('') + fw;
  st.innerHTML = `<span class="ey">${esc(ey)}</span><b>${esc(title)}</b>${sub ? `<span class="s2">${esc(sub)}</span>` : ''}<div class="k">${key}</div>${fm || S.hl ? `<button class="x" type="button">${esc(L('Show the whole building', 'عرض المبنى كاملاً'))}</button>` : ''}`;
  const x = st.querySelector('.x'); if (x) x.onclick = () => { if (S.hl) clearHighlight(); else focusMilestone(null, true); };
}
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
  const waiting = wait.length ? L(`Formwork in place: ${names(wait)}${until}`, `بانتظار فك الشدات: ${names(wait)}${until}`) : '';
  if (work.length) return [L(`Under way: ${names(work)}`, `قيد التنفيذ: ${names(work)}`), waiting];
  if (wait.length) return [waiting, ''];
  if (t >= D.finish + DAY) return [L('Structure complete and handed over', 'اكتمل الهيكل وتم التسليم'), ''];
  if (t >= D.structFinish + DAY) return [L('Structure complete', 'اكتمل الهيكل'), ''];
  return [L('The structure so far', 'الهيكل حتى الآن'), ''];
}
function renderPanel() { renderHeader(); renderHero(); renderMilestones(); renderNext(); renderCurve(); renderFoot(); renderStamp(); }

/* ---------- milestones on the model ---------- */
function toggleMilestone(k) {
  if (S.open === k) { S.open = null; renderMilestones(); focusMilestone(null, true); return; }
  S.open = k; renderMilestones(); focusMilestone(k, false);
  const li = $(`#ms .mrow[data-ms="${k}"]`); li?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
}
function focusMilestone(k, syncList = false, keepT = false) {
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
  const tw = tr.clientWidth, dots = MS.map(m => ({ m, p: clamp((m.f - D.T0) / (D.T1 - D.T0), 0, 1) * tw }));
  if (tw > 0) spread(dots, 17, 8, tw - 8);
  for (const { m, p } of dots) html += `<span class="ms2${m.n ? '' : ' k0'}" style="left:${tw > 0 ? `${p.toFixed(1)}px` : pos(m.f)};--c:var(${m.c})" title="${esc(msName(m))}">${m.n || (m.k === 'S' ? ICON.check : ICON.flag)}</span>`;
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
  const v = valueSum(D.acts, t);
  $('#tlValL').textContent = t <= D.dd ? L('Delivered by then', 'المنجز حتى ذلك التاريخ') : L('Planned by then', 'المخطط حتى ذلك التاريخ');
  $('#tlVal').innerHTML = `${esc(sarM(v))}<small>${esc(pc(100 * v / D.total))}</small>`;
  $('#playIco').innerHTML = S.playing ? '<path d="M3 1.5h3v11H3zM8 1.5h3v11H8z"/>' : '<path d="M3 1.5l9 5.5-9 5.5z"/>';
  $('#bPlay').setAttribute('aria-label', S.playing ? L('Pause', 'إيقاف مؤقت') : L('Play', 'تشغيل'));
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
function stopPlay() { if (!S.playing) return; S.playing = false; S.playTo = null; updateTimeline(); saveHash(); }
function stepPlay(dt) {
  const end = S.playTo ?? D.T1;
  playAcc = Math.min(end, playAcc + S.playRate * dt);
  const t = Math.round(playAcc / DAY) * DAY;
  if (t !== S.t) setT(t, { keepHash: true });
  if (playAcc >= end) { S.playing = false; S.playTo = null; updateTimeline(); saveHash(); if (S.present >= 0) presentPlayDone(); }
}

/* ---------- present mode ---------- */
let STEPS = [];
function buildSteps() {
  const pct = 100 * D.del / D.total, early = D.bl != null ? Math.round((D.bl - D.finish) / DAY) : null;
  const fig = (k, v) => ({ k, v });
  const exc = D.byId.get('FUR.M.C.SB.SC.01');
  const steps = [{
    k: 'intro', c: '--accent', ey: L(`Structural works · progress at ${fmtD(D.dd, true)}`, `الأعمال الإنشائية · الإنجاز حتى ${fmtD(D.dd, true)}`),
    title: L('Al-Furaih Villa', 'فيلا الفريح'),
    text: L(`<b>${pc(pct)} of the works delivered</b>, worth ${sar(D.del)} of ${sar(D.total)}. Handover is forecast for <b>${fmtD(D.finish, true)}</b>${early > 0 ? `, ${days(early)} before the original programme` : early < 0 ? `, ${days(-early)} after the original programme (${fmtD(D.bl, true)})` : ''}.`,
      `<b>${pc(pct)} من الأعمال منجزة</b> بقيمة ${sar(D.del)} من ${sar(D.total)}. التسليم المتوقع في <b>${fmtD(D.finish, true)}</b>${early > 0 ? `، قبل البرنامج الأصلي بـ ${days(early)}` : early < 0 ? `، بعد البرنامج الأصلي (${fmtD(D.bl, true)}) بـ ${days(-early)}` : ''}.`),
    figs: [fig(L('Total value', 'القيمة الإجمالية'), sarM(D.total)), fig(L('Delivered', 'المنجز'), sarM(D.del)), fig(L('Handover', 'التسليم'), fmtD(D.finish, true))],
    t: D.dd, focus: null, view: 'all',
  }];
  for (const m of MS) {
    const s = { k: m.k, c: m.c, ey: `${m.n ? L(`Milestone ${m.n} of 5`, `المرحلة ${m.n} من 5`) : m.k === 'S' ? L('Before the structure', 'قبل الهيكل') : L('After the structure', 'بعد الهيكل')} · ${L(...CHIP[m.st])}`,
      title: msName(m), text: esc(msNote(m)), photos: photosOf(m.k),
      figs: [fig(L('Value', 'القيمة'), sar(m.cost)), fig(L('Complete', 'نسبة الإنجاز'), pc(m.pct)), fig(m.st === 'done' ? L('Finished', 'الانتهاء') : m.endsOnStrip ? L('Formwork out', 'فك الشدات') : L('Finish', 'الانتهاء'), fmtD(m.f, true))],
      t: D.dd, focus: m.model ? m.k : null };
    if (m.k === 'S') { s.t = exc ? Math.round((exc.s + (exc.f - exc.s) * 0.55) / DAY) * DAY : D.dd; s.view = 'S'; s.bare = true; s.ey = L('Before the structure · Delivered', 'قبل الهيكل · مُنجز'); }
    if (m.k === 'H') {
      s.t = D.finish + DAY; s.view = 'all';
      if (m.st !== 'done' && D.rev) s.text += ` ${esc(revNote())}`;
      if (m.st !== 'done') s.text += ` <b>${esc(L(`Last concrete pour ${fmtD(D.lastPour)}, last formwork out ${fmtD(D.structFinish)}, handover ${fmtD(m.f, true)}.`, `آخر صبة ${fmtD(D.lastPour)}، وآخر فك للشدات ${fmtD(D.structFinish)}، والتسليم ${fmtD(m.f, true)}.`))}</b>`;
    }
    if (m.model && m.pour != null && m.st !== 'done') s.figs.splice(2, 0, fig(m.poured ? L('Concrete finished', 'اكتمال الصب') : L('Last pour', 'آخر صبة'), fmtD(m.pour, true)));
    steps.push(s);
    if (m.k === '5') {
      const W = nextLines(), lines = W.flatMap(w => w.lines);
      const els = elsOf(lines.flatMap(g => g.acts));
      const pours = [...new Set(lines.flatMap(g => g.pours))].sort((a, b) => a - b);
      const per = new Map(); // milestone -> part -> value, over the three weeks
      for (const g of lines) { if (!per.has(g.ms)) per.set(g.ms, new Map()); const pm = per.get(g.ms); for (const it of g.items) pm.set(it.part, (pm.get(it.part) ?? 0) + it.cost); }
      const said = [...per].sort((a, b) => MSK[a[0]].i - MSK[b[0]].i).map(([k, pm]) => `${msShort(MSK[k])}: ${[...pm].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]).join(L(', ', '، '))}`);
      steps.push({ k: 'next', c: '--next', ey: L(`Next 3 weeks · ${fmtRange(D.weeks[0].from, D.weeks[2].to, false)}`, `الأسابيع الثلاثة القادمة · ${fmtRange(D.weeks[0].from, D.weeks[2].to, false)}`),
        title: L('Coming next', 'الأعمال القادمة'),
        text: esc(said.join('. ')) + '.' + (pours.length ? ` <b>${esc(L(`Concrete pours: ${dayList(pours)}.`, `صب الخرسانة: ${dayList(pours)}.`))}</b>` : ''),
        figs: [], t: D.dd, hl: els, hlLabel: L('next 3 weeks', 'الأسابيع الثلاثة القادمة') });
    }
  }
  steps.push({ k: 'play', c: '--accent', ey: L('From the first day to handover', 'من اليوم الأول حتى التسليم'), title: L('Watch the build', 'شاهد مراحل البناء'),
    text: L('The whole job in about half a minute: site set-up, excavation, then the structure floor by floor, as in the programme.', 'المشروع كاملاً في نصف دقيقة تقريبًا: تجهيز الموقع، ثم الحفر، ثم الهيكل دورًا بعد دور، كما في البرنامج الزمني.'),
    figs: [], t: D.T0, play: true, view: 'all' });
  return steps;
}
const presentStep = () => STEPS[S.present];
function enterPresent() {
  if (!three) return;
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
function openPhotos(k, i) { const list = photosOf(k); if (!list.length) return; LB = { list, i: clamp(i, 0, list.length - 1) }; $('#lb').hidden = false; showPhoto(); $('#lbX').focus(); }
function showPhoto() {
  const p = LB.list[LB.i];
  $('#lbImg').src = p.file; $('#lbImg').alt = photoCap(p);
  $('#lbCap').innerHTML = `${esc(photoCap(p))}<small>${esc(msName(MSK[p.milestone]))} · ${esc(fmtD(p.t, true))} · ${LB.i + 1}/${LB.list.length}</small>`;
  $('#lbPrev').hidden = $('#lbNext').hidden = LB.list.length < 2;
}
function closePhotos() { LB = null; $('#lb').hidden = true; $('#lbImg').removeAttribute('src'); }

/* ---------- link, language, theme ---------- */
function saveHash() {
  if (!D) return;
  const h = new URLSearchParams();
  if (S.focus) h.set('m', S.focus);
  if (S.t != null && S.t !== D.dd && !S.playing) h.set('t', isoOf(S.t));
  if (S.col !== 'progress') h.set('c', S.col);
  if (LANG === 'ar') h.set('lang', 'ar');
  const s = h.toString();
  history.replaceState(null, '', s ? `#${s}` : location.pathname + location.search);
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
  for (const [id, en, ar] of [['#pPrev', 'Back', 'السابق'], ['#pNext', 'Next', 'التالي'], ['#lbX', 'Close', 'إغلاق'], ['#lbPrev', 'Previous', 'السابق'], ['#lbNext', 'Next', 'التالي'], ['#tlR', 'Date', 'التاريخ']]) $(id).setAttribute('aria-label', L(en, ar));
  $('#bTheme').textContent = THEME === 'dark' ? L('Light', 'فاتح') : L('Dark', 'داكن');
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
  if (S.present >= 0) { STEPS = buildSteps(); showStep(S.present); }
  if (three) { resize(); three.need = true; }
  saveHash();
}
function setTheme(t) { THEME = t; store.set('furClient.theme', t); document.documentElement.dataset.theme = t; applyLang(); colorCache.clear(); if (three) applyTheme3D(); if (D) renderCurve(); }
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
  $('#bTheme').onclick = () => setTheme(THEME === 'dark' ? 'light' : 'dark');
  $('#bPresent').onclick = () => (S.present >= 0 ? exitPresent() : enterPresent());
  $('#bLive').onclick = () => { S.live = !S.live; renderLive(); if (three) three.need = true; };
  $$('#colSeg button').forEach(b => b.onclick = () => { S.col = b.dataset.col; $$('#colSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); paint(); renderStamp(); saveHash(); });
  $('#bReset').onclick = () => { stopPlay(); S.hl = null; S.hlKey = null; S.focus = null; S.open = null; select(-1); setT(D.dd, { force: true }); renderMilestones(); renderNextPressed(); renderStamp(); fitView(); };
  $('#bShare').onclick = async () => {
    saveHash();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: document.title, url: location.href }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(location.href); toast(L('Link copied', 'تم نسخ الرابط')); } catch (e) { toast(location.href); }
  };
  $('#bPrint').onclick = () => window.print();
  addEventListener('beforeprint', preparePrint);
  $('#bPlay').onclick = () => { if (S.playing) stopPlay(); else { if (S.t >= D.T1) S.t = D.T0; S.playTo = null; startPlay(); } };
  $('#tlR').addEventListener('input', e => { stopPlay(); setT(tOf(+e.target.value)); });
  $('#bStart').onclick = () => { stopPlay(); setT(D.T0); };
  $('#bToday').onclick = () => { stopPlay(); setT(D.dd); };
  $('#bEnd').onclick = () => { stopPlay(); setT(D.finish + DAY); };
  $('#pPrev').onclick = () => showStep(S.present - 1);
  $('#pNext').onclick = () => (S.present >= STEPS.length - 1 ? exitPresent() : showStep(S.present + 1));
  $('#pExit').onclick = exitPresent;
  $('#lbX').onclick = closePhotos; $('#lb').addEventListener('click', e => { if (e.target.id === 'lb' || e.target.tagName === 'FIGURE') closePhotos(); });
  $('#lbPrev').onclick = () => { LB.i = (LB.i - 1 + LB.list.length) % LB.list.length; showPhoto(); };
  $('#lbNext').onclick = () => { LB.i = (LB.i + 1) % LB.list.length; showPhoto(); };
  document.addEventListener('keydown', e => {
    if (LB) { if (e.key === 'Escape') closePhotos(); else if (e.key === 'ArrowLeft') $(AR() ? '#lbNext' : '#lbPrev').click(); else if (e.key === 'ArrowRight') $(AR() ? '#lbPrev' : '#lbNext').click(); return; }
    if (S.present >= 0) {
      if (e.key === 'Escape') exitPresent();
      else if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); AR() && e.key === 'ArrowRight' ? showStep(S.present - 1) : $('#pNext').click(); }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); AR() && e.key === 'ArrowLeft' ? $('#pNext').click() : showStep(S.present - 1); }
      return;
    }
    if (e.key === 'Escape') { if (S.sel >= 0) select(-1); else if (S.hl) clearHighlight(); else if (S.focus) focusMilestone(null, true); }
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && S.present >= 0) { /* presenter left full screen: keep the story */ } setTimeout(resize, 60); });
}

/* ---------- start ---------- */
async function main() {
  document.documentElement.dataset.theme = THEME;
  applyLang(); bind();
  const msgP = $('#msgP'), lbar = $('#lbar');
  try {
    const [P, prev] = await Promise.all([
      fetch(FILES.programme, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(`programme.json (${r.status})`); return r.json(); }),
      fetch(FILES.prev, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      loadPhotos(),
    ]);
    prep(P, prev);
  } catch (e) {
    $('#msg').innerHTML = `<p><b>${esc(L('The programme could not be loaded', 'تعذّر تحميل البرنامج الزمني'))}</b>${esc(String(e.message || e))}</p>`;
    return;
  }
  S.t = D.dd; readHash();
  renderPanel(); renderTimeline(); updateTimeline();
  try {
    M = await loadModel(p => { lbar.style.width = `${Math.round(p * 100)}%`; msgP.textContent = `${Math.round(p * 100)}%`; });
    prepSweep();
    initThree();
    buildProps();
    paint(); updateTimeline(); renderStamp();
    $('#msg').hidden = true;
    if (S.focus) setTimeout(() => focusMilestone(S.focus, true, true), 150);
  } catch (e) {
    $('#msg').innerHTML = `<p><b>${esc(L('The 3D model could not be shown', 'تعذّر عرض النموذج ثلاثي الأبعاد'))}</b>${esc(String(e.message || e))}</p>`;
    console.error(e);
  }
  window.__client = { S, D: () => D, M: () => M, three: () => three, site: () => site, props: () => PROPS, setT, focusMilestone, enterPresent, showStep, exitPresent };
}
main();
