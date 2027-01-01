#!/usr/bin/env bash
# Runs a command that uses Cloudflare's API, such as Wrangler, through our gateway:
#   .github/scripts/with-cloudflare.sh npx wrangler deploy
#
# The job signs in with the token GitHub makes for it, so there is no secret to store.
# What it may do is in azure-production, cloudflare/gateway/policy.cedar. The job needs
# "permissions: id-token: write". The token expires within minutes: use this for each step.
set -euo pipefail

gateway=https://cloudflare-api.flanksource.com
token=$(curl -fsS --retry 3 -H "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=$gateway" | jq -re .value)
echo "::add-mask::$token"

export CLOUDFLARE_API_BASE_URL=$gateway/client/v4
export CLOUDFLARE_API_TOKEN=$token
export CLOUDFLARE_ACCOUNT_ID=2d7db74ec53f943455b604a395b3d4e5
exec "$@"
