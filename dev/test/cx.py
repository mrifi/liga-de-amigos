# Contrapartidas (21 dic 2026): explicación en Alineación, «Poner su contra» y la contra del rival en el panel en directo
import asyncio, json
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':800},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    # Alineación con la táctica abierta
    await pg.evaluate(CL+"localStorage.setItem('tac-open','1');__t.ACT.go('equipo:xi')"); await pg.wait_for_timeout(800)
    txt=await pg.evaluate("document.querySelector('.cxbox')?.innerText||'NO'"); print('CXBOX', txt.replace('\n',' | ')[:600])
    opt=await pg.evaluate("[...document.querySelectorAll('#t-form option')].slice(0,3).map(o=>o.textContent)"); print('OPT', opt)
    await pg.evaluate(CL+"document.querySelector('.cxbox').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300); await pg.evaluate(CL); await pg.screenshot(path='/tmp/cx1.png')
    has=await pg.evaluate("!!document.querySelector('.cxbox [data-act=tacapply]')")
    if has:
      arg=await pg.evaluate("document.querySelector('.cxbox [data-act=tacapply]').dataset.arg")
      await pg.evaluate("document.querySelector('.cxbox [data-act=tacapply]').click()"); await pg.wait_for_timeout(800)
      tac=await pg.evaluate("JSON.stringify(__t.D.my.tac)"); print('PUESTA', arg, tac)
      txt2=await pg.evaluate("document.querySelector('.cx-riv')?.innerText||'NO'"); print('DESPUES', txt2.replace('\n',' | ')[:300])
    # directo: el panel queda como antes (sin la táctica del rival ni «Elegir su contra»)
    await pg.evaluate("""(()=>{const {E,teamByIdx,openViewer,openTacPanel}=__t,D=__t.D,S=__t.S;const fr=E.simulateFriendly(S.cfg,D.teams,D.myIdx,(D.myIdx+1)%D.n,D.Sx,D.cur,'x1');
      window.__cxm=fr.m.cx; localStorage.setItem('mv-view','2d');
      const mg={side:0,bench:fr.pre.side[0].bench,onOrder:o=>{window.__ord=o}};mg.openPanel=info=>openTacPanel(info,mg,'k1');
      openViewer({match:fr.m,H:teamByIdx(fr.m.h),A:teamByIdx(fr.m.a),live:{at:Date.now()-260000},speed:4,manage:mg});})()""")
    await pg.wait_for_timeout(2500); print('match.cx', await pg.evaluate("window.__cxm"))
    await pg.evaluate("document.querySelector('.mv-tacb').click()"); await pg.wait_for_timeout(500)
    print('PANEL rival', await pg.evaluate("!!document.querySelector('.tacov .cx-riv')"), 'boton', await pg.evaluate("!!document.querySelector('[data-ta=cxset]')"))
    print('errs',errs[:3]); await b.close()
asyncio.run(main())
