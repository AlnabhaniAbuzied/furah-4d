"""Add the design's planting to the client page's Final look (arc.json): the trees, shrubs and ground cover of the
architectural model, in light copies.

The Revit families are drawn leaf by leaf (3.4 million triangles for 100 plants on 24 Dec 2026), far too much for a web
page, and every plant of one kind is the same shape turned and moved. So each kind is kept once, simplified (a leaf that is
a flat plate becomes a few triangles, a stem a few steps along its length; a dense shrub keeps some of its leaves, a little larger), and
each plant is one line: its kind, place and turn. The colours are the model's own.

Like arc.json itself this is the client's design: the output never goes in this public repository.

  python3 client/tools/plants_build.py <export dir> <arc.json>      (after arc_build.py; needs numpy, scipy, fast-simplification)
"""
import base64, gzip, json, math, os, random, struct, sys
from collections import OrderedDict

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

UNIT = 0.0001          # a kind's own coordinates: 0.1 mm from its lowest corner (uint16, up to 6.5 m)
TREE = 2000            # triangles a kind may have: a tree stands alone, the shrubs come by the dozen
SHRUB = lambda n: min(1600, max(850, 13000 // n))


def welded(pos, idx):
    u, inv = np.unique(np.round(pos, 4), axis=0, return_inverse=True)
    f = inv.ravel()[idx]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return u, f


def pieces(u, f):
    """The loose pieces of a mesh (each leaf, each stem): their own vertices and triangles."""
    n = len(u)
    g = coo_matrix((np.ones(2 * len(f)), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n))
    k, lab = connected_components(g, directed=False)
    out = []
    for c in range(k):
        t = f[lab[f[:, 0]] == c]
        if not len(t):
            continue
        ids, inv = np.unique(t, return_inverse=True)
        out.append((u[ids], inv.reshape(-1, 3)))
    return out


def plate(v, f, m):
    """A leaf made as a flat plate (an outline pushed out by its thickness): its outline halfway between the two faces, with m corners at
    the most. None when the piece is no such plate."""
    n2 = len(v)
    if n2 % 2 or n2 > 200 or len(f) != 2 * n2 - 4:
        return None
    c = v.mean(0)
    _, _, ax = np.linalg.svd(v - c)
    h = (v - c) @ ax[2]
    if np.ptp(h) > 0.3 * np.ptp((v - c) @ ax[1]):  # a drum or a block, not a leaf
        return None
    top = h > 0
    if top.sum() * 2 != n2:
        return None
    cap = f[top[f].all(1)]
    if len(cap) != n2 // 2 - 2:
        return None
    edges = {}
    for a, b, d in cap:
        for p, q in ((a, b), (b, d), (d, a)):
            edges[(p, q)] = 1
    nxt = {p: q for (p, q) in edges if (q, p) not in edges}
    loop = [next(iter(nxt))]
    while len(loop) <= n2 and nxt.get(loop[-1]) not in (None, loop[0]):
        loop.append(nxt[loop[-1]])
    if len(loop) != n2 // 2:
        return None
    w = np.array([v[i] - ax[2] * h[i] + ax[2] * (h[top].mean() + h[~top].mean()) / 2 for i in loop])
    while len(w) > m:  # drop the corner that changes the outline least
        a, b = np.roll(w, 1, 0), np.roll(w, -1, 0)
        w = np.delete(w, np.linalg.norm(np.cross(a - w, b - w), axis=1).argmin(), 0)
    return w, ears(np.c_[(w - c) @ ax[0], (w - c) @ ax[1]])


def ears(p):
    """The triangles of a small outline (ear clipping)."""
    ids = list(range(len(p)))
    area = sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in ids)
    if area < 0:
        ids.reverse()
    cr = lambda a, b, c: (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0])
    out = []
    while len(ids) > 3:
        for k in range(len(ids)):
            a, b, c = ids[k - 1], ids[k], ids[(k + 1) % len(ids)]
            if cr(a, b, c) > 0 and not any(cr(a, b, q) >= 0 and cr(b, c, q) >= 0 and cr(c, a, q) >= 0 for q in ids if q not in (a, b, c)):
                out.append((a, b, c)); ids.pop(k); break
        else:
            out.extend((ids[0], ids[k], ids[k + 1]) for k in range(1, len(ids) - 1)); return np.array(out)
    out.append(tuple(ids))
    return np.array(out)


