#!/bin/bash
# Prueba de solo lectura (8 dic): con el juego limpio (órdenes y sorteo de tramos), el cierre del bot debe dar lo mismo
# en todos los partidos ya cerrados. No escribe nada. El JSON se borra en el siguiente cambio de este archivo.
P=/var/www/liga/public
rm -f $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json $P/diag-bot-k4z9b.json $P/diag-cierre-r7m2.json $P/plan-t0-x8q2.json
timeout 240 docker exec liga-bot node test-cierre.mjs > $P/diag-fair-p4v7.json 2>&1
