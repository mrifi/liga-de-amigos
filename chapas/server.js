'use strict';
// Servidor de Chapas caóticas: sirve la página y lleva los partidos online. El servidor manda; los móviles solo piden tiros.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const E=require('./engine.js');
const PORT=+process.env.PORT||8080,COMMIT=process.env.COMMIT||'dev',LAG=+process.env.LAG||0; // LAG solo para pruebas
const files={};
for(const[u,f,t]of[['/','index.html','text/html; charset=utf-8'],['/engine.js','engine.js','text/javascript; charset=utf-8']]){const body=fs.readFileSync(path.join(__dirname,f));files[u]={body,t,tag:'"'+crypto.createHash('sha1').update(body).digest('hex').slice(0,16)+'"'}}
const rooms=new Map();
const server=http.createServer((q,r)=>{
  const u=q.url.split('?')[0];
  if(u==='/salud'){r.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});return r.end(JSON.stringify({ok:true,commit:COMMIT,salas:rooms.size,jugadores:[...rooms.values()].reduce((a,x)=>a+x.pl.length,0)}))}
  const f=files[u];if(!f||q.method!=='GET'&&q.method!=='HEAD'){r.writeHead(404);return r.end('No encontrado')}
  const h={'content-type':f.t,'cache-control':'no-cache',etag:f.tag,'x-content-type-options':'nosniff'};
  if(q.headers['if-none-match']===f.tag){r.writeHead(304,h);return r.end()}
  r.writeHead(200,h);r.end(q.method==='HEAD'?undefined:f.body)});
const wss=new WebSocketServer({noServer:true,maxPayload:64*1024,perMessageDeflate:false});
server.on('upgrade',(q,s,h)=>{if(q.url.split('?')[0]!=='/ws'||wss.clients.size>300)return s.destroy();wss.handleUpgrade(q,s,h,ws=>wss.emit('connection',ws))});

