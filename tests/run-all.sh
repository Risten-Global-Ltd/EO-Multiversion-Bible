#!/usr/bin/env bash
# Runs the whole regression suite from the repo root: bash tests/run-all.sh
# Prerequisites: python3 + playwright (chromium), node. Presentation-layer guard first,
# then every end-to-end suite. Exit code is non-zero if anything fails.
set -u
cd "$(dirname "$0")/.."
fail=0
run() { printf '%-28s' "$1"; shift; if out=$("$@" 2>&1); then echo "ALL PASS"; else echo "FAILED"; echo "$out" | tail -15; fail=1; fi; }

run "scripture checksums"   bash tests/verify-scripture.sh
run "affirmation manuscript" node scripts/affirmations.mjs --check
run "static pages build"    node scripts/build-pages.mjs
run "contrast (3 themes)"   python3 tests/contrast.py
mkdir -p /tmp/eo-out
run "routes"                python3 tests/e2e/routes.py .
run "home"                  python3 tests/e2e/home.py . /tmp/eo-out
run "phase 1 tokens/nav"    python3 tests/e2e/phase1.py .
run "phase 2 home"          python3 tests/e2e/phase2_home.py .
run "phase 2 welcome"       python3 tests/e2e/phase2_welcome.py .
run "phase 3 reader"        python3 tests/e2e/phase3.py .
run "phase 4 responsive"    python3 tests/e2e/phase4.py .
run "phase 5 features"      python3 tests/e2e/phase5_features.py .
run "daily affirmation"     python3 tests/e2e/affirmation_daily.py .
run "affirmation actions"   python3 tests/e2e/affirmation_actions.py .
run "listen session / mini-player" python3 tests/e2e/phase6_audio.py .
run "compare workspace"      python3 tests/e2e/phase6_compare.py .
run "today card collapse"    python3 tests/e2e/phase7_today.py .
run "home flagship"          python3 tests/e2e/phase8_home.py .
run "affirmation close"      python3 tests/e2e/phase9_aff_close.py .
run "brand returns home"     python3 tests/e2e/phase10_brand_home.py .
run "share as image     "     python3 tests/e2e/phase11_share_image.py .
run "reader share image  "     python3 tests/e2e/phase12_reader_share_image.py .
run "back to previous     "     python3 tests/e2e/phase13_back.py .
run "compact gateways      "     python3 tests/e2e/phase14_gates.py .
run "one-screen home        "     python3 tests/e2e/phase15_one_screen.py .
run "justified affirmations  "     python3 tests/e2e/phase16_justify.py .
git checkout -q sitemap.xml 2>/dev/null || true   # the page build rewrites the tracked sitemap
[ $fail -eq 0 ] && echo "== EVERYTHING PASSED ==" || echo "== FAILURES ABOVE =="
exit $fail
