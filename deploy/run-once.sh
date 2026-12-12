#!/bin/bash
# Consulta de solo lectura (12 dic, tarde): subastas abiertas, porteros del mercado y sobres para t0. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 300 docker exec -i liga-bot node - > $P/mercado-t0-5e1b9c42.json 2>&1 <<'JS'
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
  const n = +cfg.n, Sx = +cfg.season, PIDX = cfg.pidx && cfg.pidx.v ? cfg.pidx.v : 1, r1 = x => Math.round(x * 10) / 10, NOW = Date.now();
  const eq = await list('equipos'), teams = []; eq.forEach(d => { teams[+d.id.slice(1)] = d; });
  const jor = (await list('jornadas')).filter(d => d.fin && d.m), cur = jor.filter(d => +d.season === Sx).sort((a, b) => a.md - b.md);
  const auc = await list('subastas'), off = await list('ofertas');
  const t0 = teams[0], nm = id => (E.player(id) || {}).name || id, X = (t, id) => (t.xp || {})[id] || 0;
  const out = { now: new Date(NOW).toISOString(), pidx: PIDX, jugadasT2: cur.map(d => d.md) };
  const misRes = cur.map(d => { const m = d.m.find(x => x.h === 0 || x.a === 0); return m ? 'J' + d.md + ' ' + teams[m.h].name + ' ' + m.hg + '-' + m.ag + ' ' + teams[m.a].name : null; }).filter(Boolean);
  out.misResultados = misRes;
  // caja y tokens: cambios desde la captura de Rifi (10 dic 22:48 UTC: 86,3 M€ y 26 tokens)
  const T_SHOT = Date.UTC(2026, 11, 10, 22, 48);
  const doneAt = () => jor.filter(d => +d.season < Sx);
  const fA = E.finances(0, t0, doneAt(T_SHOT), n), fB = E.finances(0, t0, jor, n);
  const led = (t0.ledger || []).filter(x => +x.d > T_SHOT), tk = (t0.tok || []).filter(x => +x.d > T_SHOT);
  out.caja = { deltaPartidosYsueldos: r1(fB.cash - fA.cash - led.reduce((a, x) => a + (+x.amt || 0), 0)), deltaTotalMotor: r1(fB.cash - fA.cash), movimientos: led.map(x => [new Date(+x.d).toISOString().slice(5, 16), r1(+x.amt), x.why]), jornadasEnA: doneAt(T_SHOT).length, jornadasEnB: jor.length };
  out.tokens = { deltaMotor: E.tokens(0, t0, jor, n) - E.tokens(0, t0, doneAt(T_SHOT), n), movimientos: tk.map(x => [new Date(+x.d).toISOString().slice(5, 16), x.n, x.why]) };
  // estado y mejor once
  const state = E.deriveState(cur, E.adjOf(teams), []), nextMd = (cur.length ? Math.max(...cur.map(d => d.md)) : 0) + 1;
  out.proxJornada = nextMd;
  const ctxOf = t => E.makeCtx(t, Sx, state, nextMd);
  const bestOf = (t, sq) => { const c = ctxOf({ ...t, squad: sq }); let b = null; for (const fm of Object.keys(E.FORMS)) { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c), v = st.A + st.M + st.D; if (!b || v > b.v) b = { v, st, fm, l }; } return b; };
  const b0 = bestOf(t0, t0.squad);
  out.mejorOnce = { total: r1(b0.v), A: r1(b0.st.A), M: r1(b0.st.M), D: r1(b0.st.D), G: r1(b0.st.G), form: b0.fm, xi: b0.l.xi.map((id, i) => E.FORMS[b0.fm][i] + ':' + nm(id) + ' ' + Math.round((state[id] || {}).cond ?? 100) + '%') };
  const gain = id => { const b = bestOf(t0, [...t0.squad, id]); return { tot: r1(b.v - b0.v), G: r1(b.st.G - b0.st.G) }; };
  const row = (id, t) => { const p = E.player(id); return { n: p.name, pos: p.pos + ((p.alt || []).length ? '/' + p.alt.join('/') : ''), edad: E.age(p, Sx), o: E.ovr(id, Sx, t ? X(t, id) : 0), esp: p.esp || '' }; };
  // mis porteros y qué pasa si falta el titular
  const gks = t0.squad.filter(id => E.player(id).pos === 'POR');
  out.misPorteros = gks.map(id => ({ ...row(id, t0), forma: Math.round((state[id] || {}).cond ?? 100), baja: (state[id] || {}).out >= nextMd ? state[id].why : '' }));
  out.sinPortero1 = gks.length ? (() => { const g = b0.l.xi.find(id => E.player(id).pos === 'POR'); const b = bestOf(t0, t0.squad.filter(z => z !== g)); return { quitado: nm(g), G: r1(b.st.G), portero: nm(b.l.xi.find((id, i) => E.FORMS[b.fm][i] === 'POR')) }; })() : null;
  out.plantilla = t0.squad.length; out.heroes = t0.squad.filter(id => E.espOf(id) === 'her').map(nm); out.leyendas = t0.squad.filter(id => E.espOf(id) === 'ley').map(nm);
  out.packs = t0.packs || null; out.items = t0.items || null; out.baul = (t0.baul || []).map(x => nm(x.pid));
  // subastas abiertas
  const owned = new Set(teams.flatMap(t => [...(t.squad || []), ...(t.baul || []).map(x => x.pid)]));
  const open = auc.filter(a => a.status === 'open' && +a.ends > NOW);
  out.subastas = open.map(a => { const bids = a.bids || [], tb = bids.reduce((b, x) => (!b || x.amt > b.amt ? x : b), null); return { ...row(a.pid), tipo: a.kind || 'normal', min: a.min, pujas: bids.length, top: tb ? tb.amt + ' ' + (teams[+String(tb.team).slice(1)] || {}).name : null, fin: new Date(+a.ends).toISOString().slice(5, 16), vende: a.seller ? (teams[+String(a.seller).slice(1)] || {}).name : 'banca', sube: gain(a.pid) }; }).sort((a, b) => b.sube.tot - a.sube.tot);
  // porteros: libres, en subasta y de la IA
  const busy = new Set(open.map(a => a.pid));
  out.porterosLibres = E.freeAgents(owned).filter(id => E.player(id).pos === 'POR' && !busy.has(id)).map(id => ({ ...row(id), precio: r1(E.pval(id, Sx, 0) * PIDX), sube: gain(id) })).sort((a, b) => b.o - a.o).slice(0, 15);
  const ai = []; teams.forEach((t, i) => { if (t.owner || (t.squad || []).length <= 17) return; t.squad.forEach(id => { const p = E.player(id); if (p.esp || p.pos !== 'POR') return; ai.push({ ...row(id, t), precio: r1(E.pval(id, Sx, X(t, id)) * PIDX * 1.35), de: t.name, plantillaIA: t.squad.length, sube: gain(id) }); }); });
  out.porterosIA = ai.sort((a, b) => b.o - a.o).slice(0, 15);
  out.porterosHumanos = teams.filter(t => t.owner && t.id !== 't0').flatMap(t => t.squad.filter(id => E.player(id).pos === 'POR').map(id => ({ ...row(id, t), de: t.name })));
  // sobres: qué hay en el bote de héroes, leyendas y cracks libres, y cuánto te suben
  const espFree = k => E.ESP[k].filter(id => !owned.has(id) && !busy.has(id));
  out.heroesLibres = espFree('her').map(id => ({ ...row(id), sube: gain(id) })).sort((a, b) => b.sube.tot - a.sube.tot);
  out.leyendasLibres = espFree('ley').map(id => ({ ...row(id), sube: gain(id) })).sort((a, b) => b.sube.tot - a.sube.tot);
  const fa = E.freeAgents(owned).filter(id => !busy.has(id) && !E.player(id).esp).map(id => ({ id, o: E.ovr(id, Sx, 0) }));
  out.cracksLibres = fa.filter(x => x.o >= 86).map(x => ({ ...row(x.id), sube: gain(x.id) })).sort((a, b) => b.sube.tot - a.sube.tot);
  const g8085 = fa.filter(x => x.o >= 80 && x.o <= 85).map(x => gain(x.id).tot);
  out.oro8085 = { cuantos: g8085.length, mejoranAlgo: g8085.filter(v => v > 0.1).length, max: g8085.length ? Math.max(...g8085) : 0 };
  out.ofertas = off.filter(o => (o.to === 't0' || o.from === 't0') && o.status === 'pend').map(o => ({ n: nm(o.pid), precio: o.price ?? o.amt, de: o.from, a: o.to }));
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