def strip(v, f, n):
    """A stem, a blade or a small tuft with n triangles at the most: its points gathered in a few steps along its length and across its
    width (each at the middle of the points it stands for, so a bend stays; the outer ones at its ends and edges, so it keeps its size),
    and the two sides of a thin piece as one."""
    c = v.mean(0)
    _, _, ax = np.linalg.svd(v - c, full_matrices=False)
    q = (v - c) @ ax.T
    lo, ext = q.min(0), np.maximum(np.ptp(q, axis=0), 1e-6)
    best = None
    for k in range(2, 24):
        cell = ext[0] / k
        n2, n3 = int(min(k, max(2, round(ext[1] / cell)))), int(min(k, max(1, round(ext[2] / cell))))
        ij = np.minimum(((q - lo) / ext * [k, n2, n3]).astype(int), [k - 1, n2 - 1, n3 - 1])
        ids, inv = np.unique(ij[:, 0] * 10000 + ij[:, 1] * 100 + ij[:, 2], return_inverse=True)
        inv = inv.ravel()
        w = np.stack([np.bincount(inv, q[:, a], len(ids)) / np.bincount(inv, minlength=len(ids)) for a in range(3)], 1)
        i1, i2 = ids // 10000, ids // 100 % 100
        for a, i, m in ((0, i1, k), (1, i2, n2)):
            low, high = np.full(len(ids), 1e9), np.full(len(ids), -1e9)
            np.minimum.at(low, inv, q[:, a]); np.maximum.at(high, inv, q[:, a])
            w[:, a] = np.where(i == 0, low, np.where(i == m - 1, high, w[:, a]))
        w = c + w @ ax
        g = inv[f]
        g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
        _, one = np.unique(np.sort(g, axis=1), axis=0, return_index=True)
        g = g[np.sort(one)]
        if len(g) and (best is None or len(g) <= n):
            best = (w, g)
        if len(g) > n:
            break
    return best or (v, f[:0])


def fewer(v, f, n, thin):
    """A stem or a thick leaf with about n triangles: a quadric simplification, or steps along it when that stops short (thin: always)."""
    if len(f) <= n:
        return v, f
    if not thin:
        import fast_simplification as fs
        q, g = fs.simplify(v.astype(np.float32), f.astype(np.int32), target_count=max(4, int(n)), agg=7)
        g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
        if 0 < len(g) <= 1.6 * n:
            return q.astype(float), g
    return strip(v, f, n)


def light(parts, budget, rnd, thin):
    """One plant within its budget of triangles: [(colour, vertices, triangles)] by material."""
    flat, thick = [], []
    for col, pos, idx in parts:
        for v, f in pieces(*welded(pos, idx)):
            big = np.ptp(v, axis=0).max()
            p = plate(v, f, 3 if big < 0.022 else 4 if big < 0.12 else 5)
            (flat if p else thick).append((col, *(p or (v, f)), v))
    # stems and thick leaves: by their size, up to half of the budget (all of it when there are no plates)
    nflat = sum(len(f) for _, _, f, _ in flat)
    room = budget * (0.45 if nflat else 1.0)
    size = [np.linalg.norm(np.ptp(v0, axis=0)) for _, _, _, v0 in thick]
    out = []
    for (col, v, f, _), s in zip(thick, size):
        v, f = fewer(v, f, max(6, room * s / max(1e-9, sum(size))), thin)
        if len(f):
            out.append((col, v, f))
    left = budget - sum(len(f) for _, _, f in out)
    keep = min(1.0, max(0.3, left / max(1, nflat)))
    by = OrderedDict()
    for x in flat:
        by.setdefault(x[0], []).append(x)
    for col, list_ in by.items():  # of each colour the same share, spread over the plant
        n = max(min(3, len(list_)), round(keep * len(list_)))
        rnd.shuffle(list_)
        for _, v, f, _ in list_[:n]:
            out.append((col, wider(v, min(2.2, len(list_) / n)), f))
    return out


def wider(v, k):
    """A leaf that stands for k leaves: as much larger. A long one only grows wider."""
    if k <= 1.001:
        return v
    c = v.mean(0)
    _, _, ax = np.linalg.svd(v - c, full_matrices=False)
    q = (v - c) @ ax.T
    e = np.ptp(q, axis=0)
    q *= [1, k, 1] if e[0] > 2.5 * e[1] else [math.sqrt(k)] * 2 + [1]
    return c + q @ ax


