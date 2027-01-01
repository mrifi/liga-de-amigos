# Juega solas partidas de la demo de Dado Loco en varios tamaños. Uso: python3 dev/test/dado.py [partidas] (capturas en /tmp/jug)
import asyncio,sys
from playwright.async_api import async_playwright
N=int(sys.argv[1]) if len(sys.argv)>1 else 4
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for W,H in ((390,664),(390,844),(360,600),(1280,800)):
      pg=await b.new_page(viewport={'width':W,'height':H},device_scale_factor=2 if W<500 else 1,has_touch=W<500); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300])); vis=set(); fin=[]; mal=0
      pg.on('response',lambda r:errs.append(f'{r.status} {r.url}') if r.status>=400 and 'favicon' not in r.url else None)
      await pg.goto('http://localhost:8766/dado/demo.html?vel=5'); await pg.wait_for_timeout(1200); await pg.screenshot(path=f'/tmp/jug/d{W}x{H}_ini.png'); await pg.click('[data-r=ok]')
      async def foto(n):
        if n not in vis: vis.add(n); await pg.screenshot(path=f'/tmp/jug/d{W}x{H}_{n}.png')
      for _ in range(2500):
        if len(fin)>=N: break
        if await pg.evaluate("document.querySelector('#sh').classList.contains('on')"):
          t=await pg.evaluate("document.querySelector('.ho h2').textContent"); await pg.wait_for_timeout(330)
          if t=='Tarjeta roja': await foto('roja'); await pg.click('[data-r=si]:not(:disabled)' if await pg.evaluate("!!document.querySelector('[data-r=si]:not(:disabled)')") else '[data-r=no]')
          elif 'Cobras' in t: await foto('cobras'); await pg.click('[data-r=si]')
          else: fin.append(t+' '+await pg.evaluate("document.querySelector('.ho .n').textContent.replace(/\\s+/g,' ')")); await foto('fin_'+t[:5]); await pg.click('[data-r=otra],[data-r=cero]')
          continue
        if await pg.evaluate("__d.ocup"): await pg.wait_for_timeout(40); continue
        g=await pg.evaluate("[__d.G.niv,__d.G.pos,Object.keys(__d.G.b).length,__d.G.tir]"); 
        if g[1]>2: await foto(f'niv{g[0]+1}')
        if len(fin)==1 and g[0]==2 and g[1]>8: await pg.click('#co'); continue
        await pg.click('#dz' if g[3]%2 else '#go'); await pg.wait_for_timeout(70); await foto('tira')
      ov=await pg.evaluate("(()=>{const h=document.querySelector('header').getBoundingClientRect().bottom,p=document.querySelector('#pn').getBoundingClientRect().top,t=[...document.querySelectorAll('.t')].map(e=>e.getBoundingClientRect());return [document.documentElement.scrollWidth-innerWidth,Math.round(Math.min(...t.map(r=>r.top))-h),Math.round(p-Math.max(...t.map(r=>r.bottom))),Math.round(Math.min(...t.map(r=>r.left))),Math.round(Math.min(...t.map(r=>r.width)))]})()")
      print(W,H,'errs',errs,'| sobra ancho, hueco arriba, abajo, izq., casilla',ov); [print('   ',x) for x in fin]; await pg.close()
    await b.close()
asyncio.run(main())