const ABC='BCDFGHJKLMNPQRSTVWXZ';
const newCode=()=>{let c;do c=Array.from({length:4},()=>ABC[crypto.randomInt(ABC.length)]).join('');while(rooms.has(c));return c};
const out=(c,s)=>{if(c.ws.readyState!==1||c.ws.bufferedAmount>2e5)return;if(LAG)setTimeout(()=>c.ws.readyState===1&&c.ws.send(s),LAG+Math.random()*LAG*.3);else c.ws.send(s)};
const r3=v=>Math.round(v*1000)/1000;
class Room{
  constructor(code){this.code=code;this.pl=[];this.size=1;this.lvl=1;this.M=null;this.tick=0;this.ev=[];this.empty=Date.now();rooms.set(code,this)}
  get playing(){return!!this.M&&this.M.phase!=='end'}
  roster(){for(const c of this.pl)out(c,JSON.stringify({k:'room',code:this.code,size:this.size,lvl:this.lvl,playing:!!this.M,host:this.pl[0].id,you:c.id,pl:this.pl.map(p=>({id:p.id,name:p.name,face:p.face,photo:p.photo,team:p.team,again:p.again}))}))}
  fit(){const n=[0,1].map(t=>this.pl.filter(p=>p.team===t).length);this.size=Math.min(3,Math.max(this.size,...n))}
  join(c){
    const same=this.pl.find(p=>p.pid===c.pid);
    if(same){this.pl[this.pl.indexOf(same)]=c;c.id=same.id;c.team=same.team;same.room=null;same.ws.close()}
    else{if(this.pl.length>=6)return'La sala está llena.';const n=t=>this.pl.filter(p=>p.team===t).length;c.id=(this.ids=(this.ids||0)+1);c.team=n(0)<=n(1)?0:1;this.pl.push(c)}
    c.room=this;c.again=false;this.fit();this.empty=0;
    if(this.playing){ // vuelve a su chapa o le quita el sitio a un bot
      const M=this.M,on=new Set(this.pl.map(p=>p.pid));let i=M.P.findIndex(p=>p.pid===c.pid);
      if(i<0){const free=M.P.filter(p=>!p.human&&!(p.pid&&on.has(p.pid))).sort((a,b)=>(a.team!==c.team)-(b.team!==c.team))[0];if(free){i=free.id;c.team=free.team}}
      if(i>=0){Object.assign(M.P[i],{human:true,pid:c.pid,name:c.name,face:c.face,photo:c.photo,ack:0,q:null,shot:null});this.roster();this.sendStart(true);return}}
    this.roster()}
  leave(c){
    const i=this.pl.indexOf(c);if(i<0)return;this.pl.splice(i,1);
    if(this.M){const p=this.M.P.find(p=>p.pid===c.pid&&p.human);if(p){p.human=false;p.q=null;if(this.playing)this.ev.push(['bye',p.id])}}
    if(!this.pl.length){this.empty=Date.now();return}
    this.roster();this.rematch()}
  start(){
    const P=[],used=new Set(),bots=[...E.BOTS].sort(()=>Math.random()-.5);this.fit();
    for(const t of[0,1]){const h=this.pl.filter(p=>p.team===t);for(let s=0;s<this.size;s++){const c=h[s];P.push(E.newP(P.length,t,s,c?{human:true,pid:c.pid,name:c.name,face:c.face,photo:c.photo,ack:0}:{human:false,name:bots.pop(),face:Math.random()*8|0,photo:'',ack:0}))}}
    for(const c of this.pl)c.again=false;
    this.M=E.newLive(P,this.size,this.lvl,false);this.M.cnt=1.4;this.ev=[];E.liveKickoff(this.M);this.at=performance.now();
    this.sendStart(false);if(!this.timer)this.timer=setInterval(()=>this.loop(),1000/60)}
  sendStart(mid){const P=this.M.P.map(p=>({team:p.team,slot:p.slot,human:p.human,name:p.name,face:p.face,photo:p.photo}));
    for(const c of this.pl){const i=this.M.P.findIndex(p=>p.pid===c.pid&&p.human);if(i>=0)out(c,JSON.stringify({k:'start',ts:this.size,P,you:i,mid}))}}
  rematch(){if(this.M&&this.M.phase==='end'&&this.pl.length&&this.pl.every(p=>p.again))this.start()}
  loop(){
    const M=this.M;if(!M||M.phase==='end'||!this.pl.length){clearInterval(this.timer);this.timer=null;return}
    const now=performance.now();let n=0;
    while(now-this.at>=1000/60&&n++<12){this.at+=1000/60;this.tick++;
      E.liveStep(M,1/60,(k,d)=>{if(k==='phys'||k==='eff')return;if(k==='end')d={t:d,st:M.P.map(p=>[p.goals,p.own,p.hits])};this.ev.push([k,d])});
      if(M.phase==='end')break}
    if(n>=12)this.at=now;
    if(n&&(this.tick-(this.sent||0)>=2||this.ev.length||M.phase==='end'))this.snap()}
  snap(){
    const M=this.M,S=M.S;this.sent=this.tick;
    const s=JSON.stringify({k:'s',n:this.tick,h:M.phase,l:r3(M.left),o:M.gold,c:M.score,b:S.b.map(o=>[r3(o.x),r3(o.y),r3(o.vx),r3(o.vy),r3(o.r)]),d:M.P.map(p=>[r3(p.cd),r3(p.cdM)]),a:M.P.map(p=>p.ack||0),
      g:S.g.map(g=>[r3(g.c),r3(g.w),g.move,g.bus,g.ph,g.sg]),f:[S.ice,S.bomb,S.boom,r3(S.t),S.seed,r3(S.clock),S.goal,S.mag,S.turbo,S.fast],i:M.items.map(z=>[z.k,r3(z.x),r3(z.y),r3(z.t)]),e:M.eff.map(e=>[e.k,e.t,e.who,r3(e.left)]),v:this.ev});
    this.ev=[];for(const c of this.pl)out(c,s)}
}
const clean=(s,n)=>String(s??'').replace(/[<>&"'`\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g,'').trim().slice(0,n);
const PHOTO=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,45000}$/;
wss.on('connection',ws=>{
  const c={ws,room:null};let win=0,cnt=0;ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});
  const on=raw=>{
    const t=Date.now();if(t-win>1000){win=t;cnt=0}if(++cnt>80)return ws.close();
    let m;try{m=JSON.parse(raw)}catch{return}if(!m||typeof m!=='object')return;
    if(m.k==='p')return out(c,JSON.stringify({k:'p',t:+m.t||0}));
    if(m.k==='hello'){
      if(c.room||typeof m.pid!=='string'||m.pid.length<8||m.pid.length>40)return;
      Object.assign(c,{pid:m.pid,name:clean(m.name,12)||'Jugador',face:Math.min(7,Math.max(0,m.face|0)),photo:typeof m.photo==='string'&&PHOTO.test(m.photo)?m.photo:''});
      let R=rooms.get(String(m.room||'').slice(0,4));
      if(!R&&m.room)return out(c,JSON.stringify({k:'no',m:'Esa sala ya no existe. Crea una nueva.'}));
      if(!R){if(rooms.size>=100)return out(c,JSON.stringify({k:'no',m:'Hay demasiadas salas abiertas. Prueba en un rato.'}));R=new Room(newCode())}
      const e=R.join(c);if(e)out(c,JSON.stringify({k:'no',m:e}));return}
    const R=c.room;if(!R)return;
    if(m.k==='t'){const p=R.playing&&R.M.P.find(p=>p.pid===c.pid&&p.human),a=+m.a,w=+m.p,id=m.id|0;if(!p||!Number.isFinite(a)||!Number.isFinite(w)||id<=(p.ack||0))return;
      if(R.M.phase!=='live'){p.ack=id;return}p.q={a,p:Math.min(1,Math.max(.05,w)),id};return}
    if(m.k==='again'){if(R.M&&R.M.phase==='end'){c.again=true;R.roster();R.rematch()}return}
    if(R.M&&R.M.phase!=='end')return;
    if(m.k==='team'){const o=1-c.team;if(R.pl.filter(p=>p.team===o).length<3){c.team=o;R.fit();R.roster()}return}
    if(R.pl[0]!==c)return;
    if(m.k==='set'){if([1,2,3].includes(m.size))R.size=m.size;if([0,1,2].includes(m.lvl))R.lvl=m.lvl;R.fit();R.roster()}
    else if(m.k==='go'){R.start();R.roster()}};
  ws.on('message',d=>{const s=d.toString();if(LAG)setTimeout(()=>on(s),LAG+Math.random()*LAG*.3);else on(s)});
  ws.on('close',()=>{if(c.room)c.room.leave(c)})});
setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue}ws.alive=false;ws.ping()}for(const[k,r]of rooms)if(!r.pl.length&&Date.now()-r.empty>120000){clearInterval(r.timer);rooms.delete(k)}},15000);
server.listen(PORT,()=>console.log('Chapas en marcha en',PORT));
process.on('SIGTERM',()=>process.exit(0));
