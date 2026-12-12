#!/bin/bash
# Limpieza (12 dic, tarde): borra el JSON de la consulta de solo lectura de t0. No escribe nada más.
P=/var/www/liga/public
rm -f $P/mercado-t0-5e1b9c42.json
