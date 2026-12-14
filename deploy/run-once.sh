#!/bin/bash
# Limpieza (15 dic): borra el JSON de la consulta de solo lectura de sobres. No escribe nada más.
P=/var/www/liga/public
rm -f $P/sobres-8d2f61ac.json
