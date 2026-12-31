#!/usr/bin/env python3
"""Make a client update (a release) of the client page from the team 5D's programme.

The client page shows the latest release in client/data/, so the team 5D can update
programme.json every week while the client sees a new update only when one is
released, after Nabhani's OK. Each release is one report, numbered: Report 1, 2, 3 ...
(16 Dec 2026). Report 1 covers the work from the start of the project to its own progress
date, each later report the work since the report before it. A release keeps the progress of
the update before it (`prev`), for "Finished since" and "Since the last update" on the page.
A report is issued when Nabhani says so: it is then on the page for the client to open and
print, and does not change. Until then the last release is the draft of the next report.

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
rewrites the draft of the next report (its key `draft`) with the new progress, or starts it when the last report is
issued. The page is live with the draft's figures, compared with the planner update before (`prev`), but does not list
it in Reports. The draft tells the work since the last issued report (`since`: that report's progress, when it is not
the update before), however many planner updates that takes. A planner update never issues a report by itself (24 Dec
2026: "The next report is Report 2. The only report that was published is report 1 ... Report 2 will take over from
where Report 1 stopped"). When Nabhani says so, and only then:
  python3 -I client/tools/release.py --issue [--date 2026-12-31]
issues the draft as it stands: listed in Reports from then on, with its day, the site photos no report before it has and
the planner's figures so far, and it does not change any more. The next planner update starts the draft of the one after.
A milestone that finishes is only said, as a point where he could issue the report.

What the draft says beside the plan's figures, after his comments on its PDF (31 Dec 2026), without a new planner update:
  python3 -I client/tools/release.py --amend --out <site>/data --handover baseline \
      --remark "Basement: the finish moved ... because ..." --remark-ar "..."
--handover baseline gives the handover the day the recovery baseline finishes on, 17 Feb 2027, with the day the plan now ends
on beside it as the forecast ("Keep all handovers at 17 / and add a forecasting line saying 8"); --handover plan gives it the
plan's last day, as before. The releases after it keep the choice until it is changed. The remarks stand under the milestones
programme; the next planner update leaves them out, as the dates they explain may have moved again.

A new structural model (24 Dec 2026: "Update the models on the client page"), only on his word:
  python3 -I client/tools/release.py --take-model --model model.json --out <site>/data
puts it on the pages and in the reports still to come. The reports already issued keep the model they were issued with:
it stays as model-NNN.json (NNN: the newest of them) and each of them names it (`model`). A release made with another
model than the page's does the same. The draft takes the new model, with the 3D drawn as the page draws it now (`pours`);
--keep-draft leaves it the model and the drawing it has, when its PDF is already out for approval.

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


def keep_done(acts, was):
    """A work already done in the release before keeps the day it was done there. The planner's file can keep a later
    finish on a work reported done (the ground floor beams' formwork removal: 100% at 10 Dec, finish 26 Dec), and the
    page, which places a finished work before the progress date, moved it on with every update."""
    if not was:
        return
    old, day = {r['id']: r for r in was['activities']}, dt.timedelta(days=1)
    dd = dt.date.fromisoformat(was['meta']['dataDateISO'][:10])
    for x in acts:
        o = old.get(x['id'])
        if not o or min(float(x.get('act') or 0), float(o.get('act') or 0)) < 100 or not (x.get('finish') and o.get('finish')):
            continue
        plan = x['finish']
        if dt.date.fromisoformat(plan) >= dd or plan == o.get('pFinish'):  # any other date is the planner's own correction: taken
            f = max(min(dt.date.fromisoformat(o['finish']), dd - day), dt.date.fromisoformat(x.get('start') or o['finish'])).isoformat()
            if f != plan:
                x['finish'], x['pFinish'] = f, plan  # pFinish: the finish in the planner's file, to know it again next time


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


def take_model(out, keep, body):
    """Write the client's copy of the structural model, when it is another one. The releases in keep, the issued reports, stay with the
    model they have (Nabhani, 21 Dec 2026: "once we issue and approve a report, we fix it with no change"). True when it changed."""
    dst, old = os.path.join(out, 'model.json'), None
    if os.path.exists(dst):
        with open(dst, 'rb') as f:
            old = f.read()
    if old == body:
        return False
    without = [r for r in keep if not r.get('model')]
    if old is not None and without:
        name = f"model-{without[-1]['no']:03d}.json"
        with open(os.path.join(out, name), 'wb') as f:
            f.write(old)
        for r in without:
            r['model'] = name
        print(f"{name}: the model of Report{'s' if len(without) > 1 else ''} {', '.join(str(r['no']) for r in without)} ({len(old):,} bytes)")
    with open(dst, 'wb') as f:
        f.write(body)
    print(f'model.json written to {dst} ({len(body):,} bytes)')
    return True


def draw_as_now(rel):
    """The 3D of this release is drawn as the page draws it now, with the page's model: each pour is cast at once (pourOf in client/app.js,
    24 Dec 2026). A report issued without the key keeps the drawing it was approved with (startedWhole: the one between the two).
    look: the pages of the report itself. 2 since 24 Dec 2026 (Nabhani's comments on Report 2): a plain cover, the logo, page number and
    captions straight on the pictures, the ahb logo on the workers of the 3D. 3 since 31 Dec 2026: the same pages for a report over a week
    or so (repLook in client/app.js). Report 1 has no look and keeps the first one."""
    for k in ('model', 'startedWhole'):
        rel.pop(k, None)
    rel['pours'] = True
    rel['look'] = 3


def amend(out, remarks, remarks_ar, handover):
    """Change what the draft says beside the plan's figures (Nabhani's comments on its PDF): its remarks, and the handover's day."""
    idx_path = os.path.join(out, 'releases.json')
    with open(idx_path, encoding='utf-8') as f:
        idx = json.load(f)
    rels = idx.get('releases', [])
    if not rels or not rels[-1].get('draft'):
        sys.exit(f"There is no draft to change: Report {rels[-1]['no']} is issued." if rels else 'There is no release yet.')
    rel = rels[-1]
    if remarks:
        rel['remarks'] = remarks
        rel.pop('remarksAr', None)
        if remarks_ar:
            rel['remarksAr'] = remarks_ar
    if handover == 'baseline':
        rel['handover'] = 'baseline'
    elif handover == 'plan':
        rel.pop('handover', None)
    path = os.path.join(out, rel['file'])
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({**doc, 'release': rel}, f, ensure_ascii=False, separators=(',', ':'))
    with open(idx_path, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, indent=1)
    print(f"The draft of Report {rel['no']}: {len(rel.get('remarks', []))} remark(s); the handover on "
          + ("the recovery baseline's finish, the plan's own day beside it as the forecast." if rel.get('handover') == 'baseline' else "the plan's last day."))


