# Experiencia por jugar (16 dic 2026): se suma a la del entreno, no se guarda, el entreno guarda solo la suya,
# y el panel de Progreso / la ficha enseñan total, tope y techo real.
# Uso: sh dev/test/preview.sh && sed -i 's/const MXP_FROM = Date.UTC(2026, 11, 16, 16, 0, 0)/const MXP_FROM = 0/' /tmp/gt/engine.js && python3 dev/test/mxp.py
import asyncio
from playwright.async_api import async_playwright
CL = "document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = await b.new_page(viewport={'width': 400, 'height': 860}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html'); await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()"); await pg.wait_for_timeout(1500)
    await pg.evaluate(CL + "document.querySelector('[data-act=claim]').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("""async () => { const T = window.__t, E = T.E, db = await window.claude.use('db');
      const now = Date.now(), fk = now - 5 * 86400000; await db.doc('liga/config').update({ firstKick: fk });
      await new Promise(r => setTimeout(r, 600));
      const cfg = T.S.cfg, teams = T.D.teams, all = [];
      for (let md = 1; md <= 3; md++) { const d = E.simulateMatchday(cfg, teams, all.slice(), 1, md, fk + (md - 1) * 86400000, all.slice()); d.fin = true; all.push(d); await db.doc('jornadas/s1-m' + md).set(d); } }""")
    await pg.wait_for_timeout(1500)
    r = await pg.evaluate("""() => { const T = __t, D = T.D, t = D.my, mx = T.S.mxp, ids = t.squad.filter(id => mx[id]);
      return { nmx: Object.keys(mx).length, mine: ids.length, ok: ids.every(id => (t.xp[id] || 0) === (t.xp0[id] || 0) + mx[id]), ej: ids.slice(0, 3).map(id => [T.E.player(id).name, T.E.age(T.E.player(id), D.Sx), t.xp0[id] || 0, mx[id], t.xp[id]]) }; }""")
    print('exp por jugar', r)
    # entrenar: lo guardado = lo de antes guardado + ganancias (sin la de partidos)
    st0 = await pg.evaluate("JSON.stringify(__t.D.my.xp0)")
    await pg.evaluate(CL + "document.querySelector('nav [data-arg=equipo]').click()"); await pg.wait_for_timeout(400)
    await pg.evaluate(CL + "[...document.querySelectorAll('button')].find(b => b.textContent.trim().toLowerCase() === 'entreno').click()"); await pg.wait_for_timeout(400)
    await pg.evaluate(CL + "document.querySelector('[data-act=train]').click()"); await pg.wait_for_timeout(1200)
    chk = await pg.evaluate("""async (st0) => { const db = await window.claude.use('db'), t = __t.D.my, raw = (await db.doc('equipos/' + t.id).get()).data(), g = raw.lastGains, x0 = JSON.parse(st0);
      const bad = t.squad.filter(id => (raw.xp[id] || 0) !== (x0[id] || 0) + (g[id] || 0)); return { bad: bad.length, sumMx: Object.keys(__t.S.mxp).length, totalOk: t.squad.every(id => (t.xp[id] || 0) === (raw.xp[id] || 0) + (__t.S.mxp[id] || 0)) }; }""", st0)
    print('entreno guarda solo lo suyo', chk)
    txt = await pg.evaluate("document.querySelector('main').innerText")
    i = txt.find('PROGRESO'); print('progreso:', txt[i:i + 330].replace('\n', ' | '))
    print('jugando/techo en Progreso:', 'jugando' in txt, 'techo' in txt, 'Jugar también suma' in txt)
    await pg.evaluate("[...document.querySelectorAll('h3')].find(h=>h.textContent==='Progreso').scrollIntoView()"); await pg.screenshot(path='/tmp/mxp-prog.png')
    await pg.evaluate("__t.ACT.player(__t.D.my.squad[0])"); await pg.wait_for_timeout(400)
    m = await pg.evaluate("(document.querySelector('.modal')||document.body).innerText")
    j = m.find('Techo'); print('ficha:', m[max(0, j - 30):j + 60].replace('\n', ' | '))
    await pg.screenshot(path='/tmp/mxp.png')
    print('errs', errs[:3]); await b.close()
asyncio.run(main())
