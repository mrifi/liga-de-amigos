#!/bin/sh
# Imagen de anuncio (plantilla 'aviso' del bot) -> public/img/anuncios/<nombre>.jpg
# Uso, desde la raíz del repo:  sh dev/tools/aviso.sh <nombre> spec.json
# spec.json: {"kicker":"NOVEDAD","titulo":"...","color":"#14532d","lines":["..."],"stepsT":"Y ADEMÁS","steps":["..."],"pie":"... · ⭐ Liga de los Panas"}
set -e
R=$(cd "$(dirname "$0")/../.." && pwd); W=/tmp/newsr; mkdir -p $W/news
cp -r "$R/bot/news/." $W/news/; [ -d $W/img ] || cp -r "$R/public/img" $W/img
[ -d $W/node_modules/puppeteer-core ] || (cd $W && npm init -y >/dev/null && npm i --silent puppeteer-core@23)
cat > $W/_run.mjs <<'JS'
import fs from 'node:fs'; import { render } from './news/news.mjs';
const [out, spec] = process.argv.slice(2); fs.writeFileSync(out, await render('aviso', JSON.parse(fs.readFileSync(spec, 'utf8')))); process.exit(0);
JS
SPEC=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
(cd $W && CHROME_PATH=${CHROME_PATH:-/usr/bin/google-chrome} node _run.mjs "$R/public/img/anuncios/$1.jpg" "$SPEC")
echo "public/img/anuncios/$1.jpg"
