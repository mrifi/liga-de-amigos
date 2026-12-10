# Ampliación a 14 equipos en la T2 (10 dic 2026): la T1 (8 equipos) sigue contando igual, se crean t8-t13,
# calendario de 26 jornadas, bienvenida, venta rápida, sobres y premio diario nuevos.
# Uso: sh dev/test/preview.sh && python3 dev/test/exp.py
import asyncio, json
from playwright.async_api import async_playwright
CL = "document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
DAY = 86400000

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = await b.new_page(viewport={'width': 400, 'height': 860}); errs = []
    pg.on('pageerror', lambda e: errs.append((str(e) + ' | ' + (e.stack or ''))[:500]))
    await pg.goto('http://localhost:8766/preview.html'); await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()"); await pg.wait_for_timeout(1500)
    await pg.evaluate(CL + "document.querySelector('[data-act=claim]').click()"); await pg.wait_for_timeout(500)
    # T1 completa (8 equipos, 14 jornadas) con el motor, en el pasado, y la T2 a punto de empezar dentro de 2 días
    await pg.evaluate("""async () => { const T = window.__t, E = T.E, db = await window.claude.use('db');
      const now = Date.now(), fk = now - 20 * 86400000; await db.doc('liga/config').update({ seed: 'zzzz', firstKick: fk, season: 1 });
      await new Promise(r => setTimeout(r, 600));
      const cfg = T.S.cfg, teams = T.D.teams, all = [];
      for (let md = 1; md <= 14; md++) { const d = E.simulateMatchday(cfg, teams, all.slice(), 1, md, fk + (md - 1) * 86400000, all.slice()); d.fin = true; all.push(d); await db.doc('jornadas/s1-m' + md).set(d); }
      await db.doc('liga/config').update({ season: 2, firstKick: now + 2 * 86400000 }); }""")
    await pg.wait_for_timeout(1500)
    before = await pg.evaluate("""() => { const D = __t.D; return { n: D.n, total: D.total, fin: D.teams.map((t, i) => D.fin(i).cash), prizes: D.teams.map((t, i) => D.fin(i).prizes), tok: D.teams.map((t, i) => D.tok(i)) }; }""")
    await pg.evaluate("(async()=>{const db=await window.claude.use('db');await db.doc('liga/config').update({seed:'8qq2bt7z'});})()")
    print('antes  n', before['n'], 'total', before['total']); print('  caja', before['fin']); print('  premios', before['prizes']); print('  tokens', before['tok'])
    # la ampliación la hace el tick de la app (acción periódica); esperamos
    for i in range(20):
      await pg.wait_for_timeout(1000)
      n = await pg.evaluate("__t.S.cfg.n")
      if n == 14 and await pg.evaluate("!!__t.D && __t.D.teams.length === 14"): break
    after = await pg.evaluate("""() => { const D = __t.D, E = __t.E; return { n: D.n, total: D.total, cfg: __t.S.cfg.expanded, fin: D.teams.map((t, i) => D.fin(i).cash), prizes: D.teams.map((t, i) => D.fin(i).prizes), tok: D.teams.map((t, i) => D.tok(i)),
      nuevos: D.teams.slice(8).map(t => { const o = t.squad.map(id => E.ovr(id, 2, 0)).sort((a, b) => b - a); return [t.id, t.name, t.short, t.squad.length, (o.slice(0, 11).reduce((a, b) => a + b, 0) / 11).toFixed(1), E.player(t.squad[0]).name, t.nuevo]; }) }; }""")
    print('despues n', after['n'], 'total', after['total'], after['cfg'])
    print('  caja', after['fin']); print('  premios', after['prizes']); print('  tokens', after['tok'])
    for x in after['nuevos']: print('  ', x)
    print('T1 igual (caja, premios, tokens t0-t7):', after['fin'][:8] == before['fin'], after['prizes'][:8] == before['prizes'], after['tok'][:8] == before['tok'], 'nuevos con 40/0/10:', after['fin'][8:] == [40]*6, after['prizes'][8:] == [0]*6, after['tok'][8:] == [10]*6)
    cal = await pg.evaluate("""() => { const D = __t.D, S = __t.S, fk = S.cfg.firstKick, d = t => Math.round((t - fk) / 86400000) + 1;
      const cs = __t.clState && null; const b = __t.E.cupBracket(D.n, S.cfg.seed + ':' + D.Sx);
      return { cupRounds: b.rounds, fx: D.fx.length, perMd: D.fx[0].length, home: (() => { const h = Array(14).fill(0); D.fx.forEach(r => r.forEach(([a]) => h[a]++)); return h.join(','); })() }; }""")
    print('calendario', cal)
    # rondas de Copa (días desde el primer partido)
    cupd = await pg.evaluate("""() => { const D = __t.D, fk = __t.S.cfg.firstKick; const R = __t.E.cupBracket(D.n, __t.S.cfg.seed + ':' + D.Sx).rounds; const T = D.total, step = 4 * R <= T - 3 ? 4 : 2; return [...Array(R).keys()].map(r => Math.min(T, 4 + step * r)); }""")
    print('dias de Copa', cupd)
    # una jornada de la T2 con 14: 7 partidos y la economía nueva
    j1 = await pg.evaluate("""() => { const T = __t, E = T.E, D = T.D; const d = E.simulateMatchday(T.S.cfg, D.teams, [], 2, 1, Date.now(), D.all);
      return { partidos: d.m.length, e2: d.pre.every(p => p.side.every(s => s.eco.e2 === 1)), fin: d.m.slice(0, 3).map(m => [m.hg + '-' + m.ag, m.fin[0].d, m.fin[1].d]) }; }""")
    print('J1 T2', json.dumps(j1, ensure_ascii=False)[:900])
    t1 = await pg.evaluate("""() => { const T = __t, E = T.E, D = T.D; const d = D.all.find(x => x.season === 1); return d.m.slice(0, 1).map(m => [m.fin[0].d, m.fin[1].d]); }""")
    print('J1 T1 (sin cambios)', json.dumps(t1, ensure_ascii=False))
    # bienvenida: dejamos t0 sin dueño y cogemos t8
    await pg.evaluate("(async()=>{await __t.saveTeam('t0',{owner:null});})()"); await pg.wait_for_timeout(800)
    await pg.evaluate("__t.ACT.claim('t8')"); await pg.wait_for_timeout(1200)
    w = await pg.evaluate("""() => { const D = __t.D; const t = D.teams[8]; return { owner: t.owner, welcome: !!t.welcome, cash: D.fin(8).cash, tok: D.tok(8), myIdx: D.myIdx }; }""")
    print('bienvenida t8', w)
    # venta rápida
    qs = await pg.evaluate("""async () => { const T = __t, D = T.D, my = D.my; const pid = my.squad.slice().sort((a, b) => T.E.ovr(a, 2, 0) - T.E.ovr(b, 2, 0))[0];
      const c0 = D.fin(D.myIdx).cash; T.render(); return { pid, name: T.E.player(pid).name, c0, val: T.E.pval(pid, 2, 0) }; }""")
    await pg.evaluate("(async()=>{await __t.quickSell(%s)})()" % json.dumps(qs['pid'])); await pg.wait_for_timeout(1200)
    qs2 = await pg.evaluate("""(pid) => { const T = __t, D = T.D; const own = D.teams.find(t => t.squad.includes(pid)); return { c1: D.fin(D.myIdx).cash, buyer: own && own.name, buyerIdx: own && own.idx, inMine: D.my.squad.includes(pid) }; }""", qs['pid'])
    print('venta rapida', qs['name'], 'valor', round(qs['val'], 2), 'caja', qs['c0'], '->', qs2)
    # sobres: plata gratis 1 al día; oro 3 por semana; icono 25 tokens y 2 por semana
    await pg.evaluate("(async()=>{const T=__t,D=T.D;await T.saveTeam(D.my.id,{tok:[...(D.my.tok||[]),{d:Date.now(),n:300,why:'test'}],squad:D.my.squad.slice(0,18)});})()"); await pg.wait_for_timeout(800)
    res = {}
    for k, pay, nn in [('plata', 'free', 2), ('oro', 'tok', 4), ('icono', 'tok', 3)]:
      await pg.evaluate("(async()=>{const T=__t,D=T.D;await T.saveTeam(D.my.id,{squad:D.my.squad.slice(0,18),baul:[]});})()"); await pg.wait_for_timeout(600)
      out = []
      for i in range(nn):
        t0 = await pg.evaluate("__t.D.tok(__t.D.myIdx)")
        await pg.evaluate("__t.S.modal=null;__t.S.opening=false;__t.openPack('%s','%s')" % (k, pay)); await pg.wait_for_timeout(900)
        out.append([await pg.evaluate("__t.S.modal&&__t.S.modal.type==='pack'"), t0 - await pg.evaluate("__t.D.tok(__t.D.myIdx)")])
      res[k] = out
    print('sobres [abierto, tokens gastados(-premios)]', res)
    # premio diario: día 7 de la racha -> +10 y vale de oro
    await pg.evaluate("(async()=>{const T=__t,D=T.D,y=new Date(Date.now()-86400000);const yk=y.getFullYear()+'-'+String(y.getMonth()+1).padStart(2,'0')+'-'+String(y.getDate()).padStart(2,'0');await T.saveTeam(D.my.id,{daily:{d:yk,streak:6}});})()"); await pg.wait_for_timeout(600)
    d7 = await pg.evaluate("__t.S.modal=null;[(__t.D.my.daily||{}).d, __t.D.tok(__t.D.myIdx), JSON.stringify((__t.D.my.packs||{}).vale||{})]")
    await pg.evaluate("__t.ACT.daily()"); await pg.wait_for_timeout(800)
    d7b = await pg.evaluate("[(__t.D.my.daily||{}).streak, __t.D.tok(__t.D.myIdx), JSON.stringify((__t.D.my.packs||{}).vale||{})]")
    print('diario dia 7', d7, '->', d7b)
    # pantallas
    await pg.evaluate(CL + "__t.S.modal=null;__t.ACT.go('liga');__t.render()"); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/exp_liga.png', full_page=True)
    for i in range(15):
      if await pg.evaluate("!!__t.S.cfg.realSquads"): break
      await pg.wait_for_timeout(1000)
    rs = await pg.evaluate("""() => { const D = __t.D, E = __t.E, own = new Map(); D.teams.forEach(t => t.squad.forEach(id => own.set(id, (own.get(id) || 0) + 1)));
      return { flag: __t.S.cfg.realSquads, dups: [...own.values()].filter(v => v > 1).length, eq: D.teams.slice(8).map(t => { const o = t.squad.map(id => E.ovr(id, 2, 0)).sort((a, b) => b - a), pos = {}; t.squad.forEach(id => { const l = E.LINE[E.player(id).pos]; pos[l] = (pos[l] || 0) + 1; });
        return [t.name, t.squad.length, t.squad.every(id => /^r\\d+$/.test(id)), (o.slice(0, 11).reduce((a, b) => a + b, 0) / 11).toFixed(1), JSON.stringify(pos), E.player(t.squad[0]).name]; }) }; }""")
    print('reales', rs['flag'], 'jugadores repetidos', rs['dups']); [print('  ', x) for x in rs['eq']]
    await pg.evaluate(CL + "__t.ACT.go('mercado');__t.S.msub='sobres';__t.render()"); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/exp_sobres.png', full_page=True)
    await pg.evaluate(CL + "__t.ACT.go('inicio');__t.render()"); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/exp_inicio.png', full_page=True)
    await pg.evaluate(CL + "__t.S.modal={type:'player',id:__t.D.my.squad[5]};__t.render()"); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/exp_ficha.png')
    print('errs', errs[:5]); await b.close()
asyncio.run(main())
