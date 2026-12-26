#!/bin/bash
# Consulta de solo lectura (26 dic, 2): Copa, semis ida Beni United - La Flota. Historial de Beni (solo partidos ya jugados,
# nunca la táctica ni el once que tiene guardados ahora), once de La Flota para la Copa y tácticas simuladas con semillas propias.
# No escribe nada en Firestore. El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
rm -f $P/copa-7d31c9ae.json
timeout 700 docker exec -i liga-bot node - > $P/copa2-4be81f07.json 2>&1 <<'JS'
const fs = require('fs'), vm = require('vm'), s = JSON.parse(fs.readFileSync('/data/state.json', 'utf8'));
const key = fs.readFileSync('./game/firebase-config.js', 'utf8').match(/apiKey:\s*['"]([^'"]+)/)[1];
const ctx = { console, Math, Date, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync('./game/' + f, 'utf8'), ctx, { filename: f });
const E = ctx.ENG, T0 = Date.now();
(async () => {
  const j = await (await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: s.cred.email, password: s.cred.pass, returnSecureToken: true }) })).json();
  const H = { headers: { Authorization: 'Bearer ' + j.idToken } }, base = 'https://firestore.googleapis.com/v1/projects/liga-de-amigos-rifi/databases/(default)/documents/ligas/7L4BPQ/';
  const P = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v.stringValue !== undefined ? (() => { try { return JSON.parse(v.stringValue); } catch (e) { return v.stringValue; } })() : (v.integerValue != null ? +v.integerValue : v.booleanValue ?? v.doubleValue ?? v)]));
  const list = async c => { let out = [], t = ''; do { const r = await (await fetch(base + c + '?pageSize=100' + (t ? '&pageToken=' + t : ''), H)).json(); (r.documents || []).forEach(d => out.push({ id: d.name.split('/').pop(), ...P(d.fields) })); t = r.nextPageToken || ''; } while (t); return out; };
  const cfg = P((await (await fetch(base + 'liga/config', H)).json()).fields);
  cfg.firstKick = +cfg.firstKick; cfg.n = +cfg.n; cfg.season = +cfg.season;
  const n = cfg.n, Sx = cfg.season, T = 2 * (n - 1), DAY = 86400000, r1 = x => Math.round(x * 10) / 10, LIVE = E.LIVE_MS || 0;
  const eq = await list('equipos'), teams = []; eq.forEach(d => { teams[+d.id.slice(1)] = d; });
  const jor = (await list('jornadas')).map(d => ({ ...d, at: +d.at, season: +d.season, md: +d.md }));
  const cupL = (await list('copa')).map(d => ({ ...d, at: +d.at })), clL = (await list('champions')).map(d => ({ ...d, at: +d.at })), sorL = await list('sorteos');
  const docsC = { copa: Object.fromEntries(cupL.map(d => [d.id, d])), champions: Object.fromEntries(clL.map(d => [d.id, d])) };
  const sorteos = Object.fromEntries(sorL.map(d => [d.id, d]));
  const now = Date.now(), fin = d => d && d.m && now >= d.at + LIVE;
  const mxp = E.matchXp([...jor, ...cupL, ...clL].filter(fin));
  teams.forEach(t => { const x = { ...(t.xp || {}) }; for (const id of t.squad || []) if (mxp[id]) x[id] = (x[id] || 0) + mxp[id]; t.xp = x; });
  const kickAt = md => (cfg.forcedAt && cfg.forcedAt[md]) != null ? +cfg.forcedAt[md] : cfg.firstKick + (md - 1) * DAY;
  const CUP_OFF = cfg.cupOff != null ? +cfg.cupOff : -7 * 3600000;
  const prevS = jor.filter(d => d.season === Sx - 1), prevRank = prevS.length ? E.table(8, prevS).map(r => r.t) : [];
  const cur = jor.filter(d => d.season === Sx).sort((a, b) => a.md - b.md);
  const nm = i => (teams[i] || {}).name || ('club ' + i), NM = id => (E.player(id) || {}).name || id;
  const out = { now: new Date(now).toISOString() };
  // lesiones de las copas (igual que la app) y estado de ahora
  const c2 = E.comp2({ cfg, S: Sx, n, T, teams: teams.slice(0, n), prevRank, docs: docsC, sorteos, rev: d => !!(d && d.m && d.m[0] && now >= d.at + LIVE), dayAt: d => cfg.firstKick + (d - 1) * DAY + CUP_OFF, kicks: [...Array(T)].map((_, i) => kickAt(i + 1)) });
  const inj = []; for (const Q of c2.rounds) { const d = Q.doc; if (!d || !d.m || now < d.at + LIVE) continue; d.m.forEach(m => (m.ev || []).forEach(e => { if (e.t === 'les' && (e.s ? m.a : m.h) < n) inj.push({ day: Q.day, p: e.p, n: e.n }); })); }
  const state = E.deriveState(cur, E.adjOf(teams), inj);
  const R = c2.rounds.find(Q => Q.comp === 'cup' && !Q.revealed && (Q.pairs || []).some(p => p && p.includes(0) && p.includes(7)));
  if (!R) { console.log(JSON.stringify({ ...out, error: 'sin ronda de Copa La Flota-Beni' })); return; }
  const pair = R.pairs.find(p => p && p.includes(0) && p.includes(7)), [h, a] = pair, me = h === 0 ? 0 : 1, bs = 1 - me;
  out.ronda = { id: R.id, name: R.name, day: R.day, leg: R.leg, at: new Date(R.at).toISOString(), local: nm(h), visitante: nm(a), hayDoc: !!R.doc };
  // estado para la Copa (como c2State): lesionados fuera; sancionados por roja en su último partido de esta competición
  const cupState = (st0) => { const o = {}; for (const id in st0) { const x = st0[id]; o[id] = { cond: x.cond, out: x.why === 'Lesión' && x.out >= R.day ? 1e9 : 0 }; }
    const rs = c2.cup.rounds.filter(Q => Q.doc && Q.doc.m && Q.at < R.at).sort((x, y) => x.at - y.at), last = {}, red = {};
    rs.forEach((Q, qi) => Q.doc.m.forEach(m => { last[m.h] = qi; last[m.a] = qi; (m.ev || []).forEach(e => { if (e.t === 'roja') red[e.p] = { qi, t: e.s ? m.a : m.h }; }); }));
    for (const p in red) if (last[red[p].t] === red[p].qi) o[p] = { cond: (o[p] || {}).cond ?? 100, out: 1e9 };
    return o; };
  const cst = cupState(state);
  const t0 = teams[0], hatoId = t0.squad.find(id => /Hato/.test(NM(id))), pachoId = t0.squad.find(id => /Pacho/.test(NM(id)));
  out.estado = { hato: hatoId && state[hatoId] ? { out: state[hatoId].out, why: state[hatoId].why, fueraEnCopa: !!(cst[hatoId] && cst[hatoId].out) } : null, pacho: pachoId && state[pachoId] ? { out: state[pachoId].out, why: state[pachoId].why, fueraEnCopa: !!(cst[pachoId] && cst[pachoId].out) } : null };
  // once de La Flota para la Copa, tal como lo resolvería el motor
  const oncePara = (st) => { const c = E.makeCtx(t0, Sx, st, 999), lin = E.resolveLineup(t0, c), str = E.lineStrength(lin, c);
    return { form: lin.form, fuerza: { A: r1(str.A), M: r1(str.M), D: r1(str.D), G: r1(str.G) }, xi: lin.xi.map((id, i) => id ? E.FORMS[lin.form][i] + ':' + NM(id) + ' ' + c.ovr(id) + ' f' + Math.round(c.cond(id)) : E.FORMS[lin.form][i] + ':-'), banco: lin.bench.map(id => NM(id) + ' ' + c.ovr(id) + ' f' + Math.round(c.cond(id))), rot: (lin.rot || []).map(r => NM(r[0]) + '>' + NM(r[1]) + ' ' + r[2]) }; };
  out.flota = { tacGuardada: t0.tac, rotacion: t0.rot !== false, once: oncePara(cst) };
  const cstH = JSON.parse(JSON.stringify(cst)); if (hatoId && cstH[hatoId]) cstH[hatoId].out = 0; if (pachoId && cstH[pachoId]) cstH[pachoId].out = 0;
  out.flota.onceSiCuras = oncePara(cstH);
  // historial de Beni: solo partidos YA JUGADOS de esta temporada (táctica y formación al empezar, órdenes, conexión)
  const ord = await list('ordenes'), vivo = await list('vivo'), vOf = id => vivo.filter(v => v.id.endsWith('_' + id)).reduce((acc, v) => ({ ...acc, ...(v.pr || {}) }), {});
  const docsAll = [...cur.map(d => ({ ...d, id: 's' + Sx + '-m' + d.md, tipo: 'J' + d.md })), ...cupL.filter(d => +d.season === Sx || String(d.id).startsWith('s' + Sx)).map(d => ({ ...d, tipo: 'Copa ' + d.id })), ...clL.filter(d => +d.season === Sx || String(d.id).startsWith('s' + Sx)).map(d => ({ ...d, tipo: 'CL ' + d.id }))].filter(fin).sort((x, y) => x.at - y.at);
  const hist = [];
  for (const d of docsAll) (d.pre || []).forEach((p, k) => { if (p.h !== 7 && p.a !== 7) return; const sd = p.h === 7 ? 0 : 1, m = (d.m || [])[k], prm = { ...(d.pr || {}), ...vOf(d.id) }, gs = Object.keys(prm).map(Number), on = gs.filter(g => (prm[g] || []).includes(7));
    hist.push({ at: d.at, tipo: d.tipo, rival: nm(sd ? p.h : p.a), rivalHumano: !!(teams[sd ? p.h : p.a] || {}).owner, casa: sd === 0, tac: p.side[sd].tac, form: p.side[sd].form, xi: p.side[sd].xi, bench: p.side[sd].bench, res: m ? (sd ? m.ag + '-' + m.hg : m.hg + '-' + m.ag) : '?', con: gs.length ? Math.round(on.length / gs.length * 100) : null, tcFin: m && m.tc ? m.tc[sd] : null }); });
  const tacS = t => t ? t.ment + '/' + t.press + '/' + t.est : '-';
  out.beniHist = hist.slice(-12).map(x => x.tipo + ' vs ' + x.rival + (x.casa ? ' (casa)' : ' (fuera)') + ' | ' + tacS(x.tac) + ' ' + x.form + ' | ' + x.res + ' | conectado ' + (x.con == null ? '?' : x.con + '%'));
  out.beniOrdenes = ord.filter(o => /-t7$/.test(o.id) && new RegExp('s' + Sx).test(o.id)).map(o => o.id + ': ' + (o.list || []).map(x => x.m + "' " + (x.k === 'sub' ? NM(x.out) + '>' + NM(x.in) : x.k + (x.tac ? ':' + tacS(x.tac) : '') + (x.form ? ':' + x.form : ''))).join(', ')).slice(-10);
  const last6 = hist.slice(-6), freq = {}; last6.forEach((x, i) => { const k = tacS(x.tac); freq[k] = (freq[k] || 0) + 1 + i * 0.01; });
  const cands = Object.entries(freq).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, w]) => ({ k, w: Math.floor(w), tac: last6.slice().reverse().find(x => tacS(x.tac) === k).tac }));
  const lastB = hist[hist.length - 1];
  out.beniCandidatas = cands.map(c => c.k + ' x' + c.w); out.beniUltimoOnce = lastB ? lastB.form + ' · ' + lastB.xi.map(NM).join(', ') : null;
  // simulación: Beni con su último once (ya jugado) y sus tácticas recientes; La Flota con cada táctica. Semillas propias.
  const formOf = () => ({ mor: 1, fill: .6 }), SEGN = 31, lvOf = k => ({ sl: [...Array(SEGN)].map((_, g) => 'cp' + k + 'q' + g), pr: [...Array(SEGN)].map(() => [0, 7]) });
  const run = (tac0, lin0, btac, N, tag, st) => { const tm = c2.all.map((t, i) => i === 7 ? { ...t, tac: { ...btac, auto: true }, lineup: { form: lastB.form, xi: lastB.xi, bench: lastB.bench } } : i === 0 ? { ...t, tac: { ...(t.tac || {}), ...tac0 }, ...(lin0 ? { lineup: lin0 } : {}) } : t);
    let w = 0, dd = 0, gd = 0, gf = 0, gc = 0;
    for (let k = 0; k < N; k++) { const pre = E.buildPre(cfg, tm, h, a, Sx, 999, st || cst, formOf, 'sim-copa:' + tag + ':' + k, []); pre.side.forEach(sd => { sd.eco = { ...sd.eco, pm: 0, pw: 0, tie: 0, bar: 0, park: 0 }; sd.wage = 0; sd.eco.mant = 0; }); const r = E.resultFromPre(pre, [], lvOf(k)); const x = me === 0 ? r.hg : r.ag, y = me === 0 ? r.ag : r.hg; gf += x; gc += y; gd += x - y; if (x > y) w++; else if (x === y) dd++; }
    return { w: w / N, d: dd / N, gd: gd / N, gf: gf / N, gc: gc / N }; };
  const M = ['ofe', 'equ', 'def'], PR = ['alt', 'med', 'baj'], ES = ['pos', 'mix', 'dir', 'con'], opts = [];
  M.forEach(m => PR.forEach(p => ES.forEach(e => opts.push({ ment: m, press: p, est: e }))));
  const score = (tac0, lin0, N0, tag, st) => { const N = Date.now() - T0 > 480000 ? Math.max(20, N0 >> 3) : N0; let W = 0, D = 0, G = 0, GF = 0, GC = 0, Wt = 0; const per = {};
    for (const c of cands) { const r = run(tac0, lin0, c.tac, N, tag + c.k, st); per[c.k] = Math.round(r.w * 100) + '/' + Math.round(r.d * 100) + ' gd ' + r1(r.gd); W += r.w * c.w; D += r.d * c.w; G += r.gd * c.w; GF += r.gf * c.w; GC += r.gc * c.w; Wt += c.w; }
    return { gana: Math.round(W / Wt * 100), empata: Math.round(D / Wt * 100), pierde: Math.round((1 - (W + D) / Wt) * 100), dif: r1(G / Wt), goles: r1(GF / Wt) + '-' + r1(GC / Wt), per }; };
  if (lastB && cands.length) {
    const ID = nm2 => t0.squad.find(id => NM(id).includes(nm2)), L0 = t0.lineup, c0 = E.makeCtx(t0, Sx, cst, 999);
    const swapHz = { ...L0, xi: L0.xi.map(id => id === ID('Ekitike') ? ID('Hazard') : id), bench: L0.bench.map(id => id === ID('Hazard') ? ID('Ekitike') : id) };
    const x343 = { form: '3-4-3', xi: ['Donnarumma', 'Hato', 'Maldini', 'Pacho', 'Kimmich', 'Güler', 'Vitinha', 'Carreras', 'Yamal', 'Endrick', 'Hazard'].map(ID), bench: ['Vicario', 'Olise', 'Lautaro', 'Doku', 'Ekitike', 'Schweinsteiger', 'Fort'].map(ID) };
    const a3421 = E.autoXI(t0.squad, '3-4-2-1', c0), a343 = E.autoXI(t0.squad, '3-4-3', c0);
    const LS = { 'guardada': null, 'guardada+Hazard EI': swapHz, '3-4-3 a mano': x343, '3-4-3 auto': { form: '3-4-3', xi: a343.xi, bench: a343.bench }, '3-4-2-1 auto': { form: '3-4-2-1', xi: a3421.xi, bench: a3421.bench } };
    const show = l => l.xi.map((id, i) => E.FORMS[l.form][i] + ':' + NM(id) + ' f' + Math.round(c0.cond(id))).join(', ');
    out.onces = { '3-4-3 auto': show(a343), '3-4-2-1 auto': show(a3421), 'guardada+Hazard EI': show(swapHz) };
    out.flotaAhora = oncePara(cst);
    const TACS = [{ ment: 'def', press: 'alt', est: 'con' }, { ment: 'def', press: 'alt', est: 'dir' }, { ment: 'equ', press: 'alt', est: 'con' }, { ment: 'ofe', press: 'alt', est: 'con' }];
    out.sims = [];
    for (const [ln, l] of Object.entries(LS)) for (const tc of (ln === 'guardada' || ln === 'guardada+Hazard EI' || ln === '3-4-3 a mano') ? TACS : TACS.slice(0, 1)) out.sims.push({ once: ln, t: tacS(tc), ...score(tc, l, 500, 'e' + ln, cst) });
    out.sims.sort((x, y) => y.dif - x.dif);
  }
  out.segundos = Math.round((Date.now() - T0) / 1000);
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
