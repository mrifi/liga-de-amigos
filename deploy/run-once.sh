#!/bin/bash
# Consulta de solo lectura (20 dic): mercado para La Flota: a quién fichar y a quién vender (mejora del once). No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 400 docker exec -i liga-bot node - > $P/mercado-6d2f9a31.json 2>&1 <<'JS'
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
  const t0 = teams[0], PIDX = (cfg.pidx && cfg.pidx.v) || 1, NM = id => (E.player(id) || {}).name || id;
  const full = { ...E.makeCtx(t0, Sx, {}, 1) }; // forma al 100 %: calidad, no cansancio
  const ctxFor = xpMap => { const c = E.makeCtx({ ...t0, xp: xpMap }, Sx, {}, 1); return c; };
  const score = (sq, xpMap) => { const c = ctxFor(xpMap); let best = null; for (const f of ['4-2-3-1 (MC)']) { const l = E.autoXI(sq, f, c); const s = l.xi.reduce((acc, id, i) => acc + (id ? c.eff(id, E.FORMS[f][i]) : 0), 0); const bench = l.bench.reduce((acc, id) => acc + c.ovr(id), 0); if (!best || s > best.s) best = { s, bench, l }; } return best; };
  const base0 = score(t0.squad, t0.xp || {});
  out.pidx = PIDX; out.caja = null; out.plantilla = t0.squad.length;
  out.once = base0.l.xi.map((id, i) => E.FORMS[base0.l.form][i] + ':' + NM(id) + ' ' + E.ovr(id, Sx, (t0.xp || {})[id] || 0));
  out.xiScore = r1(base0.s);
  const esp = id => /^(her|ley)-/.test(id);
  const inXI = new Set(base0.l.xi), inB = new Set(base0.l.bench);
  out.plant = t0.squad.map(id => { const p = E.player(id), o = E.ovr(id, Sx, (t0.xp || {})[id] || 0), v = r1(E.pval(id, Sx, (t0.xp || {})[id] || 0) * PIDX);
    const without = score(t0.squad.filter(x => x !== id), t0.xp || {});
    return { n: p.name, pos: [p.pos, ...(p.alt || [])].join('/'), edad: E.age(p, Sx), o, techo: E.ceilOvr(id, Sx), v, sueldo: r1(E.wage(v / PIDX) * 1000) / 1000, rol: inXI.has(id) ? 'XI' : inB.has(id) ? 'banco' : 'reserva', esp: esp(id) ? id.slice(0, 3) : '', pierdeXI: r1(base0.s - without.s), pierdeBanco: r1(base0.bench - without.bench), venta85: esp(id) ? null : r1(v * .85), liberar65: esp(id) ? null : r1(v * .65) }; }).sort((a, b) => b.pierdeXI - a.pierdeXI || b.o - a.o);
  // candidatos: libres, subastas abiertas y jugadores de otros equipos (IA ×1,35; humanos: oferta)
  const owned = new Set(teams.flatMap(t => t.squad || [])), cand = [];
  E.freeAgents(owned).forEach(id => cand.push({ id, de: 'libre', precio: r1(E.pval(id, Sx, 0) * PIDX) }));
  const sub = await list('subastas'); out.subN = 0;
  sub.filter(a => a.status === 'open' && +a.ends > now).forEach(a => { out.subN++; const tb = (a.bids || []).reduce((b, x) => !b || x.amt > b.amt ? x : b, null); cand.push({ id: a.pid, de: 'subasta (' + (a.seller != null && teams[+a.seller] ? nm(+a.seller) : 'libre') + ')', precio: +(tb ? tb.amt : a.min), pujas: (a.bids || []).length, fin: new Date(+a.ends).toISOString() }); });
  teams.forEach((t, i) => { if (i === 0 || !t || !t.squad) return; t.squad.forEach(id => { const v = E.pval(id, Sx, (t.xp || {})[id] || 0) * PIDX; cand.push({ id, de: nm(i) + (t.owner ? ' (amigo: oferta)' : ' (IA ×1,35)'), precio: r1(t.owner ? v : v * 1.35), xp: (t.xp || {})[id] || 0, own: i }); }); });
  const nEsp = { her: t0.squad.filter(x => /^her-/.test(x)).length, ley: t0.squad.filter(x => /^ley-/.test(x)).length }; out.especiales = nEsp;
  const res = [];
  for (const c of cand) { if (t0.squad.includes(c.id)) continue; const p = E.player(c.id); if (!p) continue; const o = E.ovr(c.id, Sx, c.xp || 0); if (o < 85) continue;
    const xp2 = { ...(t0.xp || {}), [c.id]: c.xp || 0 }; const sc = score([...t0.squad, c.id], xp2); const g = sc.s - base0.s; if (g < .5) continue;
    res.push({ n: p.name, pos: [p.pos, ...(p.alt || [])].join('/'), edad: E.age(p, Sx), o, techo: E.ceilOvr(c.id, Sx), de: c.de, precio: c.precio, sueldo: r1(E.wage(c.precio / PIDX / (/IA/.test(c.de) ? 1.35 : 1)) * 1000) / 1000, subeXI: r1(g), porM: r1(g / Math.max(1, c.precio) * 100) / 100, saca: base0.l.xi.filter(id => !sc.l.xi.includes(id)).map(NM).join(','), esp: /^(her|ley)-/.test(c.id) ? c.id.slice(0, 3) : '', pujas: c.pujas, fin: c.fin }); }
  res.sort((a, b) => b.subeXI - a.subeXI); out.fichar = res.slice(0, 40);
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
