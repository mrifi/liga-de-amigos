// Jugadores 3D de la tanda de penaltis (lanzador y portero): malla con huesos, equipación teñida con los colores del club y dorsal en la espalda.
// Modelos hechos con Meshy (27 dic 2026): caras inventadas, sin marcas. Las telas van en gris y una máscara (R camiseta, G pantalón y vivos, B medias) dice qué se tiñe.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BN = { hips: 'Hips', head: 'Head', spine: 'Spine2', la: 'LeftArm', lf: 'LeftForeArm', lh: 'LeftHand', ra: 'RightArm', rf: 'RightForeArm', rh: 'RightHand', rfoot: 'RightFoot', rtoe: 'RightToeBase', lfoot: 'LeftFoot' };
const tl = new THREE.TextureLoader();
const tex = (u, srgb) => new Promise((ok, ko) => tl.load(u, t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ko));

export async function cargar(nombre, alto, V) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const q = V ? '?v=' + V : '', [g, c, m, n] = await Promise.all([L.loadAsync(nombre + '.glb' + q), tex(nombre + '_c.webp' + q, true), tex(nombre + '_m.webp' + q), tex(nombre + '_n.webp' + q)]);
  return new Jugador(g, { c, m, n }, alto);
}
export class Jugador {
  constructor(gltf, T, alto) {
    this.root = new THREE.Group(); this.mir = new THREE.Group(); this.root.add(this.mir); this.obj = gltf.scene; this.mir.add(this.obj);
    this.b = {}; this.obj.traverse(o => { if (o.isSkinnedMesh) this.mesh = o; for (const k in BN) if (o.name.endsWith(BN[k]) && o.isBone) this.b[k] = o; });
    const geo = this.mesh.geometry; geo.computeBoundingBox(); const bb = geo.boundingBox;
    this.u = { uP: { value: new THREE.Color('#1f9d55') }, uS: { value: new THREE.Color('#fff') }, uK: { value: new THREE.Color('#1f9d55') }, uSkin: { value: new THREE.Color(1, 1, 1) }, uM: { value: T.m }, uD: { value: blank() }, uE: { value: blank() }, uB0: { value: bb.min.clone() }, uB1: { value: bb.max.clone().sub(bb.min) }, uRim: { value: 1 } };
    const mat = new THREE.MeshStandardMaterial({ map: T.c, normalMap: T.n, roughness: .72, metalness: 0, normalScale: new THREE.Vector2(1.1, 1.1), envMapIntensity: .9 });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uB0,uB1; varying vec3 vBp; varying vec3 vBn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp=(position-uB0)/uB1; vBn=normal;');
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
    this.mesh.material = mat; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    const box = new THREE.Box3().setFromObject(this.obj, true), h = box.max.y - box.min.y; this.k = alto / h; this.obj.scale.setScalar(this.k); this.alto = alto;
    this.mix = new THREE.AnimationMixer(this.obj); this.act = {}; this.clip = {};
    for (const c of gltf.animations) { this.clip[c.name] = c; }
  }
  // quita el avance horizontal de la cadera (carrera) para mover nosotros al jugador
  enSitio(n) { const c = this.clip[n]; for (const t of c.tracks) if (t.name.endsWith('.position')) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; } }
  play(n, { fade = .15, loop = true, speed = 1, at = 0 } = {}) {
    const a = this.act[n] || (this.act[n] = this.mix.clipAction(this.clip[n])); if (this.cur === a && loop) return a;
    a.reset(); a.time = at; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur && this.cur !== a) { if (fade > 0) this.cur.crossFadeTo(a, fade, false); else this.cur.stop(); } this.cur = a; this.curN = n; return a;
  }
  solo(n, t) { this.mix.stopAllAction(); this.cur = null; const a = this.play(n, { fade: 0, loop: false }); a.time = t; a.timeScale = 1; this.mix.update(0); this.root.updateMatrixWorld(true); }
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
function blank() { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; }
