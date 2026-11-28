#!/usr/bin/env bash
# App Store screenshots from the web build (headless Chrome).
#   1. npx expo start --no-dev --minify     (in another terminal; web on :8081)
#   2. bash scripts/store/make-screenshots.sh
# Output: store/screenshots/{6.7in,6.9in}-N-*.png. Needs Chrome (set CHROME=/path/to/chrome if not
# at /usr/bin/google-chrome-stable). The pour scene uses the web-only ?slowmo=10 to catch droplets
# mid-air; check the raw bursts (.raw-*/1-pour-*.png) and change the frame in compose.mjs if needed.
set -euo pipefail
cd "$(dirname "$0")"
npx tsx paths.ts 6 22 25 > .paths.json
rm -rf .raw-67 .raw-69
node capture.mjs 430 932 .raw-67    # 1290 x 2796 at 3x (6.7")
node capture.mjs 440 956 .raw-69    # 1320 x 2868 at 3x (6.9")
node compose.mjs 1290 2796 .raw-67 ../../store/screenshots 6.7in
node compose.mjs 1320 2868 .raw-69 ../../store/screenshots 6.9in
# 6.5" display slot (App Store Connect accepts only these two sizes there):
node compose.mjs 1284 2778 .raw-67 ../../store/screenshots 6.5in-1284
node compose.mjs 1242 2688 .raw-67 ../../store/screenshots 6.5in-1242
