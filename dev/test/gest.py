# Gestión del administrador: salen todos los equipos, dar un equipo a un amigo, moverlo de equipo y pasarlo a la IA
import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#lg-n').value='14';document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(2500)
    await pg.evaluate("document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(700)
    await pg.evaluate("document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());__t.S.modal=null;__t.S.view='club';__t.S.csub='gest';__t.render()"); await pg.wait_for_timeout(500)
    own=lambda: pg.evaluate("__t.D.teams.filter(t=>t.owner).map(t=>t.id+':'+t.owner).join(' ')")
    print('filas:', await pg.evaluate("document.querySelectorAll('.adm .tm').length"),'| dueños', await own())
    await pg.screenshot(path='/tmp/mv/gest1.png')
    print('desborda:', await pg.evaluate("document.documentElement.scrollWidth>innerWidth+1"))
    ia=await pg.evaluate("__t.D.teams.filter(t=>!t.owner).slice(0,2).map(t=>t.id)")
    async def give(tid,uid):
      await pg.evaluate(f"__t.ACT.ctrl('{tid}')"); await pg.wait_for_timeout(400)
      if uid=='u2' and tid==ia[0]: await pg.screenshot(path='/tmp/mv/gest2.png')
      await pg.evaluate(f"__t.ACT.ctrlset('{tid}:{uid}')"); await pg.wait_for_timeout(300)
      txt=await pg.evaluate("document.querySelector('[role=dialog] p')?.textContent")
      await pg.evaluate("document.querySelector('[data-act=confirm]').click()"); await pg.wait_for_timeout(500); return txt
    print(await give(ia[0],'u2')); print('->',await own())
    print(await give(ia[1],'u2')); print('-> movido',await own())
    print(await give(ia[1],'')); print('-> IA',await own())
    print('welcomed', await pg.evaluate(f"__t.D.teams.filter(t=>t.welcomed).map(t=>t.id+JSON.stringify(t.welcomed)).join(' ')"))
    print('errs',errs); await b.close()
asyncio.run(main())
