#!/bin/bash
# Jalankan semua uji secara lokal (sama dengan CI, tanpa membangun ulang data).
set -e
cd "$(dirname "$0")"
python3 src/build_site.py
(cd site && python3 -m http.server 8765 >/dev/null 2>&1 &); sleep 1
trap 'pkill -f "http.server 8765" || true' EXIT
python3 tests/test_integrity.py && python3 tests/test_links.py && python3 tests/test_ui.py
npx --yes html-validate@9 -c tests/htmlvalidate.json "site/*.html" && echo "HTML valid"
