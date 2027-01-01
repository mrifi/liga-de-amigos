// El Jugadón: reglas puras (las usan la demo y la simulación dev/test/jugsim.js)
(function (raiz) {
  'use strict';
  const C = {
    N: 12, META: 13, PASE: 5, PAGO: [5, 10], ENTRADA: 5, REGATES: 1,
    CAMPOS: [
      { n: 'El barrio', riv: 2, pr: [['cash', 1], ['cash', 2], ['forma', 1], ['tok', 1]], fin: [['cash', 1]] },
      { n: 'El estadio', riv: 3, pr: [['cash', 2], ['cash', 3], ['forma', 1], ['tok', 1]], fin: [['tok', 1]] },
      { n: 'La gran final', riv: 4, pr: [['cash', 3], ['cash', 4], ['cura', 1], ['tok', 1]], fin: [['cash', 3]] }
    ]
  };
  const mezcla = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // adónde irá cada rival después de tu pase: un paso en su sentido; si hay pared u otro rival, da la vuelta; si tampoco puede, se queda
  function plan(riv) {
    const oc = new Set(riv.map(r => r.x)), out = [];
    for (const r of riv) {
      const libre = x => x >= 3 && x <= C.N && !oc.has(x); let d = r.d;
      if (!libre(r.x + d)) d = -d;
      const x = libre(r.x + d) ? r.x + d : r.x; oc.add(x); out.push({ id: r.id, x, d, q: x === r.x });
    }
    return out;
  }
  function campo(f, R) {
    const c = C.CAMPOS[f], h = mezcla([4, 5, 6, 7, 8, 9, 10, 11, 12], R), riv = h.slice(0, c.riv).map((x, i) => ({ id: i, x, d: R() < .5 ? 1 : -1 })), cas = Array(C.N + 2).fill(null);
    const lib = mezcla([...Array(C.N)].map((_, i) => i + 1).filter(x => !riv.some(r => r.x === x)), R), pr = mezcla(c.pr.slice(), R);
    pr.slice(0, 3).forEach((p, i) => { cas[lib[i]] = { k: p[0], n: p[1] }; }); cas[lib[3]] = { k: 'pared' };
    return { f, pos: 0, riv, cas, mano: mezcla([1, 2, 3, 4, 5], R).slice(0, 3) };
  }
  // qué pasa si juegas la carta i: destino, rival que te la quita (ya está ahí o llega después) y premio
  function mira(s, i) {
    const to = Math.min(C.META, s.pos + s.mano[i]); if (to === C.META) return { to, meta: true };
    const cas = s.cas[to], pared = !!cas && cas.k === 'pared', ya = s.riv.find(r => r.x === to), ll = pared ? null : plan(s.riv).find(r => r.x === to);
    return { to, pared, pr: cas && !pared ? cas : null, rob: ya ? ya.id : ll ? ll.id : null, llega: !ya && !!ll };
  }
  // aplica el pase (la carta usada se cambia por un número que no tengas)
  function juega(s, i, R) {
    const m = mira(s, i), c = s.mano[i], sig = m.pared || m.meta ? s.riv.map(r => ({ ...r })) : plan(s.riv), q = [1, 2, 3, 4, 5].filter(x => !s.mano.includes(x));
    s.pos = m.to; s.mano[i] = q[R() * q.length | 0]; if (m.pr || m.pared) s.cas[m.to] = null; s.riv = sig.map(r => ({ id: r.id, x: r.x, d: r.d }));
    return { ...m, c, antes: null };
  }
  const quita = (s, id) => { s.riv = s.riv.filter(r => r.id !== id); };
  const suma = (b, k, n) => { b[k] = (b[k] || 0) + n; return b; };
  const por = (b, x) => { const o = {}; for (const k in b) { const v = x < 1 ? Math.ceil(b[k] * x) : b[k] * x; if (v) o[k] = v; } return o; };
  const api = { C, plan, campo, mira, juega, quita, suma, por };
  if (typeof module !== 'undefined') module.exports = api; else raiz.JUG = api;
})(typeof window !== 'undefined' ? window : globalThis);
