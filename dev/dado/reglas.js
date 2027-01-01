// Dado Loco: reglas puras (las usan la demo y dev/test/dadosim.js). Circuito de 16 casillas: la 0 es la salida y la meta; dar la vuelta sube de nivel.
(function (raiz) {
  'use strict';
  const C = { N: 16, ESCUDO: 1, PAGO: [5, 10, 20], ENTRADA: 5, NIV: [
    { rojas: 1, pr: [['cash', 1, 8], ['forma', 1, 4], ['tok', 1, 2]] },
    { rojas: 2, pr: [['cash', 1, 6], ['cash', 2, 3], ['forma', 1, 2], ['tok', 1, 2]] },
    { oro: 1, rojas: 0, pr: [['cash', 2, 7], ['forma', 2, 2], ['tok', 1, 4], ['plata', 1, 1], ['cura', 1, 1]] },
    { rojas: 3, esc: 1, pr: [['cash', 2, 6], ['cash', 3, 1], ['cura', 1, 2], ['tok', 1, 2]] },
    { rojas: 3, pr: [['cash', 2, 3], ['cash', 3, 4], ['cura', 1, 2], ['tok', 1, 2], ['plata', 1, 1]] },
    { oro: 1, rojas: 0, pr: [['cash', 4, 6], ['cash', 6, 2], ['tok', 2, 4], ['plata', 1, 2], ['oro', 1, 1]] }] };
  const mezcla = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function tablero(n, R) { const c = C.NIV[n], t = []; for (let i = 0; i < c.rojas; i++) t.push({ k: 'roja' }); if (c.esc) t.push({ k: 'escudo' }); c.pr.forEach(([k, v, x]) => { for (let i = 0; i < x; i++) t.push({ k, n: v }); });
    for (let z = 0; z < 50; z++) { mezcla(t, R); const m = t.map(x => x.k === 'roja'); if (!m.slice(0, 1)[0] && !m.some((x, i) => x && m[i + 1])) break; } // sin dos rojas seguidas ni roja en la primera
    return [{ k: 'meta' }, ...t]; }
  const suma = (b, k, n) => { b[k] = (b[k] || 0) + n; return b; };
  const api = { C, tablero, suma }; if (typeof module !== 'undefined') module.exports = api; else raiz.DADO = api;
})(typeof window !== 'undefined' ? window : globalThis);
