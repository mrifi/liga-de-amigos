import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':800}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    for t in ['inicio','liga','equipo','mercado','club','inicio']:
      await pg.evaluate(CL+f"document.querySelector('nav [data-arg={t}]').click()");await pg.wait_for_timeout(400)
    print('ok', await pg.evaluate("!!document.querySelector('.hero') && !document.querySelector('#winp') && !document.querySelector('[data-act=ciudad]')"), 'errs', errs[:3]); await b.close()
asyncio.run(main())
