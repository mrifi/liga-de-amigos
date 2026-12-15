#!/bin/bash
# Limpieza (15 dic): borra la copia de solo lectura de los datos. No escribe nada más.
P=/var/www/liga/public
rm -f $P/copia-5d8a2c71.json
