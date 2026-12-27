'use strict';
/* ---------- Física: la usan el partido real y los bots al pensar ---------- */
const W=100,H=150,CR=14,DEPTH=9,VM=150,R0=6.2;
const mkGoal=i=>({c:50,w:17,move:false,bus:false,ph:i*2,sg:1});
function cloneS(S){return{b:S.b.map(o=>({x:o.x,y:o.y,vx:0,vy:0,r:o.r,m:o.m,team:o.team,ball:o.ball,spin:0,rot:0})),g:S.g.map(g=>({...g,move:false})),ice:S.ice,mag:S.mag,bomb:false,t:0,clock:S.clock,goal:-1,ev:null,last:-1}}
function moveGoals(S){for(const g of S.g)if(g.move)g.c=50+g.sg*Math.sin(S.clock*1.15+g.ph)*Math.max(4,34-g.w)}
function wallHit(S,o,nx,ny,e){const vn=o.vx*nx+o.vy*ny;if(vn<0){o.vx-=(1+e)*vn*nx;o.vy-=(1+e)*vn*ny;if(S.ev&&vn<-14)S.ev.push({k:'wall',x:o.x-nx*o.r,y:o.y-ny*o.r,v:-vn})}}
function fixedCircle(S,o,x,y,r,e){let dx=o.x-x,dy=o.y-y,d=Math.hypot(dx,dy);if(d<o.r+r){if(d<.001){dx=0;dy=1;d=1}dx/=d;dy/=d;o.x=x+dx*(o.r+r);o.y=y+dy*(o.r+r);wallHit(S,o,dx,dy,e)}}
function step(S,dt){
  S.t+=dt;S.clock+=dt;moveGoals(S);
  const B=S.b,ball=B[B.length-1];
  if(S.goal<0)for(const team of[0,1])if(S.mag[team]){
    const sp=Math.hypot(ball.vx,ball.vy);if(sp<4)continue;
    for(const o of B)if(o.team===team){const dx=o.x-ball.x,dy=o.y-ball.y,d=Math.hypot(dx,dy);if(d<30&&d>1){const f=95*(1-d/30)*dt/d;ball.vx+=dx*f;ball.vy+=dy*f}}}
  if(S.bomb&&!S.boom&&S.t>1.5&&S.goal<0){
    S.boom=true;const a=S.seed*6.283;
    for(const o of B){if(o.ball){o.vx=Math.cos(a)*95;o.vy=Math.sin(a)*95;continue}
      const dx=o.x-ball.x,dy=o.y-ball.y,d=Math.hypot(dx,dy)||1;if(d<42){const f=150*(1-d/42)*2/o.m;o.vx+=dx/d*f;o.vy+=dy/d*f;o.spin+=8}}
    if(S.ev)S.ev.push({k:'boom',x:ball.x,y:ball.y})}
  for(const o of B){
    const sp=Math.hypot(o.vx,o.vy);
    if(sp>0){const ice=S.ice?.32:1,k=(o.ball?.85:1.35)*ice,c=(o.ball?5:8)*ice;let n=sp-(k*sp+c)*dt;if(o.ball&&S.goal>=0)n-=sp*5*dt;if(n<0)n=0;o.vx*=n/sp;o.vy*=n/sp}
    o.x+=o.vx*dt;o.y+=o.vy*dt;o.rot+=o.spin*dt;o.spin*=1-1.8*dt;
    const r=o.r;
    if(o.ball){
      for(const[i,g]of S.g.entries()){const gy=i?0:H;fixedCircle(S,o,g.c-g.w,gy,1.3,.7);fixedCircle(S,o,g.c+g.w,gy,1.3,.7)}
      for(const[i,g]of S.g.entries()){
        const out=i?-o.y:o.y-H; // >0: detrás de la línea
        const open=Math.abs(o.x-g.c)<g.w;
        if(out>-r&&!open&&out<=0){o.y=i?r:H-r;wallHit(S,o,0,i?1:-1,.75)}
        if(out>0){
          const lim=g.w-r-1;if(Math.abs(o.x-g.c)>lim){const s=Math.sign(o.x-g.c);o.x=g.c+s*lim;o.vx*=-.3}
          if(out>DEPTH-r){o.y=i?-(DEPTH-r):H+DEPTH-r;o.vy*=-.2}
          if(out>r*.8&&S.goal<0)S.goal=1-i}}
    }else{if(o.y<r){o.y=r;wallHit(S,o,0,1,.7)}if(o.y>H-r){o.y=H-r;wallHit(S,o,0,-1,.7)}}
    if(o.x<r){o.x=r;wallHit(S,o,1,0,.75)}if(o.x>W-r){o.x=W-r;wallHit(S,o,-1,0,.75)}
    const cx=o.x<CR?CR:o.x>W-CR?W-CR:0,cy=o.y<CR?CR:o.y>H-CR?H-CR:0;
    if(cx&&cy&&o.y>0&&o.y<H){const dx=o.x-cx,dy=o.y-cy,d=Math.hypot(dx,dy);if(d>CR-r){o.x=cx+dx/d*(CR-r);o.y=cy+dy/d*(CR-r);wallHit(S,o,-dx/d,-dy/d,.75)}}
    for(const[i,g]of S.g.entries())if(g.bus){const y=i?14:H-14,x=Math.max(45,Math.min(55,o.x));fixedCircle(S,o,x,y,3.6,.8)}
  }
  for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){
    const a=B[i],b=B[j];let dx=b.x-a.x,dy=b.y-a.y;const rr=a.r+b.r;
    if(dx*dx+dy*dy>=rr*rr)continue;
    let d=Math.hypot(dx,dy);if(d<.001){dx=1;d=1}
    dx/=d;dy/=d;const ov=rr-d,mt=a.m+b.m;
    a.x-=dx*ov*b.m/mt;a.y-=dy*ov*b.m/mt;b.x+=dx*ov*a.m/mt;b.y+=dy*ov*a.m/mt;
    const rvx=b.vx-a.vx,rvy=b.vy-a.vy,vn=rvx*dx+rvy*dy;
    if(b.ball&&S.goal<0){S.prev=S.last!==i?S.last:S.prev;S.last=i}
    if(vn<0){const J=-(1+(b.ball?.95:.85))*vn/(1/a.m+1/b.m);
      a.vx-=J*dx/a.m;a.vy-=J*dy/a.m;b.vx+=J*dx/b.m;b.vy+=J*dy/b.m;
      const tv=(-rvx*dy+rvy*dx)*.09;a.spin+=tv;b.spin+=tv;
      if(S.ev&&vn<-6)S.ev.push({k:b.ball?'ball':'cap',x:a.x+dx*a.r,y:a.y+dy*a.r,v:-vn,a:i,b:j})}
  }
}
const still=S=>S.b.every(o=>o.vx*o.vx+o.vy*o.vy<4);
const speedOf=(S,i,p)=>p*VM*(S.turbo[S.b[i].team]?1.35:1);

