global.window=global;require(__dirname+'/../liga/data.js');require(__dirname+'/../liga/engine.js');const E=ENG;
const xi=["r13","r87","r43","r42","r108","r143","r120","r196","r183","r187","r251"], bench=["r207","r39","r230","r258","r236","r68"];
const squad=[...xi,...bench,"r14","r31"]; const state={}; xi.forEach(id=>state[id]={cond:68,out:0}); bench.forEach(id=>state[id]={cond:100,out:0});
const team={id:'t0',owner:'me',squad,lineup:{form:'4-3-2-1',xi,bench},xp:{}};
const ctx=E.makeCtx(team,1,state,5); const L=E.resolveLineup(team,ctx);
console.log('rot', L.rot.map(([a,b,p])=>p+': '+E.player(a).name+' ('+E.ovr(a,1)+') -> '+E.player(b).name+' ('+E.ovr(b,1)+')'));
const L2=E.resolveLineup({...team,rot:false},ctx); console.log('str on',JSON.stringify(E.lineStrength(L,ctx)),'off',JSON.stringify(E.lineStrength(L2,ctx)));
