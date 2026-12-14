#!/bin/bash
# Consulta de solo lectura (15 dic): cómo mejorar t0 (mercado, IA, especiales y quién sobra). No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
timeout 300 docker exec -i liga-bot node - > $P/mejora-t0-4b7e19d3.json 2>&1 <<'JS'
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
  const jor = (await list('jornadas')).filter(d => d.fin && d.m), cur = jor.filter(d => +d.season === Sx);
  const auc = await list('subastas');
  const t0 = teams[0], X = (t, id) => (t.xp || {})[id] || 0, nm = id => (E.player(id) || {}).name || id;
  const nextMd = (cur.length ? Math.max(...cur.map(d => d.md)) : 0) + 1, st0 = {};
  const bestOf = sq => { const c = E.makeCtx({ ...t0, squad: sq }, Sx, st0, nextMd); let b = null; for (const fm of Object.keys(E.FORMS)) { const l = E.autoXI(sq, fm, c), st = E.lineStrength(l, c), v = st.A + st.M + st.D; if (!b || v > b.v) b = { v, st, fm, l }; } return b; };
  const b0 = bestOf(t0.squad);
  const gain = id => { const b = bestOf([...t0.squad, id]); return { tot: r1(b.v - b0.v), G: r1(b.st.G - b0.st.G) }; };
  const row = (id, t) => { const p = E.player(id); return { n: p.name, pos: p.pos + ((p.alt || []).length ? '/' + p.alt.join('/') : ''), edad: E.age(p, Sx), o: E.ovr(id, Sx, t ? X(t, id) : 0), esp: p.esp || '' }; };
  const out = { now: new Date().toISOString(), pidx: PIDX, proxJornada: nextMd };
  out.mejorOnce = { total: r1(b0.v), A: r1(b0.st.A), M: r1(b0.st.M), D: r1(b0.st.D), G: r1(b0.st.G), form: b0.fm, xi: b0.l.xi.map((id, i) => E.FORMS[b0.fm][i] + ':' + nm(id) + ' ' + E.ovr(id, Sx, X(t0, id))) };
  out.caja = r1(E.finances(0, t0, jor, n).cash); out.tokensMotor = E.tokens(0, t0, jor, n); out.tokLog = (t0.tok || []).slice(-6).map(x => [new Date(+x.d).toISOString().slice(5, 16), x.n, x.why]);
  out.items = t0.items; out.plantilla = t0.squad.length; out.baul = (t0.baul || []).map(x => nm(x.pid));
  const owned = new Set(teams.flatMap(t => [...(t.squad || []), ...(t.baul || []).map(x => x.pid)]));
  const open = auc.filter(a => a.status === 'open' && +a.ends > Date.now()), busy = new Set(open.map(a => a.pid));
  out.subastas = open.map(a => { const tb = (a.bids || []).reduce((b, x) => (!b || x.amt > b.amt ? x : b), null); return { ...row(a.pid), tipo: a.kind || '', min: a.min, top: tb ? tb.amt + ' ' + tb.team : null, fin: new Date(+a.ends).toISOString().slice(5, 16), sube: gain(a.pid) }; }).filter(x => x.sube.tot > 0.1 || x.sube.G > 0.5 || x.esp).sort((a, b) => b.sube.tot - a.sube.tot);
  out.libres = E.freeAgents(owned).filter(id => !busy.has(id) && E.ovr(id, Sx, 0) >= 80).map(id => ({ ...row(id), precio: r1(E.pval(id, Sx, 0) * PIDX), sube: gain(id) })).filter(x => x.sube.tot > 0.1 || x.sube.G > 0.5).sort((a, b) => b.sube.tot - a.sube.tot).slice(0, 10);
  const ai = []; teams.forEach(t => { if (t.owner || (t.squad || []).length <= 17) return; t.squad.forEach(id => { const p = E.player(id); if (p.esp) return; if (E.ovr(id, Sx, X(t, id)) < 85) return; ai.push({ id, ...row(id, t), precio: r1(E.pval(id, Sx, X(t, id)) * PIDX * 1.35), de: t.name }); }); });
  out.compraIA = ai.map(x => ({ ...x, sube: gain(x.id) })).filter(x => x.sube.tot > 0.3 || x.sube.G > 0.5).sort((a, b) => b.sube.tot - a.sube.tot).slice(0, 12).map(({ id, ...x }) => x);
  const espFree = k => E.ESP[k].filter(id => !owned.has(id) && !busy.has(id));
  const her = espFree('her').map(id => gain(id).tot), ley = espFree('ley').map(id => gain(id).tot), avg = a => a.length ? r1(a.reduce((x, y) => x + y, 0) / a.length * 100) / 100 : 0;
  out.icono = { heroesLibres: her.length, mediaHeroe: avg(her), leyendasLibres: ley.length, mediaLeyenda: avg(ley), top: [...espFree('her'), ...espFree('ley')].map(id => ({ n: nm(id), k: E.espOf(id), sube: gain(id) })).sort((a, b) => b.sube.tot - a.sube.tot).slice(0, 6), misHeroes: t0.squad.filter(id => E.espOf(id) === 'her').length, misLeyendas: t0.squad.filter(id => E.espOf(id) === 'ley').length };
  out.sobran = t0.squad.filter(id => !E.player(id).esp).map(id => ({ n: nm(id), pos: E.player(id).pos, o: E.ovr(id, Sx, X(t0, id)), edad: E.age(E.player(id), Sx), resta: r1(b0.v - bestOf(t0.squad.filter(z => z !== id)).v), venta85: r1(E.pval(id, Sx, X(t0, id)) * PIDX * .85), liberar65: r1(E.pval(id, Sx, X(t0, id)) * PIDX * .65) })).sort((a, b) => a.resta - b.resta || b.venta85 - a.venta85);
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
