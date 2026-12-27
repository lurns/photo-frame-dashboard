#!/usr/bin/env bash
# Deploy the frame dashboard: build the SPA, push it to the private shell bucket
# with the right Cache-Control, then invalidate CloudFront.
#
# Cache-Control strategy:
#   - index.html, _app/version.json, and any other unhashed file -> "no-cache"
#       (always revalidated, so a plain reload picks up the new deploy)
#   - _app/immutable/* and twemoji/*  -> "public, max-age=1yr, immutable"
#       (content-hashed, or codepoint-named, so safe to cache forever)
#
# This is why a deploy no longer needs the frame's WebView cache cleared by hand:
# index.html is never cached, so a reboot/relaunch always fetches the new build.
#
# The bucket and distribution id come from Terraform outputs — nothing hardcoded.
#
# Usage:
#   frame/deploy.sh              build, deploy, invalidate
#   frame/deploy.sh --no-build   deploy the existing build/ (skip the build)
#   frame/deploy.sh --dry-run    show what would upload/invalidate; change nothing
#
# Requires: an active `aws login` session, Node (nvm or on PATH), and terraform.

set -euo pipefail

FRAME_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$FRAME_DIR/app"
INFRA_DIR="$FRAME_DIR/infra"
BUILD_DIR="$APP_DIR/build"

DO_BUILD=1
DRYRUN=""
for arg in "$@"; do
	case "$arg" in
		--no-build) DO_BUILD=0 ;;
		--dry-run)  DRYRUN="--dryrun" ;;
		-h|--help)  sed -n '2,22p' "$0"; exit 0 ;;
		*) echo "unknown option: $arg (see --help)" >&2; exit 2 ;;
	esac
done

# --- Resolve infra outputs (fails early if Terraform state isn't readable) ---
BUCKET="$(terraform -chdir="$INFRA_DIR" output -raw shell_bucket)"
DIST_ID="$(terraform -chdir="$INFRA_DIR" output -raw cloudfront_distribution_id)"
if [ -z "$BUCKET" ] || [ -z "$DIST_ID" ]; then
	echo "could not read shell_bucket / cloudfront_distribution_id from Terraform" >&2
	exit 1
fi
echo "Target: s3://$BUCKET  (CloudFront $DIST_ID)${DRYRUN:+  [dry-run]}"

# --- Build ---
if [ "$DO_BUILD" -eq 1 ]; then
	if [ -z "${SKIP_NVM:-}" ] && [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
		export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
		# shellcheck disable=SC1091
		. "$NVM_DIR/nvm.sh"
		( cd "$APP_DIR" && nvm use >/dev/null && npm run build )
	else
		( cd "$APP_DIR" && npm run build )
	fi
fi
[ -d "$BUILD_DIR" ] || { echo "no build/ at $BUILD_DIR — run without --no-build" >&2; exit 1; }

IMMUTABLE="public,max-age=31536000,immutable"

# --- Pass 1: entry + any unhashed files, no-cache; prune stale ones ---
echo "Uploading entry/unhashed files (no-cache)…"
aws s3 sync "$BUILD_DIR" "s3://$BUCKET" --delete $DRYRUN \
	--exclude "_app/immutable/*" --exclude "twemoji/*" \
	--cache-control "no-cache"

# --- Pass 2: content-hashed assets + Twemoji, cache forever ---
# NOTE: no --delete here. These files are content-hashed, so a new build only
# ADDS new names; the old ones are harmless. Keeping them is a safety net: a
# WebView still holding the previous index.html can load its chunks instead of
# hitting a 404 and going gray. (Pass 1 still prunes stale unhashed files.)
echo "Uploading hashed assets + Twemoji (immutable, 1yr)…"
aws s3 sync "$BUILD_DIR" "s3://$BUCKET" $DRYRUN \
	--exclude "*" --include "_app/immutable/*" --include "twemoji/*" \
	--cache-control "$IMMUTABLE"

# --- Invalidate CloudFront ---
if [ -n "$DRYRUN" ]; then
	echo "[dry-run] would invalidate CloudFront $DIST_ID (/*)"
else
	echo "Invalidating CloudFront…"
	aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths '/*' >/dev/null
	echo "Done."
	echo "The frame self-updates: it polls _app/version.json and reloads on its"
	echo "own within ~1 min — no cable, no reboot needed."
	echo "To force it now you can still relaunch the kiosk over ADB:"
	echo "  adb shell am force-stop com.wesbos.homehq && adb shell am start -n com.wesbos.homehq/.MainActivity"
fi
