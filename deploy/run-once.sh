#!/bin/bash
# Consulta de solo lectura (15 dic): mejor alineación y táctica de t0 para la jornada de hoy (simulaciones con semillas propias). No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 500 docker exec -i liga-bot node - > $P/alin-t0-91c4e7b2.json 2>&1 <<'JS'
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
  const n = +cfg.n, Sx = +cfg.season, r1 = x => Math.round(x * 10) / 10, now = Date.now();
  const eq = await list('equipos'), teams = []; eq.forEach(d => { teams[+d.id.slice(1)] = d; });
  const cur = (await list('jornadas')).filter(d => d.fin && d.m && +d.season === Sx);
  const inj = []; for (const col of ['copa', 'champions']) (await list(col)).forEach(d => { if (!d.m || +d.season !== Sx || !d.day || !d.fin) return; d.m.forEach(m => (m.ev || []).forEach(e => { if (e.t === 'les' && (e.s ? m.a : m.h) < n) inj.push({ day: d.day, p: e.p, n: e.n }); })); });
  const state = E.deriveState(cur, E.adjOf(teams), inj), md = Math.max(...cur.map(d => d.md)) + 1;
  const fx = E.fixtures(n, cfg.seed + ':' + Sx), pair = (fx[md - 1] || []).find(p => p.includes(0));
  const h = pair[0], a = pair[1], op = h === 0 ? a : h, side = h === 0 ? 0 : 1, t0 = teams[0], nm = id => (E.player(id) || {}).name || id;
  const formOf = E.formHelper(n, cur), cond = id => Math.round((state[id] || {}).cond ?? 100), out_ = id => (state[id] || {}).out >= md ? (state[id].why || 'baja') : '';
  const res = { md, local: teams[h].name, visit: teams[a].name, rival: { name: teams[op].name, humano: !!teams[op].owner, tacGuardada: teams[op].owner ? teams[op].tac : null }, items: t0.items, tacGuardada: t0.tac };
  const c0 = E.makeCtx(t0, Sx, state, md), rl = E.resolveLineup(t0, c0), sl = E.lineStrength(rl, c0);
  res.guardada = { form: t0.lineup.form, saleDeVerdad: rl.xi.map((id, i) => E.FORMS[rl.form][i] + ':' + nm(id) + ' ' + cond(id) + '%' + (out_(id) ? ' ' + out_(id) : '')), banquillo: rl.bench.map(id => nm(id) + ' ' + cond(id)), fuerza: r1(sl.A + sl.M + sl.D), G: r1(sl.G) };
  res.bajas = t0.squad.filter(id => out_(id)).map(id => nm(id) + ' (' + out_(id) + ' hasta J' + state[id].out + ')');
  res.cansados = t0.squad.filter(id => cond(id) < 85).map(id => nm(id) + ' ' + cond(id));
  const cO = E.makeCtx(teams[op], Sx, state, md), rO = E.resolveLineup(teams[op], cO), sO = E.lineStrength(rO, cO); res.rival.fuerza = r1(sO.A + sO.M + sO.D); res.rival.G = r1(sO.G);
  const forms = Object.keys(E.FORMS).map(fm => { const l = E.autoXI(t0.squad, fm, c0), st = E.lineStrength(l, c0); return { fm, l, v: st.A + st.M + st.D, st }; }).sort((x, y) => y.v - x.v);
  res.formaciones = forms.slice(0, 4).map(f => ({ fm: f.fm, fuerza: r1(f.v), A: r1(f.st.A), M: r1(f.st.M), D: r1(f.st.D) }));
  const sim = (lineup, tac, N, salt) => { const T2 = teams.map((t, i) => i === 0 ? { ...t, lineup, tac: { ...(t.tac || {}), ...tac, auto: true } } : t); let w = 0, d = 0; for (let i = 0; i < N; i++) { const pre = E.buildPre(cfg, T2, h, a, Sx, md, state, formOf, 'q:' + salt + ':' + i, cur); const m = E.resultFromPre(pre, []); const gf = side === 0 ? m.hg : m.ag, gc = side === 0 ? m.ag : m.hg; if (gf > gc) w++; else if (gf === gc) d++; } return { w: Math.round(w / N * 100), e: Math.round(d / N * 100), pts: r1((3 * w + 1.5 * d) / N) }; };
  const LUs = forms.slice(0, 2).map(f => ({ fm: f.fm, lu: { form: f.fm, xi: f.l.xi, bench: f.l.bench } }));
  const grid = [];
  for (const L of LUs) for (const ment of ['def', 'equ', 'ofe']) for (const press of ['baj', 'med', 'alt']) for (const est of ['pos', 'mix', 'dir', 'con']) grid.push({ fm: L.fm, lu: L.lu, tac: { ment, press, est }, r: sim(L.lu, { ment, press, est }, 120, L.fm + ment + press + est) });
  grid.sort((x, y) => y.r.pts - x.r.pts);
  const top = grid.slice(0, 5).map(g => ({ fm: g.fm, tac: g.tac.ment + '/' + g.tac.press + '/' + g.tac.est, r: sim(g.lu, g.tac, 600, 'top' + g.fm + JSON.stringify(g.tac)) })).sort((x, y) => y.r.pts - x.r.pts);
  res.mejores = top;
  res.actual = sim({ form: t0.lineup.form, xi: t0.lineup.xi, bench: t0.lineup.bench }, t0.tac || {}, 600, 'actual');
  res.mejorOnce = LUs[0].lu.xi.map((id, i) => E.FORMS[LUs[0].fm][i] + ':' + nm(id) + ' ' + cond(id) + '%');
  res.mejorBanquillo = LUs[0].lu.bench.map(id => nm(id) + ' ' + cond(id));
  console.log(JSON.stringify(res));
})().catch(e => console.log('error', e.stack));
JS
