#!/bin/bash
# Limpieza (15 dic): borra el JSON de la consulta de solo lectura de t0. No escribe nada más.
P=/var/www/liga/public
rm -f $P/mejora-t0-4b7e19d3.json
