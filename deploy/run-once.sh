#!/bin/bash
# Copia de solo lectura (15 dic) de los datos de la liga para probar el juego en la vista previa local con los datos reales. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 300 docker exec -i liga-bot node - > $P/copia-5d8a2c71.json 2>&1 <<'JS'
const fs = require('fs'), s = JSON.parse(fs.readFileSync('/data/state.json', 'utf8'));
const key = fs.readFileSync('./game/firebase-config.js', 'utf8').match(/apiKey:\s*['"]([^'"]+)/)[1];
(async () => {
  const j = await (await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: s.cred.email, password: s.cred.pass, returnSecureToken: true }) })).json();
  const H = { headers: { Authorization: 'Bearer ' + j.idToken } }, base = 'https://firestore.googleapis.com/v1/projects/liga-de-amigos-rifi/databases/(default)/documents/ligas/7L4BPQ/';
  const P = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v.stringValue !== undefined ? (() => { try { return JSON.parse(v.stringValue); } catch (e) { return v.stringValue; } })() : (v.integerValue != null ? +v.integerValue : v.booleanValue ?? v.doubleValue ?? v)]));
  const out = {};
  const list = async c => { let t = ''; do { const r = await (await fetch(base + c + '?pageSize=300' + (t ? '&pageToken=' + t : ''), H)).json(); (r.documents || []).forEach(d => { out[c + '/' + d.name.split('/').pop()] = P(d.fields); }); t = r.nextPageToken || ''; } while (t); };
  for (const c of ['equipos', 'jornadas', 'copa', 'champions', 'sorteos', 'subastas', 'ofertas', 'vivo', 'ordenes', 'presencia', 'noticias', 'muro', 'especiales', 'ruleta', 'sobres', 'bloqueos', 'anuncios']) await list(c);
  for (const d of ['liga/config', 'ajustes/flags']) { const r = await (await fetch(base + d, H)).json(); if (r.fields) out[d] = P(r.fields); }
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
