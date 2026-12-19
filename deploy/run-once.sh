#!/bin/bash
# Consulta de solo lectura (19 dic): J9 La Flota contra Real Olivo, tácticas simuladas, y resultados de J7-J8. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 400 docker exec -i liga-bot node - > $P/olivo-4b8e21d7.json 2>&1 <<'JS'
const fs = require('fs'), vm = require('vm'), s = JSON.parse(fs.readFileSync('/data/state.json', 'utf8'));
const key = fs.readFileSync('./game/firebase-config.js', 'utf8').match(/apiKey:\s*['"]([^'"]+)/)[1];
const ctx = { console, Math, Date, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync('./game/' + f, 'utf8'), ctx, { filename: f });
const E = ctx.ENG;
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
  const cupL = await list('copa'), clL = await list('champions'), sorL = await list('sorteos');
  const docsC = { copa: Object.fromEntries(cupL.map(d => [d.id, { ...d, at: +d.at }])), champions: Object.fromEntries(clL.map(d => [d.id, { ...d, at: +d.at }])) };
  const sorteos = Object.fromEntries(sorL.map(d => [d.id, d]));
  const now = Date.now(), fin = d => d && d.m && now >= d.at + LIVE;
  // experiencia total (guardada + partidos), igual que la app
  const mxp = E.matchXp([...jor, ...Object.values(docsC.copa), ...Object.values(docsC.champions)].filter(fin));
  teams.forEach(t => { const x = { ...(t.xp || {}) }; for (const id of t.squad || []) if (mxp[id]) x[id] = (x[id] || 0) + mxp[id]; t.xp = x; });
  const kickAt = md => (cfg.forcedAt && cfg.forcedAt[md]) != null ? +cfg.forcedAt[md] : cfg.firstKick + (md - 1) * DAY;
  const CUP_OFF = cfg.cupOff != null ? +cfg.cupOff : -7 * 3600000;
  const prevS = jor.filter(d => d.season === Sx - 1), prevRank = prevS.length ? E.table(8, prevS).map(r => r.t) : [];
  const out = { now: new Date(now).toISOString() };
  // partidos de hoy y mañana de t0 (liga y copas)
  const fx = E.fixtures(n, cfg.seed + ':' + Sx), cur = jor.filter(d => d.season === Sx);
  const nm = i => (teams[i] || {}).name || ('club ' + i);
  out.liga = []; for (let md = 1; md <= T; md++) { const at = kickAt(md); if (at < now - 3 * 3600000 || at > now + 2 * DAY) continue; const p = fx[md - 1].find(([h, a]) => h === 0 || a === 0); if (p) out.liga.push({ md, at: new Date(at).toISOString(), h: nm(p[0]), a: nm(p[1]), hi: p[0], ai: p[1] }); }
  try {
    const c2 = E.comp2({ cfg, S: Sx, n, T, teams: teams.slice(0, n), prevRank, docs: docsC, sorteos, rev: d => !!(d && d.m && d.m[0] && now >= d.at + LIVE), dayAt: d => cfg.firstKick + (d - 1) * DAY + CUP_OFF, kicks: [...Array(T)].map((_, i) => kickAt(i + 1)) });
    out.copas = c2.rounds.filter(R => R.at > now - 3 * 3600000 && R.at < now + 2 * DAY).map(R => ({ comp: R.cname, name: R.name, at: new Date(R.at).toISOString(), pairs: (R.pairs || []).filter(p => p && (p[0] === 0 || p[1] === 0)).map(p => p.map(i => (c2.teamOf(i) || {}).name || i)) })).filter(x => x.pairs.length);
  } catch (e) { out.copasErr = String(e.stack).slice(0, 300); }
  // equipos: once, táctica, forma
  const prev = cur.filter(d => fin(d)), md7 = out.liga.length ? out.liga[0].md : null;
  const state = E.deriveState(cur.filter(d => d.md < (md7 || 99)), E.adjOf(teams), []), formOf = E.formHelper(n, cur.filter(d => d.md < (md7 || 99)));
  const desc = i => { const t = teams[i], c = E.makeCtx(t, Sx, state, md7 || 1), l = t.lineup || {}; const st = E.lineStrength({ form: l.form, xi: l.xi || [] }, c);
    return { nombre: t.name, form: l.form, tac: t.tac, fuerza: { A: r1(st.A), M: r1(st.M), D: r1(st.D), G: r1(st.G) }, xi: (l.xi || []).map((id, k) => (E.FORMS[l.form] || [])[k] + ':' + (E.player(id) || {}).name + ' ' + E.ovr(id, Sx, t.xp[id] || 0) + ' f' + Math.round(c.cond ? c.cond(id) : 0)), banco: (l.bench || []).map(id => (E.player(id) || {}).name + ' ' + E.ovr(id, Sx, t.xp[id] || 0)) }; };
  const L = out.liga[0], opp = L ? (L.hi === 0 ? L.ai : L.hi) : null;
  out.t0 = desc(0); if (opp != null) out.rival = desc(opp);
  out.ultimos = cur.filter(d => fin(d) && d.md >= 6).sort((a, b) => a.md - b.md).map(d => { const k = d.m.findIndex(m => m.h === 0 || m.a === 0), m = d.m[k]; return 'J' + d.md + ' ' + nm(m.h) + ' ' + m.hg + '-' + m.ag + ' ' + nm(m.a) + (d.pens && d.pens[k] ? ' pen ' + JSON.stringify(d.pens[k]) : ''); });
  out.tabla = E.table(n, cur.filter(fin)).slice(0, 6).map(r => nm(r.t) + ' ' + r.pts);
  if (md7 && L) {
    const { hi, ai } = L, me = hi === 0 ? 0 : 1, t0 = teams[0];
    const pre0 = E.buildPre(cfg, teams, hi, ai, Sx, md7, state, formOf, 'olivo:x', jor); out.tacRivalPrevista = pre0.side[1 - me].tac; out.onceReal = pre0.side[me].xi.map((id, i) => E.FORMS[pre0.side[me].form][i] + ':' + (E.player(id) || {}).name + ' ' + pre0.side[me].p[id][1] + '%');
    const TS = [['ofe/alt/pos (la tuya)', null], ['ofe/baj/pos', { ment: 'ofe', press: 'baj', est: 'pos' }], ['ofe/med/pos', { ment: 'ofe', press: 'med', est: 'pos' }], ['equ/med/pos', { ment: 'equ', press: 'med', est: 'pos' }], ['equ/baj/pos', { ment: 'equ', press: 'baj', est: 'pos' }], ['ofe/med/dir', { ment: 'ofe', press: 'med', est: 'dir' }], ['def/med/con', { ment: 'def', press: 'med', est: 'con' }], ['equ/med/mix', { ment: 'equ', press: 'med', est: 'mix' }]];
    const N = 1200, SEGN = 31; out.sim = [];
    for (const [tn, tt] of TS) for (const con of [false, true]) {
      const tm = teams.map((t, i) => i === 0 && tt ? { ...t, tac: { ...(t.tac || {}), ...tt } } : t);
      let w = 0, d = 0, gf = 0, gc = 0;
      for (let k = 0; k < N; k++) { const pre = E.buildPre(cfg, tm, hi, ai, Sx, md7, state, formOf, 'olivo:' + k, jor); pre.ct = 1;
        const lv = { sl: [...Array(SEGN)].map((_, g) => k + 'y' + g), pr: [...Array(SEGN)].map(() => con ? [0] : []) };
        const r = E.resultFromPre(pre, [], lv); const a = me === 0 ? r.hg : r.ag, b = me === 0 ? r.ag : r.hg; gf += a; gc += b; if (a > b) w++; else if (a === b) d++; }
      const W = w / N * 100, D = d / N * 100;
      out.sim.push({ t: tn, conectado: con, gana: Math.round(W), empata: Math.round(D), pierde: Math.round(100 - W - D), goles: r1(gf / N) + '-' + r1(gc / N), puntos: Math.round(3 * (W + D / 2)) / 100 });
    }
  }
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
