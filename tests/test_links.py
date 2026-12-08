"""Cek tautan: semua href/src internal harus menghasilkan 200; tautan eksternal dicatat."""
import re, sys, urllib.request, urllib.parse
BASE = 'http://127.0.0.1:8765/'; pages = ['index.html', 'metodologi.html', 'kamus-data.html', 'keterbatasan.html', 'sumber-lisensi.html']
seen = set(); bad = []; ext = set()
def get(u):
    try:
        with urllib.request.urlopen(u) as r: return r.status, r.read().decode('utf-8', 'ignore')
    except Exception as e: return getattr(e, 'code', 0), ''
for p in pages:
    st, h = get(BASE + p)
    if st != 200: bad.append((p, st)); continue
    for m in re.finditer(r'(?:href|src)="([^"]+)"', h):
        u = m.group(1)
        if u.startswith(('#', 'data:', 'mailto:')): continue
        if u.startswith('http'): ext.add(u); continue
        full = urllib.parse.urljoin(BASE + p, u.split('#')[0])
        if full in seen: continue
        seen.add(full); s, _ = get(full)
        if s != 200: bad.append((u, s))
        if '#' in u:
            frag = u.split('#')[1]
            if frag and ('id="%s"' % frag) not in get(urllib.parse.urljoin(BASE + p, u.split('#')[0]))[1]: bad.append((u, 'fragmen hilang'))
    for m in re.finditer(r'href="#([^"]+)"', h):
        if ('id="%s"' % m.group(1)) not in h: bad.append((p + '#' + m.group(1), 'fragmen hilang'))
print('tautan internal diuji:', len(seen), '| eksternal:', sorted(ext), '| rusak:', bad)
sys.exit(1 if bad else 0)
