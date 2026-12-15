#!/bin/bash
# Limpieza (15 dic): borra los JSON de las consultas de solo lectura de partidos. No escribe nada más.
P=/var/www/liga/public
rm -f $P/partidos-6c1e2a97.json $P/partidos2-6c1e2a97.json
