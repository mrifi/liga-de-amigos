#!/bin/sh
# Construye public/ a partir de dev/ (fuentes). Uso, desde la raíz del repo:  sh dev/build.sh
#   PALCO=1 sh dev/build.sh   -> además recompila el Palco 3D (dev/ciudad, necesita npm install la primera vez)
#   PENALTIS=1 sh dev/build.sh -> además recompila la escena de penaltis (dev/penaltis, npm install la primera vez)
#   DUELO=1 sh dev/build.sh -> además recompila el ring 3D (dev/duelo, usa los node_modules de dev/penaltis)
# public/img, public/lib y public/palco/{img,snd} viven solo en public/ (no se borran).
set -e
R=$(cd "$(dirname "$0")/.." && pwd); D="$R/dev"; OUT="$R/public"
for f in data.js engine.js matchviz.js app.js; do cp "$D/liga/$f" "$OUT/$f"; done
cp "$D/web/web.js" "$D/web/firebase-config.js" "$OUT/"
python3 - "$D/liga/index.html" "$OUT/index.html" "$D/web/gate.css" <<'PY'
import sys, time
s=open(sys.argv[1]).read(); css=open(sys.argv[3]).read()
s=s.replace('<title>Liga de Amigos</title>','<title>Liga de Amigos</title>\n<meta name="description" content="Tu liga de fútbol con tus amigos: alineaciones, fichajes, estadio y partidos en directo.">\n<meta name="theme-color" content="#06100b">\n<link rel="icon" href="img/comp/liga.webp">',1)
s=s.replace('</style>',css+'</style>',1)
s=s.replace('<script src="data.js"></script>','<script>window.claudeReady=new Promise(r=>window.__claudeReady=r)</script>\n<script type="module" src="web.js"></script>\n<script src="data.js"></script>',1)
v=str(int(time.time()))  # versión: evita que el móvil mezcle archivos viejos (caché) con nuevos
for f in ['data.js','engine.js','matchviz.js','app.js']: s=s.replace(f'<script src="{f}"></script>', f'<script src="{f}?v={v}"></script>',1)
open(sys.argv[2],'w').write(s)
PY
if [ -n "$PALCO" ]; then (cd "$D/ciudad" && [ -d node_modules ] || npm install --silent; cd "$D/ciudad" && npx esbuild src/main.js --bundle --minify --outfile="$OUT/palco/main.js"); fi
V=$(date +%s); sed -e "s#src=\"js/data.js\"#src=\"../data.js?v=$V\"#" -e "s#src=\"js/engine.js\"#src=\"../engine.js?v=$V\"#" -e "s#src=\"js/matchviz.js\"#src=\"../matchviz.js?v=$V\"#" -e "s#src=\"main.js\"#src=\"main.js?v=$V\"#" -e 's#<title>[^<]*</title>#<title>Palco VIP · Liga de Amigos</title>#' "$D/ciudad/index.html" > "$OUT/palco/index.html"
grep -q '"../matchviz.js?v=' "$OUT/palco/index.html"
if [ -n "$PENALTIS" ]; then (cd "$D/penaltis" && { [ -d node_modules ] || npm install --silent; } && npx esbuild src/main.js --bundle --minify --target=es2020 --outfile="$OUT/penaltis/main.js" --log-level=warning); fi
sed "s#src=\"main.js\"#src=\"main.js?v=$V\"#" "$D/penaltis/index.html" > "$OUT/penaltis/index.html"
cp "$D/penaltis/demo.html" "$OUT/penaltis/demo.html"
mkdir -p "$OUT/dado"; cp "$D/dado/reglas.js" "$OUT/dado/reglas.js"; sed "s#src=\"reglas.js\"#src=\"reglas.js?v=$V\"#" "$D/dado/demo.html" > "$OUT/dado/demo.html"
# Duelo (demo): los estilos del visor salen de dev/liga/index.html
if [ -n "$DUELO" ]; then (cd "$D/duelo" && NODE_PATH="$D/penaltis/node_modules" "$D/penaltis/node_modules/.bin/esbuild" src/pelea.js --bundle --minify --target=es2020 --outfile="$OUT/duelo/main.js" --log-level=warning); fi
mkdir -p "$OUT/duelo"; python3 - "$D/liga/index.html" "$D/duelo/demo.html" "$OUT/duelo/demo.html" "$V" <<'PY'
import sys, re
mv='\n'.join(l for l in open(sys.argv[1]).read().split('\n') if re.match(r'\.mv-|@keyframes (pop|pulse)', l)); s=open(sys.argv[2]).read().replace('/*MV*/', mv, 1)
for f in ('../data.js','../engine.js','../matchviz.js','main.js'): s=s.replace(f'<script src="{f}"></script>', f'<script src="{f}?v={sys.argv[4]}"></script>', 1)
open(sys.argv[3],'w').write(s)
PY
echo built
