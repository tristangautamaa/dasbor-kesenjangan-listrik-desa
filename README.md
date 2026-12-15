# Dasbor kesenjangan listrik desa di 508 kabupaten/kota Indonesia

Alat penyaringan, bukan alat pengukuran. Peringkat di dasbor ini bukan penentu kekurangan listrik. Situs statis (HTML, CSS, JavaScript, GeoJSON) berbahasa Indonesia, pendamping skripsi Tristan Nathanael Gautama.

Alamat situs: https://tristangautamaa.github.io/dasbor-kesenjangan-listrik-desa/

## Isi repositori
- `site/` situs yang diterbitkan (halaman, `app.js`, `style.css`, huruf lokal, `data/*.json`, `data/distrik.geojson`).
- `src/pages/` sumber halaman; `src/build_site.py` merakit `site/*.html`.
- `src/build_data.py` membangkitkan `site/data/*.json` dari kode dan hasil studi. Skrip ini dijalankan secara lokal oleh peneliti karena membutuhkan kode studi lengkap. Tidak dijalankan di CI.
- `hasil/paper2/` salinan agregat tingkat kabupaten/kota dan hasil model yang dibutuhkan uji integritas. Tidak ada data mentah PODES dan tidak ada data tingkat desa.
- `tests/` uji integritas data, tautan, antarmuka (Playwright), dan aturan validasi HTML.
- `.github/workflows/build.yml` alur CI dan penerbitan.

## Sumber angka
Setiap angka di `site/data/*.json` berasal dari berkas hasil studi. `tests/test_integrity.py` membaca ulang berkas di `hasil/paper2/` dan membandingkannya dengan `site/data/*.json`.

## Menjalankan uji secara lokal
    pip install -r requirements-ci.txt
    python -m playwright install chromium
    ./run_tests.sh

## Bangun dan terbit
Setiap push ke `main` menjalankan: rakit halaman, uji integritas, uji tautan, uji antarmuka, validasi HTML, Lighthouse (aksesibilitas dan SEO minimal 0,9). Penerbitan ke GitHub Pages hanya berjalan jika semua uji lulus. Izin alur dibatasi: `contents: read` pada uji, `pages: write` dan `id-token: write` hanya pada tahap terbit. Di Pengaturan repositori, atur Pages > Sumber ke "GitHub Actions".

## Privasi dan aksesibilitas
Tanpa pelacak, cookie, analitik, atau berkas dari situs lain. Huruf dimuat dari situs ini. Target WCAG 2.1 AA (kontras dan papan ketik), diuji dengan axe-core pada lebar 1280, 768, dan 390 piksel. Huruf: Inter, Space Grotesk, dan JetBrains Mono (SIL OFL, berkas lokal di `site/fonts/`).

## Sumber data dan lisensi
Lihat halaman Sumber dan lisensi di situs. Lisensi kode belum ditetapkan oleh peneliti.
