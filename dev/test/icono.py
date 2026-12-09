# Sobre Icono, sobre de oro, ruleta y economía nueva (9 dic 2026)
import asyncio, json
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':400,'height':860},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    print('relPct T1', await pg.evaluate("__t.relPct()"), 'prize', await pg.evaluate("[__t.E.prize(0,8,1),__t.E.prize(7,8,1),__t.E.prize(0,8,2),__t.E.prize(7,8,2)]"))
    await pg.evaluate("(async()=>{const T=__t,D=T.D;const sq=D.my.squad.slice(0,20);await T.saveTeam(D.my.id,{squad:sq,tok:[{d:Date.now(),n:200,why:'test'}]});})()"); await pg.wait_for_timeout(800)
    print('tok', await pg.evaluate("__t.D.tok(__t.D.myIdx)"), 'squad', await pg.evaluate("__t.D.my.squad.length"))
    await pg.evaluate("__t.ACT.go('mercado');__t.S.msub='sobres';__t.render()"); await pg.wait_for_timeout(400)
    await pg.evaluate("document.querySelector('.packs')?.scrollIntoView()"); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/ico0.png')
    print('cards', await pg.evaluate("[...document.querySelectorAll('.pack-card b')].map(x=>x.textContent).join(',')"))
    res=[]
    for i in range(3):
      await pg.evaluate("__t.S.modal=null;__t.S.opening=false; __t.openPack('icono','tok')"); await pg.wait_for_timeout(900)
      res.append(await pg.evaluate("JSON.stringify((__t.S.modal&&__t.S.modal.prizes||[]).map(x=>[x.k,x.pid,x.tag]))"))
    print('icono x3 (solo 1 por semana):', res, 'tok', await pg.evaluate("__t.D.tok(__t.D.myIdx)"), 'esp', await pg.evaluate("JSON.stringify(__t.D.my.squad.filter(id=>__t.E.espOf(id)))"))
    await pg.wait_for_timeout(3500); await pg.screenshot(path='/tmp/ico1.png')
    # tope: forzar 3 héroes y 2 leyendas -> botón desactivado
    await pg.evaluate("(async()=>{const T=__t,D=T.D;const sq=D.my.squad.filter(id=>!T.E.espOf(id)).concat(T.E.ESP.her.slice(0,3),T.E.ESP.ley.slice(0,2));await T.saveTeam(D.my.id,{squad:sq,packs:{}});})()"); await pg.wait_for_timeout(600)
    await pg.evaluate("__t.S.modal=null;__t.render()"); await pg.wait_for_timeout(300)
    print('tope ->', await pg.evaluate("JSON.stringify(__t.iconCan(__t.D.my))"), await pg.evaluate("[...document.querySelectorAll('.pack-card')].pop().querySelector('button').textContent"))
    # solo leyendas llenas -> sale héroe
    await pg.evaluate("(async()=>{const T=__t,D=T.D;const sq=D.my.squad.filter(id=>T.E.espOf(id)!=='her');await T.saveTeam(D.my.id,{squad:sq,packs:{}});})()"); await pg.wait_for_timeout(600)
    await pg.evaluate("__t.S.modal=null;__t.S.opening=false; __t.openPack('icono','tok')"); await pg.wait_for_timeout(900)
    print('con 2 leyendas sale:', await pg.evaluate("JSON.stringify((__t.S.modal&&__t.S.modal.prizes||[]).map(x=>[x.k,x.tag]))"))
    await pg.evaluate("__t.S.modal=null;__t.render();document.querySelector('details.odds').open=true;document.querySelector('details.odds').scrollIntoView()"); await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/ico2.png',full_page=False)
    # oro: frecuencias con 4000 tiradas
    fr=await pg.evaluate("""(()=>{const T=__t;let h=0,l=0,N=0;for(let i=0;i<4000;i++){const tm={...T.D.my,squad:T.D.my.squad.filter(id=>!T.E.espOf(id)),packs:{}};}return 0})()""")
    # IA: aiDrop
    print('aiDrop', await pg.evaluate("(()=>{const T=__t,D=T.D;const ai=D.teams.find(t=>!t.owner);const pid=ai.squad[0];const d=T.aiDrop(ai,pid);return JSON.stringify({n:ai.squad.length,drop:d&&T.E.player(d).name,pos:d&&T.E.player(d).pos,inPos:T.E.player(pid).pos})})()"))
    print('cupMoney/clMoney t0', await pg.evaluate("[__t.cupMoney(0),__t.clMoney(0),__t.clTokens(0)]"))
    print('errs',errs[:4]); await b.close()
asyncio.run(main())
