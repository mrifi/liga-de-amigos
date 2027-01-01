// Boxeador del duelo: muñeco 3D con huesos, equipación teñida con los colores del club y la cara que se va poniendo morada.
// Personajes inventados (dibujo de Google Flow, modelo de Meshy, 1 ene 2027). La tela va en gris y la máscara (R camiseta, G pantalón, B guantes) dice qué se tiñe.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const tl = new THREE.TextureLoader(), lim = (x, a, b) => Math.max(a, Math.min(b, x)), suave = x => x * x * (3 - 2 * x);
const tex = (u, srgb) => new Promise((ok, ko) => tl.load(u, t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ko));
// dónde está cada cosa en la cara, en la caja del modelo en reposo (x de 0 a 1 de mano a mano, y de 0 a 1 de pies a pelo)
export const CARAS = {
  cresta: { alto: 1.9, caja: [.40, .655, .20, .345], ojoD: [.4640, .829], ojoI: [.5365, .829], ro: .0190, nariz: [.5005, .792], boca: [.5005, .766], ab: .046, ceja: .868 },
  bigote: { alto: 2.02, caja: [.40, .655, .20, .345], ojoD: [.4690, .887], ojoI: [.5305, .887], ro: .0180, nariz: [.5000, .846], boca: [.5000, .806], ab: .030, ceja: .927 }
};
export async function cargar(base, nombre) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const [g, c, m] = await Promise.all([L.loadAsync(base + nombre + '.glb'), tex(base + nombre + '_c.webp', true), tex(base + nombre + '_m.webp')]); return new Boxeador(g, { c, m }, CARAS[nombre]);
}
const HU = { hips: 'Hips', sp: 'Spine', sp1: 'Spine1', sp2: 'Spine2', neck: 'Neck', head: 'Head', la: 'LeftArm', lf: 'LeftForeArm', lh: 'LeftHand', ra: 'RightArm', rf: 'RightForeArm', rh: 'RightHand', lc: 'LeftShoulder', rc: 'RightShoulder' }, BRAZOS = ['lc', 'rc', 'la', 'ra', 'lf', 'rf', 'lh', 'rh'];
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
export class Boxeador {
  constructor(g, T, C) {
    this.C = C; this.root = new THREE.Group(); this.cu = new THREE.Group(); this.root.add(this.cu); this.obj = g.scene; this.cu.add(this.obj); this.b = {}; this.huesos = [];
    this.obj.traverse(o => { if (o.isSkinnedMesh) this.mesh = o; if (o.isBone) { this.huesos.push(o); for (const k in HU) if (o.name === 'mixamorig' + HU[k]) this.b[k] = o; } });
    const geo = this.mesh.geometry; geo.computeBoundingBox(); const bb = geo.boundingBox;
    this.cv = document.createElement('canvas'); const cz = bb.getSize(new THREE.Vector3()); this.cv.width = 512; this.cv.height = Math.round(512 * C.caja[3] * cz.y / (C.caja[2] * cz.x)); this.dt = new THREE.CanvasTexture(this.cv); this.dt.colorSpace = THREE.SRGBColorSpace; this.dt.anisotropy = 4; const [x0, y0, w, h] = C.caja;
    this.u = { uP: { value: new THREE.Color() }, uS: { value: new THREE.Color() }, uG: { value: new THREE.Color() }, uM: { value: T.m }, uD: { value: this.dt }, uCj: { value: new THREE.Vector4(x0, y0, w, h) }, uB0: { value: bb.min.clone() }, uB1: { value: bb.max.clone().sub(bb.min) }, uO1: { value: new THREE.Vector3(...C.ojoD, 0) }, uO2: { value: new THREE.Vector3(...C.ojoI, 0) }, uRo: { value: C.ro }, uRim: { value: new THREE.Color('#9ec3ff') }, uRoj: { value: 0 } };
    const mat = new THREE.MeshStandardMaterial({ map: T.c, roughness: .6, metalness: 0, envMapIntensity: .8 });
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uB0,uB1,uO1,uO2;uniform float uRo;varying vec3 vBp,vBn;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vBp=(position-uB0)/uB1; vBn=normal; if(normal.z>.0&&vBp.y>.7){ float hin=uO1.z*smoothstep(uRo*3.,uRo*.6,length((vBp.xy-uO1.xy-vec2(0.,-uRo*.35))*vec2(1.,1.02)))+uO2.z*smoothstep(uRo*3.,uRo*.6,length((vBp.xy-uO2.xy-vec2(0.,-uRo*.35))*vec2(1.,1.02))); transformed+=normalize(normal)*hin*uB1.y*.021; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uP,uS,uG,uRim;uniform sampler2D uM,uD;uniform vec4 uCj;uniform float uRoj;varying vec3 vBp,vBn;float gG;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 mk=texture2D(uM,vMapUv).rgb; float gt=clamp(mk.r+mk.g+mk.b,0.,1.); gG=mk.b; float lum=diffuseColor.r/.477;
          vec3 kit=(uP*mk.r+uS*mk.g+uG*mk.b)/max(mk.r+mk.g+mk.b,.001)*lum; diffuseColor.rgb=mix(diffuseColor.rgb,kit,smoothstep(.25,.75,gt));
          if(vBn.z>.02&&vBp.y>.70){ vec2 d=vec2((vBp.x-uCj.x)/uCj.z,(vBp.y-uCj.y)/uCj.w); if(d.x>0.&&d.x<1.&&d.y>0.&&d.y<1.){ vec4 q=texture2D(uD,d); diffuseColor.rgb=mix(diffuseColor.rgb,q.rgb/max(q.a,.001),q.a*smoothstep(.02,.22,vBn.z)); } }
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.16,.1),uRoj*.42*(1.-gt)*smoothstep(.70,.74,vBp.y));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62,.24,gG);')
        .replace('#include <opaque_fragment>', `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6); outgoingLight+=uRim*fr*.42;\n#include <opaque_fragment>`); };
    this.mesh.material = mat; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.obj.scale.setScalar(C.alto / .95);
    // animaciones: una a la vez, leída directamente de las pistas, y mezcla desde la última postura
    this.an = {}; for (const c of g.animations) this.an[c.name] = { d: c.duration, p: c.tracks.map(t => { const k = t.name.lastIndexOf('.'), h = this.huesos.find(q => q.name === t.name.slice(0, k)); return { h, q: t.name.endsWith('quaternion'), i: t.createInterpolant() }; }).filter(x => x.h) };
    this.ult = this.huesos.map(h => h.quaternion.clone()); this.ulP = this.b.hips.position.clone(); this.pone = {}; let mj = -1, mt = 0; for (let t = 0; t < this.an.brazos.d; t += .05) { this.lee('brazos', t); this.obj.updateMatrixWorld(true); const a = this.b.lh.getWorldPosition(new THREE.Vector3()).y, b = this.b.rh.getWorldPosition(new THREE.Vector3()).y, q = Math.min(a, b) - Math.abs(a - b) * .5; if (q > mj) { mj = q; mt = t; } } this.lee('brazos', mt); BRAZOS.forEach(k => { this.pone[k] = this.b[k].quaternion.clone(); });
    this.cl = null; this.mez = 1; this.T = Math.random() * 9; this.golpeCab = new THREE.Vector3(); this.vCab = new THREE.Vector3(); this.cabS = 1; this.vS = 0; this.ap = 1; this.vAp = 0; this.nivel = 0; this.grogui = 0; this.cinto = 0; this.roj = 0; this.inc = 0; this.incT = 0;
    this.chi = new THREE.Mesh(new THREE.SphereGeometry(.036, 18, 12), new THREE.MeshStandardMaterial({ color: '#e2402f', roughness: .35, emissive: '#5a0d06', emissiveIntensity: .5 })); this.chi.scale.setScalar(0); this.b.head.add(this.chi); this.ojK = false; this.pinta();
  }
  espejo() { this.esp = true; const a = this.u.uO1.value, b = this.u.uO2.value; a.set(...this.C.ojoI, 0); b.set(...this.C.ojoD, 0); this.pinta(); } // el ojo que se hincha primero es el que da a cámara
  colores(p, s, g) { this.u.uP.value.set(p); this.u.uS.value.set(s); this.u.uG.value.set(g); }
  lee(n, t) { for (const x of this.an[n].p) { const v = x.i.evaluate(Math.min(t, this.an[n].d)); x.q ? x.h.quaternion.set(v[0], v[1], v[2], v[3]) : x.h.position.set(v[0], v[1], v[2]); } }
  // reproduce un trozo de animación; vel negativa = al revés
  pon(n, o = {}) { this.huesos.forEach((h, i) => this.ult[i].copy(h.quaternion)); this.ulP.copy(this.b.hips.position); const d = this.an[n].d; this.cl = { n, t0: o.t0 || 0, t1: Math.min(d, o.t1 || d), vel: o.vel || 1, bucle: !!o.bucle, fin: o.fin, t: o.vel < 0 ? Math.min(d, o.t1 || d) : o.t0 || 0 }; this.mezD = o.mez == null ? .16 : o.mez; this.mez = this.mezD ? 0 : 1; return this; }
  guardia() { if (!this.cl || this.cl.n !== 'guardia') this.pon('guardia', { bucle: true, mez: .22, vel: this.nivel > 2 ? .75 : 1 }); }
  recibe(f, lado) { this.vCab.add(_v.set(-f * 7, lado * f * 9, lado * f * 4)); this.vS += f * 7; this.vAp -= f * 2.4; this.roj = Math.min(1, this.roj + f * .9); } // f de 0 a 1,5
  paso(dt) {
    this.T += dt; const c = this.cl; if (c) { c.t += dt * c.vel; if (c.vel > 0 && c.t >= c.t1) { if (c.bucle) c.t = c.t0 + (c.t - c.t1) % (c.t1 - c.t0); else { c.t = c.t1; const f = c.fin; c.fin = null; f && f(); } } else if (c.vel < 0 && c.t <= c.t0) { c.t = c.t0; const f = c.fin; c.fin = null; f && f(); } }
    if (this.cl) this.lee(this.cl.n, this.cl.t);
    if (this.mez < 1) { this.mez = Math.min(1, this.mez + dt / this.mezD); const m = suave(this.mez); this.huesos.forEach((h, i) => { _q.copy(h.quaternion); h.quaternion.copy(this.ult[i]).slerp(_q, m); }); this.b.hips.position.lerpVectors(this.ulP, _v.copy(this.b.hips.position), m); }
    if (this.cinto > 0) BRAZOS.forEach(n => this.b[n].quaternion.slerp(this.pone[n], this.cinto));
    // cabeza con muelle (se va hacia atrás con el golpe) y bamboleo cuando está grogui
    const h = Math.min(dt, .033), g = this.golpeCab, v = this.vCab; v.addScaledVector(g, -210 * h).multiplyScalar(Math.exp(-9 * h)); g.addScaledVector(v, h * 9 * .6); g.clampLength(0, 1.1); const gr = this.grogui, t = this.T;
    _e.set(g.x * .9 + gr * .16 * Math.sin(t * 2.1), g.y + gr * .25 * Math.sin(t * 1.5), g.z + gr * .22 * Math.cos(t * 1.9)); this.b.head.quaternion.multiply(_q.setFromEuler(_e)); this.b.neck.quaternion.multiply(_q.setFromEuler(_e.set(_e.x * .5, _e.y * .4, _e.z * .4))); this.inc += (this.incT - this.inc) * Math.min(1, dt * 14); if (Math.abs(this.inc) > .01) { this.b.sp.quaternion.multiply(_q.setFromEuler(new THREE.Euler(-this.inc * .5, 0, this.inc * .25))); this.b.sp1.quaternion.multiply(_q); }
    if (gr) this.b.sp.quaternion.multiply(_q.setFromEuler(_e.set(gr * .10 + gr * .07 * Math.sin(t * 1.7), 0, gr * .11 * Math.sin(t * 1.3))));
    this.vS += (-(this.cabS - 1) * 320 - this.vS * 13) * h; this.cabS = lim(this.cabS + this.vS * h, .8, 1.35); this.b.head.scale.setScalar(this.cabS); this.vAp += (-(this.ap - 1) * 260 - this.vAp * 12) * h; this.ap = lim(this.ap + this.vAp * h, .8, 1.15); this.cu.scale.set(1 / Math.sqrt(this.ap), this.ap, 1 / Math.sqrt(this.ap));
    this.roj = Math.max(0, this.roj - dt * 2.6); this.u.uRoj.value = this.roj; const n = this.nivel, ob = [n > 0 ? .9 : 0, n > 2 ? .9 : 0]; this.u.uO1.value.z += (ob[0] - this.u.uO1.value.z) * Math.min(1, dt * 5); this.u.uO2.value.z += (ob[1] - this.u.uO2.value.z) * Math.min(1, dt * 5); const cs = n > 2 ? 1 : 0; this.chi.scale.setScalar(this.chi.scale.x + (cs * (1 + .08 * Math.sin(t * 9)) - this.chi.scale.x) * Math.min(1, dt * 6));
  }
  hueso(k, o = new THREE.Vector3()) { return this.b[k].getWorldPosition(o); }
  // cara: 0 limpio, 1 ojo morado, 2 sangre en la nariz y tirita, 3 otro ojo cerrado y chichón, 4 mellado. ko = ojos en X y lengua fuera
  dano(n, ko = false) { if (n === this.nivel && ko === this.ojK) return; this.nivel = n; this.ojK = ko; this.pinta(); }
  pinta() {
    const x = this.cv.getContext('2d'), W = 512, A = this.cv.height, C = this.C, [x0, y0, w, h] = C.caja, X = p => (p - x0) / w * W, Y = p => (1 - (p - y0) / h) * A, rx = C.ro / w * W, n = this.nivel, ko = this.ojK; x.clearRect(0, 0, W, A); x.lineCap = x.lineJoin = 'round';
    const mancha = (px, py, r, col, a, ky = 1) => { x.save(); x.translate(px, py); x.scale(1, ky); const g = x.createRadialGradient(0, 0, r * .25, 0, 0, r); g.addColorStop(0, col); g.addColorStop(.55, col); g.addColorStop(1, 'rgba(90,20,80,0)'); x.globalAlpha = a; x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.restore(); };
    const anillo = (px, py, a, cerrado) => { x.save(); if (!cerrado && !ko) { x.beginPath(); x.rect(0, 0, W, A); x.ellipse(px, py, rx * .92, rx * .80, 0, 0, 7, true); x.clip('evenodd'); } mancha(px, py - rx * .25, rx * 2.35, '#54207a', a * .8); mancha(px, py - rx * .1, rx * 1.75, '#2b0d4e', a * .9);  x.restore(); };
    const o1 = this.esp ? C.ojoI : C.ojoD, o2 = this.esp ? C.ojoD : C.ojoI, sg = this.esp ? -1 : 1, eD = [X(o1[0]), Y(o1[1])], eI = [X(o2[0]), Y(o2[1])], na = [X(C.nariz[0]), Y(C.nariz[1])], bo = [X(C.boca[0]), Y(C.boca[1])], aB = C.ab / w * W;
    if (n > 0) { mancha(eD[0] - sg * rx * .7, na[1] + rx * .6, rx * 1.5, '#d8402c', .45); anillo(...eD, 1); x.save(); x.beginPath(); x.ellipse(eD[0], eD[1], rx * 1.02, rx * .95, 0, 0, 7); x.clip(); x.fillStyle = '#4a1a66'; x.fillRect(eD[0] - rx * 1.1, eD[1] + rx * .18, rx * 2.2, rx * 1.2); if (n > 1) x.fillRect(eD[0] - rx * 1.1, eD[1] - rx * 1.2, rx * 2.2, rx * .8); x.restore(); }
    if (n > 2) { anillo(...eI, 1, true); x.strokeStyle = '#16061f'; x.lineWidth = rx * .26; x.beginPath(); x.moveTo(eI[0] - rx * .95, eI[1] + rx * .1); x.quadraticCurveTo(eI[0], eI[1] - rx * .55, eI[0] + rx * .95, eI[1] + rx * .1); x.stroke(); }
    if (n > 1) { const s = '#c8141c', gota = (px, py, l, a) => { x.fillStyle = s; x.beginPath(); x.moveTo(px - a, py); x.quadraticCurveTo(px - a * .8, py - l * .6, px - a * 1.1, py - l); x.arc(px, py - l, a * 1.1, Math.PI, 0, false); x.quadraticCurveTo(px + a * .8, py - l * .6, px + a, py); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(px - a * .35, py - l, a * .25, a * .5, 0, 0, 7); x.fill(); };
      gota(na[0] - sg * rx * .5, na[1] - rx * .55, rx * 1.9, rx * .24); if (n > 2) gota(na[0] + sg * rx * .45, na[1] - rx * .55, rx * 2.7, rx * .26);
      x.save(); x.translate(eD[0] - sg * rx * .9, na[1] + rx * .5); x.rotate(-sg * .5); x.fillStyle = '#f0c9a0'; x.beginPath(); x.roundRect(-rx * 1.15, -rx * .38, rx * 2.3, rx * .76, rx * .36); x.fill(); x.fillStyle = '#d9a87a'; x.fillRect(-rx * .42, -rx * .38, rx * .84, rx * .76); x.restore(); }
    if (n > 3) { const yy = Y(C.ceja) + rx * .5; x.strokeStyle = '#a30d14'; x.lineWidth = rx * .3; x.beginPath(); x.moveTo(eD[0] - rx * .6, yy); x.lineTo(eD[0] + rx * .5, yy + rx * .6); x.stroke(); }
    if (ko) { for (const [ex, ey] of [eD, eI]) { x.fillStyle = '#f6f1ea'; x.beginPath(); x.ellipse(ex, ey, rx * 1.0, rx * .98, 0, 0, 7); x.fill(); x.strokeStyle = '#1a0d10'; x.lineWidth = rx * .38; const d = rx * .5; x.beginPath(); x.moveTo(ex - d, ey - d); x.lineTo(ex + d, ey + d); x.moveTo(ex + d, ey - d); x.lineTo(ex - d, ey + d); x.stroke(); } }
    if (ko || n > 3) { x.fillStyle = '#3a0a0e'; x.strokeStyle = '#1d0507'; x.lineWidth = 3; x.beginPath(); x.ellipse(bo[0], bo[1], aB * 1.02, rx * (ko ? 1.05 : .72), 0, 0, 7); x.fill(); x.stroke(); x.save(); x.clip(); x.fillStyle = '#fff'; const dw = aB * .42; for (const q of [-2, -1, 1]) x.fillRect(bo[0] + q * dw + 1, bo[1] + rx * .35, dw - 3, rx); x.restore(); if (ko) { x.fillStyle = '#ef6f7d'; x.strokeStyle = '#a83245'; x.beginPath(); x.ellipse(bo[0] + aB * .35, bo[1] - rx * .95, aB * .42, rx * 1.05, -.2, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(bo[0] + aB * .33, bo[1] - rx * .3); x.lineTo(bo[0] + aB * .36, bo[1] - rx * 1.3); x.stroke(); } }
    this.dt.needsUpdate = true;
  }
}