/* ---------- Bots ---------- */
const gauss=()=>(Math.random()+Math.random()+Math.random()-1.5)*1.15;
function botAim(S,i,role,lvl){
  const me=S.b[i],n=S.b.length-1,ball=S.b[n],T=me.team,att=S.g[1-T],own=S.g[T],gy=T?H:0,oy=T?0:H,dirY=T?1:-1,c=[];
  const toBall=Math.atan2(ball.y-me.y,ball.x-me.x);
  const home={x:own.c+(ball.x-own.c)*.4,y:oy+dirY*24};
  if(role==='def'){
    const a=Math.atan2(home.y-me.y,home.x-me.x);
    c.push([a,.02]);for(const p of[.18,.3,.42,.55,.7])c.push([a,p]);
    for(const p of[.6,1])c.push([toBall,p])
  }else{
    for(const k of[0,-.6,.6]){const dx=att.c+k*att.w-ball.x,dy=gy-ball.y,d=Math.hypot(dx,dy),gx=ball.x-dx/d*(me.r+ball.r*.9),gyy=ball.y-dy/d*(me.r+ball.r*.9);
      if((gx-me.x)*dx+(gyy-me.y)*dy>0){const a=Math.atan2(gyy-me.y,gx-me.x);for(const p of[.5,.75,1])c.push([a,p])}}
    for(const o of[-.22,0,.22])for(const p of[.45,.9])c.push([toBall+o,p]);
    const ax=ball.x,ay=ball.y-dirY*16,a=Math.atan2(ay-me.y,ax-me.x);for(const p of[.25,.45,.65])c.push([a,p]);
    for(let k=0;k<5;k++)c.push([Math.random()*6.283,.4+Math.random()*.6])
  }
  let best=c[0],bs=-1e9;
  for(const q of c){
    const s=cloneS(S);const v=speedOf(S,i,q[1]);s.b[i].vx=Math.cos(q[0])*v;s.b[i].vy=Math.sin(q[0])*v;
    for(let k=0;k<125&&s.goal<0;k++){step(s,1/60);if(k>8&&k%8===0&&still(s))break}
    const b=s.b[n],m=s.b[i],prog=dirY*(b.y-ball.y);
    let sc=s.goal===T?1000-s.t*20:s.goal===1-T?-1500:0;
    sc+=role==='def'?-Math.hypot(m.x-home.x,m.y-home.y)*2.4+prog*.7-q[1]*26:prog*1.6-Math.abs(b.x-att.c)*.35+(dirY*(b.y-m.y)>4?14:-10)-Math.hypot(m.x-b.x,m.y-b.y)*.15;
    sc+=Math.random()*6;if(sc>bs){bs=sc;best=q}
  }
  const ns=[.26,.1,.025][lvl];
  return{a:best[0]+gauss()*ns,p:Math.max(.02,Math.min(1,best[1]*(1+gauss()*ns)))}
}

