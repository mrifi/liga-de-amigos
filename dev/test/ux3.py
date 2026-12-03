import asyncio, time
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def shot(pg,name,sel=None):
    await pg.evaluate(CL)
    if sel:
        el=await pg.query_selector(sel)
        if el: await el.screenshot(path=f'/tmp/u_{name}.png'); return
    await pg.screenshot(path=f'/tmp/u_{name}.png',full_page=True)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(800)
    await pg.evaluate(CL+"__t.S.view='inicio';__t.render()"); await pg.wait_for_timeout(1500)
    print('home h3', await pg.evaluate("[...document.querySelectorAll('main h3')].map(h=>h.textContent.trim()).join(' | ')"), await pg.evaluate("document.body.scrollHeight"))
    print('odds', await pg.evaluate("document.querySelector('#winp')?.innerText.replace(/\\n/g,' ')"))
    await shot(pg,'home')
    t=time.time(); await pg.evaluate(CL+"document.querySelector('[data-act=tacopt]').click()"); 
    for k in range(60):
        await pg.wait_for_timeout(500)
        if await pg.evaluate("!!document.querySelector('.opt-r')"): break
    print('opt secs', round(time.time()-t,1)); print('opt', await pg.evaluate("document.querySelector('.sheet')?.innerText.slice(0,500)"))
    await shot(pg,'opt','.sheet')
    await pg.evaluate("document.querySelector('[data-act=tacapply]')?.click()"); await pg.wait_for_timeout(600)
    print('tac', await pg.evaluate("JSON.stringify(__t.D.my.tac)"))
    await pg.evaluate("__t.S.modal={type:'help'};__t.render()"); await pg.wait_for_timeout(300); await shot(pg,'help','.sheet')
    await pg.evaluate("__t.S.modal=null;__t.S.view='equipo';__t.S.sub='xi';__t.render()"); await pg.wait_for_timeout(500)
    print('lin h', await pg.evaluate("document.body.scrollHeight"), 'pitch top', await pg.evaluate("Math.round(document.querySelector('.pitch').getBoundingClientRect().top)"))
    await shot(pg,'lin')
    await pg.evaluate("document.querySelector('.tacd summary').click()"); await pg.wait_for_timeout(300)
    print('tac open', await pg.evaluate("localStorage.getItem('tac-open')"), await pg.evaluate("document.querySelector('.tacd-c').textContent"))
    for ls in ['tabla','jornadas','copas','muro']:
        await pg.evaluate(f"__t.S.view='liga';__t.S.lsub='{ls}';__t.render()"); await pg.wait_for_timeout(400)
        print('liga',ls, await pg.evaluate("[...document.querySelectorAll('main h3, main .grp')].map(h=>h.textContent.trim().slice(0,25)).slice(0,6).join(' | ')"))
    await shot(pg,'liga_tabla')
    await pg.evaluate("__t.S.lsub='copas';__t.render()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('[data-act=cupsel][data-arg=champions]').click()"); await pg.wait_for_timeout(300); await shot(pg,'copas')
    await pg.evaluate("__t.S.view='club';__t.S.csub='tok';__t.render()"); await pg.wait_for_timeout(300)
    print('club tabs', await pg.evaluate("[...document.querySelectorAll('[data-act=csub]')].map(b=>b.textContent.trim()).join(',')"), 'rul', await pg.evaluate("!!document.querySelector('.rl-card')"))
    await pg.evaluate("__t.S.csub='eco';__t.render()"); await pg.wait_for_timeout(300); print('obj in eco', await pg.evaluate("!!document.querySelector('.obj')"))
    await pg.evaluate("__t.S.view='mercado';__t.S.msub='subastas';__t.render()"); await pg.wait_for_timeout(400)
    print('chips', await pg.evaluate("[...document.querySelectorAll('.chips button')].map(b=>b.textContent).join(',')"), 'n', await pg.evaluate("document.querySelectorAll('.auc').length"))
    await pg.evaluate("document.querySelector('[data-act=afil][data-arg=D]').click()"); await pg.wait_for_timeout(300)
    print('def n', await pg.evaluate("document.querySelectorAll('.auc').length"))
    await shot(pg,'merc')
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
