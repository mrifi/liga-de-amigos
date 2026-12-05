// Comprueba que cierre.mjs da lo mismo que la web: recalcula todos los partidos ya cerrados de una liga
// (jornadas, copa y champions) y compara m y pens con lo guardado. Solo lee. Uso: node test-cierre.mjs [CÓDIGO]
import fs from 'node:fs';
import vm from 'node:vm';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, getDocs, collection } from 'firebase/firestore';
import { makeCierre } from './cierre.mjs';

const code = process.argv[2] || '7L4BPQ', ST = JSON.parse(fs.readFileSync(process.env.STATE_F || '/data/state.json', 'utf8'));
const ctx = { console, Math, Date, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync('./game/' + f, 'utf8'), ctx, { filename: f });
const E = ctx.ENG, C = makeCierre(E);
const fcCtx = {}; vm.createContext(fcCtx); vm.runInContext(fs.readFileSync('./game/firebase-config.js', 'utf8').replace('export const FIREBASE_CONFIG =', 'FC ='), fcCtx);
const app = initializeApp(fcCtx.FC), auth = getAuth(app), db = getFirestore(app);
await signInWithEmailAndPassword(auth, ST.cred.email, ST.cred.pass);
const dec = d => { if (!d) return d; const o = {}; for (const k in d) { const v = d[k]; if (typeof v === 'string') { try { o[k] = JSON.parse(v); } catch (e) { o[k] = v; } } else o[k] = v; } return o; };
const all = async name => Object.fromEntries((await getDocs(collection(db, 'ligas/' + code + '/' + name))).docs.map(d => [d.id, dec(d.data())]));
const [teams, orders0, vivo] = await Promise.all([all('equipos'), all('ordenes'), all('vivo')]);
const orders = Object.fromEntries(Object.entries(orders0).filter(([, o]) => o && o.list));
const out = { ok: 0, mal: [], conPenaltis: [], sinLv: 0, total: 0 };
for (const [cc, col] of [['jor', 'jornadas'], ['cup', 'copa'], ['cl', 'champions']]) {
  for (const [id, d] of Object.entries(await all(col))) {
    if (!d || !d.fin || !d.pre || !d.m) continue;
    out.total++; if (!d.lv) out.sinLv++;
    const upd = C.closeUpd({ ...d, fin: false, pens: undefined }, cc, vivo[col + '_' + id] || null, orders, teams, Date.now());
    const sm = JSON.stringify(upd.m) === JSON.stringify(d.m), sp = JSON.stringify(upd.pens ?? null) === JSON.stringify(d.pens ?? null);
    if ((d.pens || []).some(Boolean)) out.conPenaltis.push(`${col}/${id}: guardado ${JSON.stringify(d.pens)} · bot ${JSON.stringify(upd.pens)}`);
    if (sm && sp) out.ok++;
    else out.mal.push({ doc: col + '/' + id, at: new Date(d.at).toISOString(), m: sm, pens: sp, lv: !!d.lv, pb: d.pre.map(p => p.pb || 0).join(''),
      dif: d.m.map((x, k) => JSON.stringify([x.hg, x.ag]) === JSON.stringify([upd.m[k].hg, upd.m[k].ag]) ? null : `${k}: ${x.hg}-${x.ag} vs ${upd.m[k].hg}-${upd.m[k].ag}`).filter(Boolean) });
  }
}
console.log(JSON.stringify(out, null, 1));
process.exit(0);
