import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':400,'height':900},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(800)
    await pg.evaluate(CL+"__t.S.view='inicio';__t.render()"); await pg.wait_for_timeout(400)
    print('badge', await pg.evaluate("[...document.querySelectorAll('.nbadge')].map(x=>x.textContent)"))
    await pg.evaluate(CL); el=await pg.query_selector('.daily'); await el.screenshot(path='/tmp/daily.png')
    await pg.evaluate("document.querySelector('.daily [data-act=botiq]').click()"); await pg.wait_for_timeout(600)
    await pg.evaluate("document.querySelector('.daily [data-act=pack]').click()"); await pg.wait_for_timeout(1500)
    await pg.evaluate("__t.S.modal=null;__t.render()"); await pg.wait_for_timeout(300)
    print('left', await pg.evaluate("document.querySelector('.daily .tag')?.textContent"), await pg.evaluate("[...document.querySelectorAll('.nbadge')].map(x=>x.textContent)"))
    await pg.evaluate("document.querySelector('.daily [data-act=go]').click()"); await pg.wait_for_timeout(400)
    print('view', await pg.evaluate("__t.S.view+':'+__t.S.sub"))
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
