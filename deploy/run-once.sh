#!/bin/bash
# Consulta de solo lectura (12 dic): análisis de t0 en la T2 (plantilla, rivales, calendario y mercado). No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 300 docker exec -i liga-bot node - > $P/analisis-t0-73c559d8.json 2>&1 <<'JS'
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
  const n = +cfg.n, Sx = +cfg.season, PIDX = cfg.pidx && cfg.pidx.v ? cfg.pidx.v : 1, r1 = x => Math.round(x * 10) / 10;
  const eq = await list('equipos'), teams = []; eq.forEach(d => { teams[+d.id.slice(1)] = d; });
  const jor = (await list('jornadas')).filter(d => d.fin && d.m), cur = jor.filter(d => +d.season === Sx).sort((a, b) => a.md - b.md);
  const auc = await list('subastas'), off = await list('ofertas'), sor = await list('sorteos');
  const t0 = teams[0], nm = id => (E.player(id) || {}).name || id, X = (t, id) => (t.xp || {})[id] || 0;
  const out = { now: new Date().toISOString(), cfg: { season: Sx, n, firstKick: new Date(+cfg.firstKick).toISOString(), pidx: PIDX, cupOff: cfg.cupOff }, jugadas: cur.map(d => d.md) };
  // caja y tokens: lo que ha cambiado desde la captura de Rifi (10 dic 21:48 UTC: 86,3 M€ y 26 tokens)
  const T_SHOT = Date.UTC(2026, 11, 10, 21, 48);
  const f1 = E.finances(0, t0, jor.filter(d => +d.season < Sx), n), f2 = E.finances(0, t0, jor, n);
  const ledNew = (t0.ledger || []).filter(x => +x.d > T_SHOT), tokNew = (t0.tok || []).filter(x => +x.d > T_SHOT);
  out.caja = { base: f2.cash, partidosT2: r1(f2.cash - f1.cash - ledNew.reduce((a, x) => a + (+x.amt || 0), 0)), movimientosDesdeCaptura: ledNew.map(x => [new Date(+x.d).toISOString().slice(5, 16), r1(+x.amt), x.why]), estimada: r1(86.3 + (f2.cash - f1.cash)) };
  out.tokens = { tokDesdeCaptura: tokNew.map(x => [new Date(+x.d).toISOString().slice(5, 16), x.n, x.why]), partidosT2: E.tokens(0, t0, jor, n) - E.tokens(0, t0, jor.filter(d => +d.season < Sx), n) };
  // estado (forma y bajas) con lo jugado en la T2
  const state = E.deriveState(cur, E.adjOf(teams), []), nextMd = (cur.length ? Math.max(...cur.map(d => d.md)) : 0) + 1;
  out.proxJornada = nextMd;
  const ctxOf = t => E.makeCtx(t, Sx, state, nextMd);
  const bestOf = (t, sq) => { const c = ctxOf({ ...t, squad: sq }); let b = null; for (const fm of Object.keys(E.FORMS)) { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c), v = st.A + st.M + st.D; if (!b || v > b.v) b = { v, st, fm, l }; } return b; };
  const fmt = b => ({ total: r1(b.v), A: r1(b.st.A), M: r1(b.st.M), D: r1(b.st.D), G: r1(b.st.G), form: b.fm });
  // mi plantilla
  out.plantilla = t0.squad.map(id => { const p = E.player(id), st = state[id] || {}; return { n: p.name, pos: p.pos + ((p.alt || []).length ? '/' + p.alt.join('/') : ''), edad: E.age(p, Sx), o: E.ovr(id, Sx, X(t0, id)), forma: Math.round(st.cond ?? 100), baja: st.out >= nextMd ? st.why : '', valor: r1(E.pval(id, Sx, X(t0, id)) * PIDX), esp: p.esp || '' }; }).sort((a, b) => b.o - a.o);
  // mi alineación guardada frente al mejor once posible
  const c0 = ctxOf(t0), L = t0.lineup;
  if (L && L.xi) { const st = E.lineStrength({ ...L }, c0); out.miOnce = { form: L.form, total: r1(st.A + st.M + st.D), A: r1(st.A), M: r1(st.M), D: r1(st.D), G: r1(st.G), xi: L.xi.map((id, i) => E.FORMS[L.form][i] + ':' + nm(id)), tac: t0.tac }; }
  const b0 = bestOf(t0, t0.squad); out.mejorOnce = { ...fmt(b0), xi: b0.l.xi.map((id, i) => E.FORMS[b0.fm][i] + ':' + nm(id)) };
  // todos los equipos: mejor once (A+M+D y portero), dueño, puntos
  const tab = E.table(n, cur);
  out.equipos = teams.map((t, i) => { const b = bestOf(t, t.squad), row = tab.find(r => r.t === i) || {}; return { i, n: t.name, humano: !!t.owner, ...fmt(b), pts: row.pts ?? 0, dg: (row.gf ?? 0) - (row.gc ?? 0), plantilla: t.squad.length, caja: r1(E.finances(i, t, jor, n).cash) }; }).sort((a, b) => b.total - a.total);
  // resultados de la T2 de t0
  out.misResultados = cur.map(d => { const m = d.m.find(x => x.h === 0 || x.a === 0); if (!m) return null; return 'J' + d.md + ' ' + teams[m.h].name + ' ' + m.hg + '-' + m.ag + ' ' + teams[m.a].name; }).filter(Boolean);
  // calendario: próximas 8 jornadas de liga de t0
  const fx = E.fixtures(n, cfg.seed + ':' + Sx);
  out.calendario = fx.slice(nextMd - 1, nextMd + 7).map((r, k) => { const p = r.find(x => x[0] === 0 || x[1] === 0); if (!p) return null; const riv = p[0] === 0 ? p[1] : p[0]; return 'J' + (nextMd + k) + (p[0] === 0 ? ' casa ' : ' fuera ') + teams[riv].name + (teams[riv].owner ? ' (humano)' : ''); }).filter(Boolean);
  // sorteos de copas (donde sale t0)
  out.sorteos = sor.map(d => ({ id: d.id, datos: JSON.stringify(d).slice(0, 700) }));
  // mercado: libres, subastas abiertas y compras a la IA que mejoran el mejor once
  const owned = new Set(teams.flatMap(t => [...(t.squad || []), ...(t.baul || []).map(x => x.pid)]));
  const gain = id => r1(bestOf(t0, [...t0.squad, id]).v - b0.v);
  const row = (id, t) => { const p = E.player(id); return { n: p.name, pos: p.pos + ((p.alt || []).length ? '/' + p.alt.join('/') : ''), edad: E.age(p, Sx), o: E.ovr(id, Sx, t ? X(t, id) : 0) }; };
  const fa = E.freeAgents(owned).filter(id => E.ovr(id, Sx, 0) >= 82).map(id => ({ ...row(id), precio: r1(E.pval(id, Sx, 0) * PIDX), sube: gain(id) })).filter(x => x.sube > 0.2).sort((a, b) => b.sube - a.sube).slice(0, 12);
  out.libres = fa;
  out.subastas = auc.filter(a => a.status === 'open' && +a.ends > Date.now()).map(a => { const tb = (a.bids || []).reduce((b, x) => (!b || x.amt > b.amt ? x : b), null); return { ...row(a.pid), min: a.min, puja: tb ? tb.amt + ' (' + tb.team + ')' : null, fin: new Date(+a.ends).toISOString().slice(5, 16), vende: a.seller, sube: owned.has(a.pid) && a.seller !== 't0' ? gain(a.pid) : gain(a.pid) }; }).sort((a, b) => b.sube - a.sube).slice(0, 16);
  const ai = []; teams.forEach((t, i) => { if (t.owner || (t.squad || []).length <= 17) return; t.squad.forEach(id => { const p = E.player(id); if (p.esp) return; const o = E.ovr(id, Sx, X(t, id)); if (o < 86) return; ai.push({ id, ...row(id, t), precio: r1(E.pval(id, Sx, X(t, id)) * PIDX * 1.35), de: t.name }); }); });
  out.compraIA = ai.map(x => ({ ...x, sube: gain(x.id) })).filter(x => x.sube > 0.3).sort((a, b) => b.sube - a.sube).slice(0, 15).map(({ id, ...x }) => x);
  // quién sobra: lo que resta al mejor once si se va y lo que cobras liberando (65 %)
  out.sobran = t0.squad.filter(id => !E.player(id).esp).map(id => ({ n: nm(id), o: E.ovr(id, Sx, X(t0, id)), resta: r1(b0.v - bestOf(t0, t0.squad.filter(z => z !== id)).v), liberar: r1(E.pval(id, Sx, X(t0, id)) * PIDX * .65), quickSell85: r1(E.pval(id, Sx, X(t0, id)) * PIDX * .85) })).sort((a, b) => a.resta - b.resta).slice(0, 10);
  out.ofertasRecibidas = off.filter(o => o.to === 't0' && o.status === 'pend').map(o => ({ n: nm(o.pid), precio: o.price ?? o.amt, de: o.from }));
  out.items = t0.items; out.packs = t0.packs; out.baul = (t0.baul || []).map(x => nm(x.pid));
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
