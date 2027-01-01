#!/bin/sh
# Vista previa local SIN Firebase (fake.js) en http://localhost:8766/preview.html, en /tmp/gt
# Uso, desde la raíz del repo:  sh dev/test/preview.sh   (repetir tras cada cambio en dev/liga)
set -e
R=$(cd "$(dirname "$0")/../.." && pwd); G=/tmp/gt; mkdir -p $G
cp -r "$R/public/img" "$R/public/lib" "$R/public/palco" "$R/public/penaltis" "$R/public/dado" "$R/public/duelo" $G/ 2>/dev/null || true
cp "$R/dev/liga/"*.js "$R/dev/liga/index.html" "$R/dev/test/fake.js" $G/
# gancho de pruebas: expone el estado interno de app.js como window.__t
python3 - <<'PY'
p='/tmp/gt/app.js'; s=open(p).read(); i=s.rstrip().rfind('}')
s=s[:i]+"window.__t={E,duEst,duelTok,duTick,duCierra,duEmpieza,duTabla,duReta,duContesta,duChoque,duNo,duPop,duSync,openDuelo,closeDuelo,duDoc,get DU(){return DU},get D(){return D},get S(){return S},teamByIdx,openViewer,openTacPanel,clState,clView,openPack,saveTeam,baulIn,baulSell,render,ACT,cupMoney,clMoney,clTokens,aiDrop,aiMakeRoom,aiBids,settleAuctions,iconCan,relPct,quickSell,quickBuyer,ensureExpand,c2,c2For,c2Money,awards,objectiveC,c2Tick,tick,pkOpen,checkVersion,updMaybe,presSummary,docNow};\n"+s[i:]
open(p,'w').write(s)
PY
sed 's#<script src="data.js"></script>#<script src="fake.js"></script><script src="data.js"></script>#' $G/index.html > $G/preview.html
cp "$R/dev/test/fake2.js" "$R/dev/test/fake2w.js" $G/; sed 's#fake.js#fake2.js#' $G/preview.html > $G/preview2.html # dos móviles a la vez (duelos.py)
pgrep -f "http.server 8766" >/dev/null || (cd $G && setsid nohup python3 -m http.server 8766 >/dev/null 2>&1 &)
echo "preview: http://localhost:8766/preview.html"
