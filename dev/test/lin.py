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
    await pg.evaluate(CL+"document.querySelector('[data-act=autoxi]').click()");await pg.wait_for_timeout(400)
    st=lambda: pg.evaluate("JSON.stringify({xi:__t.S.lin.xi.map(id=>id&&__t.E.player(id).name.split(' ').pop()),b:__t.S.lin.bench.map(id=>__t.E.player(id).name.split(' ').pop())})")
    print('antes',await st())
    print('res tokens',await pg.evaluate("document.querySelectorAll('.resv .tok').length"))
    await pg.evaluate(CL+"document.querySelector('[data-arg=\"xi:9\"]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('.pitch').scrollIntoView()"); await pg.screenshot(path='/tmp/lin1.png')
    await pg.evaluate("document.querySelector('[data-arg=\"bench:0\"]').click()"); await pg.wait_for_timeout(300)
    print('xi9<->bench0',await st())
    await pg.evaluate("document.querySelector('[data-arg=\"xi:1\"]').click()"); await pg.wait_for_timeout(200)
    await pg.evaluate("document.querySelector('[data-arg=\"xi:2\"]').click()"); await pg.wait_for_timeout(300)
    print('xi1<->xi2',await st())
    r=await pg.evaluate("document.querySelector('.resv .tok')?.dataset.arg"); print('res',r)
    if r:
      await pg.evaluate(f"document.querySelector('[data-arg=\"{r}\"]').click()"); await pg.wait_for_timeout(200)
      await pg.screenshot(path='/tmp/lin2.png')
      await pg.evaluate("document.querySelector('[data-arg=\"xi:5\"]').click()"); await pg.wait_for_timeout(300)
      print('res<->xi5',await st())
    print('errs',errs[:3]); await b.close()
asyncio.run(main())
