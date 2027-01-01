# Juega solas partidas de la demo de El Jugadón en varios tamaños. Uso: python3 dev/test/jugadon.py [partidas] (capturas en /tmp/jug)
import asyncio,sys
from playwright.async_api import async_playwright
N=int(sys.argv[1]) if len(sys.argv)>1 else 6
ELIGE="""()=>{const J=JUG,S=__j.S,V={tok:1,cash:.5,forma:.5,cura:1};let b=-9,k=0;for(let i=0;i<3;i++){const m=J.mira(S,i);const v=m.meta?2:m.rob!=null?-3:(m.pr?V[m.pr.k]*m.pr.n:0)+(m.pared?.4:0);if(v>b){b=v;k=i}}return k}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for W,H in ((390,664),(390,844),(360,640),(1280,800)):
      pg=await b.new_page(viewport={'width':W,'height':H},device_scale_factor=2 if W<500 else 1,has_touch=W<500); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300])); vistas=set(); fines=[]
      pg.on('response',lambda r:errs.append(f'{r.status} {r.url}') if r.status>=400 and 'favicon' not in r.url else None)
      await pg.goto('http://localhost:8766/jugadon/demo.html?vel=%s'%(4 if W!=390 or H!=664 else 2)); await pg.wait_for_timeout(1500); await pg.screenshot(path=f'/tmp/jug/p{W}x{H}_ini.png'); await pg.click('[data-r=ok]')
      async def foto(n):
        if n not in vistas: vistas.add(n); await pg.screenshot(path=f'/tmp/jug/p{W}x{H}_{n}.png')
      tope=N if W==390 else 2
      for _ in range(900):
        if len(fines)>=tope: break
        if await pg.evaluate("document.querySelector('#sh').classList.contains('on')"):
          t=await pg.evaluate("document.querySelector('.ho h2').textContent"); await pg.wait_for_timeout(350)
          if 'superado' in t: await foto('superado'); await pg.click('[data-r=si]')
          elif 'quitado' in t: await foto('robo'); await pg.click('[data-r=si]:not(:disabled)' if await pg.evaluate("!!document.querySelector('[data-r=si]:not(:disabled)')") else '[data-r=no]')
          elif 'penalti!' in t:
            await foto('penalti'); await pg.wait_for_selector('#pb:not(:disabled)',timeout=60000); await pg.click('#pb'); await pg.wait_for_timeout(2500); await foto('penalti3d')
            f=next(x for x in pg.frames if '/penaltis/' in x.url)
            await f.evaluate("""()=>{const g=document.querySelector('#g'),w=innerWidth,h=innerHeight,e=(t,a,b)=>g.dispatchEvent(new PointerEvent(t,{clientX:a*w,clientY:b*h,pointerId:1,bubbles:true}));const y=w>h?.9:.72;e('pointerdown',.5,y);for(let i=1;i<=6;i++)e('pointermove',.5+.12*i/6,y-.3*i/6);e('pointerup',.62,y-.3)}""")
            await pg.wait_for_function("document.querySelector('.ho h2')&&document.querySelector('#sh').classList.contains('on')&&!/penalti!/.test(document.querySelector('.ho h2').textContent)",timeout=60000)
          else:
            fines.append(t+' '+await pg.evaluate("document.querySelector('.ho .n').textContent.replace(/\\s+/g,' ')")); await foto('fin_'+t[:6]); await pg.click('[data-r=otra],[data-r=cero]')
          continue
        if await pg.evaluate("__j.ocup"): await pg.wait_for_timeout(60); continue
        k=await pg.evaluate(ELIGE); await pg.click(f'.c[data-i="{k}"]'); await pg.wait_for_timeout(120); await foto(f'juego{await pg.evaluate("__j.S.f")}'); await pg.click('#go')
        if 'mov' not in vistas: await pg.wait_for_timeout(170); await foto('mov')
      ov=await pg.evaluate("[document.documentElement.scrollWidth-innerWidth,Math.round(document.querySelector('#mt').getBoundingClientRect().top-document.querySelector('header').getBoundingClientRect().bottom),Math.round(document.querySelector('#pn').getBoundingClientRect().top-document.querySelector('.t[data-i=\"1\"]').getBoundingClientRect().bottom)]")
      print(W,H,'errs',errs,'| sobra ancho, hueco arriba, hueco abajo',ov); [print('   ',x) for x in fines]; await pg.close()
    await b.close()
asyncio.run(main())
