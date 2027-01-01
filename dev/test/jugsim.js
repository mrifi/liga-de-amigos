// Simula El Jugadón con las mismas reglas de la demo. Uso: node dev/test/jugsim.js [partidas]
const J = require('../jugadon/reglas.js'), N = +process.argv[2] || 40000, R = Math.random, V = { tok: 1, cash: .5, forma: .5, cura: 1 };
const val = b => Object.entries(b).reduce((a, [k, n]) => a + V[k] * n, 0), mal = m => m.rob != null;
const clon = s => ({ ...s, riv: s.riv.map(r => ({ ...r })), cas: s.cas.slice(), mano: s.mano.slice() });
// calidad de una posición mirando h pases más (el jugador ve las cartas que le quedan, no la que entra)
function val2(s, h, B) { let best = -B; for (let i = 0; i < 3; i++) { if (s.mano[i] == null) continue; const m = J.mira(s, i); let v = m.meta ? 1.5 : mal(m) ? -B : (m.pr ? V[m.pr.k] * m.pr.n : 0) + (m.pared ? .4 : 0); if (!m.meta && !mal(m) && h > 0) { const t = clon(s); const riv = m.pared ? t.riv : J.plan(t.riv); t.pos = m.to; t.cas[m.to] = null; t.mano[i] = null; t.riv = riv; v += t.mano.some(x => x != null) ? .9 * val2(t, h - 1, B) : 0; } best = Math.max(best, v); } return best; }
function elige(s, modo, B) { if (modo === 'azar') return R() * 3 | 0; const o = [0, 1, 2].map(i => { const m = J.mira(s, i); let v = m.meta ? 1.5 : mal(m) ? -B : (m.pr ? V[m.pr.k] * m.pr.n : 0) + (m.pared ? .4 : 0) - .02 * s.mano[i]; if (modo === 'bueno' && !m.meta && !mal(m)) { const t = clon(s), riv = m.pared ? t.riv : J.plan(t.riv); t.pos = m.to; t.cas[m.to] = null; t.mano[i] = null; t.riv = riv; v += .9 * val2(t, 1, B); } return v; }); return o.indexOf(Math.max(...o)); }
function partida(modo, hasta, paga) {
  let b = {}, reg = J.C.REGATES, pag = 0, coste = 0, pases = 0;
  for (let f = 0; f < 3; f++) {
    const s = J.campo(f, R);
    while (s.pos < J.C.META) { const m = J.juega(s, elige(s, modo, 3 + val(b)), R); pases++; if (m.rob != null) { if (reg) reg--; else if (pag < paga) coste += J.C.PAGO[pag++]; else return { b: {}, coste, fin: 'robo', f, pases }; J.quita(s, m.rob); } if (m.pr) J.suma(b, m.pr.k, m.pr.n); }
    J.C.CAMPOS[f].fin.forEach(p => J.suma(b, p[0], p[1])); if (f + 1 === hasta) return { b, coste, fin: 'cobra', f, pases };
  }
  const g = R() < .75; return { b: J.por(b, g ? 2 : .5), coste, fin: g ? 'gol' : 'fallo', f: 3, pases };
}
function run(t, ...a) { let v = 0, tk = 0, c = 0, ps = 0, w = {}; for (let i = 0; i < N; i++) { const r = partida(...a); v += val(r.b); tk += r.b.tok || 0; c += r.coste; ps += r.pases; w[r.fin] = (w[r.fin] || 0) + 1; } console.log(t.padEnd(38), 'valor', (v / N).toFixed(2), '| tokens', (tk / N).toFixed(2), '- pagados', (c / N).toFixed(2), '=', ((tk - c) / N).toFixed(2), '| pases', (ps / N).toFixed(1), '|', Object.entries(w).map(([k, n]) => k + ' ' + (n / N * 100).toFixed(0) + '%').join(' ')); }
run('al azar', 'azar', 9, 0); for (const m of ['normal', 'bueno']) { run(m + ', cobra tras campo 1', m, 1, 0); run(m + ', cobra tras campo 2', m, 2, 0); run(m + ', hasta el penalti', m, 9, 0); run(m + ', hasta el final pagando', m, 9, 2); }
