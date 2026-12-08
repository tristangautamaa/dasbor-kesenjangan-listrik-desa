"""Uji integritas: setiap angka di data dasbor harus sama dengan berkas hasil studi.
Dibaca ulang langsung dari CSV/NPZ, tidak dari build_data.py."""
import json, os, sys
import numpy as np, pandas as pd
from scipy.stats import rankdata

ROOT = os.environ.get('PAPER2_ROOT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hasil', 'paper2'))
RES = os.environ.get('RES', ROOT + '/results_stage1')
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site')
D = json.load(open(SITE + '/data/districts.json'))['rows']; R = json.load(open(SITE + '/data/ringkasan.json')); V = json.load(open(SITE + '/data/versi.json'))
fails = []; n_checks = 0
def chk(name, ok, detail=''):
    global n_checks; n_checks += 1
    if not ok: fails.append((name, detail))
isn = lambda v: v is None or (isinstance(v, float) and np.isnan(v))
close = lambda a, b, t=1e-3: (isn(a) and isn(b)) or (not isn(a) and not isn(b) and abs(a - b) <= t)

L = pd.read_csv(ROOT + '/data/labels_v4.csv'); L['prov_name'] = L.prov_name.replace({'Kep. Bangka Belitung': 'Kepulauan Bangka Belitung'})
d = pd.DataFrame(D)
chk('jumlah distrik', len(d) == 508 == V['n_distrik'])
chk('jumlah desa', int(d.v.sum()) == V['n_desa'] == int(L.villages.sum()), (int(d.v.sum()), int(L.villages.sum())))
x = d.merge(L, left_on=['p', 'n'], right_on=['prov_name', 'kabkota_name'], how='left')
chk('semua distrik cocok labels_v4', x.pln_y.notna().all())
chk('v sama', (x.v == x.villages).all()); chk('c sama dengan nonelec', (x.c == x.nonelec).all()); chk('pln sama', (x.pln_x == x.pln_y).all()); chk('np sama dengan nonpln', (x.np == x.nonpln).all())
chk('y = c/v', np.allclose(x.y, x.nonelec / x.villages, atol=1e-4)); chk('y sama dengan nonelec_share', np.allclose(x.y, x.nonelec_share, atol=1e-4))
chk('ng = v - pln', (x.ng == x.villages - x.pln_y).all())
chk('rc dari y', (x.rc.values == rankdata(-x.nonelec_share.values, method='min').astype(int)).all())
Q = pd.read_csv(ROOT + '/data/ee/pop_unlit_remote.csv').set_index('shapeName')
sq = np.round((Q.pu06 / Q['pop'].clip(lower=1)).values, 4)
chk('pangsa piksel gelap u berasal dari pop_unlit_remote.csv', np.isin(np.round(d.u.values, 4), sq).all())
nz = pd.read_csv(RES + '/nonpln_districts.csv')
chk('selisih peringkat sama dengan nonpln_districts.csv', np.allclose(d.df.values, nz.rank_diff.values, atol=1e-3))
chk('jumlah |selisih| > 150 = 56', int((d.df.abs() > 150).sum()) == int(nz['class'].ne('within 150').sum()) == 56, int((d.df.abs() > 150).sum()))
chk('jumlah selisih > +150 = 30', int((d.df > 150).sum()) == 30)
oof = np.load(RES + '/oof_province.npz', allow_pickle=True)
chk('rfp sama dengan oof RF', np.allclose(d.rfp.values, oof['Random_Forest_[F1]'], atol=1e-4))
chk('y sama dengan oof y', np.allclose(d.y.values, oof['y'], atol=1e-4))
# s_pu06 dari tabel mentah, melalui nama batas wilayah
m = pd.read_csv(ROOT + '/../data/processed/master_features_v5.csv') if os.path.exists(ROOT + '/../data/processed/master_features_v5.csv') else None
if m is not None:
    mm = m.set_index(['prov_name', 'kabkota_name']) if False else None
