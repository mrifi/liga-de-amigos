# Copa con los datos reales de la temporada 1 (liga 7L4BPQ): el cuadro guardado en Firestore manda.
# Reproduce el fallo del 30/11: Chrome calculaba otros cuartos y escondía la semifinal de Rifi (t0).
# Uso: sh dev/test/preview.sh && python3 dev/test/copa.py [url]
import asyncio, json, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8766/preview.html'
CL = "document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
CFG = {'seed': '8qq2bt7z', 'n': 8, 'hour': '21:00', 'cupOff': -18000000, 'firstKick': 1795636800000, 'season': 1}
R0 = {'at': 1795878000000, 'season': 1, 'round': 0, 'fin': True, 'pairs': [[3, 6], [0, 5], [1, 4], [2, 7]], 'pens': [None, None, [5, 3], [4, 5]],
      'm': [{'h': 3, 'a': 6, 'hg': 2, 'ag': 0}, {'h': 0, 'a': 5, 'hg': 2, 'ag': 0}, {'h': 1, 'a': 4, 'hg': 1, 'ag': 1}, {'h': 2, 'a': 7, 'hg': 1, 'ag': 1}]}
R1 = {'at': 1796050800000, 'season': 1, 'round': 1, 'fin': True, 'pairs': [[3, 0], [1, 7]], 'pens': [None, None],
      'm': [{'h': 3, 'a': 0, 'hg': 3, 'ag': 2}, {'h': 1, 'a': 7, 'hg': 0, 'ag': 3}]}
# instantes (Europe/Madrid): lunes 30/11 15:00 (antes de la semi) y martes 1/12 13:20 (antes de la final)
T_SEMI, T_FINAL, T_KICK = 1796047200000, 1796127600000, 1796223660000  # + miércoles 2/12 16:01

def clock(t):
    return "(()=>{const off=%d-Date.now(),N=Date.now.bind(Date),O=Date;class D extends O{constructor(...a){a.length?super(...a):super(N()+off)}static now(){return N()+off}};window.Date=D})()" % t

async def run(b, now, docs):
    pg = await b.new_page(viewport={'width': 390, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.add_init_script(clock(now))
    await pg.goto(URL); await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()"); await pg.wait_for_timeout(1500)
    await pg.evaluate(CL + "document.querySelector('[data-act=claim]')?.click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("""async ([cfg, docs]) => { const db = await window.claude.use('db');
      await db.doc('liga/config').update(cfg); for (const [k, v] of Object.entries(docs)) await db.doc('copa/' + k).set(v); }""", [CFG, docs])
    await pg.wait_for_timeout(2500)
    out = await pg.evaluate("""() => { const t = window.__t, D = t.D, S = t.S;
      const ups = [...document.querySelectorAll('section.panel')].find(s => s.querySelector('h3')?.textContent === 'Próximos partidos');
      const first = document.querySelector('.firstc');
      const r2 = S.cup['s1-r2'];
      return { myIdx: D.myIdx, upcoming: ups ? ups.innerText.replace(/\\s+/g, ' ') : null, first: first ? first.innerText.replace(/\\s+/g, ' ') : null, r2: r2 ? { pairs: r2.pairs, at: r2.at } : null }; }""")
    await pg.evaluate(CL + "document.querySelector('nav [data-arg=liga]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate(CL + "document.querySelector('[data-act=lsub][data-arg=copa]').click()"); await pg.wait_for_timeout(400)
    out['copa'] = await pg.evaluate("[...document.querySelectorAll('section.panel')].find(s=>s.querySelector('h3')?.textContent==='Copa')?.innerText.replace(/\\s+/g,' ') || null")
    out['errs'] = errs[:3]
    await pg.screenshot(path='/tmp/copa_%d.png' % now)
    await pg.close(); return out

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        a = await run(b, T_SEMI, {'s1-r0': R0})
        print('SEMI ', json.dumps(a, ensure_ascii=False))
        c = await run(b, T_FINAL, {'s1-r0': R0, 's1-r1': R1})
        print('FINAL', json.dumps(c, ensure_ascii=False))
        semi_ok = a['myIdx'] == 0 and a['upcoming'] and 'Semifinales' in a['upcoming'] and 'SEMIFINALES' in (a['first'] or '').upper()
        k = await run(b, T_KICK, {'s1-r0': R0, 's1-r1': R1})
        print('KICK ', json.dumps({x: k[x] for x in ('r2', 'errs')}))
        fin_ok = c['copa'] and 'POR DECIDIR' not in c['copa'].upper().split('FINAL ·')[-1]
        kick_ok = k['r2'] and k['r2']['pairs'] == [[3, 7]] and k['r2']['at'] == 1796223600000
        print('ok', bool(semi_ok and fin_ok and kick_ok and not (a['errs'] + c['errs'] + k['errs'])), 'errs', a['errs'] + c['errs'] + k['errs'])
        await b.close()
asyncio.run(main())
