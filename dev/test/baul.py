import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':400,'height':860},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    await pg.evaluate("""(async()=>{const T=__t,D=T.D;const own=D.owned;const free=[];for(let i=0;i<300&&free.length<30;i++){const id='r'+i;if(T.E.player(id)&&!own.has(id))free.push(id)}
      const sq=[...D.my.squad];while(sq.length<25)sq.push(free.shift());await T.saveTeam(D.my.id,{squad:sq,tok:[{d:Date.now(),amt:200,why:'test'}]});})()"""); await pg.wait_for_timeout(800)
    print('squad',await pg.evaluate("__t.D.my.squad.length"))
    got=0
    for i in range(12):
      await pg.evaluate("__t.S.modal=null;__t.S.opening=false; __t.openPack('plata','tok')"); await pg.wait_for_timeout(700)
      n=await pg.evaluate("(__t.D.my.baul||[]).length")
      if n: got=n
      if n>=2: break
    print('baul',got, await pg.evaluate("JSON.stringify((__t.S.modal&&__t.S.modal.prizes||[]).map(x=>[x.k,x.baul||0,x.sold||0]))"))
    await pg.wait_for_timeout(4000); await pg.screenshot(path='/tmp/baul0.png')
    await pg.evaluate("document.querySelector('[data-act=gobaul]')?.click()"); await pg.wait_for_timeout(600)
    await pg.screenshot(path='/tmp/baul1.png')
    pid=await pg.evaluate("__t.D.my.baul[0].pid")
    await pg.evaluate("document.querySelector('[data-act=baulin]').click()"); await pg.wait_for_timeout(500)
    await pg.screenshot(path='/tmp/baul2.png')
    await pg.evaluate("document.querySelector('[data-act=baulswap]').click()"); await pg.wait_for_timeout(800)
    print('after swap', await pg.evaluate(f"JSON.stringify({{n:__t.D.my.squad.length, has:__t.D.my.squad.includes('{pid}'), baul:(__t.D.my.baul||[]).length}})"))
    pid2=await pg.evaluate("__t.D.my.baul[0].pid")
    await pg.evaluate(f"__t.S.modal={{type:'player',id:'{pid2}'}};__t.render()"); await pg.wait_for_timeout(400)
    print('modal', await pg.evaluate("[...document.querySelectorAll('[data-act=baulin],[data-act=baulsell],[data-act=buyfree]')].map(b=>b.dataset.act).join(',')"))
    await pg.evaluate("__t.S.modal=null;__t.render()")
    await pg.evaluate("(async()=>{const T=__t;const b=T.D.my.baul.map(x=>({...x,t:x.t-73*3600000}));await T.saveTeam(T.D.my.id,{baul:b});})()"); await pg.wait_for_timeout(63000)
    print('expired ->', await pg.evaluate("JSON.stringify({baul:(__t.D.my.baul||[]).length, led:(__t.D.my.ledger||[]).slice(-1)})"))
    await pg.evaluate("__t.S.view='inicio';__t.render()")
    print('errs',errs[:4]); await b.close()
asyncio.run(main())
