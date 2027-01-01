# Duelos dentro del juego, con dos móviles de verdad compartiendo la base de datos (fake2.js):  python3 dev/test/duelos.py [ancho alto]
# Antes: sh dev/test/preview.sh. Comprueba retos, límites, tokens, avisos, partido en directo, final, clasificación, repetición y que nadie más cambia.
import sys, json
from playwright.sync_api import sync_playwright
W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (390,844); U='http://localhost:8766/preview2.html'; mal=[]
def ok(n,c,x=''):
    print('OK ' if c else 'MAL',n,x,flush=True); 
    if not c: mal.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
    cx=b.new_context(viewport={'width':W,'height':H},has_touch=True); errs=[]; n=[0]
    def pag(me):
        g=cx.new_page(); g.add_init_script(f"sessionStorage.setItem('me','{me}')"); g.on('pageerror',lambda e:errs.append(me+': '+str(e)[:300])); g.on('console',lambda m:errs.append(me+': '+m.text[:300]) if m.type in('error','warning') and 'GPU' not in m.text and 'WebGL' not in m.text and '404' not in m.text and 'favicon' not in m.text else None)
        g.on('response',lambda r:errs.append(f'{r.status} {r.url}') if r.status>=400 and 'favicon' not in r.url else None); g.goto(U); g.wait_for_timeout(900); return g
    def foto(g,t): g.bring_to_front(); g.wait_for_timeout(350); g.screenshot(path=f'/tmp/dj{W}-{t}.png')
    lim="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());if(__t.S.modal&&__t.S.modal.type==='tuto')__t.S.modal=null;__t.render();"
    a=pag('u1'); a.evaluate("document.querySelector('#newleague').requestSubmit()"); a.wait_for_timeout(2500)
    # tres humanos: u1, u2 y u3. La liga empieza mañana a las 21:00 para que no choque
    a.evaluate("""async()=>{const S=__t.S,d=new Date();d.setDate(d.getDate()+2);d.setHours(21,0,0,0);await S.db.doc('liga/config').update({firstKick:d.getTime(),forcedAt:{}});for(const [t,u] of [['t0','u1'],['t2','u2'],['t3','u3']])await S.db.doc('equipos/'+t).update({owner:u,welcomed:[u],tutoOk:true});}"""); a.wait_for_timeout(600)
    c=pag('u2'); [g.evaluate("for(const k of ['tuto','tuto-ok','tuto-visto'])localStorage.setItem(k,'1');"+lim) for g in (a,c)]
    tok=lambda g,i:g.evaluate(f"__t.D.tok({i})"); t0=[tok(a,i) for i in range(8)]; print('tokens de salida',t0)
    st=lambda g:g.evaluate("Object.values(__t.S.duelos).sort((x,y)=>x.t-y.t).map(d=>__t.duEst(d))")
    a.evaluate(lim); foto(a,'0-inicio'); a.evaluate("document.querySelector('.du-ban').click()"); foto(a,'1-retar')
    ok('sin desborde',not a.evaluate("document.documentElement.scrollWidth>innerWidth+1")); ok('la IA y yo no salimos como rivales',a.evaluate("document.querySelectorAll('.du-o.riv button').length")==2)
    a.click('[data-arg="riv|2"]'); a.click('[data-arg="ap|3"]'); a.click('[data-act=dureta]'); a.wait_for_timeout(700)
    ok('reto: quien reta aparta 3',tok(a,0)==t0[0]-3 and tok(c,0)==t0[0]-3); ok('el rival aún no pone nada',tok(c,2)==t0[2]); foto(a,'2-esperando')
    a.evaluate("__t.S.due.riv=2;__t.duReta()"); a.wait_for_timeout(300); ok('no se puede repetir el reto sin contestar',len(st(a))==1)
    c.bring_to_front(); c.evaluate(lim); c.wait_for_selector('.sheet .du-av',timeout=15000); ok('al rival le salta la ventana',True); foto(c,'3-aviso'); ok('globo en el menú',c.evaluate("!!document.querySelector('nav .nbadge')"))
    c.click('.sheet [data-act=duno]'); c.wait_for_timeout(1500); ok('dice que no: vuelven los tokens',tok(a,0)==t0[0] and st(a)==['no']); ok('a quien retó le avisa',a.evaluate("!!document.querySelector('.toast')") )
    # retirar
    a.evaluate("__t.S.due={riv:2,ap:5,hora:'ya'};__t.duReta()"); a.wait_for_timeout(500); ok('aparta 5',tok(a,0)==t0[0]-5); a.evaluate("__t.ACT.ducan(Object.values(__t.S.duelos).sort((x,y)=>y.t-x.t)[0].id)"); a.click('[data-act=confirm]'); a.wait_for_timeout(500); ok('retirado: vuelven',tok(a,0)==t0[0] and st(a)[-1]=='can')
    # caduca sin tocar nada
    a.evaluate("__t.S.due={riv:2,ap:2,hora:'ya'};__t.duReta()"); a.wait_for_timeout(500); a.evaluate("__salta(61*60000)"); a.wait_for_timeout(1500); ok('caduca en 1 h y vuelven',tok(a,0)==t0[0] and st(c)[-1]=='cad'); ok('caducado no se puede aceptar',c.evaluate("(async()=>{const d=Object.values(__t.S.duelos).sort((x,y)=>y.t-x.t)[0];await __t.duContesta(d.id,true);return __t.duEst(__t.S.duelos[d.id])})()")=='cad')
    # no encima de un partido oficial
    ok('choca con la liga',a.evaluate("(()=>{const k=__t.S.cfg.firstKick;return [k-10*60000,k-1000,k,k+5*60000,k+11*60000].every(t=>__t.duChoque(t))&&!__t.duChoque(k-20*60000)&&!__t.duChoque(k+15*60000)})()"))
    # demasiados tokens / rivales raros
    a.evaluate("__t.S.due={riv:2,ap:99,hora:'ya'};__t.duReta()"); a.evaluate("__t.S.due={riv:1,ap:1,hora:'ya'};__t.duReta()"); a.evaluate("__t.S.due={riv:0,ap:1,hora:'ya'};__t.duReta()"); a.wait_for_timeout(500); ok('ni 99 tokens, ni contra la IA, ni contra ti',len(st(a))==3)
    # el bueno
    a.evaluate("__t.S.due={riv:2,ap:4,hora:'ya'};__t.duReta()"); a.wait_for_timeout(500); c.bring_to_front(); c.wait_for_selector('.sheet [data-act=dusi]',timeout=15000); c.evaluate("__t.ACT.dusi(Object.values(__t.S.duelos).sort((x,y)=>y.t-x.t)[0].id)"); c.evaluate("__t.ACT.dusi(Object.values(__t.S.duelos).sort((x,y)=>y.t-x.t)[0].id)"); c.wait_for_timeout(700)
    ok('aceptado: los dos tienen 4 apartados',tok(a,0)==t0[0]-4 and tok(a,2)==t0[2]-4 and tok(c,0)==t0[0]-4); ok('al aceptar se abre el ring',c.evaluate("!!__t.DU")); c.wait_for_function("__t.DU&&__t.DU.P",timeout=90000); foto(c,'4-cuenta-atras')
    a.bring_to_front(); a.wait_for_selector('.sheet [data-act=duver]',timeout=15000); ok('a quien retó le salta «Al ring»',True); foto(a,'5-al-ring'); a.click('.sheet [data-act=duver]'); a.wait_for_function("__t.DU&&__t.DU.P",timeout=90000)
    a.wait_for_function("__t.DU.V",timeout=90000); c.bring_to_front(); c.wait_for_function("__t.DU.V",timeout=90000); db=a.evaluate("(async()=>Object.keys(await __db()).filter(k=>k.startsWith('duelosp/')).length)()"); ok('un solo partido aunque lo monten dos',db==1)
    c.wait_for_timeout(6000); foto(c,'6-pelea'); ok('el pre es neutral y al 100 %',a.evaluate("(async()=>{const d=Object.entries(await __db()).find(([k])=>k.startsWith('duelosp/'))[1];return d.pre[0].neu===1&&d.pre[0].side.every(s=>Object.values(s.p).every(x=>x[1]===100))})()"))
    ok('mismo marcador en los dos',a.inner_text('.du-sc')==c.inner_text('.du-sc'))
    # cambio de táctica en directo
    c.click('[data-act=dutac]'); c.wait_for_selector('.tacov',timeout=8000); foto(c,'7-tactica'); c.keyboard.press('Escape'); ok('Escape cierra la táctica y no el ring',c.evaluate("!document.querySelector('.tacov')&&!!__t.DU"))
    c.evaluate("""()=>{const DU=__t.DU;const d=__t.duDoc(DU.id);return __t.S.db.doc('ordenes/due-s'+d.season+'-r'+DU.id+'-t2').set({season:d.season,round:DU.id,col:'due',team:2,list:[{k:'tac',tac:{ment:'ofe',press:'alt',est:'dir'},m:20,t:Date.now()}]})}"""); c.wait_for_timeout(800)
    # recargar a mitad: todo sigue
    a.bring_to_front(); a.reload(); a.wait_for_timeout(1500); a.evaluate(lim); ok('recargar a mitad: la tarjeta sale en directo',a.evaluate("!!document.querySelector('.du-c .lvdot')")); foto(a,'8-inicio-directo')
    # descanso
    c.bring_to_front(); ini=c.evaluate("Object.values(__t.S.duelos).find(d=>d.ini).ini"); [c.evaluate(f"(async()=>{{for(let k=0;k<1;k++)__salta(28000)}})()") or c.wait_for_timeout(3000) for _ in range(8)]
    c.evaluate(f"__salta({ini}+241000-Date.now())"); c.wait_for_timeout(12000); ok('descanso',c.inner_text('.du-min')=='Descanso',c.inner_text('.du-min')); foto(c,'9-descanso'); ok('el botón pide preparar la segunda parte','segunda' in c.inner_text('.du-pie').lower())
    [c.evaluate("__salta(30000)") or c.wait_for_timeout(2800) for _ in range(9)]
    c.evaluate(f"__salta({ini}+521000-Date.now())"); c.wait_for_selector('.du-pan h2',timeout=120000); c.wait_for_timeout(1500); foto(c,'10-final'); res=c.evaluate("(()=>{const d=Object.values(__t.S.duelos).find(d=>d.ini);return [d.res,d.fin]})()"); ok('cerrado',bool(res[0]),res)
    x,y=res[0]; g=(x>y)-(x<y); ok('tokens: el que gana +4, el que pierde −4',tok(a,0)==t0[0]+4*g and tok(a,2)==t0[2]-4*g and tok(c,0)==t0[0]+4*g,(x,y,tok(a,0),tok(a,2)))
    ok('marcador final igual al guardado',c.inner_text('.du-sc')==f'{x}-{y}'); ok('la orden en directo cuenta',a.evaluate("(async()=>Object.entries(await __db()).find(([k])=>k.startsWith('duelosp/'))[1].m[0].ev.some(e=>e.t==='tac'&&e.s===1))()"))
    # cerrar otra vez desde los dos: no cambia nada
    antes=a.evaluate("(async()=>JSON.stringify(Object.entries(await __db()).filter(([k])=>k.startsWith('duelo'))))()"); [q.evaluate("__t.duCierra(Object.values(__t.S.duelos).find(d=>d.ini))") for q in (a,c,a)]; ok('cerrarlo tres veces más no cambia nada',antes==a.evaluate("(async()=>JSON.stringify(Object.entries(await __db()).filter(([k])=>k.startsWith('duelo'))))()"))
    ok('nadie más ha cambiado',all(tok(a,i)==t0[i] for i in range(8) if i not in(0,2))); ok('ni dinero ni experiencia ni jornadas',a.evaluate("(async()=>{const b=await __db();return Object.keys(b).filter(k=>/^(jornadas|copa|champions)\\//.test(k)&&b[k].fin).length})()")==0)
    c.click('.du-pan [data-act=ducierra]'); c.wait_for_timeout(900); ok('al cerrar sale la clasificación del ring',c.evaluate("__t.S.view==='due'&&!!document.querySelector('.du-bar')&&!__t.DU&&document.querySelector('.du-g').getBoundingClientRect().top<innerHeight*.6")); foto(c,'11-clasificacion'); c.evaluate("window.scrollTo(0,700)"); foto(c,'12-historial')
    ok('sin restos',c.evaluate("!document.querySelector('.du-ov')&&document.body.style.overflow===''&&!Object.keys(__t.S.dup).length"))
    # repetición
    c.evaluate("window.scrollTo(0,0)"); c.click('[data-act=durep]'); c.wait_for_function("__t.DU&&__t.DU.V",timeout=90000); c.wait_for_timeout(2500); foto(c,'13-repeticion'); c.click('[data-act=dusalta]'); c.wait_for_selector('.du-pan h2',timeout=120000); ok('la repetición acaba igual',c.inner_text('.du-sc')==f'{x}-{y}'); c.keyboard.press('Escape'); c.wait_for_timeout(400)
    # segundo duelo con hora, no aparece nadie → anulado; y tope de 2 al día
    print('errores',errs[:8]); 
    hh=a.evaluate("(()=>{const d=new Date(Date.now()+40*60000);d.setSeconds(0,0);return d.toTimeString().slice(0,5)})()"); a.evaluate(f"__t.S.due={{riv:2,ap:1,hora:'{hh}'}};__t.duReta()"); a.wait_for_timeout(500); idd=a.evaluate("Object.values(__t.S.duelos).sort((x,y)=>y.t-x.t)[0].id"); c.evaluate(f"__t.duContesta('{idd}',true)"); c.wait_for_timeout(600); ok('con hora: aceptado',st(a)[-1]=='ok',hh); ok('no abre el ring todavía',not c.evaluate("!!__t.DU"))
    dia=a.evaluate("new Date(Object.values(__t.S.duelos).find(d=>d.ini).ini).getDate()===new Date(Date.now()+80*60000).getDate()")
    if dia: a.evaluate("__t.S.due={riv:3,ap:1,hora:'ya'};__t.duReta()"); a.wait_for_timeout(400); ok('tope de 2 al día',st(a)[-1]=='ok' and len(st(a))==5,st(a))
    a.evaluate("__t.S.view='inicio';__t.render()"); foto(a,'14-con-hora'); base=tok(a,0); a.evaluate("__salta(56*60000)"); a.wait_for_timeout(3500); ok('nadie aparece en 15 min: anulado y vuelven',st(a)[-1]=='anu' and tok(a,0)==base+1,st(a))
    ok('sin errores',not errs,errs[:6]); print('RESULTADO','TODO BIEN' if not mal else 'FALLAN: '+', '.join(mal)); b.close()