def report_photos(path, before):
    """The photos a report shows, by their files, the oldest first: the ones on the site when it is issued that no report before it
    has. A photo added after a report is issued goes to the next one, whatever day it was taken on (Nabhani, 21 Dec 2026)."""
    if not os.path.exists(path):
        return None
    with open(path, encoding='utf-8') as f:
        photos = [p for p in json.load(f).get('photos', []) if p.get('file') and p.get('date')]
    had = {name for r in before for name in r.get('photos', [])}
    # a report without its list has the photos up to the day after its own (repCut in client/app.js)
    cut = max([(dt.date.fromisoformat(max(r['date'], r['dataDate'])) + dt.timedelta(days=1)).isoformat() for r in before if 'photos' not in r], default='')
    return [p['file'] for p in sorted(photos, key=lambda p: p['date']) if p['file'] not in had and p['date'][:10] > cut]


def progress_of(out, rel):
    """How far each activity was at a release, as a comparison for a later one: {meta: {dataDateISO}, activities: [{id, act}]}."""
    with open(os.path.join(out, rel['file']), encoding='utf-8') as f:
        doc = json.load(f)
    return {'meta': {'dataDateISO': rel['dataDate']}, 'activities': [{'id': r['id'], 'act': r['act']} for r in doc['activities']]}


