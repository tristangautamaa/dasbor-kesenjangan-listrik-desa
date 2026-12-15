'use strict';
/* Dasbor kesenjangan listrik desa. Semua angka dibaca dari data/*.json (dibangkitkan dari berkas hasil). */
document.documentElement.classList.add('js');
const $ = s => document.querySelector(s), NS = 'http://www.w3.org/2000/svg';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NF = {};
const nf = (v, d = 2) => { if (v === null || v === undefined || !isFinite(v)) return '–'; return (NF[d] = NF[d] || new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })).format(v) };
const ni = v => (v === null || v === undefined) ? '–' : new Intl.NumberFormat('id-ID').format(v);
const pct = v => Math.round(v * 100) + '%';
const pc = (v, d = 0) => nf(v * 100, d) + '%';
const CAT = ['Tidak ada', 'Rendah', 'Sedang', 'Tinggi', 'Sangat tinggi'];
const catIdx = v => v === 0 ? 0 : v <= .1 ? 1 : v <= .3 ? 2 : v <= .6 ? 3 : 4;
const SEQ = ['#1b2440', '#4a2f86', '#a3357f', '#ee6a3c', '#ffd05a'], DIV = ['#3b82d6', '#8fb8ea', '#3a4566', '#f6a47a', '#e5483d'];
const pill = (t, kind) => `<span class="pill ${kind}">${t}</span>`;
const sgn = v => (v > 0 ? '+' : '') + ni(Math.round(v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json() });
const ISL = { 'Sumatra': 'Sumatra', 'Java-Bali': 'Jawa–Bali', 'Kalimantan': 'Kalimantan', 'Sulawesi': 'Sulawesi', 'Nusa Tenggara': 'Nusa Tenggara', 'Maluku': 'Maluku', 'Papua': 'Papua' };
const MODEL = m => m.replace('B1 island-group mean', 'B1 rata-rata kelompok pulau').replace('B2 night light only', 'B2 Night Lights saja (garis lurus)').replace('B3 unlit-pop share only', 'B3 Area Gelap saja (garis lurus)')
  .replace('Direct sort: unlit share (0.6)', 'Urutan langsung Area Gelap (tanpa penyesuaian)').replace('Direct sort: night light (minus mean radiance)', 'Urutan langsung Night Lights (tanpa penyesuaian)');
const FSET = { F1: '33 fitur', F0: '25 fitur', Fno: '24 fitur tanpa Night Lights' };
const modelSet = m => m.replace(/\[(F1|F0|Fno)\]/, (_, k) => '(' + FSET[k] + ')');

function table(el, head, rows, left = 1, caption = '') {
  el.innerHTML = (caption ? `<caption>${esc(caption)}</caption>` : '') + '<thead><tr>' + head.map((h, k) => `<th scope="col" class="${k < left ? 'l' : ''}">${h}</th>`).join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map((c, k) => `<td class="${k < left ? 'l' : ''}">${c}</td>`).join('') + '</tr>').join('') + '</tbody>';
}
const ci = (v, lo, hi, d = 2) => `${nf(v, d)} [${nf(lo, d)}; ${nf(hi, d)}]`;

/* ---------- gerak (dimatikan bila pengguna meminta gerak dikurangi) ---------- */
const ease = t => 1 - Math.pow(1 - t, 3);
function countUp(el, to, d = 0, dur = 900) {
  const fin = d ? nf(to, d) : ni(Math.round(to));
  if (RM || !isFinite(to)) { el.textContent = fin; return }
  const t0 = performance.now();
  (function f(t) { const k = Math.min(1, (t - t0) / dur); el.textContent = d ? nf(to * ease(k), d) : ni(Math.round(to * ease(k))); if (k < 1) requestAnimationFrame(f); else el.textContent = fin })(t0);
}
const io = ('IntersectionObserver' in window && !RM) ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); e.target.dispatchEvent(new Event('reveal')); io.unobserve(e.target) } }), { threshold: .12 }) : null;
function reveal(el) { if (!el) return; if (!io) { el.classList.add('in'); el.dispatchEvent(new Event('reveal')); return } io.observe(el) }
function animateBox(svg, from, to, dur = 750) {
  if (RM) { svg.setAttribute('viewBox', to.map(x => Math.round(x)).join(' ')); return }
  const t0 = performance.now(); svg._anim = t0;
  (function f(t) { if (svg._anim !== t0) return; const k = Math.min(1, (t - t0) / dur), e = ease(k); svg.setAttribute('viewBox', from.map((a, i) => Math.round(a + (to[i] - a) * e)).join(' ')); if (k < 1) requestAnimationFrame(f) })(t0);
}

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
  const shapes = [];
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
  svg.innerHTML = '<defs><pattern id="hatch' + svg.id + '" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="#0b1427"/><line x1="0" y1="0" x2="0" y2="3" stroke="#8da0c2" stroke-width="1.1"/></pattern></defs>';
  const paths = [];
  for (const s of shapes) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', s.d); p.setAttribute('fill-rule', 'evenodd');
    if (s.i >= 0) { p.dataset.i = s.i; paths[s.i] = p; if (s.c && !RM) p.style.setProperty('--d', (s.c.cx / 2000 * .8).toFixed(2) + 's') }
    else { p.setAttribute('class', s.k); if (s.k === 'tanpa_data') { p.dataset.nodata = s.n; p.setAttribute('fill', 'url(#hatch' + svg.id + ')') } }
    svg.appendChild(p);
  }
  if (!RM) setTimeout(() => svg.querySelectorAll('path').forEach(p => { p.style.animation = 'none' }), 2200);
  return paths;
}
function hover(svg, D, text) {
  svg.addEventListener('pointermove', e => {
    const p = e.target.closest('path'); let h = '';
    if (p && p.dataset.i !== undefined) h = text(D[+p.dataset.i]); else if (p && p.dataset.nodata) h = `<b>${esc(p.dataset.nodata)}</b><br>DKI Jakarta tidak tercakup.`;
    if (!h) { tip.style.display = 'none'; return }
    tip.innerHTML = h; tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 8) + 'px';
  });
  svg.addEventListener('pointerleave', () => tip.style.display = 'none');
}