def centre_of(parts):
    """The middle of a plant's surface: the same for the same plant, however it is turned."""
    a = c = 0
    for _, pos, idx in parts:
        t = pos[idx]
        w = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
        a += w.sum(); c = c + (t.mean(1) * w[:, None]).sum(0)
    return c / a


def turn_of(a, b, ca, cb):
    """How plant b is turned (radians) against plant a of the same kind, and how well they match (m)."""
    rs = np.random.RandomState(7)
    pa = np.vstack([p for _, p, _ in a]) - ca
    pb = np.vstack([p for _, p, _ in b]) - cb
    s = pa[rs.choice(len(pa), min(700, len(pa)), replace=False)]
    tree = cKDTree(pb)
    def err(th):
        c, n = math.cos(th), math.sin(th)
        return tree.query(np.c_[s[:, 0] * c - s[:, 1] * n, s[:, 0] * n + s[:, 1] * c, s[:, 2]])[0].mean()
    best = min((err(math.radians(d)), math.radians(d)) for d in range(0, 360, 3))
    step = math.radians(1.5)
    while step > 1e-4:
        best = min(best, (err(best[1] - step), best[1] - step), (err(best[1] + step), best[1] + step)); step /= 2
    return best[1], best[0]


def main(src, out):
    info = json.load(open(os.path.join(src, 'ARC_info.json'), encoding='utf-8'))
    mats = info['materials']
    kinds = OrderedDict()
    for line in gzip.open(os.path.join(src, 'ARC.ndjson.gz'), 'rt', encoding='utf-8'):
        if '"Planting"' not in line[:400]:
            continue
        r = json.loads(line)
        if r['cat'] != 'Planting':
            continue
        parts = []
        for p in r['parts']:
            c = mats[p['m']].get('rgb') or [96, 128, 72]
            parts.append(((c[0] << 16) | (c[1] << 8) | c[2], np.array(p['pos'], float).reshape(-1, 3), np.array(p['idx'], int).reshape(-1, 3)))
        kinds.setdefault((r['fam'], r['type']), []).append(parts)
    vb, ib, kout, at, worst, shown = bytearray(), bytearray(), [], [], 0.0, 0
    for k, ((fam, typ), plants) in enumerate(sorted(kinds.items())):
        rnd = random.Random(24 + k)
        first = plants[0]
        ca = centre_of(first)
        tree = '_TR' in fam.upper()
        lp = light(first, TREE if tree else SHRUB(len(plants)), rnd, not tree)
        lo = np.vstack([v for _, v, _ in lp]).min(0)
        runs, nv, ni, base = [], 0, 0, len(vb)
        ibase = len(ib)
        for col in OrderedDict.fromkeys(c for c, _, _ in lp):
            n0 = nv
            for c, v, f in lp:
                if c != col:
                    continue
                q = np.round((v - lo) / UNIT).astype(int)
                assert q.min() >= 0 and q.max() < 65536 and nv + len(v) < 65536
                vb += q.astype('<u2').tobytes(); ib += (f + nv).astype('<u2').tobytes()
                nv += len(v); ni += f.size
            runs.append([nv - n0, col])
        while len(vb) % 4: vb += b'\0'
        while len(ib) % 4: ib += b'\0'
        kout.append({'vb': base, 'vn': nv, 'ib': ibase, 'in': ni, 'c': runs, 'o': [round(float(x), 4) for x in lo - ca]})
        for p in plants:  # where each stands: the middle of its surface, and its turn
            cb = centre_of(p)
            th, e = (0.0, 0.0) if p is first else turn_of(first, p, ca, cb)
            worst = max(worst, e)
            at.append([k, round(float(cb[0]), 3), round(float(cb[1]), 3), round(float(cb[2]), 3), round(math.degrees(th) % 360, 1)])
        shown += ni // 3 * len(plants)
        print('%-40s %3d plants, %6d triangles in the model, %5d here' % (fam, len(plants), sum(len(i) for _, _, i in first), ni // 3))
    doc = json.load(open(out, encoding='utf-8'))
    doc['plants'] = {'unit': UNIT, 'kinds': kout, 'at': at, 'posBytes': len(vb), 'bin': base64.b64encode(bytes(vb + ib)).decode('ascii')}
    with open(out, 'w') as fh:
        json.dump(doc, fh, separators=(',', ':'))
    print(json.dumps({'kinds': len(kout), 'plants': len(at), 'trianglesShown': shown, 'worstMatch_m': round(worst, 4), 'bytes': os.path.getsize(out)}))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
