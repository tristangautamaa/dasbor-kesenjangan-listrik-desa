"""Uji fungsi antarmuka dengan Playwright: pencarian kustom, filter pulau, banding, status seragam, papan ketik."""
import json, sys
from playwright.sync_api import sync_playwright
B = 'http://127.0.0.1:8765/'; fails = []
def chk(n, ok, d=''):
    if not ok: fails.append((n, d))
import os
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'data', 'districts.json')))['rows']
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(locale='id-ID'); pg = ctx.new_page(); pg.goto(B + 'index.html'); pg.wait_for_load_state('networkidle')
    chk('508 jalur peta', pg.locator('#map1 path[data-i]').count() == 508, pg.locator('#map1 path[data-i]').count())
    chk('tabel awal 508 baris', pg.locator('#all tbody tr').count() == 508)
    pg.click('#tchips [data-tg="Papua"]'); exp = sum(1 for d in D if d['g'] == 'Papua')
    chk('filter pulau Papua', pg.locator('#all tbody tr').count() == exp, (pg.locator('#all tbody tr').count(), exp))
    chk('tidak ada fitur unduh CSV', pg.locator('#csv').count() == 0 and 'CSV' not in pg.inner_text('main'))
    pg.click('#tchips [data-tg=""]'); pg.fill('#tsearch', 'tambrauw'); chk('cari tabel 1 hasil', pg.locator('#all tbody tr').count() == 1, pg.locator('#all tbody tr').count())
    pg.fill('#tsearch', '')
    pg.fill('#search', 'tambr'); chk('combobox terbuka', pg.locator('#search').get_attribute('aria-expanded') == 'true' and pg.locator('.cbl:visible [role=option]').count() >= 1)
    pg.keyboard.press('Enter'); chk('combobox pilih lewat papan ketik', 'Tambrauw' in pg.inner_text('#card h3'))
    pg.fill('#search', 'zzzz'); chk('combobox tidak ditemukan', 'Tidak ditemukan' in pg.inner_text('.cbl:visible'))
    pg.fill('#search', 'Asmat, Papua Selatan'); pg.dispatch_event('#search', 'change')
    chk('kartu Asmat', 'Asmat' in pg.inner_text('#card h3'))
    chk('kartu memuat desa', 'desa' in pg.inner_text('#card'))
    pg.click('[data-layer="unlit"]'); chk('lapisan berganti', 'area gelap' in pg.inner_text('#layerNote').lower())
    chk('legenda wilayah kurang akurat', 'kurang akurat' in pg.inner_text('#legend'))
    chk('bandingkan 2 kartu', pg.locator('#cmp > div').count() == 2)
    pg.fill('#share', '20'); chk('daftar pendek terisi', 'dari' in pg.inner_text('#rate'))
    chk('koma desimal', ',' in pg.inner_text('#card') and '0.99' not in pg.inner_text('#card'))
    chk('status pulau seragam (pil)', pg.locator('#islandTable .pill.warn').count() == 2 and pg.locator('#islandTable .pill').count() == 7, pg.locator('#islandTable .pill').count())
    chk('kelas empat kabupaten/kota berupa pil', pg.locator('#four .pill').count() == 4)
    chk('judul bagian', all(t in pg.inner_text('main') for t in ['Machine Learning Models', 'Priority List', 'Area Gelap']) and 'Daftar pendek' not in pg.inner_text('main'))
    pg.goto(B + 'index.html'); pg.keyboard.press('Tab'); chk('tautan lewati menerima fokus pertama', pg.evaluate('document.activeElement.className') == 'skip')
    pg.goto(B + 'metodologi.html'); pg.wait_for_load_state('networkidle')
    t = pg.inner_text('main'); chk('metodologi: Holm tidak signifikan', 'tidak satu pun' in t.lower())
    chk('metodologi: RF tidak mengungguli', 'tidak mengungguli' in t)
    chk('metodologi: ketergantungan kuat', 'Ketergantungan kuat, kebutuhan lebih lemah' in t)
    chk('metodologi: 2023', '2023' in t and 'tidak tercatat' in t)
    pg.goto(B + 'keterbatasan.html'); chk('UAT tujuan sekunder, hasil belum dilaporkan', 'belum dilaporkan' in pg.inner_text('main') and 'purposif' in pg.inner_text('main'))
    chk('pernyataan alat penyaringan dan DKI di Keterbatasan', 'Alat penyaringan, bukan alat pengukuran' in pg.inner_text('main') and 'DKI Jakarta' in pg.inner_text('main'))
    pg.goto(B + 'sumber-lisensi.html'); s = pg.inner_text('main')
    chk('sumber: lisensi dan peringatan', 'CC BY 4.0' in s and 'CC BY 3.0 IGO' in s and 'bukan penentu' in s and 'Cara mengutip' in s)
    b.close()
print('uji UI gagal:', fails); sys.exit(1 if fails else 0)
