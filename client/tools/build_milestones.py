# Build milestones.json for the client milestone page from a P6 XER.
# Usage: python3 -I build_milestones.py <programme.xer> <out milestones.json>
# The output holds milestone totals, dates and a value curve only: no activity names, codes or costs,
# because the client sees milestone totals, not the BOQ or the programme detail.
import sys, os, json, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from xer import read_xer

MILESTONES = [  # key, English, Arabic, which activity codes belong (prefixes), which model work items
    ('M1', 'Basement, foundations and walls', 'القبو والأساسات والجدران', ('FUR.M.C.SB.', 'FUR.M.C.SP.B1.'), ('SB/', 'B1/')),
    ('M2', 'Ground floor frame', 'هيكل الدور الأرضي', ('FUR.M.C.SP.GF.',), ('GF/',)),
    ('M3', 'First floor frame', 'هيكل الدور الأول', ('FUR.M.C.SP.1ST.',), ('1ST/',)),
    ('M4', 'Second floor frame', 'هيكل الدور الثاني', ('FUR.M.C.SP.2ND.',), ('2ND/',)),
    ('M5', 'Roof slab and parapet', 'بلاطة السطح والدروة', ('FUR.M.C.SP.RF.',), ('RF/',)),
]
NOTES = {
    'M1': ('Excavation, waterproofing, raft, grade beams, retaining walls, slab on grade, water tank, basement columns and walls, ramp and stair',
           'الحفر والعزل واللبشة والميدات والجدران الاستنادية والبلاطة الأرضية وخزان المياه وأعمدة وجدران القبو والمنحدر والدرج'),
    'M2': ('Ground floor beams and slab, then the columns and walls up to the first floor', 'كمرات وبلاطة الدور الأرضي ثم الأعمدة والجدران حتى الدور الأول'),
    'M3': ('First floor beams and slab, then the columns and walls up to the second floor', 'كمرات وبلاطة الدور الأول ثم الأعمدة والجدران حتى الدور الثاني'),
    'M4': ('Second floor beams and slab, then the columns up to the roof', 'كمرات وبلاطة الدور الثاني ثم الأعمدة حتى السطح'),
    'M5': ('Roof beams and slab, lift walls above the roof and the parapet', 'كمرات وبلاطة السطح وجدران المصعد فوق السطح والدروة'),
}

def d(s): return dt.datetime.strptime(s[:10], '%Y-%m-%d').date() if s else None

def floor_items(p):
    r = lambda a, b: [f'FUR.M.C.SP.{p}.{i:02d}' for i in range(a, b + 1)]
    return {f'{p}/COL': r(1, 4), f'{p}/BEAM': r(5, 8), f'{p}/UB': r(1, 4), f'{p}/SLAB': r(9, 12),
            f'{p}/HRD': [f'FUR.M.C.SP.{p}.{i:02d}' for i in (13, 15, 16, 17)], f'{p}/BLK': r(14, 14), f'{p}/STR': r(18, 18)}
SB = lambda *n: [f'FUR.M.C.SB.CW.{i:02d}' for i in n]
B1 = lambda a, b: [f'FUR.M.C.SP.B1.{i:02d}' for i in range(a, b + 1)]
RF = lambda a, b: [f'FUR.M.C.SP.RF.{i:02d}' for i in range(a, b + 1)]
# same links as the team 4D (app.js WORK)
WORK = {
    'SB/PCC': SB(1, 2) + ['FUR.M.C.SB.THE.01'], 'SB/FND': SB(5, 6, 7, 8), 'SB/BLKF': SB(4, 3), 'SB/GB': SB(9, 10, 11, 12),
    'SB/SWALL': SB(13, 14, 15, 16), 'SB/BLKW': SB(17) + ['FUR.M.C.SB.THE.05'], 'SB/SOG': SB(18, 19, 20, 21), 'SB/RAMP': SB(22, 23, 24, 25),
    'SB/WTF': SB(26, 27, 28, 29), 'SB/WTW': SB(30, 31, 32, 33), 'SB/WTS': SB(34, 35, 36, 37), 'SB/MH': SB(38, 39, 40, 41),
    'SB/WP': ['FUR.M.C.SB.THE.02'], 'SB/WPPL': ['FUR.M.C.SB.THE.04'],
    'B1/COL': B1(1, 4), 'B1/RBM': B1(5, 8), 'B1/WALL': B1(9, 12), 'B1/RSLB': B1(13, 16), 'B1/STR': B1(17, 17),
    **floor_items('GF'), **floor_items('1ST'), **floor_items('2ND'),
    'RF/COL': RF(1, 4), 'RF/BEAM': RF(5, 8), 'RF/SLAB': RF(9, 12), 'RF/HRD': RF(13, 16), 'RF/BLK': RF(13, 16), 'RF/PAR': RF(17, 20),
    'RF/WP': RF(13, 16),  # no activity of its own: shown with the roof slab
}

