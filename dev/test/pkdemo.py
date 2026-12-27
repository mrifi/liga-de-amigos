# Demo de la tanda con anillo (public/penaltis/demo.html): juega una tanda entera sola
import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=await b.new_page(viewport={'width':390,'height':780},is_mobile=True,has_touch=True); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/penaltis/demo.html'); await pg.wait_for_function("!document.querySelector('#go').disabled",timeout=60000); await pg.screenshot(path='/tmp/mv/dm1.png'); await pg.click('#go'); q=[]
    f=next(x for x in pg.frames if x.url.endswith('index.html'))
    for n in range(24):
      await pg.wait_for_function("/TOCA/.test(document.querySelector('#r').textContent)||(document.querySelector('#c').classList.contains('on'))",timeout=60000)
      if await pg.evaluate("document.querySelector('#c').classList.contains('on')"): break
      para=await pg.evaluate("/PARAR/.test(document.querySelector('#r').textContent)"); await pg.wait_for_timeout(500)
      if n<2: await pg.screenshot(path=f'/tmp/mv/dm{n+2}.png')
      await f.evaluate("""([x0,y0,x,y])=>{const g=document.querySelector('#g'),W=innerWidth,H=innerHeight,e=(t,a,b)=>g.dispatchEvent(new PointerEvent(t,{clientX:a*W,clientY:b*H,pointerId:1,bubbles:true}));e('pointerdown',x0,y0);for(let i=1;i<=6;i++)e('pointermove',x0+(x-x0)*i/6,y0+(y-y0)*i/6);e('pointerup',x,y)}""",[.5,.6,.9,.6] if para else [.5,.72,[.2,.8][n//2%2],.55])
      await pg.wait_for_function("/GOL|PARADA|FUERA|PALO/.test(document.querySelector('#r').textContent)",timeout=30000)
      if n==0: await pg.wait_for_timeout(250); await pg.screenshot(path='/tmp/mv/dm4.png')
      q.append(await pg.evaluate("document.querySelector('#r').textContent+' '+document.querySelector('#x').textContent+' '+document.querySelector('#s').textContent"))
    await pg.wait_for_timeout(600); await pg.screenshot(path='/tmp/mv/dm5.png'); print(len(q),'lanzamientos',q); print(await pg.evaluate("document.querySelector('#m').innerText.replace(/\\n+/g,' | ')")); await pg.click('#go'); await pg.wait_for_timeout(500); print('otra:', await pg.evaluate("document.querySelector('#s').textContent+' '+document.querySelector('#r').textContent")); print('errs',errs); await b.close()
asyncio.run(main())
