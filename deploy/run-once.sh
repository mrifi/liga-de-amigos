#!/bin/bash
# Consulta de solo lectura (9 dic): plantilla, caja, tokens y mercado de t0 para preparar la temporada 2
# (medias con la edad de la T2, libres, subastas abiertas y ofertas). No escribe nada. El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
rm -f $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json $P/diag-bot-k4z9b.json $P/diag-cierre-r7m2.json $P/plan-t0-x8q2.json $P/diag-fair-p4v7.json
timeout 300 docker exec -i liga-bot node - > $P/mercado-t0-w5k3.json 2>&1 <<'JS'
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
  const eq = await list('equipos'), teams = []; eq.forEach(d => { teams[+d.id.slice(1)] = d; });
  const jor = (await list('jornadas')).filter(d => d.fin && d.m), cl = await list('champions'), auc = await list('subastas'), off = await list('ofertas');
  const t0 = teams[0], n = 8, nm = id => (E.player(id) || {}).name || id, r1 = x => Math.round(x * 10) / 10;
  const f = E.finances(0, t0, jor, n);
  // Champions: victorias (1 M€ y 1 token cada una) y final/campeón (8/20 M€), como clMoney de app.js (aprox.: no cuenta penaltis como victoria)
  let clc = 0, clw = 0; cl.forEach(d => (d.m || []).forEach(m => { if ((m.h === 0 && m.hg > m.ag) || (m.a === 0 && m.ag > m.hg)) { clc += 1; clw++; } }));
  const r4 = cl.find(d => d.id === 's1-r4'); let clFinal = null; if (r4 && r4.m && r4.m[0]) { const w = E.cupWinner(r4, 0); clFinal = { champ: w, pair: [r4.m[0].h, r4.m[0].a] }; if (w === 0) clc += 20; else if (r4.m[0].h === 0 || r4.m[0].a === 0) clc += 8; }
  const tok = E.tokens(0, t0, jor, n) + clw;
  const owned = new Set(teams.flatMap(t => t.squad || []));
  const row = (id, xp) => { const p = E.player(id); return { id, n: p.name, pos: p.pos + ((p.alt || []).length ? '/' + p.alt.join('/') : ''), edad1: E.age(p, 1), o1: E.ovr(id, 1, xp), o2: E.ovr(id, 2, xp), v1: r1(E.pval(id, 1, xp)), v2: r1(E.pval(id, 2, xp)) }; };
  const out = { now: new Date().toISOString(), caja: { base: f.cash, champions: clc, total: r1(f.cash + clc), nota: 'sin premios de objetivo ni Copa (t0 no jugó la final)' }, tokens: tok, clFinal, plantillaN: t0.squad.length, baul: t0.baul, items: t0.items };
  out.plantilla = t0.squad.map(id => row(id, (t0.xp || {})[id] || 0)).sort((a, b) => b.o2 - a.o2);
  // once más fuerte de la T2 con lo que hay
  const c2 = E.makeCtx(t0, 2, {}, 1);
  const best = Object.keys(E.FORMS).map(fm => { const l = E.autoXI(t0.squad, fm, c2), st = E.lineStrength(l, c2); return { fm, l, st, sum: st.A + st.M + st.D }; }).sort((a, b) => b.sum - a.sum)[0];
  out.onceT2 = { form: best.fm, fuerza: Object.fromEntries(Object.entries(best.st).map(([k, v]) => [k, r1(v)])), xi: best.l.xi.map((id, i) => E.FORMS[best.fm][i] + ':' + nm(id) + '(' + E.ovr(id, 2, (t0.xp || {})[id] || 0) + ')') };
  // rivales: fuerza de su mejor once T2
  out.rivalesT2 = teams.map((t, i) => { const c = E.makeCtx(t, 2, {}, 1); const b = Object.keys(E.FORMS).map(fm => { const l = E.autoXI(t.squad, fm, c), st = E.lineStrength(l, c); return st.A + st.M + st.D; }).sort((a, b) => b - a)[0]; return i + ':' + t.name + ' ' + r1(b) + (t.owner ? ' (humano)' : ''); });
  // libres: mejores por puesto según la media de la T2, con su precio de hoy (T1)
  const fa = E.freeAgents(owned).map(id => row(id, 0)).filter(x => x.o2 >= 82).sort((a, b) => b.o2 - a.o2);
  out.libres = fa.slice(0, 40);
  // mejora del once por fichaje: añadir cada libre a la plantilla y ver cuánto sube el mejor once
  const sumOf = sq => { const t = { ...t0, squad: sq }, c = E.makeCtx(t, 2, {}, 1); return Math.max(...Object.keys(E.FORMS).map(fm => { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c); return st.A + st.M + st.D; })); };
  const base2 = sumOf(t0.squad);
  out.mejoraPorFichaje = fa.slice(0, 60).map(x => ({ n: x.n, pos: x.pos, edad1: x.edad1, o2: x.o2, precio: x.v1, sube: r1(sumOf([...t0.squad, x.id]) - base2) })).filter(x => x.sube > 0).sort((a, b) => b.sube / b.precio - a.sube / a.precio).slice(0, 15);
  out.subastasAbiertas = auc.filter(a => a.status === 'open').map(a => { const tb = (a.bids || []).reduce((b, x) => (!b || x.amt > b.amt ? x : b), null); const r = row(a.pid, 0); return { n: r.n, pos: r.pos, edad1: r.edad1, o2: r.o2, valor1: r.v1, min: a.min, puja: tb ? tb.amt : null, fin: new Date(+a.ends).toISOString(), vende: a.seller }; });
  out.ofertasRecibidas = off.filter(o => o.to === 't0' && o.status === 'pend').map(o => ({ n: nm(o.pid), precio: o.price ?? o.amt, de: o.from, exp: o.exp ? new Date(+o.exp).toISOString() : null }));
  console.log(JSON.stringify(out, null, 1));
})().catch(e => console.log('error', e.stack));
JS
