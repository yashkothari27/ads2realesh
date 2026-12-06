#!/bin/sh
# Everything that must pass before a push. From the repo root:  sh qa/check.sh
# Add --full to test all 21 screen sizes (about 15 minutes) instead of 4.
set -e
node build.js
node server.js --check
uv run --with playwright python qa/features.py
if [ "$1" = "--full" ]; then uv run --with playwright python qa/responsive.py; else uv run --with playwright python qa/responsive.py --quick; fi
echo "all checks passed"