/* ---------- Bots en tiempo real, con reflejos humanos ----------
   Ven la pista con retraso (react), tardan en arrastrar el dedo (drag), fallan el pulso (noise)
   y a veces se despistan (lapse). Recargan igual que una persona. */
const HUMAN=[{react:.40,drag:.42,wait:.55,noise:.2,lapse:.22},{react:.29,drag:.31,wait:.3,noise:.1,lapse:.11},{react:.22,drag:.23,wait:.14,noise:.05,lapse:.04}];
function cloneV(S,snap){const c=cloneS(S);c.b.forEach((o,i)=>{const q=snap?snap[i]:[S.b[i].x,S.b[i].y,S.b[i].vx,S.b[i].vy];o.x=q[0];o.y=q[1];o.vx=q[2];o.vy=q[3]});return c}
function liveAim(S,snap,i,role,lvl,items){
  const hu=HUMAN[lvl],n=S.b.length-1,A=cloneV(S,snap),T=S.b[i].team,dirY=T?1:-1,oy=T?0:H;
  for(let k=0,m=Math.round((hu.react+hu.drag)*60);k<m&&A.goal<0;k++)step(A,1/60); // se imagina dónde estará todo
  if(A.goal>=0)return null;
  const me=A.b[i],b0=A.b[n],att=A.g[1-T],own=A.g[T],home={x:own.c+(b0.x-own.c)*.45,y:oy+dirY*22},c=[];
  const go=(x,y,t)=>{const d=Math.hypot(x-me.x,y-me.y),v=d/t*(1+.7*t)/(S.turbo[T]?1.35:1);c.push([Math.atan2(y-me.y,x-me.x),Math.min(1,Math.max(.08,v/VM))])};
  if(role==='def'){
    if(Math.hypot(me.x-home.x,me.y-home.y)<9&&Math.hypot(b0.x-me.x,b0.y-me.y)>38)return null; // ya está bien puesto
    go(home.x,home.y,.5);go(home.x,home.y,.9)}
  const P=cloneV(A);
  for(let k=1;k<=42&&P.goal<0;k++){step(P,1/60);if(k===8||k===18||k===30||k===42){const b=P.b[n];
    for(const f of role==='def'?[0]:[0,-.55,.55]){const dx=att.c+f*att.w-b.x,dy=(T?H:0)-b.y,d=Math.hypot(dx,dy)||1;go(b.x-dx/d*(me.r+b.r)*.9,b.y-dy/d*(me.r+b.r)*.9,k/60)}}}
  c.push([Math.atan2(b0.y-me.y,b0.x-me.x),.9]);if(role!=='def')go(b0.x,b0.y-dirY*18,.6);
  if(role!=='def'||Math.random()<.4)for(const z of items)go(z.x,z.y,.55);
  let best=null,bs=-1e9;
  for(const q of c){
    const s=cloneV(A),o=s.b[i],v=speedOf(S,i,q[1]);o.vx=o.vx*.2+Math.cos(q[0])*v;o.vy=o.vy*.2+Math.sin(q[0])*v;let got=0;
    for(let k=0;k<54&&s.goal<0;k++){step(s,1/60);for(const z of items)if(Math.hypot(o.x-z.x,o.y-z.y)<o.r+6)got=1}
    const b=s.b[n],by=b.y+b.vy*.35;
    let w=s.goal===T?900:s.goal===1-T?-1400:0;
    w+=dirY*(by-b0.y)*(role==='def'?1.1:1.7)-Math.abs(b.x-att.c)*.3+(dirY*(b.y-o.y)>3?16:-14)-Math.hypot(o.x-b.x,o.y-b.y)*.25+got*28-q[1]*6;
    if(role==='def')w-=Math.hypot(o.x-home.x,o.y-home.y)*1.1;
    w+=Math.random()*10;if(w>bs){bs=w;best=q}}
  return{a:best[0]+gauss()*hu.noise,p:Math.max(.08,Math.min(1,best[1]*(1+gauss()*hu.noise*1.3)))}
}

