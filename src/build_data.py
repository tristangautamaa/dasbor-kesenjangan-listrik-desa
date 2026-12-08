"""Bangun semua data dasbor dari berkas hasil (satu-satunya sumber angka).

Pakai:  python3 build_data.py [folder_hasil] [folder_keluaran]
Tidak ada angka yang diketik tangan. Setiap angka berasal dari berkas CSV/NPZ di folder hasil,
dari labels_v4.csv, master_features_v5.csv, pop_unlit_remote.csv, atau district_Z.csv.
"""
import os, sys, json, hashlib, datetime
import numpy as np, pandas as pd
from scipy.stats import rankdata, spearmanr

ROOT = os.environ.get('PAPER2_ROOT', '/home/claude/run/paper2_electricity_access')
RES = sys.argv[1] if len(sys.argv) > 1 else ROOT + '/results_stage1'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'data')
os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, ROOT + '/code')
os.environ.setdefault('PAPER2_RESULTS', RES)
import harness as H, paths as PTH            # noqa: E402

ZFILE = os.environ.get('DISTRICT_Z', '/mnt/user-data/uploads/energy_ai_project/paper2_electricity_access/direction_EF/district_Z.csv')
GEO = os.environ.get('GEOFILE', os.path.dirname(PTH.MASTER) + '/../raw/boundaries/geoBoundaries-IDN-ADM2_simplified.geojson')
GEO = os.path.normpath(GEO)

# ------------------------------------------------------------------ data (urutan sama dengan stage1.py)
df = H.load(); df['prov_name'] = df.prov_name.replace({'Kep. Bangka Belitung': 'Kepulauan Bangka Belitung'})
lab = pd.read_csv(PTH.DATA + '/labels_v4.csv')[['prov_name', 'kabkota_name', 'nonelec_share', 'villages', 'pln', 'nonpln', 'nonelec']]
Q = pd.read_csv(PTH.EE + '/pop_unlit_remote.csv')
for c in ['pu03', 'pu06', 'pu10', 'prem120', 'prem60', 'pdr06', 'pdr10', 'pdr06_60']: Q['s_' + c] = Q[c] / Q['pop'].clip(lower=1)
S = [c for c in Q.columns if c.startswith('s_')]
m = df.merge(lab, on=['prov_name', 'kabkota_name'], how='inner').merge(Q[['shapeName'] + S], on='shapeName', how='left').reset_index(drop=True)
assert len(m) == 508 and m[S[0]].notna().all()
y = m.nonelec_share.values; u = m.s_pu06.values
oof = np.load(RES + '/oof_province.npz', allow_pickle=True)
assert np.allclose(oof['y'], y)
rf = oof['Random_Forest_[F1]']

# ------------------------------------------------------------------ peringkat
rc = rankdata(-y, method='min').astype(int); ru = rankdata(-u, method='min').astype(int); rrf = rankdata(-rf, method='min').astype(int)
tc = pd.Series(y).map(pd.Series(y).value_counts()).values; tu = pd.Series(u).map(pd.Series(u).value_counts()).values
nz = pd.read_csv(RES + '/nonpln_districts.csv')
assert (nz.kabkota.values == m.kabkota_name.values).all() and (nz.prov_name.values == m.prov_name.values).all()
diff = nz.rank_diff.values            # dari aturan B3 (pangsa piksel gelap, garis lurus, provinsi ditahan) vs sensus; positif = aturan menaruh lebih tinggi
b3 = oof['B3_unlit-pop_share_only']; assert np.allclose(rankdata(-y) - rankdata(-b3), diff)
nonpln_share = m.nonpln.values / m.villages.values; nogrid = 1 - m.pln.values / m.villages.values

# ------------------------------------------------------------------ peta terbitan (eksploratori; arti piksel belum diverifikasi)
Z = pd.read_csv(ZFILE).set_index('shapeName').Z if os.path.exists(ZFILE) else None
zv = m.shapeName.map(Z).values if Z is not None else np.full(508, np.nan)

