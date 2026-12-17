#!/bin/bash
# Limpieza (17 dic): borra el JSON de la consulta de solo lectura de La Flota contra Beni. No escribe nada más.
P=/var/www/liga/public
rm -f $P/beni-3f9a71c2.json
