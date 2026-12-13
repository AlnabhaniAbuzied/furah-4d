#!/usr/bin/env python3
"""Make a client update (a release) of the client page from the team 5D's programme.

The client page shows the latest release in client/data/, so the team 5D can update
programme.json every week while the client sees a new update only when one is
released (every 2 or 4 weeks, after Nabhani's OK). Each release keeps the progress
of the release before it, for "Finished since" and "Since the last update", and
every release stays on the page as a report the client can open and print.

Run from the repo root:
  python3 -I client/tools/release.py --weeks 2
  python3 -I client/tools/release.py --weeks 2 --replace     # redo the latest release (before it is published)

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

KEEP_META = ['dataDate', 'dataDateISO', 'blFinish', 'blFinishISO']
KEEP_ACT = ['id', 'name', 'act', 'start', 'finish', 'tStart', 'tFinish']
# what client/app.js reads from each model element
KEEP_EL = ['id', 'c', 't', 'w', 'l', 'vo', 'vn', 'io', 'in']
# the activities the client page counts (the same test as msOfAct in client/app.js)
CLIENT_ACT = re.compile(r'^FUR\.M\.(M|E|P)\.|^FUR\.M\.C\.GE\.HND\.|^FUR\.M\.C\.SB\.|^FUR\.M\.C\.SP\.(B1|GF|1ST|2ND|RF)\.')


def data_date(meta):
    if meta.get('dataDateISO'):
        return dt.date.fromisoformat(meta['dataDateISO'][:10])
    for fmt in ('%d-%b-%y', '%d-%b-%Y'):
        try:
            return dt.datetime.strptime(meta['dataDate'].strip(), fmt).date()
        except (KeyError, ValueError):
            pass
    sys.exit('The programme has no readable data date.')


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


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--weeks', type=int, choices=[1, 2, 3, 4], required=True,
                    help='weeks to the next client update; also the look-ahead the page shows')
    ap.add_argument('--date', help='release date (YYYY-MM-DD), default today in Riyadh')
    ap.add_argument('--programme', default='programme.json')
    ap.add_argument('--prev', default='programme-prev.json',
                    help='first release only: the progress the first update is compared with')
    ap.add_argument('--model', default='model.json')
    ap.add_argument('--out', default='client/data')
    ap.add_argument('--replace', action='store_true', help='rewrite the latest release instead of adding one')
    ap.add_argument('--headline', help="Today's sentence for this update, in place of the one the page writes from the plan")
    ap.add_argument('--headline-ar', help='the same sentence in Arabic (needs --headline)')
    a = ap.parse_args()
    if a.headline_ar and not a.headline:
        sys.exit('--headline-ar needs --headline: the English sentence is the one the page falls back to.')

    with open(a.programme, encoding='utf-8') as f:
        P = json.load(f)
    dd = data_date(P['meta'])
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date()
    date = dt.date.fromisoformat(a.date) if a.date else today

    os.makedirs(a.out, exist_ok=True)
    idx_path = os.path.join(a.out, 'releases.json')
    rels, idx = [], {}
    if os.path.exists(idx_path):
        with open(idx_path, encoding='utf-8') as f:
            idx = json.load(f)
        rels = idx.get('releases', [])
    if a.replace and rels:
        rels = rels[:-1]
    last = rels[-1] if rels else None
    if last and dt.date.fromisoformat(last['dataDate']) >= dd:
        sys.exit(f"Release {last['no']} already has the progress of {last['dataDate']}: nothing new to release (use --replace to redo it).")

    # the progress this release is compared with: the release before it, or for the first one the team's previous programme
    if last:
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
    acts = [{**{k: r.get(k) for k in KEEP_ACT}, 'w': round(100 * float(r.get('cost') or 0) / total, 5)} for r in src]
    meta = {k: P['meta'][k] for k in KEEP_META if P['meta'].get(k)}
    meta['dataDateISO'] = dd.isoformat()
    rel = {'no': no, 'file': f'release-{no:03d}.json', 'dataDate': dd.isoformat(), 'date': date.isoformat(), 'next': nxt.isoformat(), 'weeks': a.weeks}
    if a.headline and a.headline.strip():  # the client reads it as written: one plain sentence, approved with the update
        rel['headline'] = a.headline.strip()
        if a.headline_ar and a.headline_ar.strip():
            rel['headlineAr'] = a.headline_ar.strip()
    doc = {'release': rel, 'meta': meta, 'activities': acts, 'prev': prev}
    with open(os.path.join(a.out, rel['file']), 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    rels.append(rel)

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
    print(f"Release {no}: progress at {dd.isoformat()}, {len(acts)} activities, compared with {prev['meta']['dataDateISO']}; "
          f"released {date.isoformat()}, next update {nxt.isoformat()} ({a.weeks} weeks).")


if __name__ == '__main__':
    main()
