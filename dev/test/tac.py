import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':800},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300])); pg.on('console',lambda m: m.type=='log' and print('LOG',m.text[:200]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500)
    await pg.evaluate("""(()=>{const {E,teamByIdx,openViewer,openTacPanel}=__t,D=__t.D,S=__t.S;const fr=E.simulateFriendly(S.cfg,D.teams,D.myIdx,(D.myIdx+1)%D.n,D.Sx,D.cur,'x1');
      localStorage.setItem('mv-view','2d');
      const mg={side:0,bench:fr.pre.side[0].bench,onOrder:o=>console.log('ORDER '+JSON.stringify(o))};mg.openPanel=info=>openTacPanel(info,mg,'k1');
      openViewer({match:fr.m,H:teamByIdx(fr.m.h),A:teamByIdx(fr.m.a),live:{at:Date.now()-260000},speed:4,manage:mg});})()""")
    await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/tac0.png')
    await pg.evaluate("document.querySelector('.mv-tacb').click()"); await pg.wait_for_timeout(500)
    await pg.screenshot(path='/tmp/tac1.png', full_page=False)
    ids=await pg.evaluate("[...document.querySelectorAll('.tacov [data-tp]')].map(b=>b.dataset.tp)")
    print(ids)
    xi=[i for i in ids if i.startswith('xi:')][9]; bn=[i for i in ids if i.startswith('bn:')][0]
    await pg.evaluate(f"document.querySelector('[data-tp=\"{xi}\"]').click()"); await pg.wait_for_timeout(200)
    await pg.evaluate(f"document.querySelector('[data-tp=\"{bn}\"]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('.tacov').scrollTo(0,0)")
    await pg.screenshot(path='/tmp/tac2.png')
    await pg.evaluate("document.querySelector('[data-ta=sub]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('[data-tk=\"ment:ofe\"]').click(); document.querySelector('[data-tf=\"4-4-2\"]')?.click()"); await pg.wait_for_timeout(200)
    await pg.evaluate("document.querySelector('.tacov').scrollTo(0,99999)"); await pg.wait_for_timeout(200)
    await pg.screenshot(path='/tmp/tac3.png')
    await pg.evaluate("document.querySelector('[data-ta=tac]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('.tacov').scrollTo(0,0)")
    await pg.screenshot(path='/tmp/tac4.png')
    print('errs',errs[:3]); await b.close()
asyncio.run(main())
