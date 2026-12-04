#!/usr/bin/env bash
# CI only: install Playwright's Chromium and its system packages, giving each try a
# short limit and retrying once. The step normally takes seconds; on 2026-12-03 it hung
# twice (system-package install on the runner), holding the job until its 20-minute limit.
# Two tries of 6 minutes keep a browser job inside that limit with time left for the tests.
set -u
for attempt in 1 2; do
  if timeout --kill-after=20s 6m python -m playwright install --with-deps chromium; then
    exit 0
  fi
  echo "::warning::Browser install attempt $attempt did not finish within 6 minutes or failed"
  # A killed package install can leave dpkg half-configured; tidy up before the retry.
  sudo dpkg --configure -a || true
done
echo "::error::Browser install failed twice"
exit 1
