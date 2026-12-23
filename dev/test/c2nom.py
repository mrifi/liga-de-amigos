# Nombre y premios de cada partido de copa (Copa y Champions repiten ids de ronda). Juega la T2 como c2.py.
# T2 con 14 equipos y las competiciones nuevas (Copa, Champions, Europa League y Supercopa a ida y vuelta), jugada entera en la vista previa.
# Uso: sh dev/test/preview.sh && python3 dev/test/c2nom.py
import asyncio, json, sys
from playwright.async_api import async_playwright
CL = "document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = await b.new_page(viewport={'width': 400, 'height': 860}); errs = []
    pg.on('pageerror', lambda e: errs.append((str(e) + ' | ' + (e.stack or ''))[:600])); warns = []; pg.on('console', lambda m: warns.append(m.text[:400]) if m.type in ('warning', 'error') else None)
    await pg.goto('http://localhost:8766/preview.html'); await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()"); await pg.wait_for_timeout(1500)
    await pg.evaluate(CL + "document.querySelector('[data-act=claim]').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("""async () => { const T = window.__t, E = T.E, db = await window.claude.use('db');
      const now = Date.now(), fk = now - 40 * 86400000; await db.doc('liga/config').update({ seed: 'zzzz', firstKick: fk, season: 1, cupOff: -18000000 });
      await new Promise(r => setTimeout(r, 600));
      const cfg = T.S.cfg, teams = T.D.teams, all = [];
      for (let md = 1; md <= 14; md++) { const d = E.simulateMatchday(cfg, teams, all.slice(), 1, md, fk + (md - 1) * 86400000, all.slice()); d.fin = true; all.push(d); await db.doc('jornadas/s1-m' + md).set(d); }
      await db.doc('liga/config').update({ season: 2, firstKick: now + 2 * 86400000, seed: '8qq2bt7z' }); }""")
    for i in range(20):
      await pg.wait_for_timeout(800)
      if await pg.evaluate("!!__t.D && __t.D.teams.length === 14"): break
    print('ampliada', await pg.evaluate("__t.S.cfg.n"))
    # ahora la T2 ya empezó hace 26,2 días: la web juega todo (liga, sorteos y copas) tick a tick
    await pg.evaluate("(async()=>{const db=await window.claude.use('db');await db.doc('liga/config').update({firstKick:Date.now()-26.2*86400000});})()")
    last = -1
    for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 400):
      await pg.wait_for_timeout(1500)
      st = await pg.evaluate("""() => { const T = __t, D = T.D; if (!D) return null; return { jor: D.cur.length, copa: Object.keys(T.S.cupRaw).filter(k => k.startsWith('s2-')).length, ch: Object.keys(T.S.clRaw).filter(k => k.startsWith('s2-')).length, sort: Object.keys(T.S.sorteos || {}).length }; }""")
      tot = (st['jor'] + st['copa'] + st['ch']) if st else -1
      if i % 10 == 0: print(i, st)
      if st and st['jor'] >= 26 and st['copa'] >= 7 and st['ch'] >= 21: break
      if tot == last and i > 60 and i % 30 == 0: print('parado?', st)
      last = tot
    await pg.wait_for_timeout(3000)
    res = await pg.evaluate("""() => { const T = __t, D = T.D, E = T.E, st = T.c2(), nm = i => i == null ? null : T.teamByIdx(i).name;
      return { champ: { copa: nm(st.cup.champ), cl: nm(st.cl.champ), el: nm(st.el.champ), sc: nm(st.sc.champ) }, byes: st.cup.byes.map(nm), clGroups: st.cl.groups.map(g => g.map(nm)), elGroups: st.el.groups.map(g => g.map(nm)),
        pendientes: st.rounds.filter(R => !R.revealed).map(R => R.id), money: D.teams.map((t, i) => T.c2Money(i)), aw: D.teams.map((t, i) => T.awards(i)), fin: D.teams.map((t, i) => D.fin(i).cash), tok: D.teams.map((t, i) => D.tok(i)),
        inj: D.inj.length, legs: Object.values(T.S.cupRaw).filter(d => d.season === 2).map(d => [d.rid, d.leg, !!d.agg, (d.pens || []).filter(Boolean).length]) }; }""")
    print(json.dumps(res, ensure_ascii=False, indent=0)[:3500])
    # cada partido de copa abre con el nombre y los premios de SU competición (Copa y Champions repiten ids de ronda: r0…r6)
    malo = await pg.evaluate("""async () => { const T = __t, st = T.c2(), out = [], me = T.D.myIdx, w = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const vis = {};
      for (const R of st.rounds) { if (!R.doc || !R.doc.m) continue; const k = R.doc.m.findIndex(m => m && (m.h === me || m.a === me)); const kk = k < 0 ? 0 : k; if (!R.doc.m[kk]) continue;
        document.querySelectorAll('.smov,.mvov').forEach(x => x.remove()); await T.ACT.c2match(R.col + '|' + R.id + '|' + kk); await w(150);
        const t = (document.querySelector('.sm-top') || {}).textContent || ''; n++; (vis[R.comp] = vis[R.comp] || []).push(R.rid + ': ' + t.trim().slice(0, 60)); if (!t.includes(R.cname) || !t.includes(R.name)) out.push([R.comp, R.id, t]); }
      return { n, out, vis }; }""")
    print('rondas', json.dumps(malo, ensure_ascii=False)[:2600])
    # panel final con el dinero: vuelta de una ronda de Copa
    fin = await pg.evaluate("""async () => { const T = __t, st = T.c2(), me = T.D.myIdx, w = ms => new Promise(r => setTimeout(r, ms)), res = [];
      for (const comp of ['cup', 'cl', 'el']) { const R = st.rounds.find(R => R.comp === comp && R.doc && R.doc.m && R.doc.m.some(m => m && (m.h === me || m.a === me))); if (!R) continue; const k = R.doc.m.findIndex(m => m && (m.h === me || m.a === me));
        document.querySelectorAll('.smov,.mvov').forEach(x => x.remove()); await T.ACT.c2match(R.col + '|' + R.id + '|' + k); await w(200); const b = document.querySelector('.sm-act .btn'); if (b) b.click(); await w(1500);
        const r = document.querySelector('.mvov input[type=range]'); if (r) { r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); } await w(6000);
        res.push([comp, R.id, ((document.querySelector('.mv-endl') || {}).textContent || 'sin panel').slice(0, 160)]); } return res; }""")
    print('panel', json.dumps(fin, ensure_ascii=False)); await pg.screenshot(path='/tmp/c2_panel.png')
    print('errs', errs[:6]); print('warns', warns[:12]); await b.close()
asyncio.run(main())
