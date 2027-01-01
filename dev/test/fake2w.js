// servidor de mentira (SharedWorker) de fake2.js: documentos con versión, como Firestore
const db = {}, ver = {}, lease = {}, ps = []; let off = 0;
const avisa = () => ps.forEach(p => p.postMessage({ k: 'cambio' }));
onconnect = e => { const p = e.ports[0]; ps.push(p); p.postMessage({ k: 'off', off }); p.onmessage = ({ data: m }) => { const r = x => p.postMessage({ id: m.id, r: x });
  if (m.op === 'todo') return r([db, off]); if (m.op === 'salta') { off += m.ms; ps.forEach(q => q.postMessage({ k: 'off', off })); return r(1); }
  if (m.op === 'lee') return r(m.ps.map(x => [x in db ? db[x] : null, ver[x] || 0]));
  if (m.op === 'lease') { const l = lease[m.p], n = Date.now() + off; if (l && l.exp > n && l.h !== m.h) return r(false); lease[m.p] = { h: m.h, exp: n + (m.ttl || 5000) }; return r(true); }
  if (m.op === 'escribe') { if (m.vs && m.ps.some((x, i) => (ver[x] || 0) !== m.vs[i])) return r(false); m.ps.forEach((x, i) => { const d = m.ds[i]; if (d === undefined || d === null) { if (m.borra) { delete db[x]; ver[x] = (ver[x] || 0) + 1; } return; } db[x] = m.entero ? d : { ...(db[x] || {}), ...d }; ver[x] = (ver[x] || 0) + 1; }); r(true); return avisa(); } }; };
