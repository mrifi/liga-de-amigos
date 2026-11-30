import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':420,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    print(await pg.evaluate("(()=>{const c=__t.clState(); return c? JSON.stringify(c.rounds.map(R=>[R.r,R.name,R.pairs.length])) : 'no cl ('+__t.D.total+')'})()"))
    html=await pg.evaluate("(()=>{const h=__t.clView(); const d=document.createElement('div'); d.innerHTML=h; return d.innerText.slice(0,900)})()")
    print(html)
    print('errs',errs[:3]); await b.close()
asyncio.run(main())
