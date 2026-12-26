#!/bin/bash
# Consulta de solo lectura (26 dic, auditoría): ¿arrancó bien el bot tras 9ea983a? Solo estado del contenedor y registro filtrado
# (sin token, ids de chat ni correos). El JSON se borra en el siguiente cambio.
O=/var/www/liga/public/diag-aud-5c1e7b.json
{
  date -Is
  docker inspect -f 'running={{.State.Running}} restarts={{.RestartCount}} started={{.State.StartedAt}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' liga-bot
  docker logs -t liga-bot 2>&1 | grep -v '^$' | sed -E 's/[0-9]{6,}:[A-Za-z0-9_-]{20,}/TOKEN/g; s/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/CORREO/g; s/-?[0-9]{9,}/N/g; s/como .*/como X/; s/gsk_[A-Za-z0-9]+/CLAVE/g' | cut -c1-220 | head -40
} > "$O" 2>&1
