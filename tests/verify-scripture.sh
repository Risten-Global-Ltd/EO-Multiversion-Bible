#!/bin/sh
# Confirms every Scripture, cross-reference and canon file is byte-identical to the
# Phase 0 baseline. Run from the repository root: sh tests/verify-scripture.sh
set -e
sha256sum -c --quiet tests/scripture-checksums.sha256
echo "Scripture data unchanged: $(wc -l < tests/scripture-checksums.sha256) files verified"
