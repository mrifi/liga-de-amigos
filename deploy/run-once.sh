#!/bin/bash
# Consulta de solo lectura (15 dic): sobres, especiales y fuerza de los equipos humanos. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 300 docker exec -i liga-bot node - > $P/sobres-8d2f61ac.json 2>&1 <<'JS'
const fs = require('fs'), vm = require('vm'), s = JSON.parse(fs.readFileSync('/data/state.json', 'utf8'));
const key = fs.readFileSync('./game/firebase-config.js', 'utf8').match(/apiKey:\s*['"]([^'"]+)/)[1];
const ctx = { console, Math, Date, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync('./game/' + f, 'utf8'), ctx, { filename: f });
const E = ctx.ENG;
(async () => {
  const j = await (await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: s.cred.email, password: s.cred.pass, returnSecureToken: true }) })).json();
  const H = { headers: { Authorization: 'Bearer ' + j.idToken } }, base = 'https://firestore.googleapis.com/v1/projects/liga-de-amigos-rifi/databases/(default)/documents/ligas/7L4BPQ/';
  const P = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v.stringValue !== undefined ? (() => { try { return JSON.parse(v.stringValue); } catch (e) { return v.stringValue; } })() : (v.integerValue ?? v.booleanValue ?? v)]));
  const list = async c => { let out = [], t = ''; do { const r = await (await fetch(base + c + '?pageSize=100' + (t ? '&pageToken=' + t : ''), H)).json(); (r.documents || []).forEach(d => out.push({ id: d.name.split('/').pop(), ...P(d.fields) })); t = r.nextPageToken || ''; } while (t); return out; };
  const cfg = P((await (await fetch(base + 'liga/config', H)).json()).fields);
  const Sx = +cfg.season, n = +cfg.n, r1 = x => Math.round(x * 10) / 10, FROM = Date.UTC(2026, 11, 10, 20);
  const eq = await list('equipos'), teams = []; eq.forEach(d => { teams[+d.id.slice(1)] = d; });
  const jor = (await list('jornadas')).filter(d => d.fin && d.m), cur = jor.filter(d => +d.season === Sx);
  const auc = await list('subastas');
  const state = E.deriveState(cur, E.adjOf(teams), []), nextMd = (cur.length ? Math.max(...cur.map(d => d.md)) : 0) + 1;
  const nm = id => (E.player(id) || {}).name || id, dt = x => new Date(+x).toISOString().slice(5, 16);
  const bestOf = (t, st) => { const c = E.makeCtx(t, Sx, st, nextMd); let b = null; for (const fm of Object.keys(E.FORMS)) { const l = E.autoXI(t.squad, fm, c), s2 = E.lineStrength(l, c), v = s2.A + s2.M + s2.D; if (!b || v > b.v) b = { v, s: s2, fm }; } return { total: r1(b.v), A: r1(b.s.A), M: r1(b.s.M), D: r1(b.s.D), G: r1(b.s.G) }; };
  const tab = E.table(n, cur);
  const out = { now: new Date().toISOString(), jornadas: cur.map(d => d.md), tabla: tab.slice(0, 8).map(r => teams[r.t].name + ' ' + r.pts), humanos: [] };
  teams.forEach((t, i) => {
    if (!t.owner) return;
    const esp = t.squad.filter(id => E.espOf(id)).map(id => nm(id) + ' (' + E.espOf(id) + ' ' + E.ovr(id, Sx, (t.xp || {})[id] || 0) + ')');
    const led = (t.ledger || []).filter(x => +x.d > FROM && /Sobre|Subasta|Fichaje|Venta|Puja/i.test(x.why || '')).map(x => [dt(x.d), r1(+x.amt), x.why]);
    const tok = (t.tok || []).filter(x => +x.d > FROM && !/Premio diario/.test(x.why || '')).map(x => [dt(x.d), x.n, x.why]);
    const won = auc.filter(a => a.status === 'done' && +a.ends > FROM && (a.bids || []).length).map(a => { const b = (a.bids || []).reduce((p, x) => (!p || x.amt > p.amt ? x : p), null); return { a, b }; }).filter(o => o.b && o.b.team === t.id).map(o => nm(o.a.pid) + ' ' + o.b.amt + ' (' + (o.a.kind || 'normal') + ')');
    out.humanos.push({ i, name: t.name, plantilla: t.squad.length, especiales: esp, packs: t.packs, sobres: led, tokens: tok, subastasGanadas: won, onceSinForma: bestOf(t, {}), onceHoy: bestOf(t, state), caja: r1(E.finances(i, t, jor, n).cash) });
  });
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
