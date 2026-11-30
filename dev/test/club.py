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
    await pg.evaluate(CL+"__t.S.view='inicio';__t.render()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('.daily [data-act=daily]').click()"); await pg.wait_for_timeout(600)
    print('tok row', await pg.evaluate("document.querySelector('.daily')?.innerText.slice(0,200)"), await pg.evaluate("JSON.stringify(__t.D.my.daily)"))
    await pg.evaluate(CL+"__t.S.view='club';__t.S.csub='inst';__t.render()"); await pg.wait_for_timeout(500)
    print('subs', await pg.evaluate("[...document.querySelectorAll('.sub button')].map(b=>b.dataset.arg).join(',')"))
    print('facinc', await pg.evaluate("[...document.querySelectorAll('.facinc')].map(x=>x.innerText).join(' || ')"))
    await pg.evaluate(CL); el=await pg.query_selector('.facs'); 
    if el: await el.screenshot(path='/tmp/facs.png')
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
