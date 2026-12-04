#!/bin/bash
# Consulta de solo lectura del bot (4-5 dic): cuándo se lanzó cada envío (claves del estado, sin ids de chat),
# arranques/reinicios del contenedor, carga del servidor y log con horas. El JSON se borra en el siguiente cambio de este archivo.
rm -f /var/www/liga/public/probe-7f3k.json /var/www/liga/public/limpieza.json /var/www/liga/public/recursos.json /var/www/liga/public/diag-bot-q8w3.json
OUT=/var/www/liga/public/diag-bot-k4z9.json
{
  echo "== host"; date -Is; uptime; free -m | head -2
  echo "== contenedor"; docker inspect -f 'started={{.State.StartedAt}} restarts={{.RestartCount}} status={{.State.Status}} oom={{.State.OOMKilled}}' liga-bot
  docker stats --no-stream --format 'cpu={{.CPUPerc}} mem={{.MemUsage}}' liga-bot
  echo "== log (48 h)"
  docker logs --timestamps --since 48h liga-bot 2>&1 | grep -v "^\s*$" | tail -300
} 2>&1 | sed -E 's/[0-9]{6,}:[A-Za-z0-9_-]{20,}/[x]/g; s/gsk_[A-Za-z0-9]+/[x]/g; s/Firebase OK como .*/Firebase OK/' \
  | docker exec -i liga-bot node -e '
const fs = require("fs"), s = JSON.parse(fs.readFileSync("/data/state.json", "utf8")), txt = fs.readFileSync(0, "utf8").split("\n");
const lim = Date.now() - 3 * 86400000, sent = Object.entries(s.sent || {}).filter(([, t]) => t > lim).sort((a, b) => a[1] - b[1]).map(([k, t]) => new Date(t).toISOString() + " " + k.replace(/^7L4BPQ:/, ""));
process.stdout.write(JSON.stringify({ now: new Date().toISOString(), sent, txt }, null, 1));' > "$OUT" 2>&1