/* ---------- Sin freno: reglas del partido. Las usan el móvil (contra bots) y el servidor (online) ----------
   ui(evento,datos) avisa a quien pinta o retransmite. */
const EFF=10,LIVE_KEYS=['giga','hielo','movil','bomba','xxl','bus','iman','loco','turbo'],LTEAM=[0,1];
const R=(a=1,b=0)=>b+Math.random()*(a-b),PICK=a=>a[Math.random()*a.length|0];
const BOTS=['Tronco','Plomo','Chispa','Muelle','Ladrillo','Manopla','Turbina','Canillas','Farolillo','Bisagra'];
const SLOTS={1:[[50,106]],2:[[36,99],[62,121]],3:[[30,99],[70,99],[50,122]]};
const newP=(id,team,slot,o)=>({id,team,slot,goals:0,own:0,hits:0,ouch:0,cd:0,cdM:1,wait:R(.5,.1),shot:null,q:null,...o});
const newLive=(P,ts,lvl,demo)=>({demo,live:true,ts,lvl,P,score:[0,0],phase:'',pt:0,cnt:demo?.3:.8,hold:false,acc:0,n:0,left:90,gold:false,eff:[],items:[],nextItem:5,hist:[],kick:-1,S:null});
function liveKickoff(M){
  const b=M.P.map(p=>{const[x,y]=SLOTS[M.ts][p.slot],k=M.kick===p.team&&p.slot<2?(M.ts===1?-9:-7):0;return{x:p.team?W-x:x,y:p.team?H-(y+k):y+k,vx:0,vy:0,r:R0,m:2,team:p.team,ball:false,spin:0,rot:0}});
  b.push({x:50,y:75,vx:0,vy:0,r:3.5,m:.7,team:-1,ball:true,spin:0,rot:0});
  M.S={b,g:[mkGoal(0),mkGoal(1)],ice:false,mag:[false,false],turbo:[false,false],fast:[false,false],bomb:false,boom:false,seed:0,t:0,clock:R(9),goal:-1,ev:[],last:-1,prev:-1};
  M.hist=[];for(const p of M.P){p.cd=0;p.shot=p.q=null;p.wait=R(.45,.05)}
  applyEff(M,true);M.phase='count';M.pt=0}
