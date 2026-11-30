global.window=global;require(__dirname+'/../liga/data.js');require(__dirname+'/../liga/engine.js');const E=ENG;
const rifiSq=["r13","r42","r39","r43","r87","r108","r68","r120","r143","r183","r187","r196","r207","r230","r251","r258","r236","f-ED-903","r14","r31"];
const cond={Vicario:67,Sommer:100,'van Dijk':72,Tah:68,Marquinhos:100,Pacho:78,Porro:67,Carreras:67,Kalulu:100,Vitinha:69,Kimmich:59,'Bruno Fernandes':77,'Güler':78,'Gibbs-White':67,'Lautaro':70,Olise:100,'Luis Díaz':100,Ekitike:100,Doku:100,Fuentes:100};
const state={}; rifiSq.forEach(id=>{const n=E.player(id).name;const k=Object.keys(cond).find(k=>n.includes(k));state[id]={cond:k?cond[k]:100,out:0}});
const amb=["r0","r19","r46","r47","r86","r105","r59","r121","r149","r156","r179","r188","r193","r205","r232","r260","r257","r235","r88","r15","r28","f-EI-902"];
amb.forEach(id=>state[id]={cond:85,out:0});
const xp={r13:73,r42:72,r39:79,r43:103,r87:128,r108:152,r68:116,r120:53,r143:82,r183:55,r187:153,r196:104,r207:77,r230:78,r251:73,r258:119,r236:91};
const mk=(i,name,sq,owner,lineup,tac,x)=>({id:'t'+i,idx:i,name,short:name.slice(0,3),colors:['#111','#fff'],owner,squad:sq,lineup,tac,xp:x||{},stadium:2,ledger:[]});
const cfg={name:'L',n:8,seed:'8qq2bt7z',season:1,hour:'21:00',firstKick:Date.now(),forcedAt:{},started:true};
const filler=[2,3,4,5,6,7].map(i=>mk(i,'X'+i,[],null,null,null));
function run(form,tac,N=400){
  const t0=mk(0,'Flota',rifiSq,'me',null,tac,xp); const ctx=E.makeCtx?E.makeCtx(t0,1,state,5):null;
  // alineación automática para esa formación con el estado real
  const team0={...t0}; const c=(()=>{const tmp={...t0,owner:null};return tmp})();
  let res={w:0,d:0,l:0,gf:0,gc:0}, xi=null;
  for(let s=0;s<N;s++){
    const t0l={...t0}; const teams=[t0l,mk(1,'Ámbar',amb,null,null,null),...filler];
    if(!xi){ const pre0=E.buildPre(cfg,[{...t0l,owner:null},teams[1],...filler],0,1,1,5,state,()=>({mor:1,fill:.5}),'x',[]); }
    const formOf=()=>({mor:1,fill:.5});
    // fijamos la formación pidiendo al motor el mejor once para ella
    t0l.lineup={form, ...(L=>({xi:L.xi,bench:L.bench}))(E.autoXI(rifiSq,form,{ok:()=>true,ovr:id=>E.ovr(id,1,xp[id]||0),cond:id=>state[id].cond,eff:(id,pos)=>E.ovr(id,1,xp[id]||0)*E.fitP(E.player(id),pos)*(.7+.3*state[id].cond/100)}))};
    if(s===0) xi=t0l.lineup.xi.map((id,i)=>E.FORMS[form][i]+':'+E.player(id).name.split(' ').slice(-1)[0]+'('+state[id].cond+')');
    const pre=E.buildPre(cfg,teams,1,0,1,5,state,formOf,'sim'+form+JSON.stringify(tac)+s,[]);
    const m=E.resultFromPre(pre,[]); const gf=m.ag,gc=m.hg; res.gf+=gf;res.gc+=gc; if(gf>gc)res.w++;else if(gf===gc)res.d++;else res.l++;
  }
  return {form,tac:tac.ment+'/'+tac.press+'/'+tac.est,win:Math.round(res.w/N*100),draw:Math.round(res.d/N*100),loss:Math.round(res.l/N*100),gf:(res.gf/N).toFixed(2),gc:(res.gc/N).toFixed(2),xi};
}
const out=[];
for(const f of Object.keys(E.FORMS)) out.push(run(f,{ment:'equ',press:'med',est:'mix'},250));
out.sort((a,b)=>(b.win-b.loss)-(a.win-a.loss)); out.slice(0,6).forEach(r=>console.log(r.form,r.win,r.draw,r.loss,r.gf,r.gc));
const best=out.slice(0,2).map(r=>r.form); const tacs=[];
for(const f of best) for(const ment of ['def','equ','ofe']) for(const press of ['baj','med','alt']) for(const est of ['pos','mix','dir','con']) tacs.push(run(f,{ment,press,est},150));
tacs.sort((a,b)=>(b.win-b.loss)-(a.win-a.loss)); tacs.slice(0,6).forEach(r=>console.log(r.form,r.tac,r.win,r.draw,r.loss,r.gf,r.gc));
const top=run(tacs[0].form,{ment:tacs[0].tac.split('/')[0],press:tacs[0].tac.split('/')[1],est:tacs[0].tac.split('/')[2]},1000); console.log('TOP',JSON.stringify(top));
const cur=run('4-3-2-1',{ment:'def',press:'alt',est:'pos'},1000); console.log('ACTUAL',JSON.stringify(cur));
