#!/bin/bash
# Limpieza (12 dic): borra el JSON de la consulta de solo lectura de t0. No escribe nada más.
P=/var/www/liga/public
rm -f $P/analisis-t0-73c559d8.json
