import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300])); pg.on('console',lambda m: m.type=='log' and m.text.startswith('ORDER') and print(m.text[:200]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    await pg.evaluate("__t.saveTeam(__t.D.my.id,{presets:[{form:'5-3-2',tac:{ment:'def',press:'baj',est:'con'}},{form:'4-3-3',tac:{ment:'ofe',press:'alt',est:'dir'}}]})"); await pg.wait_for_timeout(400)
    r=await pg.evaluate("""(()=>{const {E,teamByIdx,openViewer,openTacPanel}=__t,D=__t.D,S=__t.S;const fr=E.simulateFriendly(S.cfg,D.teams,D.myIdx,(D.myIdx+1)%D.n,D.Sx,D.cur,'x1');
      const m=E.resultFromPre(fr.pre,[{s:0,k:'form',form:'5-3-2',m:20}]); window.__m=m;
      localStorage.setItem('mv-view','2d');
      const mg={side:0,bench:fr.pre.side[0].bench,onOrder:o=>console.log('ORDER '+JSON.stringify(o))};mg.openPanel=info=>{window.__info=JSON.parse(JSON.stringify(info));openTacPanel(info,mg,'k1')};
      openViewer({match:m,H:teamByIdx(m.h),A:teamByIdx(m.a),live:{at:Date.now()-E.PLAY_MS*0.45},speed:1,manage:mg});
      return JSON.stringify({fm:m.fm,fm2:m.fm2,ev:m.ev.filter(e=>e.t==='tac')})})()""")
    print(r)
    await pg.wait_for_timeout(2500)
    await pg.evaluate("document.querySelector('.mv-tacb').click()"); await pg.wait_for_timeout(800)
    print('info', await pg.evaluate("JSON.stringify({form:__info.form,mnow:__info.mnow,pos:__info.on.map(p=>p.pos+'@'+p.x+','+p.y)})"))
    await pg.screenshot(path='/tmp/fchg1.png')
    # preview of a different formation, then preset tap
    await pg.evaluate("document.querySelector('[data-tf=\"4-4-2\"]').click()"); await pg.wait_for_timeout(400)
    await pg.screenshot(path='/tmp/fchg2.png')
    await pg.evaluate("document.querySelector('[data-tpre=\"1\"]').click()"); await pg.wait_for_timeout(400)
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
