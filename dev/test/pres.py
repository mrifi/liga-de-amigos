# Presencia en el resumen final (23 dic 2026): quien abre el directo a mitad de partido debe salir «conectado»
# aunque el visor se abriera con un documento viejo (solo los primeros tramos sorteados).
import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':390,'height':800}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(800)
    r=await pg.evaluate("""(()=>{const {S,D}=__t, me=D.myIdx, riv=(me+1)%D.n, at=Date.now()-20*60000;
      const pr0={0:[],1:[]}, prAll={0:[],1:[]}; for(let g=2;g<=30;g++) prAll[g]=[me];
      const old={season:D.Sx,round:'clx5',at,lv:1,pre:[{h:me,a:riv}],m:[{h:me,a:riv,hg:4,ag:2}],sl:{0:'a',1:'b'},pr:pr0};
      S.clRaw['s9-r5']={...old}; S.vivo={...(S.vivo||{}),'champions_s9-r5':{sl:{2:'c'},pr:prAll}};
      const m={h:me,a:riv,hg:4,ag:2};
      const otro={...old,round:'clx6',at:at+1};   // un documento que no existe ahora: se queda como estaba
      return {ahora:__t.presSummary(old,m), sinDoc:__t.presSummary(otro,m), igual:__t.docNow(old)!==old};})()""")
    for k,v in r.items(): print(k, v)
    print('errs', errs)
    await b.close()
asyncio.run(main())
