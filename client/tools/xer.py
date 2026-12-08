# Read a Primavera P6 XER file into {table: [row dicts]}. Usage: python3 -I xer.py file.xer
import sys, json
def read_xer(path):
    raw = open(path, 'rb').read()
    for enc in ('utf-8', 'cp1252', 'latin-1'):
        try: text = raw.decode(enc); break
        except UnicodeDecodeError: continue
    tables, cur, fields = {}, None, None
    for line in text.split('\n'):
        line = line.rstrip('\r')
        if line.startswith('%T\t'): cur = line[3:].strip(); tables[cur] = []; fields = None
        elif line.startswith('%F\t'): fields = line[3:].split('\t')
        elif line.startswith('%R\t') and cur and fields:
            vals = line[3:].split('\t'); vals += [''] * (len(fields) - len(vals))
            tables[cur].append(dict(zip(fields, vals)))
    return tables, enc
if __name__ == '__main__':
    t, enc = read_xer(sys.argv[1])
    print('encoding', enc)
    for k, v in t.items(): print(k, len(v), list(v[0].keys())[:60] if v else '')