function shoot(M,i,q){const S=M.S,p=M.P[i],o=S.b[i],v=speedOf(S,i,q.p);o.vx=o.vx*.2+Math.cos(q.a)*v;o.vy=o.vy*.2+Math.sin(q.a)*v;o.spin=R(4,-4)*q.p;p.cd=p.cdM=(.4+1.1*q.p**1.3)*(S.fast[p.team]?.5:1)}
function applyEff(M,now){
  const S=M.S,on=(t,k)=>M.eff.some(e=>e.k===k&&(t<0||e.t===t));
  S.ice=on(-1,'hielo');S.mag=[on(0,'iman'),on(1,'iman')];S.turbo=[on(0,'turbo'),on(1,'turbo')];S.fast=[on(0,'loco'),on(1,'loco')];
  if(now&&on(-1,'bomba')){S.bomb=true;S.boom=false;S.t=-1.5;S.seed=Math.random()}else if(!on(-1,'bomba'))S.bomb=false;
  for(const t of LTEAM){const g=S.g[t],b=on(t,'bus');g.move=on(t,'movil');g.wT=17+(on(1-t,'xxl')?9:0);
    if(b&&!g.bus)for(const o of S.b)if(!o.ball&&(t?o.y<14+o.r:o.y>H-14-o.r)&&Math.abs(o.x-50)<9+o.r)o.y=t?18+o.r:H-18-o.r; // que nadie quede aparcado detrás
    g.bus=b}
  M.P.forEach((p,i)=>{const z=M.eff.some(e=>e.k==='giga'&&e.who===i);S.b[i].rT=z?9.4:R0;S.b[i].m=z?6:2})}
function takeItem(M,z,i,ui){const p=M.P[i],S=M.S;M.eff=M.eff.filter(e=>e.k!==z.k||e.t!==p.team);M.eff.push({k:z.k,t:p.team,who:i,left:EFF});applyEff(M,false);
  if(z.k==='bomba'){S.bomb=true;S.boom=false;S.t=-1.5;S.seed=Math.random()}ui('take',{k:z.k,x:z.x,y:z.y,i})}
function bots(M,dt,ui){
  const S=M.S,n=S.b.length-1,ball=S.b[n],hu=HUMAN[M.lvl];let busy=false;
  M.P.forEach((p,i)=>{
    if(p.human)return;
    if(p.shot){p.shot.t-=dt;if(p.shot.t<=0&&p.cd<=0){shoot(M,i,p.shot);ui('shot',i);p.shot=null;p.wait=hu.wait*R(1.4,.4)+(Math.random()<hu.lapse?R(1.1,.5):0)}return}
    if(p.cd>hu.drag*.5)return;
    p.wait-=dt;if(p.wait>0||busy)return;busy=true; // solo uno piensa por fotograma
    const d=k=>Math.hypot(S.b[k].x-ball.x,S.b[k].y-ball.y),mates=M.P.map((q,k)=>k).filter(k=>M.P[k].team===p.team),near=[...mates].sort((a,b)=>d(a)-d(b))[0];
    let role='att';
    if(mates.length===1){const foe=M.P.findIndex(q=>q.team!==p.team),mine=p.team?ball.y<70:ball.y>80;if(mine&&d(foe)<d(i)&&Math.random()<.5)role='def'}
    else if(i!==near){const back=mates.filter(k=>k!==near).sort((a,b)=>p.team?S.b[a].y-S.b[b].y:S.b[b].y-S.b[a].y)[0];role=i===back&&Math.random()<.8?'def':Math.random()<.6?'att':'def'}
    const snap=M.hist[Math.max(0,M.hist.length-1-Math.round(hu.react*60))],q=snap&&liveAim(S,snap,i,role,M.lvl,M.items);
    if(q)p.shot={...q,t:hu.drag*R(1.25,.8)};else p.wait=R(.4,.15)})}
