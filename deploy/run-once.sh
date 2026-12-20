#!/bin/bash
# Consulta de solo lectura (20 dic, 2): laterales derechos jóvenes con techo alto para La Flota. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 400 docker exec -i liga-bot node - > $P/ld-3a7c55e9.json 2>&1 <<'JS'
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
  const owner = {}; teams.forEach((t, i) => (t.squad || []).forEach(id => { owner[id] = i; }));
  const sub = await list('subastas'), inAuc = {}; sub.filter(a => a.status === 'open' && +a.ends > now).forEach(a => { const tb = (a.bids || []).reduce((b, x) => !b || x.amt > b.amt ? x : b, null); inAuc[a.pid] = { precio: +(tb ? tb.amt : a.min), pujas: (a.bids || []).length, fin: new Date(+a.ends).toISOString() }; });
  const ids = new Set([...(E.REAL || []).map(p => p.id), ...Object.keys(owner)]);
  const res = [];
  for (const id of ids) { const p = E.player(id); if (!p) continue; const a = E.age(p, Sx); if (a > 23) continue;
    const fit = E.fitP(p, 'LD'); if (fit < .9) continue;
    const t = owner[id] != null ? teams[owner[id]] : null, xp = t ? ((t.xp || {})[id] || 0) : 0, o = E.ovr(id, Sx, xp), techo = E.ceilOvr(id, Sx);
    if (techo < 88) continue;
    const cap = E.xpCap(p), falta = Math.max(0, cap - xp);
    const v = E.pval(id, Sx, xp) * PIDX;
    const de = inAuc[id] ? 'subasta' : t == null ? 'libre' : owner[id] === 0 ? 'TUYO' : (t.owner ? nm(owner[id]) + ' (amigo: oferta)' : nm(owner[id]) + ' (IA ×1,35)');
    const precio = inAuc[id] ? inAuc[id].precio : t == null || owner[id] === 0 ? r1(v) : r1(t.owner ? v : v * 1.35);
    // exp al día aprox.: entreno Defensa (16-30, media 23) × edad × 1,5 (defensa) × 1,3 (ciudad deportiva nivel 2) + 1 partido de liga entero (10 × edad)
    const am = E.xpAgeMul(a), dia = Math.round(23 * am * 1.5 * 1.3 + 10 * am);
    // media dentro de 7 y 14 días con ese ritmo (y la edad de la temporada actual)
    const en = d => E.ovr(id, Sx, xp + dia * d);
    res.push({ n: p.name, pos: [p.pos, ...(p.alt || [])].join('/'), encajeLD: fit, edad: a, o, techo, base: p.base, exp: xp, falta, dia, en7: en(7), en14: en(14), en21: en(21), de, precio: r1(precio), sueldo: r1(E.wage(v / PIDX) * 1000) / 1000, esp: /^(her|ley)-/.test(id) ? id.slice(0, 3) : '' });
  }
  res.sort((x, y) => y.techo - x.techo || y.o - x.o); out.ld = res.slice(0, 40);
  const kim = t0.squad.find(id => /Kimmich/.test(NM(id))); out.kimmich = kim ? { o: E.ovr(kim, Sx, (t0.xp || {})[kim] || 0), o_T3: E.ovr(kim, Sx + 1, (t0.xp || {})[kim] || 0) } : null;
  out.caja = null; out.plantilla = t0.squad.length; out.pidx = PIDX;
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
