# Prueba de la demo del Duelo: python3 dev/test/duelo.py [ancho alto] [semilla]  (antes: sh dev/test/preview.sh)
import sys
from playwright.sync_api import sync_playwright
w,h=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (390,844); sem=sys.argv[3] if len(sys.argv)>3 else 'a1'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    g=b.new_page(viewport={'width':w,'height':h},has_touch=True); errs=[]
    g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and '404' not in m.text else None); g.on('requestfailed',lambda r:None); g.on('response',lambda r:errs.append(f'{r.status} {r.url}') if r.status>=400 and 'favicon' not in r.url else None)
    g.goto(f'http://localhost:8766/duelo/demo.html?sem={sem}'); g.wait_for_selector('#re',timeout=90000); g.wait_for_timeout(2500); n=0
    def f():
        global n; g.screenshot(path=f'/tmp/du{w}-{n}.png'); n+=1
    f(); g.click('[data-r="1"]'); g.click('[data-a="5"]'); g.click('#re'); g.wait_for_timeout(600); f(); g.click('#si'); g.wait_for_timeout(1300); f(); g.wait_for_timeout(5000); f()
    gs=g.evaluate("__d.M.tl.goals.map(x=>[+x.t.toFixed(1),x.s])"); print('goles',gs,'res',g.evaluate("[__d.M.m.hg,__d.M.m.ag]"))
    if gs:
        g.evaluate(f"__d.V.seek({gs[0][0]}-4)"); g.wait_for_timeout(200)
        for k in range(5): g.wait_for_timeout(1100); f()
    # descanso: a la esquina con el entrenador, y vuelta
    g.evaluate("__d.V.seek(__d.M.tl.banners.find(b=>b.type==='half').t-.6)"); g.wait_for_function("__d.duelo.fase==='desc'",timeout=60000); g.wait_for_timeout(5000); f(); g.wait_for_timeout(6500); f()
    g.wait_for_function("!__d.M.pausa&&__d.duelo.fase==='pelea'",timeout=60000); print('tras el descanso',g.inner_text('#min'),g.inner_text('#gol'),g.inner_text('#sal')); g.wait_for_timeout(3000); f()
    g.click('#sal'); g.wait_for_timeout(1500); f(); g.wait_for_selector('#rev',timeout=90000); g.wait_for_timeout(1500); f(); print('tokens',g.evaluate('__d.D.tok'),'marcador',g.inner_text('#gol'),'fps',g.evaluate('__d.duelo.fps'))
    g.click('#rev'); g.wait_for_timeout(500); g.click('#no'); g.wait_for_timeout(500); print('vuelve',g.is_visible('#re')); print('ok',not errs,'errs',errs); b.close()
