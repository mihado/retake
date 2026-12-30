D=$HOME/Work/samu/_scratch/retake
docker run -d --name retake-trial --cpus 4 --memory 2g --memory-swap 2g --pids-limit 256 --cap-drop ALL \
  --security-opt no-new-privileges --read-only --tmpfs /tmp --log-opt max-size=10m --log-opt max-file=2 \
  -p 10.39.3.241:8772:8790 -v $D/app:/app:ro -v $D/data:/data -v $D/project:/project -v $D/proxy.py:/proxy.py:ro \
  -v $D/outbox:/outbox -v $HOME/Work/samu/_scratch/review:/review:ro -v $HOME/Work/samu/spirited-wanderer:/repo:ro \
  -e RETAKE_INBOX=/review -e RETAKE_LOG=/repo/review-log.md -e RETAKE_ALIAS=night1-lit=night1 -e RETAKE_MAIN=night1 -e "RETAKE_LOG_HEADING=Waiting for Minh" retake-trial:502685f sh -c 'python3 /proxy.py & exec python3 -m retake serve --port 8780'
