import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(800)
    await pg.evaluate(CL+"__t.S.newVer='999';__t.render()"); await pg.wait_for_timeout(300)
    print('bar', await pg.evaluate("document.querySelector('.updbar')?.innerText"))
    await pg.screenshot(path='/tmp/upd.png', clip={'x':0,'y':0,'width':390,'height':200})
    await pg.evaluate("document.querySelector('[data-act=appupd]').click()"); await pg.wait_for_timeout(2500)
    print('url after', pg.url)
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
