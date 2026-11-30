# Renderiza cal.html y opciones.html a JPG en public/img/anuncios/ (uso: python3 dev/tools/temporadas/render.py)
import asyncio, os
from playwright.async_api import async_playwright
D=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(D,'../../../public/img/anuncios')
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':1080,'height':1350})
    for n in ['cal','opciones']:
      await pg.goto('file://'+os.path.join(D,n+'.html')); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(300)
      el=await pg.query_selector('section'); await el.screenshot(path=os.path.join(OUT,'t2-'+n+'.jpg'),type='jpeg',quality=90)
    await b.close()
asyncio.run(main())
