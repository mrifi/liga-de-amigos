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
    print('prep', await pg.evaluate("!!document.querySelector('.prep')"), await pg.evaluate("document.querySelector('.prep')?.innerText.slice(0,300)"))
    await pg.evaluate("document.querySelector('[data-act=botiq]').click()"); await pg.wait_for_timeout(600)
    print('items', await pg.evaluate("JSON.stringify(__t.D.my.items)"), await pg.evaluate("__t.D.my.botiq"))
    await pg.evaluate(CL); el=await pg.query_selector('.prep'); await el.screenshot(path='/tmp/prep.png')
    # alineación + presets
    await pg.evaluate(CL+"__t.S.view='equipo';__t.S.sub='xi';__t.render()"); await pg.wait_for_timeout(400)
    await pg.evaluate("document.querySelector('[data-act=presetsave][data-arg=\"0\"]').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("(async()=>{await __t.saveTeam(__t.D.my.id,{tac:{ment:'ofe',press:'alt',est:'dir'}});})()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('#t-form').value='4-4-2';document.querySelector('#t-form').dispatchEvent(new Event('change',{bubbles:true}))"); await pg.wait_for_timeout(500)
    await pg.evaluate("document.querySelector('[data-act=presetsave][data-arg=\"1\"]').click()"); await pg.wait_for_timeout(500)
    print('presets', await pg.evaluate("JSON.stringify(__t.D.my.presets)"))
    await pg.evaluate("document.querySelector('[data-act=preset][data-arg=\"0\"]').click()"); await pg.wait_for_timeout(900)
    print('after A', await pg.evaluate("JSON.stringify({f:__t.S.lin.form,tac:__t.D.my.tac})"))
    await pg.evaluate(CL+"document.querySelector('.toast')?.remove()"); el=await pg.query_selector('.grid .panel'); await el.screenshot(path='/tmp/lin_pre.png')
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
