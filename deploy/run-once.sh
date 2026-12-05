#!/bin/bash
# Prueba de solo lectura (5 dic): el cierre de partidos del bot (bot/cierre.mjs) recalcula todos los partidos
# ya cerrados y los compara con lo guardado. No escribe nada. El JSON se borra en el siguiente cambio de este archivo.
P=/var/www/liga/public
rm -f $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json $P/diag-bot-k4z9b.json
timeout 180 docker exec liga-bot node test-cierre.mjs > $P/diag-cierre-r7m2.json 2>&1
