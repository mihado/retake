#!/usr/bin/env bash
set -eu
R=$(cd -- "$(dirname -- "$(readlink -f -- "$0")")/.." && pwd)
D=$HOME/Work/samu/_scratch/retake
A=$R/.deployed
test -f "$A/app/ours/relay.py"
test -f "$A/proxy.py"
# the voice: a relay on the host network, reached only through a socket in $D/voice (see relay.py)
mkdir -p "$D/voice"
chmod 700 "$D/voice"
docker ps -a --format '{{.Names}}' | grep -qx retake-voice || docker run -d --name retake-voice --network host --restart unless-stopped \
  --cpus 1 --memory 256m --pids-limit 64 --cap-drop ALL --security-opt no-new-privileges --read-only --log-opt max-size=5m \
  -v "$A/app/ours/relay.py:/relay.py:ro" -v "$D/voice:/voice" retake-trial:502685f python3 /relay.py
docker run -d --name retake-trial --cpus 4 --memory 2g --memory-swap 2g --pids-limit 256 --cap-drop ALL \
  --security-opt no-new-privileges --read-only --tmpfs /tmp --log-opt max-size=10m --log-opt max-file=2 \
  -p 10.39.3.241:8772:8790 -v "$A/app:/app:ro" -v $D/data:/data -v $D/project:/project -v "$A/proxy.py:/proxy.py:ro" \
  -v $D/outbox:/outbox -v $HOME/Work/samu/_scratch/review:/review:ro -v $HOME/Work/samu/spirited-wanderer:/repo:ro \
  -e RETAKE_INBOX=/review -e RETAKE_AUDIO_DIR=/repo/voice/russian -v $D/voice:/voice \
  -e "RETAKE_VOICE=python3 /app/ours/voice.py" -e RETAKE_VOICE_ID=harper-vi-2 -e RETAKE_ENGLISH_VOICE=1 \
  -e RETAKE_LOG=/repo/review-log.md -e RETAKE_ALIAS=night1-lit=night1 -e RETAKE_MAIN=night1 -e "RETAKE_LOG_HEADING=Waiting for Minh" \
  retake-trial:502685f sh -c 'python3 /proxy.py & exec python3 -m retake serve --port 8780'