# ------------------------------------------------------------------ bendera kesesuaian lemah per kelompok pulau (dihitung dari data, tanpa model)
ISL = ['Sumatra', 'Java-Bali', 'Kalimantan', 'Sulawesi', 'Nusa Tenggara', 'Maluku', 'Papua']
ID_ISL = {'Sumatra': 'Sumatra', 'Java-Bali': 'Jawa–Bali', 'Kalimantan': 'Kalimantan', 'Sulawesi': 'Sulawesi', 'Nusa Tenggara': 'Nusa Tenggara', 'Maluku': 'Maluku', 'Papua': 'Papua'}
THR = 0.50                                              # ambang tampilan = batas Spearman pada kriteria kelulusan protokol
isl_rows = []
for g in ISL:
    k = (m.island_group == g).values
    r_rule = spearmanr(u[k], y[k])[0]; r_rf = spearmanr(rf[k], y[k])[0]
    r_z = spearmanr(zv[k], y[k], nan_policy='omit')[0] if Z is not None else None
    isl_rows.append(dict(kelompok=g, nama=ID_ISL[g], n=int(k.sum()), spearman_aturan=float(r_rule), spearman_rf=float(r_rf),
                         spearman_peta_terbitan=None if r_z is None else float(r_z), lemah=bool(r_rule < THR)))
island_flag = {r['kelompok']: r['lemah'] for r in isl_rows}

# ------------------------------------------------------------------ peta terbitan, seluruh sampel, bootstrap klaster provinsi
pub = None
if Z is not None:
    rng = np.random.default_rng(11); provs = m.prov_name.values; up = np.unique(provs); idx = {p: np.where(provs == p)[0] for p in up}
    pt = spearmanr(zv, y)[0]; bs = []
    for _ in range(1000):
        s = np.concatenate([idx[p] for p in rng.choice(up, len(up))]); bs.append(spearmanr(zv[s], y[s])[0])
    pub = dict(spearman=float(pt), lo=float(np.percentile(bs, 2.5)), hi=float(np.percentile(bs, 97.5)))

# ------------------------------------------------------------------ data distrik
R4 = lambda v: None if v is None or (isinstance(v, float) and not np.isfinite(v)) else round(float(v), 4)
rows = []
for i in range(508):
    rows.append(dict(id=i, n=m.kabkota_name[i], p=m.prov_name[i], g=m.island_group[i], v=int(m.villages[i]), c=int(m.nonelec[i]),
                     y=R4(y[i]), pln=int(m.pln[i]), np=int(m.nonpln[i]), ng=int(m.villages[i] - m.pln[i]), nps=R4(nonpln_share[i]), ngs=R4(nogrid[i]),
                     u=R4(u[i]), l=R4(m.ntl_radiance_mean[i]), rc=int(rc[i]), ru=int(ru[i]), tc=int(tc[i]), tu=int(tu[i]),
                     df=R4(diff[i]), rf=int(rrf[i]), rfp=R4(rf[i]), z=R4(zv[i]),
                     fj=bool(abs(diff[i]) > 150), fw=bool(island_flag[m.island_group[i]]),
                     ds=R4(m.pct_built_up[i]), tt=R4(m.travel_time_city_popw_min[i]), pop=int(m.pop_worldpop_2020[i])))
json.dump(dict(rows=rows), open(OUT + '/districts.json', 'w'), ensure_ascii=False, separators=(',', ':'))

# ------------------------------------------------------------------ geometri: GeoJSON disederhanakan
G = json.load(open(GEO)); idx_name = {n: i for i, n in enumerate(m.shapeName)}
dki = {'Kepulauan Seribu', 'Kota Jakarta Barat', 'Kota Jakarta Pusat', 'Kota Jakarta Selatan', 'Kota Jakarta Timur', 'Kota Jakarta Utara'}
S_PX = 2000 / (141.2 - 94.8)

def dp(pts, tol):
    keep = np.zeros(len(pts), bool); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        p0, p1 = pts[a], pts[b]; v = p1 - p0; n = np.hypot(*v); q = pts[a + 1:b] - p0
        dist = np.hypot(q[:, 0], q[:, 1]) if n < 1e-9 else np.abs(v[0] * q[:, 1] - v[1] * q[:, 0]) / n
        i = int(dist.argmax())
        if dist[i] > tol: mm = a + 1 + i; keep[mm] = True; stack += [(a, mm), (mm, b)]
    return pts[keep]
