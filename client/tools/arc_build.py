"""Build the client page's "Final look" model (arc.json) from the ARC export (ARC.ndjson.gz + ARC_info.json).

The export comes from an export script kept with the project files, run in Revit on the ARC model linked in the open STR model
(read only). This keeps what shows from outside and the floors inside the rooms (seen when the page cuts the villa at a
floor), groups the triangles by look (stone, render, glass, frames, roof,
paving, planting...) and writes them like model.json: positions as millimetres from an origin (uint16) and indices.

The architectural design is private to the client: arc.json must not be committed to this public repository in
plain form. Keep it outside the repo until the page has the client code (the code encrypts it).

  python3 -I client/tools/arc_build.py <export dir> <out arc.json>
"""
import base64, gzip, json, os, struct, sys
from collections import OrderedDict

ORIGIN = (-24.0, -4.0, -7.0)   # metres, Revit project coordinates (same frame as model.json); unit 1 mm
UNIT = 0.001
ORDER = ['stone', 'render', 'block', 'roof', 'gravel', 'paving', 'epoxy', 'grass', 'earth', 'wood', 'concrete',
         'frame', 'lattice', 'glass']

def drop_element(r):
    cat, fam, typ = r['cat'], (r.get('fam') or ''), (r.get('type') or '')
    u = (fam + ' : ' + typ).upper()
    if cat == 'Toposolid': return True                       # the street ground: the page draws its own from the survey
    if cat == 'Floors' and 'PATHWAY' in u: return True       # the pavement: the page draws it
    if cat == 'Doors' and ('WITH EXTRUSION' in u or ' D2.' in u): return True   # room doors
    if cat == 'Railings': return True
    if cat == 'Planting': return True                        # drawn leaf by leaf in the model: plants_build.py makes light copies
    return False

def drop_material(name):
    u = (name or '').upper()
    return 'STAINLESSSTEEL' in u or 'KEYWAY' in u or 'RUBBER' in u   # handles, locks and seals: too small to see

def look(name, r):
    u = (name or '').upper(); cat = r['cat']; t = ((r.get('fam') or '') + ' ' + (r.get('type') or '')).upper()
    if 'GLASS' in u: return 'glass'
    if 'PENTAGON STONE' in u or 'STONE CLADDING' in u or 'PAINTED FACADE FINISH' in u: return 'stone'
    if 'GRAVEL' in u: return 'gravel'
    if 'GRASS' in u: return 'grass'
    if u == 'EARTH': return 'earth'
    if 'TRAVERTINE' in u or 'PORCELAIN' in u or 'FLOOR_PLAIN' in u or 'PRECAST THRESHOLD' in u: return 'paving'
    if 'EPOXY' in u: return 'epoxy'
    if any(s in u for s in ('MICROCEMENT', 'SCREED', 'WATERPROOF', 'PRIMER', 'FOAM CONCRETE', 'PVC LINING')): return 'roof'
    if any(s in u for s in ('TEAK', 'PLYWOOD', 'TIMBER', 'HONEYCOMB')): return 'wood'
    if 'D702 NONHOST PAINT' in u: return 'lattice'             # the main gate's screen, painted white
    if any(s in u for s in ('ALUMIN', 'STEEL', 'FAKRO', 'HARDWARE', 'SUBFRAME', 'D702')): return 'frame'
    if 'CMU' in u: return 'block'
    if 'CONC' in u: return 'concrete'
    if any(s in u for s in ('PLASTER', 'MORTAR', 'CEMENT BOARD', 'CEILING', 'INSULATION')): return 'render'
    # no material of its own: go by the element
    if cat == 'Walls': return 'stone' if 'STONE' in t else 'render'
    if cat in ('Windows', 'Doors'): return 'frame'
    if cat == 'Floors': return 'paving'
    return 'render'

def main(src, out):
    info = json.load(open(os.path.join(src, 'ARC_info.json'), encoding='utf-8'))
    mats = info['materials']
    groups = OrderedDict((k, ([], [])) for k in ORDER)
    stats = {}
    for line in gzip.open(os.path.join(src, 'ARC.ndjson.gz'), 'rt', encoding='utf-8'):
        r = json.loads(line)
        if drop_element(r): continue
        for p in r['parts']:
            name = mats[p['m']].get('name') if p['m'] < len(mats) else None
            if drop_material(name): continue
            k = look(name, r)
            pos, idx = groups[k]
            base = len(pos) // 3
            pos.extend(p['pos']); idx.extend(base + i for i in p['idx'])
            stats[k] = stats.get(k, 0) + len(p['idx']) // 3
    # quantise and pack: one vertex block and one index block per look, uint16 positions, uint16 or uint32 indices
    vbuf = bytearray(); ibuf = bytearray(); classes = []; vtotal = 0; itotal = 0
    lo = [1e9] * 3; hi = [-1e9] * 3
    for k, (pos, idx) in groups.items():
        if not idx: continue
        vn = len(pos) // 3
        for i in range(0, len(pos), 3):
            q = []
            for a in range(3):
                v = pos[i + a]; lo[a] = min(lo[a], v); hi[a] = max(hi[a], v)
                n = int(round((v - ORIGIN[a]) / UNIT))
                if not 0 <= n <= 65535: raise SystemExit('outside the uint16 range: %s %.3f' % ('xyz'[a], v))
                q.append(n)
            vbuf += struct.pack('<3H', *q)
        wide = vn > 65535
        ib = len(ibuf)                                      # this look's indices start here (each block padded to 4 bytes)
        ibuf += struct.pack('<%d%s' % (len(idx), 'I' if wide else 'H'), *idx)
        if len(ibuf) % 4: ibuf += b'\0' * (4 - len(ibuf) % 4)
        classes.append({'k': k, 'vo': vtotal, 'vn': vn, 'ib': ib, 'in': len(idx), 'w': 4 if wide else 2})
        vtotal += vn; itotal += len(idx)
    if len(vbuf) % 4: vbuf += b'\0' * (4 - len(vbuf) % 4)
    head = {'version': 1, 'origin': list(ORIGIN), 'unit': UNIT, 'vertexCount': vtotal, 'indexCount': itotal,
            'posBytes': len(vbuf), 'classes': classes}
    meta = {'levels': info.get('levels'), 'from': 'ARC model, Revit link save %s' % info.get('linkSaves'),
            'fileDate': info.get('fileDate'), 'exported': info.get('exported'),
            'bounds': [round(v, 3) for v in lo + hi]}
    doc = {'header': head, 'info': meta, 'bin': base64.b64encode(bytes(vbuf + ibuf)).decode('ascii')}
    with open(out, 'w') as fh: json.dump(doc, fh, separators=(',', ':'))
    print(json.dumps({'tris': stats, 'vertices': vtotal, 'bytes': os.path.getsize(out), 'bounds': meta['bounds']}))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
