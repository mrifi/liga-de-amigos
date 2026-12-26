const fs=require('fs'),vm=require('vm');
const load=src=>{const c={console,Math,Date,JSON};c.window=c;c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync('dev/liga/data.js','utf8'),c);vm.runInContext(src,c);return c.ENG};
const N=load(fs.readFileSync('dev/liga/engine.js','utf8')),O=load(require('child_process').execSync('git show 3fb678e:dev/liga/engine.js',{maxBuffer:1e9}).toString());
const doc=(md,ev=[])=>({season:2,md,m:[{min:[{A:90,B:90},{}],pr:[0,0],rat:{},ev}]});
const D=(ev15=[])=>[...Array(15)].map((_,i)=>doc(i+1,i===14?ev15:[]));
const H=h=>({boost:{},heal:h}), les=n=>[{t:'les',p:'A',n}];
const T=[
 ['copa hoy, curado hoy',D(),H({A:'2:16'}),[{day:16,p:'A',n:1}],0],
 ['copa hoy n3, curado hoy',D(),H({A:'2:16'}),[{day:16,p:'A',n:3}],0],
 ['copa hoy, sin cura',D(),H({}),[{day:16,p:'A',n:1}],1],
 ['liga, curado',D(les(2)),H({A:'2:16'}),[],0],
 ['curado de liga y lesion nueva en copa',D(les(2)),H({A:'2:16'}),[{day:16,p:'A',n:1}],1],
 ['copa ayer n2, curado hoy',D(),H({A:'2:16'}),[{day:15,p:'A',n:2}],0],
 ['cura vieja no vale',D(),H({A:'2:15'}),[{day:16,p:'A',n:1}],1],
 ['cura otra temporada',D(),H({A:'1:16'}),[{day:16,p:'A',n:1}],1],
 ['otro jugador',D(),H({B:'2:16'}),[{day:16,p:'A',n:1}],1]];
let bad=0;for(const [n,d,a,i,w] of T){const f=E=>(E.deriveState(d,a,i).A||{out:0}).out>=16?1:0;const x=f(N);if(x!==w)bad++;console.log(x===w?'ok ':'MAL',n,'| antes fuera:',f(O),'ahora:',x)}
console.log('sin inj igual:',JSON.stringify(N.deriveState(D(les(2)),H({A:'2:16'})))===JSON.stringify(O.deriveState(D(les(2)),H({A:'2:16'}))),'fallos',bad);
