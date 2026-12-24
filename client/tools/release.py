#!/usr/bin/env python3
"""Make a client update (a release) of the client page from the team 5D's programme.

The client page shows the latest release in client/data/, so the team 5D can update
programme.json every week while the client sees a new update only when one is
released, after Nabhani's OK. Each release is one report, numbered: Report 1, 2, 3 ...
(16 Dec 2026), and each report covers the whole work from the start of the project to
its own progress date. Each release keeps the progress of the release before it, for
"Finished since" and "Since the last update", and every release stays on the page as a
report the client can open and print.

Run from the repo root:
  python3 -I client/tools/release.py --weeks 2
  python3 -I client/tools/release.py --weeks 2 --replace     # redo the latest release (before it is published)
  python3 -I client/tools/release.py --weeks 3 --weekly WR07.json \\
      --remark "One sentence for the client." --remark-ar "جملة واحدة للعميل."   # the report's own facts

The overall figure the client sees is the planner's (Nabhani, 14 Dec 2026): --weekly takes it from the weekly
progress report's data file of the same date (or give it with --actual and --planned). Earlier weekly reports
given with --weekly fill the report's progress curve.

The planner's plan dashboard (15 Dec 2026: the client page follows the plan the team 5D reads since 14 Dec):
  python3 -I client/tools/release.py --weeks 2 --dashboard furah-dashboard.json --targets baseline.json --prev dashboard-prev.json
takes the activities, the overall figure (actual and planned) and the weekly progress curve from the dashboard's own
data, and marks the release with the planner's naming of the model's columns (a floor's columns are the ones below
its slab). --targets gives each activity its baseline dates (the programme as issued), as JSON {"dates": {id: [start,
finish]}}, where the programme has none.

Following the planner (Nabhani, 15 Dec 2026: each planner update is prepared the same day and goes live on the client
website after his tap):
  python3 -I client/tools/release.py --weeks 1 --follow --dashboard furah-dashboard.json --targets baseline.json
rewrites the latest release (the report open now) with the new progress, against the same comparison, so the client
sees the newest figures without a new report each week. A new report starts only when Nabhani says so (16 Dec 2026:
"Report 1, and then we can add more reports as in reports 2, 3, 4"):
  python3 -I client/tools/release.py --weeks 1 --follow --new-report --dashboard furah-dashboard.json --targets baseline.json
closes the open report as it stands (its key `closed`) and starts the next one with this update, compared with it. A
milestone that finishes no longer closes a report by itself: the tool only says so, as a point where a new report
could start.

Only what the client page needs goes in: the data date, the original finish date,
and per activity its id, name, dates, % done and weight. No money: the weight `w` is
the activity's share of the plan in points out of 100 (its cost over the total), which
is all the page needs for its percentages (13 Dec 2026). model.json is written to
client/data/model.json with only what the page reads from it (no project number, file
names, family names or BOQ codes), when that changed.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys

KEEP_META = ['dataDate', 'dataDateISO', 'blFinish', 'blFinishISO', 'naming']
KEEP_ACT = ['id', 'name', 'act', 'start', 'finish', 'tStart', 'tFinish']
# what client/app.js reads from each model element
KEEP_EL = ['id', 'c', 't', 'w', 'l', 'vo', 'vn', 'io', 'in']
# the activities the client page counts (the same test as msOfAct in client/app.js)
CLIENT_ACT = re.compile(r'^FUR\.M\.(M|E|P)\.|^FUR\.M\.C\.GE\.HND\.|^FUR\.M\.C\.SB\.|^FUR\.M\.C\.SP\.(B1|GF|1ST|2ND|RF)\.')


MS_KEYS = ['S', '1', '2', '3', '4', '5', 'H']  # the client page's milestones, in their order (MS in client/app.js)


def ms_of(aid):
    """The milestone an activity belongs to (msOfAct in client/app.js)."""
    if re.match(r'FUR\.M\.(M|E|P)\.', aid):
        return 'S'
    if re.match(r'FUR\.M\.C\.GE\.HND\.', aid):
        return 'H'
    if re.match(r'FUR\.M\.C\.(SB\.|SP\.B1\.)', aid):
        return '1'
    m = re.match(r'FUR\.M\.C\.SP\.(GF|1ST|2ND|RF)\.', aid)
    return {'GF': '2', '1ST': '3', '2ND': '4', 'RF': '5'}[m.group(1)] if m else None


def closed_ms(acts, prev, dd):
    """The milestones finished in a release, in their order: done at its progress and not yet at the progress it is
    compared with, counted as client/app.js counts them (m.st 'done', msWasDone): 99.95% of the milestone's weight done,
    every activity by this release's weight. An activity missing from the comparison (added to the plan since) counts as
    done there only if it was finished by then, as the page places it by its own dates (valueAt)."""
    was = {r['id']: float(r.get('act') or 0) for r in prev.get('activities', [])}
    pdd = dt.date.fromisoformat(prev['meta']['dataDateISO'][:10])
    day = dt.timedelta(days=1)

    def before(x):
        if x['id'] in was:
            return was[x['id']]
        if float(x.get('act') or 0) < 100:
            return 0.0
        try:
            s, f = dt.date.fromisoformat(x['start']), dt.date.fromisoformat(x['finish'])
        except (KeyError, ValueError):
            return 0.0
        return 100.0 if pdd >= min(dd, max(s + day, f + day)) else 0.0

    pct = lambda v: min(100.0, max(0.0, float(v or 0)))
    out = []
    for k in MS_KEYS:
        lst = [x for x in acts if ms_of(x['id']) == k]
        tot = sum(x['w'] for x in lst)
        if tot <= 0:
            continue
        now = sum(x['w'] * pct(x.get('act')) for x in lst) / tot
        then = sum(x['w'] * pct(before(x)) for x in lst) / tot
        if now >= 99.95 and then < 99.95:
            out.append(k)
    return out


def data_date(meta):
    if meta.get('dataDateISO'):
        return dt.date.fromisoformat(meta['dataDateISO'][:10])
    for fmt in ('%d-%b-%y', '%d-%b-%Y'):
        try:
            return dt.datetime.strptime(meta['dataDate'].strip(), fmt).date()
        except (KeyError, ValueError):
            pass
    sys.exit('The programme has no readable data date.')


def iso_day(s):
    """A programme date as YYYY-MM-DD: the dashboard writes '2026-12-24 00:00:00', P6 prints '24-Dec-26 A' (actual) or
    '12-Dec-26*' (a constraint). Anything else is kept as it is; an empty date stays empty."""
    s = str(s or '').strip()
    m = re.match(r'(\d{4}-\d{2}-\d{2})', s)
    if m:
        return m.group(1)
    t = re.sub(r'\s*[A*]$', '', s, flags=re.I)
    for fmt in ('%d-%b-%y', '%d-%b-%Y'):
        try:
            return dt.datetime.strptime(t, fmt).date().isoformat()
        except ValueError:
            pass
    return s


def dashboard_curve(P, dd):
    """The planner's weekly figures from the dashboard's S-curve, up to the progress date: [{date, actual, planned}]."""
    weeks, sc, di = P.get('weeks') or [], P.get('scurve') or {}, P.get('dataDateIndex')
    act, pln = sc.get('cumAct') or [], sc.get('cumPlan') or []
    pct = lambda v: None if v is None or v == '' or not 0 <= float(v) <= 100 else round(float(v), 1)
    out = []
    for i, w in enumerate(weeks[:(di + 1) if di is not None else 0]):
        day, a, p = iso_day(w), pct(act[i] if i < len(act) else None), pct(pln[i] if i < len(pln) else None)
        if a is None or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', day) or day > dd.isoformat():
            continue
        out.append({'date': day, 'actual': a, **({'planned': p} if p is not None else {})})
    return out


def client_model(path):
    """The team's model.json cut down to what the client page reads."""
    with open(path, encoding='utf-8') as f:
        m = json.load(f)
    info = m.get('info', {})
    slim = {'header': m['header'],
            'info': {k: info[k] for k in ('project', 'levels', 'trueNorth') if k in info},
            'elements': [{k: (re.sub(r'^(AHC|AHB)_', '', e[k]) if k == 't' else e[k]) for k in KEEP_EL if k in e} for e in m['elements']],
            'bin': m['bin']}
    return json.dumps(slim, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


def report_photos(path, before):
    """The photos a report shows, by their files, the oldest first: the ones on the site when it is made that no report before it
    has. A photo added after a report is issued goes to the next one, whatever day it was taken on (Nabhani, 21 Dec 2026)."""
    if not os.path.exists(path):
        return None
    with open(path, encoding='utf-8') as f:
        photos = [p for p in json.load(f).get('photos', []) if p.get('file') and p.get('date')]
    had = {name for r in before for name in r.get('photos', [])}
    # a report without its list has the photos up to the day after its own (repCut in client/app.js)
    cut = max([(dt.date.fromisoformat(max(r['date'], r['dataDate'])) + dt.timedelta(days=1)).isoformat() for r in before if 'photos' not in r], default='')
    return [p['file'] for p in sorted(photos, key=lambda p: p['date']) if p['file'] not in had and p['date'][:10] > cut]


def read_weekly(path):
    """The figures of a weekly progress report's data file: its date (the period's last day), actual and planned %, report number."""
    with open(path, encoding='utf-8') as f:
        W = json.load(f)
    if not isinstance(W, dict) or W.get('format') != 'ahb-weekly-report-1':
        sys.exit(f'{path}: not a weekly report data file (format ahb-weekly-report-1).')
    det = W.get('details') or {}
    try:
        day = dt.date.fromisoformat(str(det.get('period_to')))
        act = float(det['actual_percent'])
        pln = None if det.get('planned_percent') in (None, '') else float(det['planned_percent'])
    except (KeyError, TypeError, ValueError):
        sys.exit(f'{path}: needs details.period_to (YYYY-MM-DD) and details.actual_percent.')
    if not all(0 <= v <= 100 for v in (act, pln) if v is not None):
        sys.exit(f'{path}: a percentage outside 0 to 100.')
    q = {'date': day.isoformat(), 'actual': round(act, 1)}
    if pln is not None:
        q['planned'] = round(pln, 1)
    no = str(det.get('report_no') or '').strip()
    if re.fullmatch(r'[\w.-]{1,12}', no):
        q['report'] = no
    return q


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--weeks', type=int, choices=[1, 2, 3, 4], required=True,
                    help='weeks to the next client update; also the look-ahead the page shows')
    ap.add_argument('--date', help='release date (YYYY-MM-DD), default today in Riyadh')
    ap.add_argument('--programme', default='programme.json')
    ap.add_argument('--prev', default='programme-prev.json',
                    help='first release only: the progress the first update is compared with')
    ap.add_argument('--dashboard', metavar='FILE',
                    help="the planner's plan dashboard data (the furah.html bundle) in place of --programme: its activities, overall figure "
                         "and weekly curve, with the planner's naming of the model's columns")
    ap.add_argument('--targets', metavar='FILE', help='baseline dates per activity, JSON {"dates": {id: [start, finish]}}, where the programme has none')
    ap.add_argument('--model', default='model.json')
    ap.add_argument('--out', default='client/data')
    ap.add_argument('--replace', action='store_true', help='rewrite the latest release instead of adding one')
    ap.add_argument('--follow', action='store_true',
                    help="follow the planner's updates (15 Dec 2026): rewrite the latest release (the report open now) with the new progress")
    ap.add_argument('--new-report', action='store_true',
                    help='with --follow: close the open report as it stands and start the next one (Report 2, 3 ...) with this update, '
                         'only when Nabhani says so (16 Dec 2026)')
    ap.add_argument('--headline', help="Today's sentence for this update, in place of the one the page writes from the plan")
    ap.add_argument('--headline-ar', help='the same sentence in Arabic (needs --headline)')
    # the report (Report 1, 2, 3 ...): what it tells beside what the page works out itself
    ap.add_argument('--weekly', action='append', default=[], metavar='FILE',
                    help="a weekly progress report's data file (format ahb-weekly-report-1): the one dated on the progress date gives "
                         "this release's figure; every one given goes in the report's curve (repeat the option for earlier reports)")
    ap.add_argument('--actual', type=float, help="the planner's overall progress in %% (weekly report), shown in place of the page's own figure")
    ap.add_argument('--planned', type=float, help="the planner's planned progress in %% at the same date (needs --actual)")
    ap.add_argument('--remark', action='append', default=[], help='a remark of the team for the report, one sentence (up to 5, repeat the option)')
    ap.add_argument('--remark-ar', action='append', default=[], help='the same remarks in Arabic, in the same order')
    ap.add_argument('--cover', help="the site photo for the report's cover, by its file name in photos.json (default: the newest)")
    a = ap.parse_args()
    if a.headline_ar and not a.headline:
        sys.exit('--headline-ar needs --headline: the English sentence is the one the page falls back to.')
    if a.follow and a.replace:
        sys.exit('--follow decides by itself whether the latest release is rewritten: leave out --replace.')
    if a.new_report and not a.follow:
        sys.exit('--new-report goes with --follow: without it every run already starts a new release.')
    if a.planned is not None and a.actual is None:
        sys.exit('--planned needs --actual: the report compares the two.')
    for v in (a.actual, a.planned):
        if v is not None and not 0 <= v <= 100:
            sys.exit('--actual and --planned are percentages, 0 to 100.')
    a.remark = [x.strip() for x in a.remark if x.strip()]
    a.remark_ar = [x.strip() for x in a.remark_ar if x.strip()]
    if len(a.remark) > 5:
        sys.exit('The report shows 5 remarks at most.')
    if a.remark_ar and len(a.remark_ar) != len(a.remark):
        sys.exit('--remark-ar needs one Arabic remark for each --remark, in the same order.')

    with open(a.dashboard or a.programme, encoding='utf-8') as f:
        P = json.load(f)
    dd = data_date(P['meta'])
    weekly = [read_weekly(f) for f in a.weekly]
    targets = {}
    if a.targets:
        with open(a.targets, encoding='utf-8') as f:
            T = json.load(f)
        targets = {k: v for k, v in (T.get('dates', T) if isinstance(T, dict) else {}).items() if isinstance(v, list) and len(v) == 2}
    curve = []
    if a.dashboard:  # the planner's own figures: the overall % at the progress date and the weekly curve up to it
        curve = dashboard_curve(P, dd)
        ov = (P.get('packages') or {}).get('Overall') or {}
        same = [q for q in curve if q['date'] == dd.isoformat()]
        if a.actual is None and not weekly:
            if same:
                a.actual, a.planned = same[0]['actual'], same[0].get('planned')
            elif ov.get('act') is not None:
                a.actual, a.planned = float(ov['act']), None if ov.get('plan') is None else float(ov['plan'])
            else:
                sys.exit('The dashboard gives no overall figure at its data date: give it with --actual and --planned.')
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date()
    date = dt.date.fromisoformat(a.date) if a.date else today

    os.makedirs(a.out, exist_ok=True)
    idx_path = os.path.join(a.out, 'releases.json')
    rels, idx = [], {}
    if os.path.exists(idx_path):
        with open(idx_path, encoding='utf-8') as f:
            idx = json.load(f)
        rels = idx.get('releases', [])
    base, kept, shut = None, {}, None  # --follow: the comparison an open release keeps when it is rewritten, and its cover; --new-report: the report it closes
    if a.new_report and rels and not rels[-1].get('closed'):
        if dt.date.fromisoformat(rels[-1]['dataDate']) >= dd:
            sys.exit(f"Release {rels[-1]['no']} already has the progress of {rels[-1]['dataDate']}: a new report needs a newer planner update.")
        shut = rels[-1] = {**rels[-1], 'closed': True}  # written below, with the new release
    elif a.follow and rels and not rels[-1].get('closed'):
        top = rels[-1]
        if dt.date.fromisoformat(top['dataDate']) >= dd:
            sys.exit(f"Release {top['no']} already has the progress of {top['dataDate']}: nothing new to release.")
        with open(os.path.join(a.out, top['file']), encoding='utf-8') as f:
            base = json.load(f).get('prev')
        kept = {k: top[k] for k in ('cover',) if top.get(k)}
        rels = rels[:-1]
    if a.replace and rels:
        rels = rels[:-1]
    last = rels[-1] if rels else None
    hist = {q['date']: q for q in idx.get('planner', []) if isinstance(q, dict) and q.get('date')}  # the planner's figures by date
    if a.dashboard:  # the dashboard's curve is the planner's whole history: it replaces the figures kept from earlier releases
        hist = {q['date']: q for q in curve}
    for q in weekly:
        hist[q['date']] = q
    report = None
    if a.actual is None and weekly:
        same = [q for q in weekly if q['date'] == dd.isoformat()]
        if not same:
            sys.exit(f"No weekly report given is dated {dd.isoformat()}, the progress date ({', '.join(sorted(q['date'] for q in weekly))}). "
                     'Make the release from the programme of a weekly report\'s date, or give the figures with --actual and --planned.')
        a.actual, a.planned, report = same[0]['actual'], same[0].get('planned'), same[0].get('report')
    if a.actual is None and any('progress' in r for r in rels):
        sys.exit("The earlier releases show the planner's figure: give this one's with --weekly (or --actual and --planned).")
    if last and dt.date.fromisoformat(last['dataDate']) >= dd:
        sys.exit(f"Release {last['no']} already has the progress of {last['dataDate']}: nothing new to release (use --replace to redo it).")

    # the progress this release is compared with: the release before it, or for the first one the team's previous programme;
    # an open release that --follow rewrites keeps its own
    if base:
        prev = base
    elif last:
        with open(os.path.join(a.out, last['file']), encoding='utf-8') as f:
            L = json.load(f)
        prev = {'meta': {'dataDateISO': last['dataDate']}, 'activities': [{'id': r['id'], 'act': r['act']} for r in L['activities']]}
    else:
        with open(a.prev, encoding='utf-8') as f:
            Q = json.load(f)
        prev = {'meta': {'dataDateISO': data_date(Q['meta']).isoformat()},
                'activities': [{'id': r['id'], 'act': r.get('act', 0)} for r in Q['activities'] if CLIENT_ACT.match(r['id'])]}

    no = (last['no'] + 1) if last else 1
    nxt = date + dt.timedelta(weeks=a.weeks)
    src = [r for r in P['activities'] if CLIENT_ACT.match(r['id'])]
    total = sum(float(r.get('cost') or 0) for r in src)
    if total <= 0:
        sys.exit('The programme has no costs to weigh the activities by.')
    acts = []
    for r in src:
        x = {k: r.get(k) for k in KEEP_ACT}
        x['start'], x['finish'] = iso_day(x['start']), iso_day(x['finish'])
        if not x.get('tStart') and not x.get('tFinish') and r['id'] in targets:
            x['tStart'], x['tFinish'] = (iso_day(v) for v in targets[r['id']])
        acts.append({k: v for k, v in x.items() if v not in (None, '')} | {'w': round(100 * float(r.get('cost') or 0) / total, 5)})
    meta = {k: P['meta'][k] for k in KEEP_META if P['meta'].get(k)}
    meta['dataDateISO'] = dd.isoformat()
    if a.dashboard:
        meta['naming'] = 'planner'  # client/app.js groups the model's columns as the planner does (and as the team 5D v16)
    rel = {'no': no, 'file': f'release-{no:03d}.json', 'dataDate': dd.isoformat(), 'date': date.isoformat(), 'next': nxt.isoformat(), 'weeks': a.weeks}
    if a.headline and a.headline.strip():  # the client reads it as written: one plain sentence, approved with the update
        rel['headline'] = a.headline.strip()
        if a.headline_ar and a.headline_ar.strip():
            rel['headlineAr'] = a.headline_ar.strip()
    if a.actual is not None:
        rel['progress'] = {'actual': round(a.actual, 1), **({'planned': round(a.planned, 1)} if a.planned is not None else {}),
                           'date': dd.isoformat(), **({'report': report} if report else {})}
        hist[dd.isoformat()] = {k: v for k, v in rel['progress'].items()}
    if hist:
        idx['planner'] = sorted(hist.values(), key=lambda q: q['date'])
    if a.remark:
        rel['remarks'] = a.remark
        if a.remark_ar:
            rel['remarksAr'] = a.remark_ar
    if a.cover and a.cover.strip():
        rel['cover'] = a.cover.strip()
    elif kept.get('cover'):
        rel['cover'] = kept['cover']
    photos = report_photos(os.path.join(a.out, '..', 'photos.json'), rels)
    if photos is not None:
        rel['photos'] = photos
    rel['startedWhole'] = True  # its 3D shows a started work item whole (started in client/app.js, 24 Dec 2026)
    finished = closed_ms(acts, prev, dd) if a.follow else []  # said only: a new report starts when Nabhani says so (16 Dec 2026)
    if shut:  # the report closed as it stands: its own file says so too
        sp = os.path.join(a.out, shut['file'])
        with open(sp, encoding='utf-8') as f:
            sdoc = json.load(f)
        sdoc['release'] = {**sdoc['release'], 'closed': True}
        with open(sp, 'w', encoding='utf-8') as f:
            json.dump(sdoc, f, ensure_ascii=False, separators=(',', ':'))
    doc = {'release': rel, 'meta': meta, 'activities': acts, 'prev': prev}
    with open(os.path.join(a.out, rel['file']), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    rels.append(rel)
    made = [rel]

    mdst = os.path.join(a.out, 'model.json')
    body = client_model(a.model)
    old = None
    if os.path.exists(mdst):
        with open(mdst, 'rb') as f:
            old = f.read()
    if old != body:
        with open(mdst, 'wb') as f:
            f.write(body)
        print(f'model.json written to {mdst} ({len(body):,} bytes)')
    with open(idx_path, 'w', encoding='utf-8') as f:
        json.dump({**idx, 'releases': rels, 'modelBytes': len(body)}, f, ensure_ascii=False, indent=1)  # other keys (finalLook) stay
    if shut:
        print(f"Report {shut['no']} closed as it stands (progress at {shut['dataDate']}).")
    for r in made:
        how = ', a new report' if shut else ', rewritten while open' if base else ', open' if a.follow else ''
        print(f"Report {r['no']}{how}: progress at {dd.isoformat()}, {len(acts)} activities, compared with {prev['meta']['dataDateISO']}; "
              f"released {date.isoformat()}, next update {nxt.isoformat()} ({a.weeks} week{'' if a.weeks == 1 else 's'}).")
    if finished:
        print(f"Milestone{'s' if len(finished) > 1 else ''} {', '.join(finished)} finished in this update: a point where a new report could start "
              f"(--new-report with the next update, only when Nabhani says so).")


if __name__ == '__main__':
    main()
