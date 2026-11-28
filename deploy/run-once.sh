#!/bin/bash
# Solo lectura: cómo está montado Google Drive (sin tokens) y recursos libres
cd /var/www/liga || exit 1
{ echo "== mounts"; ps -eo args | grep -E "^rclone|/rclone " | grep -v grep | sed -E 's/(token|secret|password)[^ ]*/[oculto]/Ig'
  echo "== remotes"; rclone listremotes 2>&1 || true
  echo "== top drive"; timeout 20 ls /mnt/anime 2>&1 | head -30
  echo "== disco"; df -h / | tail -1
  echo "== ram"; free -m | head -2
  echo "== docker imgs"; docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}' 2>&1 | head -20
  echo "== node"; node -v 2>&1; } > /tmp/probe.txt 2>&1
python3 -c 'import json;print(json.dumps({"txt":open("/tmp/probe.txt").read()}))' > public/probe-7f3k.json