/* ---------- kotak pencarian kustom (combobox) ---------- */
let cbN = 0;
function combo(input, D, onPick) {
  const wrap = input.closest('.cb'), id = 'cb' + (++cbN), ul = document.createElement('ul');
  ul.className = 'cbl'; ul.id = id; ul.setAttribute('role', 'listbox'); ul.hidden = true; wrap.appendChild(ul);
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', id); input.setAttribute('aria-expanded', 'false');
  let items = [], act = -1;
  const mark = (t, q) => { const k = t.toLowerCase().indexOf(q); return k < 0 || !q ? esc(t) : esc(t.slice(0, k)) + '<mark>' + esc(t.slice(k, k + q.length)) + '</mark>' + esc(t.slice(k + q.length)) };
  const close = () => { ul.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); act = -1 };
  const setAct = k => { act = k; ul.querySelectorAll('[role=option]').forEach((o, j) => { o.setAttribute('aria-selected', j === k); o.classList.toggle('on', j === k) }); if (k >= 0) { const o = ul.children[k]; input.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }) } else input.removeAttribute('aria-activedescendant') };
  function open() {
    const q = input.value.trim().toLowerCase(); if (!q) { close(); return }
    items = D.map((d, i) => i).filter(i => (D[i].n + ' ' + D[i].p).toLowerCase().includes(q))
      .sort((a, b) => (D[b].n.toLowerCase().startsWith(q) - D[a].n.toLowerCase().startsWith(q)) || D[a].n.localeCompare(D[b].n, 'id')).slice(0, 8);
    ul.innerHTML = items.length ? items.map((i, k) => `<li role="option" id="${id}o${k}" aria-selected="false" data-k="${k}"><span>${mark(D[i].n, q)}</span><small>${mark(D[i].p, q)}</small></li>`).join('') : '<li role="option" aria-disabled="true" class="none">Tidak ditemukan</li>';
    ul.hidden = false; input.setAttribute('aria-expanded', 'true'); setAct(items.length ? 0 : -1);
  }
  const pick = k => { const i = items[k]; if (i === undefined) return; input.value = D[i].n + ', ' + D[i].p; close(); onPick(i) };
  input.addEventListener('input', open);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (ul.hidden) open(); else setAct((act + 1) % items.length) }
    else if (e.key === 'ArrowUp' && !ul.hidden) { e.preventDefault(); setAct((act - 1 + items.length) % items.length) }
    else if (e.key === 'Enter' && !ul.hidden && act >= 0) { e.preventDefault(); pick(act) }
    else if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); close() }
    else if (e.key === 'Tab') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  ul.addEventListener('mousedown', e => { e.preventDefault(); const li = e.target.closest('[data-k]'); if (li) pick(+li.dataset.k) });
}