def main(src, out):
    t, _ = read_xer(src)
    proj = t['PROJECT'][0]
    ddate = d(proj.get('last_recalc_date') or proj.get('next_data_date'))
    cost = {}
    for r in t['TASKRSRC']: cost[r['task_id']] = cost.get(r['task_id'], 0) + float(r['target_cost'] or 0)
    acts = {}
    for r in t['TASK']:
        code = r['task_code']
        ms = next((m[0] for m in MILESTONES if code.startswith(m[3])), None)
        if not ms: continue
        pct = 1.0 if r['status_code'] == 'TK_Complete' else float(r['phys_complete_pct'] or 0) / 100
        s = d(r['act_start_date']) or d(r['restart_date']) or d(r['early_start_date'])
        f = d(r['act_end_date']) if pct >= 1 else (d(r['reend_date']) or d(r['early_end_date']))
        if pct > 0 and s > ddate: s = ddate          # started, but the start was keyed after the data date
        if pct < 1 and f <= ddate: f = ddate + dt.timedelta(days=1)
        if f < s: f = s
        acts[code] = dict(ms=ms, cost=cost.get(r['task_id'], 0), pct=pct, s=s, f=f, name=r['task_name'])
    d0 = min(a['s'] for a in acts.values()); d1 = max(a['f'] for a in acts.values())
    d0 = d0 - dt.timedelta(days=(d0.weekday() + 1) % 7)  # back to a Sunday
    days = (d1 - d0).days + 8
    def spread(curve, v, a, b):  # add v spread evenly over days a..b (inclusive), cumulative later
        n = (b - a).days + 1; i0 = (a - d0).days
        for k in range(n): curve[i0 + k] += v / n
    ms_out = []
    for key, en, ar, _, items in MILESTONES:
        A = [a for a in acts.values() if a['ms'] == key]
        inc = [0.0] * (days + 1)
        for a in A:
            e = a['cost'] * a['pct']; rem = a['cost'] - e
            if e: spread(inc, e, a['s'], a['f'] if a['pct'] >= 1 else ddate)
            if rem: spread(inc, rem, max(a['s'], ddate + dt.timedelta(days=1)), a['f'])
        cum, c = [], 0.0
        for v in inc: c += v; cum.append(round(c))
        total = sum(a['cost'] for a in A)
        cum = [min(x, round(total)) for x in cum]
        ms_out.append(dict(key=key, name=en, nameAr=ar, note=NOTES[key][0], noteAr=NOTES[key][1], total=round(total, 2),
                           start=min(a['s'] for a in A).isoformat(), finish=max(a['f'] for a in A).isoformat(),
                           items=list(items), curve=cum))
    # when each model work item is cast: the finish of its casting activities (all its activities if none is a casting)
    built = {}
    for w, codes in WORK.items():
        cs = [c for c in codes if c in acts]
        cast = [c for c in cs if acts[c]['name'].lower().startswith(('casting', 'reinforced concrete'))] or cs
        if not cast: continue
        done = all(acts[c]['pct'] >= 1 for c in cast)
        started = any(acts[c]['pct'] > 0 for c in cs)
        built[w] = dict(date=max(acts[c]['f'] for c in cast).isoformat(), done=done,
                        start=min(acts[c]['s'] for c in cs).isoformat(), started=started)
    res = dict(project='Al Furaih Villa', dataDate=ddate.isoformat(), day0=d0.isoformat(), source=os.path.basename(src),
               built=datetime_now(), milestones=ms_out, items=built)
    json.dump(res, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
    for m in ms_out:
        i = (ddate - d0).days
        print(f"{m['key']} {m['name']:34s} {m['total']:>14,.2f}  {m['start']} -> {m['finish']}  at data date {m['curve'][i] / m['total']:.1%}")
    print('total', f"{sum(m['total'] for m in ms_out):,.2f}", 'data date', ddate)

def datetime_now(): return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