area = lambda p: 0.5 * abs(np.dot(p[:, 0], np.roll(p[:, 1], 1)) - np.dot(p[:, 1], np.roll(p[:, 0], 1)))
feats = []
for f in G['features']:
    nm = f['properties']['shapeName']; g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    rings = [np.array(r)[:, :2] for p in polys for r in p]
    big = max(range(len(rings)), key=lambda k: area(rings[k]) )
    kept = []
    for k, r in enumerate(rings):
        a_px = area(r) * S_PX ** 2
        if a_px < 1.0 and k != big: continue
        s = dp(r, (0.35 if a_px > 20 else 0.15) / S_PX)
        if len(s) >= 3: kept.append(np.round(s, 3).tolist())
    i = idx_name.get(nm, -1)
    kind = 'distrik' if i >= 0 else ('tanpa_data' if nm in dki else 'perairan')
    feats.append(dict(type='Feature', properties=dict(id=i, nama=nm, jenis=kind), geometry=dict(type='MultiPolygon', coordinates=[[r] for r in kept])))
feats.sort(key=lambda f: f['properties']['id'] >= 0)
json.dump(dict(type='FeatureCollection', features=feats), open(OUT + '/distrik.geojson', 'w'), separators=(',', ':'))

# ------------------------------------------------------------------ ringkasan hasil
mp = pd.read_csv(RES + '/metrics_point.csv'); ci = pd.read_csv(RES + '/metrics_ci.csv')
def tab(df_): return json.loads(df_.to_json(orient='records'))
summary = dict(
    metrik=tab(mp.merge(ci.pivot_table(index=['design', 'group', 'model'], columns='metric', values=['lo', 'hi']).pipe(lambda t: t.set_axis(['_'.join(c) for c in t.columns], axis=1)).reset_index(), on=['design', 'group', 'model'], how='left')),
    konfirmatori=tab(pd.read_csv(RES + '/confirmatory_holm.csv')),
    ambang_lulus=tab(pd.read_csv(RES + '/pass_bar.csv')),
    dalam_pulau=tab(pd.read_csv(RES + '/within_island_mean_ci.csv')),
    ablasi=tab(pd.read_csv(RES + '/ablation.csv')),
    non_pln=tab(pd.read_csv(RES + '/nonpln_summary.csv')),
    empat_distrik=tab(pd.read_csv(RES + '/nonpln_four_districts.csv')),
    sensitivitas_ambang=tab(pd.read_csv(RES + '/threshold_sensitivity.csv')),
    sensitivitas_tahun=tab(pd.read_csv(RES + '/sensitivity_ntl_2019_2024.csv')) if os.path.exists(RES + '/sensitivity_ntl_2019_2024.csv') else None,
    pulau=isl_rows, peta_terbitan=pub, ambang_tampilan_kesesuaian=THR)
raw = pd.read_csv(RES + '/permutation_importance_blocks.csv', skiprows=2, header=None, names=['model', 'blok', 'd_r2_rata', 'd_r2_sd', 'd_sp_rata', 'd_sp_sd'])
summary['pentingnya_blok'] = json.loads(raw.to_json(orient='records'))
json.dump(summary, open(OUT + '/ringkasan.json', 'w'), ensure_ascii=False, separators=(',', ':'), default=lambda o: None)

