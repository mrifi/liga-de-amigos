# Penaltis en 3D (dev/penaltis) dentro del juego: tanda contra otro equipo, reto diario y entrenamiento. Capturas en /tmp/mv/app_*.png
import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=await b.new_page(viewport={'width':390,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300])); sh=lambda n: pg.screenshot(path=f'/tmp/mv/app_{n}.png')
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear();localStorage.setItem('liga-pruebas','1')")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate("document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(600)
    await pg.evaluate("document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());__t.S.modal=null;__t.S.view='mini';__t.S.mini='pen';__t.render()"); await pg.wait_for_timeout(300); await sh('mini')
    fr=lambda: next(f for f in pg.frames if 'penaltis/' in f.url)
    async def listo():
      await pg.wait_for_selector('.pk-ov.is3d',timeout=90000); await pg.wait_for_timeout(600)
    async def desliza(x,y,x0=.5,y0=.72):
      f=fr(); await f.evaluate("""([x0,y0,x,y])=>{const g=document.querySelector('#g'),W=innerWidth,H=innerHeight,e=(t,a,b)=>g.dispatchEvent(new PointerEvent(t,{clientX:a*W,clientY:b*H,pointerId:1,bubbles:true}));e('pointerdown',x0,y0);for(let i=1;i<=8;i++)e('pointermove',x0+(x-x0)*i/8+Math.sin(i/8*3.14)*.03,y0+(y-y0)*i/8);window.__up=()=>e('pointerup',x,y)}""",[x0,y0,x,y])
    # 1) reto diario
    await pg.evaluate("__t.ACT.retoopen()"); await pg.wait_for_timeout(250); await sh('carga'); await listo(); await sh('reto1')
    await desliza(.8,.49); await pg.wait_for_timeout(500); await sh('reto2'); await fr().evaluate("__up()"); await pg.wait_for_timeout(300)
    print('antes de llegar el balón, marcador:', await pg.evaluate("document.querySelector('.pk-sc').textContent+' | '+document.querySelector('.pk-role').innerText"), '| guardado:', await pg.evaluate("JSON.stringify(__t.D.my.reto)"))
    await pg.wait_for_function("/GOL|PARADA|FUERA|PALO/.test(document.querySelector('.pk-role').innerText)",timeout=30000); await sh('reto3')
    print('resultado:', await pg.evaluate("document.querySelector('.pk-role').innerText.replace(/\\n/g,' ')"))
    await pg.wait_for_function("/TOCA CHUTAR/.test(document.querySelector('.pk-role').innerText)",timeout=40000); print('segundo tiro:', await pg.evaluate("document.querySelector('.pk-role').innerText.replace(/\\n/g,' ')+' '+__t.D.my.reto.k.length"))
    await pg.evaluate("document.querySelector('.pk-x').click()"); await pg.wait_for_timeout(300)
    # 2) tanda entera en local: yo chuto con el dedo y paro con el dedo
    await pg.evaluate("__t.pkFr=(()=>{const D=__t.D,E=__t.E;const cfg=__t.S.cfg;return 1})()")
    ok=await pg.evaluate("""(()=>{const E=__t.E,D=__t.D,f=E.simulateFriendly(__t.S.cfg,D.teams,D.myIdx,(D.myIdx+1)%D.n,D.Sx,[],'pk1');f.m.hg=f.m.ag=0;f.m.ev=f.m.ev.filter(e=>e.t!=='gol');__t.pkOpen({mode:'local',pre:f.pre,m:f.m,seed:'tanda1',local:{},here:[true,false],at0:Date.now()+9000,H:__t.teamByIdx(f.m.h),A:__t.teamByIdx(f.m.a),mySide:0});return 1})()""")
    await listo(); await sh('intro')
    await pg.wait_for_function("/TOCA CHUTAR/.test(document.querySelector('.pk-role').innerText)",timeout=40000); await pg.wait_for_timeout(500); await sh('t1'); await desliza(.22,.5); await fr().evaluate("__up()"); await pg.wait_for_timeout(400)
    print('elegido:', await pg.evaluate("document.querySelector('.pk-role').innerText.replace(/\\n/g,' ')"))
    await pg.wait_for_function("/TOCA PARAR/.test(document.querySelector('.pk-role').innerText)",timeout=40000); await pg.wait_for_timeout(700); await sh('t2')
    print('botones de parar (dv):', await pg.evaluate("[...document.querySelectorAll('[data-dv]')].map(b=>b.textContent.trim()+'='+b.dataset.dv).join(' ')"))
    await desliza(.9,.6,.5,.6); await fr().evaluate("__up()"); await pg.wait_for_timeout(400); print('para elegido:', await pg.evaluate("document.querySelector('.pk-role').innerText.replace(/\\n/g,' ')"))
    await pg.wait_for_timeout(9000); await sh('t3'); print('marcador:', await pg.evaluate("document.querySelector('.pk-sc').textContent"))
    await pg.evaluate("document.querySelector('.pk-x').click()"); await pg.wait_for_timeout(300)
    # 3) entrenamiento
    await pg.evaluate("__t.ACT.libreopen()"); await listo(); await pg.wait_for_timeout(500); await desliza(.78,.5); await pg.wait_for_timeout(300); await sh('lib1'); await fr().evaluate("__up()")
    await pg.wait_for_function("/GOL|PARADA|FUERA|PALO/.test(document.querySelector('.pk-role').innerText)",timeout=40000); await pg.wait_for_timeout(300); await sh('lib2'); print('libre:', await pg.evaluate("document.querySelector('.pk-ov').innerText.replace(/\\n/g,' ')"))
    await pg.wait_for_function("/AHORA|TOCA PARAR/.test(document.querySelector('.pk-role').innerText)",timeout=60000); await pg.wait_for_function("/AHORA/.test(document.querySelector('.pk-role').innerText)",timeout=60000); await sh('lib3'); await desliza(.9,.45,.5,.6); await fr().evaluate("__up()")
    await pg.wait_for_function("/GOL|PARADA|FUERA|PALO/.test(document.querySelector('.pk-role').innerText)",timeout=40000); print('libre parada:', await pg.evaluate("document.querySelector('.pk-role').innerText"))
    print('errs', errs[:5]); await b.close()
asyncio.run(main())
