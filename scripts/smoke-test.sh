#!/usr/bin/env bash
# Live test of a deployed Stockwell. Reads only, changes nothing.
#   CONVEX_SITE_URL=https://<deployment>.convex.site SITE_URL=https://<website> bash scripts/smoke-test.sh backend|all
set -euo pipefail

fail() { echo "::error::$1"; exit 1; }
get() { curl --fail --silent --show-error --location --max-time 20 --retry 5 --retry-delay 5 --retry-all-errors "$@"; }

backend="${CONVEX_SITE_URL:?CONVEX_SITE_URL is not set}"; backend="${backend%/}"
case "${1:-}" in backend|all) ;; *) fail "Say what to test: backend or all" ;; esac

keys=$(get "$backend/.well-known/jwks.json") || fail "The backend does not answer at $backend"
grep -q '"kid"\|"kty"' <<<"$keys" || fail "No sign-in keys at $backend. Check JWT_PRIVATE_KEY and SITE_URL on the production deployment."
echo "ok  backend answers and sign-in keys are published"
[ "$1" = all ] || exit 0

site="${SITE_URL:?SITE_URL is not set}"; site="${site%/}"
page=$(get "$site/") || fail "The website does not answer at $site"
grep -q 'id="root"' <<<"$page" || fail "$site answers, but not with the Stockwell app"
echo "ok  website answers"

get "$site/reports" | grep 'id="root"' >/dev/null || fail "Opening a page by its address ($site/reports) does not load the app"
echo "ok  pages open by their address"

get --head "$site/" | grep -i '^content-security-policy:' >/dev/null || fail "The security headers from vercel.json are missing"
echo "ok  security headers are on"

# shortcut: expects Convex's own address. With a custom Convex domain, pass the .convex.cloud address in instead.
cloud="${backend/%.convex.site/.convex.cloud}"
for js in $(grep -oE '/assets/[^"]+\.js' <<<"$page" | sort -u); do
  if get "$site$js" | grep -F "$cloud" >/dev/null; then echo "ok  website talks to this backend"; exit 0; fi
done
fail "The website was not built for $cloud. Check VITE_CONVEX_URL in Vercel (Production)."
