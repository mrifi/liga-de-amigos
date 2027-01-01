/* Motor del juego: lógica pura, sin DOM. Todo es determinista a partir de semillas. */
(function (G) {
  'use strict';
  const SEG = 3, HOME_P = .03, PRES_P = .08, PRES_P2 = .12, PRES_R = .06, ORD_R = .06, ORD_MIN = 15, CANT_R = .06, CANT_MIN = 10, DAY = 86400000, PLAY_MS = 8 * 60000, HT_MS = 40000, MATCH_MS = PLAY_MS + HT_MS, PK_INTRO = 5000, PK_MS = 11000, PK_CHOOSE = 8000, PK_LIVE = 14, PEN_MS = PK_INTRO + PK_LIVE * PK_MS, LIVE_MS = MATCH_MS + PEN_MS, BASE_YEAR = 2026, START_CASH = 40, TICKET = 45;
  const PRIZE = { w: 1.0, d: 0.45, l: 0.15 };
  // desde la T2 (10 dic 2026, sí de Rifi): victoria 2, derrota 0,4, TV 1,25, entradas ×1,5 (TIX_X 9) y patrocinios ×1,5
  const PRIZE2 = { w: 2.0, d: 0.45, l: 0.4 }, TV = .75, TV2 = 1.25, TIX_X2 = 9, SPON_X2 = 1.5;
  // el club empieza en un campo municipal y crece con su afición (estilo Top Eleven)
  const STADIUM = [
    { n: 'Campo municipal', d: 'Grada de tubo en un lateral y vallas de obra.', cap: 1500, cost: 0, h: 0, fair: 12 },
    { n: 'Estadio de barrio', d: 'Dos gradas cubiertas y marcador manual.', cap: 4000, cost: 3, h: 12, fair: 16 },
    { n: 'Estadio regional', d: 'Cuatro gradas, focos y palco pequeño.', cap: 9000, cost: 8, h: 24, fair: 22 },
    { n: 'Estadio de Segunda', d: 'Gradas de hormigón, videomarcador y zona VIP.', cap: 18000, cost: 16, h: 36, fair: 30 },
    { n: 'Estadio de Primera', d: 'Doble anillo cubierto y palcos.', cap: 35000, cost: 30, h: 48, fair: 42 },
    { n: 'Gran estadio', d: 'Un coliseo moderno de tres anillos.', cap: 65000, cost: 55, h: 72, fair: 58 }];
  const stLvl = (team, now) => { let l = clamp(team.stadium || 0, 0, 5); const b = team.build; if (b && b.k === 'stadium' && (now || Date.now()) < b.done) l = Math.min(l, b.lvl - 1); return l; };
  const POS = ['POR', 'DFC', 'LD', 'LI', 'MCD', 'MC', 'MCO', 'ED', 'EI', 'DC'];
  const LINE = { POR: 'G', DFC: 'D', LD: 'D', LI: 'D', MCD: 'M', MC: 'M', MCO: 'M', ED: 'A', EI: 'A', DC: 'A' };
  const FORMS = {
    '4-3-3': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'MC', 'MC', 'ED', 'DC', 'EI'],
    '4-4-2': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'ED', 'MC', 'MC', 'EI', 'DC', 'DC'],
    '4-2-3-1': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'MCD', 'ED', 'MCO', 'EI', 'DC'],
    '4-2-3-1 (MC)': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MC', 'MC', 'ED', 'MCO', 'EI', 'DC'],
    '4-1-4-1': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'ED', 'MC', 'MC', 'EI', 'DC'],
    '3-5-2': ['POR', 'DFC', 'DFC', 'DFC', 'LD', 'MCD', 'MC', 'MC', 'LI', 'DC', 'DC'],
    '5-3-2': ['POR', 'LD', 'DFC', 'DFC', 'DFC', 'LI', 'MC', 'MCD', 'MC', 'DC', 'DC'],
    '4-3-3 ofensivo': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MC', 'MCO', 'MC', 'ED', 'DC', 'EI'],
    '4-4-2 rombo': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'MC', 'MC', 'MCO', 'DC', 'DC'],
    '4-2-2-2': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MCD', 'MCD', 'MCO', 'MCO', 'DC', 'DC'],
    '4-5-1': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'ED', 'MC', 'MCD', 'MC', 'EI', 'DC'],
    '4-3-2-1': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MC', 'MCD', 'MC', 'MCO', 'MCO', 'DC'],
    '4-2-4': ['POR', 'LD', 'DFC', 'DFC', 'LI', 'MC', 'MC', 'ED', 'DC', 'DC', 'EI'],
    '3-4-3': ['POR', 'DFC', 'DFC', 'DFC', 'LD', 'MC', 'MC', 'LI', 'ED', 'DC', 'EI'],
    '3-4-2-1': ['POR', 'DFC', 'DFC', 'DFC', 'LD', 'MC', 'MC', 'LI', 'MCO', 'MCO', 'DC'],
    '3-4-1-2': ['POR', 'DFC', 'DFC', 'DFC', 'LD', 'MC', 'MC', 'LI', 'MCO', 'DC', 'DC'],
    '5-4-1': ['POR', 'LD', 'DFC', 'DFC', 'DFC', 'LI', 'ED', 'MC', 'MC', 'EI', 'DC']
  };
  const BACK4 = [[50, 92], [86, 72], [62, 77], [38, 77], [14, 72]];
  const COORD = {
    '4-3-3': [...BACK4, [50, 58], [72, 45], [28, 45], [84, 23], [50, 15], [16, 23]],
    '4-4-2': [...BACK4, [86, 45], [62, 50], [38, 50], [14, 45], [62, 18], [38, 18]],
    '4-2-3-1': [...BACK4, [64, 58], [36, 58], [84, 33], [50, 36], [16, 33], [50, 14]],
    '4-2-3-1 (MC)': [...BACK4, [64, 55], [36, 55], [84, 33], [50, 36], [16, 33], [50, 14]],
    '4-1-4-1': [...BACK4, [50, 60], [86, 40], [63, 44], [37, 44], [14, 40], [50, 15]],
    '3-5-2': [[50, 93], [75, 77], [50, 75], [25, 77], [89, 47], [50, 59], [68, 44], [32, 44], [11, 47], [62, 18], [38, 18]],
    '5-3-2': [[50, 93], [91, 64], [72, 76], [50, 74], [28, 76], [9, 64], [72, 46], [50, 55], [28, 46], [62, 18], [38, 18]],
    '4-3-3 ofensivo': [...BACK4, [72, 52], [50, 38], [28, 52], [84, 22], [50, 14], [16, 22]],
    '4-4-2 rombo': [...BACK4, [50, 62], [74, 48], [26, 48], [50, 34], [62, 16], [38, 16]],
    '4-2-2-2': [...BACK4, [64, 59], [36, 59], [78, 35], [22, 35], [62, 16], [38, 16]],
    '4-5-1': [...BACK4, [86, 38], [63, 44], [50, 61], [37, 44], [14, 38], [50, 15]],
    '4-3-2-1': [...BACK4, [73, 54], [50, 61], [27, 54], [64, 32], [36, 32], [50, 14]],
    '4-2-4': [...BACK4, [64, 54], [36, 54], [86, 25], [62, 15], [38, 15], [14, 25]],
    '3-4-3': [[50, 93], [75, 77], [50, 75], [25, 77], [89, 48], [62, 53], [38, 53], [11, 48], [80, 23], [50, 15], [20, 23]],
    '3-4-2-1': [[50, 93], [75, 77], [50, 75], [25, 77], [89, 50], [63, 56], [37, 56], [11, 50], [66, 32], [34, 32], [50, 14]],
    '3-4-1-2': [[50, 93], [75, 77], [50, 75], [25, 77], [89, 50], [63, 56], [37, 56], [11, 50], [50, 35], [62, 16], [38, 16]],
    '5-4-1': [[50, 93], [91, 62], [72, 76], [50, 74], [28, 76], [9, 62], [84, 40], [61, 48], [39, 48], [16, 40], [50, 16]]
  };
  // carácter de cada formación (ataque, medio, defensa): lo que gana en una línea lo pierde en otra
  const FMOD = {
    '4-3-3': [1, 1, 1], '4-4-2': [1, 1.01, 1], '4-2-3-1': [1.01, 1.01, 1], '4-2-3-1 (MC)': [1.02, 1.01, .99], '4-1-4-1': [.97, 1, 1.03],
    '3-5-2': [1.01, 1.04, .98], '5-3-2': [.98, 1, 1.06], '4-3-3 ofensivo': [1, 1, 1], '4-4-2 rombo': [1, 1, 1],
    '4-2-2-2': [1.02, .99, 1], '4-5-1': [.95, 1.01, 1.04], '4-3-2-1': [1, 1, 1], '4-2-4': [1.05, .99, .97],
    '3-4-3': [1.03, 1.01, .98], '3-4-2-1': [1, 1, 1.01], '3-4-1-2': [1.01, 1.01, 1], '5-4-1': [.96, 1, 1.07]
  };
  const FDESC = {
    '4-3-3': 'Equilibrada. Necesita extremos rápidos.',
    '4-4-2': 'Clásica: dos delanteros y bandas. El medio sufre contra tres centrocampistas.',
    '4-2-3-1': 'Sólida con dos pivotes y un mediapunta que lo crea todo.',
    '4-2-3-1 (MC)': 'El 4-2-3-1 con dos mediocentros en vez de pivotes: más balón y llegada, algo menos de muro.',
    '4-1-4-1': 'Prudente: el pivote protege y los extremos bajan a defender. Menos gol.',
    '3-5-2': 'Domina el medio. Los carrileros dejan espacio atrás.',
    '5-3-2': 'Muy defensiva con cinco atrás. Cuesta crear y marcar.',
    '4-3-3 ofensivo': 'Mediapunta en lugar de pivote: más gol, menos protección.',
    '4-4-2 rombo': 'Medio muy poblado y dos puntas. Sin extremos, las bandas quedan solas.',
    '4-2-2-2': 'Dos mediapuntas y dos delanteros por dentro. Bandas para los laterales.',
    '4-5-1': 'Para aguantar: cinco en el medio y un solo delantero.',
    '4-3-2-1': 'El árbol de Navidad: el medio más fuerte de todas, pero poco ancho.',
    '4-2-4': 'Todo al ataque: cuatro arriba. Si te pillan, sufres atrás.',
    '3-4-3': 'Presión y ataque con tres arriba. Defensa expuesta.',
    '3-4-2-1': 'Tres centrales y dos mediapuntas: medio fuerte, buena defensa.',
    '3-4-1-2': 'Tres centrales, un enganche y dos puntas.',
    '5-4-1': 'El autobús: la defensa más fuerte, casi sin ataque.'
  };
  // pesos de cada puesto en ataque, medio y defensa
  const W = { POR: [0, 0, 0], DFC: [0, .1, 1], LD: [.15, .2, .75], LI: [.15, .2, .75], MCD: [0, .8, .45], MC: [.25, 1, .2], MCO: [.6, .7, 0], ED: [.85, .3, .05], EI: [.85, .3, .05], DC: [1, .1, 0] };
  const K = [3.4, 3.6, 5.2];
  const SCW = { POR: 0, DFC: .35, LD: .45, LI: .45, MCD: .6, MC: 1.2, MCO: 2.4, ED: 3, EI: 3, DC: 5 };
  const ASW = { POR: .05, DFC: .4, LD: 1.2, LI: 1.2, MCD: .8, MC: 2, MCO: 3, ED: 3, EI: 3, DC: 1.5 };
  const PAIRS = { 'LD-LI': .9, 'DFC-LD': .85, 'DFC-LI': .85, 'DFC-MCD': .84, 'MC-MCD': .93, 'MC-MCO': .93, 'MCD-MCO': .82, 'ED-LD': .82, 'EI-LI': .82, 'ED-EI': .9, 'ED-MCO': .86, 'EI-MCO': .86, 'DC-MCO': .84, 'DC-ED': .86, 'DC-EI': .86, 'ED-MC': .8, 'EI-MC': .8 };
  const ADJ = { G: 'D', D: 'GM', M: 'DA', A: 'M' };

  function fit(pp, sp) {
    if (pp === sp) return 1;
    if (pp === 'POR' || sp === 'POR') return .3;
    const k = [pp, sp].sort().join('-');
    if (PAIRS[k]) return PAIRS[k];
    const a = LINE[pp], b = LINE[sp];
    if (a === b) return .8;
    return ADJ[a].includes(b) ? .65 : .5;
  }
  // encaje usando todas las posiciones del jugador (principal y secundarias)
  function fitP(p, sp) { if (!p) return .5; let f = fit(p.pos, sp); if (f < 1 && p.alt) for (const a of p.alt) { const g = fit(a, sp); if (g > f) f = g; } return f; }
  const posList = p => p ? [p.pos, ...(p.alt || [])] : [];
  function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  function wpick(r, items, wf) {
    let tot = 0; const ws = items.map(x => { const w = Math.max(0, wf(x)); tot += w; return w; });
    if (!items.length) return null;
    if (tot <= 0) return items[Math.floor(r() * items.length)];
    let v = r() * tot;
    for (let i = 0; i < items.length; i++) { v -= ws[i]; if (v <= 0) return items[i]; }
    return items[items.length - 1];
  }
  const r1 = x => Math.round(x * 10) / 10;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- jugadores ---------- */
  const P = {}; const REAL = [];
  G.REAL_RAW.trim().split('\n').forEach((l, i) => {
    const [name, pos, by, o, nat] = l.split(';');
    const p = { id: 'r' + i, name, pos, by: +by, base: +o, nat, real: true, s0: 1 };
    P[p.id] = p; REAL.push(p);
  });
  const ALT = {}; (G.REAL_ALT || '').trim().split('\n').filter(Boolean).forEach(l => { const [n, a] = l.split(';'); ALT[n] = a.split(',').map(x => x.trim()).filter(Boolean); });
  REAL.forEach(p => { if (ALT[p.name]) p.alt = ALT[p.name]; });
  // cartas especiales (leyendas y héroes): edad fija de 28 años, no envejecen ni bajan de media
  const ESP = { ley: [], her: [] };
  (G.ESP_RAW || '').trim().split('\n').filter(Boolean).forEach(l => {
    const [t, id, name, pos, o, nat, fig] = l.split(';');
    P[id] = { id, name, pos, by: BASE_YEAR - 28, base: +o, nat, real: true, s0: 1, esp: t, fig, fixAge: 28 }; ESP[t].push(id);
  });
  const espOf = id => (P[id] && P[id].esp) || null;
  function genPlayer(id) {
    const r = rng('gen' + id), N = G.GEN_NAMES, parts = id.split('-');
    let pos, by, base, s0 = 1;
    if (parts[0] === 'f') { pos = parts[1]; base = 60 + Math.floor(r() * 12); by = BASE_YEAR - (21 + Math.floor(r() * 12)); }
    else if (parts[0] === 'e') { s0 = +parts[1] || 1; pos = parts[3]; base = +parts[5] || 80; by = BASE_YEAR + s0 - 1 - (22 + Math.floor(r() * 10)); }
    else { s0 = +parts[1] || 1; pos = wpick(r, POS, p => p === 'POR' ? .8 : p === 'DFC' || p === 'MC' ? 2 : p === 'DC' ? 1.6 : 1.1); base = 54 + Math.floor(r() * 14) + 2 * (+parts[4] || 0) + (parts[5] === 'p' ? 5 : 0); by = BASE_YEAR + s0 - 1 - (17 + Math.floor(r() * 3)); }
    const p = { id, name: pick(r, N.first) + ' ' + pick(r, N.last), pos, by, base, nat: pick(r, N.nat), real: false, young: parts[0] === 'y', s0 };
    // segunda posición por regla (con su propia semilla para no cambiar nada de lo anterior)
    const ra = rng('alt' + id)(), AR = { MCD: ['MC'], MC: [ra < .5 ? 'MCD' : 'MCO'], MCO: ['MC'], ED: ra < .45 ? ['EI'] : [], EI: ra < .45 ? ['ED'] : [], LD: ra < .25 ? ['DFC'] : [], LI: ra < .25 ? ['DFC'] : [], DFC: ra < .15 ? ['MCD'] : [], DC: ra < .3 ? [ra < .15 ? 'EI' : 'ED'] : [] };
    if (AR[pos] && AR[pos].length) p.alt = AR[pos];
    P[id] = p; return p;
  }
  const player = id => P[id] || genPlayer(id);
  const age = (p, S) => p.fixAge || BASE_YEAR + S - 1 - p.by;
  function pot(p) { const a0 = BASE_YEAR + p.s0 - 1 - p.by; return Math.min(95, p.base + Math.max(0, 26 - a0) * 2.2 + 2 + (p.young ? 4 : 0)); }
  function ageDelta(p, S) {
    if (p.esp) return 0;
    let d = 0;
    for (let s = p.s0; s < S; s++) { const a = BASE_YEAR + s - 1 - p.by; d += a < 21 ? 2.5 : a < 24 ? 1.5 : a < 28 ? .5 : a < 31 ? 0 : a < 33 ? -1.5 : -2.5; }
    return d;
  }
  function ovr(id, S, xp) { const p = player(id); return clamp(Math.round(Math.min(p.base + Math.floor((xp || 0) / 100), Math.max(p.base, pot(p))) + ageDelta(p, S)), 40, 97); }
  function value(o, a) { const f = a <= 21 ? 1.35 : a <= 24 ? 1.2 : a <= 29 ? 1 : a <= 31 ? .75 : a <= 33 ? .5 : .3; return Math.max(.1, r1(Math.exp((o - 60) * .16) * f)); }
  const wage = v => Math.max(.01, v * .0013);
  function pval(id, S, xp) { return value(ovr(id, S, xp), age(player(id), S)); }

  /* ---------- calendario y draft ---------- */
  function fixtures(n, seed) {
    const r = rng('fx' + seed); const ids = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const rounds = []; let arr = ids.slice();
    for (let k = 0; k < n - 1; k++) {
      const m = [];
      for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; m.push((k + i) % 2 ? [a, b] : [b, a]); }
      rounds.push(m); arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
    }
    return rounds.concat(rounds.map(m => m.map(([h, a]) => [a, h])));
  }
  const STEPS = [[['POR'], 2], [['DFC'], 3], [['LD'], 1], [['LI'], 1], [['DFC', 'LD', 'LI'], 1], [['MCD'], 1], [['MC'], 2], [['MCO'], 1], [['MCD', 'MC', 'MCO'], 2], [['ED'], 1], [['EI'], 1], [['DC'], 2], [['ED', 'EI', 'DC', 'MCO'], 1]];
  function draft(n, seed) {
    const r = rng('dr' + seed); const squads = [...Array(n)].map(() => []); const used = new Set(); let fill = 0;
    for (const [set, c] of STEPS) {
      const list = REAL.filter(p => !used.has(p.id) && set.includes(p.pos)).map(p => ({ p, k: p.base + r() * 2.5 })).sort((a, b) => b.k - a.k).map(x => x.p.id);
      const chosen = list.slice(0, c * n);
      while (chosen.length < c * n) chosen.push(player('f-' + pick(r, set) + '-' + (fill++)).id);
      chosen.forEach(id => used.add(id));
      const order = [...Array(n).keys()];
      for (let a = n - 1; a > 0; a--) { const b = Math.floor(r() * (a + 1)); [order[a], order[b]] = [order[b], order[a]]; }
      chosen.forEach((id, i) => { const rd = Math.floor(i / n), k = i % n; squads[order[rd % 2 ? n - 1 - k : k]].push(id); });
    }
    return squads;
  }
  // reparto con una bolsa de jugadores dada (equipos nuevos de la T2): mismos pasos que draft (19 por equipo) y luego `extra` más por equipo,
  // en serpiente y con la media de la temporada S (los jóvenes y veteranos cuentan con su edad)
  function draftFrom(pool, n, seed, S, extra) {
    const r = rng('drf' + seed), squads = [...Array(n)].map(() => []), used = new Set(), o = id => ovr(id, S, 0);
    const snake = chosen => { const order = shufR(r, [...Array(n).keys()]); chosen.forEach((id, i) => { const rd = Math.floor(i / n), k = i % n; squads[order[rd % 2 ? n - 1 - k : k]].push(id); }); };
    for (const [set, c] of STEPS) { const chosen = pool.filter(id => !used.has(id) && set.includes(player(id).pos)).map(id => ({ id, k: o(id) + r() * 2.5 })).sort((a, b) => b.k - a.k).slice(0, c * n).map(x => x.id); chosen.forEach(id => used.add(id)); snake(chosen); }
    const rest = pool.filter(id => !used.has(id)).map(id => ({ id, k: o(id) + r() * 2.5 })).sort((a, b) => b.k - a.k).slice(0, (extra || 0) * n).map(x => x.id); rest.forEach(id => used.add(id)); snake(rest);
    return squads;
  }
  const shufR = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function freeAgents(owned) {
    const ids = REAL.map(p => p.id);
    POS.forEach(pos => { for (let k = 0; k < 4; k++) ids.push('f-' + pos + '-' + (900 + k)); });
    return ids.filter(id => !owned.has(id));
  }

  /* ---------- estado derivado de los resultados ---------- */
  // inj (desde la T2): lesiones de Copa y competiciones europeas [{ day, p, n }]: el lesionado se pierde n días de partidos
  // en TODAS las competiciones (también la jornada de liga de ese mismo día, que va después). Las tarjetas no pasan de una a otra.
  // Una cura (adj.heal[id] = 'temporada:jornada') quita la lesión que tuviera el jugador al llegar a esa jornada. Si entonces no
  // tenía ninguna, es la cura de la lesión de copa de ese mismo día (26 dic 2026: antes se gastaba y no hacía nada).
  function deriveState(docs, adj, inj) {
    const usedHeal = new Set(), Sd = docs.length ? docs[0].season : null, cupHealed = x => !!(adj && adj.heal && Sd != null && adj.heal[x.p] === Sd + ':' + x.day && !usedHeal.has(x.p + '@' + x.day));
    const ps = {}, injQ = (inj || []).slice().sort((a, b) => a.day - b.day);
    const get = id => ps[id] || (ps[id] = { cond: 100, out: 0, why: '', g: 0, a: 0, apps: 0, rs: 0, y: 0 });
    const injUpTo = md => { while (injQ.length && injQ[0].day <= md) { const x = injQ.shift(); if (cupHealed(x)) continue; const st = get(x.p); if (x.day + x.n - 1 >= st.out) { st.out = x.day + x.n - 1; st.why = 'Lesión'; } } };
    for (const d of docs) {
      injUpTo(d.md);
      for (const m of d.m) {
        for (const s of [0, 1]) for (const pid in m.min[s]) {
          const mn = m.min[s][pid]; const st = get(pid);
          if (mn > 0) { st.cond -= 4 + 22 * mn / 90 + (m.pr[s] ? 3 : 0); st.apps++; st.rs += m.rat[pid] || 6; }
        }
        for (const e of m.ev) {
          if (e.t === 'gol') { get(e.p).g++; if (e.a) get(e.a).a++; }
          if (e.t === 'ama') get(e.p).y++;
          if (e.t === 'les') { const st = get(e.p); st.out = Math.max(st.out, d.md + e.n); st.why = 'Lesión'; }
          if (e.t === 'roja') { const st = get(e.p); if (st.out < d.md + 1) { st.out = d.md + 1; st.why = 'Sanción'; } }
        }
      }
      for (const id in ps) ps[id].cond = Math.min(100, Math.max(30, ps[id].cond) + 18);
      if (adj) {
        const key = d.season + ':' + (d.md + 1);
        for (const pid in adj.heal || {}) if (adj.heal[pid] === key) { const st = get(pid); if (st.out > d.md) usedHeal.add(pid + '@' + (d.md + 1)); st.out = Math.min(st.out, d.md); }
        for (const pid in adj.boost || {}) if (adj.boost[pid] === key) get(pid).cond = 100;
      }
    }
    injUpTo(1e9);
    return ps;
  }
  // Desde el 27-11-2026 a las 18:00 (Madrid) no hay empates: se decide en penaltis y el ganador se lleva 3 puntos.
  const PENS_FROM = Date.UTC(2026, 10, 27, 17, 0, 0);
  const pensOf = (d, i) => d && d.pens && d.pens[i] && (d.at || 0) >= PENS_FROM ? d.pens[i] : null;
  function table(n, docs) {
    const rows = [...Array(n)].map((_, t) => ({ t, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, pts: 0, form: [] }));
    for (const d of docs) d.m.forEach((m, i) => {
      const H = rows[m.h], A = rows[m.a], p = m.hg === m.ag ? pensOf(d, i) : null;
      H.pj++; A.pj++; H.gf += m.hg; H.gc += m.ag; A.gf += m.ag; A.gc += m.hg;
      if (m.hg > m.ag || (p && p[0] > p[1])) { H.g++; A.p++; H.pts += 3; H.form.push('G'); A.form.push('P'); }
      else if (m.hg < m.ag || p) { A.g++; H.p++; A.pts += 3; A.form.push('G'); H.form.push('P'); }
      else { H.e++; A.e++; H.pts++; A.pts++; H.form.push('E'); A.form.push('E'); }
    });
    return rows.sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf || a.t - b.t);
  }
  // premio de liga por puesto. T1: de 25 a 3 M€. Desde la T2 (9 dic 2026, con el sí de Rifi): de 60 a 10 M€.
  function prize(rank, n, season) { return (season || 1) >= 2 ? r1(60 - rank * (50 / Math.max(1, n - 1))) : r1(25 - rank * (22 / Math.max(1, n - 1))); }

  /* ---------- alineaciones ---------- */
  function makeCtx(team, S, state, md) {
    const cache = {};
    const o = id => cache[id] ?? (cache[id] = ovr(id, S, team.xp?.[id] || 0));
    const cond = id => state[id]?.cond ?? 100;
    return { ovr: o, cond, ok: id => !(state[id] && state[id].out >= md), eff: (id, pos) => o(id) * fitP(player(id), pos) * (.7 + .3 * cond(id) / 100) };
  }
  function bestFor(pos, cands, ctx, used) { let best = null, bv = -1; for (const id of cands) { if (used.has(id)) continue; const v = ctx.eff(id, pos); if (v > bv) { bv = v; best = id; } } return best; }
  function fillBench(pool, used, pref, ctx) {
    const bench = pref.filter(id => !used.has(id)).slice(0, 7);
    const rest = pool.filter(id => !used.has(id) && !bench.includes(id)).sort((a, b) => ctx.ovr(b) - ctx.ovr(a));
    if (!bench.some(id => player(id).pos === 'POR')) { const gk = rest.find(id => player(id).pos === 'POR'); if (gk) { bench.push(gk); rest.splice(rest.indexOf(gk), 1); } }
    for (const id of rest) { if (bench.length >= 7) break; bench.push(id); }
    return bench.slice(0, 7);
  }
  function autoXI(squad, form, ctx) {
    const slots = FORMS[form], used = new Set(), xi = Array(11).fill(null), pool = squad.filter(ctx.ok);
    const order = slots.map((pos, i) => ({ i, pos, c: pool.filter(id => player(id).pos === pos).length })).sort((a, b) => (a.pos === 'POR' ? -1 : b.pos === 'POR' ? 1 : a.c - b.c));
    for (const o of order) { const id = bestFor(o.pos, pool, ctx, used); if (id) { xi[o.i] = id; used.add(id); } }
    return { form, xi, bench: fillBench(pool, used, [], ctx) };
  }
  const xiScore = (l, ctx) => l.xi.reduce((a, id, i) => a + (id ? ctx.eff(id, FORMS[l.form][i]) : 0), 0);
  function aiLineup(squad, ctx) { let best = null, bs = -1; for (const f in FORMS) { const l = autoXI(squad, f, ctx); const s = xiScore(l, ctx); if (s > bs) { bs = s; best = l; } } return best; }
  const ROT_MIN = 80;
  function resolveLineup(team, ctx) {
    const L = team.lineup;
    if (!team.owner || !L || !FORMS[L.form]) return aiLineup(team.squad, ctx);
    const slots = FORMS[L.form], sq = new Set(team.squad), used = new Set(), xi = Array(11).fill(null), pool = team.squad.filter(ctx.ok);
    (L.xi || []).forEach((id, i) => { if (i < 11 && id && sq.has(id) && ctx.ok(id) && !used.has(id)) { xi[i] = id; used.add(id); } });
    const pref = (L.bench || []).filter(id => sq.has(id) && ctx.ok(id) && !used.has(id));
    // hueco en el once: primero el banquillo, pero un portero solo para la portería y un jugador de campo solo para el campo
    // (26 dic 2026: con el portero de baja y sin otro en el banquillo se ponía a un jugador de campo aunque hubiera otro portero en la reserva)
    const kind = (ids, pos) => ids.filter(x => !used.has(x) && (player(x).pos === 'POR') === (pos === 'POR'));
    xi.forEach((id, i) => { if (!id) { const c = bestFor(slots[i], kind(pref, slots[i]), ctx, used) || bestFor(slots[i], kind(pool, slots[i]), ctx, used) || bestFor(slots[i], pool, ctx, used); if (c) { xi[i] = c; used.add(c); } } });
    // rotación automática (activada salvo que el dueño la apague): un titular por debajo del 80 % de forma deja su sitio
    // al jugador más descansado que rinda más que él en ese puesto (sin sacar a nadie de su posición)
    const rot = [];
    if (team.rot !== false) xi.forEach((id, i) => {
      if (!id || ctx.cond(id) >= ROT_MIN) return;
      const pos = slots[i]; let b = null, bv = ctx.eff(id, pos);
      for (const c of pool) { if (used.has(c) || ctx.cond(c) < ROT_MIN + 5 || fitP(player(c), pos) < .84) continue; const v = ctx.eff(c, pos); if (v > bv + .5) { bv = v; b = c; } }
      if (b) { used.delete(id); used.add(b); xi[i] = b; rot.push([id, b, pos]); }
    });
    return { form: L.form, xi, bench: fillBench(pool, used, [...pref, ...rot.map(r => r[0])], ctx), rot };
  }
  function lineStrength(lin, ctx) {
    let a = 0, wa = 0, m = 0, wm = 0, d = 0, wd = 0, g = 30;
    lin.xi.forEach((id, i) => {
      if (!id) return; const pos = FORMS[lin.form][i], e = ctx.eff(id, pos);
      if (pos === 'POR') { g = e; return; } const w = W[pos];
      a += e * w[0]; wa += w[0]; m += e * w[1]; wm += w[1]; d += e * w[2]; wd += w[2];
    });
    const f = (s, w, k) => w > 0 ? (s / w) * Math.pow(w / k, .2) : 30, fm = FMOD[lin.form] || [1, 1, 1];
    return { A: f(a, wa, K[0]) * fm[0], M: f(m, wm, K[1]) * fm[1], D: f(d, wd, K[2]) * fm[2], G: g };
  }

  /* ---------- simulación de un partido ---------- */
  /* ---------- atributos por jugador ----------
     Se derivan de la media y del puesto (con una variación fija por jugador), así no hay que meter datos a mano. */
  const ATR = ['vel', 'tir', 'pas', 'reg', 'def', 'fis'];
  const ATR_N = { vel: 'Velocidad', tir: 'Tiro', pas: 'Pase', reg: 'Regate', def: 'Defensa', fis: 'Físico', por: 'Portería' };
  const PROF = { POR: [-14, -30, -12, -25, -18, 0], DFC: [-4, -18, -6, -12, 4, 4], LD: [3, -12, -2, -3, 1, -1], LI: [3, -12, -2, -3, 1, -1], MCD: [-4, -8, 2, -5, 3, 3], MC: [-2, -4, 4, 1, -4, 0], MCO: [0, 1, 4, 4, -12, -4], ED: [5, -1, 0, 4, -15, -4], EI: [5, -1, 0, 4, -15, -4], DC: [2, 4, -6, 1, -18, 2] };
  function attrs(id, o) {
    const p = player(id), r = rng('atr' + id), pr = PROF[p.pos], a = {};
    ATR.forEach((k, i) => a[k] = clamp(Math.round(o + pr[i] + (r() - .5) * 9), 20, 99));
    a.por = p.pos === 'POR' ? clamp(Math.round(o + (r() - .5) * 3), 30, 99) : 15;
    return a;
  }

  /* ---------- motor de partido 2.0 ----------
     Un minuto = una fase de posesión. El equipo con el balón intenta progresar (creación contra defensa + presión);
     si progresa, la jugada acaba en tiro, centro, regate, penalti o fuera de juego; si no, el rival roba (a veces con
     falta). Las tácticas se contrarrestan entre sí y las órdenes de los mánagers cambian el partido desde su minuto. */
  const KQ = { nor: 1, cab: .75, con: 1.35, fal: .55 };
  /* ---------- contrapartidas (21 dic 2026, sí de Rifi: fuerza «media», todas con punto débil; solo partidos con pre.cx) ----------
     Piedra, papel o tijera: cada opción gana a otra y pierde contra otra. Cada regla [lo mío, valor, lo del rival, valor]
     da 1 ventaja; se suman hasta CX_CAP y cada una multiplica creación, remate y defensa por 1 + CX_T (al rival, por 1 − CX_T).
     Formaciones en 3 familias: con extremos > sin extremos > tres centrales > con extremos (CX_F). */
  const CX_T = .02, CX_F = .012, CX_CAP = 2;
  const CX_RULES = [
    ['est', 'pos', 'press', 'baj'], ['press', 'alt', 'est', 'pos'], ['est', 'dir', 'press', 'alt'], ['press', 'baj', 'est', 'dir'],
    ['est', 'con', 'ment', 'ofe'], ['ment', 'def', 'est', 'con'], ['ment', 'ofe', 'ment', 'def'],
    ['ment', 'ofe', 'ment', 'equ'], ['press', 'alt', 'est', 'mix'], ['est', 'pos', 'press', 'med']
  ];
  const CX_FAM = { ban: 'Con extremos', den: 'Sin extremos', c3: 'Tres centrales' }, CX_FBEAT = { ban: 'den', den: 'c3', c3: 'ban' };
  const famOf = f => { const s = FORMS[f] || []; if (s.filter(x => x === 'DFC').length >= 3) return 'c3'; return s.includes('ED') && s.includes('EI') ? 'ban' : 'den'; };
  const cxTacEdge = (a, b) => { let e = 0; for (const [k1, v1, k2, v2] of CX_RULES) { if (a[k1] === v1 && b[k2] === v2) e++; if (b[k1] === v1 && a[k2] === v2) e--; } return e; };
  const cxFormEdge = (fa, fb) => { const a = famOf(fa), b = famOf(fb); return CX_FBEAT[a] === b ? 1 : CX_FBEAT[b] === a ? -1 : 0; };
  const CX_TACS = []; for (const ment of ['equ', 'ofe', 'def']) for (const press of ['med', 'alt', 'baj']) for (const est of ['mix', 'pos', 'dir', 'con']) CX_TACS.push({ ment, press, est });
  // la táctica que más ventaja saca a «o» (a igualdad, la que más se parece a «base»)
  function cxCounter(o, base) {
    let best = null, bv = -99;
    for (const c of CX_TACS) { const v = Math.min(CX_CAP, cxTacEdge(c, o)) + (base ? .01 * ((c.ment === base.ment) + (c.press === base.press) + (c.est === base.est)) : 0); if (v > bv) { bv = v; best = c; } }
    return { ...best };
  }
  // lo que gana y lo que pierde cada opción (para explicarlo en la app)
  const cxOf = (k, v) => ({ beats: CX_RULES.filter(r => r[0] === k && r[1] === v).map(r => [r[2], r[3]]), loses: CX_RULES.filter(r => r[2] === k && r[3] === v).map(r => [r[0], r[1]]) });
  // en partido: las secundarias solo cuentan en partidos creados con esta versión (pre.alt), para no cambiar los ya creados
  const fitQ = (q, sp) => { let f = fit(q.pos0, sp); if (f < 1) for (const a of q.alt) { const g = fit(a, sp); if (g > f) f = g; } return f; };
  function simCore(pre, orders, lv) {
    // lv: partido en directo. Cada tramo de SEG minutos usa una semilla (lv.sl[i]) que se sortea justo antes de jugarse,
    // así nadie (ni el propio juego) conoce el resultado antes de tiempo. lv.pr[i] = equipos con el míster conectado.
    let r = rng(lv ? pre.seed + ':g0:' + lv.sl[0] : pre.seed), part = null, pres = [0, 0];
    const NEW = !!pre.pb, CT = !!pre.ct; // ct: cántico de la afición (liga, equipo de casa, desde el 16 dic 2026)
    const CX = !!pre.cx; // cx: contrapartidas de tácticas y formaciones (desde el 21 dic 2026)
    const LES_P = pre.lz === 2 ? .0022 : .0011; // lesiones ×2 desde la T2 (sí de Rifi, 10 dic 2026); los partidos viejos no cambian
    const ev = [], mins = [{}, {}], lastPos = {}, goals = [0, 0], shots = [0, 0], ot = [0, 0], poss = [0, 0];
    const stats = { rob: [0, 0], fal: [0, 0], cor: [0, 0], off: [0, 0] };
    const T = [0, 1].map(s => {
      const sd = pre.side[s], P = {};
      for (const id in sd.p) { const [o, c] = sd.p[id]; P[id] = { id, o, c, a: attrs(id, o), pos0: player(id).pos, alt: pre.alt ? (player(id).alt || []) : [] }; }
      return { s, tac: { ...sd.tac }, mor: sd.mor, human: !!sd.human, auto: sd.auto !== false, med: sd.med || 0, subs: 0, manual: false, P, form: sd.form, bench: sd.bench.filter(id => P[id]), on: sd.xi.map((id, i) => id && P[id] ? { id, pos: FORMS[sd.form][i], from: 0, y: 0 } : null).filter(Boolean) };
    });
    T.forEach(t => t.on.forEach(x => { mins[t.s][x.id] = 0; lastPos[x.id] = x.pos; }));
    const ords = (orders || []).filter(o => o && o.m >= 1 && o.m <= 93).sort((a, b) => a.m - b.m || (a.t || 0) - (b.t || 0));
    const curCond = (t, x, m) => Math.max(20, t.P[x.id].c - (m - x.from) * (t.tac.press === 'alt' ? .16 : .12));
    const eff = (t, x, m) => fitQ(t.P[x.id], x.pos) * (.7 + .3 * curCond(t, x, m) / 100) * t.mor;
    function rate(t, m) {
      let crea = 0, wc = 0, fin = 0, wf = 0, de = 0, wd = 0, gk = 25, velA = 0, nA = 0, velD = 0, nD = 0, prs = 0, np = 0;
      for (const x of t.on) {
        const a = t.P[x.id].a, e = eff(t, x, m); x.e = e * t.P[x.id].o;
        if (x.pos === 'POR') { gk = a.por * e; continue; }
        const w = W[x.pos];
        crea += (a.pas * .6 + a.reg * .4) * e * w[1]; wc += w[1]; fin += (a.tir * .7 + a.reg * .3) * e * w[0]; wf += w[0]; de += (a.def * .75 + a.fis * .25) * e * w[2]; wd += w[2];
        if (LINE[x.pos] === 'A' || x.pos === 'MCO') { velA += a.vel * e; nA++; }
        if (LINE[x.pos] === 'D') { velD += a.vel * e; nD++; }
        if (LINE[x.pos] !== 'D') { prs += (a.fis * .5 + a.vel * .5) * e; np++; }
      }
      const f = (s, w, k) => w > 0 ? (s / w) * Math.pow(w / k, .2) : 25;
      const fm = FMOD[t.form] || [1, 1, 1];
      const R = { crea: f(crea, wc, K[1]) * fm[1], fin: f(fin, wf, K[0]) * fm[0], def: f(de, wd, K[2]) * fm[2], gk, velA: nA ? velA / nA : 40, velD: nD ? velD / nD : 40, prs: np ? prs / np : 40 };
      const tc = t.tac;
      if (tc.ment === 'ofe') { R.fin *= 1.04; R.crea *= 1.03; R.def *= .95; }
      if (tc.ment === 'def') { R.fin *= .95; R.crea *= .97; R.def *= 1.05; }
      if (tc.press === 'alt') R.prs *= 1.1; if (tc.press === 'baj') { R.prs *= .9; R.def *= 1.02; }
      if (t.s === 0) for (const k in R) R[k] *= 1.02;
      if (CX && T[1 - t.s]) { const o = T[1 - t.s], k = 1 + CX_T * Math.max(-CX_CAP, Math.min(CX_CAP, cxTacEdge(t.tac, o.tac))) + CX_F * cxFormEdge(t.form, o.form); if (k !== 1) { R.crea *= k; R.fin *= k; R.def *= k; } }
      // partidos creados desde el 1-12-2026 (pre.pb): el míster conectado empuja (+6 %) y cada orden real da +6 % durante 15 min
      if (NEW) { const pb = 1 + PRES_R * pres[t.s] + ((t.bu || 0) > m ? ORD_R : 0) + (CT && (t.cu || 0) > m ? CANT_R : 0); if (pb !== 1) for (const k of ['crea', 'fin', 'def', 'gk']) R[k] *= pb; }
      return R;
    }
    let R = [rate(T[0], 0), rate(T[1], 0)];
    const reRate = m => { R = [rate(T[0], m), rate(T[1], m)]; };
    const pick = (t, wf) => t.on.length ? wpick(r, t.on, wf) : null;
    function leave(t, x, m) { mins[t.s][x.id] = (mins[t.s][x.id] || 0) + Math.min(90, m) - x.from; t.on.splice(t.on.indexOf(x), 1); }
    function bestBench(t, pos) { let b = null, bv = -1; for (const id of t.bench) { const v = t.P[id].o * fitQ(t.P[id], pos); if (v > bv) { bv = v; b = id; } } return b; }
    function enter(t, id, pos, m, outId) { t.subs++; t.bench.splice(t.bench.indexOf(id), 1); t.on.push({ id, pos, from: m, y: 0 }); mins[t.s][id] = 0; lastPos[id] = pos; ev.push({ m, t: 'cam', s: t.s, p: id, q: outId }); }
    function sub(t, x, m) {
      const inId = t.subs < 5 ? bestBench(t, x.pos) : null, pos = x.pos;
      leave(t, x, m);
      if (inId) enter(t, inId, pos, m, x.id);
      else if (pos === 'POR' && t.on.length) { const y = t.on.reduce((a, b) => (a.e < b.e ? a : b)); y.pos = 'POR'; }
    }
    function sendOff(t, x, m) {
      const wasGK = x.pos === 'POR'; leave(t, x, m);
      if (wasGK && t.on.length) {
        const gk = t.subs < 5 ? t.bench.find(id => t.P[id].pos0 === 'POR') : null;
        if (gk) { const y = t.on.reduce((a, b) => (a.e < b.e ? a : b)); leave(t, y, m); enter(t, gk, 'POR', m, y.id); }
        else t.on[0].pos = 'POR';
      }
    }
    function card(s, x, m) {
      const t = T[s]; if (!x || !t.on.includes(x)) return;
      if (r() < .015) { ev.push({ m, t: 'roja', s, p: x.id }); sendOff(t, x, m); reRate(m); return; }
      if (r() < .3) { x.y++; if (x.y >= 2) { ev.push({ m, t: 'roja', s, p: x.id, dbl: 1 }); sendOff(t, x, m); reRate(m); } else ev.push({ m, t: 'ama', s, p: x.id }); }
    }
    function autoSubs(t, m) {
      const tired = t.on.filter(x => x.pos !== 'POR').map(x => ({ x, c: curCond(t, x, m) - (x.y ? 8 : 0) })).sort((a, b) => a.c - b.c);
      let n = 0;
      for (const { x, c } of tired) {
        if (n >= 2 || t.subs >= 5 || c > 72) break;
        const b = bestBench(t, x.pos); if (!b) break;
        if (t.P[b].o * fitQ(t.P[b], x.pos) >= x.e * .9) { sub(t, x, m); n++; }
      }
    }
    function setForm(t, form) {
      const slots = FORMS[form], left = t.on.slice(), order = slots.map((pos, i) => ({ pos, i })).sort((a, b) => (a.pos === 'POR' ? -1 : b.pos === 'POR' ? 1 : 0));
      const used = new Set();
      for (const { pos } of order) { let b = null, bv = -1; for (const x of left) { if (used.has(x)) continue; const v = t.P[x.id].o * fitQ(t.P[x.id], pos); if (v > bv) { bv = v; b = x; } } if (b) { used.add(b); b.pos = pos; lastPos[b.id] = pos; } }
      t.form = form;
    }
    function applyOrder(o, m) {
      const t = T[o.s]; if (!t) return;
      let real = false; // solo una orden que cambia algo de verdad cuenta para el empuje del míster
      if (o.k === 'sub') { const x = t.on.find(y => y.id === o.out); if (x && t.bench.includes(o.in) && t.subs < 5) { const pos = x.pos; leave(t, x, m); enter(t, o.in, pos, m, x.id); t.manual = true; real = true; } }
      if (o.k === 'tac' && o.tac) { real = ['ment', 'press', 'est'].some(k => o.tac[k] && o.tac[k] !== t.tac[k]); t.tac = { ...t.tac, ...o.tac }; ev.push({ m, t: 'tac', s: t.s, tac: { ...t.tac } }); }
      if (o.k === 'form' && FORMS[o.form]) { real = o.form !== t.form; setForm(t, o.form); ev.push({ m, t: 'tac', s: t.s, form: o.form }); }
      // intercambio de puestos entre dos jugadores que están en el campo (no gasta cambio)
      if (o.k === 'swap') { const x = t.on.find(y => y.id === o.a), y = t.on.find(z => z.id === o.b); if (x && y && x !== y) { const p = x.pos; x.pos = y.pos; y.pos = p; lastPos[x.id] = x.pos; lastPos[y.id] = y.pos; ev.push({ m, t: 'swap', s: t.s, p: x.id, q: y.id, pa: x.pos, pb: y.pos }); real = !CX || x.pos !== y.pos; } } // desde las contrapartidas, cambiar de sitio a dos del mismo puesto ya no cuenta como orden
      if (NEW && real) t.bu = m + ORD_MIN;
      // cántico de la afición: una vez por partido, solo el de casa; +6 % durante 10 minutos (no cuenta como orden del míster)
      if (o.k === 'cant' && CT && t.s === 0 && !t.cant) { t.cant = 1; t.cu = m + CANT_MIN; ev.push({ m, t: 'cant', s: t.s }); }
      reRate(m);
    }
    function aiAdjust(t, m) {
      const diff = goals[t.s] - goals[1 - t.s], old = JSON.stringify(t.tac);
      if (diff < 0 && m >= 65) t.tac = { ...t.tac, ment: 'ofe', press: 'alt' };
      else if (diff > 0 && m >= 78) t.tac = { ...t.tac, ment: 'def', press: 'med' };
      if (JSON.stringify(t.tac) !== old) { ev.push({ m, t: 'tac', s: t.s, tac: { ...t.tac }, ai: 1 }); reRate(m); }
    }
    function shoot(a, m, k, pid) {
      const A = T[a], D = T[1 - a], RA = R[a], RD = R[1 - a];
      const sc = pid ? A.on.find(x => x.id === pid) : pick(A, x => SCW[x.pos] * (k === 'cab' ? A.P[x.id].a.fis / 70 : 1) * (x.e / 80));
      if (!sc) return;
      shots[a]++;
      let q = .074 * Math.pow(RA.fin / (.75 * RD.def + .25 * RD.gk), 3) * Math.pow(A.P[sc.id].a.tir / Math.max(40, RA.fin), 1.1) * KQ[k];
      if (D.tac.press === 'baj') q *= .95; if (D.tac.ment === 'def') q *= .92; if (A.tac.est === 'dir') q *= 1.05;
      q = clamp(q, .02, .5);
      const gk = D.on.find(x => x.pos === 'POR');
      if (r() < q) {
        goals[a]++; ot[a]++;
        const as = k === 'fal' ? null : (r() < .72 ? pick(A, x => x === sc ? 0 : ASW[x.pos] * (A.P[x.id].a.pas / 70)) : null);
        ev.push({ m, t: 'gol', s: a, p: sc.id, a: as ? as.id : null, k });
      } else if (r() < .42) {
        ot[a]++; ev.push({ m, t: 'tiro', s: a, p: sc.id, r: 'par', k, g: gk ? gk.id : null });
        if (r() < .3) { ev.push({ m, t: 'cor', s: a }); stats.cor[a]++; }
      } else ev.push({ m, t: 'tiro', s: a, p: sc.id, r: r() < .08 ? 'pal' : 'fue', k });
    }
    function penalty(a, m, foulerId) {
      const A = T[a], D = T[1 - a], tk = A.on.slice().sort((x, y) => A.P[y.id].a.tir - A.P[x.id].a.tir)[0], gk = D.on.find(x => x.pos === 'POR');
      if (!tk) return;
      ev.push({ m, t: 'pen', s: a, p: tk.id, q: foulerId || null });
      if (foulerId) card(1 - a, D.on.find(x => x.id === foulerId), m);
      shots[a]++;
      const q = clamp(.76 + (A.P[tk.id].a.tir - (gk ? D.P[gk.id].a.por : 40)) / 200, .6, .9);
      if (r() < q) { goals[a]++; ot[a]++; ev.push({ m, t: 'gol', s: a, p: tk.id, a: null, k: 'pen' }); }
      else { const sv = r() < .6; if (sv) ot[a]++; ev.push({ m, t: 'tiro', s: a, p: tk.id, r: sv ? 'par' : 'fue', k: 'pen', g: gk ? gk.id : null }); }
    }
    function foul(s, m, x, victimId, danger) {
      if (!x) return; stats.fal[s]++;
      ev.push({ m, t: 'fal', s, p: x.id, q: victimId || null });
      card(s, x, m);
      if (danger && r() < .25) { const A = T[1 - s], tk = A.on.slice().sort((p, q) => A.P[q.id].a.tir - A.P[p.id].a.tir)[0]; if (tk) shoot(1 - s, m, 'fal', tk.id); }
    }
    function attack(a, m, counter) {
      const A = T[a], D = T[1 - a];
      if (r() < .05 * (A.tac.est === 'dir' ? 1.8 : 1) * (D.tac.press === 'alt' ? 1.4 : 1)) { const x = pick(A, x => LINE[x.pos] === 'A' ? 3 : x.pos === 'MCO' ? 1 : 0); if (x) { ev.push({ m, t: 'off', s: a, p: x.id }); stats.off[a]++; } return; }
      const roll = r();
      if (roll < .14) { if (r() < .5) { ev.push({ m, t: 'cor', s: a }); stats.cor[a]++; } if (r() < .45) shoot(a, m, 'cab'); return; }
      if (roll < .32) {
        const x = pick(A, x => ({ ED: 3, EI: 3, MCO: 2.5, DC: 2, MC: 1 })[x.pos] || .2), y = pick(D, x => LINE[x.pos] === 'D' ? 2 : x.pos === 'MCD' ? 1.5 : .2);
        if (!x || !y) return;
        const win = r() < clamp(.5 + (A.P[x.id].a.reg - D.P[y.id].a.def) / 60, .15, .85);
        if (win) { if (r() < .4) ev.push({ m, t: 'reg', s: a, p: x.id, q: y.id }); if (r() < .07) { penalty(a, m, y.id); return; } shoot(a, m, counter ? 'con' : 'nor', x.id); }
        else { ev.push({ m, t: r() < .4 ? 'seg' : 'rob', s: 1 - a, p: y.id, q: x.id }); stats.rob[1 - a]++; if (r() < .14) foul(1 - a, m, y, x.id, true); }
        return;
      }
      if (r() < .012) { penalty(a, m, null); return; }
      shoot(a, m, counter ? 'con' : 'nor');
    }
    function turnover(a, m) {
      const A = T[a], D = T[1 - a], RA = R[a], RD = R[1 - a], d = 1 - a;
      const y = pick(D, x => LINE[x.pos] === 'D' ? 1.6 : x.pos === 'MCD' ? 2 : LINE[x.pos] === 'M' ? 1.2 : .5), x = pick(A, x => LINE[x.pos] === 'D' ? .6 : 1.2);
      const fr = .055 * (D.tac.press === 'alt' ? 1.4 : D.tac.press === 'baj' ? .8 : 1);
      if (y && x && r() < fr) { foul(d, m, y, x.id, r() < .18); return; }
      if (y && x && r() < .34) { ev.push({ m, t: r() < .3 ? 'seg' : 'rob', s: d, p: y.id, q: x.id }); stats.rob[d]++; }
      const cp = .06 * (D.tac.est === 'con' ? 3 : 1) * (A.tac.ment === 'ofe' ? 1.8 : A.tac.ment === 'def' ? .45 : 1) * (A.tac.press === 'alt' ? 1.3 : 1) * Math.pow(RD.velA / Math.max(30, RA.velD), 2);
      if (r() < clamp(cp, .01, .3)) attack(d, m, true);
    }
    function mod(A, D) {
      let k = 1; const ea = A.tac.est, pd = D.tac.press;
      if (ea === 'pos' && pd === 'baj') k *= 1.08; if (ea === 'pos' && pd === 'alt') k *= .74;
      if (ea === 'dir' && pd === 'alt') k *= 1.2; if (ea === 'dir') k *= 1.03; if (ea === 'con') k *= .92;
      if (A.tac.ment === 'ofe') k *= 1.06; if (A.tac.ment === 'def') k *= .9; if (D.tac.ment === 'def') k *= .95;
      return k;
    }
    for (let m = 1; m <= 93; m++) {
      if (lv && (m - 1) % SEG === 0) {
        const g = (m - 1) / SEG; if (lv.sl[g] == null) { part = m - 1; break; }
        r = rng(pre.seed + ':g' + g + ':' + lv.sl[g]); const pl = lv.pr && lv.pr[g] || []; const np = [pl.includes(pre.h) ? 1 : 0, pl.includes(pre.a) ? 1 : 0]; const chg = np[0] !== pres[0] || np[1] !== pres[1]; pres = np; if (NEW && chg) reRate(m);
      }
      while (ords.length && ords[0].m <= m) applyOrder(ords.shift(), m);
      if (m === 65 || m === 78) for (const t of T) if (!t.human) aiAdjust(t, m);
      if (m % 5 === 0 || (CT && T.some(t => t.cu === m))) reRate(m);
      const est = t => ({ pos: .05, dir: -.04, con: -.08 })[t.tac.est] || 0;
      let ph = Math.pow(R[0].crea, 3) / (Math.pow(R[0].crea, 3) + Math.pow(R[1].crea, 3)) + est(T[0]) - est(T[1]);
      ph += (pre.neu ? 0 : HOME_P) + (NEW ? PRES_P2 : PRES_P) * (pres[0] - pres[1]);
      ph = clamp(ph, .22, .78); poss[0] += ph; poss[1] += 1 - ph;
      const a = r() < ph ? 0 : 1, A = T[a], D = T[1 - a];
      if (A.on.length && D.on.length) {
        const pp = clamp(.27 * Math.pow(R[a].crea / (.55 * R[1 - a].def + .45 * R[1 - a].prs), 2) * mod(A, D), .08, .75);
        if (r() < pp) attack(a, m, false); else turnover(a, m);
      }
      for (const t of T) if (t.on.length && r() < LES_P) {
        const x = wpick(r, t.on, x => 1.5 - curCond(t, x, m) / 100), n = Math.max(1, 1 + Math.floor(r() * r() * 6) - Math.floor(t.med / 2));
        ev.push({ m, t: 'les', s: t.s, p: x.id, n }); sub(t, x, m); reRate(m);
      }
      if (m === 60 || m === 72 || m === 80) { for (const t of T) if (!t.human || (t.auto && !t.manual)) autoSubs(t, m); reRate(m); }
    }
    const endM = part == null ? 90 : Math.min(90, part);
    T.forEach(t => t.on.forEach(x => { mins[t.s][x.id] = (mins[t.s][x.id] || 0) + Math.max(0, endM - x.from); }));
    // notas
    const rat = {}, rr = rng(pre.seed + 'rat');
    for (const s of [0, 1]) {
      const gf = goals[s], ga = goals[1 - s], res = gf > ga ? .4 : gf < ga ? -.3 : 0;
      for (const pid in mins[s]) {
        if (mins[s][pid] <= 0) continue;
        const pos = lastPos[pid], defl = pos === 'POR' || LINE[pos] === 'D';
        let v = 6.2 + (rr() - .5) * .8 + res;
        for (const e of ev) {
          if (e.p === pid) v += ({ gol: 1, ama: -.2, roja: -1.5, rob: .25, seg: .3, reg: .2, fal: -.1, off: -.1 })[e.t] || 0;
          if (e.a === pid) v += .6;
          if (e.g === pid && e.r === 'par') v += .35;
        }
        if (defl) v += ga === 0 ? .5 : -.2 * ga;
        if (mins[s][pid] < 25) v = 6 + (v - 6) * .5;
        rat[pid] = r1(clamp(v, 3, 10));
      }
    }
    let mvp = null; for (const pid in rat) if (!mvp || rat[pid] > rat[mvp]) mvp = pid;
    const tot = poss[0] + poss[1];
    return { part, ev, mins, rat, mvp, goals, shots, ot, stats, poss: [Math.round(poss[0] / tot * 100), 100 - Math.round(poss[0] / tot * 100)], tac: T.map(t => t.tac), form: T.map(t => t.form) };
  }

  /* ---------- economía (estilo Top Eleven) ---------- */
  const FAC = {
    tie: { n: 'Tienda oficial', d: 'Vende camisetas y bufandas: más merchandising cada jornada.', cost: [5, 11, 20, 36] },
    bar: { n: 'Bares y restaurantes', d: 'Cada espectador gasta más en casa.', cost: [4, 9, 16, 28] },
    park: { n: 'Aparcamiento', d: 'Ingresos extra por cada espectador.', cost: [3, 7, 13, 22] },
    med: { n: 'Centro médico', d: 'Las lesiones duran menos.', cost: [5, 11, 20, 35] },
    ent: { n: 'Ciudad deportiva', d: 'Los entrenamientos dan más experiencia.', cost: [6, 13, 24, 42] },
    can: { n: 'Cantera', d: 'El ojeador encuentra promesas mejores.', cost: [4, 9, 17, 30] }
  };
  // lo que da cada nivel (acumulado) en M€: la tienda en cada jornada de liga; bares y parking en cada partido de liga en casa.
  // Pensado para recuperar la inversión en ~1,2 temporadas el nivel 1 y ~2,5 el nivel 4.
  const FAC_INC = { tie: [0, .3, .79, 1.5, 2.53], bar: [0, .48, 1.28, 2.42, 4.02], park: [0, .36, .99, 1.92, 3.18] };
  const TIX_X = 6; // taquilla, abonos y palcos: cada espectador deja ~6 veces el precio de la entrada
  const MANT = { fac: .01, st: .02 };
  const facLvl = (team, k, now) => { const f = team.fac || {}; let l = f[k] || 0; const b = team.build; if (b && b.k === k && (now || Date.now()) < b.done) l = Math.min(l, b.lvl - 1); return l; };
  // la afición nace pequeña y crece con las victorias (y un poco con cada ampliación del estadio)
  function fansOf(tIdx, team, allDocs) {
    let f = 900;
    for (const d of allDocs) for (const m of d.m) {
      if (m.h !== tIdx && m.a !== tIdx) continue;
      const me = m.h === tIdx ? m.hg : m.ag, op = m.h === tIdx ? m.ag : m.hg;
      f = me > op ? f * 1.03 + 280 : me === op ? f * 1.01 + 80 : f * .995 - 20;
    }
    // un estadio mejor y una tienda oficial atraen más gente
    f *= (1 + .1 * stLvl(team)) * (1 + .04 * facLvl(team, 'tie'));
    return Math.max(400, Math.round(f / 10) * 10);
  }
  function sponsorOffers(team, S, fans) {
    const r = rng('spon' + team.id + S), base = (.25 + fans / 110000) * (S >= 2 ? SPON_X2 : 1), v = S >= 2 ? { v: 2 } : {};
    const names = ['Banco Atlas', 'Telecom Nova', 'Aerolíneas Brisa', 'Seguros Faro', 'Energía Sol', 'Cervezas Montaña', 'Apuestas No', 'Motor Vega', 'Café Origen', 'Tecno Cumbre'].filter(n => n !== 'Apuestas No');
    const pick3 = names.slice().sort(() => r() - .5).slice(0, 3);
    return [
      { id: 'seg', name: pick3[0], tipo: 'Fijo', pm: r1(base * 1.15), pw: 0, ...v },
      { id: 'equ', name: pick3[1], tipo: 'Equilibrado', pm: r1(base * .8), pw: r1(base * .7), ...v },
      { id: 'obj', name: pick3[2], tipo: 'Por victorias', pm: r1(base * .4), pw: r1(base * 1.6), ...v }
    ];
  }
  function ecoOf(tIdx, team, allDocs, S, players) {
    const now = Date.now(), fans = fansOf(tIdx, team, allDocs);
    const stars = (players || team.squad).filter(id => ovr(id, S, team.xp?.[id] || 0) >= 85).length;
    const sp = team.spon && team.spon.s === S ? team.spon : null, spx = sp && S >= 2 && !sp.v ? SPON_X2 : 1; // contratos de la T2 firmados antes del cambio: también ×1,5
    const levels = ['tie', 'bar', 'park', 'med', 'ent', 'can'].reduce((a, k) => a + facLvl(team, k, now), 0);
    const sl = stLvl(team, now);
    return { fans, stars, sl, cap: STADIUM[sl].cap, fair: STADIUM[sl].fair, price: clamp(team.price || STADIUM[sl].fair, 5, 150), bar: facLvl(team, 'bar', now), park: facLvl(team, 'park', now), tie: facLvl(team, 'tie', now), med: facLvl(team, 'med', now), pm: sp ? r2(sp.pm * spx) : 0, pw: sp ? r2(sp.pw * spx) : 0, ...(S >= 2 ? { e2: 1 } : {}), mant: r2(levels * MANT.fac + sl * MANT.st) };
  }
  function matchIncome(eco, home, fill, won, drew, rr) {
    let att = 0, tix = 0, bar = 0, park = 0;
    if (home) {
      // vienen tus aficionados (más si el equipo va bien) según lo justo que sea el precio para tu estadio
      const fair = eco.fair || 45, want = (eco.fans || 900) * (.75 + .35 * fill + .1 * rr) * clamp(Math.pow(fair / eco.price, 1.1), .2, 1.4);
      att = Math.round(Math.min(eco.cap, want) / 10) * 10;
      tix = att * eco.price * (eco.e2 ? TIX_X2 : TIX_X) / 1e6; bar = att * 5 / 1e6 + FAC_INC.bar[eco.bar || 0]; park = att * 1.2 / 1e6 + FAC_INC.park[eco.park || 0];
    }
    const merch = eco.fans * 6 * (1 + .06 * eco.stars) / 1e6 + FAC_INC.tie[eco.tie || 0];
    const PZ = eco.e2 ? PRIZE2 : PRIZE, spon = eco.pm + (won ? eco.pw : 0), tv = eco.e2 ? TV2 : TV, prz = won ? PZ.w : drew ? PZ.d : PZ.l;
    const d = { tix: r2(tix), bar: r2(bar), park: r2(park), merch: r2(merch), spon: r2(spon), tv, prz };
    return { att, d, inc: r2(tix + bar + park + merch + spon + tv + prz) };
  }
  const r2 = x => Math.round(x * 100) / 100;

  /* ---------- preparación y resolución de partidos ---------- */
  // la IA prepara el partido: según la diferencia de nivel y, si el rival es humano, contra la táctica que usa
  function aiTactic(mine, theirs, opp, cx) {
    const a = mine.A + mine.M + mine.D, b = theirs.A + theirs.M + theirs.D;
    const t = { ment: a > b + 6 ? 'ofe' : a < b - 6 ? 'def' : 'equ', press: a > b + 6 ? 'alt' : 'med', est: a < b - 6 ? 'con' : 'mix' };
    if (opp && cx) return cxCounter({ ment: 'equ', press: 'med', est: 'mix', ...opp }, t); // con contrapartidas: la contra exacta de tu último partido
    if (opp) {
      if (opp.ment === 'ofe') { t.est = 'con'; if (t.ment === 'ofe') t.ment = 'equ'; }
      else if (opp.press === 'alt') t.est = 'dir';
      else if (opp.est === 'pos') t.press = 'alt';
      else if (opp.ment === 'def') { t.est = 'pos'; t.press = 'baj'; }
    }
    return t;
  }
  function formHelper(n, prev) {
    const tab = table(n, prev);
    return t => { const row = tab.find(x => x.t === t); const f = row.form.slice(-5); if (!f.length) return { mor: 1, fill: .5 }; const avg = f.reduce((a, x) => a + (x === 'G' ? 3 : x === 'E' ? 1 : 0), 0) / f.length; return { mor: .97 + .02 * avg, fill: avg / 3 }; };
  }
  // la táctica que usó un equipo en su último partido de liga (lo que la IA puede "ojear"; nunca la que tienes puesta ahora)
  function prevTac(allDocs, ti) {
    let best = null, bt = -1;
    for (const d of allDocs || []) (d.pre || []).forEach(p => [p.h, p.a].forEach((x, k) => { if (x === ti && p.side && p.side[k] && p.side[k].tac && (d.at || 0) >= bt) { bt = d.at || 0; best = p.side[k].tac; } }));
    return best;
  }
  // táctica y formación con las que jugó un equipo su último partido (lo único que se ve del rival antes de jugar)
  function prevSeen(allDocs, ti) {
    let best = null, bt = -1;
    for (const d of allDocs || []) (d.pre || []).forEach(p => [p.h, p.a].forEach((x, k) => { if (x === ti && p.side && p.side[k] && p.side[k].tac && (d.at || 0) >= bt) { bt = d.at || 0; best = { tac: p.side[k].tac, form: p.side[k].form }; } }));
    return best;
  }
  function buildPre(cfg, teams, h, a, S, md, state, formOf, seed, allDocs) {
    const side = [h, a].map(t => { const team = teams[t]; const ctx = makeCtx(team, S, state, md); const lin = resolveLineup(team, ctx); return { team, ctx, lin, str: lineStrength(lin, ctx), ...formOf(t) }; });
    return {
      seed, h, a, alt: 1, pb: 1, cx: 1, ...(S >= 2 ? { lz: 2 } : {}), fill: side[0].fill, derby: !!(side[0].team.owner && side[1].team.owner),
      side: side.map((sd, i) => {
        const op = side[1 - i].team, tac = sd.team.owner && sd.team.tac ? { ment: 'equ', press: 'med', est: 'mix', ...sd.team.tac } : aiTactic(sd.str, side[1 - i].str, op.owner ? prevTac(allDocs, [h, a][1 - i]) : null, true);
        const ids = [...sd.lin.xi.filter(Boolean), ...sd.lin.bench], p = {};
        ids.forEach(id => { p[id] = [sd.ctx.ovr(id), Math.round(sd.ctx.cond(id))]; });
        const eco = ecoOf([h, a][i], sd.team, allDocs || [], S);
        const wage = Math.round(sd.team.squad.reduce((acc, id) => acc + wage_(pval(id, S, sd.team.xp?.[id] || 0)), 0) * 100) / 100;
        return { form: sd.lin.form, xi: sd.lin.xi.map(x => x || null), bench: sd.lin.bench, tac, mor: sd.mor, human: !!sd.team.owner, auto: sd.team.tac?.auto !== false, med: eco.med, p, eco, wage };
      })
    };
  }
  const wage_ = v => wage(v);
  function resultFromPre(pre, orders, lv) {
    const res = simCore(pre, orders, lv), hg = res.goals[0], ag = res.goals[1];
    const rr = rng(pre.seed + 'att')();
    const fin = [0, 1].map(s => { const mi = matchIncome(pre.side[s].eco, s === 0, pre.fill, res.goals[s] > res.goals[1 - s], hg === ag, rr); if (pre.derby && res.goals[s] > res.goals[1 - s]) { mi.inc = r2(mi.inc + mi.d.prz); mi.d.prz = r2(mi.d.prz * 2); } return { inc: mi.inc, d: mi.d, wage: pre.side[s].wage, mant: pre.side[s].eco.mant, att: mi.att }; });
    return {
      h: pre.h, a: pre.a, hg, ag, ev: res.ev, min: res.mins, rat: res.rat, mvp: res.mvp, ...(pre.cx ? { cx: 1 } : {}),
      st: { pos: res.poss, sh: res.shots, ot: res.ot, rob: res.stats.rob, fal: res.stats.fal, cor: res.stats.cor, off: res.stats.off }, att: fin[0].att,
      fin, pr: res.tac.map(t => t.press === 'alt'), fm: [pre.side[0].form, pre.side[1].form], fm2: res.form, tc: [pre.side[0].tac, pre.side[1].tac],
      xi: pre.side.map(sd => sd.xi.filter(Boolean)), xs: pre.side.map(sd => sd.xi), sd: pre.seed, v: 2, derby: !!pre.derby, part: res.part
    };
  }
  function simulateMatchday(cfg, teams, prev, S, md, at, allDocs, lv, inj) {
    const n = teams.length, fx = fixtures(n, cfg.seed + ':' + S)[md - 1], state = deriveState(prev, adjOf(teams), inj), formOf = formHelper(n, prev);
    const pre = fx.map(([h, a], k) => ({ ...buildPre(cfg, teams, h, a, S, md, state, formOf, cfg.seed + ':' + S + ':' + md + ':' + k, allDocs), ct: 1 }));
    if (lv) return { season: S, md, at, pre, lv: 1, sl: lv.sl, pr: lv.pr, m: pre.map(p => resultFromPre(p, [], lv)), v: 2 };
    const m = pre.map(p => resultFromPre(p, []));
    return { season: S, md, at, pre, m, v: 2, ...(at >= PENS_FROM ? { pens: m.map((x, k) => x.part == null && x.hg === x.ag ? penaltyShootout(pre[k].seed) : null) } : {}) };
  }
  function simulateFriendly(cfg, teams, h, a, S, prev, seed) {
    const md = prev.length + 1, state = deriveState(prev, adjOf(teams));
    const pre = buildPre(cfg, teams, h, a, S, md, state, formHelper(teams.length, prev), 'amistoso:' + seed, []);
    pre.side.forEach(sd => { sd.eco = { ...sd.eco, pm: 0, pw: 0 }; });
    return { pre, m: resultFromPre(pre, []) };
  }
  // ajustes de tokens (forma recuperada, lesión curada) que guarda cada equipo
  function adjOf(teams) { const boost = {}, heal = {}; for (const t of teams) { Object.assign(boost, t.boost || {}); Object.assign(heal, t.heal || {}); } return { boost, heal }; }

  /* ---------- entrenamiento y ojeador ---------- */
  const FOCUS = { general: { G: 1, D: 1, M: 1, A: 1 }, ataque: { G: .5, D: .6, M: 1.1, A: 1.5 }, defensa: { G: 1.5, D: 1.5, M: .9, A: .6 }, medio: { G: .6, D: .8, M: 1.5, A: .8 } };
  const xpAgeMul = a => a <= 21 ? 1.6 : a <= 24 ? 1.3 : a <= 29 ? 1 : a <= 32 ? .6 : .35; // los jóvenes suben más rápido (entreno y partidos)
  function trainGains(team, S, focus, dayKey) {
    const r = rng('tr' + team.id + dayKey + focus), f = FOCUS[focus] || FOCUS.general, out = {}, fm = 1 + .15 * facLvl(team, 'ent');
    for (const id of team.squad) {
      const p = player(id), a = age(p, S);
      const am = xpAgeMul(a);
      out[id] = Math.round((16 + r() * 14) * am * f[LINE[p.pos]] * fm);
    }
    return out;
  }

  // Experiencia por jugar (sí de Rifi, 16 dic 2026): en todas las competiciones (liga, Copa, Champions, Europa y Supercopa),
  // también para la IA. 10 exp por 90 min (proporcional a los minutos) × la misma ventaja por edad que el entreno,
  // +5 por gol o asistencia y +5 con nota ≥ 7,5. Solo partidos que empiezan desde MXP_FROM; no se guarda: se calcula
  // de los partidos ya jugados (como el dinero), así que nadie la puede tocar y viaja con el jugador si cambia de equipo.
  const MXP_FROM = Date.UTC(2026, 11, 16, 16, 0, 0), MXP_FULL = 10, MXP_GA = 5, MXP_NOTE = 5, MXP_NOTE_MIN = 7.5; // 16 dic 2026, 17:00 en Madrid
  function matchXp(docs) {
    const out = {};
    for (const d of docs || []) {
      if (!d || !d.m || !((d.at || 0) >= MXP_FROM)) continue;
      for (const m of d.m) {
        if (!m || !m.min) continue;
        const ga = {};
        for (const e of m.ev || []) if (e.t === 'gol') { if (e.p) ga[e.p] = (ga[e.p] || 0) + 1; if (e.a) ga[e.a] = (ga[e.a] || 0) + 1; }
        for (const s of [0, 1]) for (const pid in m.min[s] || {}) {
          const mn = m.min[s][pid]; if (!(mn > 0)) continue;
          const x = MXP_FULL * Math.min(1, mn / 90) + MXP_GA * (ga[pid] || 0) + ((m.rat && m.rat[pid] >= MXP_NOTE_MIN) ? MXP_NOTE : 0);
          out[pid] = (out[pid] || 0) + Math.round(x * xpAgeMul(age(player(pid), d.season || 1)));
        }
      }
    }
    return out;
  }
  // tope real: lo más alto que puede llegar a tener desde la temporada S (entreno al máximo + lo que sube por la edad)
  function ceilOvr(id, S) { let c = 0; for (let s = S; s <= S + 8; s++) c = Math.max(c, ovr(id, s, 1e9)); return c; }
  // experiencia de entreno/partidos que hace falta para llegar al tope de entreno (base + exp/100 = potencial)
  const xpCap = p => Math.max(0, Math.ceil(Math.max(p.base, pot(p)) - p.base)) * 100;

  /* ---------- finanzas ---------- */
  // n y jornadas de cada temporada: se sacan de sus propias jornadas (n = 2 × partidos por jornada), no del n actual.
  // Así, al pasar de 8 a 14 equipos (T2, 10 dic 2026), la T1 sigue contando con 8 y 14 jornadas.
  const nOfDocs = (ds, n) => { const d = ds.find(x => x.m && x.m.length); return d ? d.m.length * 2 : n; };
  function finances(tIdx, team, docs, n) {
    let inc = 0, wg = 0, prizes = 0;
    const bySeason = {};
    for (const d of docs) for (const m of d.m) {
      (bySeason[d.season] = bySeason[d.season] || []).push(d);
      if (m.h === tIdx) { inc += m.fin[0].inc; wg += m.fin[0].wage + (m.fin[0].mant || 0); }
      if (m.a === tIdx) { inc += m.fin[1].inc; wg += m.fin[1].wage + (m.fin[1].mant || 0); }
    }
    for (const s in bySeason) {
      const ds = [...new Map(bySeason[s].map(d => [d.md, d])).values()], ns = nOfDocs(ds, n);
      if (ds.length >= 2 * (ns - 1)) { const rank = table(ns, ds).findIndex(x => x.t === tIdx); if (rank >= 0) prizes += prize(rank, ns, +s); }
    }
    const led = (team.ledger || []).reduce((a, x) => a + (+x.amt || 0), 0);
    return { inc: r1(inc), wage: r1(wg), prizes: r1(prizes), ledger: r1(led), cash: r1(START_CASH + inc - wg + prizes + led) };
  }
  // tokens: se ganan jugando y con el premio diario; se gastan en ventajas.
  // T1: victoria 2, derbi 4, empate 1, campeón 20. Desde la T2 (sí de Rifi, 10 dic 2026): victoria 3, derbi 6, campeón 30.
  function tokens(tIdx, team, docs, n) {
    let t = 10; const bySeason = {};
    for (const d of docs) { const T2 = d.season >= 2; (bySeason[d.season] = bySeason[d.season] || new Map()).set(d.md, d); for (const m of d.m) { if (m.h !== tIdx && m.a !== tIdx) continue; const me = m.h === tIdx ? m.hg : m.ag, op = m.h === tIdx ? m.ag : m.hg; t += me > op ? (m.derby ? (T2 ? 6 : 4) : (T2 ? 3 : 2)) : me === op ? 1 : 0; } }
    for (const s in bySeason) { const ds = [...bySeason[s].values()], ns = nOfDocs(ds, n); if (ds.length >= 2 * (ns - 1) && table(ns, ds)[0].t === tIdx) t += +s >= 2 ? 30 : 20; }
    return t + (team.tok || []).reduce((a, x) => a + (+x.n || 0), 0);
  }


  /* ---------- copa eliminatoria ---------- */
  function cupBracket(n, seed) {
    // barajado Fisher-Yates: sort() con comparador aleatorio daba cuadros distintos según el navegador (Chrome 156 ≠ Node)
    const r = rng('copa' + seed), ids = [...Array(n).keys()];
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    let size = 1; while (size < n) size *= 2;
    const slots = [...ids, ...Array(size - n).fill(null)];
    // repartir los huecos (pases directos) de forma alterna
    const pairs = []; for (let i = 0; i < size / 2; i++) pairs.push([slots[i], slots[size - 1 - i]]);
    return { size, rounds: Math.log2(size), first: pairs };
  }
  // Cruces de una ronda de copa: si ya hay documento en Firestore, mandan sus cruces (la fuente de verdad);
  // los pases directos (con null) se quedan en su sitio del cuadro calculado.
  function cupDocPairs(pairs, doc) {
    if (!doc || !Array.isArray(doc.pairs)) return pairs;
    const bye = p => p[0] === null || p[1] === null, games = pairs.filter(p => !bye(p)).length;
    if (games !== doc.pairs.length) return [...doc.pairs.map(p => p.slice()), ...pairs.filter(bye)];
    let q = 0; return pairs.map(p => bye(p) ? p : doc.pairs[q++].slice());
  }
  // Sorteo de la Champions: bombo 1 = clubes de la liga, bombo 2 = europeos. Dos grupos de 4.
  function clDraw(seed, season, qual, euIdx) {
    const r = rng('sorteo' + seed + ':' + season), sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const groups = [[], []], seq = [];
    sh(qual).forEach((t, k) => { const g = k % 2; groups[g].push(t); seq.push({ t, pot: 1, g }); });
    sh(euIdx).forEach(t => { const g = groups[0].length <= groups[1].length ? 0 : 1; groups[g].push(t); seq.push({ t, pot: 2, g }); });
    return { groups, seq };
  }
  // Hora del sorteo: una hora antes de la última jornada de liga que empiece al menos 3 h antes del primer partido.
  function drawTime(firstAt, kicks) {
    let best = -Infinity; for (const k of kicks) { const t = k - 3600000; if (t <= firstAt - 3 * 3600000 && t > best) best = t; }
    return best > -Infinity ? best : firstAt - 2 * 3600000;
  }
  // Ronda (0 = primera) en la que se cruzarían los equipos de los emparejamientos p y q de la primera ronda.
  function cupMeetRound(p, q) { let r = 0; while (p !== q) { p >>= 1; q >>= 1; r++; } return r; }
  function cupRoundName(round, rounds) { const left = rounds - 1 - round; return left === 0 ? 'Final' : left === 1 ? 'Semifinales' : left === 2 ? 'Cuartos' : left === 3 ? 'Octavos' : 'Ronda ' + (round + 1); }
  function penaltyShootout(seed) {
    const r = rng('pens' + seed); let h = 0, a = 0;
    for (let i = 0; i < 5; i++) { if (r() < .76) h++; if (r() < .76) a++; }
    let k = 0; while (h === a && k++ < 20) { const x = r() < .74, y = r() < .74; h += x; a += y; }
    if (h === a) h++;
    return [h, a];
  }
  /* ---------- tanda de penaltis en directo ----------
     Chuta el local primero. 5 por equipo y muerte súbita; los 14 primeros lanzamientos son en directo (9 s cada uno:
     8 para elegir). Elecciones: shot = zona 0-5 (0-2 arriba izq/centro/der, 3-5 abajo), 'bad' (conectado sin elegir) o null (IA);
     dive = 0 izq, 1 centro, 2 der, o null (IA). Mismas elecciones + misma semilla = mismo resultado en todos los móviles. */
  function penSides(pre, m) {
    return [0, 1].map(s => {
      const sd = pre.side[s], on = new Set((sd.xi || []).filter(Boolean)), rate = id => (sd.p && sd.p[id] ? sd.p[id][0] : ovr(id, 1, 0));
      for (const e of m.ev || []) { if (e.s !== s) continue; if (e.t === 'cam') { on.delete(e.q); on.add(e.p); } else if (e.t === 'roja') on.delete(e.p); }
      const ids = [...on], A = id => attrs(id, rate(id));
      let gk = ids.filter(id => player(id).pos === 'POR').sort((x, y) => A(y).por - A(x).por)[0] || ids.slice().sort((x, y) => A(y).por - A(x).por)[0];
      const takers = ids.filter(id => id !== gk).sort((x, y) => A(y).tir - A(x).tir || rate(y) - rate(x));
      return { gk, gkPor: gk ? A(gk).por : 40, takers: takers.length ? takers : [gk], tir: id => A(id).tir };
    });
  }
  const PK_AI_SHOT = [.07, .05, .07, .3, .21, .3], PK_MISS = [.16, .1, .16, .08, .03, .08];
  function penKick(seed, i, tir, por, shot, dive) {
    const r = rng('pk' + seed + ':' + i), pickW = w => { let x = r(), k = 0; while (k < w.length - 1 && (x -= w[k]) > 0) k++; return k; };
    const aiS = shot == null, aiD = dive == null, bad = shot === 'bad';
    let z = aiS ? pickW(PK_AI_SHOT) : bad ? 4 : clamp(shot | 0, 0, 5); const d = aiD ? pickW([.45, .1, .45]) : clamp(dive | 0, 0, 2);
    const col = z % 3, high = z < 3, u = r(), v = r();
    let res;
    if (bad && u < .65) res = v < .3 ? 'palo' : 'fuera';
    else if (!bad && u < PK_MISS[z] * (1.25 - tir / 200)) res = v < .35 ? 'palo' : 'fuera';
    else if (d === col) { const sp = clamp((high ? (col === 1 ? .45 : .36) : (col === 1 ? .72 : .6)) + (por - 75) * .006 - (tir - 75) * .004 + (bad ? .25 : 0), .1, .92); res = v < sp ? 'parada' : 'gol'; }
    else res = 'gol';
    return { z, d, res, aiS, aiD, bad };
  }
  // picks: { [i]: { s, d } }; here: [bool, bool] = míster conectado al final del partido (sin elegir → mal tiro / portero quieto)
  function shootout(pre, m, seed, picks, here) {
    const S = penSides(pre, m), kicks = [], sc = [0, 0], shot = [0, 0], human = [0, 1].map(s => !!(pre.side[s].human)), on = [0, 1].map(s => human[s] && here && here[s]);
    for (let i = 0; i < 40; i++) {
      const s = i % 2, o = 1 - s, n = Math.floor(i / 2), taker = S[s].takers[n % S[s].takers.length], pk = (picks && picks[i]) || {}, live = i < PK_LIVE;
      const sh = live && on[s] ? (pk.s != null ? pk.s : 'bad') : (live && human[s] && pk.s != null ? pk.s : null);
      const dv = live && on[o] ? (pk.d != null ? pk.d : 1) : (live && human[o] && pk.d != null ? pk.d : null);
      const k = penKick(seed, i, S[s].tir(taker), S[o].gkPor, sh, dv);
      if (k.res === 'gol') sc[s]++; shot[s]++;
      kicks.push({ i, s, p: taker, g: S[o].gk, ...k, sc: [sc[0], sc[1]] });
      if (i < 10) { const left = [5 - shot[0], 5 - shot[1]]; if (sc[0] + left[0] < sc[1] || sc[1] + left[1] < sc[0]) break; }
      else if (s === 1 && sc[0] !== sc[1]) break;
    }
    if (sc[0] === sc[1]) sc[0]++; // salvaguarda (40 lanzamientos sin decidir: prácticamente imposible)
    return { kicks, score: sc };
  }
  // opts (desde la T2): { leg: 1 | 2, agg: [[goles en la ida del local de este partido, goles en la ida del visitante], ...] }
  function simulateCupRound(cfg, teams, pairs, S, round, at, state, lv, opts) {
    const formOf = () => ({ mor: 1, fill: .6 }), m = [], pens = [], pres = [], o = opts || {}, meta = { ...(o.leg ? { leg: o.leg } : {}), ...(o.agg ? { agg: o.agg } : {}) };
    pairs.forEach(([h, a], k) => {
      const pre = buildPre(cfg, teams, h, a, S, 999, state, formOf, cfg.seed + ':copa:' + S + ':' + round + ':' + k, []);
      pre.side.forEach(sd => { sd.eco = { ...sd.eco, pm: 0, pw: 0, tie: 0, bar: 0, park: 0 }; sd.wage = 0; sd.eco.mant = 0; }); if (o.neu) pre.neu = 1; // campo neutral (duelos entre amigos)
      const res = resultFromPre(pre, [], lv); m.push(res); pres.push(pre);
      pens.push(lv ? null : pensNeeded(meta, k, res) ? penaltyShootout(pre.seed) : null);
    });
    if (lv) return { season: S, round, at, m, pens, pre: pres, lv: 1, sl: lv.sl, pr: lv.pr, ...meta };
    return { season: S, round, at, m, pens, ...meta };
  }

  /* ---------- Champions: clubes europeos de la IA ---------- */
  const EURO = [['FC Rheinberg', 'RHB', ['#c8102e', '#ffffff'], 'GER'], ['AS Lagunare', 'LAG', ['#1d3f8f', '#000000'], 'ITA'], ['Sporting Alvor', 'ALV', ['#0b7a3e', '#ffffff'], 'POR'], ['Olympique Calanque', 'OCA', ['#57b4e6', '#ffffff'], 'FRA'], ['Dinamo Karpat', 'DKA', ['#1a4fb0', '#ffffff'], 'UKR'], ['Royal Brabant', 'RBR', ['#5a2d82', '#ffffff'], 'BEL'], ['Athletic Thames', 'ATH', ['#e3a21a', '#0a2240'], 'ENG'], ['PSV Maasdal', 'PSM', ['#e2231a', '#ffffff'], 'NED'], ['Celtic Harbour', 'CEH', ['#0e7c3a', '#ffffff'], 'SCO'], ['Galata Bogaz', 'GAB', ['#f2b705', '#a50f15'], 'TUR']];
  const EURO_SQ = ['POR', 'POR', 'DFC', 'DFC', 'DFC', 'DFC', 'LD', 'LI', 'MCD', 'MCD', 'MC', 'MC', 'MC', 'MCO', 'ED', 'EI', 'DC', 'DC'];
  function euroClubs(seed, S, k, level) {
    const r = rng('euro' + seed + S), pool = EURO.slice().sort(() => r() - .5).slice(0, k);
    return pool.map(([name, short, colors], i) => {
      const str = Math.round((level || 84) - 2 + r() * 5);
      const squad = EURO_SQ.map((pos, j) => 'e-' + S + '-' + short + '-' + pos + '-' + j + '-' + clamp(Math.round(str - 3 + r() * 6 - (j > 0 && EURO_SQ[j - 1] === pos ? 3 : 0)), 70, 94));
      return { id: 'eu' + i, idx: null, eu: true, name, short, colors, owner: null, squad, lineup: null, tac: null, xp: {}, stadium: 4, fac: {}, str };
    });
  }
  const CL_RR = [[[0, 1], [2, 3]], [[0, 2], [3, 1]], [[3, 0], [1, 2]]];
  function groupTable(group, docs) {
    const row = {}; group.forEach(t => { row[t] = { t, pj: 0, pts: 0, gf: 0, gc: 0 }; });
    for (const d of docs) d.m.forEach((m, i) => { if (!(m.h in row) || !(m.a in row)) return; const H = row[m.h], A = row[m.a], p = m.hg === m.ag ? pensOf(d, i) : null; H.pj++; A.pj++; H.gf += m.hg; H.gc += m.ag; A.gf += m.ag; A.gc += m.hg; if (m.hg > m.ag || (p && p[0] > p[1])) H.pts += 3; else if (m.hg < m.ag || p) A.pts += 3; else { H.pts++; A.pts++; } });
    return Object.values(row).sort((x, y) => y.pts - x.pts || (y.gf - y.gc) - (x.gf - x.gc) || y.gf - x.gf || group.indexOf(x.t) - group.indexOf(y.t));
  }
  const cupWinner = (doc, k) => { const x = doc.m[k], p = doc.pens[k]; return x.hg > x.ag || (p && p[0] > p[1]) ? x.h : x.a; };
  const formProfile = form => { const w = [0, 0, 0], fm = FMOD[form] || [1, 1, 1]; (FORMS[form] || []).forEach(p => W[p].forEach((v, i) => { w[i] += v; })); return w.map((v, i) => Math.pow(v / K[i], .2) * fm[i]); };
  // minuto de partido (1-94) a partir de los ms transcurridos desde el inicio; el descanso se queda en el 45
  const minAt = ms => { const h1 = 45.5 / 94 * PLAY_MS; if (ms < h1) return Math.max(1, Math.min(45, Math.floor(ms / PLAY_MS * 94) + 1)); if (ms < h1 + HT_MS) return 45; return Math.max(46, Math.min(94, Math.floor((ms - HT_MS) / PLAY_MS * 94) + 1)); };
  // Juego limpio (partidos desde FAIR_FROM): la semilla de cada tramo se sortea como mucho SALT_LEAD_MS antes de que empiece,
  // y una orden solo cuenta desde el primer tramo que aún no podía estar sorteado cuando se dio (con ORD_SKEW_MS de margen
  // por relojes desajustados). Así nadie puede ver el azar de un tramo y luego cambiarlo con una orden.
  const SALT_LEAD_MS = 3000, ORD_SKEW_MS = 2000, FAIR_FROM = Date.UTC(2026, 11, 9), NSEG = Math.floor(92 / SEG), SEG_MS = [];
  const segStartMs = g => { if (SEG_MS[g] != null) return SEG_MS[g]; const m = g * SEG + 1; let lo = 0, hi = MATCH_MS; while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (minAt(mid) >= m) hi = mid; else lo = mid + 1; } return (SEG_MS[g] = lo); };
  const segReady = ms => { let g = 0; while (g < NSEG && segStartMs(g + 1) - SALT_LEAD_MS <= ms) g++; return g; };
  const ordFrom = ms => Math.min(94, (segReady(ms + ORD_SKEW_MS) + 1) * SEG + 1);
  /* ---------- Copa, Champions, Europa League y Supercopa desde la T2 (sí de Rifi, 10 dic 2026) ----------
     Un solo planificador para la web y el bot: calendario, sorteos, cruces, ida y vuelta (global y penaltis en la vuelta),
     grupos, campeones y clubes europeos. La T1 sigue con el formato antiguo (cupBracket, clDraw, euroClubs). */
  // ¿hay penaltis en este partido? ida: nunca; vuelta: si el global queda empatado; partido único: si hay empate
  function pensNeeded(doc, k, x) {
    if (!x || x.part != null) return false;
    if (doc && doc.leg === 1) return false;
    const g = doc && doc.agg && doc.agg[k];
    return g ? x.hg + g[0] === x.ag + g[1] : x.hg === x.ag;
  }
  // ganador de un partido (o de la eliminatoria, si es la vuelta: suma la ida). null si no hay ganador (ida empatada)
  function matchWinner(doc, k) {
    const x = doc && doc.m && doc.m[k]; if (!x) return null;
    const g = (doc.agg && doc.agg[k]) || [0, 0], H = x.hg + g[0], A = x.ag + g[1];
    if (H !== A) return H > A ? x.h : x.a;
    if (doc.leg === 1) return null;
    const p = doc.pens && doc.pens[k]; return p ? (p[0] > p[1] ? x.h : x.a) : null;
  }
  const C2_ON = (S, T) => S >= 2 && T >= 26;
  const g6 = (pre, d0) => [0, 1, 2, 3, 4, 5].map(g => [pre + g, 'Grupos · jornada ' + (g + 1), d0 + 2 * g, 0, 'g', g]);
  // [id de ronda, nombre, día de la temporada, ida(1)/vuelta(2)/único(0), fase, jornada de grupos]
  const C2_PLAN = {
    cup: [['r0', 'Octavos · ida', 4, 1, 'r16'], ['r1', 'Octavos · vuelta', 6, 2, 'r16'], ['r2', 'Cuartos · ida', 10, 1, 'qf'], ['r3', 'Cuartos · vuelta', 12, 2, 'qf'], ['r4', 'Semifinales · ida', 16, 1, 'sf'], ['r5', 'Semifinales · vuelta', 18, 2, 'sf'], ['r6', 'Final', 22, 0, 'f']],
    cl: [...g6('r', 3), ['r6', 'Cuartos · ida', 15, 1, 'qf'], ['r7', 'Cuartos · vuelta', 17, 2, 'qf'], ['r8', 'Semifinales · ida', 19, 1, 'sf'], ['r9', 'Semifinales · vuelta', 21, 2, 'sf'], ['r10', 'Final', 25, 0, 'f']],
    el: [...g6('e', 3), ['e6', 'Semifinales · ida', 15, 1, 'sf'], ['e7', 'Semifinales · vuelta', 17, 2, 'sf'], ['e8', 'Final', 21, 0, 'f']],
    sc: [['sc', 'Supercopa', 26, 0, 'f']]
  };
  const C2_NAME = { cup: 'Copa', cl: 'Champions', el: 'Europa League', sc: 'Supercopa' };
  const C2_COL = { cup: 'copa', cl: 'champions', el: 'champions', sc: 'champions' };
  const RR6 = [...CL_RR, ...CL_RR.map(r => r.map(([a, b]) => [b, a]))]; // grupos de 4 a ida y vuelta
  const shuf = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const tAvg = (t, S) => { const q = (t && t.squad) || []; return q.reduce((a, id) => a + ovr(id, S, t.xp?.[id] || 0), 0) / Math.max(1, q.length); };
  // 10 clubes europeos de la IA: 8 para la Champions (nivel lvlCl) y 2 para la Europa League (lvlEl); idx = n + k
  function euro2(seed, S, n, lvlCl, lvlEl) {
    const r = rng('euro2' + seed + S), pool = shuf(r, EURO).slice(0, 10);
    return pool.map(([name, short, colors], i) => {
      const lvl = i < 8 ? lvlCl : lvlEl, str = Math.round((lvl || 84) - 2 + r() * 5);
      const squad = EURO_SQ.map((pos, j) => 'e-' + S + '-' + short + '-' + pos + '-' + j + '-' + clamp(Math.round(str - 3 + r() * 6 - (j > 0 && EURO_SQ[j - 1] === pos ? 3 : 0)), 70, 94));
      return { id: 'eu' + i, idx: n + i, eu: true, comp: i < 8 ? 'cl' : 'el', name, short, colors, owner: null, squad, lineup: null, tac: null, xp: {}, stadium: 4, fac: {}, str };
    });
  }
  // sorteos (deterministas con la semilla; la web y el bot sacan lo mismo). Se guardan en sorteos/s<S>-cl, -el y -copa.
  function draw2(seed, S, kind, pots) { // pots: listas de equipos; cada grupo recibe uno de cada bombo
    const r = rng('sorteo2:' + kind + ':' + seed + ':' + S), G = pots[0].length, groups = [...Array(G)].map(() => []), seq = [];
    pots.forEach((pot, pi) => shuf(r, pot).forEach((t, g) => { groups[g].push(t); seq.push({ t, pot: pi + 1, g }); }));
    return { groups, seq };
  }
  function cupDraw2(seed, S, byes, others) { // cuadro de 16: los 2 primeros de la temporada anterior pasan directos a cuartos, uno en cada mitad
    const r = rng('sorteo2:copa:' + seed + ':' + S), sh = shuf(r, others), first = []; let k = 0;
    for (let s = 0; s < 8; s++) first.push(s === 0 ? [byes[0], null] : s === 4 ? [byes[1], null] : [sh[k++], sh[k++]]);
    return { first };
  }
  /* estado completo. ctx = { cfg, S, n, T, teams, prevRank (idx por puesto de la temporada anterior), docs: { copa: {id: doc}, champions: {id: doc} },
     sorteos: {id: doc}, rev: doc => bool (partido acabado y visible), dayAt: día => ms (hora de Copa), kicks: [ms de cada jornada de liga] } */
  function comp2(ctx) {
    const { cfg, S, n, T, teams } = ctx, seed = cfg.seed, sx = 's' + S + '-';
    const docOf = (col, rid) => (ctx.docs[col] || {})[sx + rid] || null, sd = k => (ctx.sorteos || {})[sx + k] || null;
    const ranked = (ctx.prevRank || []).filter(i => i < n), rest = [...Array(n).keys()].filter(i => !ranked.includes(i)).sort((a, b) => tAvg(teams[b], S) - tAvg(teams[a], S) || a - b), order = [...ranked, ...rest];
    const avg = l => Math.round(l.reduce((a, i) => a + tAvg(teams[i], S), 0) / Math.max(1, l.length));
    const drawAtCl = drawTime(ctx.dayAt(3), ctx.kicks), drawAtEl = drawAtCl + 15 * 60000, drawAtCup = drawTime(ctx.dayAt(4), ctx.kicks);
    // Champions: 8 de la liga (los 8 primeros de la temporada anterior) + 8 europeos; Europa League: los demás + 2 europeos
    const sCl = sd('cl'), sEl = sd('el'), sCup = sd('copa');
    const clQual = (sCl && sCl.qual) || order.slice(0, 8), elQual = (sEl && sEl.qual) || order.slice(8);
    const lvlCl = (sCl && sCl.lvl) || avg(clQual), lvlEl = (sEl && sEl.lvl) || avg(elQual);
    const euro = euro2(seed, S, n, lvlCl, lvlEl), euCl = euro.slice(0, 8), euEl = euro.slice(8);
    const byStr = l => l.slice().sort((a, b) => b.str - a.str).map(t => t.idx);
    const clD = sCl && sCl.groups ? { groups: sCl.groups, seq: null } : draw2(seed, S, 'cl', [clQual.slice(0, 4), clQual.slice(4, 8), byStr(euCl).slice(0, 4), byStr(euCl).slice(4, 8)]);
    const elD = sEl && sEl.groups ? { groups: sEl.groups, seq: null } : draw2(seed, S, 'el', [elQual.slice(0, 2), elQual.slice(2, 4), elQual.slice(4, 6), byStr(euEl)]);
    const cupByes = (sCup && sCup.byes) || order.slice(0, 2), cupD = sCup && sCup.first ? { first: sCup.first } : cupDraw2(seed, S, cupByes, order.slice(2));
    const all = [...teams, ...euro], at = (day) => ctx.dayAt(day);
    const mk = (comp, row, pairs, extra) => { const [rid, name, day, leg, ph, gi] = row, col = C2_COL[comp], doc = docOf(col, rid), rev = !!(doc && ctx.rev(doc));
      const P = doc && doc.pairs ? doc.pairs : pairs; return { comp, rid, id: sx + rid, col, name, cname: C2_NAME[comp], day, at: doc ? doc.at : at(day), leg, phase: ph, gi, pairs: P, doc, revealed: rev, ready: P.length > 0 && P.every(p => p && p[0] != null && p[1] != null), ...(extra || {}) }; };
    const winOf = (R, h, a) => { if (!R || !R.revealed) return undefined; const k = R.doc.pairs.findIndex(p => p[0] === h && p[1] === a); return k >= 0 ? matchWinner(R.doc, k) : undefined; };
    // eliminatoria a doble partido: ties = [[equipo con la vuelta en casa, el otro]] (undefined = por decidir)
    const twoLeg = (comp, rows, ties) => {
      const r1 = mk(comp, rows[0], ties.map(([x, y]) => [y, x]));
      // global de la ida desde el punto de vista del partido de vuelta: [goles en la ida del local de la vuelta, goles del visitante]
      const agg = r1.revealed ? ties.map(([x, y]) => { const k = r1.doc.pairs.findIndex(p => p[0] === y && p[1] === x), m = k >= 0 ? r1.doc.m[k] : null; return m ? [m.ag, m.hg] : null; }) : null;
      const r2 = mk(comp, rows[1], ties.map(([x, y]) => [x, y]), { agg: agg && agg.every(Boolean) ? agg : null, needs: r1.id });
      if (r2.doc && r2.doc.agg) r2.agg = r2.doc.agg;
      if (!r2.agg) r2.ready = false; // la vuelta necesita la ida jugada
      const winners = ties.map(([x, y]) => winOf(r2, x, y));
      return { r1, r2, winners };
    };
    const groupsOf = (comp, D, pre) => {
      const rounds = C2_PLAN[comp].filter(x => x[4] === 'g').map(row => mk(comp, row, D.groups.flatMap(g => RR6[row[5]].map(([a, b]) => [g[a], g[b]]))));
      const docs = rounds.filter(R => R.revealed).map(R => R.doc), tables = D.groups.map(g => groupTable(g, docs)), done = rounds.every(R => R.revealed);
      return { rounds, tables, done };
    };
    const U = undefined, w = (l, i) => (l ? l[i] : U);
    // ---- Champions
    const clG = groupsOf('cl', clD), tb = clG.tables, pos = (g, p) => clG.done ? tb[g][p].t : U;
    const clQF = twoLeg('cl', C2_PLAN.cl.slice(6, 8), [[pos(0, 0), pos(1, 1)], [pos(1, 0), pos(0, 1)], [pos(2, 0), pos(3, 1)], [pos(3, 0), pos(2, 1)]]);
    const clSF = twoLeg('cl', C2_PLAN.cl.slice(8, 10), [[w(clQF.winners, 0), w(clQF.winners, 2)], [w(clQF.winners, 1), w(clQF.winners, 3)]]);
    const clF = mk('cl', C2_PLAN.cl[10], [[w(clSF.winners, 0), w(clSF.winners, 1)]]), clChamp = clF.revealed ? matchWinner(clF.doc, 0) : null;
    clQF.r2.ph = [['1.º A', '2.º B'], ['1.º B', '2.º A'], ['1.º C', '2.º D'], ['1.º D', '2.º C']]; clQF.r1.ph = clQF.r2.ph.map(p => [p[1], p[0]]);
    clSF.r2.ph = [['Ganador A1-B2', 'Ganador C1-D2'], ['Ganador B1-A2', 'Ganador D1-C2']]; clSF.r1.ph = clSF.r2.ph.map(p => [p[1], p[0]]); clF.ph = [['Ganador semi 1', 'Ganador semi 2']];
    const cl = { qual: clQual, lvl: lvlCl, eu: euCl, groups: clD.groups, seq: clD.seq, tables: tb, groupsDone: clG.done, drawAt: drawAtCl, drawn: !!sCl || clG.rounds.some(R => R.doc),
      rounds: [...clG.rounds, clQF.r1, clQF.r2, clSF.r1, clSF.r2, clF], champ: clChamp, finalist: clChamp != null ? clF.pairs[0].find(t => t !== clChamp) : null, ties: { qf: clQF, sf: clSF } };
    // ---- Europa League
    const elG = groupsOf('el', elD), te = elG.tables, epos = (g, p) => elG.done ? te[g][p].t : U;
    const elSF = twoLeg('el', C2_PLAN.el.slice(6, 8), [[epos(0, 0), epos(1, 1)], [epos(1, 0), epos(0, 1)]]);
    const elF = mk('el', C2_PLAN.el[8], [[w(elSF.winners, 0), w(elSF.winners, 1)]]), elChamp = elF.revealed ? matchWinner(elF.doc, 0) : null;
    elSF.r2.ph = [['1.º A', '2.º B'], ['1.º B', '2.º A']]; elSF.r1.ph = elSF.r2.ph.map(p => [p[1], p[0]]); elF.ph = [['Ganador semi 1', 'Ganador semi 2']];
    const el = { qual: elQual, lvl: lvlEl, eu: euEl, groups: elD.groups, seq: elD.seq, tables: te, groupsDone: elG.done, drawAt: drawAtEl, drawn: !!sEl || elG.rounds.some(R => R.doc),
      rounds: [...elG.rounds, elSF.r1, elSF.r2, elF], champ: elChamp, finalist: elChamp != null ? elF.pairs[0].find(t => t !== elChamp) : null, ties: { sf: elSF } };
    // ---- Copa: octavos (6 eliminatorias y 2 pases directos), cuartos, semis y final
    const F = cupD.first, r16ties = F.map(([x, y]) => (x != null && y != null ? [x, y] : null));
    const r16 = twoLeg('cup', C2_PLAN.cup.slice(0, 2), r16ties.filter(Boolean));
    const slotW = F.map(([x, y], s) => (y == null ? x : (() => { const k = r16ties.filter(Boolean).findIndex(t => t[0] === x && t[1] === y); return r16.winners[k]; })()));
    const qf = twoLeg('cup', C2_PLAN.cup.slice(2, 4), [[slotW[0], slotW[1]], [slotW[2], slotW[3]], [slotW[4], slotW[5]], [slotW[6], slotW[7]]]);
    const sf = twoLeg('cup', C2_PLAN.cup.slice(4, 6), [[w(qf.winners, 0), w(qf.winners, 1)], [w(qf.winners, 2), w(qf.winners, 3)]]);
    const cupF = mk('cup', C2_PLAN.cup[6], [[w(sf.winners, 0), w(sf.winners, 1)]]), cupChamp = cupF.revealed ? matchWinner(cupF.doc, 0) : null;
    qf.r2.ph = [['Ganador 1', 'Ganador 2'], ['Ganador 3', 'Ganador 4'], ['Ganador 5', 'Ganador 6'], ['Ganador 7', 'Ganador 8']]; qf.r1.ph = qf.r2.ph.map(p => [p[1], p[0]]);
    sf.r2.ph = [['Ganador cuartos 1', 'Ganador cuartos 2'], ['Ganador cuartos 3', 'Ganador cuartos 4']]; sf.r1.ph = sf.r2.ph.map(p => [p[1], p[0]]); cupF.ph = [['Ganador semi 1', 'Ganador semi 2']];
    const cup = { byes: cupByes, first: F, drawAt: drawAtCup, drawn: !!sCup || !!r16.r1.doc, rounds: [r16.r1, r16.r2, qf.r1, qf.r2, sf.r1, sf.r2, cupF], champ: cupChamp, finalist: cupChamp != null ? cupF.pairs[0].find(t => t !== cupChamp) : null, ties: { r16, qf, sf }, slotW };
    // ---- Supercopa: campeón de la Champions contra campeón de la Europa League
    const scR = mk('sc', C2_PLAN.sc[0], [[clChamp ?? U, elChamp ?? U]]); scR.ph = [['Campeón de la Champions', 'Campeón de la Europa League']];
    const sc = { rounds: [scR], champ: scR.revealed ? matchWinner(scR.doc, 0) : null };
    const rounds = [...cup.rounds, ...cl.rounds, ...el.rounds, ...sc.rounds].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    return { on: true, euro, all, cl, el, cup, sc, rounds, teamOf: i => all[i] || null };
  }
  G.ENG = { CX_T, CX_F, CX_CAP, CX_RULES, CX_FAM, CX_FBEAT, famOf, cxTacEdge, cxFormEdge, cxCounter, cxOf, prevTac, prevSeen, draftFrom, nOfDocs, pensNeeded, matchWinner, C2_ON, C2_PLAN, C2_NAME, C2_COL, RR6, euro2, draw2, cupDraw2, comp2, tAvg, SALT_LEAD_MS, ORD_SKEW_MS, FAIR_FROM, segStartMs, segReady, ordFrom, ROT_MIN, FAC_INC, TIX_X, MANT, formHelper, fitP, posList, shootout, penKick, MATCH_MS, PEN_MS, PK_INTRO, PK_MS, PK_CHOOSE, PK_LIVE, PENS_FROM, pensOf, PLAY_MS, HT_MS, minAt, ESP, espOf, FDESC, formProfile, clDraw, drawTime, cupMeetRound, DRAW_SHOW: 4 * 60000, SEG, HOME_P, PRES_P, PRES_P2, PRES_R, ORD_R, ORD_MIN, CANT_R, CANT_MIN, penaltyShootout, euroClubs, CL_RR, groupTable, stLvl, DAY, LIVE_MS, BASE_YEAR, START_CASH, STADIUM, POS, LINE, FORMS, COORD, TICKET, fit, rng, hash, player, age, ovr, value, wage, pval, pot, fixtures, draft, freeAgents, deriveState, table, prize, makeCtx, resolveLineup, aiLineup, autoXI, lineStrength, simulateMatchday, simulateFriendly, resultFromPre, buildPre, matchIncome, simCore, attrs, ATR, ATR_N, FAC, facLvl, fansOf, ecoOf, sponsorOffers, tokens, adjOf, trainGains, xpAgeMul, matchXp, MXP_FROM, ceilOvr, xpCap, finances, REAL, r1, cupBracket, cupDocPairs, cupRoundName, simulateCupRound, cupWinner };
})(typeof window !== 'undefined' ? window : globalThis);
