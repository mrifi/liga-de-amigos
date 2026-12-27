// Estadio de noche para la tanda: césped con rayas y líneas, portería con red que se mueve, gradas con público animado, vallas LED y focos.
import * as THREE from 'three';
const rnd = (a, b) => a + Math.random() * (b - a), GW = 7.32, GH = 2.44, SPOT = 11;
const load = (u, srgb = true) => { const t = new THREE.TextureLoader().load(u); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

export function entorno(renderer) { // luz ambiente: noche azulada con focos blancos arriba
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(20, 24, 12); s.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 c=mix(vec3(.05,.10,.045),vec3(.075,.095,.15),smoothstep(-.25,.15,p.y));c+=vec3(.16,.13,.12)*smoothstep(.3,.05,abs(p.y-.12));gl_FragColor=vec4(c,1.);}' })));
  const L = new THREE.MeshBasicMaterial({ color: new THREE.Color(26, 27, 30) }); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1), L); m.position.set(Math.cos(a) * 14, 8.5, Math.sin(a) * 14); m.lookAt(0, 0, 0); s.add(m); }
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .03).texture; p.dispose(); return t;
}

export function cesped(scene, calidad) {
  const t = load('../img/cesped.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0, envMapIntensity: .22 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      float ln(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}
      float seg(vec2 p,vec2 a,vec2 b,float w,float aa){vec2 q=p-a,r=b-a;float k=clamp(dot(q,r)/dot(r,r),0.,1.);return 1.-smoothstep(w-aa,w+aa,length(q-r*k));}`)
      .replace('#include <map_fragment>', `
      vec2 w=vW.xz; vec3 g1=texture2D(map,w/2.1).rgb, g2=texture2D(map,w.yx/5.3+.37).rgb; vec3 g=mix(g1,g2,.42);
      float l=dot(g,vec3(.3,.6,.1)); g=mix(vec3(l),g,.70)*vec3(1.28,.86,.62);
      float st=smoothstep(-.06,.06,sin((w.y-1.)*3.14159/5.5)); g*=mix(.78,1.22,st);
      g*=.84+.32*ns(w*.35)+.10*ns(w*2.3);
      float d1=length((w-vec2(0.,${SPOT}.))*vec2(1.,.8)); g=mix(g,vec3(.17,.15,.075),.42*smoothstep(.62,.05,d1)*ns(w*9.));
      float gl=smoothstep(1.5,.0,abs(w.y-.35))*smoothstep(3.4,.4,abs(w.x)); g=mix(g,vec3(.19,.17,.085),.40*gl*(.4+.6*ns(w*6.)));
      float aa=max(length(fwidth(w))*.55,.004), L=0., W=.06;
      L=max(L,ln(w.y,W,aa)*step(abs(w.x),34.)); L=max(L,seg(w,vec2(-9.16,0.),vec2(-9.16,5.5),W,aa)); L=max(L,seg(w,vec2(9.16,0.),vec2(9.16,5.5),W,aa)); L=max(L,seg(w,vec2(-9.16,5.5),vec2(9.16,5.5),W,aa));
      L=max(L,seg(w,vec2(-20.16,0.),vec2(-20.16,16.5),W,aa)); L=max(L,seg(w,vec2(20.16,0.),vec2(20.16,16.5),W,aa)); L=max(L,seg(w,vec2(-20.16,16.5),vec2(20.16,16.5),W,aa));
      L=max(L,ln(length(w-vec2(0.,11.))-9.15,W,aa)*step(16.5,w.y)); L=max(L,1.-smoothstep(.11-aa,.11+aa,length(w-vec2(0.,11.))));
      L=max(L,ln(abs(w.x)-34.,W,aa)*step(0.,w.y)*step(w.y,105.)); L=max(L,ln(w.y-52.5,W,aa)*step(abs(w.x),34.)); L=max(L,ln(length(w-vec2(0.,52.5))-9.15,W,aa));
      L=max(L,ln(w.y-105.,W,aa)*step(abs(w.x),34.)); L=max(L,seg(w,vec2(-20.16,88.5),vec2(20.16,88.5),W,aa));L=max(L,seg(w,vec2(-20.16,88.5),vec2(-20.16,105.),W,aa));L=max(L,seg(w,vec2(20.16,88.5),vec2(20.16,105.),W,aa));
      L*=.82+.18*ns(w*14.); g=mix(g,vec3(.80,.82,.79),L*.92); diffuseColor.rgb*=g;`);
  };
  const p = new THREE.Mesh(new THREE.PlaneGeometry(150, 190), m); p.rotation.x = -Math.PI / 2; p.position.z = 52; p.receiveShadow = true; scene.add(p);
  // briznas de hierba alrededor del punto de penalti (lo que se ve de cerca)
  const N = calidad > 1 ? 15000 : 6000, bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.006, 0, 0, .006, 0, 0, .002, .045, .012]), 3)); bg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, .2, 0, 1, .2, 0, 1, .2]), 3)); bg.setAttribute('a', new THREE.BufferAttribute(new Float32Array([0, 0, 1]), 1));
  const bm = new THREE.MeshStandardMaterial({ color: '#5c8a2a', roughness: 1, side: THREE.DoubleSide, envMapIntensity: .5 }); bm.envMapIntensity = .2; bm.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float a;varying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=a;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.45+.75*vA;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(.1,1.,.15,0.)).xyz);'); };
  const im = new THREE.InstancedMesh(bg, bm, N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
  for (let i = 0; i < N; i++) { const a = rnd(0, 6.283), r = Math.pow(Math.random(), .72) * 4.2, x = Math.cos(a) * r, z = SPOT + 1.6 + Math.sin(a) * r * 1.25, s = rnd(.55, 1.25); E.set(rnd(-.5, .5), rnd(0, 6.28), rnd(-.4, .4)); const pt = Math.hypot(x, z - SPOT); M.compose(new THREE.Vector3(x, 0, z), Q.setFromEuler(E), new THREE.Vector3(s, pt < .16 ? 0 : s * (pt < .5 ? .45 : 1), s)); im.setMatrixAt(i, M); const st = Math.sin((z - 1) * Math.PI / 5.5) > 0 ? 1.12 : .82; im.setColorAt(i, C.setRGB(st * rnd(.8, 1.15), st * rnd(.85, 1.1), st * rnd(.7, 1))); }
  im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return { briznas: im };
}

export class Porteria {
  constructor(scene) {
    const g = this.g = new THREE.Group(); scene.add(g); const w = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: .32, metalness: .05, envMapIntensity: 1.1 }), P = .06, cyl = (l, r = P) => new THREE.CylinderGeometry(r, r, l, 18);
    const post = x => { const m = new THREE.Mesh(cyl(GH + P), w); m.position.set(x, (GH + P) / 2, 0); m.castShadow = true; g.add(m); }; post(-GW / 2 - P); post(GW / 2 + P);
    const b = new THREE.Mesh(cyl(GW + 4 * P), w); b.rotation.z = Math.PI / 2; b.position.set(0, GH + P, 0); b.castShadow = true; g.add(b);
    const gris = new THREE.MeshStandardMaterial({ color: '#c9ced3', roughness: .5 }), bar = (a, c, r = .022) => { const d = c.clone().sub(a), m = new THREE.Mesh(cyl(d.length(), r), gris); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); };
    const X = GW / 2 + P, v = (x, y, z) => new THREE.Vector3(x, y, z); for (const s of [-1, 1]) { bar(v(s * X, GH + P, 0), v(s * X, GH - .02, -.95)); bar(v(s * X, .02, 0), v(s * X, .02, -2.05)); } bar(v(-X, .02, -2.05), v(X, .02, -2.05));
    // red: una lámina (techo + fondo) con física de muelles, y dos laterales
    this.U = 37; this.V = 21; const n = this.U * this.V; this.rest = new Float32Array(n * 3); this.d = new Float32Array(n * 3); this.v = new Float32Array(n * 3); const uv = new Float32Array(n * 2), idx = [];
    const prof = [[GH + P, 0], [GH - .06, -.95], [.02, -2.05]], L1 = Math.hypot(prof[1][0] - prof[0][0], .95), L2 = Math.hypot(prof[2][0] - prof[1][0], 1.1), LT = L1 + L2;
    for (let j = 0; j < this.V; j++) for (let i = 0; i < this.U; i++) { const s = j / (this.V - 1) * LT, a = s < L1 ? 0 : 1, k = a ? (s - L1) / L2 : s / L1, k0 = j * this.U + i, x = (i / (this.U - 1) * 2 - 1) * X, sag = a ? Math.sin(Math.PI * k) * .10 : -Math.sin(Math.PI * k) * .05;
      this.rest.set([x, prof[a][0] + (prof[a + 1][0] - prof[a][0]) * k + (a ? 0 : sag), prof[a][1] + (prof[a + 1][1] - prof[a][1]) * k - (a ? sag : 0)], k0 * 3); uv.set([x, s], k0 * 2); if (i < this.U - 1 && j < this.V - 1) idx.push(k0, k0 + 1, k0 + this.U, k0 + 1, k0 + this.U + 1, k0 + this.U); }
    this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(this.rest); this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { op: { value: 1 } }, extensions: { derivatives: true }, vertexShader: 'varying vec2 u;varying float y;void main(){u=uv;y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;varying float y;uniform float op;void main(){vec2 c=u/.115,f=fwidth(c)+1e-5,g=abs(fract(c-.5)-.5);float w=.030;vec2 l=clamp((w-g)/f+.5,0.,1.)*clamp(2.*w/f,0.,1.);float a=max(max(l.x,l.y),min(1.,(w*2.)*1.6)*smoothstep(.35,.9,max(f.x,f.y)));gl_FragColor=vec4(vec3(.90,.94,1.)*(.78+.22*smoothstep(0.,2.4,y)),a*.80*op);\n#include <colorspace_fragment>\n}' });
    const red = new THREE.Mesh(this.geo, this.mat); red.frustumCulled = false; red.renderOrder = 3; g.add(red);
    for (const s of [-1, 1]) { const q = new THREE.BufferGeometry(), pt = [[GH + P, 0], [GH - .06, -.95], [.02, -2.05], [.02, 0]], ps = [], us = []; for (const [a, b1, c] of [[0, 1, 2], [0, 2, 3]]) for (const k of [a, b1, c]) { ps.push(s * X, pt[k][0], pt[k][1]); us.push(pt[k][1], pt[k][0]); } q.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(us, 2)); const m = new THREE.Mesh(q, this.mat); m.renderOrder = 3; g.add(m); }
    this.act = 0;
  }
  reset() { this.d.fill(0); this.v.fill(0); this.pos.set(this.rest); this.geo.attributes.position.needsUpdate = true; this.act = 0; }
  // la bola empuja los nudos cercanos hacia fuera; devuelve cuánto frena
  empuja(b, r = .11) {
    let hit = 0; const U = this.U, V = this.V, R = .42; for (let j = 1; j < V - 1; j++) for (let i = 1; i < U - 1; i++) { const k = (j * U + i) * 3, dx = this.pos[k] - b.x, dy = this.pos[k + 1] - b.y; const techo = j < V * .29; if (techo) { const dz = this.pos[k + 2] - b.z, q = dx * dx + dz * dz; if (q < R * R && b.y + r > this.rest[k + 1] - .02) { const f = 1 - Math.sqrt(q) / R, w = (b.y + r - this.pos[k + 1]) * f; if (w > 0) { this.d[k + 1] += w; this.v[k + 1] = Math.max(this.v[k + 1], 2 * f); hit = Math.max(hit, f); } } }
      else { const q = dx * dx + dy * dy; if (q < R * R) { const f = 1 - Math.sqrt(q) / R, w = (this.pos[k + 2] - (b.z - r)) * Math.sqrt(f); if (w > 0 && w < 1.5) { this.d[k + 2] -= w; this.v[k + 2] = Math.min(this.v[k + 2], -3 * f); hit = Math.max(hit, f); } } } }
    if (hit) this.act = 2.5; return hit;
  }
  fondoZ(y) { const k = Math.min(1, Math.max(0, (GH - .06 - y) / (GH - .08))); return -.95 - 1.1 * k; }
  paso(dt) {
    if (this.act <= 0) return; this.act -= dt; const U = this.U, V = this.V, n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let s = 0; s < n; s++) { for (let j = 1; j < V - 1; j++) for (let i = 1; i < U - 1; i++) for (let c = 0; c < 3; c++) { const k = (j * U + i) * 3 + c, D = this.d, lap = D[k - 3] + D[k + 3] + D[k - U * 3] + D[k + U * 3] - 4 * D[k]; this.v[k] += (lap * 900 - D[k] * 46 - this.v[k] * 5.2) * h; } for (let k = 0; k < this.d.length; k++) this.d[k] += this.v[k] * h; }
    for (let k = 0; k < this.pos.length; k++) this.pos[k] = this.rest[k] + this.d[k]; this.geo.attributes.position.needsUpdate = true;
  }
}

// contorno del campo (rectángulo redondeado) para extruir gradas, vallas y techo
function contorno(out, n = 132) { const cx = 0, cz = 52.5, a = 40 + out, b = 60 + out, r = 13 + out, P = []; let len = 0; const corner = [[1, -1], [1, 1], [-1, 1], [-1, -1]], arc = 14, pts = [];
  corner.forEach(([sx, sz], q) => { for (let i = 0; i <= arc; i++) { const t = -Math.PI / 2 + q * Math.PI / 2 + i / arc * Math.PI / 2; pts.push([cx + sx * (a - r) + Math.cos(t) * r, cz + sz * (b - r) + Math.sin(t) * r]); } }); pts.push(pts[0]); return pts; }
function banda(p0, p1, uvw) { // tira entre dos anillos [sale, y]
  const A = contorno(p0[0]), B = contorno(p1[0]), pos = [], uv = [], idx = []; let s = 0; const h = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  // empieza en el centro del fondo para que la costura quede lejos de la cámara
  A.forEach((a, i) => { if (i) s += Math.hypot(a[0] - A[i - 1][0], a[1] - A[i - 1][1]); pos.push(a[0], p0[1], a[1], B[i][0], p1[1], B[i][1]); uv.push(s / uvw[0], 0, s / uvw[0], h / uvw[1]); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export class Gradas {
  constructor(scene) {
    const t = load('../img/grada.webp'); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 2;
    this.u = { map: { value: t }, t: { value: 0 }, ex: { value: .25 }, c1: { value: new THREE.Color('#fff') }, c2: { value: new THREE.Color('#fff') }, luz: { value: 1 }, desen: { value: 2.1 } };
    const pub = (b, ofs, tono) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, ofs: { value: ofs }, tono: { value: tono } }, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u;varying vec3 w;uniform sampler2D map;uniform float t,ex,luz,desen,ofs,tono;uniform vec3 c1,c2;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 gx=dFdx(u)*.48*desen,gy=dFdy(u)*.48*desen;vec2 q=u+vec2(ofs,ofs*.37),n=vec2(50.,17.),c=floor(q*n);float a=h(c),b=h(c+7.);float s=sin(t*(3.+5.*a)*(.6+ex)+a*40.);q.y-=max(0.,s)*(.10+.42*ex)*b/n.y;q.x+=sin(t*2.+b*30.)*.05/n.x*ex;
      q=vec2(fract(q.x),abs(fract(q.y*.5)*2.-1.))*.955+.022;vec3 k=textureGrad(map,q,gx,gy).rgb;float l=dot(k,vec3(.3,.59,.11));k=mix(vec3(l),k,.86);vec3 tc=mix(c1,c2,step(.5,h(floor(c/vec2(9.,30.))+3.)));k=mix(k,tc*(l*1.7+.02),.30*step(.35,b));
      k*=k*1.6+.95;float f=step(.99965-.0016*ex,h(c+floor(t*7.+a*9.)))*smoothstep(.5,.05,length((fract((u+vec2(ofs,ofs*.37))*n)-.5)*vec2(.8,1.)));k=k*tono*luz*(.86+.14*sin(w.x*.12+1.))+vec3(.9,.95,1.)*f*1.9;gl_FragColor=vec4(k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const add = (g, m) => { const x = new THREE.Mesh(g, m); x.matrixAutoUpdate = false; scene.add(x); return x; }, muro = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const sf = document.createElement('canvas'); sf.width = 64; sf.height = 128; const sx = sf.getContext('2d'), sg = sx.createLinearGradient(0, 0, 0, 128); sg.addColorStop(0, '#0c141d'); sg.addColorStop(1, '#1a2530'); sx.fillStyle = sg; sx.fillRect(0, 0, 64, 128); const lg = sx.createRadialGradient(32, 84, 0, 32, 84, 26); lg.addColorStop(0, 'rgba(255,238,200,1)'); lg.addColorStop(.18, 'rgba(255,226,170,.8)'); lg.addColorStop(1, 'rgba(255,210,140,0)'); sx.fillStyle = lg; sx.fillRect(0, 0, 64, 128);
    const st = new THREE.CanvasTexture(sf); st.wrapS = THREE.RepeatWrapping; st.colorSpace = THREE.SRGBColorSpace; const sq = banda([12, 12.4], [18, 11.6], [3, 6.05]), soff = new THREE.MeshBasicMaterial({ map: st, side: THREE.DoubleSide });
    add(banda([0, 0], [.2, 1.5], [1, 1]), muro('#0a1016')); add(banda([.2, 1.5], [17, 11], [26, 14]), pub(0, .48, 1.0)); add(banda([17, 11], [17, 12.2], [1, 1]), muro('#05080b'));
    add(banda([12, 12.4], [12, 14.2], [1, 1]), muro('#06090d')); add(sq, soff); add(banda([12, 14.2], [32, 30.5], [26, 14]), pub(0, .17, .85));
    add(banda([32, 30.5], [33, 36.5], [1, 1]), muro('#04070c')); add(banda([33, 36.5], [6, 33.5], [1, 1]), muro('#070b12')); add(banda([6, 33.5], [6, 35], [1, 1]), muro('#0d141d'));
    this.anillo = add(banda([11.9, 12.7], [11.9, 13.9], [1, 1.2]), muro('#0b1a12')); this.valla = null;
    // focos en el borde del techo
    const F = contorno(6.4), P = [], S = []; for (let i = 0; i < F.length - 1; i++) { const [x0, z0] = F[i], [x1, z1] = F[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3.1)); for (let k = 0; k < n; k++) { const q = (k + .5) / n; if (Math.floor((P.length / 3) / 6) % 2) { P.push(x0 + (x1 - x0) * q, 33.6, z0 + (z1 - z0) * q); S.push(0); } else { P.push(x0 + (x1 - x0) * q, 33.6, z0 + (z1 - z0) * q); S.push(1); } } }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.09, 'rgba(255,255,255,.95)'); gr.addColorStop(.2, 'rgba(205,225,255,.32)'); gr.addColorStop(.5, 'rgba(150,190,255,.07)'); gr.addColorStop(1, 'rgba(120,170,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('s', new THREE.Float32BufferAttribute(S, 1));
    this.focos = new THREE.Points(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { m: { value: new THREE.CanvasTexture(cv) }, esc: { value: 1 } }, vertexShader: 'attribute float s;varying float q;uniform float esc;void main(){q=s;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=s*esc*9.5/-p.z;}', fragmentShader: 'varying float q;uniform sampler2D m;void main(){if(q<.5)discard;gl_FragColor=texture2D(m,gl_PointCoord)*vec4(1.,1.,1.,.95);}' })); this.focos.frustumCulled = false; scene.add(this.focos);
    // cielo y bruma de los focos
    const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float y=max(p.y,0.);vec3 c=mix(vec3(.010,.017,.036),vec3(.0015,.003,.010),smoothstep(0.,.75,y));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); sky.renderOrder = -1; scene.add(sky);
    const hz = document.createElement('canvas'); hz.width = 64; hz.height = 128; const hx = hz.getContext('2d'), hi = hx.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let q = 0; q < 64; q++) { const k = (y * 64 + q) * 4, w = 6 + y / 128 * 13, e = Math.exp(-Math.pow((q - 31.5) / w, 2)) * Math.pow(1 - y / 128, 1.7); hi.data[k] = 190; hi.data[k + 1] = 212; hi.data[k + 2] = 255; hi.data[k + 3] = 150 * e; } hx.putImageData(hi, 0, 0); const ht = new THREE.CanvasTexture(hz);
    this.haces = new THREE.Group(); scene.add(this.haces); for (const [X, Z, R] of [[-26, -9, .5], [-11, -13, .2], [11, -13, -.2], [26, -9, -.5]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(19, 44), new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .30, side: THREE.DoubleSide, fog: false })); m.position.set(X, 13.5, Z); m.rotation.z = R; this.haces.add(m); }
  }
  // vallas y anillo LED con texto que corre
  led(textos, c1, c2) {
    const W = 2048, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#07130d'); g.addColorStop(.5, '#0d2417'); g.addColorStop(1, '#07130d'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.font = "900 50px 'Big Shoulders Display',Impact,sans-serif"; x.textBaseline = 'middle'; const cols = ['#ffb21e', '#f3f7f2', '#36d06b']; let px = 24, i = 0; while (px < W - 60) { const s = textos[i % textos.length], w = x.measureText(s).width; if (px + w > W - 10) break; x.fillStyle = cols[i % 3]; x.fillText(s, px, H / 2 + 3); px += w + 34; x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(px, 18, 5, 28); px += 39; i++; }
    const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (this.ledT) this.ledT.dispose(); this.ledT = t;
    if (!this.ledM) { this.ledM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { m: { value: t }, o: { value: 0 }, br: { value: 1.15 }, tint: { value: new THREE.Color(1, 1, 1) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D m;uniform float o,br;uniform vec3 tint;void main(){vec3 c=texture2D(m,vec2(u.x+o,u.y)).rgb*br*tint;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
      this.anillo.material = this.ledM.clone(); this.anillo.geometry.attributes.uv.array.forEach((v, k, a) => { if (k % 2 === 0) a[k] = v / 40; else a[k] = v > 0 ? 1 : 0; }); this.anillo.geometry.attributes.uv.needsUpdate = true;
      const mk = (w, X, Z, ry) => { const b = new THREE.Group(), p = new THREE.PlaneGeometry(w, .92), uv = p.attributes.uv.array; for (let k = 0; k < uv.length; k += 2) uv[k] *= w / 30; const m = new THREE.Mesh(p, this.ledM); m.position.y = .5; b.add(m); const c = new THREE.Mesh(new THREE.BoxGeometry(w, .98, .12), new THREE.MeshBasicMaterial({ color: '#05080a' })); c.position.set(0, .49, -.08); b.add(c); b.position.set(X, 0, Z); b.rotation.y = ry; this.haces.parent.add(b); return b; };
      this.valla = mk(66, 0, -4.6, 0); mk(66, 0, 109.6, Math.PI); mk(105, -38, 52.5, Math.PI / 2); mk(105, 38, 52.5, -Math.PI / 2); }
    this.ledM.uniforms.m.value = t; this.anillo.material.uniforms.m.value = t; this.anillo.material.uniforms.br.value = .8; this.u.c1.value.set(c1); this.u.c2.value.set(c2);
  }
  paso(dt, T) { this.u.t.value = T; if (this.ledM) { this.ledM.uniforms.o.value = T * .012; this.anillo.material.uniforms.o.value = -T * .01; } }
}

export function balon() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H), bp = document.createElement('canvas'); bp.width = W; bp.height = H; const by = bp.getContext('2d'), bi = by.createImageData(W, H);
  const f = (1 + Math.sqrt(5)) / 2, ico = []; for (const a of [-1, 1]) for (const b of [-f, f]) ico.push([0, a, b], [a, b, 0], [b, 0, a]); const nz = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, P = ico.map(nz), T = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) { const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (d(P[i], P[j]) > .4 && d(P[j], P[k]) > .4 && d(P[i], P[k]) > .4) T.push(nz([0, 1, 2].map(c => P[i][c] + P[j][c] + P[k][c]))); }
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { const th = (v + .5) / H * Math.PI, ph = (u + .5) / W * 2 * Math.PI, n = [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]; let a = -9, b = -9, pen = 0; const put = (d, isP) => { if (d > a) { b = a; a = d; pen = isP; } else if (d > b) b = d; };
    for (const q of P) put((n[0] * q[0] + n[1] * q[1] + n[2] * q[2]) / .9393, 1); for (const q of T) put((n[0] * q[0] + n[1] * q[1] + n[2] * q[2]) / .9149, 0);
    const e = Math.min(1, (a - b) / .016), k = (v * W + u) * 4, s = .62 + .38 * Math.min(1, e * 1.3), c = pen ? [22, 30, 38] : [242, 244, 245]; im.data[k] = c[0] * s; im.data[k + 1] = c[1] * s; im.data[k + 2] = c[2] * s; im.data[k + 3] = 255; const h = 120 + 135 * Math.pow(e, .5); bi.data[k] = bi.data[k + 1] = bi.data[k + 2] = h; bi.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); by.putImageData(bi, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.SphereGeometry(.11, 40, 28), new THREE.MeshPhysicalMaterial({ map: t, bumpMap: new THREE.CanvasTexture(bp), bumpScale: 1.2, roughness: .38, clearcoat: .35, clearcoatRoughness: .35, envMapIntensity: 1.1 })); m.castShadow = true; return m;
}
export { GW, GH, SPOT };
