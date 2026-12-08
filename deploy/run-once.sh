#!/bin/bash
# Consulta de solo lectura (8 dic): plan para la jornada de hoy de t0 (forma, rival y simulaciones con el motor desplegado),
# leída desde el contenedor del bot con su propia cuenta. No imprime credenciales. El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
rm -f $P/diag-bot-q8w3.json $P/diag-bot-k4z9.json $P/diag-bot-k4z9b.json $P/diag-cierre-r7m2.json
timeout 300 docker exec -i liga-bot node - > $P/plan-t0-x8q2.json 2>&1 <<'JS'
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
  const jor = (await list('jornadas')).filter(d => +d.season === 1).sort((a, b) => a.md - b.md);
  const done = jor.filter(d => d.fin && d.m), md = done.length ? Math.max(...done.map(d => +d.md)) + 1 : 1;
  const nm = id => (E.player(id) || {}).name || id, now = Date.now();
  const out = { now: new Date(now).toISOString(), md, docs: jor.map(d => d.md + (d.fin ? 'f' : '') + ' ' + new Date(+d.at).toISOString()) };
  const fx = E.fixtures(8, '8qq2bt7z:1')[md - 1]; out.fixture = fx; const pair = fx.find(p => p.includes(0)); const [h, a] = pair; const side = h === 0 ? 0 : 1, opp = side ? h : a;
  const prev = done.filter(d => d.md < md), state = E.deriveState(prev, E.adjOf(teams)), formOf = E.formHelper(8, prev);
  out.tabla = E.table(8, prev).map(r => r.t + ':' + teams[r.t].name + ' ' + r.pts + 'pts ' + r.gf + '-' + r.gc + ' ' + r.form.join(''));
  const t0 = teams[0], c0 = E.makeCtx(t0, 1, state, md), to = teams[opp], co = E.makeCtx(to, 1, state, md);
  out.partido = { h: teams[h].name, a: teams[a].name, casa: side === 0, rival: to.name, rivalHumano: !!to.owner, rivalTac: to.tac, rivalForm: (to.lineup || {}).form };
  const L0 = E.resolveLineup(t0, c0), Lo = E.resolveLineup(to, co), R = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10) / 10]));
  out.mio = { tac: t0.tac, form: L0.form, xi: L0.xi.map((id, i) => E.FORMS[L0.form][i] + ':' + nm(id) + '(' + c0.ovr(id) + ',' + Math.round(c0.cond(id)) + ')'), rot: L0.rot.map(r => nm(r[0]) + '→' + nm(r[1])), fuerza: R(E.lineStrength(L0, c0)) };
  out.rivalXI = { form: Lo.form, xi: Lo.xi.map((id, i) => E.FORMS[Lo.form][i] + ':' + nm(id) + '(' + co.ovr(id) + ',' + Math.round(co.cond(id)) + ')'), fuerza: R(E.lineStrength(Lo, co)) };
  out.plantilla = t0.squad.map(id => ({ n: nm(id), pos: E.player(id).pos + ((E.player(id).alt || []).length ? '/' + E.player(id).alt.join('/') : ''), ovr: c0.ovr(id), forma: Math.round(c0.cond(id)), baja: (state[id] || {}).out || 0 })).sort((x, y) => y.ovr - x.ovr);
  out.rivalUltimos = prev.slice(-4).map(d => { const x = d.m.find(z => z.h === opp || z.a === opp); if (!x) return ''; const s2 = x.h === opp ? 0 : 1; return d.md + ': ' + (s2 ? x.ag + '-' + x.hg : x.hg + '-' + x.ag) + ' vs t' + (s2 ? x.h : x.a) + ' ' + x.fm[s2] + ' ' + JSON.stringify(x.tc[s2]); });
  // candidatos: alineación guardada + mejores formaciones con el mejor once del motor
  const forms = Object.keys(E.FORMS).map(f => { const l = E.autoXI(t0.squad, f, c0); const st = E.lineStrength(l, c0); return { f, l, sum: st.A + st.M + st.D }; }).sort((x, y) => y.sum - x.sum).slice(0, 4);
  const cands = [{ name: 'guardada', l: { form: L0.form, xi: L0.xi, bench: L0.bench } }, ...forms.map(x => ({ name: x.f, l: x.l }))];
  const TAC = []; for (const ment of ['def', 'equ', 'ofe']) for (const press of ['baj', 'med', 'alt']) for (const est of ['pos', 'dir', 'con', 'mix']) TAC.push({ ment, press, est });
  let seedN = 0; const salts = () => { const o = {}; for (let g = 0; g <= 31; g++) o[g] = (seedN++).toString(36) + 'k'; return o; };
  const sim = (l, tac, N, rivalPres) => { let w = 0, d = 0, gf = 0, gc = 0; const tm = teams.slice(); tm[0] = { ...t0, lineup: { form: l.form, xi: l.xi, bench: l.bench || [] }, tac: { ...tac, auto: true } };
    for (let i = 0; i < N; i++) { const pre = E.buildPre({ seed: '8qq2bt7z' }, tm, h, a, 1, md, state, formOf, 'plan' + i + ':' + seedN, prev); const who = rivalPres ? [0, opp] : [0]; const pr = {}; for (let g = 0; g <= 31; g++) pr[g] = who;
      const r = E.simCore(pre, [], { sl: salts(), pr }); const x = r.goals[side], y = r.goals[1 - side]; gf += x; gc += y; if (x > y) w++; else if (x === y) d++; }
    return { G: +(w / N * 100).toFixed(1), E: +(d / N * 100).toFixed(1), P: +((N - w - d) / N * 100).toFixed(1), p3: +((w + d / 2) / N * 100).toFixed(1), gf: +(gf / N).toFixed(2), gc: +(gc / N).toFixed(2) }; };
  const t1 = Date.now(), res = [];
  for (const c of cands) for (const tac of TAC) res.push({ c, tac, r: sim(c.l, tac, 120, false) });
  res.sort((x, y) => y.r.p3 - x.r.p3);
  const top = res.slice(0, 6), mine = { c: cands[0], tac: t0.tac };
  out.fase1ms = Date.now() - t1;
  out.final = [mine, ...top].map(x => ({ once: x.c.name, form: x.c.l.form, xi: x.c.l.xi.map((id, i) => E.FORMS[x.c.l.form][i] + ':' + nm(id)).join(', '), tac: x.tac, rivalAusente: sim(x.c.l, x.tac, 1500, false), rivalConectado: sim(x.c.l, x.tac, 1500, true) }));
  out.ms = Date.now() - t1;
  console.log(JSON.stringify(out, null, 1));
})().catch(e => console.log('error', e.stack));
JS
