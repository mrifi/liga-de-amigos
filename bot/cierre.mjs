// Cierre de partidos en el bot: la misma cuenta que hace la web en finalize() (dev/liga/app.js).
// Copiado de app.js: withVivo, ordKey/ordersFor, pkPicksOf, pkHere, pkSeed, lvOf y resolveDoc, penaltis incluidos.
// Tiene que dar EXACTAMENTE lo mismo que la web: si cambias algo allí, cámbialo aquí y pasa bot/test-cierre.mjs.
// Desde la T2 los penaltis siguen E.pensNeeded (ida sin penaltis; vuelta, solo si el global queda empatado), igual que resolveDoc de app.js.
export function makeCierre(E) {
  const MAXSEG = Math.floor(92 / E.SEG);
  // las semillas, la presencia y las elecciones de penaltis del directo van en vivo/<colección>_<id>
  const withVivo = (d, v) => { if (!(v && d && d.lv)) return d; const pkraw = {}; for (const f in v) if (f.startsWith('pk_')) pkraw[f] = v[f]; return { ...d, sl: { ...(d.sl || {}), ...(v.sl || {}) }, pr: { ...(d.pr || {}), ...(v.pr || {}) }, pkraw }; };
  const ordKey = (col, doc, ti) => col === 'jor' ? 's' + doc.season + '-m' + doc.md + '-t' + ti : col + '-s' + doc.season + '-r' + doc.round + '-t' + ti;
  function ordersFor(doc, k, col, orders) {
    const p = doc.pre[k], out = [];
    const ordMin = x => (doc.at || 0) >= E.FAIR_FROM && doc.lv && x.t ? Math.max(x.m, E.ordFrom(x.t - doc.at)) : x.m; // igual que ordMin de app.js
    [p.h, p.a].forEach((ti, s) => { const o = orders[ordKey(col, doc, ti)]; if (o && o.list) o.list.forEach(x => out.push({ ...x, s, m: ordMin(x) })); });
    return out;
  }
  const pkStartAt = (at0, i) => at0 + E.PK_INTRO + i * E.PK_MS;
  function pkPicksOf(doc, k, teams) {
    const out = {}, pre = doc.pre[k], at0 = doc.at + E.MATCH_MS, own = [pre.h, pre.a].map(i => (teams['t' + i] || {}).owner || null);
    for (const f in doc.pkraw || {}) {
      const [, kk, ii, role] = f.split('_'); if (+kk !== k) continue; const i = +ii, x = doc.pkraw[f]; if (!x || i >= E.PK_LIVE) continue;
      const side = i % 2, by = role === 's' ? own[side] : own[1 - side];
      if (!by || x.by !== by || x.t > pkStartAt(at0, i) + E.PK_CHOOSE + 1500) continue;
      (out[i] = out[i] || {})[role] = x.v;
    }
    return out;
  }
  const pkHere = (doc, k, lv) => { const pr = (lv && lv.pr && lv.pr[MAXSEG]) || [], p = doc.pre[k]; return [pr.includes(p.h), pr.includes(p.a)]; };
  const pkSeed = (doc, k, lv) => doc.pre[k].seed + ':' + lv.sl[MAXSEG];
  function lvOf(doc, now) {
    const sl = { ...(doc.sl || {}) };
    if (now >= doc.at + E.MATCH_MS) for (let i = 0; i <= MAXSEG; i++) if (sl[i] == null) sl[i] = 'z' + i;
    return { sl, pr: doc.pr || {} };
  }
  function resolveDoc(doc, col, orders, teams, now) {
    if (!doc.pre || doc.fin) return doc;
    const lv = doc.lv ? lvOf(doc, now) : null;
    let changed = false;
    const m = doc.pre.map((p, k) => {
      const ords = ordersFor(doc, k, col, orders); if (!ords.length && !lv) return doc.m[k];
      changed = true; return E.resultFromPre(p, ords, lv);
    });
    if (!changed) return doc;
    const out = { ...doc, m };
    if (lv && (col !== 'jor' || (doc.at || 0) >= E.PENS_FROM)) out.pens = m.map((x, k) => E.pensNeeded(doc, k, x) ? ((doc.at || 0) >= E.PENS_FROM ? E.shootout(doc.pre[k], x, pkSeed(doc, k, lv), pkPicksOf(doc, k, teams), pkHere(doc, k, lv)).score : E.penaltyShootout(doc.pre[k].seed + ':' + lv.sl[MAXSEG])) : null);
    return out;
  }
  // lo que escribe la web al cerrar: { m, fin: true } y, si toca, los penaltis
  // fresh: documento del partido sin cerrar; vivo: vivo/<col>_<id> (o null); orders: ordenes/* por id; teams: equipos/* por id
  function closeUpd(fresh, cc, vivo, orders, teams, now = Date.now()) {
    const res = resolveDoc(withVivo(fresh, vivo), cc, orders, teams, now), upd = { m: res.m, fin: true };
    if ((cc !== 'jor' || (fresh.at || 0) >= E.PENS_FROM) && res.pens) upd.pens = res.pens;
    return upd;
  }
  return { closeUpd, MAXSEG };
}