def issue(out, date):
    """Issue the draft as it stands (only when Nabhani says so): from now on it is one of the client's reports and does not change."""
    idx_path = os.path.join(out, 'releases.json')
    with open(idx_path, encoding='utf-8') as f:
        idx = json.load(f)
    rels = idx.get('releases', [])
    if not rels or not rels[-1].get('draft'):
        sys.exit(f"There is no draft to issue: Report {rels[-1]['no']} is issued already." if rels else 'There is no release yet.')
    rel = {k: v for k, v in rels[-1].items() if k != 'draft'}
    if date.isoformat() < rel['dataDate']:
        sys.exit(f"The day it is issued ({date.isoformat()}) is before its progress date ({rel['dataDate']}).")
    rel['date'], rel['closed'] = date.isoformat(), True
    photos = report_photos(os.path.join(out, '..', 'photos.json'), rels[:-1])
    if photos is not None:
        rel['photos'] = photos
    path = os.path.join(out, rel['file'])
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    doc['release'] = rel
    doc['planner'] = [q for q in idx.get('planner', []) if q['date'] <= rel['dataDate']]  # its curve keeps the planner's figures as they are now
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    rels[-1] = rel
    with open(idx_path, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, indent=1)
    since = f"since Report {rels[-2]['no']} ({rels[-2]['dataDate']})" if len(rels) > 1 else 'from the start'
    print(f"Report {rel['no']} issued on {rel['date']}: the work {since} to {rel['dataDate']}, {len(photos or [])} site photos. It does not change "
          f"from now on; the next planner update starts the draft of Report {rel['no'] + 1}.")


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
    ap.add_argument('--weeks', type=int, choices=[1, 2, 3, 4], help='weeks to the next client update (needed for every release; not with --issue)')
    ap.add_argument('--date', help='release date (YYYY-MM-DD), default today in Riyadh; with --issue, the day the report is issued')
    ap.add_argument('--programme', default='programme.json')
    ap.add_argument('--prev', default='programme-prev.json',
                    help='first release only: the progress the first update is compared with')
    ap.add_argument('--dashboard', metavar='FILE',
                    help="the planner's plan dashboard data (the furah.html bundle) in place of --programme: its activities, overall figure "
                         "and weekly curve, with the planner's naming of the model's columns")
    ap.add_argument('--targets', metavar='FILE', help='baseline dates per activity, JSON {"dates": {id: [start, finish]}}, where the programme has none')
    ap.add_argument('--model', default='model.json')
    ap.add_argument('--take-model', action='store_true',
                    help='only put the model given with --model on the page: the issued reports keep the one they were issued with, the draft takes it')
    ap.add_argument('--keep-draft', action='store_true',
                    help='with --take-model: the draft keeps the model and the drawing it has too (when its PDF is out for approval)')
    ap.add_argument('--out', default='client/data')
    ap.add_argument('--replace', action='store_true', help='rewrite the latest release instead of adding one')
    ap.add_argument('--follow', action='store_true',
                    help="follow the planner's updates (15 Dec 2026): rewrite the draft of the next report with the new progress, or start it")
    ap.add_argument('--issue', action='store_true',
                    help='issue the draft as it stands, only when Nabhani says so (24 Dec 2026): Reports lists it, and it does not change any more')
    ap.add_argument('--amend', action='store_true',
                    help='change what the draft says beside the figures, with --remark, --remark-ar and --handover (31 Dec 2026)')
    ap.add_argument('--handover', choices=['baseline', 'plan'],
                    help="the handover's day: the recovery baseline's finish with the plan's own day as the forecast, or the plan's last day "
                         "(default: as in the release before)")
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
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date()
    date = dt.date.fromisoformat(a.date) if a.date else today
    if a.issue:
        if a.follow or a.replace or a.dashboard or a.weekly:
            sys.exit('--issue takes the draft as it stands: give it alone, with --date and --out at most.')
        issue(a.out, date)
        return
    if a.take_model:
        if a.follow or a.replace or a.dashboard or a.weekly:
            sys.exit('--take-model changes the model only: give it with --model and --out at most.')
        idx_path = os.path.join(a.out, 'releases.json')
        with open(idx_path, encoding='utf-8') as f:
            idx = json.load(f)
        body, rels = client_model(a.model), idx.get('releases', [])
        if not take_model(a.out, [r for r in rels if a.keep_draft or not r.get('draft')], body):
            sys.exit('The page has this model already.')
        if rels and rels[-1].get('draft'):
            if not a.keep_draft:
                draw_as_now(rels[-1])
            path = os.path.join(a.out, rels[-1]['file'])
            with open(path, encoding='utf-8') as f:
                doc = json.load(f)
            with open(path, 'w', encoding='utf-8') as f:
                json.dump({**doc, 'release': rels[-1]}, f, ensure_ascii=False, separators=(',', ':'))
        with open(idx_path, 'w', encoding='utf-8') as f:
            json.dump({**idx, 'modelBytes': len(body)}, f, ensure_ascii=False, indent=1)
        return
    if a.keep_draft:
        sys.exit('--keep-draft goes with --take-model.')
    a.remark = [x.strip() for x in a.remark if x.strip()]
    a.remark_ar = [x.strip() for x in a.remark_ar if x.strip()]
    if len(a.remark) > 5:
        sys.exit('The report shows 5 remarks at most.')
    if a.remark_ar and len(a.remark_ar) != len(a.remark):
        sys.exit('--remark-ar needs one Arabic remark for each --remark, in the same order.')
    if a.amend:
        if a.follow or a.replace or a.dashboard or a.weekly:
            sys.exit('--amend changes what the draft says only: give it with --remark, --remark-ar, --handover and --out at most.')
        if not a.remark and not a.handover:
            sys.exit('--amend needs --remark or --handover.')
        amend(a.out, a.remark, a.remark_ar, a.handover)
        return
    if a.weeks is None:
        sys.exit('--weeks is needed: the weeks to the next client update.')
    if a.headline_ar and not a.headline:
        sys.exit('--headline-ar needs --headline: the English sentence is the one the page falls back to.')
    if a.follow and a.replace:
        sys.exit('--follow decides by itself whether the latest release is rewritten: leave out --replace.')
    if a.planned is not None and a.actual is None:
        sys.exit('--planned needs --actual: the report compares the two.')
    for v in (a.actual, a.planned):
        if v is not None and not 0 <= v <= 100:
            sys.exit('--actual and --planned are percentages, 0 to 100.')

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

    os.makedirs(a.out, exist_ok=True)
    idx_path = os.path.join(a.out, 'releases.json')
    rels, idx = [], {}
    if os.path.exists(idx_path):
        with open(idx_path, encoding='utf-8') as f:
            idx = json.load(f)
        rels = idx.get('releases', [])
    base, kept = None, {}  # --follow: the update before this one, which the draft it rewrites holds, and the draft's cover
    hand = a.handover or (rels[-1].get('handover') if rels else None)  # the handover's day stays as the release before has it, until he says otherwise
    was = None  # --follow: the release before, with its days
    if a.follow and rels:
        with open(os.path.join(a.out, rels[-1]['file']), encoding='utf-8') as f:
            was = json.load(f)
    if a.follow and rels and rels[-1].get('draft'):
        top = rels[-1]
        if dt.date.fromisoformat(top['dataDate']) >= dd:
            sys.exit(f"Release {top['no']} already has the progress of {top['dataDate']}: nothing new to release.")
        base = progress_of(a.out, top)
        kept = {k: top[k] for k in ('cover',) if top.get(k)}
        rels = rels[:-1]
    elif not a.follow and not a.replace and rels and rels[-1].get('draft'):
        sys.exit(f"Release {rels[-1]['no']} is the draft of the next report: --follow rewrites it, --issue issues it.")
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

    # the progress this release is compared with: the update before it (the draft it rewrites, else the release before), or for
    # the first one the team's previous programme. The draft's report is compared with the report before it (since)
    since = progress_of(a.out, last) if last else None
    if base:
        prev = base
    elif last:
        prev = since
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
    keep_done(acts, was)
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
    if hand == 'baseline':
        rel['handover'] = 'baseline'
    if a.cover and a.cover.strip():
        rel['cover'] = a.cover.strip()
    elif kept.get('cover'):
        rel['cover'] = kept['cover']
    photos = None if a.follow else report_photos(os.path.join(a.out, '..', 'photos.json'), rels)
    if photos is not None:
        rel['photos'] = photos  # a draft shows every photo no report before it has: its own list is made when it is issued
    if a.follow:
        rel['draft'] = True
    draw_as_now(rel)
    finished = closed_ms(acts, prev, dd) if a.follow else []  # said only: a report is issued when Nabhani says so (16 Dec 2026)
    doc = {'release': rel, 'meta': meta, 'activities': acts, 'prev': prev}
    if a.follow and since and since['meta']['dataDateISO'] != prev['meta']['dataDateISO']:
        doc['since'] = since
    with open(os.path.join(a.out, rel['file']), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    rels.append(rel)

    body = client_model(a.model)
    take_model(a.out, [r for r in rels[:-1] if not r.get('draft')], body)
    with open(idx_path, 'w', encoding='utf-8') as f:
        json.dump({**idx, 'releases': rels, 'modelBytes': len(body)}, f, ensure_ascii=False, indent=1)  # other keys (finalLook) stay
    how = '' if not a.follow else ', draft, rewritten' if base else ', draft, started'
    against = f", the report with Report {last['no']} ({last['dataDate']})" if a.follow and last else ''
    print(f"Report {no}{how}: progress at {dd.isoformat()}, {len(acts)} activities, the page compared with {prev['meta']['dataDateISO']}{against}; "
          f"released {date.isoformat()}, next update {nxt.isoformat()} ({a.weeks} week{'' if a.weeks == 1 else 's'}).")
    if finished:
        print(f"Milestone{'s' if len(finished) > 1 else ''} {', '.join(finished)} finished in this update: a point where Report {no} could be issued "
              f"(--issue, only when Nabhani says so).")


if __name__ == '__main__':
    main()
