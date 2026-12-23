#!/bin/bash
# Consulta de solo lectura (23 dic): por qué la presencia no cuenta en Copa y Champions. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 120 docker exec -i liga-bot node - > $P/pres-8c41d07e.json 2>&1 <<'JS'
const fs = require('fs'), s = JSON.parse(fs.readFileSync('/data/state.json', 'utf8'));
const key = fs.readFileSync('./game/firebase-config.js', 'utf8').match(/apiKey:\s*['"]([^'"]+)/)[1];
(async () => {
  const j = await (await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: s.cred.email, password: s.cred.pass, returnSecureToken: true }) })).json();
  const H = { headers: { Authorization: 'Bearer ' + j.idToken } }, base = 'https://firestore.googleapis.com/v1/projects/liga-de-amigos-rifi/databases/(default)/documents/ligas/7L4BPQ/';
  const P = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v.stringValue !== undefined ? (() => { try { return JSON.parse(v.stringValue); } catch (e) { return v.stringValue; } })() : (v.integerValue != null ? +v.integerValue : v.booleanValue ?? v.doubleValue ?? v)]));
  const get = async p => { const r = await (await fetch(base + p, H)).json(); return r.fields ? { _upd: r.updateTime, ...P(r.fields) } : { _err: (r.error || {}).status || 'vacío' }; };
  const list = async c => { const r = await (await fetch(base + c + '?pageSize=100', H)).json(); return (r.documents || []).map(d => ({ id: d.name.split('/').pop(), _upd: d.updateTime, ...P(d.fields) })); };
  const out = { now: new Date().toISOString(), nowMs: Date.now() };
  out.presencia = (await list('presencia')).map(d => ({ id: d.id, t: d.t, tIso: new Date(+d.t).toISOString(), by: d.by, _upd: d._upd }));
  const eq = await list('equipos'); out.owners = eq.map(d => ({ id: d.id, name: d.name, owner: d.owner }));
  const docs = [['champions', 's2-r6'], ['champions', 's2-r5'], ['copa', 's2-r3'], ['copa', 's2-r2'], ['jornadas', 's2-m11'], ['jornadas', 's2-m12']];
  for (const [c, id] of docs) {
    const d = await get(c + '/' + id), v = await get('vivo/' + c + '_' + id), l = await get('_leases/vivo__' + c + '_' + id);
    const sl = { ...(d.sl || {}), ...(v.sl || {}) };
    out[c + '/' + id] = {
      at: d.at, atIso: d.at ? new Date(+d.at).toISOString() : null, lv: d.lv, fin: d.fin, docUpd: d._upd,
      prDoc: d.pr || null, prVivo: v.pr || null, vivoUpd: v._upd, vivoErr: v._err || null,
      slKeys: Object.keys(sl).length, slZ: Object.entries(sl).filter(([, x]) => String(x).startsWith('z')).map(([k]) => k),
      vivoOtros: Object.keys(v).filter(k => !['sl', 'pr', '_upd'].includes(k)),
      lease: l._err ? l._err : { h: l.h, exp: l.exp, expIso: l.exp ? new Date(+l.exp).toISOString() : null }
    };
  }
  console.log(JSON.stringify(out, null, 1));
})().catch(e => console.log(JSON.stringify({ err: String(e.stack || e) })));
JS
