#!/usr/bin/env sh
# Same secret scan as CI: gitleaks over the full git history. Needs Docker.
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd):/repo" -w /repo \
  -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' \
  ghcr.io/gitleaks/gitleaks:v8.30.1 git /repo --redact --exit-code 1
