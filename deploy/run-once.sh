#!/bin/bash
# Consulta de solo lectura (15 dic, 2): conexión, órdenes y tácticas alternativas en los partidos de la T2 de t0, t3 y t7 con fuerza, forma, táctica, conexión, órdenes y probabilidad previa. No escribe nada en Firestore.
# El JSON se borra en el siguiente cambio.
P=/var/www/liga/public
rm -f $P/partidos-6c1e2a97.json
timeout 400 docker exec -i liga-bot node - > $P/partidos2-6c1e2a97.json 2>&1 <<'JS'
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
  const docs = [];
  for (const col of ['jornadas', 'copa', 'champions']) (await list(col)).filter(d => /^s2-/.test(d.id) && d.fin && d.m && d.pre).forEach(d => docs.push({ col, ...d }));
  const ordDocs = await list('ordenes'); const ordById = Object.fromEntries(ordDocs.map(o => [o.id, o]));
  const vivos = Object.fromEntries((await list('vivo')).map(v => [v.id, v]));
  const KEY = { jornadas: 'jor', copa: 'cup', champions: 'cl' };
  const WATCH = [0, 3, 7], r1 = x => Math.round(x * 10) / 10, SEGS = Math.floor(92 / E.SEG);
  const tn = i => (teams[i] || {}).name || ('club ' + i);
  const xiStat = sd => { const ids = sd.xi.filter(Boolean); const o = ids.map(id => (sd.p[id] || [0, 0])[0]), c = ids.map(id => (sd.p[id] || [0, 0])[1]); return { media: r1(o.reduce((a, b) => a + b, 0) / ids.length), forma: Math.round(c.reduce((a, b) => a + b, 0) / ids.length), bajos80: c.filter(x => x < 80).length, efectiva: r1(ids.reduce((a, id) => a + sd.p[id][0] * (.7 + .3 * sd.p[id][1] / 100), 0) / ids.length) }; };
  const out = [];
  for (const d of docs.sort((a, b) => (+a.at || 0) - (+b.at || 0))) {
    d.m.forEach((m, k) => {
      if (!WATCH.includes(m.h) && !WATCH.includes(m.a)) return;
      const pre = d.pre.find(p => p.h === m.h && p.a === m.a); if (!pre) return;
      // probabilidad previa: 300 simulaciones del mismo partido sin conexión ni órdenes
      let w = 0, e = 0, l = 0; const N = 1;
      for (let i = 0; i < N; i++) { const r = E.resultFromPre({ ...pre, seed: pre.seed + ':mc' + i }, []); if (r.hg > r.ag) w++; else if (r.hg === r.ag) e++; else l++; }
      const v = vivos[d.col + '_' + d.id] || {}, pr = { ...(d.pr || {}), ...(v.pr || {}) };
      const pres = [m.h, m.a].map(i => Object.keys(pr).filter(g => +g < SEGS && (pr[g] || []).includes(i)).length);
      const nOrd = [m.h, m.a].map(i => { const kk = KEY[d.col] === 'jor' ? 's2-m' + d.md + '-t' + i : KEY[d.col] + '-s2-r' + d.round + '-t' + i; const o = ordById[kk]; return o ? (o.list || []).map(x => x.m + "'" + x.k + (x.tac ? ':' + x.tac.ment + '/' + x.tac.press + '/' + x.tac.est : '') + (x.form ? ':' + x.form : '')).join(' ') : ''; });
      const pkn = [0, 1].map(sd => Object.keys(v).filter(f => f.startsWith('pk_')).length);
      // otras tácticas para el equipo vigilado (mismo once): ¿cuánto habría ganado?
      const alt = {};
      for (const sd of [0, 1]) { const ti = sd === 0 ? m.h : m.a; if (![3, 7, 0].includes(ti)) continue;
        for (const [nmT, tac] of [['real', null], ['def/med/dir', { ment: 'def', press: 'med', est: 'dir' }], ['equ/med/dir', { ment: 'equ', press: 'med', est: 'dir' }], ['ofe/baj/pos', { ment: 'ofe', press: 'baj', est: 'pos' }], ['equ/alt/con', { ment: 'equ', press: 'alt', est: 'con' }]]) {
          let ww = 0, ee = 0; const NN = 200;
          for (let i = 0; i < NN; i++) { const p2 = JSON.parse(JSON.stringify(pre)); p2.seed = pre.seed + ':alt' + i; if (tac) p2.side[sd].tac = { ...p2.side[sd].tac, ...tac }; const r = E.resultFromPre(p2, []); const gf = sd === 0 ? r.hg : r.ag, gc = sd === 0 ? r.ag : r.hg; if (gf > gc) ww++; else if (gf === gc) ee++; }
          alt[tn(ti) + ' ' + nmT] = Math.round(ww / NN * 100) + '/' + Math.round(ee / NN * 100); } }
      const ev = (m.ev || []);
      const goles = ev.filter(x => x.t === 'gol').map(x => x.m + "'" + (x.s === 0 ? 'L' : 'V') + (x.k === 'pen' ? '(p)' : ''));
      const rojas = ev.filter(x => x.t === 'roja').map(x => x.m + "'" + (x.s === 0 ? 'L' : 'V'));
      const les = ev.filter(x => x.t === 'les').map(x => x.m + "'" + (x.s === 0 ? 'L' : 'V'));
      const tacs = ev.filter(x => x.t === 'tac' || x.t === 'cam' || x.t === 'swap').map(x => x.m + "'" + (x.s === 0 ? 'L' : 'V') + x.t);
      const pens = d.pens && d.pens[k] ? d.pens[k] : null;
      out.push({ comp: d.col + ' ' + d.id, fecha: new Date(+d.at).toISOString().slice(5, 16), local: tn(m.h) + (teams[m.h] && teams[m.h].owner ? '*' : ''), visit: tn(m.a) + (teams[m.a] && teams[m.a].owner ? '*' : ''), res: m.hg + '-' + m.ag + (pens ? ' pen ' + pens.join('-') : ''),
        
        conectado: pres.map(x => Math.round(x / SEGS * 100) + '%'), ordenes: nOrd, pkPicks: pkn[0], alt });
    });
  }
  console.log(JSON.stringify(out));
})().catch(e => console.log('error', e.stack));
JS
