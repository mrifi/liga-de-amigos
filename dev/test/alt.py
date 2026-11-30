import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':400,'height':860},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    await pg.evaluate(CL+"document.querySelector('nav [data-arg=equipo]').click()");await pg.wait_for_timeout(600)
    opts=await pg.evaluate("[...document.querySelectorAll('select option')].map(o=>o.value).filter(v=>/4-2-3-1/.test(v))"); print('opts',opts)
    sel=await pg.evaluate("(()=>{const s=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='4-2-3-1 (MC)'));if(!s)return 'no select';s.value='4-2-3-1 (MC)';s.dispatchEvent(new Event('change',{bubbles:true}));return s.id||s.dataset.act||'ok'})()"); print('sel',sel)
    await pg.wait_for_timeout(700); await pg.evaluate(CL)
    await pg.screenshot(path='/tmp/alt1.png')
    print('pos2 tags', await pg.evaluate("document.querySelectorAll('.pos2').length"))
    # amistoso con la nueva formación
    r=await pg.evaluate("""(()=>{const {E,teamByIdx}=__t,D=__t.D,S=__t.S;const fr=E.simulateFriendly(S.cfg,D.teams,D.myIdx,(D.myIdx+1)%D.n,D.Sx,D.cur,'alt1');const tl=MV.build(fr.m);return JSON.stringify({form:fr.m.fm,alt:fr.pre.alt,score:[fr.m.hg,fr.m.ag],N:tl.N})})()"""); print(r)
    await pg.evaluate(CL+"document.querySelector('nav [data-arg=mercado]').click()");await pg.wait_for_timeout(600)
    await pg.screenshot(path='/tmp/alt2.png')
    print('errs',errs[:4]); await b.close()
asyncio.run(main())
