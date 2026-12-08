'use strict';
/* Dasbor kesenjangan listrik desa. Semua angka dibaca dari data/*.json (dibangkitkan dari berkas hasil). */
const $ = s => document.querySelector(s), NS = 'http://www.w3.org/2000/svg';
const NF = {};
const nf = (v, d = 2) => { if (v === null || v === undefined || !isFinite(v)) return '–'; return (NF[d] = NF[d] || new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })).format(v) };
const ni = v => (v === null || v === undefined) ? '–' : new Intl.NumberFormat('id-ID').format(v);
const pct = v => Math.round(v * 100) + '%';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json() });
const ISL = { 'Sumatra': 'Sumatra', 'Java-Bali': 'Jawa–Bali', 'Kalimantan': 'Kalimantan', 'Sulawesi': 'Sulawesi', 'Nusa Tenggara': 'Nusa Tenggara', 'Maluku': 'Maluku', 'Papua': 'Papua' };
const MODEL = m => m.replace('B1 island-group mean', 'B1 rata-rata kelompok pulau').replace('B2 night light only', 'B2 cahaya malam saja (garis lurus)').replace('B3 unlit-pop share only', 'B3 pangsa piksel gelap saja (garis lurus)')
  .replace('Direct sort: unlit share (0.6)', 'Urutan langsung pangsa piksel gelap (tanpa penyesuaian)').replace('Direct sort: night light (minus mean radiance)', 'Urutan langsung cahaya malam (tanpa penyesuaian)');
const FSET = { F1: '33 fitur', F0: '25 fitur', Fno: '24 fitur tanpa cahaya malam' };
const modelSet = m => m.replace(/\[(F1|F0|Fno)\]/, (_, k) => '(' + FSET[k] + ')');

function table(el, head, rows, left = 1, caption = '') {
  el.innerHTML = (caption ? `<caption>${esc(caption)}</caption>` : '') + '<thead><tr>' + head.map((h, k) => `<th scope="col" class="${k < left ? 'l' : ''}">${h}</th>`).join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map((c, k) => `<td class="${k < left ? 'l' : ''}">${c}</td>`).join('') + '</tr>').join('') + '</tbody>';
}
const ci = (v, lo, hi, d = 2) => `${nf(v, d)} [${nf(lo, d)}; ${nf(hi, d)}]`;

/* ---------- bagian umum ---------- */
async function common() {
  const ver = await getJSON('data/versi.json');
  document.querySelectorAll('[data-v]').forEach(e => { const k = e.dataset.v; let v = ver[k]; if (typeof v === 'number') v = ni(v); e.textContent = v == null ? '–' : v });
  return ver;
}
const tip = $('#tip');
addEventListener('scroll', () => { tip.style.display = 'none' }, { passive: true });

/* ---------- peta dari GeoJSON ---------- */
const S_PX = 2000 / (141.2 - 94.8);
const projX = lon => (lon - 94.8) * S_PX, projY = lat => (6.3 - lat) * S_PX;
const fmt = v => { const s = v.toFixed(1); return s.endsWith('.0') ? s.slice(0, -2) : s };
function ringPath(r) { let o = ''; r.forEach((p, k) => { o += (k ? 'L' : 'M') + fmt(projX(p[0])) + ' ' + fmt(projY(p[1])) }); return o + 'Z' }
function prepGeo(gj) {
  const shapes = [], box = {};
  for (const f of gj.features) {
    const polys = f.geometry.coordinates; let d = '', lo = [1e9, 1e9], hi = [-1e9, -1e9], big = null, bigA = -1;
    for (const poly of polys) for (const r of poly) {
      d += ringPath(r);
      let a = 0, mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9, sx = 0, sy = 0;
      for (const p of r) { const x = projX(p[0]), y = projY(p[1]); mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); sx += x; sy += y }
      a = (mxx - mnx) * (mxy - mny); lo = [Math.min(lo[0], mnx), Math.min(lo[1], mny)]; hi = [Math.max(hi[0], mxx), Math.max(hi[1], mxy)];
      if (a > bigA) { bigA = a; big = { cx: sx / r.length, cy: sy / r.length, sz: Math.max(mxx - mnx, mxy - mny) } }
    }
    shapes.push({ i: f.properties.id, k: f.properties.jenis, n: f.properties.nama, d, lo, hi, c: big });
  }
  return shapes;
}
function buildMap(svg, shapes) {
  svg.setAttribute('viewBox', '0 0 2000 700');
  svg.innerHTML = '<defs><pattern id="hatch' + svg.id + '" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.2" height="2.2" fill="#fff"/><line x1="0" y1="0" x2="0" y2="2.2" stroke="#5f6b77" stroke-width="1.1"/></pattern></defs>';
  const paths = [];
  for (const s of shapes) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', s.d); p.setAttribute('fill-rule', 'evenodd');
    if (s.i >= 0) { p.dataset.i = s.i; paths[s.i] = p } else { p.setAttribute('class', s.k); if (s.k === 'tanpa_data') { p.dataset.nodata = s.n; p.setAttribute('fill', 'url(#hatch' + svg.id + ')') } }
    svg.appendChild(p);
  }
  return paths;
}
function hover(svg, D, text) {
  svg.addEventListener('pointermove', e => {
    const p = e.target.closest('path'); let h = '';
    if (p && p.dataset.i !== undefined) h = text(D[+p.dataset.i]); else if (p && p.dataset.nodata) h = `<b>${esc(p.dataset.nodata)}</b><br>Tanpa data: DKI Jakarta tidak ada dalam sampel.`;
    if (!h) { tip.style.display = 'none'; return }
    tip.innerHTML = h; tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 8) + 'px';
  });
  svg.addEventListener('pointerleave', () => tip.style.display = 'none');
}

