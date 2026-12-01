# Champions: en "Próximos partidos" la semifinal tiene que salir como "Semifinales", no como "Final".
# Uso: sh dev/test/preview.sh && python3 dev/test/clsemi.py
import asyncio, json, sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8766/preview.html'
CL = "document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
CFG = {'seed': '8qq2bt7z', 'n': 8, 'hour': '21:00', 'cupOff': -18000000, 'firstKick': 1795636800000, 'season': 1}
NOW = 1796292000000  # jueves 3/12 10:00 (semis de Champions ese día a las 16:00)
def clock(t):
    return "(()=>{const off=%d-Date.now(),N=Date.now.bind(Date),O=Date;class D extends O{constructor(...a){a.length?super(...a):super(N()+off)}static now(){return N()+off}};window.Date=D})()" % t
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.add_init_script(clock(NOW))
        await pg.goto(URL); await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
        await pg.evaluate("document.querySelector('#newleague').requestSubmit()"); await pg.wait_for_timeout(1500)
        await pg.evaluate(CL + "document.querySelector('[data-act=claim]')?.click()"); await pg.wait_for_timeout(500)
        # grupos reales de la temporada 1; t0 gana todos sus partidos y queda 1.º del grupo A
        await pg.evaluate("""async cfg => { const db = await window.claude.use('db'), E = window.__t.E;
          await db.doc('liga/config').update(cfg);
          const groups = [[4, 0, 8, 9], [3, 7, 10, 11]], qual = [7, 0, 3, 4], lvl = 85;
          for (let r = 0; r < 3; r++) { const pairs = groups.flatMap(g => E.CL_RR[r].map(([a, b]) => [g[a], g[b]]));
            const m = pairs.map(([h, a]) => ({ h, a, hg: h === 0 ? 2 : a === 0 ? 0 : 1, ag: a === 0 ? 2 : h === 0 ? 0 : 1 }));
            await db.doc('champions/s1-r' + r).set({ at: cfg.firstKick + (2 + 2 * r) * 86400000 + cfg.cupOff, season: 1, round: 'cl' + r, fin: true, pairs, m, pens: pairs.map(() => null), groups, qual, lvl }); } }""", CFG)
        await pg.wait_for_timeout(2500)
        await pg.evaluate(CL + "document.querySelector('nav [data-arg=inicio]').click()"); await pg.wait_for_timeout(400)
        up = await pg.evaluate("[...document.querySelectorAll('section.panel')].find(s=>s.querySelector('h3')?.textContent==='Próximos partidos')?.innerText.replace(/\\s+/g,' ') || null")
        first = await pg.evaluate("document.querySelector('.firstc')?.innerText.replace(/\\s+/g,' ') || null")
        print(json.dumps({'upcoming': up, 'first': first}, ensure_ascii=False))
        cl = (up or '').upper().split('CHAMPIONS')[1] if up and 'CHAMPIONS' in up.upper() else ''
        print('ok', bool(cl and 'SEMIFINALES' in cl and 'FINAL ·' not in cl and not errs), 'errs', errs[:3])
        await b.close()
asyncio.run(main())
