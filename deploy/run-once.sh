#!/bin/bash
# Consulta de solo lectura (5 dic): horas de creación/actualización de las jornadas 8-10 en Firestore, leídas
# desde el contenedor del bot con su propia cuenta. No imprime credenciales. El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
rm -f $P/probe-7f3k.json $P/limpieza.json $P/recursos.json $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json
docker exec -i liga-bot node - > $P/diag-bot-k4z9b.json 2>&1 <<'JS'
const fs = require('fs'), s = JSON.parse(fs.readFileSync('/data/state.json', 'utf8'));
const key = fs.readFileSync('./game/firebase-config.js', 'utf8').match(/apiKey:\s*['"]([^'"]+)/)[1];
(async () => {
  const j = await (await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: s.cred.email, password: s.cred.pass, returnSecureToken: true }) })).json();
  const H = { headers: { Authorization: 'Bearer ' + j.idToken } }, base = 'https://firestore.googleapis.com/v1/projects/liga-de-amigos-rifi/databases/(default)/documents/ligas/7L4BPQ/', out = { now: new Date().toISOString() };
  for (const p of ['jornadas/s1-m8', 'jornadas/s1-m9', 'jornadas/s1-m10', 'vivo/jornadas_s1-m9', 'vivo/jornadas_s1-m10']) {
    const d = await (await fetch(base + p + '?mask.fieldPaths=at&mask.fieldPaths=fin&mask.fieldPaths=pr&mask.fieldPaths=t', H)).json();
    out[p] = { create: d.createTime, update: d.updateTime, err: d.error && d.error.message, f: d.fields && Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, String(v.stringValue ?? v.integerValue ?? v.booleanValue ?? '').slice(0, 400)])) };
  }
  console.log(JSON.stringify(out, null, 1));
})().catch(e => console.log('error', e.message));
JS