/* ---------- halaman peta ---------- */
async function pageIndex() {
  const [dj, gj, R] = await Promise.all([getJSON('data/districts.json'), getJSON('data/distrik.geojson'), getJSON('data/ringkasan.json')]);
  const D = dj.rows, N = D.length, shapes = prepGeo(gj);
  const byLabel = new Map(D.map((d, i) => [(d.n + ', ' + d.p).toLowerCase(), i]));
  const findD = v => { v = v.trim().toLowerCase(); if (!v) return -1; if (byLabel.has(v)) return byLabel.get(v); return D.findIndex(d => d.n.toLowerCase() === v) };
  $('#names').innerHTML = D.map(d => `<option value="${esc(d.n + ', ' + d.p)}">`).join('');
  const views = { Semua: [0, 0, 2000, 700] };
  for (const g of Object.keys(ISL)) {
    const ids = D.filter(d => d.g === g).map(d => d.id); let lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const s of shapes) if (ids.includes(s.i)) { lo = [Math.min(lo[0], s.lo[0]), Math.min(lo[1], s.lo[1])]; hi = [Math.max(hi[0], s.hi[0]), Math.max(hi[1], s.hi[1])] }
    views[g] = [lo[0] - 12, lo[1] - 12, hi[0] - lo[0] + 24, hi[1] - lo[1] + 24];
  }
  // kotak seluruh negeri dari data
  { let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const s of shapes) if (s.i >= 0 || s.k === 'tanpa_data') { lo = [Math.min(lo[0], s.lo[0]), Math.min(lo[1], s.lo[1])]; hi = [Math.max(hi[0], s.hi[0]), Math.max(hi[1], s.hi[1])] } views.Semua = [lo[0] - 8, lo[1] - 8, hi[0] - lo[0] + 16, hi[1] - lo[1] + 16] }
  const geo = {}; for (const s of shapes) if (s.i >= 0) geo[s.i] = s.c;
  const m1 = buildMap($('#map1'), shapes), m2 = buildMap($('#map2'), shapes);
  const setBox = (svg, b) => svg.setAttribute('viewBox', b.map(x => Math.round(x)).join(' '));
  setBox($('#map1'), views.Semua); setBox($('#map2'), views.Semua);
  const ring = document.createElementNS(NS, 'circle'); ring.setAttribute('class', 'ring'); $('#map1').appendChild(ring);
  D.forEach((d, i) => { if (d.fw) m1[i].classList.add('lemah') });

  const BLUES = ['#e8edf3', '#cde0fb', '#86b6ef', '#2a78d6', '#0d366b'];
  const LAYERS = {
    gap: { note: 'Pangsa kesenjangan sensus: pangsa desa dalam kabupaten/kota yang memiliki minimal satu keluarga tanpa listrik (PODES 2025).', col: d => d.y === 0 ? 0 : d.y <= .1 ? 1 : d.y <= .3 ? 2 : d.y <= .6 ? 3 : 4, c: BLUES, l: ['0', 'di atas 0 sampai 0,1', '0,1 sampai 0,3', '0,3 sampai 0,6', 'di atas 0,6'] },
    unlit: { note: 'Pangsa penduduk di piksel gelap: pangsa penduduk kabupaten/kota yang tinggal di piksel dengan cahaya malam sangat rendah (radiansi di bawah 0,6; ambang disimpulkan dari nama kolom).', col: d => d.u < .25 ? 0 : d.u < .5 ? 1 : d.u < .75 ? 2 : d.u < .95 ? 3 : 4, c: BLUES, l: ['di bawah 0,25', '0,25 sampai 0,5', '0,5 sampai 0,75', '0,75 sampai 0,95', '0,95 ke atas'] },
    diff: { note: 'Selisih peringkat: letak kabupaten/kota menurut aturan garis lurus pada pangsa piksel gelap (provinsi ditahan) dibandingkan sensus. Merah berarti aturan menaruhnya jauh lebih tinggi daripada sensus. Eksploratori.', col: d => d.df < -150 ? 0 : d.df < -50 ? 1 : d.df <= 50 ? 2 : d.df <= 150 ? 3 : 4, c: ['#2166ac', '#92c5de', '#eeeeee', '#f4a582', '#b2182b'], l: ['aturan jauh lebih rendah (lebih dari 150)', 'lebih rendah (50 sampai 150)', 'dekat (dalam 50)', 'lebih tinggi (50 sampai 150)', 'aturan jauh lebih tinggi (lebih dari 150)'] }
  };
  let layer = 'gap', selected = Math.max(0, D.findIndex(d => d.n === 'Asmat')), view = 'Semua';
  function paint() {
    const L = LAYERS[layer]; D.forEach((d, i) => m1[i].setAttribute('fill', L.c[L.col(d)]));
    $('#layerNote').textContent = L.note;
    $('#legend').innerHTML = L.l.map((t, k) => `<span><i style="background:${L.c[k]}"></i>${t}</span>`).join('') + '<span><i class="hatch"></i>Tanpa data (DKI Jakarta)</span>';
  }
  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => { layer = b.dataset.layer; document.querySelectorAll('[data-layer]').forEach(x => x.setAttribute('aria-pressed', x === b)); paint() });
  $('#zoom').innerHTML = Object.keys(views).map(k => `<button type="button" data-view="${k}" aria-pressed="${k === 'Semua'}">${k === 'Semua' ? 'Seluruh Indonesia' : ISL[k]}</button>`).join('');
  function placeRing() { const d = D[selected], g = geo[selected], w = views[view][2]; ring.setAttribute('cx', g.cx); ring.setAttribute('cy', g.cy); ring.setAttribute('r', w * .012); ring.style.display = g.sz < w * .015 ? '' : 'none' }
  function setView(k) { view = k; setBox($('#map1'), views[k]); document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x.dataset.view === k)); placeRing() }
  $('#zoom').onclick = e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view) };

  const ties = v => v > 1 ? ` (seri dengan ${v - 1} lainnya)` : '';
  function villages(d, cols, sz) {
    const gap = 2, rows = Math.ceil(d.v / cols), W = cols * (sz + gap), H = rows * (sz + gap); let on = '', off = '';
    for (let k = 0; k < d.v; k++) { const x = (k % cols) * (sz + gap), y = Math.floor(k / cols) * (sz + gap); const r = `M${x + .5} ${y + .5}h${sz - 1}v${sz - 1}h-${sz - 1}z`; if (k < d.c) on += r; else off += r }
    return `<svg class="villages" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${d.c} dari ${d.v} desa memiliki minimal satu keluarga tanpa listrik"><path d="${off}" fill="#fff" stroke="#8795a4"/><path d="${on}" fill="#0d366b" stroke="#0d366b"/></svg>`;
  }
  const pulau = Object.fromEntries(R.pulau.map(p => [p.kelompok, p]));
  const flagHtml = d => {
    let h = '';
    if (d.fw) { const p = pulau[d.g]; h += `<div class="flag"><b>Kesesuaian lemah di kelompok pulau ini.</b> Di ${ISL[d.g]}, urutan pangsa piksel gelap sejalan dengan sensus hanya pada Spearman ${nf(p.spearman_aturan)} (di bawah ambang tampilan ${nf(R.ambang_tampilan_kesesuaian)}). Periksa dengan data lokal.</div>` }
    if (d.fj) h += `<div class="flag"><b>Urutan aturan jauh dari sensus.</b> Selisih peringkat ${nf(d.df, 0)} (lebih dari 150 tempat). Pangsa non-PLN ${nf(d.nps)}, pangsa tanpa jaringan PLN ${nf(d.ngs)}. Penanda ini eksploratori.</div>`;
    return h;
  };
  const diffSentence = d => { const g = Math.round(d.df); if (Math.abs(g) <= 50) return 'Aturan menaruh kabupaten/kota ini dekat dengan posisinya menurut sensus.'; return `Aturan menaruh kabupaten/kota ini sekitar ${ni(Math.abs(g))} tempat ${g > 0 ? 'lebih tinggi' : 'lebih rendah'} daripada sensus.` };
  function card() {
    const d = D[selected];
    $('#card').innerHTML = `<div><h3>${esc(d.n)}</h3><p class="small">${esc(d.p)}, kelompok pulau ${ISL[d.g]}</p>
    <p><b>${ni(d.c)} dari ${ni(d.v)} desa</b> memiliki minimal satu keluarga tanpa listrik (pangsa kesenjangan ${nf(d.y)}).</p>
    ${villages(d, 36, 8)}<p class="small">Satu kotak per desa; kotak terisi adalah desa dengan kesenjangan. Letak kotak tidak bermakna.</p></div>
    <div><dl class="facts"><dt>Pangsa penduduk di piksel gelap</dt><dd>${nf(d.u, 3)}</dd>
    <dt>Peringkat menurut pangsa itu</dt><dd>${d.ru} dari ${N}${ties(d.tu)}</dd>
    <dt>Peringkat sensus</dt><dd>${d.rc} dari ${N}${ties(d.tc)}</dd>
    <dt>Desa tanpa jaringan PLN</dt><dd>${ni(d.ng)} dari ${ni(d.v)}</dd>
    <dt>Desa non-PLN</dt><dd>${ni(d.np)} dari ${ni(d.v)}</dd>
    <dt>Rata-rata cahaya malam 2023</dt><dd>${nf(d.l)} nW/cm²/sr</dd>
    <dt>Peringkat Random Forest*</dt><dd>${d.rf} dari ${N}</dd></dl>
    <p>${diffSentence(d)}</p>${flagHtml(d)}
    <p class="small">Peringkat 1 adalah nilai terbesar. *Random Forest hanya ditampilkan sebagai pembanding; ia tidak mengungguli aturan pada Spearman.</p></div>`;
  }
  function select(i, zoomTo) {
    m1[selected].classList.remove('sel'); selected = i; m1[i].classList.add('sel'); $('#map1').insertBefore(m1[i], ring);
    if (zoomTo) setView(D[i].g); else placeRing(); card();
  }
  $('#search').addEventListener('input', e => { const i = byLabel.get(e.target.value.toLowerCase()); if (i !== undefined) select(i, true) });
  $('#search').addEventListener('change', e => { const i = findD(e.target.value); if (i >= 0) select(i, true) });
  hover($('#map1'), D, d => `<b>${esc(d.n)}</b>, ${esc(d.p)}<br>Pangsa kesenjangan ${nf(d.y)} (${d.c} dari ${d.v} desa)<br>Pangsa piksel gelap ${nf(d.u, 3)}<br>Peringkat sensus ${d.rc}, peringkat aturan ${d.ru}`);
  $('#map1').addEventListener('click', e => { const p = e.target.closest('path'); if (p && p.dataset.i !== undefined) select(+p.dataset.i, false) });

  /* tabel peringkat */
  const COLS = [['Peringkat', d => d.ru], ['Kabupaten/kota', d => d.n], ['Provinsi', d => d.p], ['Pulau', d => ISL[d.g]], ['Pangsa piksel gelap', d => d.u], ['Pangsa kesenjangan sensus', d => d.y], ['Peringkat sensus', d => d.rc], ['Penanda', d => (d.fw ? 1 : 0) + (d.fj ? 2 : 0)]];
  let sortCol = 0, sortDir = 1;
  $('#tisl').innerHTML = '<option value="">Semua kelompok pulau</option>' + Object.keys(ISL).map(k => `<option value="${k}">${ISL[k]}</option>`).join('');
  const view_ = () => { const q = $('#tsearch').value.trim().toLowerCase(), g = $('#tisl').value;
    return D.map((d, i) => i).filter(i => (!g || D[i].g === g) && (!q || (D[i].n + ' ' + D[i].p).toLowerCase().includes(q))).sort((a, b) => { const x = COLS[sortCol][1](D[a]), y = COLS[sortCol][1](D[b]); return ((typeof x === 'string') ? x.localeCompare(y, 'id') : x - y) * sortDir || D[a].ru - D[b].ru }) };
  function allTable() {
    const ids = view_(); $('#tcount').textContent = `${ids.length} dari ${N} kabupaten/kota ditampilkan.`;
    $('#all').innerHTML = '<caption class="small" style="caption-side:top">Pilih judul kolom untuk mengurutkan. Pilih nama untuk membukanya di peta.</caption><thead><tr>' + COLS.map((c, k) => `<th scope="col" class="${k >= 1 && k <= 3 ? 'l' : ''}" aria-sort="${k === sortCol ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${k}">${c[0]}${k === sortCol ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('') + '</tr></thead><tbody>' +
      ids.map(i => { const d = D[i]; return `<tr><td>${d.ru}</td><td class="l"><button type="button" data-go="${i}">${esc(d.n)}</button></td><td class="l">${esc(d.p)}</td><td class="l">${ISL[d.g]}</td><td>${nf(d.u, 3)}</td><td>${nf(d.y)}</td><td>${d.rc}</td><td class="l">${d.fw ? '<span class="badge" title="Kelompok pulau dengan kesesuaian lemah">pulau lemah</span> ' : ''}${d.fj ? '<span class="badge j" title="Selisih peringkat lebih dari 150">selisih besar</span>' : ''}</td></tr>` }).join('') + '</tbody>';
  }
  $('#all').addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (!b) return; const k = +b.dataset.sort; sortDir = k === sortCol ? -sortDir : 1; sortCol = k; allTable() });
  $('#tsearch').addEventListener('input', allTable); $('#tisl').addEventListener('change', allTable);
  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { select(+b.dataset.go, true); $('#peta').scrollIntoView() } });
  $('#csv').onclick = () => {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"', ids = view_();
    const rows = [['peringkat_pangsa_piksel_gelap', 'kabupaten_kota', 'provinsi', 'kelompok_pulau', 'pangsa_piksel_gelap', 'pangsa_kesenjangan_sensus', 'peringkat_sensus', 'selisih_peringkat_aturan_B3', 'penanda_pulau_lemah', 'penanda_selisih_besar']]
      .concat(ids.map(i => { const d = D[i]; return [d.ru, d.n, d.p, ISL[d.g], d.u.toFixed(3), d.y.toFixed(3), d.rc, d.df, d.fw ? 'ya' : 'tidak', d.fj ? 'ya' : 'tidak'] }));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'peringkat_kesenjangan_listrik.csv'; document.body.appendChild(a); a.click(); a.remove();
  };

  /* daftar pendek */
  const order = [...D.keys()].sort((a, b) => D[b].u - D[a].u || D[a].l - D[b].l); let list = new Set(), thr = 0;
  const mp = Object.fromEntries(R.metrik.filter(r => r.design === 'province held out' && r.group === 'ALL').map(r => [r.model, r]));
  function shortlist() {
    const s = +$('#share').value, k = Math.round(s / 100 * N); const lst = order.slice(0, k); list = new Set(lst); thr = D.map(d => d.y).sort((a, b) => b - a)[k - 1];
    let hit = 0, missed = 0, top = 0;
    D.forEach((d, i) => { const T = d.y >= thr && d.y > 0, L = list.has(i); if (T) top++; if (T && L) hit++; if (T && !L) missed++; m2[i].setAttribute('fill', L && T ? '#2a78d6' : L ? '#e08a1e' : T ? '#7a2e8e' : '#e8edf3') });
    $('#shareLab').textContent = `Persen kabupaten/kota dalam daftar: ${s}% (${k} kabupaten/kota)`;
    $('#rate').innerHTML = `<b>${hit} dari ${k}</b> kabupaten/kota di daftar juga ada di kelompok teratas sensus (${pct(hit / k)}); daftar acak hanya cocok sekitar ${pct(top / N)}. Daftar melewatkan ${missed} dari ${top} kabupaten/kota di kelompok itu.`;
  }
  const dsort = mp['Direct sort: unlit share (0.6)'], rfm = mp['Random Forest [F1]'];
  $('#rateNote').textContent = `Pada seperlima teratas, ketepatan urutan langsung dalam studi adalah ${nf(dsort.Prec_top20, 3)}, sedangkan Random Forest ${nf(rfm.Prec_top20, 3)} (provinsi ditahan). Kriteria kelulusan protokol (≥ 0,60) tidak terpenuhi oleh keduanya.`;
  $('#share').oninput = shortlist;
  hover($('#map2'), D, d => { const i = d.id, L = list.has(i), T = d.y >= thr && d.y > 0; return `<b>${esc(d.n)}</b><br>${L && T ? 'Di daftar dan di kelompok teratas sensus' : L ? 'Hanya di daftar' : T ? 'Di kelompok teratas sensus tetapi terlewat' : 'Keduanya tidak'}<br>Peringkat aturan ${d.ru}, peringkat sensus ${d.rc}` });

  /* banding */
  const start = ['Asmat', 'Tambrauw', '', ''].map(n => n ? (() => { const d = D.find(x => x.n === n); return d.n + ', ' + d.p })() : '');
  $('#cmpInputs').innerHTML = start.map((v, k) => `<label class="group"><span>Kabupaten/kota ${k + 1}${k > 1 ? ' (opsional)' : ''}</span><input type="text" list="names" value="${esc(v)}" autocomplete="off"></label>`).join('');
  function compare() {
    const ids = [...document.querySelectorAll('#cmpInputs input')].map(x => findD(x.value)).filter(i => i >= 0);
    $('#cmp').innerHTML = ids.length ? ids.map(i => { const d = D[i]; return `<div><h3>${esc(d.n)}</h3><p class="small">${esc(d.p)}</p>
    <dl class="facts"><dt>Desa dengan kesenjangan</dt><dd>${ni(d.c)} dari ${ni(d.v)}</dd><dt>Pangsa kesenjangan</dt><dd>${nf(d.y)}</dd><dt>Peringkat sensus</dt><dd>${d.rc}</dd><dt>Pangsa piksel gelap</dt><dd>${nf(d.u, 3)}</dd><dt>Peringkat aturan</dt><dd>${d.ru}</dd><dt>Pangsa non-PLN</dt><dd>${nf(d.nps)}</dd><dt>Rata-rata cahaya malam</dt><dd>${nf(d.l)}</dd></dl>
    ${villages(d, 30, 5)}${flagHtml(d)}</div>` }).join('') : '<p>Pilih kabupaten/kota pada kotak di atas.</p>';
  }
  $('#cmpInputs').addEventListener('input', compare);

  /* wilayah lemah */
  const weak = R.pulau.filter(p => p.lemah).map(p => p.nama);
  $('#wilayahNote').textContent = `Spearman antara pangsa piksel gelap dan pangsa kesenjangan sensus dihitung di dalam setiap kelompok pulau. ${weak.length ? 'Di bawah ambang tampilan ' + nf(R.ambang_tampilan_kesesuaian) + ': ' + weak.join(' dan ') + '.' : 'Tidak ada kelompok di bawah ambang.'} Skor 1 berarti urutan sama dengan sensus; 0 berarti tidak berhubungan.`;
  table($('#islandTable'), ['Kelompok pulau', 'Jumlah', 'Urutan langsung', 'Random Forest', 'Peta terbitan (eksploratori)', 'Penanda'],
    R.pulau.map(p => [p.nama, p.n, nf(p.spearman_aturan), nf(p.spearman_rf), nf(p.spearman_peta_terbitan), p.lemah ? '<span class="badge">lemah</span>' : 'cukup']), 1, 'Kesesuaian urutan dengan sensus di dalam kelompok pulau (Spearman)');
  function chart() {
    const rows = R.pulau, W = Math.max(340, Math.min(820, $('#chart').parentNode.clientWidth)), left = W < 500 ? 110 : 150, rh = 34, H = rows.length * rh + 46, x = v => left + v * (W - left - 16); let s = '';
    for (const t of [0, .2, .4, .6, .8, 1]) s += `<line x1="${x(t)}" y1="4" x2="${x(t)}" y2="${H - 40}" stroke="#e1e6ec"/><text x="${x(t)}" y="${H - 22}" text-anchor="middle">${nf(t, 1)}</text>`;
    s += `<line x1="${x(R.ambang_tampilan_kesesuaian)}" y1="4" x2="${x(R.ambang_tampilan_kesesuaian)}" y2="${H - 40}" stroke="#7a2e8e" stroke-dasharray="4 3"/>`;
    rows.forEach((r, k) => { const y = k * rh + 22; s += `<text x="0" y="${y + 4}">${r.nama}</text><line x1="${x(0)}" y1="${y}" x2="${x(1)}" y2="${y}" stroke="#d0d9e2"/>`;
      s += `<circle cx="${x(r.spearman_aturan)}" cy="${y - 7}" r="5.5" fill="#c2410c"><title>${r.nama}: urutan langsung ${nf(r.spearman_aturan)}</title></circle>`;
      s += `<rect x="${x(r.spearman_rf) - 5}" y="${y - 5}" width="10" height="10" fill="#1f6fc7"><title>${r.nama}: Random Forest ${nf(r.spearman_rf)}</title></rect>`;
      if (r.spearman_peta_terbitan != null) s += `<path d="M${x(r.spearman_peta_terbitan)} ${y + 1}l6 6-6 6-6-6z" fill="#7a2e8e"><title>${r.nama}: peta terbitan ${nf(r.spearman_peta_terbitan)}</title></path>` });
    s += `<text x="${x(.5)}" y="${H - 4}" text-anchor="middle">Kesesuaian dengan sensus (Spearman)</text>`;
    $('#chart').setAttribute('viewBox', `0 0 ${W} ${H}`); $('#chart').innerHTML = s;
  }
  const fr = R.empat_distrik;
  { const f = n => fr.find(r => r.kabkota === n);
    $('#fourNote').textContent = `Asmat (pangsa piksel gelap ${nf(f('Asmat').s_pu06, 3)}) dan Tambrauw (${nf(f('Tambrauw').s_pu06, 3)}) hampir sama gelapnya, tetapi pangsa kesenjangannya ${nf(f('Asmat').gap_share)} dan ${nf(f('Tambrauw').gap_share)}. Tambrauw mendukung penjelasan non-PLN: aturan menaruhnya ${nf(f('Tambrauw').rank_diff, 1)} tempat lebih tinggi daripada sensus dan pangsa non-PLN-nya ${nf(f('Tambrauw').nonpln_share)}. Konawe Utara tidak mendukung: selisih peringkat ${nf(f('Konawe Utara').rank_diff, 0)}, tetapi pangsa non-PLN hanya ${nf(f('Konawe Utara').nonpln_share)}. Asmat dan Dompu berada di bawah ambang selisih 150. Semua eksploratori.` }
  table($('#four'), ['Kabupaten/kota (provinsi)', 'Pulau', 'Pangsa kesenjangan', 'Pangsa piksel gelap', 'Pangsa non-PLN', 'Pangsa tanpa jaringan', 'Selisih peringkat', 'Kelas (eksploratori)'],
    fr.map(r => [`${esc(r.kabkota)} (${esc(r.prov_name)})`, ISL[r.island], nf(r.gap_share), nf(r.s_pu06, 3), nf(r.nonpln_share), nf(r.nogrid_share), nf(r.rank_diff, 1), r.class.replace('within 150', 'dalam 150').replace('rule much higher than census (> +150)', 'aturan jauh lebih tinggi (> +150)').replace('rule much lower than census (< -150)', 'aturan jauh lebih rendah (< −150)')]), 1);

  paint(); select(selected, false); shortlist(); compare(); allTable(); chart();
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(chart, 150) });
}

/* ---------- halaman metodologi ---------- */
async function pageMetodologi() {
  const R = await getJSON('data/ringkasan.json'); const P = R.metrik.filter(r => r.design === 'province held out' && r.group === 'ALL'); const g = m => P.find(r => r.model === m);
  const rf = g('Random Forest [F1]'), b3 = g('B3 unlit-pop share only'), ds = g('Direct sort: unlit share (0.6)'), k = R.konfirmatori, kb = k.find(r => r.id === 'b');
  $('#ringkas').innerHTML = `<ul>
  <li>Dengan provinsi ditahan, Random Forest mencapai Spearman ${ci(rf.Spearman, rf.lo_Spearman, rf.hi_Spearman)} dan R² ${ci(rf.R2, rf.lo_R2, rf.hi_R2)}. Aturan satu angka (B3) mencapai Spearman ${nf(b3.Spearman)} dan R² ${nf(b3.R2)}; urutan langsung pangsa piksel gelap mencapai Spearman ${ci(ds.Spearman, ds.lo_Spearman, ds.hi_Spearman)}.</li>
  <li><b>Random Forest tidak mengungguli aturan pangsa piksel gelap maupun urutan langsung pada Spearman.</b> Selisihnya kecil dan bahkan condong negatif.</li>
  <li>Dari empat perbandingan konfirmatori, tidak satu pun signifikan setelah koreksi Holm. Keunggulan R² Random Forest atas aturan B3 (+${nf(kb.estimate)}) dibaca sebagai arah, bukan bukti.</li>
  <li>Model sangat bergantung pada cahaya malam, tetapi kebutuhannya lebih lemah: tanpa fitur cahaya malam, fitur lain seperti area terbangun menggantikan sebagian besar informasinya.</li>
  <li>Analisis non-PLN mendukung sebagian saja dan bukan penjelasan umum. Semua nilai p pada analisis ini tidak dikoreksi dan eksploratori.</li></ul>`;
  const label = m => modelSet(MODEL(m));
  const order = ['B1 island-group mean', 'B2 night light only', 'B3 unlit-pop share only', 'Direct sort: unlit share (0.6)', 'Direct sort: night light (minus mean radiance)', 'Elastic Net [F1]', 'Random Forest [F1]', 'XGBoost [F1]'];
  table($('#t_metrik'), ['Metode', 'Spearman [CI 95%]', 'R² [CI 95%]', 'Presisi 20% teratas [CI 95%]'], order.map(m => { const r = g(m); return [label(m), ci(r.Spearman, r.lo_Spearman, r.hi_Spearman), r.R2 == null ? '–' : ci(r.R2, r.lo_R2, r.hi_R2), ci(r.Prec_top20, r.lo_Prec_top20, r.hi_Prec_top20)] }), 1, 'Provinsi ditahan, 508 kabupaten/kota');
  const KN = { a: 'Spearman: Random Forest dikurangi aturan B3, provinsi ditahan', b: 'R²: Random Forest dikurangi aturan B3, provinsi ditahan', c: 'Rata-rata Spearman dalam pulau: Random Forest dikurangi aturan B3, pulau ditahan', d: 'Spearman: Random Forest dikurangi urutan langsung pangsa piksel gelap, provinsi ditahan' };
  table($('#t_konf'), ['Perbandingan', 'Selisih [CI 95%]', 'p', 'p Holm', 'Signifikan'], k.map(r => [KN[r.id], ci(r.estimate, r.lo, r.hi, 3), nf(r.p, 3), nf(r.p_holm, 3), r['reject_at_0.05'] ? 'ya' : 'tidak']), 1, 'Empat perbandingan konfirmatori, koreksi Holm');
  $('#konfNote').textContent = 'Tidak satu pun dari empat perbandingan signifikan setelah koreksi Holm pada taraf 0,05. Keunggulan R² Random Forest dibaca sebagai arah, bukan bukti.';
  const PB = { 'best model Spearman >= 0.50 (province held out)': 'Spearman model terbaik ≥ 0,50 (provinsi ditahan)', 'best model beats B2 by >= 0.10 Spearman': 'Model terbaik mengalahkan B2 minimal 0,10 Spearman', 'best model beats B3 by >= 0.10 Spearman': 'Model terbaik mengalahkan B3 minimal 0,10 Spearman', 'best model Spearman >= 0.30 in most (>=4 of 7) held-out islands (island held out)': 'Spearman ≥ 0,30 di sebagian besar (≥ 4 dari 7) pulau yang ditahan', 'best model precision@top20% >= 0.60 (province held out)': 'Presisi 20% teratas ≥ 0,60 (provinsi ditahan)' };
  table($('#t_lulus'), ['Kriteria', 'Model terbaik', 'Nilai', 'Terpenuhi'], R.ambang_lulus.map(r => [PB[r.criterion] || r.criterion, modelSet(r.best_model), nf(r.value, r.value > 1 ? 0 : 3), r.met ? 'ya' : 'tidak']), 1);
  table($('#t_pulau'), ['Metode', 'Rata-rata Spearman dalam pulau [CI 95%]'], R.dalam_pulau.filter(r => r.mean_within_island_spearman != null).map(r => [label(r.model), ci(r.mean_within_island_spearman, r.lo, r.hi)]), 1, 'Pulau ditahan: rata-rata kesesuaian urutan di tujuh kelompok pulau');
  table($('#t_ablasi'), ['Model', 'Set fitur', 'Spearman', 'R²', 'Selisih Spearman terhadap 33 fitur [CI]'], R.ablasi.map(r => [r.model, FSET[r.featset], nf(r.Spearman, 3), nf(r.R2, 3), r.Spearman_vs_F1_diff == null ? '–' : ci(r.Spearman_vs_F1_diff, r.Spearman_vs_F1_lo, r.Spearman_vs_F1_hi, 3)]), 2, 'Ablasi: set fitur tanpa cahaya malam (24 fitur)');
  const ab = R.ablasi.find(r => r.model === 'Random Forest' && r.featset === 'Fno');
  $('#ablasiNote').textContent = `Ketergantungan kuat, kebutuhan lebih lemah. Tanpa sembilan fitur cahaya malam, Spearman Random Forest turun hanya ${nf(Math.abs(ab.Spearman_vs_F1_diff), 3)}, karena fitur lain seperti area terbangun menggantikannya. Hasil ini eksploratori.`;
  const BL = { 'all 24 other district features': '24 fitur kabupaten/kota lain', 'night-light block (mean radiance + 8 pixel shares)': 'blok cahaya malam (rata-rata radiansi + 8 pangsa piksel)', 'pixel-share block (8 shares)': 'blok pangsa piksel (8 pangsa)' };
  table($('#t_blok'), ['Model', 'Blok fitur', 'Penurunan R² (rata-rata)', 'Penurunan Spearman (rata-rata)'], R.pentingnya_blok.map(r => [r.model, BL[r.blok] || r.blok, nf(r.d_r2_rata, 3), nf(r.d_sp_rata, 3)]), 2, 'Pentingnya blok fitur lewat permutasi (eksploratori)');
  const NP = { 'rule much higher than census (> +150)': 'aturan jauh lebih tinggi dari sensus (> +150)', 'rule much lower than census (< -150)': 'aturan jauh lebih rendah dari sensus (< −150)', 'within 150': 'dalam 150' };
  const grp = R.non_pln.filter(r => NP[r.group]);
  table($('#t_nonpln'), ['Kelompok', 'Jumlah', 'Median pangsa non-PLN', 'Median pangsa tanpa jaringan', 'Median pangsa kesenjangan'], grp.map(r => [NP[r.group], r.n, nf(r.median_nonpln_share, 3), nf(r.median_nogrid_share, 3), nf(r.median_gap_share, 3)]), 1, 'Analisis non-PLN: kelompok menurut selisih peringkat (eksploratori, p tidak dikoreksi)');
  const hi = R.non_pln.find(r => r.group.startsWith('diff>+150 (n=') && r.group.endsWith('nonpln_share')), big = R.non_pln.find(r => r.group.startsWith('|diff|>150') && r.group.endsWith('nonpln_share')), dark = R.non_pln.find(r => r.group.startsWith('among dark districts') && r.group.includes('nonpln_share'));
  $('#nonplnNote').textContent = `Didukung sebagian: ${hi.n} kabupaten/kota yang diletakkan aturan jauh lebih tinggi daripada sensus memiliki median pangsa non-PLN ${nf(hi.median_nonpln_share, 3)} dibandingkan ${nf(hi.median_rest, 3)} pada lainnya (p ${nf(hi.mannwhitney_p, 3)}, tidak dikoreksi). Bukan penjelasan umum: di 100 kabupaten/kota paling gelap, korelasi Spearman antara pangsa kesenjangan dan pangsa non-PLN hanya ${nf(dark.spearman)}. Semua nilai p eksploratori.`;
  const sa = R.sensitivitas_ambang;
  table($('#t_sens'), ['Variasi', 'Spearman (urutan langsung)', 'CI 95%'], sa.filter(r => r.feature.startsWith('s_pu')).map(r => [r.description.replace('unlit share, radiance <', 'pangsa piksel gelap, radiansi <').replace('(value inferred from column name; used in main analysis)', '(nilai disimpulkan dari nama kolom; dipakai dalam analisis utama)').replace('(value inferred from column name)', '(nilai disimpulkan dari nama kolom)'), nf(r.direct_sort_spearman, 3), ci(r.direct_sort_spearman, r.ci_lo, r.ci_hi, 3).replace(/^[^\[]*/, '')]), 1, 'Sensitivitas ambang piksel gelap (eksploratori)');
  const st = R.sensitivitas_tahun;
  if (st) $('#t_sens').insertAdjacentHTML('beforeend', '<table style="margin-top:16px"><caption>Sensitivitas tahun cahaya malam tingkat kabupaten/kota: 2023 dibandingkan rata-rata 2019–2024 (eksploratori)</caption><thead><tr><th class="l">Model</th><th>Spearman 2023</th><th>Spearman 2019–2024</th><th>Selisih [CI]</th><th>R² 2023</th><th>R² 2019–2024</th><th>Selisih R² [CI]</th></tr></thead><tbody>' + st.map(r => `<tr><td class="l">${modelSet(r.model.replace('Night-light rule (B2)', 'Aturan cahaya malam (B2)'))}</td><td>${nf(r.spearman_2023, 3)}</td><td>${nf(r.spearman_2019_2024, 3)}</td><td>${ci(r.diff_spearman, r.lo, r.hi, 3)}</td><td>${nf(r.r2_2023, 3)}</td><td>${nf(r.r2_2019_2024, 3)}</td><td>${ci(r.diff_r2, r.r2_lo, r.r2_hi, 3)}</td></tr>`).join('') + '</tbody></table>');
  const pb = R.peta_terbitan;
  $('#pubNote').textContent = pb ? `Peta elektrifikasi terbitan (Chakraborty dkk., 2025), dihitung sebagai nilai pada berkas turunan district_Z.csv, memiliki Spearman ${ci(pb.spearman, pb.lo, pb.hi)} dengan sensus. Arti nilai piksel belum diverifikasi dan peta itu juga berbasis cahaya malam, jadi seluruh analisis ini eksploratori dan bukan bukti independen.` : 'Berkas peta terbitan tidak tersedia pada pembangunan ini.';
}

/* ---------- kamus ---------- */
async function pageKamus() {
  const K = await getJSON('data/kamus.json');
  table($('#kamus'), ['Kolom', 'Arti', 'Satuan', 'Sumber'], K.map(r => [`<code>${esc(r.kolom)}</code>`, esc(r.arti), esc(r.satuan), esc(r.sumber)]), 2, 'Kolom data kabupaten/kota');
}

common().then(() => { const pg = document.body.dataset.page; if (pg === 'index') return pageIndex(); if (pg === 'metodologi') return pageMetodologi(); if (pg === 'kamus') return pageKamus() })
  .catch(err => { const m = document.createElement('p'); m.className = 'note'; m.setAttribute('role', 'alert'); m.textContent = 'Data tidak dapat dimuat. Buka situs ini lewat server web, bukan langsung dari berkas. Rincian: ' + err.message; ($('#utama') || document.body).prepend(m) });

/* Area tabel yang bisa digulir harus bisa difokus dengan papan ketik (WCAG 2.1.1). */
function aksesGulir() {
  document.querySelectorAll('.xscroll').forEach((e, i) => {
    if (!e.hasAttribute('tabindex')) e.setAttribute('tabindex', '0');
    if (!e.hasAttribute('role')) e.setAttribute('role', 'region');
    if (!e.hasAttribute('aria-label')) {
      let h = e.previousElementSibling; while (h && !/^H[1-6]$/.test(h.tagName)) h = h.previousElementSibling;
      e.setAttribute('aria-label', 'Tabel: ' + (h ? h.textContent.trim() : 'data') + (e.id ? ' (' + e.id + ')' : ''));
    }
  });
}
window.addEventListener('load', () => { aksesGulir(); new MutationObserver(aksesGulir).observe(document.body, { childList: true, subtree: true }); });
