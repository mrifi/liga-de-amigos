// Jugadores 3D de la tanda de penaltis (lanzador y portero): malla con huesos, equipación teñida con los colores del club y dorsal en la espalda.
// Modelos hechos con Meshy (27 dic 2026): caras inventadas, sin marcas. Las telas van en gris y una máscara (R camiseta, G pantalón y vivos, B medias) dice qué se tiñe.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BN = { hips: 'Hips', head: 'Head', spine: 'Spine2', la: 'LeftArm', lf: 'LeftForeArm', lh: 'LeftHand', ra: 'RightArm', rf: 'RightForeArm', rh: 'RightHand', rfoot: 'RightFoot', rtoe: 'RightToeBase', lfoot: 'LeftFoot', lc: 'LeftShoulder', rc: 'RightShoulder', neck: 'Neck' };
const GR = 180 / Math.PI, lim = x => Math.max(-1, Math.min(1, x));
const tl = new THREE.TextureLoader();
const tex = (u, srgb) => new Promise((ok, ko) => tl.load(u, t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ko));

export async function cargar(nombre, alto, V) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const q = V ? '?v=' + V : '', [g, c, m, n] = await Promise.all([L.loadAsync(nombre + '.glb' + q), tex(nombre + '_c.webp' + q, true), tex(nombre + '_m.webp' + q), tex(nombre + '_n.webp' + q)]);
  return new Jugador(g, { c, m, n }, alto);
}
// el bajo de la camiseta, las mangas y el pantalón se mueven sueltos (solo donde _tela = 1)
// correcciones de forma del hombro, la axila y el costado: cuánto sube, baja o se adelanta cada brazo (uBi izquierdo, uBd derecho; ver cuerpo.py)
const COR_V = 'attribute vec3 _sube,_baja,_ade,_nsube,_nbaja,_nade; uniform vec3 uBi,uBd; uniform float uMed,uAnc;\nvec3 brz(){ return mix(uBd,uBi,smoothstep(-.03,.03,((position.x-uB0.x)/uB1.x-uMed)*uAnc)); }\n', COR_P = '{ vec3 w=brz(); transformed+=(_sube*w.x+_baja*w.y+_ade*w.z)*uB1*.125; }\n', COR_N = '{ vec3 w=brz(); objectNormal=normalize(objectNormal+(_nsube*w.x+_nbaja*w.y+_nade*w.z)*2.); }\n';
const TELA_V = 'attribute float _tela; uniform vec3 uLag; uniform float uOnd,uTt;\n', TELA_P = `{ vec3 q=(position-uB0)/uB1; float ax=abs(q.x-.5), s=_tela*max(max(smoothstep(.72,.53,q.y)*step(.5,q.y),smoothstep(.50,.35,q.y)*step(q.y,.53)),smoothstep(.13,.19,ax)*step(.7,q.y)*.5);
  vec3 lw=(inverse(modelMatrix)*vec4(uLag,0.)).xyz; float o=sin(q.y*38.+uTt*7.+q.x*21.)*.6+sin(q.x*57.-uTt*9.+q.z*17.)*.4; vec3 nn=normalize(mat3(skinMatrix)*normal); transformed+=(lw+nn*o*(.0015+.0095*uOnd)*length((inverse(modelMatrix)*vec4(0.,1.,0.,0.)).xyz))*s; }
`;
export class Jugador {
  constructor(gltf, T, alto) {
    this.root = new THREE.Group(); this.mir = new THREE.Group(); this.root.add(this.mir); this.obj = gltf.scene; this.mir.add(this.obj);
    this.b = {}; this.obj.traverse(o => { if (o.isSkinnedMesh) this.mesh = o; for (const k in BN) if (o.name.endsWith(BN[k]) && o.isBone) this.b[k] = o; });
    // huesos de ayuda: medio giro en hombros, codos, caderas y rodillas, y torsión repartida en brazos y muslos (ver modelos/cuerpo.py)
    this.ay = []; this.obj.traverse(o => { const x = o.userData && o.userData.ay; if (!x) return; let c; this.obj.traverse(q => { if (q.isBone && q.name.endsWith(x.c) && !q.name.startsWith('ay_')) c = q; }); this.ay.push({ o, c, k: x.k, f: x.f, a: new THREE.Vector3(...x.a), r: new THREE.Quaternion(...x.r), ri: new THREE.Quaternion(...x.r).invert() }); });
    // clavículas con recorrido humano: la altura sale de cuánto sube el brazo (las mismas cuentas que clav_ang en cuerpo.py)
    const nk = this.b.neck.position.clone().normalize(); this.cl = ['l', 'r'].map(s => { const c = this.b[s + 'c'], a = this.b[s + 'a'], f = this.b[s + 'f'], l = a.position.clone().normalize(), La = l.clone().applyQuaternion(c.quaternion); La.addScaledVector(nk, -La.dot(nk)).normalize(); return { c, a, U: nk, l, La, Fw: nk.clone().cross(La), f: f.position.clone().normalize() }; });
    this.raw = ['lc', 'rc', 'la', 'ra', 'lf', 'rf'].map(k => ({ b: this.b[k], q: this.b[k].quaternion.clone() }));
    const geo = this.mesh.geometry; geo.computeBoundingBox(); const bb = geo.boundingBox;
    this.u = { uP: { value: new THREE.Color('#1f9d55') }, uS: { value: new THREE.Color('#fff') }, uK: { value: new THREE.Color('#1f9d55') }, uSkin: { value: new THREE.Color(1, 1, 1) }, uM: { value: T.m }, uD: { value: blank() }, uE: { value: blank() }, uB0: { value: bb.min.clone() }, uB1: { value: bb.max.clone().sub(bb.min) }, uRim: { value: 1 }, uLag: { value: new THREE.Vector3() }, uOnd: { value: 0 }, uTt: { value: 0 }, uBi: { value: new THREE.Vector3() }, uBd: { value: new THREE.Vector3() }, uMed: { value: .5 }, uAnc: { value: 1.75 } };
    const mat = new THREE.MeshStandardMaterial({ map: T.c, normalMap: T.n, roughness: .72, metalness: 0, normalScale: new THREE.Vector2(1.5, 1.5), envMapIntensity: .9 });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + TELA_V + 'uniform vec3 uB0,uB1; varying vec3 vBp; varying vec3 vBn;\n' + COR_V).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + COR_N).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + TELA_P).replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp=(position-uB0)/uB1; vBn=normal;\n' + COR_P);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uP,uS,uK,uSkin; uniform sampler2D uM,uD,uE; uniform float uRim; varying vec3 vBp; varying vec3 vBn; float gTela;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 mk=texture2D(uM,vMapUv).rgb; gTela=clamp(mk.r+mk.g+mk.b,0.,1.);
          vec3 tela=(uP*mk.r+uS*mk.g+uK*mk.b)/max(mk.r+mk.g+mk.b,.001); float lum=diffuseColor.r/.578;
          vec3 kit=tela*lum;
          if(vBn.z<-.15){ vec2 d=vec2(1.-(vBp.x-.385)/.23,(vBp.y-.548)/.265); if(d.x>0.&&d.x<1.&&d.y>0.&&d.y<1.){ vec4 q=texture2D(uD,d); kit=mix(kit,q.rgb*lum,q.a*mk.r);} }
          else if(vBn.z>.15){ vec2 e=vec2((vBp.x-.535)/.052,(vBp.y-.725)/.058); if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){ vec4 q=texture2D(uE,e); kit=mix(kit,q.rgb,q.a*mk.r);} }
          diffuseColor.rgb=mix(diffuseColor.rgb*uSkin,kit,gTela);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.52,.8,gTela);')
        .replace('#include <opaque_fragment>', `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=vec3(.55,.68,.9)*fr*.22*uRim;\n#include <opaque_fragment>`);
    };
    const dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dep.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + TELA_V + 'uniform vec3 uB0,uB1;\n' + COR_V).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + COR_P).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + TELA_P.replace('mat3(skinMatrix)', 'mat3(boneMatX)')); }; this.mesh.customDepthMaterial = dep;
    this.mesh.material = mat; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    const box = new THREE.Box3().setFromObject(this.obj, true), h = box.max.y - box.min.y; this.k = alto / h; this.obj.scale.setScalar(this.k); this.alto = alto;
    this.mix = new THREE.AnimationMixer(this.obj); this.act = {}; this.clip = {};
    for (const c of gltf.animations) { this.clip[c.name] = c; }
  }
  ayuda() { for (const h of this.ay) { const q = h.c.quaternion; if (h.k === 'half') { h.o.quaternion.copy(h.r).slerp(q, .5); continue; }
    _d.copy(q).multiply(h.ri); if (_d.w < 0) _d.set(-_d.x, -_d.y, -_d.z, -_d.w); const p = _d.x * h.a.x + _d.y * h.a.y + _d.z * h.a.z; _t.set(h.a.x * p, h.a.y * p, h.a.z * p, _d.w); if (_t.lengthSq() < 1e-9) _t.identity(); else _t.normalize();
    if (h.k === 'swing') h.o.quaternion.copy(_d).multiply(_t.invert()).multiply(h.r); else h.o.quaternion.identity().slerp(_t, h.f); } }
  paso(dt) { // la animación manda; encima van las correcciones (por eso antes se devuelve cada hueso a como lo dejó la animación)
    for (const x of this.raw) x.b.quaternion.copy(x.q); this.mix.update(dt); for (const x of this.raw) x.q.copy(x.b.quaternion);
    const re = this.act.idle && this.act.idle.isRunning() ? this.act.idle.getEffectiveWeight() : 0; if (re > .01) for (const h of this.cl) { // en reposo, los brazos caen más pegados al cuerpo y con el codo algo suelto
      _v.copy(h.f).applyQuaternion(h.a.quaternion); _n.copy(h.U).negate().applyQuaternion(_d.copy(h.c.quaternion).invert()); _t.setFromUnitVectors(_v.normalize(), _n); _d.identity().slerp(_t, .34 * re); h.a.quaternion.premultiply(_d); }
    for (const h of this.cl) { _v.copy(h.f).applyQuaternion(h.a.quaternion).applyQuaternion(h.c.quaternion); const u = lim(_v.dot(h.U)), q0 = _d.copy(h.c.quaternion); _v.copy(h.l).applyQuaternion(q0); const c = u > 0 ? 10 * u + 18 * u * u : 14 * u, el = c + Math.max(-3, Math.min(6, .3 * (Math.asin(lim(_v.dot(h.U))) * GR - c))), az = 22 * Math.tanh(Math.asin(lim(_v.dot(h.Fw))) * GR / 22);
      _n.copy(h.U).multiplyScalar(Math.sin(el / GR)).addScaledVector(h.Fw, Math.sin(az / GR)); _n.addScaledVector(h.La, Math.sqrt(Math.max(0, 1 - _n.lengthSq()))); h.c.quaternion.premultiply(_t.setFromUnitVectors(_v, _n)); h.a.quaternion.premultiply(_t.copy(h.c.quaternion).invert().multiply(q0)); }
    this.cl.forEach((h, i) => { _v.copy(h.f).applyQuaternion(h.a.quaternion).applyQuaternion(h.c.quaternion); const u = lim(_v.dot(h.U)); (i ? this.u.uBd : this.u.uBi).value.set(Math.max(0, u), Math.max(0, -u), _v.dot(h.Fw) * (i ? 1 : -1)); });
    this.ayuda(); this.tela(dt);
  }
  // la tela va con retraso respecto al cuerpo (muelle) y ondea según la velocidad
  tela(dt) {
    this.b.hips.updateWorldMatrix(true, false); const p = _v.setFromMatrixPosition(this.b.hips.matrixWorld), T = this.te || (this.te = { p: p.clone(), v: new THREE.Vector3(), x: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }); if (dt <= 0 || p.distanceTo(T.p) > 1.2) { T.p.copy(p); T.v.set(0, 0, 0); T.x.set(0, 0, 0); T.w.set(0, 0, 0); this.u.uLag.value.set(0, 0, 0); this.u.uOnd.value = 0; return; }
    const h = Math.min(dt, .05); _n.copy(p).sub(T.p).divideScalar(h); T.p.copy(p); const ax = _n.clone().sub(T.v).divideScalar(h).clampLength(0, 60); T.v.copy(_n); T.t += h * (1 + Math.min(6, _n.length()));
    for (let i = 0; i < 3; i++) { const g = h / 3; T.w.addScaledVector(ax, -.42 * g).addScaledVector(T.x, -260 * g).multiplyScalar(1 - 13 * g); T.x.addScaledVector(T.w, g); } T.x.clampLength(0, .045);
    this.u.uLag.value.copy(T.x); this.u.uOnd.value += (Math.min(1, _n.length() / 5) - this.u.uOnd.value) * Math.min(1, h * 8); this.u.uTt.value = T.t;
  }
  // quita el avance horizontal de la cadera (carrera) para mover nosotros al jugador
  enSitio(n) { const c = this.clip[n]; for (const t of c.tracks) if (t.name.endsWith('.position')) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; } }
  play(n, { fade = .15, loop = true, speed = 1, at = 0 } = {}) {
    const a = this.act[n] || (this.act[n] = this.mix.clipAction(this.clip[n])); if (this.cur === a && loop) return a;
    a.reset(); a.time = at; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur && this.cur !== a) { if (fade > 0) this.cur.crossFadeTo(a, fade, false); else this.cur.stop(); } this.cur = a; this.curN = n; return a;
  }
  solo(n, t) { this.mix.stopAllAction(); this.cur = null; const a = this.play(n, { fade: 0, loop: false }); a.time = t; a.timeScale = 1; this.paso(0); this.root.updateMatrixWorld(true); }
  pos(b, v = new THREE.Vector3()) { return this.b[b].getWorldPosition(v); }
  // recorre una animación y apunta por dónde pasan manos, pies y cadera (coordenadas del jugador, ya a tamaño real)
  medir(n, paso = 1 / 60) {
    const R = [], d = this.clip[n].duration; this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.mir.scale.set(1, 1, 1);
    for (let t = 0; t <= d + 1e-6; t += paso) { this.solo(n, Math.min(t, d - 1e-4)); const lh = this.pos('lh').clone(), rh = this.pos('rh').clone(); R.push({ t, lh, rh, m: lh.clone().add(rh).multiplyScalar(.5), hip: this.pos('hips').clone(), foot: this.pos('rtoe').clone(), lfoot: this.pos('lfoot').clone(), head: this.pos('head').clone() }); }
    this.mix.stopAllAction(); this.cur = null; return R;
  }
  colores({ p, s, k, skin }) { this.u.uP.value.set(p); this.u.uS.value.set(s); this.u.uK.value.set(k || p); if (skin) this.u.uSkin.value.set(skin); }
  dorsal(cv) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const o = this.u.uD.value; this.u.uD.value = t; if (o) o.dispose(); }
  escudo(t) { this.u.uE.value = t || blank(); }
}
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Quaternion(), _t = new THREE.Quaternion();
function blank() { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; }
