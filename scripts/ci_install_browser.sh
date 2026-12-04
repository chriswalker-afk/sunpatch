#!/usr/bin/env bash
# CI only: install Playwright's Chromium and the system packages it needs, including the
# fonts the screenshots depend on, without letting a slow Ubuntu mirror stall the job.
#
# Background (2026-12-03/04): the runner's package mirror sometimes slows to ~100 KB/s or
# stops answering. The ~21 MB of fonts then took 6+ minutes or hung, so time-limited retries
# (#26) failed instead of helping. Now only the packages that are actually missing are
# installed, from the Actions cache (~/.cache/ci-apt-debs, see scene.yml) when possible.
# The mirror is used only on a cache miss, with one generous try, and the downloaded
# packages are saved to that cache for later runs.
set -u
export DEBIAN_FRONTEND=noninteractive
cache="${CI_APT_CACHE:-$HOME/.cache/ci-apt-debs}"
mkdir -p "$cache"

installed() { dpkg-query -W -f='${Status}' "$1" 2>/dev/null | grep -q 'install ok installed'; }
missing() { for p in $wanted; do installed "$p" || echo "$p"; done; }

# 1. The browser itself, from Playwright's CDN: 4-minute tries, one retry.
for attempt in 1 2; do
  timeout --kill-after=20s 4m python -m playwright install chromium && break
  echo "::warning::Chromium download attempt $attempt failed or exceeded 4 minutes"
  if [ "$attempt" = 2 ]; then echo "::error::Chromium download failed twice"; exit 1; fi
done

# 2. The system packages Playwright asks for, and which of them this runner lacks.
wanted=$(python -m playwright install-deps --dry-run chromium | grep -o 'no-install-recommends [^"]*' | cut -d' ' -f2-)
if [ -z "$wanted" ]; then echo "::error::Could not read Playwright's system package list"; exit 1; fi
need=$(missing | xargs)
if [ -z "$need" ]; then echo "All $(wc -w <<<"$wanted") system packages already installed"; exit 0; fi
echo "Missing system packages: $need"

# 3. From the Actions cache. Only packages that are not installed, so nothing is downgraded.
debs=()
for d in "$cache"/*.deb; do
  [ -e "$d" ] || continue
  installed "$(dpkg-deb -f "$d" Package)" || debs+=("$d")
done
if [ "${#debs[@]}" -gt 0 ]; then
  echo "Installing ${#debs[@]} cached packages"
  sudo dpkg -i "${debs[@]}" || sudo dpkg --configure -a || true
  need=$(missing | xargs)
  if [ -z "$need" ]; then echo "System packages installed from the cache"; exit 0; fi
  echo "Still missing after the cache: $need"
fi

# 4. From the mirror (first run, or Playwright's list changed): one try of up to 12 minutes,
#    which tolerates a slow mirror; short network timeouts skip a dead one quickly.
#    Running timeout as root keeps apt-get in its process group, so it stops with the try.
printf 'Acquire::Retries "3";\nAcquire::http::Timeout "15";\nAcquire::https::Timeout "15";\n' \
  | sudo tee /etc/apt/apt.conf.d/99ci-timeouts >/dev/null
echo "Installing from the package mirror: $need"
if ! sudo timeout --kill-after=20s 12m sh -c "apt-get update && apt-get install -y -f --no-install-recommends -o APT::Keep-Downloaded-Packages=true $need"; then
  echo "::error::System packages could not be installed from the mirror within 12 minutes"
  exit 1
fi
need=$(missing | xargs)
if [ -n "$need" ]; then echo "::error::Still missing after install: $need"; exit 1; fi
cp /var/cache/apt/archives/*.deb "$cache"/ 2>/dev/null || true
echo "Saved $(ls "$cache"/*.deb 2>/dev/null | wc -l) packages for the Actions cache"
