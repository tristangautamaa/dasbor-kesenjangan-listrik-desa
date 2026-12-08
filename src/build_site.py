"""Rakit halaman statis dari src/pages dengan header dan footer bersama."""
import os, re
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'site')
H = open(here + '/pages/_header.html').read(); F = open(here + '/pages/_footer.html').read()
for fn in ['index', 'metodologi', 'kamus-data', 'keterbatasan', 'sumber-lisensi']:
    s = open(f'{here}/pages/{fn}.html').read()
    key = {'index': 'index', 'metodologi': 'metodologi', 'kamus-data': 'kamus', 'keterbatasan': 'keterbatasan', 'sumber-lisensi': 'sumber'}[fn]
    h = H
    for k in ['index', 'metodologi', 'kamus', 'keterbatasan', 'sumber']:
        h = h.replace('{{c_%s}}' % k, 'aria-current="page"' if k == key else '')
    s = s.replace('{{HEADER}}', h).replace('{{FOOTER}}', F)
    s = s.replace('<link rel="stylesheet" href="style.css">', '<link rel="icon" href="data:,">\n<link rel="stylesheet" href="style.css">')
    open(f'{out}/{fn}.html', 'w').write(s)
print('halaman dirakit')
