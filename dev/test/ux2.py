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
    await pg.evaluate("(async()=>{await __t.saveTeam(__t.D.my.id,{items:{forma:3,cura:2}})})()"); await pg.wait_for_timeout(400)
    await pg.evaluate(CL+"__t.S.view='equipo';__t.S.sub='xi';__t.render()"); await pg.wait_for_timeout(400)
    sts=await pg.evaluate("Object.keys(__t.D.state).length")
    await pg.evaluate("(()=>{const L=__t.S.lin; const a=L.xi[5], c=L.xi[2]; __t.D.state[a]={...(__t.D.state[a]||{}),cond:68}; __t.D.state[c]={...(__t.D.state[c]||{}),cond:100,out:2,why:'Lesión'}; window.__ids=[a,c]; __t.render();})()"); await pg.wait_for_timeout(300)
    print('status fn uses state?', sts)
    await pg.evaluate(CL+"document.querySelectorAll('.pitch .tok')[5].click()"); await pg.wait_for_timeout(300)
    print('tired bar', await pg.evaluate("document.querySelector('.lin-qa')?.innerText"))
    await pg.evaluate(CL); el=await pg.query_selector('.linbar'); await el.screenshot(path='/tmp/ux_bar.png')
    await pg.evaluate("document.querySelector('.lin-qa [data-act=boost]').click()"); await pg.wait_for_timeout(700)
    print('after boost', await pg.evaluate("document.querySelector('.lin-qa')?.innerText"), await pg.evaluate("JSON.stringify(__t.D.my.items)"))
    await pg.evaluate(CL+"document.querySelector('[data-act=unsel]')?.click()"); await pg.wait_for_timeout(200)
    await pg.evaluate(CL+"document.querySelectorAll('.pitch .tok')[2].click()"); await pg.wait_for_timeout(300)
    print('inj bar', await pg.evaluate("document.querySelector('.lin-qa')?.innerText"))
    await pg.evaluate("__t.S.sel=null;__t.S.sub='squad';__t.render()"); await pg.wait_for_timeout(400)
    await pg.evaluate(CL); el=await pg.query_selector('.grid .panel'); await el.screenshot(path='/tmp/ux_squad.png')
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
