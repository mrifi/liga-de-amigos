# Táctica secreta (27 dic 2026): los cambios tácticos de un amigo no salen en el visor del rival ni de quien mira; los propios, los de la IA y las sustituciones sí
import asyncio
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
JS="""async ([yo, humano])=>{const {E,teamByIdx,openViewer}=__t,D=__t.D,S=__t.S;
 const fr=E.simulateFriendly(S.cfg,D.teams,D.myIdx,(D.myIdx+1)%D.n,D.Sx,D.cur,'sec1'),b=fr.pre.side[1].bench.find(x=>E.player(x).pos!=='POR'),xi=(fr.pre.side[1].xi||[]).map(x=>x.id||x);
 const out0=xi.find(x=>E.player(x)&&E.player(x).pos==='DC')||xi[10];
 const ords=[{k:'tac',tac:{ment:'ofe',press:'alt',est:'con'},m:20,s:1,t:1},{k:'form',form:'5-4-1',m:26,s:1,t:2},{k:'sub',out:out0,in:b,m:32,s:1,t:3},{k:'tac',tac:{ment:'def',press:'baj',est:'dir'},m:38,s:0,t:4}];
 const m=E.resultFromPre(fr.pre,ords),H={...teamByIdx(m.h),owner:'yo'},A={...teamByIdx(m.a),owner:humano?'amigo':null};
 const log={ban:new Set(),chip:new Set(),com:new Set()};
 openViewer({match:m,H,A,speed:8,mySide:yo,myOrders:yo==null?null:()=>ords.filter(x=>x.s===yo)});
 await new Promise(r=>setTimeout(r,600));
 const root=document.querySelector('.mv')||document.querySelector('.mv-ords').closest('div').parentElement, sk=document.querySelector('.mv-seek');
 const T=()=>{const g=q=>[...document.querySelectorAll(q)].map(x=>x.innerText).join(' ');log.ban.add(g('.mv-ban.on.tac'));log.com.add(g('.mv-comm'));log.chip.add(g('.mv-och.riv'))};
 const max=+sk.max; for(let i=Math.round(max*.17);i<max*.48;i+=1){sk.value=i;sk.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));T()}
 const nar=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Relato');nar&&nar.click();await new Promise(r=>setTimeout(r,900));
 const feed=[...document.querySelectorAll('.mv-feed li')].map(x=>x.innerText.replace(/\\s+/g,' ')).filter(x=>/Táctica|Cambia a|Entra|puestos/.test(x));
 const F=(s,re)=>[...s].filter(x=>re.test(x)).map(x=>x.replace(/\\s+/g,' '));
 const ev=m.ev.filter(e=>['tac','cam','swap'].includes(e.t)&&e.m<45).map(e=>e.t+e.s+'@'+e.m);
 __t.ACT.vclose&&__t.ACT.vclose();
 return {ev:ev.join(' '),ban:F(log.ban,/./),com:F(log.com,/Táctica|Cambia a|Cambio/),chip:F(log.chip,/./),feed}}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for n,yo,hum in [('YO vs AMIGO',0,True),('EL AMIGO',1,True),('MIRÓN',None,True),('YO vs IA',0,False)]:
      pg=await b.new_page(viewport={'width':390,'height':800}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
      await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
      await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
      await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(500); await pg.evaluate(CL)
      r=await pg.evaluate(JS,[yo,hum]); print('==',n); [print('  ',k,v) for k,v in r.items()]; print('   errs',errs)
      await pg.close()
    await b.close()
asyncio.run(main())
