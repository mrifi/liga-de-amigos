# Tarjeta Roja: viernes simulado, partida gratis, cartas, cobrar, roja y pagar/rendirse, entradas de pago y cobro automático al día siguiente
import asyncio, json
from playwright.async_api import async_playwright
CL="document.querySelectorAll('.tuto-ov').forEach(x=>x.remove());"
FRI="const _g=Date.prototype.getDay; window.__off=(5-_g.call(new Date())+7)%7; Date.prototype.getDay=function(){return (_g.call(this)+window.__off)%7};"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':400,'height':900},device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:300]+' @ '+str(getattr(e,'stack',''))[:600]))
    await pg.add_init_script(FRI)
    await pg.goto('http://localhost:8766/preview.html');await pg.wait_for_timeout(500); await pg.evaluate("localStorage.clear()")
    await pg.evaluate("document.querySelector('#newleague').requestSubmit()");await pg.wait_for_timeout(1500)
    await pg.evaluate(CL+"document.querySelector('[data-act=claim]').click()");await pg.wait_for_timeout(800)
    await pg.evaluate(CL+"__t.S.view='inicio';__t.render()"); await pg.wait_for_timeout(400)
    print('tu dia roja', await pg.evaluate("!!document.querySelector('.daily [data-act=mini][data-arg=roja]')"), '| banner', await pg.evaluate("document.querySelector('.rj-ban')?.innerText"))
    el=await pg.query_selector('.mini-card'); await el.screenshot(path='/tmp/rj0.png')
    tok=lambda: pg.evaluate("__t.D.tok(__t.D.myIdx)")
    st=lambda: pg.evaluate("JSON.stringify(__t.D.my.roja)")
    t0=await tok(); print('tokens', t0)
    await pg.evaluate("__t.ACT.mini('roja')"); await pg.wait_for_timeout(300)
    await pg.screenshot(path='/tmp/rj1.png')
    await pg.evaluate("document.querySelector('[data-act=rojastart]').click()"); await pg.wait_for_timeout(500)
    print('start, tokens', await tok(), '(gratis)')
    await pg.screenshot(path='/tmp/rj2.png')
    # juega hasta roja o nivel 4
    for i in range(12):
      r=json.loads(await st())['run']
      if r['st']!='play' or r['lv']>4: break
      await pg.evaluate("document.querySelector('[data-act=rojapick][data-arg=\"1\"]').click()"); await pg.wait_for_timeout(700)
    r=json.loads(await st())['run']; print('tras picks:', r['st'], 'lv', r['lv'], 'pot', r['pot'])
    await pg.screenshot(path='/tmp/rj3.png')
    if r['st']=='play':
      cash0=await pg.evaluate("__t.D.fin(__t.D.myIdx).cash"); it0=await pg.evaluate("JSON.stringify(__t.D.my.items)")
      await pg.evaluate("document.querySelector('[data-act=rojacash]').click()"); await pg.wait_for_timeout(600)
      print('cobrado → tokens', await tok(), 'cash', cash0, '→', await pg.evaluate("__t.D.fin(__t.D.myIdx).cash"), 'items', it0, '→', await pg.evaluate("JSON.stringify(__t.D.my.items)"))
    else:
      print('roja: coste', await pg.evaluate("document.querySelector('[data-act=rojapay]')?.innerText"))
      await pg.evaluate("document.querySelector('[data-act=rojaquit]').click()"); await pg.wait_for_timeout(500)
    await pg.screenshot(path='/tmp/rj4.png')
    # forzar una roja: segunda partida (pago 5) y picks con rndInt trucado
    t1=await tok()
    await pg.evaluate("document.querySelector('[data-act=rojastart]').click()"); await pg.wait_for_timeout(500)
    print('2ª partida: tokens', t1, '→', await tok())
    # sube a tokens para poder pagar
    await pg.evaluate("__t.saveTeam(__t.D.my.id,{tok:[...(__t.D.my.tok||[]),{n:40,why:'test',d:Date.now()}]})"); await pg.wait_for_timeout(400)
    for i in range(20):
      r=json.loads(await st())['run']
      if r['st']=='red': break
      if r['st']!='play': print('fin sin roja', r['st']); break
      await pg.evaluate("document.querySelector('[data-act=rojapick]:not([disabled])').click()"); await pg.wait_for_timeout(600)
    r=json.loads(await st())['run']; print('estado', r['st'], 'lv', r['lv'], 'reds', r['reds'], 'pot', len(r['pot']))
    if r['st']=='red':
      await pg.screenshot(path='/tmp/rj5.png')
      tA=await tok(); print('botón', await pg.evaluate("document.querySelector('[data-act=rojapay]').innerText"))
      await pg.evaluate("document.querySelector('[data-act=rojapay]').click()"); await pg.wait_for_timeout(500)
      r=json.loads(await st())['run']; print('pagado', tA, '→', await tok(), 'st', r['st'], 'after', r.get('after'), 'redAt', r.get('redAt'))
      print('cartas activas', await pg.evaluate("document.querySelectorAll('[data-act=rojapick]:not([disabled])').length"))
      await pg.screenshot(path='/tmp/rj6.png')
      await pg.evaluate("document.querySelector('[data-act=rojapick]:not([disabled])').click()"); await pg.wait_for_timeout(600)
      r=json.loads(await st())['run']; print('tras elegir:', r['st'], 'lv', r['lv'], 'último', r['last']['cards'][r['last']['pick']])
    # día siguiente con partida a medias → cobro automático
    r=json.loads(await st())['run']
    if r['st']=='play' and r['pot'] and not r.get('after'):
      tB=await tok(); await pg.evaluate("window.__off=(window.__off+1)%7; const R=__t.D.my.roja; __t.saveTeam(__t.D.my.id,{roja:{...R,d:'2000-01-01'}}); __t.S.miniT=0"); await pg.wait_for_timeout(500)
      await pg.evaluate("__t.S.miniT=0"); await pg.wait_for_timeout(9500)
      print('auto día sig.:', json.loads(await st())['run']['st'], 'tokens', tB, '→', await tok())
    await pg.evaluate("window.__off=(window.__off+5)%7;__t.render()"); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/rj7.png')
    print('no viernes:', await pg.evaluate("document.querySelector('.rj-head')?.nextElementSibling?.innerText.slice(0,80)"))
    print('errs',errs[:5]); await b.close()
asyncio.run(main())