function liveRules(M,dt,ui){
  const S=M.S;
  M.P.forEach((p,i)=>{p.cd=Math.max(0,p.cd-dt);if(p.human&&p.q&&p.cd<=0){const q=p.q;p.q=null;shoot(M,i,q);if(q.id)p.ack=q.id;ui('shot',i)}});
  bots(M,dt,ui);
  if((M.nextItem-=dt)<=0&&M.items.length<2){M.nextItem=R(9,6);const have=[...M.items,...M.eff].map(e=>e.k),k=PICK(LIVE_KEYS.filter(k=>!have.includes(k)));let x,y,g=0;do{x=R(82,18);y=R(112,38)}while(g++<20&&S.b.some(o=>Math.hypot(o.x-x,o.y-y)<20));M.items.push({k,x,y,t:0})}
  M.items=M.items.filter(z=>{z.t+=dt;const i=M.P.findIndex((p,i)=>Math.hypot(S.b[i].x-z.x,S.b[i].y-z.y)<S.b[i].r+6);if(i>=0){takeItem(M,z,i,ui);return false}return z.t<14});
  for(const e of M.eff)e.left-=dt;const m=M.eff.length;M.eff=M.eff.filter(e=>e.left>0&&!(e.k==='bomba'&&S.boom));if(M.eff.length!==m){applyEff(M,false);ui('eff')}
  if(M.demo||M.gold)return;
  const a=Math.ceil(M.left);M.left-=dt;const b=Math.ceil(M.left);if(b!==a&&b<=10&&b>0)ui('tick');
  if(M.left<=0){M.left=0;if(M.score[0]!==M.score[1])return liveEnd(M,ui);M.gold=true;ui('gold')}}
function liveEnd(M,ui){M.phase='end';M.pt=0;ui('end',M.score[0]>M.score[1]?0:1)}
function settle(M,dt){ // porterías y tamaños cambian con suavidad
  const S=M.S,k=Math.min(1,dt*7);for(const g of S.g){if(M.gold)g.gw=Math.min(15,(g.gw||0)+dt*.7);g.w+=(Math.min(32,(g.wT||17)+(g.gw||0))-g.w)*k;if(!g.move)g.c+=(50-g.c)*k}
  M.P.forEach((p,i)=>{const o=S.b[i];o.r+=((o.rT||R0)-o.r)*k})}
function tally(M){for(const e of M.S.ev)if(e.k==='cap'&&e.v>55&&M.P[e.a].team!==M.P[e.b].team){M.P[e.a].hits++;M.P[e.b].hits++}}
function award(M){ // de quién es el gol
  const S=M.S,t=S.goal;M.score[t]++;let i=S.last,own=false;const p=M.P[i];
  if(p){if(p.team===t)p.goals++;else{const q=M.P[S.prev];if(q&&q.team===t){q.goals++;i=S.prev}else{p.own++;own=true}}}
  M.kick=1-t;return{t,i:p?i:-1,own}}
function liveStep(M,dt,ui){
  let S=M.S;M.pt+=dt;
  if(M.phase==='count'){settle(M,dt);S.clock+=dt;moveGoals(S);if(!M.hold&&M.pt>M.cnt){M.phase='live';M.pt=0;ui('ya')}}
  else if(M.phase==='live'){settle(M,dt);liveRules(M,dt,ui)}
  if(M.phase==='live'||M.phase==='goal'){
    M.acc+=dt*(M.phase==='goal'?.45:1);
    while(M.acc>=1/120){M.acc-=1/120;const g=S.goal;step(S,1/120);if(++M.n%2===0){M.hist.push(S.b.map(o=>[o.x,o.y,o.vx,o.vy]));if(M.hist.length>40)M.hist.shift()}
      if(g<0&&S.goal>=0){M.phase='goal';M.pt=0;ui('goal',award(M));break}}
    tally(M);ui('phys');S.ev.length=0;
    if(M.phase==='goal'&&M.pt>1.6){if(M.gold&&!M.demo)liveEnd(M,ui);else{if(M.demo&&Math.max(...M.score)>8)M.score=[0,0];liveKickoff(M);ui('kick')}}}}
if(typeof module!=='undefined')module.exports={W,H,step,speedOf,newP,newLive,liveKickoff,liveStep,shoot,BOTS,PICK};
