set -eu
cd "$(dirname "$0")"
for f in test.js account-test.js player-test.js dash-test.js seek-test.js quality-test.js family-test.js region-test.js; do node --no-warnings "$f"; done
