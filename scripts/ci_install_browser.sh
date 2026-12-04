#!/usr/bin/env bash
# CI only: install Playwright's Chromium and the system packages it needs (including the
# fonts the screenshots depend on), so that a slow or dead package mirror cannot hang a job.
#
# History: on 2026-12-03/04 the install hung several times on GitHub runners. The default
# mirror (azure.archive.ubuntu.com) stopped answering and apt waited its default timeout on
# every file before falling back. The first retry wrapper (#26) killed Playwright but not the
# apt-get it had started through sudo (sudo runs it in its own session), so the retry found
# the package lock held and failed at once.
#
# Now: (1) the browser download and the system packages are separate steps; (2) apt gets
# short network timeouts so a dead mirror is skipped quickly; (3) the package step runs as
# root under `timeout`, so apt-get is in timeout's process group and is killed with it;
# (4) before a retry we wait for any leftover apt/dpkg process and repair dpkg.
set -u
export DEBIAN_FRONTEND=noninteractive

try() { # try <limit> <command...>: run once, then once more if it fails or times out.
  local limit=$1; shift
  for attempt in 1 2; do
    if "$@"; then return 0; fi
    echo "::warning::$* — attempt $attempt failed or exceeded $limit"
    if [ "$attempt" = 1 ]; then recover; fi
  done
  return 1
}

recover() { # Wait (up to 60 s) for any apt/dpkg left running, then repair dpkg.
  for _ in $(seq 30); do
    pgrep -x 'apt-get|apt|dpkg|http|https' >/dev/null || break
    sleep 2
  done
  sudo pkill -9 -x 'apt-get|apt|dpkg|http|https' 2>/dev/null || true
  sudo dpkg --configure -a || true
}

download() { timeout --kill-after=20s 4m python -m playwright install chromium; }
packages() { sudo env "PATH=$PATH" timeout --kill-after=20s 5m python -m playwright install-deps chromium; }

# Short apt network timeouts: a dead mirror is abandoned in seconds, not minutes.
printf 'Acquire::Retries "3";\nAcquire::http::Timeout "15";\nAcquire::https::Timeout "15";\n' \
  | sudo tee /etc/apt/apt.conf.d/99ci-timeouts >/dev/null

try 4m download || { echo "::error::Chromium download failed twice"; exit 1; }
try 5m packages || { echo "::error::Chromium system packages failed twice"; exit 1; }