# ------------------------------------------------------------------ kamus data
KAMUS = [
 ('n', 'Nama kabupaten/kota', 'teks', 'geoBoundaries ADM2 disamakan dengan PODES 2025'),
 ('p', 'Provinsi', 'teks', 'labels_v4.csv'),
 ('g', 'Kelompok pulau', 'teks', 'Pengelompokan peneliti (7 kelompok)'),
 ('v', 'Jumlah desa/kelurahan', 'desa', 'PODES 2025, BPS (diekstrak dari volume provinsi; 83 distrik dikoreksi manual)'),
 ('c', 'Desa dengan minimal satu keluarga tanpa listrik', 'desa', 'PODES 2025, BPS'),
 ('y', 'Pangsa kesenjangan sensus = c / v (target studi)', '0–1', 'Dihitung dari PODES 2025'),
 ('pln', 'Desa yang listrik utamanya PLN', 'desa', 'PODES 2025'),
 ('np', 'Desa dengan sumber non-PLN', 'desa', 'PODES 2025'),
 ('ng', 'Desa tanpa jaringan PLN = v − pln', 'desa', 'Dihitung'),
 ('nps', 'Pangsa non-PLN = np / v', '0–1', 'Dihitung'),
 ('ngs', 'Pangsa tanpa jaringan = 1 − pln / v', '0–1', 'Dihitung'),
 ('u', 'Pangsa penduduk di piksel gelap (radiansi < 0,6)', '0–1', 'Grid utama WorldPop 2020 × cahaya malam VIIRS; tabel pop_unlit_remote diekspor 2 November 2026; tahun dan versi cahaya malam tingkat piksel tidak tercatat dan tidak dapat dipulihkan; ambang 0,6 disimpulkan dari nama kolom'),
 ('l', 'Rata-rata radiansi cahaya malam distrik, tahun 2023', 'nW/cm²/sr', 'NASA/VIIRS/002/VNP46A2, Gap_Filled_DNB_BRDF_Corrected_NTL, 500 m, rata-rata per distrik'),
 ('rc', 'Peringkat sensus (1 = pangsa kesenjangan terbesar; seri berbagi peringkat terkecil)', 'peringkat', 'Dihitung dari y'),
 ('ru', 'Peringkat urutan langsung u (1 = terbesar)', 'peringkat', 'Dihitung dari u'),
 ('tc', 'Jumlah distrik dengan nilai y sama (seri)', 'distrik', 'Dihitung'),
 ('tu', 'Jumlah distrik dengan nilai u sama (seri)', 'distrik', 'Dihitung'),
 ('df', 'Selisih peringkat = peringkat sensus − peringkat prediksi aturan B3 (pangsa piksel gelap, garis lurus, provinsi ditahan); peringkat rata-rata untuk seri; positif = aturan menaruh distrik lebih tinggi daripada sensus', 'peringkat', 'nonpln_districts.csv (analisis non-PLN, eksploratori)'),
 ('rf', 'Peringkat prediksi Random Forest (provinsi ditahan)', 'peringkat', 'oof_province.npz, rata-rata 3 ulangan'),
 ('rfp', 'Prediksi Random Forest di luar-lipatan', '0–1', 'oof_province.npz'),
 ('z', 'Pangsa piksel peta terbitan (Chakraborty dkk. 2025) yang dihitung dari district_Z.csv; eksploratori, arti nilai piksel belum diverifikasi', '0–1', 'district_Z.csv, dihitung di komputer peneliti dengan ef2_analysis.py'),
 ('fj', 'Penanda: |selisih peringkat| > 150', 'ya/tidak', 'Ambang dari analisis non-PLN (eksploratori)'),
 ('fw', 'Penanda: kelompok pulau dengan Spearman urutan langsung < 0,50', 'ya/tidak', 'Dihitung dari data; ambang tampilan'),
 ('ds', 'Pangsa area terbangun', '%', 'ESA WorldCover (master_features_v5.csv)'),
 ('tt', 'Waktu tempuh ke kota terdekat, berbobot penduduk', 'menit', 'master_features_v5.csv'),
 ('pop', 'Penduduk WorldPop 2020', 'jiwa', 'WorldPop 2020'),
]
json.dump([dict(kolom=a, arti=b, satuan=c, sumber=d) for a, b, c, d in KAMUS], open(OUT + '/kamus.json', 'w'), ensure_ascii=False, indent=1)

# ------------------------------------------------------------------ versi
man = json.load(open(RES + '/manifest.json'))
h = hashlib.sha256()
for fn in sorted(os.listdir(OUT)):
    if fn in ('versi.json',): continue
    h.update(open(os.path.join(OUT, fn), 'rb').read())
bd = os.environ.get('BUILD_DATE') or datetime.date.today().isoformat()
ver = dict(versi='%s+%s' % (bd.replace('-', '.'), h.hexdigest()[:8]), tanggal_bangun=bd, hasil_dibangkitkan=man.get('generated'), skrip_hasil_sha256=man.get('script_sha256'),
           sumber_cahaya_malam='NASA/VIIRS/002/VNP46A2 (Gap_Filled_DNB_BRDF_Corrected_NTL), 500 m, rata-rata distrik tahun 2023',
           n_distrik=508, n_desa=int(m.villages.sum()), jakarta='6 distrik DKI Jakarta tidak ada dalam sampel')
json.dump(ver, open(OUT + '/versi.json', 'w'), ensure_ascii=False, indent=1)
print('ok', ver['versi'], {fn: os.path.getsize(os.path.join(OUT, fn)) for fn in os.listdir(OUT)})
print('pub', pub, '| pulau', [(r['kelompok'], round(r['spearman_aturan'], 3), r['lemah']) for r in isl_rows])
