#!/bin/bash
# Consulta de solo lectura (9 dic): plantilla, caja, tokens y mercado de t0 para preparar la temporada 2
# (medias con la edad de la T2, libres, subastas abiertas y ofertas). No escribe nada. El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
rm -f $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json $P/diag-bot-k4z9b.json $P/diag-cierre-r7m2.json $P/plan-t0-x8q2.json $P/diag-fair-p4v7.json $P/mercado-t0-w5k3.json $P/mercado2-t0-h8n4.json $P/mercado3-t0-z2c6.json
timeout 300 docker exec -i liga-bot node - > $P/mercado4-t0-v9e1.json 2>&1 <<'JS'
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
  out.libres = fa.slice(0, 5);
  // mejora del once por fichaje: añadir cada libre a la plantilla y ver cuánto sube el mejor once
  const sumOf = sq => { const t = { ...t0, squad: sq }, c = E.makeCtx(t, 2, {}, 1); return Math.max(...Object.keys(E.FORMS).map(fm => { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c); return st.A + st.M + st.D; })); };
  const base2 = sumOf(t0.squad);
  out.mejoraPorFichaje = fa.slice(0, 60).map(x => ({ n: x.n, pos: x.pos, edad1: x.edad1, o2: x.o2, precio: x.v1, sube: r1(sumOf([...t0.squad, x.id]) - base2) })).filter(x => x.sube > 0).sort((a, b) => b.sube / b.precio - a.sube / a.precio).slice(0, 15);
  out.subastasAbiertas = auc.filter(a => a.status === 'open').map(a => { const tb = (a.bids || []).reduce((b, x) => (!b || x.amt > b.amt ? x : b), null); const r = row(a.pid, 0); return { n: r.n, pos: r.pos, edad1: r.edad1, o2: r.o2, valor1: r.v1, min: a.min, puja: tb ? tb.amt : null, fin: new Date(+a.ends).toISOString(), vende: a.seller }; });
  out.ofertasRecibidas = off.filter(o => o.to === 't0' && o.status === 'pend').map(o => ({ n: nm(o.pid), precio: o.price ?? o.amt, de: o.from, exp: o.exp ? new Date(+o.exp).toISOString() : null }));
  // compras a la IA (venden al 135 % de su valor si les quedan más de 17) + plan voraz con el dinero, liberando al que menos resta (liberar = 50 % de su valor de hoy)
  const sumSq = sq => { const t = { ...t0, squad: sq }, c = E.makeCtx(t, 2, {}, 1); let b = -1, bf = null; for (const fm of Object.keys(E.FORMS)) { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c), v = st.A + st.M + st.D; if (v > b) { b = v; bf = { fm, l }; } } return { v: b, bf }; };
  const ai = []; teams.forEach((t, i) => { if (t.owner || (t.squad || []).length <= 17) return; t.squad.forEach(id => { const xp = (t.xp || {})[id] || 0, p = E.player(id); if (p.esp) return; const o2 = E.ovr(id, 2, xp); if (o2 < 86) return; ai.push({ id, n: p.name, pos: p.pos + ((p.alt || []).length ? '/' + p.alt.join('/') : ''), edad1: E.age(p, 1), o2, precio: r1(E.pval(id, 1, xp) * 1.35), de: t.name }); }); });
  const b0 = sumSq(t0.squad).v;
  out.compraIA = ai.map(x => ({ ...x, sube: r1(sumSq([...t0.squad, x.id]).v - b0) })).filter(x => x.sube > 0.2).sort((a, b) => b.sube - a.sube).slice(0, 25);
  let sq = t0.squad.slice(), cash = out.caja.total, cur = b0; const plan = [];
  for (let k = 0; k < 5; k++) {
    let best = null;
    for (const x of out.compraIA) { if (sq.includes(x.id) || x.precio > cash + 40) continue;
      // al que menos resta al liberarlo (no leyendas)
      let rel = null; for (const id of sq) { if (E.player(id).esp) continue; const v = sumSq([...sq.filter(z => z !== id), x.id]).v; if (!rel || v > rel.v) rel = { id, v }; }
      const relCash = r1(E.pval(rel.id, 1, (t0.xp || {})[rel.id] || 0) * .5), net = x.precio - relCash; if (net > cash) continue;
      const g = rel.v - cur; if (g <= 0.2) continue; const score = g / Math.max(5, net); if (!best || score > best.score) best = { x, rel, relCash, net, g, score, v: rel.v }; }
    if (!best) break; sq = [...sq.filter(z => z !== best.rel.id), best.x.id]; cash = r1(cash - best.net); cur = best.v;
    plan.push({ ficha: best.x.n + ' (' + best.x.pos + ', ' + best.x.o2 + ', ' + best.x.edad1 + ' años, de ' + best.x.de + ')', precio: best.x.precio, libera: nm(best.rel.id), cobraLiberando: best.relCash, sube: r1(best.g), fuerzaTras: r1(cur), cajaTras: cash });
  }
  out.planVoraz = { base: r1(b0), plan, onceFinal: (() => { const r = sumSq(sq); return r.bf.fm + ': ' + r.bf.l.xi.map(id => nm(id)).join(', '); })() };
  const cfgD = await (await fetch(base + 'liga/config', H)).json(); const cfg = P(cfgD.fields);
  out.cfg = { season: cfg.season, firstKick: cfg.firstKick ? new Date(+cfg.firstKick).toISOString() : null, hour: cfg.hour };
  // escenarios exactos (A+M+D y portero aparte), precios con la temporada actual de la app
  const Sx = +cfg.season || 1, X = id => (t0.xp || {})[id] || 0;
  const bestXI = sq => { const t = { ...t0, squad: sq }, c = E.makeCtx(t, 2, {}, 1); let b = null; for (const fm of Object.keys(E.FORMS)) { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c), v = st.A + st.M + st.D; if (!b || v > b.v) b = { v: r1(v), G: r1(st.G), fm, xi: l.xi.map(id => nm(id)).join(', ') }; } return b; };
  const ID = n => t0.squad.find(id => nm(id) === n) || Object.keys(E.PL || {}).find(id => nm(id) === n);
  const venta = n => { const id = ID(n); return { n, liberar: r1(E.pval(id, Sx, X(id)) * .5), subastaMin: r1(E.pval(id, Sx, X(id)) * .6), valorHoy: r1(E.pval(id, Sx, X(id))) }; };
  out.ventas = ['Luis Díaz', 'Joshua Kimmich', 'Bruno Fernandes', 'Jonathan Tah', 'Yann Sommer', 'Andrew Robertson', 'Lautaro Martínez', 'Nick Woltemade', 'Jon Bouzid', 'Noni Madueke', 'Pierre Kalulu'].map(venta);
  const yam = 'r203', wir = 'r179';
  const own = id => teams.find(t => (t.squad || []).includes(id)), fin = i => E.finances(i, teams[i], jor, n).cash;
  out.precioIA = [yam, wir].map(id => { const t = own(id), i = teams.indexOf(t); return { n: nm(id), duenyo: t.name, plantilla: t.squad.length, precioHoy: r1(E.pval(id, Sx, (t.xp || {})[id] || 0) * 1.35), precioT2: r1(E.pval(id, 2, (t.xp || {})[id] || 0) * 1.35), o1: E.ovr(id, 1, (t.xp || {})[id] || 0), o2: E.ovr(id, 2, (t.xp || {})[id] || 0) }; });
  out.cajaIA = teams.map((t, i) => t.owner ? null : { n: t.name, caja: r1(fin(i)), pujaMax: r1(fin(i) * .5), plantilla: t.squad.length }).filter(Boolean);
  const sc = (lbl, add, rem) => { const sq = [...t0.squad.filter(id => !rem.map(ID).includes(id)), ...add]; return { lbl, ...bestXI(sq) }; };
  out.escenarios = [
    sc('ahora', [], []),
    sc('+Yamal -Díaz -Kimmich', [yam], ['Luis Díaz', 'Joshua Kimmich']),
    sc('+Yamal -Díaz -Bruno', [yam], ['Luis Díaz', 'Bruno Fernandes']),
    sc('+Yamal -Díaz -Tah', [yam], ['Luis Díaz', 'Jonathan Tah']),
    sc('+Yamal -Díaz -Sommer', [yam], ['Luis Díaz', 'Yann Sommer']),
    sc('-Díaz -Kimmich', [], ['Luis Díaz', 'Joshua Kimmich']),
    sc('-Díaz', [], ['Luis Díaz']),
    sc('-Kimmich', [], ['Joshua Kimmich']),
    sc('-Bruno', [], ['Bruno Fernandes']),
    sc('+Wirtz -Díaz', [wir], ['Luis Díaz']),
    sc('+Yamal +Wirtz -Díaz -Kimmich -Bruno', [yam, wir], ['Luis Díaz', 'Joshua Kimmich', 'Bruno Fernandes'])
  ];
  delete out.libres; delete out.subastasAbiertas; delete out.plantilla;
  console.log(JSON.stringify(out, null, 1));
})().catch(e => console.log('error', e.stack));
JS
