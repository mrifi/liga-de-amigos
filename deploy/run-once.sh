#!/bin/bash
# Consulta de solo lectura (17 dic, 4): J7 contra Beni con Gullit en el once (onces posibles de Samir) y 3 cambios de La Flota. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 400 docker exec -i liga-bot node - > $P/beni4-91c3e7a2.json 2>&1 <<'JS'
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
  out.t0 = desc(0); out.t7 = desc(7);
  const NM = id => (E.player(id) || {}).name || id;
  // cómo dirige Samir: órdenes con nombres y presencia (tramos de 3 min con el míster conectado)
  const ord = await list('ordenes');
  out.beniOrdenes = ord.filter(o => /-t7$/.test(o.id) && /s2/.test(o.id)).map(o => o.id + ': ' + (o.list || []).map(x => x.m + "' " + (x.k === 'sub' ? NM(x.out) + '>' + NM(x.in) : x.k + (x.tac ? ':' + x.tac.ment + '/' + x.tac.press + '/' + x.tac.est : '') + (x.form ? ':' + x.form : ''))).join(', '));
  const vivo = await list('vivo'), vOf = id => vivo.filter(v => v.id.endsWith('_' + id)).reduce((a, v) => ({ ...a, ...(v.pr || {}) }), {});
  out.beniPartidos = [...cur.map(d => ({ ...d, id: 's2-m' + d.md })), ...cupL, ...clL].filter(d => d.pre && (+d.season === Sx || /s2/.test(d.id))).flatMap(d => (d.pre || []).map((p, k) => [p, k]).filter(([p]) => p.h === 7 || p.a === 7).map(([p, k]) => { const s = p.h === 7 ? 0 : 1, prm = { ...(d.pr || {}), ...vOf(d.id) }, gs = Object.keys(prm).map(Number).sort((a, b) => a - b), on = gs.filter(g => (prm[g] || []).includes(7)), m = (d.m || [])[k];
    return (d.md ? 'J' + d.md : d.id) + ' vs ' + nm(s ? p.h : p.a) + ' | ' + JSON.stringify(p.side[s].tac) + ' ' + p.side[s].form + ' | conectado ' + on.length + '/' + gs.length + ' tramos, desde ' + (on.length ? on[0] * 3 : '-') + "' | " + (m ? (s ? m.ag + '-' + m.hg : m.hg + '-' + m.ag) : '?'); }));
  const L = out.liga[0];
  if (md7 && L && (L.hi === 7 || L.ai === 7)) {
    const { hi, ai } = L, me = hi === 0 ? 0 : 1, bs = 1 - me, t0 = teams[0], t7 = teams[7], c7 = E.makeCtx(t7, Sx, state, md7);
    const DMC = { ment: 'def', press: 'med', est: 'con' };
    const GU = t7.squad.find(id => /Gullit/.test(NM(id))), withG = (lin, outName) => { const xi = lin.xi.slice(), i = xi.findIndex(id => NM(id) === outName); if (i >= 0 && GU && !xi.includes(GU)) xi[i] = GU; return { form: lin.form, xi, bench: [...lin.bench.filter(id => id !== GU), ...(i >= 0 ? [lin.xi[i]] : [])].slice(0, 7) }; };
    out.gullit = GU ? { id: GU, media: E.ovr(GU, Sx, t7.xp[GU] || 0), forma: Math.round(c7.cond(GU)), enOnceGuardado: (t7.lineup.xi || []).includes(GU), enBanco: (t7.lineup.bench || []).includes(GU) } : null;
    const a4231 = E.autoXI(t7.squad, '4-2-3-1 (MC)', c7), a433 = E.autoXI(t7.squad, '4-3-3 ofensivo', c7);
    out.autoTieneGullit = { '4-2-3-1 (MC)': a4231.xi.includes(GU), '4-3-3 ofensivo': a433.xi.includes(GU) };
    const OFE = { ...t7.tac, ment: 'ofe', press: 'alt', est: 'pos' };
    const BEN = { 'guardado ahora': { tac: t7.tac, lin: t7.lineup }, 'equ/med/con 4-2-3-1 + Gullit por Nico Paz': { tac: t7.tac, lin: withG(t7.lineup, 'Nico Paz') }, 'ofe/alt/pos 4-3-3 + Gullit por Nico Paz': { tac: OFE, lin: withG(a433, 'Nico Paz') }, 'ofe/alt/pos 4-3-3 mejor once auto': { tac: OFE, lin: a433 } };
    // cambio más rentable en ese minuto: el que más sube (o menos baja) el rendimiento del puesto, con el cansancio del motor
    const plan = (sd, mins, press) => { const on = sd.xi.map((id, i) => id && { id, pos: E.FORMS[sd.form][i], from: 0 }).filter(Boolean), bench = sd.bench.filter(id => sd.p[id]), k = press === 'alt' ? .16 : .12, o = [];
      const ef = (id, pos, c) => sd.p[id][0] * E.fitP(E.player(id), pos) * (.7 + .3 * c / 100);
      for (const m of mins) { let best = null;
        for (const x of on) { if (x.pos === 'POR') continue; const cx = Math.max(20, sd.p[x.id][1] - (m - x.from) * k), vx = ef(x.id, x.pos, cx);
          for (const b of bench) { if (E.player(b).pos === 'POR') continue; const g = ef(b, x.pos, sd.p[b][1]) - vx; if (!best || g > best.g) best = { x, b, g }; } }
        if (!best) break; o.push({ m, out: best.x.id, in: best.b, g: Math.round(best.g * 10) / 10 }); bench.splice(bench.indexOf(best.b), 1); on.splice(on.indexOf(best.x), 1, { id: best.b, pos: best.x.pos, from: m }); }
      return o; };
    const RIF = [['sin cambios, conectado', [], true], ["cambios 15'-30'-45'", [15, 30, 45], true]];
    const N = 1500, SEGN = 31; out.sim3 = []; out.planes = {}; out.onces = {};
    for (const [bn, bv] of Object.entries(BEN)) for (const [rn, rm, con] of RIF) {
      const tm = teams.map((t, i) => i === 0 ? { ...t, tac: { ...(t.tac || {}), ...DMC } } : i === 7 ? { ...t, tac: bv.tac, lineup: { form: bv.lin.form, xi: bv.lin.xi, bench: bv.lin.bench } } : t);
      let w = 0, d = 0, gf = 0, gc = 0, okO = 0, totO = 0;
      for (let k = 0; k < N; k++) {
        const pre = E.buildPre(cfg, tm, hi, ai, Sx, md7, state, formOf, 'beni3:' + k, jor); pre.ct = 1;
        const pB = plan(pre.side[bs], [64, 64, 67, 70], pre.side[bs].tac.press), pR = plan(pre.side[me], rm, 'med');
        if (k === 0) { out.planes[bn] = pB.map(o => o.m + "' " + NM(o.out) + ' > ' + NM(o.in)); if (rm.length) out.planes['Rifi ' + rn] = pR.map(o => o.m + "' " + NM(o.out) + ' > ' + NM(o.in) + ' (' + o.g + ')');
          out.onces[bn] = pre.side[bs].xi.map((id, i) => E.FORMS[pre.side[bs].form][i] + ':' + NM(id)); out.onces.Rifi = pre.side[me].xi.map((id, i) => E.FORMS[pre.side[me].form][i] + ':' + NM(id) + ' ' + pre.side[me].p[id][1] + '%'); }
        const orders = [...pB.map((o, j) => ({ m: o.m, t: j, s: bs, k: 'sub', out: o.out, in: o.in })), ...pR.map((o, j) => ({ m: o.m, t: 10 + j, s: me, k: 'sub', out: o.out, in: o.in }))];
        const lv = { sl: [...Array(SEGN)].map((_, g) => k + 'x' + g), pr: [...Array(SEGN)].map(() => con ? [7, 0] : [7]) };
        const r = E.resultFromPre(pre, orders, lv); const a = me === 0 ? r.hg : r.ag, b = me === 0 ? r.ag : r.hg; gf += a; gc += b; if (a > b) w++; else if (a === b) d++;
        totO += pR.length; okO += (r.ev || []).filter(e => e.t === 'cam' && e.s === me && pR.some(o => o.in === e.p && o.m === e.m)).length;
      }
      const W = w / N * 100, D = d / N * 100;
      out.sim3.push({ beni: bn, rifi: rn, gana: Math.round(W), empata: Math.round(D), pierde: Math.round(100 - W - D), goles: r1(gf / N) + '-' + r1(gc / N), puntos: Math.round(3 * (W + D / 2)) / 100, cambiosHechos: totO ? Math.round(okO / totO * 100) + '%' : '-' });
    }
  }
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