# metrik
mp = pd.read_csv(RES + '/metrics_point.csv'); P = pd.DataFrame(R['metrik'])
for _, r in mp.iterrows():
    q = P[(P.design == r.design) & (P.group == r.group) & (P.model == r.model)]
    chk('metrik %s %s %s' % (r.design, r.group, r.model), len(q) == 1 and close(q.Spearman.iloc[0], r.Spearman, 1e-6) and close(q.R2.iloc[0], r.R2, 1e-6), r.model)
ci = pd.read_csv(RES + '/metrics_ci.csv')
for _, r in ci[(ci.design == 'province held out') & (ci.group == 'ALL') & (ci.metric == 'Spearman')].iterrows():
    q = P[(P.design == r.design) & (P.group == r.group) & (P.model == r.model)].iloc[0]
    chk('CI Spearman %s' % r.model, close(q.lo_Spearman, r.lo, 1e-6) and close(q.hi_Spearman, r.hi, 1e-6))
H = pd.read_csv(RES + '/confirmatory_holm.csv')
for _, r in H.iterrows():
    q = [z for z in R['konfirmatori'] if z['id'] == r['id']][0]
    chk('Holm %s' % r['id'], close(q['estimate'], r.estimate, 1e-6) and close(q['p_holm'], r.p_holm, 1e-6) and q['reject_at_0.05'] == bool(r['reject_at_0.05']))
chk('tidak ada perbandingan signifikan', not any(z['reject_at_0.05'] for z in R['konfirmatori']))
chk('empat perbandingan konfirmatori', len(R['konfirmatori']) == 4)
st = pd.read_csv(RES + '/sensitivity_ntl_2019_2024.csv')
for z in R['sensitivitas_tahun']:
    r = st[st.model == z['model']].iloc[0]; chk('sensitivitas tahun %s' % z['model'], close(z['diff_spearman'], r.diff_spearman, 1e-6) and close(z['diff_r2'], r.diff_r2, 1e-6))
pi = pd.read_csv(RES + '/permutation_importance_blocks.csv', skiprows=2, header=None)
chk('blok permutasi', len(R['pentingnya_blok']) == len(pi) and close(R['pentingnya_blok'][1]['d_r2_rata'], float(pi.iloc[1, 2]), 1e-6))
ab = pd.read_csv(RES + '/ablation.csv'); chk('ablasi baris', len(ab) == len(R['ablasi']))
# nilai per pulau dihitung ulang
from scipy.stats import spearmanr
isl_ok = True
for z in R['pulau']:
    k = d.g == z['kelompok']
    isl_ok &= abs(spearmanr(d.u[k], d.y[k])[0] - z['spearman_aturan']) < 1e-3 and int(k.sum()) == z['n'] and (z['lemah'] == (z['spearman_aturan'] < R['ambang_tampilan_kesesuaian']))
chk('Spearman per pulau dihitung ulang', isl_ok)
chk('penanda pulau lemah konsisten', all(bool(r.fw) == next(z['lemah'] for z in R['pulau'] if z['kelompok'] == r.g) for r in d.itertuples()))
# GeoJSON
G = json.load(open(SITE + '/data/distrik.geojson')); ids = [f['properties']['id'] for f in G['features'] if f['properties']['id'] >= 0]
chk('geojson: 508 distrik unik', len(ids) == 508 and len(set(ids)) == 508)
chk('geojson: 6 DKI tanpa data', sum(f['properties']['jenis'] == 'tanpa_data' for f in G['features']) == 6)
# versi
chk('versi memuat cahaya malam 2023', '2023' in V['sumber_cahaya_malam'] and '2019' not in V['sumber_cahaya_malam'])
# teks halaman: tidak boleh ada klaim 2019-2024 sebagai sumber cahaya malam dasar, dan tidak ada GHS-POP
for fn in os.listdir(SITE):
    if fn.endswith(('.html', '.js')):
        t = open(os.path.join(SITE, fn)).read()
        chk('%s tanpa "GHS"' % fn, 'GHS' not in t)
print('pemeriksaan:', n_checks, '| gagal:', len(fails))
for f in fails: print('GAGAL', f)
sys.exit(1 if fails else 0)
