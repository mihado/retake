#!/usr/bin/env bash
set -eu
R=$(cd -- "$(dirname -- "$(readlink -f -- "$0")")/.." && pwd)
. "$R/ours/env.sh"
A=$R/.deployed
DRY=0
for arg in "$@"; do case "$arg" in --dry-run|-n) DRY=1 ;; esac; done
run_docker() {
  if [ "$DRY" = 1 ]; then
    printf '%s' "$1"; shift
    for a in "$@"; do printf ' %s' "$a"; done
    printf '\n'
  else
    "$@"
  fi
}
test -f "$A/app/ours/relay.py"
test -f "$A/proxy.py"
# the voice: a relay on the host network, reached only through a socket in $RETAKE_ROOT/voice (see relay.py)
if [ "$DRY" = 1 ]; then
  run_docker docker run -d --name retake-voice --network host --restart unless-stopped \
    --cpus 1 --memory 256m --pids-limit 64 --cap-drop ALL --security-opt no-new-privileges --read-only --log-opt max-size=5m \
    -v "$A/app/ours/relay.py:/relay.py:ro" -v "$RETAKE_ROOT/voice:/voice" retake-trial:502685f python3 /relay.py
else
  mkdir -p "$RETAKE_ROOT/voice"
  chmod 700 "$RETAKE_ROOT/voice"
  docker ps -a --format '{{.Names}}' | grep -qx retake-voice || run_docker docker run -d --name retake-voice --network host --restart unless-stopped \
    --cpus 1 --memory 256m --pids-limit 64 --cap-drop ALL --security-opt no-new-privileges --read-only --log-opt max-size=5m \
    -v "$A/app/ours/relay.py:/relay.py:ro" -v "$RETAKE_ROOT/voice:/voice" retake-trial:502685f python3 /relay.py
fi
run_docker docker run -d --name retake-trial --cpus 4 --memory 2g --memory-swap 2g --pids-limit 256 --cap-drop ALL \
  --security-opt no-new-privileges --read-only --tmpfs /tmp --log-opt max-size=10m --log-opt max-file=2 \
  -p "$RETAKE_BIND:$RETAKE_PORT:8790" -v "$A/app:/app:ro" -v "$RETAKE_DATA:/data" -v "$RETAKE_PROJECT:/project" -v "$A/proxy.py:/proxy.py:ro" \
  -v "$RETAKE_ROOT/outbox:/outbox" -v "$RETAKE_REVIEW:/review:ro" -v "$RETAKE_REPO:/repo:ro" \
  -e RETAKE_INBOX=/review -e RETAKE_AUDIO_DIR=/repo/voice/russian -v "$RETAKE_ROOT/voice:/voice" \
  -e "RETAKE_VOICE=python3 /app/ours/voice.py" -e RETAKE_VOICE_ID=harper-vi-2 -e RETAKE_ENGLISH_VOICE=1 \
  -e RETAKE_LOG=/repo/review-log.md -e RETAKE_ALIAS=night1-lit=night1 -e RETAKE_MAIN=night1 -e "RETAKE_LOG_HEADING=Waiting for Minh" \
  retake-trial:502685f sh -c 'python3 /proxy.py & exec python3 -m retake serve --port 8780'
