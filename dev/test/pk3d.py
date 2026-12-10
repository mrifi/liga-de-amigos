# Tanda de penaltis en 3D (palco ?embed=1&pk=1) desde un amistoso de pruebas, y visor 2D sin 3D ni palco
import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear();localStorage.setItem('mv-view','3d')")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate("document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(600)
    await pg.evaluate("document.querySelectorAll('.tuto-ov').forEach(x=>x.remove())")
    print('amistoso visible sin interruptor:', await pg.evaluate("!!document.querySelector('[data-act=friendly]')"))
    await pg.evaluate("__t.ACT.friendly()"); await pg.wait_for_timeout(300)
    print('modal amistoso sin interruptor:', await pg.evaluate("!!(__t.S.modal && __t.S.modal.type==='friendly')"))
    await pg.evaluate("localStorage.setItem('liga-pruebas','1');__t.render()"); await pg.wait_for_timeout(300)
    print('amistoso visible con interruptor:', await pg.evaluate("!!document.querySelector('[data-act=friendly]')"))
    await pg.evaluate("__t.ACT.friendly()"); await pg.wait_for_timeout(300)
    print('elige vista en el amistoso:', await pg.evaluate("!!document.querySelector('#f-view')"))
    await pg.evaluate("document.querySelector('#f-speed').value='h';__t.ACT.playfriendly()"); await pg.wait_for_timeout(1500)
    print('visor: botones 3D/palco:', await pg.evaluate("!!document.querySelector('[data-v],.mv-pal,[data-pal]')"), '| 2D:', await pg.evaluate("!!document.querySelector('.mv-r2 canvas')"), '| barra dominio:', await pg.evaluate("!!document.querySelector('.mv-mom canvas')"), '| mv-view:', await pg.evaluate("localStorage.getItem('mv-view')"))
    await pg.evaluate("document.querySelector('.mvx').click()"); await pg.wait_for_timeout(400)
    await pg.evaluate("__t.ACT.pkfriendly()"); await pg.wait_for_timeout(1000)
    print('iframe pk 3D:', await pg.evaluate("(document.querySelector('iframe.pk-3d')||{}).src||null"))
    ok=False
    for i in range(30):
      await pg.wait_for_timeout(1000)
      st=await pg.evaluate("(()=>{const l=document.querySelector('.pk-load');return {load: l? getComputedStyle(l).display+':'+l.textContent:null, ov: !!document.querySelector('.pk-ov,.pkov,[class*=pk-]')}})()")
      if st['load'] is None or st['load'].startswith('none'): ok=True; break
    print('3D cargado:', ok, st)
    await pg.wait_for_timeout(6000); await pg.screenshot(path='/tmp/mv/pk1.png')
    print('errs', errs[:5]); await b.close()
asyncio.run(main())
