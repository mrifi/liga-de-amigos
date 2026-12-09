#!/bin/bash
# Limpieza (9 dic): borra los JSON de las consultas de mercado de t0. No escribe nada más.
P=/var/www/liga/public
rm -f $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json $P/diag-bot-k4z9b.json $P/diag-cierre-r7m2.json $P/plan-t0-x8q2.json $P/diag-fair-p4v7.json $P/mercado-t0-w5k3.json $P/mercado2-t0-h8n4.json $P/mercado3-t0-z2c6.json $P/mercado4-t0-v9e1.json
