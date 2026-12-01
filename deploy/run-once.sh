#!/bin/bash
# Consulta de solo lectura del bot: qué envíos ha lanzado (claves del estado con su hora, sin ids de chat)
# y los errores de Telegram del log. El JSON se borra en el siguiente cambio de este archivo.
rm -f /var/www/liga/public/probe-7f3k.json /var/www/liga/public/limpieza.json /var/www/liga/public/recursos.json
OUT=/var/www/liga/public/diag-bot-q8w3.json
docker logs --since 48h liga-bot 2>&1 | grep -E "^(tg |encuestas|Bot en marcha)" | tail -60 \
  | sed -E 's/[0-9]{6,}:[A-Za-z0-9_-]{20,}/[x]/g; s/gsk_[A-Za-z0-9]+/[x]/g' \
  | docker exec -i liga-bot node -e '
const fs = require("fs"), s = JSON.parse(fs.readFileSync("/data/state.json", "utf8")), log = fs.readFileSync(0, "utf8").split("\n").filter(Boolean);
const sent = {}; for (const [k, t] of Object.entries(s.sent || {})) if (/pollfile|:poll:|:pre:|:ko:|:ann:/.test(k)) sent[k] = new Date(t).toISOString();
process.stdout.write(JSON.stringify({ now: new Date().toISOString(), leagues: Object.keys(s.leagues || {}), sent, log }, null, 1));' > "$OUT" 2>&1