/* ---------- grafik model dan pembanding ---------- */
function modelChart(el, R) {
  const P = R.metrik.filter(r => r.design === 'province held out' && r.group === 'ALL'), g = m => P.find(r => r.model === m);
  const AM = '#ffb347', CY = '#5ccbff';
  const ROWS = [
    ['Direct sort: unlit share (0.6)', 'Urutan Area Gelap', 'tanpa ML', AM],
    ['B3 unlit-pop share only', 'Aturan Area Gelap', 'tanpa ML', AM],
    ['Random Forest [F1]', 'Random Forest', 'model ML', CY],
    ['XGBoost [F1]', 'XGBoost', 'model ML', CY],
    ['Elastic Net [F1]', 'Elastic Net', 'model ML', CY],
    ['B2 night light only', 'Aturan Night Lights', 'tanpa ML', AM],
    ['B1 island-group mean', 'Rata-rata pulau', 'tanpa ML', AM]];
  const MET = { Spearman: ['Spearman', 'Skor urutan', .5, 'target 0,50', 'Spearman'], R2: ['R2', 'Akurasi nilai', null, '', 'R²'], Prec_top20: ['Prec_top20', 'Ketepatan 20% teratas', .6, 'target 0,60', 'Presisi 20% teratas'] };
  let cur = 'Spearman';
  const nSig = R.konfirmatori.filter(r => r['reject_at_0.05']).length;
  el.innerHTML = `<div class="mhead"><div class="chips" role="group" aria-label="Ukuran">${Object.entries(MET).map(([k, v]) => `<button type="button" data-met="${k}" title="${v[4]}" aria-pressed="${k === cur}">${v[1]}</button>`).join('')}</div></div><div id="mrows"></div>
  <div class="sw"><span><i style="background:${CY}"></i>Model ML</span><span><i style="background:${AM}"></i>Tanpa ML</span><span><i style="background:#fff;height:2px;vertical-align:3px"></i>Rentang kepastian 95%</span></div>
  <div class="verdict" role="note"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffb347" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg><p style="margin:0"><b>Random Forest tidak mengungguli cara sederhana (Area Gelap).</b> ${nSig === 0 ? `Tidak ada selisih yang terbukti nyata secara statistik (${nSig} dari ${R.konfirmatori.length} uji konfirmatori lolos koreksi Holm).` : ''}</p></div>`;
  const draw = first => {
    const [key, lab, ref, refTxt] = MET[cur];
    $('#mrows').innerHTML = ROWS.map(([m, name, sub, c], k) => {
      const r = g(m), v = r ? r[key] : null, lo = r ? r['lo_' + key] : null, hi = r ? r['hi_' + key] : null, has = v != null;
      return `<div class="row"><div class="nm">${name}<small>${sub}</small></div><div class="tr" title="${esc(name)}: ${has ? ci(v, lo, hi, 3) : 'tidak berlaku'}">${has ? `<b style="--w:${(v * 100).toFixed(1)}%;--c:${c};--dl:${(k * .07).toFixed(2)}s"></b>` : ''}${has && lo != null ? `<u style="--l:${(lo * 100).toFixed(1)}%;--ww:${((hi - lo) * 100).toFixed(1)}%"></u>` : ''}${ref ? `<s style="position:absolute;top:-3px;bottom:-3px;left:${ref * 100}%;border-left:1.5px dashed #b9a2ff" title="${refTxt}"></s>` : ''}</div><div class="v">${has ? nf(v) : '–'}</div></div>`;
    }).join('') + (ref ? `<p class="small" style="margin:6px 0 0"><span style="color:#d5c8ff">┆</span> garis putus-putus ungu: ${refTxt}</p>` : '');
    el.classList.remove('in'); void el.offsetWidth; if (!first || RM || !io) requestAnimationFrame(() => el.classList.add('in'));
  };
  el.querySelectorAll('[data-met]').forEach(b => b.onclick = () => { cur = b.dataset.met; el.querySelectorAll('[data-met]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw() });
  draw(true); reveal(el);
}

/* ---------- halaman peta ---------- */
async function pageIndex(ver) {
  const [dj, gj, R] = await Promise.all([getJSON('data/districts.json'), getJSON('data/distrik.geojson'), getJSON('data/ringkasan.json')]);
  const D = dj.rows, N = D.length, shapes = prepGeo(gj), NPROV = new Set(D.map(d => d.p)).size;
  const mp = Object.fromEntries(R.metrik.filter(r => r.design === 'province held out' && r.group === 'ALL').map(r => [r.model, r]));
  const dsort = mp['Direct sort: unlit share (0.6)'], rfm = mp['Random Forest [F1]'];

  /* ringkasan angka */
  $('#kpis').innerHTML = `<div class="kpi"><b data-cu="${N}">${ni(N)}</b><span>Kabupaten/Kota</span></div>
   <div class="kpi"><b data-cu="${ver.n_desa}">${ni(ver.n_desa)}</b><span>Desa</span></div>
   <div class="kpi m1" title="Seberapa cocok urutan Area Gelap dengan PODES (skala 0 sampai 1)"><b data-cu="${dsort.Spearman}" data-d="2">${nf(dsort.Spearman)}</b><span>Skor Area Gelap</span></div>
   <div class="kpi m2" title="Seberapa cocok urutan Random Forest dengan PODES (skala 0 sampai 1)"><b data-cu="${rfm.Spearman}" data-d="2">${nf(rfm.Spearman)}</b><span>Skor Random Forest</span></div>`;
  $('#kpis').addEventListener('reveal', () => $('#kpis').querySelectorAll('[data-cu]').forEach(e => countUp(e, +e.dataset.cu, +(e.dataset.d || 0), 1100)));
  reveal($('#kpis'));
  modelChart($('#modelChart'), R);

  /* peta */
  const byLabel = new Map(D.map((d, i) => [(d.n + ', ' + d.p).toLowerCase(), i]));
  const findD = v => { v = v.trim().toLowerCase(); if (!v) return -1; if (byLabel.has(v)) return byLabel.get(v); return D.findIndex(d => d.n.toLowerCase() === v) };
  const views = { Semua: [0, 0, 2000, 700] };
  for (const g of Object.keys(ISL)) {
    const ids = D.filter(d => d.g === g).map(d => d.id); let lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const s of shapes) if (ids.includes(s.i)) { lo = [Math.min(lo[0], s.lo[0]), Math.min(lo[1], s.lo[1])]; hi = [Math.max(hi[0], s.hi[0]), Math.max(hi[1], s.hi[1])] }
    views[g] = [lo[0] - 14, lo[1] - 14, hi[0] - lo[0] + 28, hi[1] - lo[1] + 28];
  }
  { let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const s of shapes) if (s.i >= 0 || s.k === 'tanpa_data') { lo = [Math.min(lo[0], s.lo[0]), Math.min(lo[1], s.lo[1])]; hi = [Math.max(hi[0], s.hi[0]), Math.max(hi[1], s.hi[1])] } views.Semua = [lo[0] - 8, lo[1] - 8, hi[0] - lo[0] + 16, hi[1] - lo[1] + 16] }
  const geo = {}; for (const s of shapes) if (s.i >= 0) geo[s.i] = s.c;
  const m1 = buildMap($('#map1'), shapes), m2 = buildMap($('#map2'), shapes);
  const setBox = (svg, b) => svg.setAttribute('viewBox', b.map(x => Math.round(x)).join(' '));
  setBox($('#map1'), views.Semua); setBox($('#map2'), views.Semua);
  const ping = document.createElementNS(NS, 'circle'); ping.setAttribute('class', 'ping'); $('#map1').appendChild(ping);
  const ring = document.createElementNS(NS, 'circle'); ring.setAttribute('class', 'ring'); $('#map1').appendChild(ring);
  D.forEach((d, i) => { if (d.fw) m1[i].classList.add('lemah') });

  const gapCol = v => catIdx(v);
  const GL = ['Tidak ada', 'Rendah (sampai 10%)', 'Sedang (10–30%)', 'Tinggi (30–60%)', 'Sangat tinggi (di atas 60%)'];
  const LAYERS = {
    gap: { note: 'Persentase desa yang masih punya keluarga tanpa listrik.', col: d => gapCol(d.y), c: SEQ, l: GL },
    unlit: { note: 'Persentase penduduk yang tinggal di area gelap menurut satelit.', col: d => d.u < .25 ? 0 : d.u < .5 ? 1 : d.u < .75 ? 2 : d.u < .95 ? 3 : 4, c: SEQ, l: ['Sedikit (di bawah 25%)', 'Beberapa (25–50%)', 'Banyak (50–75%)', 'Hampir semua (75–95%)', 'Nyaris seluruhnya (95% ke atas)'] },
    rf: { note: 'Tebakan Random Forest untuk persentase desa yang belum berlistrik penuh.', col: d => gapCol(Math.max(0, d.rfp)), c: SEQ, l: GL },
    diff: { note: 'Merah: satelit menilai wilayah ini lebih parah dari PODES. Biru: lebih ringan.', col: d => d.df < -150 ? 0 : d.df < -50 ? 1 : d.df <= 50 ? 2 : d.df <= 150 ? 3 : 4, c: DIV, l: ['Satelit jauh lebih ringan', 'Satelit sedikit lebih ringan', 'Sejalan', 'Satelit sedikit lebih parah', 'Satelit jauh lebih parah'] }
  };
  let layer = 'gap', selected = Math.max(0, D.findIndex(d => d.n === 'Asmat')), view = 'Semua';
  function paint() {
    const L = LAYERS[layer]; D.forEach((d, i) => { m1[i].style.fill = L.c[L.col(d)] });
    $('#layerNote').textContent = L.note;
    $('#legend').innerHTML = L.l.map((t, k) => `<span><i style="background:${L.c[k]}"></i>${t}</span>`).join('') + '<span><i class="vio"></i>Prediksi kurang akurat</span>';
  }
  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => { layer = b.dataset.layer; document.querySelectorAll('[data-layer]').forEach(x => x.setAttribute('aria-pressed', x === b)); paint() });
  $('#zoom').innerHTML = Object.keys(views).map(k => `<button type="button" data-view="${k}" aria-pressed="${k === 'Semua'}">${k === 'Semua' ? 'Seluruh Indonesia' : ISL[k]}</button>`).join('');
  let curBox = views.Semua;
  function placeRing() { const g = geo[selected], w = views[view][2]; for (const c of [ring, ping]) { c.setAttribute('cx', g.cx); c.setAttribute('cy', g.cy); c.setAttribute('r', w * .012); c.style.display = g.sz < w * .015 ? '' : 'none' } }
  function setView(k) { view = k; animateBox($('#map1'), curBox, views[k]); curBox = views[k]; document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x.dataset.view === k)); placeRing() }
  $('#zoom').onclick = e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view) };

  const ties = v => v > 1 ? ' (seri)' : '';
  function villages(d, cols, sz) {
    const gap = 2, rows = Math.ceil(d.v / cols), W = cols * (sz + gap), H = rows * (sz + gap); let on = '', off = '';
    for (let k = 0; k < d.v; k++) { const x = (k % cols) * (sz + gap), y = Math.floor(k / cols) * (sz + gap); const r = `M${x + .5} ${y + .5}h${sz - 1}v${sz - 1}h-${sz - 1}z`; if (k < d.c) on += r; else off += r }
    return `<svg class="villages" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${d.c} dari ${d.v} desa belum sepenuhnya berlistrik"><g><path d="${off}" fill="none" stroke="#3b4c70"/><path d="${on}" fill="#ffb347" stroke="#ffb347"/></g></svg>`;
  }
  const pulau = Object.fromEntries(R.pulau.map(p => [p.kelompok, p]));
  const nonpln = d => d.nps >= .2 ? `${pc(d.nps)} desanya memakai listrik non-PLN, mungkin itu penyebabnya.` : `Hanya ${pc(d.nps)} desanya memakai listrik non-PLN, jadi penyebabnya belum jelas.`;
  const flagHtml = (d, ok) => {
    let h = '';
    if (d.fw) { const p = pulau[d.g]; h += `<div class="flag"><b>Prediksi kurang akurat</b> di ${ISL[d.g]}: kecocokan Area Gelap dengan PODES hanya ${nf(p.spearman_aturan)}, di bawah ${nf(R.ambang_tampilan_kesesuaian)}. Cek dengan data lokal.</div>` }
    if (d.fj) h += `<div class="flag j"><b>Satelit dan PODES tidak sejalan.</b> Satelit menaruhnya di peringkat ${d.ru}, PODES di peringkat ${d.rc}. ${d.df > 0 ? nonpln(d) : 'Satelit menilai wilayah ini jauh lebih ringan dari PODES.'}</div>`;
    else if (ok) h += `<div class="flag ok"><b>Satelit dan PODES sejalan</b> untuk wilayah ini.</div>`;
    return h;
  };
  const pos = v => ((v - 1) / (N - 1) * 100).toFixed(1) + '%';
  function card() {
    const d = D[selected];
    const k = catIdx(d.y);
    $('#card').innerHTML = `<h3>${esc(d.n)}</h3><p class="sub">${esc(d.p)} · ${ISL[d.g]}</p>
    <div class="bigrow"><span class="big mono" aria-hidden="true" id="bigc">${ni(d.c)}</span><span aria-hidden="true">dari ${ni(d.v)} desa</span></div>
    <p class="cat"><span class="catb" style="--c:${SEQ[k]}">${CAT[k]}</span>${d.y === 0 ? `Semua desa di ${esc(d.n)} sudah berlistrik penuh.` : `${pc(d.y)} desa di ${esc(d.n)} belum sepenuhnya berlistrik.`}</p>
    <span class="sr">${ni(d.c)} dari ${ni(d.v)} desa belum sepenuhnya berlistrik.</span>
    <div class="track" aria-hidden="true"><b id="bigbar"></b></div>
    ${villages(d, 36, 8)}
    <div class="ranks"><div class="lab" style="margin-bottom:4px">Urutan kesenjangan (dari ${N})</div>
     <div class="rk"><span>PODES</span><div class="rt"><i data-x="${pos(d.rc)}" style="--c:#fff"></i></div><b>${d.rc}${ties(d.tc)}</b></div>
     <div class="rk"><span>Area Gelap</span><div class="rt"><i data-x="${pos(d.ru)}" style="--c:#ffb347"></i></div><b>${d.ru}${ties(d.tu)}</b></div>
     <div class="rk"><span>Random Forest</span><div class="rt"><i data-x="${pos(d.rf)}" style="--c:#5ccbff"></i></div><b>${d.rf}</b></div></div>
    <dl class="facts"><dt>Area Gelap</dt><dd>${pc(d.u, 1)}</dd><dt>Desa tanpa jaringan PLN</dt><dd>${ni(d.ng)}</dd><dt>Desa non-PLN</dt><dd>${ni(d.np)}</dd><dt>Night Lights 2023 (nW/cm²/sr)</dt><dd>${nf(d.l)}</dd><dt>Selisih peringkat (+ = satelit lebih parah)</dt><dd>${sgn(d.df)}</dd></dl>${flagHtml(d)}`;
    countUp($('#bigc'), d.c, 0, 800);
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#bigbar').style.width = (d.y * 100) + '%'; document.querySelectorAll('#card .rt i').forEach(i => i.style.setProperty('--x', i.dataset.x)) }));
  }
  function select(i, zoomTo) {
    m1[selected].classList.remove('sel'); selected = i; m1[i].classList.add('sel'); $('#map1').insertBefore(m1[i], ping);
    if (zoomTo) setView(D[i].g); else placeRing(); card();
  }
  combo($('#search'), D, i => select(i, true));
  $('#search').addEventListener('input', e => { const i = byLabel.get(e.target.value.toLowerCase()); if (i !== undefined) select(i, true) });
  $('#search').addEventListener('change', e => { const i = findD(e.target.value); if (i >= 0) select(i, true) });
  hover($('#map1'), D, d => `<b>${esc(d.n)}</b>, ${esc(d.p)}<br>${pc(d.y)} desa belum berlistrik penuh (${d.c} dari ${d.v})<br>Area Gelap ${pc(d.u, 1)}<br>Peringkat PODES ${d.rc}, Area Gelap ${d.ru}`);
  $('#map1').addEventListener('click', e => { const p = e.target.closest('path'); if (p && p.dataset.i !== undefined) select(+p.dataset.i, false) });

  /* tabel peringkat */
  const COLS = [['Peringkat', d => d.ru], ['Kabupaten/kota', d => d.n], ['Provinsi', d => d.p], ['Pulau', d => ISL[d.g]], ['Area Gelap', d => d.u], ['Desa belum berlistrik penuh', d => d.y], ['Peringkat PODES', d => d.rc], ['Penanda', d => (d.fw ? 1 : 0) + (d.fj ? 2 : 0)]];
  let sortCol = 0, sortDir = 1, tg = '';
  $('#tchips').innerHTML = ['', ...Object.keys(ISL)].map(k => `<button type="button" data-tg="${k}" aria-pressed="${k === ''}">${k ? ISL[k] : 'Semua'}</button>`).join('');
  $('#tchips').onclick = e => { const b = e.target.closest('[data-tg]'); if (!b) return; tg = b.dataset.tg; document.querySelectorAll('[data-tg]').forEach(x => x.setAttribute('aria-pressed', x === b)); allTable() };
  const view_ = () => { const q = $('#tsearch').value.trim().toLowerCase();
    return D.map((d, i) => i).filter(i => (!tg || D[i].g === tg) && (!q || (D[i].n + ' ' + D[i].p).toLowerCase().includes(q))).sort((a, b) => { const x = COLS[sortCol][1](D[a]), y = COLS[sortCol][1](D[b]); return ((typeof x === 'string') ? x.localeCompare(y, 'id') : x - y) * sortDir || D[a].ru - D[b].ru }) };
  const dbar = (v, t) => `<span class="db" style="--w:${(v * 100).toFixed(0)}%"><span>${t}</span></span>`;
  function allTable() {
    const ids = view_(); $('#tcount').textContent = `${ids.length} dari ${N} wilayah. Klik judul kolom untuk mengurutkan, klik nama untuk membukanya di peta.`;
    $('#all').innerHTML = '<thead><tr>' + COLS.map((c, k) => `<th scope="col" class="${(k >= 1 && k <= 3) || k === 7 ? 'l' : ''}" aria-sort="${k === sortCol ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${k}">${c[0]}${k === sortCol ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('') + '</tr></thead><tbody>' +
      ids.map(i => { const d = D[i]; return `<tr><td>${d.ru}</td><td class="l"><button type="button" data-go="${i}">${esc(d.n)}</button></td><td class="l">${esc(d.p)}</td><td class="l">${ISL[d.g]}</td><td>${dbar(d.u, pc(d.u, 1))}</td><td>${dbar(d.y, pc(d.y))}</td><td>${d.rc}</td><td class="l">${d.fw ? pill('Kurang akurat', 'warn') + ' ' : ''}${d.fj ? pill('Tidak sejalan', 'warn') : ''}</td></tr>` }).join('') + '</tbody>';
  }
  $('#all').addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (!b) return; const k = +b.dataset.sort; sortDir = k === sortCol ? -sortDir : 1; sortCol = k; allTable() });
  $('#tsearch').addEventListener('input', allTable);
  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { select(+b.dataset.go, true); $('#peta').scrollIntoView() } });

  /* Priority List */
  const order = [...D.keys()].sort((a, b) => D[b].u - D[a].u || D[a].l - D[b].l); let list = new Set(), thr = 0;
  const CIRC = 2 * Math.PI * 54; $('#ringfg').style.strokeDasharray = CIRC;
  const HIT = '#3aa0ff', FA = '#ffb347', MISS = '#ff4d7e', NONE = '#1b2440';
  function shortlist() {
    const s = +$('#share').value, k = Math.round(s / 100 * N); const lst = order.slice(0, k); list = new Set(lst); thr = D.map(d => d.y).sort((a, b) => b - a)[k - 1];
    let hit = 0, missed = 0, top = 0;
    D.forEach((d, i) => { const T = d.y >= thr && d.y > 0, L = list.has(i); if (T) top++; if (T && L) hit++; if (T && !L) missed++; m2[i].style.fill = L && T ? HIT : L ? FA : T ? MISS : NONE });
    $('#shareLab').textContent = `Tampilkan ${s}% wilayah teratas (${k} dari ${N})`;
    $('#rate').innerHTML = `<b>${hit} dari ${k}</b> wilayah di daftar memang termasuk yang paling bermasalah di PODES. Kalau dipilih asal, hanya sekitar ${pct(top / N)} yang kena. <b>${missed}</b> wilayah bermasalah lainnya tidak terjaring.`;
    $('#ringfg').style.strokeDashoffset = CIRC * (1 - hit / k); $('#ringtxt').textContent = pct(hit / k);
  }
  $('#rateNote').textContent = `Ketepatan daftar 20% teratas: Area Gelap ${pct(dsort.Prec_top20)}, Random Forest ${pct(rfm.Prec_top20)}. Target kami 60%, ${Math.max(dsort.Prec_top20, rfm.Prec_top20) >= .6 ? 'tercapai oleh salah satunya.' : 'belum tercapai oleh keduanya.'}`;
  $('#share').oninput = shortlist;
  hover($('#map2'), D, d => { const i = d.id, L = list.has(i), T = d.y >= thr && d.y > 0; return `<b>${esc(d.n)}</b><br>${L && T ? 'Tepat sasaran' : L ? 'Salah sasaran' : T ? 'Terlewat' : 'Bukan prioritas'}<br>Peringkat Area Gelap ${d.ru}, peringkat PODES ${d.rc}` });
  $('#daftar .legend').innerHTML = `<span><i style="background:${HIT}"></i>Tepat sasaran</span><span><i style="background:${FA}"></i>Salah sasaran</span><span><i style="background:${MISS}"></i>Terlewat</span><span><i style="background:${NONE}"></i>Bukan prioritas</span>`;

  /* banding */
  const start = ['Asmat', 'Tambrauw', '', ''].map(n => n ? (() => { const d = D.find(x => x.n === n); return d.n + ', ' + d.p })() : '');
  $('#cmpInputs').innerHTML = start.map((v, k) => `<div class="group"><label for="cmp${k}">Kabupaten/kota ${k + 1}${k > 1 ? ' (opsional)' : ''}</label><div class="cb"><input type="text" id="cmp${k}" value="${esc(v)}" autocomplete="off"></div></div>`).join('');
  document.querySelectorAll('#cmpInputs input').forEach(x => combo(x, D, () => compare()));
  function compare() {
    const ids = [...document.querySelectorAll('#cmpInputs input')].map(x => findD(x.value)).filter(i => i >= 0);
    $('#cmp').innerHTML = ids.length ? ids.map(i => { const d = D[i]; return `<div><h3>${esc(d.n)}</h3><p class="small" style="margin:0">${esc(d.p)}</p>
    <div class="bigrow" style="margin-top:10px"><span class="big mono">${pc(d.y)}</span><span>desa belum berlistrik penuh</span></div><div class="track"><b style="--w:${d.y * 100}%;width:${d.y * 100}%"></b></div>
    <div class="mt"><span>Jumlah desa</span><b>${ni(d.c)} dari ${ni(d.v)}</b><span>Area Gelap</span><b>${pc(d.u, 1)}</b><span>Peringkat PODES</span><b>${d.rc}</b><span>Peringkat Area Gelap</span><b>${d.ru}</b><span>Desa non-PLN</span><b>${pc(d.nps)}</b><span>Night Lights</span><b>${nf(d.l)}</b></div>
    ${flagHtml(d, true)}</div>` }).join('') : '<p>Pilih kabupaten/kota pada kotak di atas.</p>';
  }
  $('#cmpInputs').addEventListener('input', compare);

  /* wilayah lemah */
  const weak = R.pulau.filter(p => p.lemah).map(p => p.nama);
  $('#wilayahNote').textContent = `Seberapa cocok Area Gelap dengan PODES di tiap pulau. ${weak.length ? weak.join(' dan ') + ' paling kurang cocok (di bawah ' + nf(R.ambang_tampilan_kesesuaian) + ').' : 'Semua pulau di atas ' + nf(R.ambang_tampilan_kesesuaian) + '.'}`;
  table($('#islandTable'), ['Pulau', 'Jumlah', 'Area Gelap', 'Random Forest', 'Peta pembanding (eksploratori)', 'Status'],
    R.pulau.map(p => [p.nama, p.n, nf(p.spearman_aturan), nf(p.spearman_rf), nf(p.spearman_peta_terbitan), p.lemah ? pill('Lemah', 'warn') : pill('Cukup', 'ok')]), 1, 'Kecocokan dengan PODES per pulau (skor 0 sampai 1)');
  function chart() {
    const rows = R.pulau, W = Math.max(340, Math.min(760, $('#chart').parentNode.clientWidth - 36)), left = W < 500 ? 96 : 120, rh = 38, H = rows.length * rh + 46, x = v => left + v * (W - left - 16); let s = '';
    for (const t of [0, .2, .4, .6, .8, 1]) s += `<line x1="${x(t)}" y1="4" x2="${x(t)}" y2="${H - 40}" stroke="rgba(150,178,230,.16)"/><text class="ax" x="${x(t)}" y="${H - 22}" text-anchor="middle">${nf(t, 1)}</text>`;
    s += `<line x1="${x(R.ambang_tampilan_kesesuaian)}" y1="4" x2="${x(R.ambang_tampilan_kesesuaian)}" y2="${H - 40}" stroke="#b9a2ff" stroke-dasharray="4 3"/>`;
    rows.forEach((r, k) => { const y = k * rh + 22, dl = (k * .08).toFixed(2) + 's';
      if (r.lemah) s += `<rect x="0" y="${y - 17}" width="${W}" height="${rh - 2}" rx="6" fill="rgba(185,162,255,.1)"/>`;
      s += `<text x="4" y="${y + 4}">${r.nama}</text><line class="gl" x1="${x(0)}" y1="${y}" x2="${x(1)}" y2="${y}" stroke="rgba(150,178,230,.25)"/>`;
      s += `<circle class="dot" style="--dl:${dl}" cx="${x(r.spearman_aturan)}" cy="${y - 7}" r="6" fill="#ffb347"><title>${r.nama}: Area Gelap ${nf(r.spearman_aturan)}</title></circle>`;
      s += `<rect class="dot" style="--dl:${dl}" x="${x(r.spearman_rf) - 5.5}" y="${y - 5.5}" width="11" height="11" fill="#5ccbff"><title>${r.nama}: Random Forest ${nf(r.spearman_rf)}</title></rect>`;
      if (r.spearman_peta_terbitan != null) s += `<path class="dot" style="--dl:${dl}" d="M${x(r.spearman_peta_terbitan)} ${y + 1}l6.5 6.5-6.5 6.5-6.5-6.5z" fill="#b9a2ff"><title>${r.nama}: peta pembanding ${nf(r.spearman_peta_terbitan)}</title></path>` });
    s += `<text class="ax" x="${x(.5)}" y="${H - 4}" text-anchor="middle">kecocokan dengan PODES (0 sampai 1)</text>`;
    $('#chart').setAttribute('viewBox', `0 0 ${W} ${H}`); $('#chart').innerHTML = s;
  }
  const fr = R.empat_distrik;
  { const f = n => fr.find(r => r.kabkota === n), A = f('Asmat'), T = f('Tambrauw'), K = f('Konawe Utara');
    $('#fourNote').textContent = `Asmat dan Tambrauw sama-sama gelap di satelit, tetapi ${pc(A.gap_share)} desa di Asmat belum berlistrik penuh, sedangkan di Tambrauw hanya ${pc(T.gap_share)}. Di Tambrauw, ${pc(T.nonpln_share)} desanya memakai listrik non-PLN, yang bisa menjelaskan hasilnya. Di Konawe Utara, listrik non-PLN nyaris tidak ada (${pc(K.nonpln_share)}), jadi penjelasan itu tidak berlaku. Ini baru dugaan awal.` }
  const KL = c => c.startsWith('within') ? pill('Sejalan', 'ok') : c.startsWith('rule much higher') ? pill('Satelit lebih parah', 'warn') : pill('Satelit lebih ringan', 'warn');
  table($('#four'), ['Kabupaten/kota (provinsi)', 'Pulau', 'Desa belum berlistrik penuh', 'Area Gelap', 'Desa non-PLN', 'Desa tanpa jaringan', 'Selisih peringkat', 'Satelit vs PODES'],
    fr.map(r => [`${esc(r.kabkota)} (${esc(r.prov_name)})`, ISL[r.island], pc(r.gap_share), pc(r.s_pu06, 1), pc(r.nonpln_share), pc(r.nogrid_share), sgn(r.rank_diff), KL(r.class)]), 2);

  paint(); select(selected, false); shortlist(); compare(); allTable(); chart();
  $('#chart').addEventListener('reveal', () => $('#chart').classList.add('chart-in')); reveal($('#chart'));
  document.querySelectorAll('.rv').forEach(reveal);
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { chart(); $('#chart').classList.remove('chart-in') }, 150) });
}

/* ---------- halaman metodologi ---------- */
async function pageMetodologi() {
  const R = await getJSON('data/ringkasan.json'); const P = R.metrik.filter(r => r.design === 'province held out' && r.group === 'ALL'); const g = m => P.find(r => r.model === m);
  const rf = g('Random Forest [F1]'), b3 = g('B3 unlit-pop share only'), ds = g('Direct sort: unlit share (0.6)'), k = R.konfirmatori, kb = k.find(r => r.id === 'b');
  $('#tiles').innerHTML = `<div class="tile c"><b>${nf(rf.Spearman)}</b><span>Skor Random Forest</span></div><div class="tile a"><b>${nf(b3.Spearman)}</b><span>Skor Aturan Area Gelap</span></div><div class="tile a"><b>${nf(ds.Spearman)}</b><span>Skor Urutan Area Gelap</span></div><div class="tile"><b>${k.filter(r => r['reject_at_0.05']).length} dari ${k.length}</b><span>Uji signifikan</span></div>`;
  modelChart($('#modelChart'), R);
  $('#ringkas').innerHTML = `<ul class="tight">
  <li>Selisih skor Random Forest terhadap aturan Area Gelap kecil dan condong negatif. Keunggulan R² Random Forest atas aturan B3 (+${nf(kb.estimate)}) dibaca sebagai arah, bukan bukti.</li>
  <li>Model sangat bergantung pada Night Lights, tetapi kebutuhannya lebih lemah: fitur lain menggantikan sebagian besar informasinya.</li>
  <li>Analisis non-PLN mendukung sebagian saja. Semua nilai p pada analisis ini tidak dikoreksi dan eksploratori.</li></ul>`;
  const label = m => modelSet(MODEL(m));
  const order = ['B1 island-group mean', 'B2 night light only', 'B3 unlit-pop share only', 'Direct sort: unlit share (0.6)', 'Direct sort: night light (minus mean radiance)', 'Elastic Net [F1]', 'Random Forest [F1]', 'XGBoost [F1]'];
  table($('#t_metrik'), ['Metode', 'Spearman [CI 95%]', 'R² [CI 95%]', 'Presisi 20% teratas [CI 95%]'], order.map(m => { const r = g(m); return [label(m), ci(r.Spearman, r.lo_Spearman, r.hi_Spearman), r.R2 == null ? '–' : ci(r.R2, r.lo_R2, r.hi_R2), ci(r.Prec_top20, r.lo_Prec_top20, r.hi_Prec_top20)] }), 1, 'Provinsi ditahan, 508 kabupaten/kota');
  const KN = { a: 'Spearman: Random Forest dikurangi aturan B3, provinsi ditahan', b: 'R²: Random Forest dikurangi aturan B3, provinsi ditahan', c: 'Rata-rata Spearman dalam pulau: Random Forest dikurangi aturan B3, pulau ditahan', d: 'Spearman: Random Forest dikurangi urutan langsung Area Gelap, provinsi ditahan' };
  table($('#t_konf'), ['Perbandingan', 'Selisih [CI 95%]', 'p', 'p Holm', 'Signifikan'], k.map(r => [KN[r.id], ci(r.estimate, r.lo, r.hi, 3), nf(r.p, 3), nf(r.p_holm, 3), r['reject_at_0.05'] ? 'ya' : 'tidak']), 1, 'Empat perbandingan konfirmatori, koreksi Holm');
  $('#konfNote').textContent = 'Tidak satu pun dari empat perbandingan signifikan setelah koreksi Holm pada taraf 0,05. Keunggulan R² Random Forest dibaca sebagai arah, bukan bukti.';
  const PB = { 'best model Spearman >= 0.50 (province held out)': 'Spearman model terbaik ≥ 0,50 (provinsi ditahan)', 'best model beats B2 by >= 0.10 Spearman': 'Model terbaik mengalahkan B2 minimal 0,10 Spearman', 'best model beats B3 by >= 0.10 Spearman': 'Model terbaik mengalahkan B3 minimal 0,10 Spearman', 'best model Spearman >= 0.30 in most (>=4 of 7) held-out islands (island held out)': 'Spearman ≥ 0,30 di sebagian besar (≥ 4 dari 7) pulau yang ditahan', 'best model precision@top20% >= 0.60 (province held out)': 'Presisi 20% teratas ≥ 0,60 (provinsi ditahan)' };
  table($('#t_lulus'), ['Kriteria', 'Model terbaik', 'Nilai', 'Terpenuhi'], R.ambang_lulus.map(r => [PB[r.criterion] || r.criterion, modelSet(r.best_model), nf(r.value, r.value > 1 ? 0 : 3), r.met ? 'ya' : 'tidak']), 1);
  table($('#t_pulau'), ['Metode', 'Rata-rata Spearman dalam pulau [CI 95%]'], R.dalam_pulau.filter(r => r.mean_within_island_spearman != null).map(r => [label(r.model), ci(r.mean_within_island_spearman, r.lo, r.hi)]), 1, 'Pulau ditahan: rata-rata kesesuaian urutan di tujuh kelompok pulau');
  table($('#t_ablasi'), ['Model', 'Set fitur', 'Spearman', 'R²', 'Selisih Spearman terhadap 33 fitur [CI]'], R.ablasi.map(r => [r.model, FSET[r.featset], nf(r.Spearman, 3), nf(r.R2, 3), r.Spearman_vs_F1_diff == null ? '–' : ci(r.Spearman_vs_F1_diff, r.Spearman_vs_F1_lo, r.Spearman_vs_F1_hi, 3)]), 2, 'Ablasi: set fitur tanpa Night Lights (24 fitur)');
  const ab = R.ablasi.find(r => r.model === 'Random Forest' && r.featset === 'Fno');
  $('#ablasiNote').textContent = `Ketergantungan kuat, kebutuhan lebih lemah. Tanpa sembilan fitur Night Lights, Spearman Random Forest turun hanya ${nf(Math.abs(ab.Spearman_vs_F1_diff), 3)}, karena fitur lain seperti area terbangun menggantikannya. Hasil ini eksploratori.`;
  const BL = { 'all 24 other district features': '24 fitur kabupaten/kota lain', 'night-light block (mean radiance + 8 pixel shares)': 'blok Night Lights (rata-rata radiansi + 8 pangsa piksel)', 'pixel-share block (8 shares)': 'blok Area Gelap (8 pangsa)' };
  table($('#t_blok'), ['Model', 'Blok fitur', 'Penurunan R² (rata-rata)', 'Penurunan Spearman (rata-rata)'], R.pentingnya_blok.map(r => [r.model, BL[r.blok] || r.blok, nf(r.d_r2_rata, 3), nf(r.d_sp_rata, 3)]), 2, 'Pentingnya blok fitur lewat permutasi (eksploratori)');
  const NP = { 'rule much higher than census (> +150)': 'satelit jauh lebih parah dari sensus (> +150)', 'rule much lower than census (< -150)': 'satelit jauh lebih ringan dari sensus (< −150)', 'within 150': 'sejalan (dalam 150)' };
  const grp = R.non_pln.filter(r => NP[r.group]);
  table($('#t_nonpln'), ['Kelompok', 'Jumlah', 'Median pangsa non-PLN', 'Median pangsa tanpa jaringan', 'Median pangsa kesenjangan'], grp.map(r => [NP[r.group], r.n, nf(r.median_nonpln_share, 3), nf(r.median_nogrid_share, 3), nf(r.median_gap_share, 3)]), 1, 'Analisis non-PLN: kelompok menurut selisih peringkat (eksploratori, p tidak dikoreksi)');
  const hi = R.non_pln.find(r => r.group.startsWith('diff>+150 (n=') && r.group.endsWith('nonpln_share')), big = R.non_pln.find(r => r.group.startsWith('|diff|>150') && r.group.endsWith('nonpln_share')), dark = R.non_pln.find(r => r.group.startsWith('among dark districts') && r.group.includes('nonpln_share'));
  $('#nonplnNote').textContent = `Didukung sebagian: ${hi.n} kabupaten/kota yang dinilai satelit jauh lebih parah daripada sensus memiliki median pangsa non-PLN ${nf(hi.median_nonpln_share, 3)} dibandingkan ${nf(hi.median_rest, 3)} pada lainnya (p ${nf(hi.mannwhitney_p, 3)}, tidak dikoreksi). Bukan penjelasan umum: di 100 kabupaten/kota paling gelap, korelasi Spearman antara pangsa kesenjangan dan pangsa non-PLN hanya ${nf(dark.spearman)}. Semua nilai p eksploratori.`;
  const sa = R.sensitivitas_ambang;
  table($('#t_sens'), ['Variasi', 'Spearman (urutan langsung Area Gelap)', 'CI 95%'], sa.filter(r => r.feature.startsWith('s_pu')).map(r => [r.description.replace('unlit share, radiance <', 'Area Gelap, radiansi <').replace('(value inferred from column name; used in main analysis)', '(nilai disimpulkan dari nama kolom; dipakai dalam analisis utama)').replace('(value inferred from column name)', '(nilai disimpulkan dari nama kolom)'), nf(r.direct_sort_spearman, 3), ci(r.direct_sort_spearman, r.ci_lo, r.ci_hi, 3).replace(/^[^\[]*/, '')]), 1, 'Sensitivitas ambang Area Gelap (eksploratori)');
  const st = R.sensitivitas_tahun;
  if (st) $('#t_sens').insertAdjacentHTML('beforeend', '<table style="margin-top:16px"><caption>Sensitivitas tahun Night Lights tingkat kabupaten/kota: 2023 dibandingkan rata-rata 2019–2024 (eksploratori)</caption><thead><tr><th class="l">Model</th><th>Spearman 2023</th><th>Spearman 2019–2024</th><th>Selisih [CI]</th><th>R² 2023</th><th>R² 2019–2024</th><th>Selisih R² [CI]</th></tr></thead><tbody>' + st.map(r => `<tr><td class="l">${modelSet(r.model.replace('Night-light rule (B2)', 'Aturan Night Lights (B2)'))}</td><td>${nf(r.spearman_2023, 3)}</td><td>${nf(r.spearman_2019_2024, 3)}</td><td>${ci(r.diff_spearman, r.lo, r.hi, 3)}</td><td>${nf(r.r2_2023, 3)}</td><td>${nf(r.r2_2019_2024, 3)}</td><td>${ci(r.diff_r2, r.r2_lo, r.r2_hi, 3)}</td></tr>`).join('') + '</tbody></table>');
  const pb = R.peta_terbitan;
  $('#pubNote').textContent = pb ? `Peta elektrifikasi pembanding (Chakraborty dkk., 2025), dihitung sebagai nilai pada berkas turunan district_Z.csv, memiliki Spearman ${ci(pb.spearman, pb.lo, pb.hi)} dengan sensus. Arti nilai piksel belum diverifikasi dan peta itu juga berbasis Night Lights, jadi seluruh analisis ini eksploratori dan bukan bukti independen.` : 'Berkas peta terbitan tidak tersedia pada pembangunan ini.';
}

/* ---------- kamus ---------- */
async function pageKamus() {
  const K = await getJSON('data/kamus.json');
  table($('#kamus'), ['Kolom', 'Arti', 'Satuan', 'Sumber'], K.map(r => [`<code>${esc(r.kolom)}</code>`, esc(r.arti.replace(/Pangsa penduduk di piksel gelap/g, 'Pangsa penduduk di Area Gelap').replace(/pangsa piksel gelap/g, 'Area Gelap').replace(/cahaya malam/gi, m => m[0] === 'C' ? 'Night Lights' : 'Night Lights')), esc(r.satuan), esc(r.sumber)]), 2, 'Kolom data kabupaten/kota');
}

common().then(ver => { const pg = document.body.dataset.page; if (pg === 'index') return pageIndex(ver); if (pg === 'metodologi') return pageMetodologi(); if (pg === 'kamus') return pageKamus() })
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
