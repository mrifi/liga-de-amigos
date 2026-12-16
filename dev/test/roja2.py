# Tarjeta Roja: partida a medias el viernes → al día siguiente se cobra sola; con la roja delante se pierde
import asyncio, json
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
FRI="const _g=Date.prototype.getDay; window.__off=(5-_g.call(new Date())+7)%7; Date.prototype.getDay=function(){return (_g.call(this)+window.__off)%7};"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':400,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.add_init_script(FRI)
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(800)
    await pg.evaluate(CL+"__t.ACT.mini('roja')"); await pg.wait_for_timeout(300)
    for k in range(20):
      r=(json.loads(await pg.evaluate("JSON.stringify(__t.D.my.roja||{})")) or {}).get('run')
      if r and r['st']=='play' and len(r['pot'])>=1: break
      if not r or r['st']!='play':
        await pg.evaluate("__t.saveTeam(__t.D.my.id,{roja:{d:'x',n:0,run:null}})"); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('[data-act=rojastart]').click()"); await pg.wait_for_timeout(400); continue
      await pg.evaluate("document.querySelector('[data-act=rojapick]').click()"); await pg.wait_for_timeout(400)
    print('a medias:', r['pot'])
    tB=await pg.evaluate("__t.D.tok(__t.D.myIdx)"); cB=await pg.evaluate("__t.D.fin(__t.D.myIdx).cash"); iB=await pg.evaluate("JSON.stringify(__t.D.my.items||{})")
    await pg.evaluate("window.__off=(window.__off+1)%7; __t.saveTeam(__t.D.my.id,{roja:{...__t.D.my.roja,d:'2000-01-01'}})"); await pg.wait_for_timeout(23000)
    print('día sig.:', json.loads(await pg.evaluate("JSON.stringify(__t.D.my.roja.run.st)")), 'tok', tB,'→',await pg.evaluate("__t.D.tok(__t.D.myIdx)"),'cash',cB,'→',await pg.evaluate("__t.D.fin(__t.D.myIdx).cash"),'items',iB,'→',await pg.evaluate("JSON.stringify(__t.D.my.items||{})"))
    # con roja delante: se pierde
    await pg.evaluate("__t.saveTeam(__t.D.my.id,{roja:{d:'2000-01-02',n:1,run:{lv:3,pot:[{k:'tok',n:5}],reds:0,st:'red',redAt:1,last:{lv:3,cards:[null,{k:'roja'},null,null],pick:1}}}})"); await pg.wait_for_timeout(300)
    t2=await pg.evaluate("__t.D.tok(__t.D.myIdx)"); await pg.wait_for_timeout(21000)
    print('roja delante:', json.loads(await pg.evaluate("JSON.stringify(__t.D.my.roja.run.st)")), 'tok', t2, '→', await pg.evaluate("__t.D.tok(__t.D.myIdx)"))
    await pg.evaluate("__t.render()"); print('no viernes:', await pg.evaluate("document.querySelector('.rj-head')?.nextElementSibling?.innerText.slice(0,60)"))
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
