#!/bin/bash
# Construye y arranca Chapas caóticas en su propio contenedor (sin puertos abiertos: entra por liga-web en /chapas/).
set -e
cd "$(dirname "$0")"
NET=$(docker inspect openreply-caddy-1 --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' | awk '{print $1}')
docker build -q -t chapas . >/dev/null
docker rm -f chapas >/dev/null 2>&1 || true
docker run -d --name chapas --restart unless-stopped --network "$NET" --memory 256m --cpus 1 --cpu-shares 8192 --read-only --cap-drop ALL --security-opt no-new-privileges --log-opt max-size=1m --log-opt max-file=2 -e COMMIT="$(git rev-parse --short HEAD)" chapas >/dev/null
sleep 2
docker exec chapas wget -qO- -T 3 http://127.0.0.1:8080/salud
