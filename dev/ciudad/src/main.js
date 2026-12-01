import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const $ = s => document.querySelector(s);
const EMBED = /[?&]embed\b/.test(location.search), CITY = /[?&]city\b/.test(location.search), PKM = /[?&]pk\b/.test(location.search);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CTX = { team: null, rival: null, last: null, news: [], trophies: [] };
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const TOUCH = matchMedia('(pointer:coarse)').matches;
const pick = a => a[(Math.random() * a.length) | 0];
function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

/* estado general de la demo */
const ST = { md: true, visit: false, level: 1, won: new Set(), tokens: 20, owned: new Set(['negro', 'local', 'corto']), sound: true, best: {},
  av: { kit: 'negro', hair: 'corto', hairCol: '#2b1a10', cap: false, scarf: false } };

/* ---------- renderer, escena, cámara ---------- */
const cv = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: (devicePixelRatio || 1) < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.6 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const FOG = new THREE.Fog('#2b3152', 80, 230);
scene.fog = FOG;
const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 800);
let BASE_FOV = 50;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  BASE_FOV = w < h ? 62 : 50; camera.fov = BASE_FOV;
  camera.updateProjectionMatrix();
  if (mode === 'pens') placeShotCam();
  rotCheck(false);
}

const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color('#071027') }, mid: { value: new THREE.Color('#283567') }, hor: { value: new THREE.Color('#e7895b') } },
  vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform vec3 top,mid,hor;varying vec3 vP;void main(){float h=vP.y;vec3 c=h>.1?mix(mid,top,smoothstep(.1,.65,h)):mix(hor,mid,smoothstep(-.03,.1,h));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'
}));
scene.add(sky);
{
  const n = 420, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, y = rnd(.18, 1), r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 480, y * 480, Math.sin(a) * r * 480], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .8 })));
}
scene.add(new THREE.HemisphereLight('#9fb1ff', '#24331f', 1.15));
const sun = new THREE.DirectionalLight('#ffc48e', 1.55);
sun.castShadow = true;
sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const SUN_OFF = new THREE.Vector3(-45, 55, 30);
const aimSun = (x, z) => { sun.target.position.set(x, 0, z); sun.position.copy(sun.target.position).add(SUN_OFF); };

/* ---------- bloques fusionados + cambio de colores para la ciudad del amigo ---------- */
const PAL = { uVisit: { value: 0 }, uG1: { value: new THREE.Color('#1f8a4c') }, uG2: { value: new THREE.Color('#23a057') }, uR1: { value: new THREE.Color('#b8282f') }, uR2: { value: new THREE.Color('#d93b3b') } };
function palettize(mat) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, PAL);
    sh.vertexShader = 'uniform float uVisit;uniform vec3 uG1,uG2,uR1,uR2;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nif(uVisit>.5){if(distance(vColor.rgb,uG1)<.03)vColor.rgb=uR1;else if(distance(vColor.rgb,uG2)<.03)vColor.rgb=uR2;}\n#endif');
  };
  return mat;
}
const SOLID_MAT = palettize(new THREE.MeshLambertMaterial({ vertexColors: true }));
const GLOW_MAT = palettize(new THREE.MeshBasicMaterial({ vertexColors: true }));
const FLOOD_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
const G = { solid: [], glow: [] };
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3();
const _XAX = new THREE.Vector3(1, 0, 0), ONE = new THREE.Vector3(1, 1, 1), ZAX = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);
function colorize(g, col) { _c.set(col); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
function boxM(w, h, d, M, col, glow) { const g = new THREE.BoxGeometry(w, h, d); g.deleteAttribute('uv'); g.applyMatrix4(M); colorize(g, col); (glow ? G.glow : G.solid).push(g); }
function box(w, h, d, x, y, z, col, o = {}) { _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')); _p.set(x, y, z); _m.compose(_p, _q, ONE); boxM(w, h, d, _m, col, o.glow); }
const blk = (w, h, d, x, y0, z, col, o) => box(w, h, d, x, y0 + h / 2, z, col, o);
function flush(target = scene, o = {}) {
  if (G.solid.length) { const m = new THREE.Mesh(mergeGeometries(G.solid), SOLID_MAT); m.castShadow = o.shadow !== false; m.receiveShadow = true; target.add(m); G.solid.forEach(g => g.dispose()); }
  if (G.glow.length) { const m = new THREE.Mesh(mergeGeometries(G.glow), o.glowMat || GLOW_MAT); target.add(m); G.glow.forEach(g => g.dispose()); }
  G.solid = []; G.glow = [];
}
const group = (vis = true) => { const g = new THREE.Group(); g.visible = vis; scene.add(g); return g; };

/* colisiones */
const AABB = [];
const solid = (x0, x1, z0, z1, h = 40) => AABB.push([x0, x1, z0, z1, h]);
const BOUND = [-92, 92, -104, 72];
function blocked(x, z, r = .45) {
  if (x < BOUND[0] + 2 || x > BOUND[1] - 2 || z < BOUND[2] + 2 || z > BOUND[3] - 2) return true;
  for (const b of AABB) if (x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r) return true;
  return false;
}

/* carteles */
const DISP = '"Big Shoulders Display","Arial Narrow",sans-serif';
function signTex(text, o = {}) {
  const w = o.w || 512, h = o.h || 128, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); }
  let size = o.size || Math.round(h * .62);
  x.font = `900 ${size}px ${DISP}`;
  while (x.measureText(text).width > w - 36 && size > 12) { size -= 2; x.font = `900 ${size}px ${DISP}`; }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.fg || '#ffb21c';
  x.shadowColor = o.fg || '#ffb21c'; x.shadowBlur = o.blur ?? 14;
  x.fillText(text, w / 2, o.sub ? h * .4 : h / 2 + 2);
  if (o.sub) { x.shadowBlur = 0; x.font = `600 ${Math.round(h * .17)}px Barlow,sans-serif`; x.fillStyle = '#e8ece4'; x.fillText(o.sub, w / 2, h * .8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function sign(text, x, y, z, ry, W, H, o = {}, parent = scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: signTex(text, { w: 512, h: Math.round(512 * H / W), ...o }), transparent: !o.bg, depthWrite: !!o.bg }));
  m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
}
function canvasPlane(W, H, cw, ch, parent = scene) {
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t }));
  parent.add(m); return { m, c, x: c.getContext('2d'), t };
}
const RAD = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const POOLS = [], FLOOD_HALOS = [];
function halo(x, y, z, s, col = '#ffe7b0', op = .9, parent = scene) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: RAD, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.position.set(x, y, z); sp.scale.set(s, s, 1); parent.add(sp); return sp;
}

/* ---------- muñecos de bloques ---------- */
const PARTS = [
  ['legL', [.27, .78, .3], [-.15, .8, 0], [0, -.39, 0], 'pants', 'legL'],
  ['legR', [.27, .78, .3], [.15, .8, 0], [0, -.39, 0], 'pants', 'legR'],
  ['shoeL', [.29, .14, .4], [-.15, .8, 0], [0, -.74, .05], 'shoe', 'legL'],
  ['shoeR', [.29, .14, .4], [.15, .8, 0], [0, -.74, .05], 'shoe', 'legR'],
  ['torso', [.68, .8, .38], [0, 1.2, 0], [0, 0, 0], 'shirt', null],
  ['stripe', [.7, .16, .4], [0, 1.2, 0], [0, .08, 0], 'stripe', null, 'stripe'],
  ['armL', [.21, .7, .25], [-.45, 1.56, 0], [0, -.32, 0], 'sleeve', 'armL'],
  ['armR', [.21, .7, .25], [.45, 1.56, 0], [0, -.32, 0], 'sleeve', 'armR'],
  ['handL', [.2, .17, .23], [-.45, 1.56, 0], [0, -.74, 0], 'skin', 'armL'],
  ['handR', [.2, .17, .23], [.45, 1.56, 0], [0, -.74, 0], 'skin', 'armR'],
  ['head', [.52, .52, .5], [0, 1.6, 0], [0, .3, 0], 'skin', 'head'],
  ['hair', [.56, .17, .54], [0, 1.6, 0], [0, .62, -.01], 'hair', 'head', '!bald'],
  ['hairB', [.56, .34, .14], [0, 1.6, 0], [0, .42, -.22], 'hair', 'head', '!bald'],
  ['hairT', [.2, .26, .46], [0, 1.6, 0], [0, .8, -.02], 'hair', 'head', 'crest'],
  ['hairL', [.58, .64, .16], [0, 1.6, 0], [0, .2, -.24], 'hair', 'head', 'long'],
  ['eyeWL', [.14, .13, .03], [0, 1.6, 0], [-.11, .35, .255], 'eyew', 'head'],
  ['eyeWR', [.14, .13, .03], [0, 1.6, 0], [.11, .35, .255], 'eyew', 'head'],
  ['pupL', [.065, .09, .03], [0, 1.6, 0], [-.095, .345, .27], 'eye', 'head'],
  ['pupR', [.065, .09, .03], [0, 1.6, 0], [.125, .345, .27], 'eye', 'head'],
  ['browL', [.15, .04, .03], [0, 1.6, 0], [-.11, .45, .26], 'brow', 'head'],
  ['browR', [.15, .04, .03], [0, 1.6, 0], [.11, .45, .26], 'brow', 'head'],
  ['nose', [.08, .11, .07], [0, 1.6, 0], [0, .26, .275], 'nose', 'head'],
  ['mouth', [.17, .04, .03], [0, 1.6, 0], [0, .15, .255], 'mouth', 'head'],
  ['cap', [.6, .17, .58], [0, 1.6, 0], [0, .65, 0], 'cap', 'head', 'cap'],
  ['capV', [.52, .06, .26], [0, 1.6, 0], [0, .59, .36], 'cap', 'head', 'cap'],
  ['scarf', [.74, .18, .44], [0, 1.2, 0], [0, .33, 0], 'scarf', null, 'scarf'],
  ['scarfE', [.16, .44, .07], [0, 1.2, 0], [.15, .06, .22], 'scarf2', null, 'scarf']
];
const FALLBACK = { sleeve: 'shirt', stripe: 'shirt', scarf2: 'scarf', brow: 'hair' };
const FACE_DEF = { eyew: '#f4f6f3', mouth: '#6b2a2a' }, FACE_SMALL = new Set(['eyeWL', 'eyeWR', 'pupL', 'pupR', 'browL', 'browR', 'nose', 'mouth']);
const _shade = new THREE.Color();
function partCol(c, key) {
  if (c[key]) return c[key]; if (FACE_DEF[key]) return FACE_DEF[key];
  if (key === 'nose') { _shade.set(c.skin || '#e0ac69'); _shade.multiplyScalar(.86); return '#' + _shade.getHexString(); }
  return c[FALLBACK[key]] || '#ff00ff';
}
const PMAT = new THREE.MeshLambertMaterial();
const _L = new THREE.Matrix4(), _R = new THREE.Matrix4(), _T = new THREE.Matrix4(), _B = new THREE.Matrix4(), _O = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function partAngle(P, s, sw) {
  switch (P[5]) {
    case 'legL': return s.seat ? -1.45 : sw;
    case 'legR': return s.seat ? -1.45 : (s.kick ? -s.kick : -sw);
    case 'armL': return lerp(-sw * .9, -2.85, s.up);
    case 'armR': return lerp(sw * .9, -2.85, s.upR ?? s.up);
    case 'head': return s.head || 0;
  }
  return 0;
}
function partShown(P, s) { const o = P[6]; if (!o) return true; const opt = s.opt || {}; return o[0] === '!' ? !opt[o.slice(1)] : !!opt[o]; }
function partMatrix(P, s, base, out) {
  const a = partAngle(P, s, Math.sin(s.ph) * s.amp);
  _L.makeTranslation(P[2][0], P[2][1], P[2][2]);
  if (a) { _R.makeRotationX(a); _L.multiply(_R); }
  _T.makeTranslation(P[3][0], P[3][1], P[3][2]); _L.multiply(_T);
  return out.multiplyMatrices(base, _L);
}
function baseMatrix(s, out) {
  _q.setFromAxisAngle(UP, s.ry);
  if (s.roll) { _q2.setFromAxisAngle(ZAX, s.roll); _q.multiply(_q2); }
  if (s.lean) { _q2.setFromAxisAngle(_XAX, s.lean); _q.multiply(_q2); }
  _p.set(s.x, s.y - (s.seat ? .38 : 0), s.z); return out.compose(_p, _q, ONE);
}
class People {
  constructor(n) {
    this.n = n;
    this.meshes = PARTS.map(p => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(...p[1]), PMAT, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = !FACE_SMALL.has(p[0]); m.frustumCulled = false; scene.add(m); return m; });
    this.st = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, ry: 0, roll: 0, ph: 0, amp: 0, seat: 0, up: 0, vis: false, head: 0, kick: 0, opt: {} }));
  }
  colors(i, c) { PARTS.forEach((p, k) => { const key = p[4]; _c.set(partCol(c, key)); this.meshes[k].setColorAt(i, _c); }); this.meshes.forEach(m => { m.instanceColor.needsUpdate = true; }); }
  set visible(v) { this.meshes.forEach(m => { m.visible = v; }); }
  update() {
    for (let i = 0; i < this.n; i++) {
      const s = this.st[i];
      if (!s.vis) { this.meshes.forEach(m => m.setMatrixAt(i, ZERO)); continue; }
      baseMatrix(s, _B);
      for (let k = 0; k < PARTS.length; k++) {
        if (!partShown(PARTS[k], s)) { this.meshes[k].setMatrixAt(i, ZERO); continue; }
        this.meshes[k].setMatrixAt(i, partMatrix(PARTS[k], s, _B, _O));
      }
    }
    this.meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
  }
}
/* estatua: el mismo muñeco fundido en bronce dentro de la geometría estática */
function statueInto(s, col) {
  const base = baseMatrix(s, new THREE.Matrix4());
  for (const P of PARTS) if (partShown(P, s)) boxM(P[1][0], P[1][1], P[1][2], partMatrix(P, s, base, new THREE.Matrix4()), col);
}
function nameTag(text, col = '#ffb21c') {
  const c = document.createElement('canvas'); c.width = 360; c.height = 72; const x = c.getContext('2d');
  x.font = '700 30px Barlow,sans-serif'; const w = Math.min(350, x.measureText(text).width + 34);
  x.fillStyle = 'rgba(6,16,11,.82)'; x.beginPath(); x.roundRect((360 - w) / 2, 10, w, 50, 25); x.fill();
  x.fillStyle = col; x.fillRect((360 - w) / 2 + 16, 31, 8, 8);
  x.fillStyle = '#f2f5ee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 186, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.center.set(.5, 0); s.scale.set(3.2, .65, 1); s.renderOrder = 10; scene.add(s); return s;
}
function setTag(s, text, col) { const n = nameTag(text, col); s.material.map.dispose(); s.material.map = n.material.map; s.material.needsUpdate = true; scene.remove(n); }

/* ---------- trofeos ---------- */
function makeTrophy(kind) {
  const g = new THREE.Group();
  const gold = '#ffb21c', gold2 = '#ffd36b', sil = '#cfd6de', sil2 = '#f1f4f7', dark = '#1a1f24';
  if (kind === 'liga') {
    blk(1.3, .35, 1.3, 0, 0, 0, dark); blk(.9, .25, .9, 0, .35, 0, gold); blk(.4, .8, .4, 0, .6, 0, gold2);
    [[.9, .35], [1.25, .35], [1.5, .4], [1.6, .3]].reduce((y, [w, h], i) => { blk(w, h, w, 0, y, 0, i > 2 ? gold2 : gold); return y + h; }, 1.4);
    for (const s of [-1, 1]) { blk(.22, .85, .22, s * .98, 1.85, 0, gold); blk(.45, .2, .22, s * .8, 2.55, 0, gold); }
  } else if (kind === 'copa') {
    blk(1.2, .5, 1.2, 0, 0, 0, '#3a2a1c'); blk(1.22, .12, 1.22, 0, .25, 0, '#d93b3b'); blk(1.22, .1, 1.22, 0, .38, 0, '#ffb21c');
    blk(.35, 1, .35, 0, .5, 0, sil); blk(.7, .2, .7, 0, 1.5, 0, sil2);
    [[.9, .4], [1.15, .5], [1.25, .5], [1.1, .3]].reduce((y, [w, h], i) => { blk(w, h, w, 0, y, 0, i & 1 ? sil2 : sil); return y + h; }, 1.7);
    blk(.5, .25, .5, 0, 3.4, 0, sil2); blk(.18, .25, .18, 0, 3.65, 0, sil);
    for (const s of [-1, 1]) { blk(.2, 1.1, .2, s * 1.05, 1.9, 0, sil); blk(.5, .2, .2, s * .85, 2.95, 0, sil); blk(.5, .2, .2, s * .85, 1.8, 0, sil); }
  } else {
    blk(1.4, .5, 1.4, 0, 0, 0, dark); blk(.45, .8, .45, 0, .5, 0, sil);
    [[.8, .3], [1.15, .4], [1.35, .5], [1.3, .4], [1.05, .3], [.9, .25]].reduce((y, [w, h], i) => { blk(w, h, w, 0, y, 0, i & 1 ? sil2 : sil); return y + h; }, 1.3);
    for (const s of [-1, 1]) { blk(.22, 1.6, .2, s * 1.55, 1.6, 0, sil2); blk(.85, .2, .2, s * 1.13, 3.1, 0, sil2); blk(.85, .2, .2, s * 1.13, 1.5, 0, sil2); }
  }
  flush(g);
  return g;
}

/* ---------- el mundo ---------- */
const COL = {
  grass: '#2c5b31', stone: '#bfb8aa', stone2: '#b0a898', path: '#a39c8e', wall: '#e3ddd1', wall2: '#cfc8ba', slate: '#1c2723', dark: '#121a16',
  green: '#1f8a4c', green2: '#23a057', white: '#f2f5ee', amber: '#ffb21c', concrete: '#646c76', concrete2: '#575e67', wood: '#6b4a32', trunk: '#5b3c26',
  leaf: ['#2f7a3c', '#3a8c45', '#276a33', '#43974c'], win: '#ffd98a'
};
const PATHS = [[-3, 3, -33, -13], [-17, -3, -28, -24], [3, 17, -28, -24], [13, 41, -3, 3], [37, 41, -21, 27], [-41, -13, -3, 3], [-41, -37, -3, 30], [-3, 3, 13, 38]];
const Z = -62;

function ground() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = COL.grass; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { x.fillStyle = ['#2a5630', '#30623a', '#28512d', '#336a3b'][i % 4]; const s = rnd(2, 6); x.fillRect(rnd(0, 256), rnd(0, 256), s, s); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36, 36); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  const g = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshLambertMaterial({ map: t }));
  g.rotation.x = -Math.PI / 2; g.position.set(0, 0, -16); g.receiveShadow = true; scene.add(g);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshLambertMaterial({ color: '#1d3b22' }));
  far.rotation.x = -Math.PI / 2; far.position.y = -.05; scene.add(far);
}
function plaza() {
  for (let i = -6; i < 7; i++) for (let j = -6; j < 7; j++) blk(2, .08, 2, i * 2, 0, j * 2, (i + j) & 1 ? COL.stone : COL.stone2);
  for (const [x0, x1, z0, z1] of PATHS) { blk(x1 - x0, .06, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, COL.path); blk(x1 - x0 + .4, .04, z1 - z0 + .4, (x0 + x1) / 2, 0, (z0 + z1) / 2, '#7d776b'); }
  blk(52, .05, 6, -66, 0, -44, '#2d3136'); for (let x = -90; x < -42; x += 4) blk(2, .02, .2, x, .05, -44, '#e8e2c8');
  blk(10, .7, .6, 0, 0, -4.7, COL.wall2); blk(10, .7, .6, 0, 0, 4.7, COL.wall2); blk(.6, .7, 9.4, -4.7, 0, 0, COL.wall2); blk(.6, .7, 9.4, 4.7, 0, 0, COL.wall2);
  blk(8.8, .45, 8.8, 0, 0, 0, '#2f6f9e'); blk(2.6, 2.6, 2.6, 0, 0, 0, COL.slate); blk(3, .3, 3, 0, 2.6, 0, COL.dark);
  const gold = '#ffb21c', gold2 = '#ffd36b';
  blk(1.4, .35, 1.4, 0, 2.9, 0, gold); blk(.45, .9, .45, 0, 3.25, 0, gold2);
  [[1, .35], [1.35, .35], [1.6, .4], [1.7, .3]].reduce((y, [w, h]) => { blk(w, h, w, 0, y, 0, y > 4.6 ? gold2 : gold); return y + h; }, 4.15);
  blk(.25, .9, .25, -1.05, 4.6, 0, gold); blk(.25, .9, .25, 1.05, 4.6, 0, gold); blk(.5, .22, .25, -.85, 5.4, 0, gold); blk(.5, .22, .25, .85, 5.4, 0, gold);
  halo(0, 5, 0, 7, '#ffcb6b', .55); solid(-5, 5, -5, 5, 6);
  for (const [x, z, ry] of [[-8.5, -11.5, 0], [8.5, -11.5, 0], [-8.5, 11.5, 0], [8.5, 11.5, 0], [-11.5, -6.5, Math.PI / 2], [11.5, 6.5, Math.PI / 2]]) {
    box(2.6, .14, .7, x, .55, z, COL.wood, { ry }); box(2.6, .6, .12, x - Math.sin(ry) * .32, .9, z - Math.cos(ry) * .32, COL.wood, { ry });
    box(.14, .5, .6, x - Math.cos(ry) * 1.1, .25, z + Math.sin(ry) * 1.1, COL.dark, { ry }); box(.14, .5, .6, x + Math.cos(ry) * 1.1, .25, z - Math.sin(ry) * 1.1, COL.dark, { ry });
  }
  for (const [x, z, up, num] of [[-11.6, -11.6, 1, '10'], [11.6, -11.6, .45, '7'], [-11.6, 11.6, 0, '4']]) {
    blk(2, 1.6, 2, x, 0, z, '#3a3f45'); blk(2.2, .2, 2.2, x, 1.6, z, '#2a2e33');
    const ry = Math.atan2(-x, -z);
    statueInto({ x, y: 1.8, z, ry, roll: 0, ph: 0, amp: 0, seat: 0, up, upR: up ? up : .6, head: up ? -.25 : 0, kick: 0, opt: { crest: num === '7' } }, '#b5873c');
    sign(`LEYENDA · ${num}`, x + Math.sin(ry) * 1.12, 1, z + Math.cos(ry) * 1.12, ry, 1.8, .45, { bg: '#121a16', fg: '#ffb21c' });
    halo(x, 3, z, 5, '#ffcb6b', .35); solid(x - 1, x + 1, z - 1, z + 1, 3);
  }
}
function lamp(x, z) { blk(.22, 4.2, .22, x, 0, z, COL.dark); blk(.7, .2, .7, x, 4.2, z, COL.dark); blk(.5, .28, .5, x, 3.95, z, '#ffe2a3', { glow: true }); POOLS.push([x, z, 9]); solid(x - .2, x + .2, z - .2, z + .2); }
function lamps() {
  for (const z of [-15, -23, -31]) { lamp(-3.9, z); lamp(3.9, z); }
  for (const x of [17, 27, 35]) { lamp(x, -3.9); lamp(x, 3.9); }
  for (const x of [-17, -27, -35]) { lamp(x, -3.9); lamp(x, 3.9); }
  for (const z of [18, 27, 35]) { lamp(-3.9, z); lamp(3.9, z); }
  for (const z of [-12, 10, 19]) { lamp(36, z); lamp(-36, z); }
  for (const [x, z] of [[-13.5, -13.5], [13.5, -13.5], [-13.5, 13.5], [13.5, 13.5]]) lamp(x, z);
}
function windowsRow(x0, x1, y, z, face, col = COL.win, step = 2.2, w = 1.2, h = 1.1, lit = .8) {
  for (let x = x0; x <= x1 + .01; x += step) { const on = Math.random() < lit; if (face === 'z') box(w, h, .1, x, y, z, on ? col : '#2a3340', { glow: on }); else box(.1, h, w, z, y, x, on ? col : '#2a3340', { glow: on }); }
}

/* estadio y sus mejoras */
const SEATS = [];
let floodG, lvl2G, lvl3G, decoG, busG, celG, showG;
function goal(x, z, s, w, h, lines = true) {
  const back = x + s * 1.6;
  for (const zz of [-w / 2, w / 2]) { blk(.14, h, .14, x, 0, z + zz, COL.white); blk(.1, .1, 1.6, x + s * .8, h - .05, z + zz, '#d8dbd4'); blk(.1, h, .1, back, 0, z + zz, '#cfd2cb'); }
  blk(.14, .14, w + .14, x, h, z, COL.white);
  if (!lines) return;
  for (let i = 0; i <= 8; i++) blk(.05, h, .05, back, 0, z - w / 2 + i * w / 8, '#d6d9d2');
  for (let j = 1; j < 4; j++) blk(.05, .05, w, back, j * h / 4, z, '#d6d9d2');
}
/* red de verdad para las porterías del estadio: malla con fondo, laterales y techo que se hincha con cada gol */
const NETMAT = new THREE.MeshBasicMaterial({ color: '#eef1ea', wireframe: true, transparent: true, opacity: .5, depthWrite: false });
const NETS = [];
function goalNet(x, z, s, w, h, d = 1.6) {
  const mk = (geo, px, py, pz, rx, ry) => { const m = new THREE.Mesh(geo, NETMAT); m.position.set(px, py, pz); m.rotation.set(rx, ry, 0); scene.add(m); return m; };
  const back = mk(new THREE.PlaneGeometry(w, h, 22, 9), x + s * d, h / 2, z, 0, Math.PI / 2);
  mk(new THREE.PlaneGeometry(d, w, 6, 22), x + s * d / 2, h, z, -Math.PI / 2, 0);
  for (const sz of [-1, 1]) mk(new THREE.PlaneGeometry(d, h, 6, 9), x + s * d / 2, h / 2, z + sz * w / 2, 0, 0);
  const pos = back.geometry.attributes.position; NETS.push({ x, z, s, w, h, back, base: Float32Array.from(pos.array), hit: null });
}
function netHit(bx, by, bz) {
  const n = NETS.slice().sort((a, b) => Math.abs(a.x - bx) - Math.abs(b.x - bx))[0]; if (!n) return;
  n.hit = { t0: performance.now(), u: bz - n.z, v: by };
}
function tickNets() {
  const now = performance.now();
  for (const n of NETS) {
    if (!n.hit) continue; const k = (now - n.hit.t0) / 1000, pos = n.back.geometry.attributes.position, A = pos.array;
    if (k > 1.6) { A.set(n.base); pos.needsUpdate = true; n.hit = null; continue; }
    const amp = .75 * Math.exp(-k * 2.6) * (.55 + .45 * Math.cos(k * 9));
    for (let i = 0; i < A.length; i += 3) {
      // plano sin rotar: x = a lo ancho (-w/2..w/2), y = alto (-h/2..h/2); la normal local es z
      const du = -n.base[i] - n.hit.u, dv = n.base[i + 1] + n.h / 2 - n.hit.v, g = Math.exp(-(du * du + dv * dv) / .9);
      A[i + 2] = n.base[i + 2] + g * amp * n.s;
    }
    pos.needsUpdate = true;
  }
}
function seatBox(x, y0, z, side, ry, up, rows, r) {
  const ew = side === 'E' || side === 'W', lat = ew ? z - Z : x;
  blk(ew ? .5 : .72, .34, ew ? .72 : .5, x, y0, z, (Math.abs(lat) % 9 < 1 || r === rows - 1) ? COL.white : r & 1 ? COL.green : COL.green2);
  SEATS.push([x, y0 + .2, z, ry, side, up]);
}
function stadium() {
  blk(64, .1, 48, 0, 0, Z, '#1d4f2a');
  for (let i = 0; i < 10; i++) blk(4.6, .04, 30, -20.7 + i * 4.6, .1, Z, i & 1 ? '#2f8f45' : '#2a8240');
  const ln = (w, d, x, z, o) => blk(w, .03, d, x, .14, z, COL.white, o);
  ln(46, .14, 0, Z - 15); ln(46, .14, 0, Z + 15); ln(.14, 30, -23, Z); ln(.14, 30, 23, Z); ln(.14, 30, 0, Z);
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; ln(.9, .14, Math.cos(a) * 4.4, Z + Math.sin(a) * 4.4, { ry: -a + Math.PI / 2 }); }
  for (const s of [-1, 1]) {
    ln(.14, 17.6, s * 15.8, Z); ln(7.2, .14, s * 19.4, Z - 8.8); ln(7.2, .14, s * 19.4, Z + 8.8);
    ln(.14, 8, s * 20.6, Z); ln(2.4, .14, s * 21.8, Z - 4); ln(2.4, .14, s * 21.8, Z + 4);
    goal(s * 23, Z, s, 6.4, 2.3, false); goalNet(s * 23, Z, s, 6.4, 2.3);
  }
  const stand = (side, rows) => {
    for (let r = 0; r < rows; r++) {
      const y0 = .6 + r * .6;
      if (side === 'S' || side === 'N') {
        const z = side === 'S' ? Z + 20.5 + r : Z - 20.5 - r;
        blk(56, y0, 1, 0, 0, z, r & 1 ? COL.concrete : COL.concrete2);
        for (let x = -27; x <= 27; x += 1) { if (side === 'S' && ((r >= 4 && Math.abs(x) < 7) || (r < 5 && Math.abs(x + 9.5) < 2.4))) continue; seatBox(x, y0, z + (side === 'S' ? -.12 : .12), side, side === 'S' ? Math.PI : 0, false, rows, r); }
      } else {
        const x = side === 'E' ? 28.5 + r : -28.5 - r;
        blk(1, y0, 40, x, 0, Z, r & 1 ? COL.concrete : COL.concrete2);
        for (let z = Z - 19; z <= Z + 19; z += 1) seatBox(x + (side === 'E' ? .12 : -.12), y0, z, side, side === 'E' ? -Math.PI / 2 : Math.PI / 2, false, rows, r);
      }
    }
  };
  stand('S', 8); stand('N', 10); stand('E', 8); stand('W', 8);
  for (const sx of [-1, 1]) { blk(8.5, 5.4, 8.6, sx * 32.5, 0, Z + 24.4, COL.concrete2); blk(8.5, 6.6, 10.6, sx * 32.5, 0, Z - 25.4, COL.concrete2); }
  blk(75, 6.2, .8, 0, 0, Z + 28.8, COL.wall2); blk(75, 13, .8, 0, 0, Z - 30.8, COL.wall2);
  blk(.8, 7, 60, -37.1, 0, Z - 1, COL.wall2); blk(.8, 7, 60, 37.1, 0, Z - 1, COL.wall2);
  for (let x = -35; x <= 35; x += 5) blk(.9, 6.4, .5, x, 0, Z + 29.3, (x / 5) & 1 ? COL.green : COL.slate);
  blk(75, .22, .2, 0, 6, Z + 29.3, COL.amber, { glow: true });
  for (const sx of [-1, 1]) { blk(.2, .22, 60, sx * 37.6, 6.8, Z - 1, COL.amber, { glow: true }); for (let z = Z - 28; z <= Z + 26; z += 6) blk(.5, 7.1, .9, sx * 37.6, 0, z, COL.slate); }
  blk(8, 4.6, .5, 0, 0, Z + 29.3, COL.dark); blk(8.8, .5, 1.2, 0, 4.6, Z + 29.5, COL.amber);
  for (let x = -3.4; x <= 3.5; x += 1.13) blk(.12, 4.4, .12, x, 0, Z + 29.6, '#8a8f96');
  blk(76, .5, 11, 0, 12.6, Z - 25.6, COL.slate); blk(76, .3, .3, 0, 12.4, Z - 20.2, COL.amber, { glow: true });
  for (let x = -36; x <= 36; x += 12) blk(.6, 12.6, .6, x, 0, Z - 30.3, COL.slate);
  blk(4, 3.4, 5, -9.5, 0, Z + 22.6, COL.slate); blk(2.6, 2.5, .1, -9.5, 0, Z + 20.06, '#05070a'); blk(4.2, .25, .2, -9.5, 3.4, Z + 20.1, COL.amber, { glow: true }); blk(.2, 3.4, .2, -11.5, 0, Z + 20.1, COL.amber, { glow: true }); blk(.2, 3.4, .2, -7.5, 0, Z + 20.1, COL.amber, { glow: true });
  blk(14, 5.3, 4.2, 0, 0, Z + 26.1, COL.slate); blk(14, .3, 4.6, 0, 8.7, Z + 26.1, COL.dark);
  blk(14, 3.4, .3, 0, 5.3, Z + 28.05, COL.wood); blk(.3, 3.4, 4.2, -6.85, 5.3, Z + 26.1, COL.dark); blk(.3, 3.4, 4.2, 6.85, 5.3, Z + 26.1, COL.dark);
  blk(13.4, .12, 3.9, 0, 5.3, Z + 26.1, '#3b2a22');
  blk(13.6, .5, .25, 0, 5.3, Z + 24.1, COL.dark); blk(13.6, .1, .3, 0, 5.8, Z + 24.1, COL.amber, { glow: true });
  for (const x of [-4.8, -3.2, 3.2, 4.8]) { blk(1.1, .55, 1, x, 5.42, Z + 25.4, '#8e1f26'); blk(1.1, 1, .3, x, 5.42, Z + 26.0, '#8e1f26'); }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 2.9), new THREE.MeshBasicMaterial({ color: '#9fd3ff', transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide }));
  glass.position.set(0, 7.25, Z + 24.05); scene.add(glass);
  sign('PALCO VIP', 0, 9.2, Z + 23.82, Math.PI, 5, .9, { bg: '#121a16', fg: '#ffb21c' });
  sign('ESTADIO', 0, 9.6, Z + 30.2, 0, 16, 3.2, { bg: null, fg: '#ffb21c', sub: 'LIGA DE AMIGOS' });
  solid(-37.6, 37.6, Z - 31.4, Z + 29.6, 14); POOLS.push([0, Z + 32, 16]);
  flush();
  floodG = group();
  for (const [x, z] of [[-41, Z + 31], [41, Z + 31], [-41, Z - 33], [41, Z - 33]]) {
    blk(.9, 25, .9, x, 0, z, '#3b444c');
    const ry = Math.atan2(-x, Z - z);
    box(5.4, 3.4, .5, x, 25.6, z, '#2a3138', { ry, rx: .45 });
    box(4.8, 2.8, .2, x - Math.sin(ry) * .3, 25.6, z - Math.cos(ry) * .3, '#fffbe8', { ry, rx: .45, glow: true });
    FLOOD_HALOS.push(halo(x - Math.sin(ry) * 1, 25.6, z - Math.cos(ry) * 1, 16, '#fff3d6', .75));
    solid(x - .6, x + .6, z - .6, z + .6);
  }
  for (const [x, z] of [[44, -30.5], [80.5, -30.5], [44, -5.5], [80.5, -5.5]]) { blk(.4, 9, .4, x, 0, z, '#3b444c'); blk(1.6, .7, .3, x, 9, z, '#fffbe8', { glow: true }); FLOOD_HALOS.push(halo(x, 9.3, z, 7, '#fff3d6', .6)); }
  flush(floodG, { glowMat: FLOOD_MAT });
  lvl2G = group(false);
  for (const s of [-1, 1]) {
    blk(10.6, .5, 62, s * 32.6, 12.6, Z - 1, COL.slate); blk(.3, .3, 62, s * 27.4, 12.4, Z - 1, COL.amber, { glow: true });
    for (let z = Z - 30; z <= Z + 28; z += 12) blk(.6, 5.8, .6, s * 37.9, 7, z, COL.slate);
  }
  flush(lvl2G);
  lvl3G = group(false);
  for (const s of [-1, 1]) {
    for (let r = 0; r < 6; r++) {
      const x = s * (31.2 + r), top = 7.6 + r * .6;
      blk(1, top - 5, 40, x, 5, Z, r & 1 ? COL.concrete : COL.concrete2);
      for (let z = Z - 19; z <= Z + 19; z += 1) seatBox(x - s * .12, top, z, s > 0 ? 'E' : 'W', s > 0 ? -Math.PI / 2 : Math.PI / 2, true, 6, r);
    }
    blk(.8, 5.6, 60, s * 37.1, 7, Z - 1, COL.wall2); blk(.2, .22, 60, s * 37.6, 12.4, Z - 1, COL.amber, { glow: true });
  }
  flush(lvl3G);
  for (const [x, z, ry] of [[-31, Z + 23.5, Math.PI * .75], [31, Z + 23.5, -Math.PI * .75]]) { const s = sign('LIGA DE AMIGOS', x, 8.6, z, ry, 7, 3, { bg: '#05080a', fg: '#4bd474', sub: 'TEMPORADA 1' }, lvl3G); s.material.side = THREE.DoubleSide; }
}

function tree(x, z, s = 1) {
  blk(.5 * s, 2 * s, .5 * s, x, 0, z, COL.trunk);
  const c = pick(COL.leaf), c2 = pick(COL.leaf);
  blk(2.6 * s, 1.6 * s, 2.6 * s, x, 1.8 * s, z, c); blk(1.9 * s, 1.2 * s, 1.9 * s, x + rnd(-.2, .2), 3.3 * s, z + rnd(-.2, .2), c2); blk(1 * s, .8 * s, 1 * s, x, 4.4 * s, z, c);
  solid(x - .4, x + .4, z - .4, z + .4);
}
function building(x, z, w, d, h, col, o = {}) { blk(w, h, d, x, 0, z, col); blk(w + .3, .35, d + .3, x, h, z, o.trim || COL.slate); blk(w + .06, .6, d + .06, x, 0, z, o.base || COL.green); solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, h + 1); }
function door(x, z, face, w = 2, h = 2.8, col = COL.dark) { if (face === 'x') blk(.2, h, w, x, 0, z, col); else blk(w, h, .2, x, 0, z, col); }

const SHOWCASE = [{ k: 'liga', x: -7.4, label: 'LIGA' }, { k: 'copa', x: -4.9, label: 'COPA' }, { k: 'champions', x: 4.9, label: 'CHAMPIONS' }, { k: null, x: 7.4, label: '¿PRÓXIMO?' }];
function town() {
  building(-26, -26, 12, 7, 4.6, COL.wall);
  door(-19.95, -26, 'x', 2.2, 3); windowsRow(-28.5, -23.5, 3, -19.95, 'x', COL.win, 2.5, 1.4, .8, 1); windowsRow(-30, -22, 3, -22.45, 'z', '#bfe6ff', 2.6, 1.6, .7, 1);
  sign('VESTUARIO', -19.75, 5.4, -26, Math.PI / 2, 6.5, 1.3, { bg: '#121a16' });
  building(26, -26, 12, 7, 4.6, '#dfe3e8', { base: COL.slate });
  door(19.95, -26, 'x', 2.2, 3, '#22303d'); windowsRow(-28.5, -23.5, 3, 19.95, 'x', '#cfe6ff', 2.5, 1.4, .8, 1);
  for (let i = 0; i < 5; i++) blk(1.1, .6, .1, 22 + i * 2, 3.4, -22.45, i & 1 ? COL.amber : COL.green);
  sign('SALA DE PRENSA', 19.75, 5.4, -26, -Math.PI / 2, 7, 1.3, { bg: '#121a16' });
  building(-50, 0, 14, 10, 7, COL.wall);
  door(-42.95, 0, 'x', 2.4, 3.2);
  for (const zz of [-3.6, 3.6]) blk(.15, 3, 3.6, -42.9, .7, zz, '#ffe6b0', { glow: true });
  for (let i = 0; i < 8; i++) box(.9, .14, 1.3, -42.3, 4.15 - (i & 1) * .02, -5 + i * 1.3 + .65, i & 1 ? COL.white : COL.green, { rz: -.35 });
  sign('TIENDA DEL CLUB', -42.85, 5.6, 0, Math.PI / 2, 9, 1.6, { bg: '#121a16', fg: '#ffb21c' });
  building(-50, 26, 12, 9, 5.6, '#7a3b2e', { base: '#3d1f19', trim: '#2b1713' });
  door(-43.95, 26, 'x', 2, 2.8, '#2b1713'); windowsRow(22.4, 29.6, 1.8, -43.95, 'x', '#ffc46e', 3.6, 2.2, 1.6, 1);
  sign('BAR EL CÓRNER', -43.8, 4.4, 26, Math.PI / 2, 8, 1.5, { bg: null, fg: '#4bd474' });
  for (const [tx, tz] of [[-41, 23], [-40.6, 28.5]]) {
    blk(1.4, .1, 1.4, tx, .8, tz, COL.wood); blk(.15, .8, .15, tx, 0, tz, COL.dark); blk(.1, 2.4, .1, tx, .9, tz, COL.dark);
    blk(2.8, .22, 2.8, tx, 3.2, tz, '#d94a3a'); blk(2.2, .16, 2.2, tx, 3.42, tz, '#f2f5ee');
    for (const cx of [-.9, .9]) { blk(.55, .45, .55, tx + cx, 0, tz, COL.wood); blk(.55, .6, .1, tx + cx, .45, tz + (cx < 0 ? -.25 : .25), COL.wood); }
  }
  for (let i = 0; i <= 10; i++) box(.18, .18, .18, -43.6, 3.9 - Math.sin(i / 10 * Math.PI) * .5, 21.5 + i * .9, i % 3 ? '#ffd98a' : '#ff8a5c', { glow: true });
  POOLS.push([-41, 26, 9]);
  building(48, 24, 12, 12, 18, COL.slate, { base: COL.dark, trim: COL.amber });
  for (let y = 2.4; y < 17; y += 2.4) { windowsRow(43.4, 52.6, y, 17.95, 'z', COL.win, 1.6, 1.1, 1.3, .55); windowsRow(19.4, 28.6, y, 41.95, 'x', COL.win, 1.6, 1.1, 1.3, .55); }
  door(41.95, 24, 'x', 2.6, 3.2, '#2a3340'); blk(3, .3, 4, 40.6, 3.4, 24, COL.amber);
  sign('OFICINAS', 41.8, 17.2, 24, -Math.PI / 2, 9, 1.8, { bg: null, fg: '#ffb21c' });
  building(0, 46, 18, 10, 7.5, '#f0ebe0', { base: '#d8d1c2', trim: '#cfc6b4' });
  for (let x = -7.5; x <= 7.6; x += 2.5) blk(.8, 6.8, .8, x, .4, 40.6, '#fbf8f1');
  blk(19, .7, 2.2, 0, 7.2, 40.9, '#e8e1d2'); blk(19.4, .4, 2.6, 0, 0, 40.9, '#d8d1c2');
  door(0, 40.95, 'z', 3, 4, '#2a1f12'); blk(2.6, 3.6, .1, 0, .2, 40.84, '#ffd98a', { glow: true });
  sign('SALA DE TROFEOS', 0, 8.55, 39.75, Math.PI, 10, 1.6, { bg: '#121a16', fg: '#ffb21c' });
  blk(1.2, .3, 1.2, 0, 7.85, 46, '#ffb21c'); blk(.4, .8, .4, 0, 8.15, 46, '#ffd36b'); blk(1.2, .9, 1.2, 0, 8.95, 46, '#ffb21c'); halo(0, 9.4, 46, 6, '#ffcb6b', .5);
  for (const s of SHOWCASE) { blk(1.5, 1.1, 1.5, s.x, 0, 38.2, COL.slate); blk(1.6, .1, 1.6, s.x, 1.1, 38.2, COL.amber); sign(s.label, s.x, .62, 37.43, 0, 1.4, .32, { bg: '#121a16', fg: '#ffb21c' }); solid(s.x - .8, s.x + .8, 37.4, 39, 3); }
  const TX0 = 44, TX1 = 80, TZ0 = -29, TZ1 = -7;
  blk(TX1 - TX0, .06, TZ1 - TZ0, (TX0 + TX1) / 2, 0, (TZ0 + TZ1) / 2, '#2f8a43');
  for (let i = 0; i < 9; i++) blk(4, .02, TZ1 - TZ0 - 1, TX0 + 2 + i * 4, .06, (TZ0 + TZ1) / 2, i & 1 ? '#2f8a43' : '#2b7f3e');
  const tl = (w, d, x, z) => blk(w, .02, d, x, .09, z, COL.white);
  tl(34, .12, 62, TZ0 + 1); tl(34, .12, 62, TZ1 - 1); tl(.12, 20, 45, -18); tl(.12, 20, 78, -18); tl(.12, 20, 62, -18);
  tl(.12, 12, 71.5, -18); tl(6.5, .12, 74.75, -24); tl(6.5, .12, 74.75, -12); blk(.3, .03, .3, 71, .09, -18, COL.white);
  goal(78, -18, 1, 9, 3); goal(46, -18, -1, 5, 2);
  for (const [x0, x1, z0, z1] of [[TX0, TX1, TZ0, TZ0], [TX0, TX1, TZ1, TZ1], [TX1 + .6, TX1 + .6, TZ0, TZ1], [TX0, TX0, TZ0, -20.2], [TX0, TX0, -15.8, TZ1]]) {
    const L = Math.hypot(x1 - x0, z1 - z0), along = x0 === x1 ? 'z' : 'x';
    for (let t = 0; t <= L; t += 3) blk(.15, 1.2, .15, along === 'x' ? x0 + t : x0, 0, along === 'z' ? z0 + t : z0, '#c7ccd1');
    if (along === 'x') { blk(L, .1, .08, (x0 + x1) / 2, 1.1, z0, '#c7ccd1'); blk(L, .1, .08, (x0 + x1) / 2, .6, z0, '#c7ccd1'); solid(x0, x1, z0 - .25, z0 + .25, 1.3); }
    else { blk(.08, .1, L, x0, 1.1, (z0 + z1) / 2, '#c7ccd1'); blk(.08, .1, L, x0, .6, (z0 + z1) / 2, '#c7ccd1'); solid(x0 - .25, x0 + .25, z0, z1, 1.3); }
  }
  for (let i = 0; i < 4; i++) { blk(.6, 1.9, .3, 57, 0, -27.5 + i * .75, '#f5d238'); blk(.4, .4, .3, 57, 1.9, -27.5 + i * .75, '#f5d238'); }
  for (let i = 0; i < 6; i++) blk(.42, .42, .42, 49 + (i % 3) * .5, 0, -27 + ((i / 3) | 0) * .5, COL.white);
  building(60, -37, 22, 7, 5, COL.wall);
  windowsRow(51, 69, 2.6, -33.45, 'z', '#bfe6ff', 3, 2, 1.4, 1);
  sign('CIUDAD DEPORTIVA', 60, 6.1, -33.3, 0, 12, 1.6, { bg: '#121a16', fg: '#ffb21c' });
  POOLS.push([62, -18, 30]);
  solid(-54.5, -43.5, -46.5, -41.5, 4.5);
  const keep = [[-17, 17, -17, 17], [-42, 42, -98, -26], [-60, -40, -8, 33], [-35, -15, -33, -18], [15, 35, -33, -18], [36, 58, 14, 34], [-12, 12, 36, 55], [40, 84, -45, -2], [-95, -40, -50, -38]];
  const inKeep = (x, z) => keep.some(k => x > k[0] && x < k[1] && z > k[2] && z < k[3]) || PATHS.some(p => x > p[0] - 2.5 && x < p[1] + 2.5 && z > p[2] - 2.5 && z < p[3] + 2.5);
  let n = 0, tries = 0;
  while (n < 120 && tries++ < 3000) { const x = rnd(-86, 86), z = rnd(-98, 66); if (inKeep(x, z) || blocked(x, z, 2.2)) continue; tree(x, z, rnd(.85, 1.25)); n++; }
  for (let x = -90; x <= 90; x += 3) { blk(3, 1.2, 1.4, x, 0, BOUND[2] + 1, '#24502b'); blk(3, 1.2, 1.4, x, 0, BOUND[3] - 1, '#24502b'); }
  for (let z = -102; z <= 70; z += 3) { if (z > -48 && z < -40) continue; blk(1.4, 1.2, 3, BOUND[0] + 1, 0, z, '#24502b'); blk(1.4, 1.2, 3, BOUND[1] - 1, 0, z, '#24502b'); }
  flush();
  decoG = group();
  for (const z of [-19, -27]) for (const s of [-1, 1]) { blk(.15, 6, .15, s * 5.2, 0, z, '#8a8f96'); blk(.08, 2.6, 1.4, s * 5.2, 3.1, z + .75, z === -19 ? COL.green : COL.white); }
  for (const [x, z] of [[-13.5, -10], [13.5, -10], [-13.5, 10], [13.5, 10]]) { blk(.15, 6, .15, x, 0, z, '#8a8f96'); blk(1.4, 2.4, .08, x + .75, 3.3, z, (x > 0) === (z > 0) ? COL.green : COL.white); }
  for (let x = -30; x <= 30; x += 3) box(.5, .9, .05, x, 7.3, Z + 29.75, (x / 3) & 1 ? COL.green : COL.white);
  flush(decoG);
  busG = group();
  blk(11, 3.2, 3, 0, .5, 0, COL.green); blk(11.1, .5, 3.1, 0, 3.6, 0, COL.white);
  windowsRow(-4.5, 4.5, 2.6, 1.55, 'z', '#bfe6ff', 1.5, 1.2, .9, 1); windowsRow(-4.5, 4.5, 2.6, -1.55, 'z', '#bfe6ff', 1.5, 1.2, .9, 1);
  blk(.1, 1.6, 2.6, 5.5, 1.6, 0, '#bfe6ff', { glow: true }); blk(.1, .3, .5, 5.55, .9, 1, '#fff6d8', { glow: true }); blk(.1, .3, .5, 5.55, .9, -1, '#fff6d8', { glow: true });
  for (const x of [-3.5, 3.5]) for (const z of [-1.6, 1.6]) blk(1, 1, .4, x, 0, z, '#111');
  flush(busG);
  sign('LIGA DE AMIGOS', 0, 2.2, 1.56, 0, 5, .8, { bg: '#1f8a4c', fg: '#f2f5ee', blur: 0 }, busG);
  busG.position.set(-49, 0, -44);
  showG = group();
  const glassM = new THREE.MeshLambertMaterial({ color: '#cfe8ff', transparent: true, opacity: .16, depthWrite: false });
  for (const s of SHOWCASE) { const g = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.7, 1.3), glassM); g.position.set(s.x, 2.05, 38.2); showG.add(g); s.slot = new THREE.Group(); s.slot.position.set(s.x, 1.25, 38.2); s.slot.scale.setScalar(.4); showG.add(s.slot); }
}
function lightPools() {
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: RAD, color: '#ffcf7a', transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false }), POOLS.length);
  POOLS.forEach(([x, z, s], i) => { _m.compose(_p.set(x, .12, z), _q.identity(), new THREE.Vector3(s, 1, s)); m.setMatrixAt(i, _m); });
  m.renderOrder = 2; m.frustumCulled = false; scene.add(m);
}
function refreshShowcase() {
  const won = ST.visit ? new Set(['copa']) : ST.won;
  for (const s of SHOWCASE) { s.slot.clear(); if (s.k && won.has(s.k)) s.slot.add(makeTrophy(s.k)); }
}

/* marcador */
const sbCanvas = document.createElement('canvas'); sbCanvas.width = 768; sbCanvas.height = 240;
const sbTex = new THREE.CanvasTexture(sbCanvas); sbTex.colorSpace = THREE.SRGBColorSpace;
function sbDraw(a, b, c) {
  const x = sbCanvas.getContext('2d'); x.fillStyle = '#05080a'; x.fillRect(0, 0, 768, 240);
  x.strokeStyle = '#ffb21c'; x.lineWidth = 6; x.strokeRect(6, 6, 756, 228);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#9fb1a5'; x.font = '700 30px Barlow,sans-serif'; x.fillText(a, 384, 46);
  x.fillStyle = '#f2f5ee'; x.font = `900 96px ${DISP}`; x.fillText(b, 384, 128);
  x.fillStyle = '#ffb21c'; x.font = `800 34px ${DISP}`; x.fillText(c, 384, 200);
  sbTex.needsUpdate = true;
}
const sbIdle = () => ST.visit ? sbDraw('CIUDAD DE TU AMIGO', 'BIENVENIDO', 'VISITANTE') : ST.md ? sbDraw('HOY · DÍA DE PARTIDO', 'TÚ  vs  AMIGO', '20:00') : sbDraw('PRÓXIMO PARTIDO', 'TÚ  vs  AMIGO', 'SÁBADO · 20:00');

/* ---------- zonas ---------- */
const AREAS = [
  { id: 'estadio', name: 'Estadio', short: 'Estadio', icon: 'nav-liga', door: [0, -29.5], node: 'stadium', k: 'Día de partido', look: [0, -1],
    text: 'Aquí se juegan los partidos y se celebran los títulos. Lo ves todo desde el palco VIP; si juegas contra tu amigo, estáis los dos en el palco.',
    acts: [['Ver partido desde el palco', 'match'], ['Celebrar la Liga', 'cel:liga'], ['Celebrar la Copa', 'cel:copa'], ['Celebrar la Champions', 'cel:champions']] },
  { id: 'entreno', name: 'Ciudad de entrenamiento', short: 'Entreno', icon: 'diana', door: [40.5, -18], node: 'entreno', k: 'Minijuegos', look: [1, 0],
    text: 'Elige un minijuego. En el juego real darían un premio pequeño una vez al día.', acts: [['Penaltis', 'tr:pen'], ['Tiros libres', 'tr:falta'], ['Precisión', 'tr:diana'], ['Regate entre conos', 'drill']] },
  { id: 'vestuario', name: 'Vestuario', short: 'Vestuario', icon: 'pizarra', door: [-17, -26], node: 'vest', k: 'Pizarra táctica', look: [-1, 0],
    text: 'La pizarra del míster: alineación, formación, mentalidad y presión.', acts: [['Abrir alineación', 'soon:Alineación']] },
  { id: 'prensa', name: 'Sala de prensa', short: 'Prensa', icon: 'periodico', door: [17, -26], node: 'prensa', k: 'Rueda de prensa', look: [1, 0],
    text: 'Antes del derbi te hacen tres preguntas. Lo que contestes lo publicaría el bot en el grupo.', acts: [['Empezar rueda de prensa', 'press']] },
  { id: 'tienda', name: 'Tienda del club', short: 'Tienda', icon: 'sobre-oro', door: [-39.5, 0], node: 'tienda', k: 'Ropa, sobres y ruleta', look: [-1, 0],
    text: 'Personaliza tu personaje con tokens: equipaciones, peinados, gorra y bufanda.', acts: [['Personalizar mi personaje', 'shop'], ['Ver sobres', 'soon:Sobres']] },
  { id: 'bar', name: 'Bar El Córner', short: 'Bar', icon: 'periodico', door: [-39.5, 26], node: 'bar', k: 'Noticias de la liga', look: [-1, 0],
    text: 'En la tele del bar salen las noticias que manda el bot, los resultados y los rumores de fichajes.',
    extra: '<ul><li><b>FICHAJE</b> · Racing Niebla paga 26 M€ por un portero</li><li><b>DERBI</b> · Esta noche, tu equipo contra el de tu amigo</li><li><b>RULETA</b> · Alguien se ha llevado un sobre de oro</li></ul><p class="note">Titulares de ejemplo.</p>', acts: [] },
  { id: 'oficina', name: 'Oficinas del club', short: 'Oficinas', icon: 'finanzas', door: [39, 24], node: 'oficina', k: 'Despacho del presidente', look: [1, 0],
    text: 'Sorteos, mejoras del estadio, finanzas y mercado.', acts: [['Sorteo de Champions', 'draw:champions'], ['Sorteo de Copa', 'draw:copa'], ['Mejorar estadio', 'lvl']] },
  { id: 'museo', name: 'Sala de trofeos', short: 'Trofeos', icon: 'vitrina', door: [0, 37.5], node: 'museo', k: 'Historia del club', look: [0, 1],
    text: 'Las vitrinas de la entrada se llenan con cada título que celebras en el estadio. Las estatuas de la plaza son tus leyendas.', acts: [] }
];
const texLoader = new THREE.TextureLoader();
function doorMarkers() {
  const ringG = new THREE.RingGeometry(1.15, 1.55, 40); ringG.rotateX(-Math.PI / 2);
  for (const a of AREAS) {
    const r = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: '#ffb21c', transparent: true, opacity: .8, depthWrite: false }));
    r.position.set(a.door[0], .16, a.door[1]); scene.add(r); a.ring = r;
    const t = texLoader.load(`img/${a.icon}.webp`); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true })); s.scale.set(2.2, 2.2, 1); s.position.set(a.door[0], 5.2, a.door[1]); scene.add(s); a.icon3d = s;
  }
}
const NODES = { pN: [0, -10], pNE: [8, -8], pE: [10, 0], pSE: [8, 8], pS: [0, 10], pSW: [-8, 8], pW: [-10, 0], pNW: [-8, -8], n1: [0, -22], stadium: [0, -29.5], vest: [-17, -26], prensa: [17, -26], e1: [39, 0], entreno: [40.5, -18], oficina: [39, 24], tienda: [-39.5, 0], bar: [-39.5, 26], museo: [0, 37.5] };
const EDGES = [['pN', 'pNE'], ['pNE', 'pE'], ['pE', 'pSE'], ['pSE', 'pS'], ['pS', 'pSW'], ['pSW', 'pW'], ['pW', 'pNW'], ['pNW', 'pN'], ['pN', 'n1'], ['n1', 'stadium'], ['n1', 'vest'], ['n1', 'prensa'], ['pE', 'e1'], ['e1', 'entreno'], ['e1', 'oficina'], ['pW', 'tienda'], ['tienda', 'bar'], ['pS', 'museo']];
const ADJ = {}; for (const [a, b] of EDGES) { (ADJ[a] ||= []).push(b); (ADJ[b] ||= []).push(a); }
function clearLine(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d); for (let i = 1; i < n; i++) if (blocked(lerp(x0, x1, i / n), lerp(z0, z1, i / n), .3)) return false; return true; }
function route(x, z, dest) {
  let best = null, bd = 1e9;
  for (const k in NODES) { const [nx, nz] = NODES[k], d = Math.hypot(nx - x, nz - z); if (d < bd && clearLine(x, z, nx, nz)) { bd = d; best = k; } }
  if (!best) return [NODES[dest]];
  const prev = { [best]: null }, q = [best];
  while (q.length) { const u = q.shift(); if (u === dest) break; for (const v of ADJ[u] || []) if (!(v in prev)) { prev[v] = u; q.push(v); } }
  const out = []; for (let u = dest; u; u = prev[u]) out.unshift(NODES[u]);
  return out;
}

/* ---------- personas ---------- */
const people = new People(28);
const ME = 0, FRIEND = 1, WALL = [20, 21, 22, 23], KEEPER = 24;
const SKIN = ['#f1c7a1', '#d9a47b', '#b07850', '#8a5a3b', '#f5d3b8'], HAIR = ['#2b1a10', '#5b3a1e', '#111', '#a86a2c', '#d9b36b'];
function walker(i, x, z, c, speed) { people.colors(i, { eye: '#141414', shoe: '#f2f5ee', cap: '#111', scarf: COL.green, scarf2: COL.white, ...c }); Object.assign(people.st[i], { x, z, vis: true }); return { i, x, z, ry: Math.PI, speed, base: speed, path: [], wait: rnd(0, 3), ph: 0 }; }
const me = walker(ME, 0, 13, {}, 7.5);
const friend = walker(FRIEND, -8, 16, { shirt: '#d93b3b', pants: '#1c1c1c', skin: SKIN[0], hair: HAIR[3] }, 5);
const fans = [];
for (let i = 2; i < 20; i++) {
  const home = Math.random() < .7;
  let sx, sz; do { sx = rnd(-12, 12); sz = rnd(-12, 12); } while (blocked(sx, sz, .8));
  const f = walker(i, sx, sz, { shirt: home ? (i & 1 ? '#1f9d55' : '#f2f5ee') : '#d93b3b', pants: ['#24324a', '#1c1c1c', '#4a3b2a', '#2f3a2f'][i % 4], skin: SKIN[i % 5], hair: HAIR[(i * 3) % 5], shoe: ['#f2f5ee', '#222', '#ffb21c'][i % 3], scarf: home ? COL.green : '#d93b3b', scarf2: home ? COL.white : '#111' }, rnd(2.4, 3.4));
  people.st[i].opt = { scarf: Math.random() < .5, cap: Math.random() < .2 };
  fans.push(f);
}
for (const i of [...WALL, KEEPER]) people.st[i].vis = false;
people.colors(KEEPER, { shirt: '#f5d238', pants: '#151515', skin: SKIN[2], hair: HAIR[2], shoe: '#151515', eye: '#141414' });
WALL.forEach((i, k) => people.colors(i, { shirt: '#d93b3b', pants: '#151515', skin: SKIN[k % 5], hair: HAIR[k % 5], shoe: '#f2f5ee', eye: '#141414' }));
const tagMe = nameTag('Tú · Entrenador', '#1f9d55'), tagFriend = nameTag('Tu amigo', '#d93b3b');

/* aspecto del jugador (tienda) */
const KITS = {
  negro: { n: 'Chaqueta de míster', price: 0, c: { shirt: '#14181a', pants: '#14181a', shoe: '#ffffff' } },
  local: { n: 'Equipación local', price: 0, c: { shirt: '#1f9d55', pants: '#f2f5ee', shoe: '#151515' } },
  visit: { n: 'Equipación visitante', price: 2, c: { shirt: '#f2f5ee', pants: '#1f9d55', shoe: '#151515', stripe: '#1f9d55' }, opt: { stripe: true } },
  retro: { n: 'Camiseta retro', price: 3, c: { shirt: '#1f9d55', stripe: '#f2f5ee', pants: '#151515', shoe: '#f2f5ee' }, opt: { stripe: true } },
  chandal: { n: 'Chándal del club', price: 3, c: { shirt: '#151a1d', sleeve: '#1f9d55', pants: '#151a1d', shoe: '#f2f5ee', stripe: '#ffb21c' }, opt: { stripe: true } },
  traje: { n: 'Traje de presidente', price: 5, c: { shirt: '#1d2a44', pants: '#1d2a44', shoe: '#2a1a10', stripe: '#f2f5ee' }, opt: { stripe: true } }
};
const HAIRS = { corto: { n: 'Corto', price: 0 }, cresta: { n: 'Cresta', price: 2, opt: { crest: true } }, largo: { n: 'Melena', price: 2, opt: { long: true } }, rapado: { n: 'Rapado', price: 1, opt: { bald: true } } };
const EXTRAS = { gorra: { n: 'Gorra del club', price: 2, key: 'cap' }, bufanda: { n: 'Bufanda del club', price: 2, key: 'scarf' } };
function applyAvatar() {
  const k = KITS[ST.av.kit], h = HAIRS[ST.av.hair];
  people.colors(ME, { skin: SKIN[1], hair: ST.av.hairCol, eye: '#141414', cap: COL.green, scarf: COL.green, scarf2: COL.white, ...k.c });
  people.st[ME].opt = { ...(k.opt || {}), ...(h.opt || {}), cap: ST.av.cap, scarf: ST.av.scarf };
}
applyAvatar();

function stepTo(e, tx, tz, dt) {
  const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
  if (d < .35) return true;
  const s = Math.min(e.speed * dt, d), nx = e.x + dx / d * s, nz = e.z + dz / d * s;
  if (!blocked(nx, nz)) { e.x = nx; e.z = nz; } else if (!blocked(nx, e.z)) e.x = nx; else if (!blocked(e.x, nz)) e.z = nz;
  else { e.stuck = (e.stuck || 0) + dt; if (e.stuck > .4) { e.stuck = 0; return true; } }
  e.ry = Math.atan2(dx, dz); e.moving = true;
  return false;
}
function tickWalker(e, dt) {
  e.moving = false;
  if (e.path.length) { if (stepTo(e, e.path[0][0], e.path[0][1], dt)) e.path.shift(); if (!e.path.length && e.onArrive) { const f = e.onArrive; e.onArrive = null; f(); } }
  const s = people.st[e.i];
  s.amp = lerp(s.amp, e.moving ? (e.speed > 5 ? .95 : .6) : 0, Math.min(1, dt * 10));
  if (e.moving) e.ph += dt * e.speed * 2.1;
  s.ph = e.ph; s.x = e.x; s.z = e.z; s.y = e.moving && e.speed > 5 ? Math.abs(Math.sin(e.ph)) * .12 : 0;
  s.ry = lerpAngle(s.ry, e.ry, Math.min(1, dt * 12));
}
const SPAWN = ['pS', 'pW', 'pE', 'museo', 'tienda', 'oficina', 'bar', 'pSE', 'pSW'];
function wander(e, dt) {
  if (e.inside > 0) { e.inside -= dt; if (e.inside <= 0) { const [x, z] = NODES[pick(SPAWN)]; e.x = x + rnd(-1, 1); e.z = z + rnd(-1, 1); people.st[e.i].vis = mode === 'city'; e.wait = rnd(0, 2); } return; }
  if (e.path.length) return;
  e.wait -= dt; if (e.wait > 0) return;
  if (ST.md && e !== friend && Math.random() < .7) {
    e.path = route(e.x, e.z, 'stadium').map(([x, z]) => [x + rnd(-1.5, 1.5), z + rnd(-1, .3)]);
    e.onArrive = () => { people.st[e.i].vis = false; e.inside = rnd(3, 9); };
  } else {
    e.path = route(e.x, e.z, pick(Object.keys(NODES))).map(([x, z]) => [x + rnd(-1.2, 1.2), z + rnd(-1.2, 1.2)]);
    e.onArrive = null;
  }
  e.wait = rnd(2, 7);
}

/* ---------- sonido sintetizado ---------- */
let AC = null, MASTER = null, NOISE = null, amb = null;
function ac() {
  if (!ST.sound) return null;
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); MASTER = AC.createGain(); MASTER.gain.value = .55; MASTER.connect(AC.destination); } catch (e) { return null; } }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function noiseBuf() { if (!NOISE) { const b = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; NOISE = b; } return NOISE; }
function tone(f, t0, dur, type = 'sine', vol = .25, f2) {
  const a = ac(); if (!a) return; const t = a.currentTime + t0, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(MASTER); o.start(t); o.stop(t + dur + .05);
}
function noise(t0, dur, vol, freq, type = 'bandpass', atk = .005, q = 1) {
  const a = ac(); if (!a) return; const t = a.currentTime + t0, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noiseBuf(); s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(MASTER); s.start(t, Math.random()); s.stop(t + dur + .05);
}
const SFX = {
  whistle() { if (!play('silbato', .55)) for (const [t, d] of [[0, .18], [.24, .5]]) tone(2900, t, d, 'square', .06, 2700); },
  whistleEnd() { if (!play('silbato-final', .6)) SFX.whistle(); },
  net() { play('red', .7); },
  chant() { play('canticos', .45); },
  kick() { if (!play('chut', .8, rnd(.92, 1.08))) { tone(140, 0, .16, 'sine', .5, 50); noise(0, .05, .25, 2500, 'highpass'); } },
  roar(d = 3, v = .45) { if (!play('gol', Math.min(1, v * 1.7))) { noise(0, d, v, 900, 'bandpass', .35, .6); noise(.05, d * .8, v * .5, 2200, 'bandpass', .3, .8); } },
  drum(d = 1.5) { if (play('redoble', .8)) return; let t = 0, gap = .16; while (t < d) { noise(t, .07, .22 + t / d * .3, 220, 'bandpass', .002, 1.4); t += gap; gap = Math.max(.035, gap * .9); } },
  heart() { if (!play('latido', .9)) { tone(62, 0, .16, 'sine', .55, 45); tone(58, .2, .2, 'sine', .45, 42); } },
  reveal(big) { if (!play('revelacion', big ? 1 : .75)) [523, 659, 784, big ? 1047 : 988].forEach((f, i) => tone(f, i * .05, .9, 'triangle', .14)); },
  ding() { tone(1320, 0, .25, 'sine', .18); tone(1760, .07, .3, 'sine', .14); },
  thud() { tone(90, 0, .2, 'square', .15, 50); },
  honk() { for (const t of [0, .45]) { tone(330, t, .35, 'sawtooth', .12); tone(415, t, .35, 'sawtooth', .1); } },
  pop() { if (T - (SFX._fw || -99) > 9 && play('fuegos', .55)) { SFX._fw = T; return; } if (T - (SFX._fw || -99) > 9) { noise(0, .35, .3, 1800, 'highpass', .002); tone(180, 0, .4, 'sine', .2, 60); } },
  shutter() { noise(0, .06, .3, 4000, 'highpass'); noise(.08, .05, .2, 3000, 'highpass'); },
  coin() { tone(988, 0, .1, 'square', .08); tone(1319, .08, .25, 'square', .08); },
  pass() { if (!play('pase', .45, rnd(.9, 1.12))) { tone(170, 0, .08, 'sine', .18, 90); noise(0, .03, .08, 2000, 'highpass'); } },
  uy() { if (!play('uy', .8)) { noise(0, 1.4, .3, 600, 'bandpass', .25, .7); noise(.1, 1.1, .16, 1500, 'bandpass', .2, .8); } }
};
/* sonidos y música reales (ElevenLabs), con el sintetizado de reserva mientras cargan */
const SND = {}, SND_P = {};
const SHORT_SND = ['silbato', 'silbato-final', 'chut', 'pase', 'red', 'gol', 'uy', 'redoble', 'revelacion', 'latido', 'fuegos'];
function loadSnd(n) {
  if (SND[n]) return Promise.resolve(SND[n]); if (SND_P[n]) return SND_P[n];
  const a = ac(); if (!a) return Promise.resolve(null);
  return (SND_P[n] = fetch(`snd/${n}.mp3`).then(r => r.arrayBuffer()).then(b => new Promise((ok, ko) => a.decodeAudioData(b, ok, ko))).then(buf => (SND[n] = buf)).catch(() => { delete SND_P[n]; return null; }));
}
function play(n, vol = 1, rate = 1) {
  const a = ac(); if (!a) return true; const buf = SND[n];
  if (!buf) { loadSnd(n); return false; }
  const src = a.createBufferSource(), g = a.createGain(); src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol; src.connect(g).connect(MASTER); src.start(); return true;
}
function loopSnd(n, vol) {
  const a = ac(); if (!a || !SND[n]) return null;
  const src = a.createBufferSource(), g = a.createGain(); src.buffer = SND[n]; src.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(vol, a.currentTime, .7);
  src.connect(g).connect(MASTER); src.start(); return { src, g };
}
function stopLoop(h, t = .5) { if (!h) return; try { h.g.gain.setTargetAtTime(0, AC.currentTime, t); setTimeout(() => { try { h.src.stop(); } catch (e) { } }, t * 4000); } catch (e) { } }
let ambWant = 0, chantT = 0;
function ambient(on, vol = .07) {
  ambWant = on ? vol : 0;
  if (!on) { stopLoop(amb); amb = null; return; }
  if (amb || !ac()) return;
  loadSnd('ambiente').then(() => { if (!ambWant || amb || !ST.sound) return; amb = loopSnd('ambiente', Math.min(1, ambWant * 6.5)); });
}
const MUS = { cur: null, name: null };
function music(n, vol = .3) {
  if (MUS.name === n && MUS.cur) return;
  stopLoop(MUS.cur, .8); MUS.cur = null; MUS.name = n;
  if (!n || !ST.sound || !ac()) return;
  loadSnd(n).then(() => { if (MUS.name !== n || MUS.cur || !ST.sound) return; MUS.cur = loopSnd(n, vol); });
}
function musicForMode() {
  if (!ST.sound) return;
  if (EMBED) return music(null);
  if (mode === 'draw') music('musica-sorteo', .4);
  else if (mode === 'celeb') music('musica-celebracion', .5);
  else if (mode === 'match') music(null);
  else music('musica-ciudad', .22);
}

/* ---------- interfaz ---------- */
let mode = 'city';
const ui = { act: $('#act'), chips: $('#chips'), sheetw: $('#sheetw'), sheet: $('#sheet'), toast: $('#toast'), fade: $('#fade') };
let nearArea = null;
ui.chips.innerHTML = AREAS.map(a => `<button type="button" data-go="${a.id}"><img src="img/${a.icon}.webp" alt="">${a.short}</button>`).join('');
ui.chips.addEventListener('click', ev => { const b = ev.target.closest('[data-go]'); if (b) goTo(AREAS.find(a => a.id === b.dataset.go)); });
function goTo(a) {
  if (mode !== 'city') return;
  closeSheet();
  me.path = route(me.x, me.z, a.node); me.auto = true;
  me.onArrive = () => { me.auto = false; me.ry = Math.atan2(a.look[0], a.look[1]); camS.yawT = Math.atan2(-a.look[0], -a.look[1]); };
  toast(`Andando a ${a.name}…`, 1400);
}
let toastT = 0;
function toast(msg, ms = 2400) { ui.toast.textContent = msg; ui.toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => ui.toast.classList.remove('on'), ms); }
let shopOpen = false;
function openSheet(html) { ui.sheet.innerHTML = html; ui.sheetw.classList.add('on'); ui.sheetw.classList.toggle('shop', shopOpen); ui.sheet.scrollTop = 0; }
function closeSheet() { ui.sheetw.classList.remove('on'); if (shopOpen) { shopOpen = false; camS.dist = camS.distSave || camS.dist; } }
const head = (icon, k, title) => `<div class="top">${icon ? `<img src="img/${icon}.webp" alt="">` : ''}<div><div class="k">${k}</div><h2>${title}</h2></div></div>`;
function openArea(a) {
  if (a.id === 'museo') {
    const list = CITY ? (CTX.trophies.length ? CTX.trophies.map(x => `<li><b>${esc(x)}</b></li>`).join('') : '<li>Todavía no hay títulos. Cuando ganes uno, la celebración saldrá en el estadio.</li>')
      : ['liga', 'copa', 'champions'].map(k => `<li><b>${COMP[k].name}</b> · ${ST.won.has(k) ? 'En la vitrina' : 'Vitrina vacía: celébrala en el estadio'}</li>`).join('');
    return openSheet(`${head(a.icon, a.k, a.name)}<p>${a.text}</p><ul>${list}</ul><div class="acts"><button type="button" class="ghost" data-k="close">Cerrar</button></div>`);
  }
  let extra = a.extra || '';
  if (a.id === 'oficina' && !CITY) extra = `<ul><li><b>Estadio nivel ${ST.level}</b> · ${['12.000', '18.000', '26.000'][ST.level - 1]} asientos${ST.level < 3 ? ' · el siguiente nivel añade ' + (ST.level === 1 ? 'cubiertas laterales' : 'un segundo anfiteatro y videomarcadores') : ' · nivel máximo (al pulsar vuelve al 1 para comparar)'}</li></ul>`;
  openSheet(`${head(a.icon, a.k, a.name)}<p>${a.text}</p>${extra}<div class="acts">${a.acts.map(([l, k]) => `<button type="button" data-k="${k}">${l}</button>`).join('')}<button type="button" class="ghost" data-k="close">Cerrar</button></div>`);
}
ui.sheetw.addEventListener('click', ev => {
  if (ev.target === ui.sheetw) return closeSheet();
  const b = ev.target.closest('[data-k]'); if (!b) return;
  const k = b.dataset.k;
  if (k === 'close') return closeSheet();
  if (k === 'eclose') { closeSheet(); return EMBED ? embedClose() : backToCity(); }
  if (k === 'ereplay') { closeSheet(); return enterMatch({ ...RM.ext, live: 0, startR: 0 }); }
  if (k === 'match') { closeSheet(); return enterMatch(); }
  if (k === 'city') { closeSheet(); return backToCity(); }
  if (k === 'again') { closeSheet(); if (mode === 'pens') return startShots(P.kind); if (mode === 'drill') return startDrill(); if (mode === 'draw') return drawStart(DR.kind); return enterMatch(); }
  if (k.startsWith('cel:')) { closeSheet(); return enterCeleb(k.slice(4)); }
  if (k.startsWith('tr:')) { closeSheet(); return enterShots(k.slice(3)); }
  if (k === 'drill') { closeSheet(); return enterDrill(); }
  if (k.startsWith('draw:')) { closeSheet(); return enterDraw(k.slice(5)); }
  if (k.startsWith('nav:')) { closeSheet(); try { parent.postMessage({ type: 'city-nav', tab: k.slice(4) }, location.origin); } catch (e) { } return; }
  if (k === 'lastmatch') { closeSheet(); if (!CTX.last) return toast('Todavía no has jugado ningún partido', 1800); return enterMatch({ ...CTX.last, live: 0, startR: 0 }); }
  if (k === 'lvl') return upgradeStadium();
  if (k === 'press') return pressStep(0);
  if (k.startsWith('pr:')) return pressAnswer(+k.slice(3));
  if (k === 'shop') return openShop();
  if (k.startsWith('sh:')) return shopAction(k.slice(3));
  if (k.startsWith('soon:')) toast(`En el juego aquí se abriría «${k.slice(5)}». En esta prueba no está conectado.`, 3200);
});
ui.act.addEventListener('click', () => { if (nearArea) openArea(nearArea); });
const fadeTo = () => new Promise(r => { ui.fade.classList.add('on'); setTimeout(r, 360); });
const fadeIn = () => ui.fade.classList.remove('on');
const CITY_UI = ['#club', '#mapw', '#bottom', '#joy', '#tools'];
const hint = $('#hint');
function cityUI(show) { CITY_UI.forEach(s => { $(s).style.display = show ? '' : 'none'; }); if (!show) hint.style.opacity = 0; }

/* aviso de girar el móvil */
const rot = $('#rot'); let rotDismissed = false;
let rotT = 0;
function rotCheck(force) {
  const portrait = TOUCH && innerHeight > innerWidth;
  if (force && portrait) { rotDismissed = false; clearTimeout(rotT); rotT = setTimeout(() => { rotDismissed = true; rot.classList.remove('on'); }, 6500); }
  rot.classList.toggle('on', portrait && !rotDismissed);
}
$('#rotx').addEventListener('click', () => { rotDismissed = true; rot.classList.remove('on'); });

$('#tMd').addEventListener('click', () => setMD(!ST.md));
$('#tVisit').addEventListener('click', () => setVisit(!ST.visit));
$('#tFoto').addEventListener('click', () => photo());
$('#tSnd').addEventListener('click', () => { ST.sound = !ST.sound; if (!ST.sound) { ambient(false); music(null); } else { if (mode === 'match' || mode === 'celeb') ambient(true, mode === 'celeb' ? .11 : .07); musicForMode(); } $('#tSnd').textContent = ST.sound ? 'Sonido: sí' : 'Sonido: no'; });
let sndPrimed = false;
addEventListener('pointerdown', () => { if (!ST.sound || !ac()) return; if (!sndPrimed) { sndPrimed = true; SHORT_SND.forEach(loadSnd); loadSnd('canticos'); musicForMode(); } }, { passive: true });
function setJoySide(left) {
  document.body.classList.toggle('joyL', left); $('#tJoy').textContent = left ? 'Joystick: izquierda' : 'Joystick: derecha';
  try { localStorage.setItem('ciudad-joy', left ? 'L' : 'R'); } catch (e) { /* sin almacenamiento */ }
}
{ let saved = null; try { saved = localStorage.getItem('ciudad-joy'); } catch (e) { /* sin almacenamiento */ } setJoySide(saved === 'L'); }
$('#tJoy').addEventListener('click', () => { setJoySide(!document.body.classList.contains('joyL')); toast(document.body.classList.contains('joyL') ? 'Joystick a la izquierda' : 'Joystick a la derecha', 1400); });

hint.textContent = TOUCH ? 'Joystick para andar · arrastra para girar · pellizca para acercar' : 'Clic en el suelo o WASD para andar · arrastra para girar · rueda para acercar';
let hintT = 9;

/* ---------- cámara y controles ---------- */
const camS = { yaw: 0, pitch: .62, dist: TOUCH ? 22 : 19, tx: 0, tz: 13, yawT: null };
const ptrs = new Map(); let drag = null, pinch0 = 0, dist0 = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const marker = new THREE.Mesh(new THREE.RingGeometry(.4, .62, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2f5ee', transparent: true, depthWrite: false }));
marker.visible = false; scene.add(marker);
cv.addEventListener('pointerdown', ev => { cv.setPointerCapture(ev.pointerId); ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); if (ptrs.size === 1) drag = { x: ev.clientX, y: ev.clientY, moved: 0 }; else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); dist0 = camS.dist; drag = null; } });
cv.addEventListener('pointermove', ev => {
  if (!ptrs.has(ev.pointerId)) return;
  const prev = ptrs.get(ev.pointerId); ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) camS.dist = clamp(dist0 * pinch0 / d, 8, 36); return; }
  if (!drag) return;
  const dx = ev.clientX - prev[0], dy = ev.clientY - prev[1]; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 8) {
    if (mode === 'city') { camS.yawT = null; camS.yaw -= dx * .006; camS.pitch = clamp(camS.pitch + dy * .004, .3, 1.15); }
    else if (mode === 'match' || mode === 'celeb') M.yawOff = clamp(M.yawOff - dx * .003, -1, 1);
  }
});
const endPtr = ev => {
  if (!ptrs.has(ev.pointerId)) return; ptrs.delete(ev.pointerId);
  if (drag && drag.moved <= 8 && ptrs.size === 0 && mode === 'city') tapGround(ev.clientX, ev.clientY);
  if (ptrs.size === 0) { drag = null; pinch0 = 0; }
};
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', ev => { ev.preventDefault(); if (mode === 'city') camS.dist = clamp(camS.dist * (1 + Math.sign(ev.deltaY) * .1), 8, 36); }, { passive: false });
const plane = new THREE.Plane(UP, 0), hit = new THREE.Vector3();
function tapGround(cx, cy) {
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const a of AREAS) if (ray.intersectObject(a.icon3d).length) return goTo(a);
  if (!ray.ray.intersectPlane(plane, hit)) return;
  me.path = [[hit.x, hit.z]]; me.onArrive = null; me.auto = false;
  marker.position.set(hit.x, .18, hit.z); marker.visible = true; marker.material.opacity = 1; marker.scale.setScalar(1);
  hintT = Math.min(hintT, .6);
}
const keys = {};
addEventListener('keydown', ev => { keys[ev.key.toLowerCase()] = true; if (ev.key === 'Escape') closeSheet(); if ((ev.key === 'e' || ev.key === 'Enter') && nearArea && mode === 'city' && !ui.sheetw.classList.contains('on')) openArea(nearArea); });
addEventListener('keyup', ev => { keys[ev.key.toLowerCase()] = false; });
const JOY = { on: false, x: 0, y: 0, id: null };
{
  const base = $('#joy'), knob = $('#joy i');
  const setK = (cx, cy) => { const r = base.getBoundingClientRect(), R = r.width / 2, dx = cx - (r.left + R), dy = cy - (r.top + R), d = Math.hypot(dx, dy) || 1, k = d > R * .62 ? R * .62 / d : 1; JOY.x = dx * k / (R * .62); JOY.y = dy * k / (R * .62); knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; };
  base.addEventListener('pointerdown', ev => { ev.preventDefault(); base.setPointerCapture(ev.pointerId); JOY.on = true; JOY.id = ev.pointerId; base.classList.add('on'); setK(ev.clientX, ev.clientY); hintT = Math.min(hintT, .6); });
  base.addEventListener('pointermove', ev => { if (JOY.on && ev.pointerId === JOY.id) setK(ev.clientX, ev.clientY); });
  const end = ev => { if (ev.pointerId !== JOY.id) return; JOY.on = false; JOY.x = JOY.y = 0; knob.style.transform = ''; base.classList.remove('on'); };
  base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
}
function inputDir(yaw) {
  let kx = 0, kz = 0, mag = 1;
  if (keys.w || keys.arrowup) kz -= 1; if (keys.s || keys.arrowdown) kz += 1; if (keys.a || keys.arrowleft) kx -= 1; if (keys.d || keys.arrowright) kx += 1;
  if (!kx && !kz && JOY.on) { const m = Math.hypot(JOY.x, JOY.y); if (m > .18) { kx = JOY.x; kz = JOY.y; mag = Math.min(1, m); } }
  if (!kx && !kz) return null;
  const c = Math.cos(yaw), s = Math.sin(yaw), fx = kx * c + kz * s, fz = -kx * s + kz * c, l = Math.hypot(fx, fz);
  return { fx: fx / l, fz: fz / l, mag };
}

/* ---------- minimapa ---------- */
const mapC = $('#map'), mx = mapC.getContext('2d');
const MAPB = { x0: -92, x1: 92, z0: -104, z1: 72 };
const toMap = (x, z) => [(x - MAPB.x0) / (MAPB.x1 - MAPB.x0) * mapC.width, (z - MAPB.z0) / (MAPB.z1 - MAPB.z0) * mapC.height];
let mapBase = null;
function drawMapBase() {
  const c = document.createElement('canvas'); c.width = mapC.width; c.height = mapC.height; const x = c.getContext('2d');
  x.fillStyle = '#16301d'; x.fillRect(0, 0, c.width, c.height);
  const rect = (x0, x1, z0, z1, col) => { const [a, b] = toMap(x0, z0), [d, e] = toMap(x1, z1); x.fillStyle = col; x.fillRect(a, b, d - a, e - b); };
  for (const p of PATHS) rect(p[0], p[1], p[2], p[3], '#8d8778');
  rect(-13, 13, -13, 13, '#a9a292'); rect(-92, -42, -47, -41, '#3a3f45');
  for (const b of AABB) if ((b[1] - b[0]) * (b[3] - b[2]) > 30) rect(b[0], b[1], b[2], b[3], '#2b3a33');
  rect(-23, 23, -77, -47, '#2f8f45'); rect(44, 80, -29, -7, '#2f8f45');
  for (const a of AREAS) { const [px, pz] = toMap(...a.door); x.fillStyle = '#ffb21c'; x.beginPath(); x.arc(px, pz, 7, 0, 7); x.fill(); x.fillStyle = '#1a1204'; x.font = '900 10px Barlow,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(a.short[0], px, pz + .5); }
  mapBase = c;
}
function drawMap() {
  mx.drawImage(mapBase, 0, 0);
  const dot = (e, col, r) => { const [px, pz] = toMap(e.x, e.z); mx.fillStyle = col; mx.beginPath(); mx.arc(px, pz, r, 0, 7); mx.fill(); };
  for (const f of fans) if (people.st[f.i].vis) dot(f, 'rgba(242,245,238,.45)', 2.5);
  dot(friend, '#ec4d55', 5);
  const [px, pz] = toMap(me.x, me.z);
  mx.save(); mx.translate(px, pz); mx.rotate(-me.ry + Math.PI); mx.fillStyle = '#fff'; mx.strokeStyle = '#06100b'; mx.lineWidth = 2;
  mx.beginPath(); mx.moveTo(0, -9); mx.lineTo(6.5, 6); mx.lineTo(0, 2.5); mx.lineTo(-6.5, 6); mx.closePath(); mx.stroke(); mx.fill(); mx.restore();
}
mapC.addEventListener('click', ev => {
  const r = mapC.getBoundingClientRect(), x = MAPB.x0 + (ev.clientX - r.left) / r.width * (MAPB.x1 - MAPB.x0), z = MAPB.z0 + (ev.clientY - r.top) / r.height * (MAPB.z1 - MAPB.z0);
  let best = null, bd = 1e9; for (const a of AREAS) { const d = Math.hypot(a.door[0] - x, a.door[1] - z); if (d < bd) { bd = d; best = a; } }
  if (best) goTo(best);
});

/* ---------- día de partido, visita, foto, estadio ---------- */
const BUS = { t: null };
function setMD(on, quiet) {
  ST.md = on;
  FLOOD_MAT.color.set(on ? '#ffffff' : '#30353b'); FLOOD_HALOS.forEach(h => { h.visible = on; });
  decoG.visible = on; $('#tMd').textContent = on ? 'Día de partido: sí' : 'Día de partido: no'; $('#tMd').classList.toggle('on', on);
  sbIdle();
  if (on && !quiet) { BUS.t = 0; busG.position.x = -98; toast('Día de partido: focos encendidos, la afición va al estadio y llega el autobús', 3200); }
  if (!on) { BUS.t = null; busG.position.x = -49; for (const f of fans) { if (f.inside > 0) { f.inside = 0; const [x, z] = NODES[pick(SPAWN)]; f.x = x; f.z = z; people.st[f.i].vis = mode === 'city'; } f.path = []; f.onArrive = null; } }
}
function tickBus(dt) {
  if (BUS.t == null) return;
  BUS.t += dt; const u = clamp(BUS.t / 7, 0, 1);
  busG.position.x = lerp(-98, -49, 1 - (1 - u) ** 3);
  if (u >= 1) { BUS.t = null; if (mode === 'city' && T > 3) { SFX.honk(); toast('Ha llegado el autobús del equipo', 2000); } }
}
async function setVisit(on) {
  await fadeTo(); closeSheet();
  ST.visit = on; PAL.uVisit.value = on ? 1 : 0;
  $('#club h1').textContent = on ? 'CIUDAD DE TU AMIGO' : 'CIUDAD DEPORTIVA';
  $('#crest').setAttribute('fill', on ? '#b8282f' : '#1f8a4c');
  $('#tVisit').textContent = on ? 'Volver a tu ciudad' : 'Visitar a tu amigo';
  me.x = 0; me.z = 15; me.ry = Math.PI; me.path = []; camS.yaw = 0; camS.yawT = null;
  friend.x = 0; friend.z = 9.2; friend.path = []; friend.wait = 6; friend.ry = 0; friend.greet = on ? 3.5 : 0;
  setTag(tagFriend, on ? 'Tu amigo · Anfitrión' : 'Tu amigo', '#d93b3b');
  refreshShowcase(); sbIdle();
  fadeIn();
  toast(on ? 'Estás en la ciudad de tu amigo. En el juego real le verías moverse en directo si está conectado.' : 'De vuelta en tu ciudad', 3600);
}
function photo() {
  renderer.render(scene, camera);
  let url; try { url = cv.toDataURL('image/jpeg', .9); } catch (e) { return toast('No se pudo hacer la foto'); }
  SFX.shutter();
  openSheet(`${head('', 'Modo foto', 'Tu foto')}<img class="shot" src="${url}" alt="Captura de la ciudad deportiva"><p class="note">Mantén pulsada la foto para guardarla o compartirla en el grupo.</p><div class="acts"><button type="button" class="ghost" data-k="close">Cerrar</button></div>`);
}
function setLevel(l) { ST.level = l; lvl2G.visible = l >= 2; lvl3G.visible = l >= 3; animCrowd(0, true); }
async function upgradeStadium() {
  closeSheet(); const next = ST.level % 3 + 1;
  await fadeTo(); setLevel(next);
  me.x = 0; me.z = -24; me.path = []; me.ry = Math.PI; camS.yaw = .35; camS.yawT = null; camS.pitch = .5; camS.dist = 34; camS.tx = me.x; camS.tz = me.z;
  fadeIn(); SFX.coin();
  toast(next === 1 ? 'Estadio de vuelta al nivel 1 (para que veas la diferencia)' : next === 2 ? 'Nivel 2: cubiertas en las gradas laterales · 18.000 asientos' : 'Nivel 3: segundo anfiteatro y videomarcadores · 26.000 asientos', 3800);
}

/* ---------- partido ---------- */
const players = new People(23); players.visible = false;
const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(.24, 1), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#4a4a4a', flatShading: true }));
ball.castShadow = true; ball.visible = false; scene.add(ball);
let crowd = null;
function buildCrowd() {
  const sel = SEATS.filter(s => s[5] || Math.random() < .72);
  const torso = new THREE.InstancedMesh(new THREE.BoxGeometry(.56, .62, .34), PMAT, sel.length);
  const headM = new THREE.InstancedMesh(new THREE.BoxGeometry(.4, .4, .38), PMAT, sel.length);
  const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, .55, .2), PMAT, sel.length);
  sel.forEach(([, , , , side], i) => {
    const away = side === 'E' && Math.random() < .85;
    _c.set(away ? (Math.random() < .5 ? '#d93b3b' : '#1c1c1c') : pick(['#1f9d55', '#f2f5ee', '#1f9d55', '#2a2f35', '#ffb21c'])); torso.setColorAt(i, _c); arms.setColorAt(i, _c);
    _c.set(pick(SKIN)); headM.setColorAt(i, _c);
  });
  [torso, headM, arms].forEach(m => { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); });
  crowd = { sel, torso, head: headM, arms, ph: sel.map(() => Math.random() * 6), away: sel.map(s => s[4] === 'E') };
  animCrowd(0, true);
}
const _cq = new THREE.Quaternion();
function animCrowd(t, force) {
  const c = crowd; if (!c) return;
  const cel = M.cele > 0 ? M.celeTeam : -1, live = mode === 'match' || mode === 'celeb';
  for (let i = 0; i < c.sel.length; i++) {
    const [x, y, z, ry, , up] = c.sel[i];
    if (up && ST.level < 3) { c.torso.setMatrixAt(i, ZERO); c.head.setMatrixAt(i, ZERO); c.arms.setMatrixAt(i, ZERO); continue; }
    const hot = cel === 2 || cel === (c.away[i] ? 1 : 0);
    const j = hot ? Math.max(0, Math.sin(t * 9 + c.ph[i])) * .55 : (live ? Math.max(0, Math.sin(t * 2.2 + c.ph[i])) * .05 : 0);
    _cq.setFromAxisAngle(UP, ry);
    _m.compose(_p.set(x, y + .38 + j, z), _cq, ONE); c.torso.setMatrixAt(i, _m);
    _m.compose(_p.set(x, y + .9 + j, z), _cq, ONE); c.head.setMatrixAt(i, _m);
    if (hot) { _m.compose(_p.set(x, y + 1.15 + j, z), _cq, ONE); c.arms.setMatrixAt(i, _m); } else c.arms.setMatrixAt(i, ZERO);
  }
  c.torso.instanceMatrix.needsUpdate = c.head.instanceMatrix.needsUpdate = c.arms.instanceMatrix.needsUpdate = true;
  if (force) c.torso.instanceColor.needsUpdate = c.head.instanceColor.needsUpdate = c.arms.instanceColor.needsUpdate = true;
}
const CONF_N = 360;
const confG = new THREE.BufferGeometry(), confP = new Float32Array(CONF_N * 3), confV = new Float32Array(CONF_N * 3), confCol = new Float32Array(CONF_N * 3);
confG.setAttribute('position', new THREE.BufferAttribute(confP, 3)); confG.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
const confetti = new THREE.Points(confG, new THREE.PointsMaterial({ size: .35, vertexColors: true }));
confetti.visible = false; confetti.frustumCulled = false; scene.add(confetti);
function burst(cx, cy, cz, sp = 1, cols = ['#ffb21c', '#f2f5ee', '#1f9d55', '#ec4d55'], n = CONF_N) {
  for (let i = n; i < CONF_N; i++) { confP[i * 3 + 1] = -500; confV.fill(0, i * 3, i * 3 + 3); }
  for (let i = 0; i < n; i++) { confP.set([cx + rnd(-1, 1) * Math.max(1, sp * 3), cy, cz + rnd(-1, 1) * Math.max(1, sp * 3)], i * 3); confV.set([rnd(-7, 7) * sp, rnd(6, 15) * (sp < 1 ? .6 : 1), rnd(-7, 7) * sp], i * 3); _c.set(cols[i % cols.length]); confCol.set([_c.r, _c.g, _c.b], i * 3); }
  confG.attributes.color.needsUpdate = true; confetti.visible = true; confetti.userData.t = 3.5;
}
function tickConfetti(dt) {
  if (!confetti.visible) return;
  for (let i = 0; i < CONF_N; i++) { confV[i * 3 + 1] -= 14 * dt; confV[i * 3] *= .99; confV[i * 3 + 2] *= .99; confP[i * 3] += confV[i * 3] * dt; confP[i * 3 + 1] = confP[i * 3 + 1] < -100 ? -500 : Math.max(.1, confP[i * 3 + 1] + Math.max(confV[i * 3 + 1], -3) * dt); confP[i * 3 + 2] += confV[i * 3 + 2] * dt; }
  confG.attributes.position.needsUpdate = true;
  if ((confetti.userData.t -= dt) <= 0) confetti.visible = false;
}
const FW_N = 900;
const fwG = new THREE.BufferGeometry(), fwP = new Float32Array(FW_N * 3).fill(-500), fwV = new Float32Array(FW_N * 3), fwC0 = new Float32Array(FW_N * 3), fwC = new Float32Array(FW_N * 3), fwL = new Float32Array(FW_N);
fwG.setAttribute('position', new THREE.BufferAttribute(fwP, 3)); fwG.setAttribute('color', new THREE.BufferAttribute(fwC, 3));
const fireworks = new THREE.Points(fwG, new THREE.PointsMaterial({ size: .7, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
fireworks.frustumCulled = false; fireworks.visible = false; scene.add(fireworks);
let fwNext = 0;
function firework(x, y, z, col) {
  _c.set(col); SFX.pop();
  for (let k = 0; k < 110; k++) {
    const i = fwNext; fwNext = (fwNext + 1) % FW_N;
    const th = Math.random() * Math.PI * 2, ph = Math.acos(rnd(-1, 1)), sp = rnd(7, 11);
    fwP.set([x, y, z], i * 3); fwV.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], i * 3);
    fwC0.set([_c.r, _c.g, _c.b], i * 3); fwL[i] = rnd(1.2, 1.8);
  }
  fireworks.visible = true;
}
function tickFireworks(dt) {
  if (!fireworks.visible) return;
  let alive = 0;
  for (let i = 0; i < FW_N; i++) {
    if (fwL[i] <= 0) continue; alive++;
    fwL[i] -= dt; fwV[i * 3 + 1] -= 5 * dt; for (let k = 0; k < 3; k++) { fwV[i * 3 + k] *= .985; fwP[i * 3 + k] += fwV[i * 3 + k] * dt; }
    const f = Math.max(0, fwL[i] / 1.5); fwC[i * 3] = fwC0[i * 3] * f; fwC[i * 3 + 1] = fwC0[i * 3 + 1] * f; fwC[i * 3 + 2] = fwC0[i * 3 + 2] * f;
    if (fwL[i] <= 0) fwP[i * 3 + 1] = -500;
  }
  fwG.attributes.position.needsUpdate = fwG.attributes.color.needsUpdate = true;
  if (!alive) fireworks.visible = false;
}

const FORM = [[-21.3, 0], [-14, -10], [-14, -3.6], [-14, 3.6], [-14, 10], [-5, -10], [-5, -3.5], [-5, 3.5], [-5, 10], [3, -3.2], [3, 3.2]];
const M = { t: 0, dur: 150, score: [0, 0], pl: [], b: { x: 0, z: 0, y: .24, owner: null, fly: null }, cele: 0, celeTeam: -1, cam: 'palco', yawOff: 0, decide: 0, tackle: 0, end: false, camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), ref: { x: -4, z: 6, ry: 0, ph: 0, amp: 0 } };
const W = (x, z) => [x, Z + z];
function mSetup() {
  M.pl = [];
  for (const team of [0, 1]) FORM.forEach(([fx, fz], k) => {
    const s = team ? -1 : 1, i = team * 11 + k;
    M.pl.push({ i, team, k, gk: k === 0, bx: fx * s, bz: fz * s, x: fx * s, z: fz * s, ry: 0, ph: rnd(0, 6), amp: 0, dive: 0, up: 0 });
    const base = { skin: SKIN[(i * 7) % 5], hair: HAIR[(i * 3) % 5], eye: '#141414' };
    players.colors(i, k === 0 ? { ...base, shirt: team ? '#3a7bd5' : '#f5d238', pants: '#151515', shoe: '#151515' } : team ? { ...base, shirt: '#d93b3b', pants: '#151515', shoe: '#f2f5ee' } : { ...base, shirt: '#1f9d55', pants: '#f2f5ee', shoe: '#151515' });
    Object.assign(players.st[i], { opt: { crest: i % 7 === 3, long: i % 9 === 5 }, cap: false, base: 0, head: 0, roll: 0, seat: 0, kick: 0 });
  });
  players.colors(22, { shirt: '#111', pants: '#111', skin: SKIN[1], hair: HAIR[2], shoe: '#111', eye: '#141414' });
  M.ref = { x: -4, z: 6, ry: 0, ph: 0, amp: 0 };
}
/* ---------- partido real: lo calcula el motor del juego y lo coreografía el director del visor ---------- */
const ENG = window.ENG, MV = window.MV;
const SXF = 46 / 105, SZF = 30 / 68;
const GKX = 6.4 / 7.32; // la portería del estadio es más grande que la escala del campo: cerca del área se estira el ancho para que los tiros fuera salgan fuera
const nearGoal = x => { const dl = Math.min(x, 105 - x); return dl >= 9 ? 0 : dl <= 0 ? 1 : (f => f * f * (3 - 2 * f))((9 - dl) / 9); };
function latMap(dy, f) {
  if (!f) return dy * SZF; const a = Math.abs(dy), base = a * SZF;
  const g = a <= 5 ? a * GKX : a < 12 ? 5 * GKX + (a - 5) * ((12 * SZF - 5 * GKX) / 7) : base;
  return Math.sign(dy) * (base + (g - base) * f);
}
const fw = (x, y) => [(x - 52.5) * SXF, Z + latMap(y - 34, nearGoal(x))];
const ballH = (x, z) => z * (.62 + (2.3 / 2.44 - .62) * nearGoal(x));
const mp = new People(32); mp.visible = false;
const REFI = 31, TUN = [-9.5, Z + 19.2];
const RM = { tl: null, m: null, mot: null, r: 0, speed: 1, phase: 'off', cer: 0, cam: 'palco', bi: 0, ci: 0, ki: 0, end: false, pmap: {}, walk: [], ref: { x: 0, z: Z + 4, ry: 0, ph: 0, amp: 0 }, refW: null, lastMin: -1, kickSnd: 0 };
const XAX = new THREE.Vector3(1, 0, 0);
/* dorsales: atlas de números 0-99 aplicado con un plano instanciado en la espalda */
const numIM = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 78px ${DISP}`; x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.35)'; x.fillStyle = '#fff';
  for (let n = 0; n < 100; n++) { const cx = (n % 10) * 102.4 + 51.2, cy = Math.floor(n / 10) * 102.4 + 54; if (n) { x.strokeText(String(n), cx, cy); x.fillText(String(n), cx, cy); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const g = new THREE.PlaneGeometry(.46, .46); g.rotateY(Math.PI);
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .4, depthWrite: false });
  mat.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aNum;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + vec2(mod(aNum, 10.0), 9.0 - floor(aNum / 10.0))) / 10.0;'); };
  const m = new THREE.InstancedMesh(g, mat, 32); m.frustumCulled = false; m.visible = false;
  m.geometry.setAttribute('aNum', new THREE.InstancedBufferAttribute(new Float32Array(32), 1));
  scene.add(m); return m;
})();
const _N = new THREE.Matrix4().makeTranslation(0, 1.26, -.2), _N2 = new THREE.Matrix4();
function updNumbers() {
  for (let i = 0; i < 32; i++) {
    const s = mp.st[i];
    if (!s.vis || !s.num) { numIM.setMatrixAt(i, ZERO); continue; }
    baseMatrix(s, _B); _N2.multiplyMatrices(_B, _N); numIM.setMatrixAt(i, _N2);
  }
  numIM.instanceMatrix.needsUpdate = true;
}
const KIT = { c: [['#1f9d55', '#f2f5ee'], ['#d93b3b', '#151515']], gk: ['#f5d238', '#3a7bd5'] };
function hexD(a, b) { const f = h => { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }; const x = f(a), y = f(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
function setKits(H, A) {
  const h = [H[0], H[1]]; let a = [A[0], A[1]];
  if (hexD(h[0], a[0]) < 120) a = [A[1], A[0]];
  if (hexD(h[0], a[0]) < 120) a = hexD(h[0], '#ffffff') > 200 ? ['#f2f2f2', '#222222'] : ['#1b1b1b', '#ffffff'];
  KIT.c = [h, a];
  const PAL = ['#facc15', '#22d3ee', '#a3e635', '#f97316', '#e879f9', '#f43f5e', '#111111', '#ffffff'], far = av => PAL.map(c => [c, Math.min(...av.map(x => hexD(c, x)))]).sort((p, q) => q[1] - p[1])[0][0];
  const g0 = far([h[0], a[0], h[1], a[1]]); KIT.gk = [g0, far([h[0], a[0], g0])];
}
const lum = c => { const h = String(c).replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16) || 0; return ((n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11); };
function kitFor(p) {
  const h = ENG.hash(p.id) >>> 0, base = { skin: SKIN[h % 5], hair: HAIR[(h >>> 3) % 5], eye: '#141414' };
  if (p.pos === 'POR') { const g = KIT.gk[p.s ? 1 : 0]; return { ...base, shirt: g, pants: '#151515', shoe: '#151515', sleeve: g, numc: lum(g) > 150 ? '#151515' : '#ffffff' }; }
  const [sh, tr] = KIT.c[p.s ? 1 : 0];
  return { ...base, shirt: sh, stripe: tr, pants: lum(sh) > 150 ? '#151515' : tr, shoe: '#151515', numc: lum(sh) > 150 ? '#151515' : '#ffffff', opt: { stripe: true } };
}
function realMatch() {
  const seed = 'cd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const sq = ENG.draft(2, seed);
  const teams = [0, 1].map(i => ({ id: 't' + i, idx: i, name: ['Tu equipo', 'Tu amigo'][i], short: ['TÚ', 'AMI'][i], colors: [['#1f9d55', '#f2f5ee'], ['#d93b3b', '#151515']][i], owner: 'u' + i, squad: sq[i], lineup: null, tac: { ment: 'equ', press: 'med', est: 'mix' }, xp: {}, stadium: 2, ledger: [] }));
  const cfg = { name: 'Liga de Amigos', n: 2, seed, season: 1, hour: '21:00', firstKick: Date.now(), forcedAt: {}, started: true };
  const fr = ENG.simulateFriendly(cfg, teams, 0, 1, 1, [], seed);
  return { m: fr.m, tl: MV.build(fr.m) };
}
function cerSetup() {
  const T = RM.tl, sides = [0, 1].map(s => T.all.filter(p => p.s === s && p.from < 0));
  RM.walk = [];
  sides.forEach((list, s) => {
    list.sort((a, b) => (a.pos === 'POR' ? -1 : 0) - (b.pos === 'POR' ? -1 : 0) || a.num - b.num);
    list.forEach((p, k) => {
      const A = T.TR[p.i], [kx, kz] = fw(A[0], A[1]), lx = s ? 1.4 + k * 1.15 : -1.4 - k * 1.15, col = TUN[0] + (s ? .75 : -.75);
      RM.walk.push({ p, s, i: p.i, x: col, z: TUN[1] + .5, t0: 1.6 + k * .62, path: [[col, Z + 11], [lx, Z + 4.3]], kick: [kx, kz], done: false, ph: rnd(0, 6), ry: Math.PI });
    });
  });
  RM.refW = { x: TUN[0], z: TUN[1] + .5, t0: .6, path: [[TUN[0], Z + 11], [0, Z + 4.3]], kick: [-4, Z + 7], ph: 0, ry: Math.PI };
}
function walkerStep(w, tx, tz, sp, dt) {
  const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
  if (d < .12) return true;
  const v = Math.min(sp * dt, d); w.x += dx / d * v; w.z += dz / d * v; w.ry = lerpAngle(w.ry, Math.atan2(dx, dz), Math.min(1, dt * 8)); w.ph += dt * sp * 2.2; w.mv = sp;
  return false;
}
const CER_END = 25;
function tickCeremony(dt) {
  RM.cer += dt; const c = RM.cer, disperse = c >= 19;
  const all = [...RM.walk.map(w => [w, mp.st[w.i]]), [RM.refW, mp.st[REFI]]];
  for (const [w, s] of all) {
    w.mv = 0;
    if (c < w.t0) { s.vis = false; continue; }
    s.vis = true;
    if (!disperse) { if (w.path.length) { if (walkerStep(w, w.path[0][0], w.path[0][1], 2.3, dt)) w.path.shift(); } else w.ry = lerpAngle(w.ry, 0, Math.min(1, dt * 4)); }
    else if (walkerStep(w, w.kick[0], w.kick[1], 4.4, dt)) w.ry = lerpAngle(w.ry, w.s ? -Math.PI / 2 : Math.PI / 2, Math.min(1, dt * 4));
    const wave = c > 15.5 && c < 18.2 && !w.path.length && !disperse;
    Object.assign(s, { x: w.x, z: w.z, y: 0, ry: w.ry, ph: w.ph, amp: w.mv ? (w.mv > 3 ? .7 : .4) : 0, up: wave && w !== RM.refW ? .45 + Math.sin(c * 9 + (w.i || 0)) * .35 : 0, upR: undefined, roll: 0, lean: 0, kick: 0 });
  }
  M.cele = c > 2 && c < 14 ? 1 : 0; M.celeTeam = 2;
  // cámara: túnel, fila de los dos equipos y vuelta al palco
  if (c < 8) { camV.set(-3.5, 2.6, Z + 9.5); lookV.set(TUN[0], 1.5, TUN[1] - 2); }
  else if (c < 14) { camV.set(lerp(-3.5, 0, (c - 8) / 6), 4.2, Z + 12); lookV.set(-4, 1.3, Z + 5); }
  else if (c < 19) { const u = (c - 14) / 5, xx = lerp(-11, 11, u); camV.set(xx, 2.3, Z + 9.6); lookV.set(xx, 1.5, Z + 4.3); }
  else { camV.set(0, 8.3, Z + 27.6); lookV.set(0, .4, Z - 2); }
  M.camPos.lerp(camV, Math.min(1, dt * (c < 19 ? 2.2 : 1.4))); M.camLook.lerp(lookV, Math.min(1, dt * 2.2));
  camera.position.copy(M.camPos); camera.lookAt(M.camLook); aimSun(0, Z);
  if (c > 1 && !RM.roared) { RM.roared = true; SFX.roar(6, .5); }
  if (c >= CER_END) startPlay();
}
function startPlay() {
  RM.phase = 'play'; RM.r = 0; M.cele = 0; ball.visible = true; SFX.whistle();
  $('#mskip').style.display = 'none'; $('#mspd').style.display = RM.live ? 'none' : '';
  for (let i = 0; i < 32; i++) mp.st[i].vis = false;
  RM.ref.x = -4; RM.ref.z = Z + 7;
}
function evName(id) { try { return ENG.player(id).name; } catch (e) { return ''; } }
function goalBanner(b) {
  const g = $('#goal'), mine = b.s === 0;
  g.innerHTML = `¡GOOOL!<small>${evName(b.p)}${b.a ? ` · asistencia de ${evName(b.a)}` : ''}</small>`; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on');
  setTimeout(() => g.classList.remove('on'), 3600 / Math.max(1, RM.speed * .7));
  const [bx, bz] = fw(mine ? 100 : 5, 34); burst(bx, 2, bz, 1, [...KIT.c[mine ? 0 : 1], '#ffb21c']);
  M.cele = 4; M.celeTeam = b.s; SFX.roar(3.4, .55); SFX.net(); netHit(ball.position.x, ball.position.y, ball.position.z);
}
const DIVE_SGN = 1;
function tickReal(dt) {
  if (RM.phase === 'cer') return tickCeremony(dt);
  const sp = RM.end ? 1 : RM.speed;
  RM.r = Math.min(MV.LIVE_S, RM.live ? Math.max(RM.r, (Date.now() - RM.live) / 1000) : RM.r + dt * sp);
  const T = RM.tl, smp = MV.sample(T, RM.r), st = RM.mot.step(smp, dt * sp);
  for (let i = 0; i < REFI; i++) mp.st[i].vis = false;
  for (const o of st) {
    const p = RM.pmap[o.id]; if (!p || p.i >= REFI) continue;
    const s = mp.st[p.i], [x, z] = fw(o.x, o.y), v = o.sp || 0, run = v > 2.6;
    s.vis = true; s.x = x; s.z = z; s.ry = Math.atan2(Math.cos(o.face), Math.sin(o.face)); s.ph = o.ph;
    s.amp = run ? clamp(v / 7.5, .5, 1) * .95 : v > .35 ? .32 : 0; s.lean = run ? clamp(v / 8, 0, 1) * .22 : 0;
    s.y = run ? Math.abs(Math.sin(o.ph)) * .07 : 0; s.up = 0; s.upR = undefined; s.kick = 0; s.roll = 0;
    if (o.act === 'kick') s.kick = Math.sin(clamp((RM.r - smp.kt) / .45, 0, 1) * Math.PI) * 1.5;
    else if (o.act === 'cheer') { s.up = 1; s.y = Math.max(0, Math.sin(T0() * 9 + p.i)) * .6; s.amp = 0; s.lean = 0; }
    if (o.down || o.act === 'slide') { s.roll = 1.45; s.y = .3; s.amp = 0; s.lean = 0; }
    if (o.act === 'dive' && o.dive) { const k = o.dive.k; s.roll = o.dive.lat * DIVE_SGN * 1.35 * k; s.y = .12 + Math.sin(Math.min(1, k * 1.2) * Math.PI) * .5 + (k >= 1 ? .1 : 0); s.up = 1; s.amp = 0; s.lean = 0; s.kick = 0; }
  }
  const [bx, bz] = fw(smp.x, smp.y); ball.position.set(bx, .24 + ballH(smp.x, smp.z), bz); if (!smp.own) ball.rotation.x += .25 * sp;
  // árbitro: sigue la jugada a distancia
  const rf = RM.ref, rtx = clamp(bx - 6, -19, 19), rtz = clamp(bz + 5.5, Z - 13, Z + 13), rdx = rtx - rf.x, rdz = rtz - rf.z, rd = Math.hypot(rdx, rdz);
  if (rd > .6) { const v = Math.min(4 * sp, rd * 1.5) * dt; rf.x += rdx / rd * v; rf.z += rdz / rd * v; rf.ry = Math.atan2(rdx, rdz); rf.ph += dt * 6 * sp; rf.amp = .6; } else { rf.amp *= .9; rf.ry = lerpAngle(rf.ry, Math.atan2(bx - rf.x, bz - rf.z), Math.min(1, dt * 4)); }
  Object.assign(mp.st[REFI], { vis: true, x: rf.x, z: rf.z, y: 0, ry: rf.ry, ph: rf.ph, amp: rf.amp, lean: rf.amp > .3 ? .12 : 0, up: 0, kick: 0, roll: 0 });
  // incidencias, comentarios y sonidos
  while (RM.bi < T.banners.length && T.banners[RM.bi].t <= RM.r) {
    const b = T.banners[RM.bi++];
    if (b.type === 'goal') goalBanner(b);
    else if (b.type === 'save') { toast(`¡Paradón de ${evName(b.gk)}!`, 1600); SFX.uy(); }
    else if (b.type === 'miss' || b.type === 'pal') { toast(b.type === 'pal' ? '¡Al palo!' : '¡Uyyy! Fuera por poco', 1500); SFX.uy(); }
    else if (b.type === 'roja') { toast(`Tarjeta roja para ${evName(b.p)}`, 2200); SFX.whistle(); }
    else if (b.type === 'pen') { toast('¡Penalti!', 1800); SFX.whistle(); }
    else if (b.type === 'half') { toast('Descanso', 2200); SFX.whistle(); }
    else if (b.type === 'sub') toast(`Cambio: entra ${evName(b.p)}`, 2000);
  }
  while (RM.ci < T.comm.length && T.comm[RM.ci].t <= RM.r) { const c = T.comm[RM.ci++]; const el = $('#mcomm'); el.textContent = c.txt; el.classList.toggle('imp', !!c.imp); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  while (RM.ki < T.kicks.length && T.kicks[RM.ki].t <= RM.r) { const k = T.kicks[RM.ki++]; if (T0() - RM.kickSnd > .12) { RM.kickSnd = T0(); k.shot ? SFX.kick() : SFX.pass(); } }
  if (M.cele > 0) M.cele -= dt;
  if ((chantT -= dt) <= 0) { chantT = rnd(24, 42); SFX.chant(); }
  $('#mown').textContent = smp.own ? evName(smp.own) : '';
  if (smp.minute !== RM.lastMin) { RM.lastMin = smp.minute; mminEl.textContent = smp.minute + "'"; if (smp.minute % 5 === 0 || smp.minute === 1) sbDraw(RM.lbl, `${smp.score[0]}  -  ${smp.score[1]}`, (RM.tl && (RM.htT ??= (RM.tl.banners.find(b => b.type === 'half') || { t: -99, d: 0 })) && RM.r >= RM.htT.t && RM.r < RM.htT.t + RM.htT.d ? 'DESCANSO' : `MINUTO ${smp.minute}'`)); }
  const sc = `${smp.score[0]} - ${smp.score[1]}`;
  if ($('#msc').textContent !== sc) { $('#msc').textContent = sc; sbDraw(RM.lbl, sc.replace('-', ' - '), (RM.tl && (RM.htT ??= (RM.tl.banners.find(b => b.type === 'half') || { t: -99, d: 0 })) && RM.r >= RM.htT.t && RM.r < RM.htT.t + RM.htT.d ? 'DESCANSO' : `MINUTO ${smp.minute}'`)); }
  stadiumCam(dt, bx, bz - Z, false);
  if (RM.r >= MV.LIVE_S - .01 && !RM.end) endMatch();
}
const T0 = () => T;
const mminEl = $('#mmin');
function stadiumOn() {
  FLOOD_MAT.color.set('#ffffff'); FLOOD_HALOS.forEach(h => { h.visible = true; });
  for (const f of fans) people.st[f.i].vis = false;
  people.st[ME].vis = people.st[FRIEND].vis = false; tagMe.visible = tagFriend.visible = false;
  cityUI(false); rotCheck(true);
}
async function enterMatch(ext) {
  await fadeTo();
  resetModes();
  let R;
  try { R = ext ? { m: ext.m, tl: MV.build(ext.m) } : realMatch(); } catch (e) { console.error(e); fadeIn(); return toast('No se pudo generar el partido: ' + e.message, 4000); }
  mode = 'match'; musicForMode(); chantT = 12; M.end = false; M.cele = 0; M.celeTeam = -1; M.yawOff = 0; M.cam = 'palco';
  Object.assign(RM, { m: R.m, tl: R.tl, mot: MV.Motion(R.tl), r: 0, speed: 1, phase: 'cer', cer: 0, bi: 0, ci: 0, ki: 0, end: false, pmap: {}, lastMin: -1, roared: false, live: ext && ext.live ? ext.live : 0, ext: ext || null, htT: null });
  if (ext) { setKits(ext.H.colors, ext.A.colors); RM.lbl = `${ext.H.short}  vs  ${ext.A.short}`; RM.names = [ext.H.name, ext.A.name]; }
  else { KIT.c = [['#1f9d55', '#f2f5ee'], ['#d93b3b', '#151515']]; KIT.gk = ['#f5d238', '#3a7bd5']; RM.lbl = 'TÚ  vs  TU AMIGO'; RM.names = ['tu equipo', 'tu amigo']; }
  { const tt = document.querySelectorAll('#mhud .t'), sh = ext ? [ext.H.short, ext.A.short] : ['TÚ', 'AMIGO']; tt[0].innerHTML = `<i style="background:${KIT.c[0][0]}"></i>`; tt[0].append(sh[0]); tt[1].textContent = sh[1]; tt[1].insertAdjacentHTML('beforeend', `<i style="background:${KIT.c[1][0]}"></i>`); }
  applyTL(R.tl, true);
  mp.colors(REFI, { shirt: '#111', pants: '#111', skin: SKIN[1], hair: HAIR[2], shoe: '#111', eye: '#141414', stripe: '#ffb21c' }); mp.st[REFI].opt = { bald: true };
  ENTER_REST();
}
function applyTL(tl, reset) {
  const nums = numIM.geometry.attributes.aNum;
  if (reset) for (let i = 0; i < 32; i++) { mp.st[i].vis = false; mp.st[i].num = 0; }
  RM.pmap = {};
  for (const p of tl.all) {
    if (p.i >= REFI) continue; RM.pmap[p.id] = p;
    const k = kitFor(p); mp.colors(p.i, k); const hh = ENG.hash(p.id) >>> 0; mp.st[p.i].opt = { ...(k.opt || {}), crest: hh % 9 === 1, long: hh % 11 === 4, bald: hh % 13 === 6 };
    mp.st[p.i].num = p.num; nums.setX(p.i, Math.min(99, p.num)); _c.set(k.numc); numIM.setColorAt(p.i, _c);
  }
  nums.needsUpdate = true; numIM.instanceColor.needsUpdate = true;
}
function ENTER_REST() {
  cerSetup(); ball.visible = true; ball.position.set(0, .24, Z);
  stadiumOn(); mp.visible = true; numIM.visible = true; celG.visible = false;
  $('#mhud').classList.add('on'); $('#mctl').classList.add('on'); $('#mcomm').classList.add('on'); $('#mcam').textContent = 'Cámara TV';
  $('#mskip').style.display = ''; $('#mspd').style.display = 'none'; $('#mspd').textContent = 'x1';
  $('#msc').textContent = '0 - 0'; mminEl.textContent = "0'"; $('#mcomm').textContent = 'Los equipos saltan al campo…'; $('#mown').textContent = '';
  sbDraw(RM.lbl, '0  -  0', 'SALEN LOS EQUIPOS');
  M.camPos.set(-3.5, 2.6, Z + 9.5); M.camLook.set(TUN[0], 1.5, TUN[1] - 2); ambient(true);
  const ext = RM.ext, r0 = RM.live ? (Date.now() - RM.live) / 1000 : ext ? ext.startR || 0 : 0;
  if (r0 > 3) { // ya empezado: directo al minuto que toca, sin repetir lo pasado
    for (const w of [...RM.walk, RM.refW]) { w.x = w.kick[0]; w.z = w.kick[1]; w.path = []; }
    startPlay(); RM.r = Math.min(MV.LIVE_S - .5, r0); const T = RM.tl;
    while (RM.bi < T.banners.length && T.banners[RM.bi].t <= RM.r) RM.bi++;
    while (RM.ci < T.comm.length && T.comm[RM.ci].t <= RM.r) RM.ci++;
    while (RM.ki < T.kicks.length && T.kicks[RM.ki].t <= RM.r) RM.ki++;
    M.camPos.set(0, 8.3, Z + 27.6); M.camLook.set(0, .4, Z - 2);
  }
  if (RM.live) $('#mspd').style.display = 'none';
  fadeIn();
}
function endMatch() {
  RM.end = true; SFX.whistleEnd();
  const a = RM.m.hg, b = RM.m.ag, res = RM.ext ? (a > b ? 'Gana ' + RM.names[0] : a < b ? 'Gana ' + RM.names[1] : 'Empate: ¡a penaltis! Vuelve al juego para la tanda') : a > b ? 'Has ganado' : a < b ? 'Ha ganado tu amigo' : 'Empate';
  sbDraw('FINAL', `${a}  -  ${b}`, res.toUpperCase());
  const mvp = RM.m.mvp ? `<li><b>Mejor jugador</b> · ${evName(RM.m.mvp)}</li>` : '';
  const goals = RM.tl.goals.map(g => `<li>${g.m}' · ${evName(g.p)} <span class="note">(${RM.names[g.s ? 1 : 0]})</span></li>`).join('');
  setTimeout(() => { if (mode !== 'match') return; openSheet(`${head('nav-liga', 'Final del partido', `${res} · ${a}-${b}`)}<p>${RM.ext ? 'Mismo partido y mismo resultado que en la liga: solo cambia cómo se ve.' : 'Este partido lo ha calculado el motor real del juego, con plantillas de verdad. Solo cambia cómo se ve.'}</p><ul>${goals}${mvp}</ul><div class="acts">${RM.ext ? '<button type="button" data-k="ereplay">Verlo otra vez</button><button type="button" class="ghost" data-k="eclose">Volver al juego</button>' : `${a > b ? '<button type="button" data-k="cel:liga">Celebrar el título</button>' : ''}<button type="button" data-k="again">Otro partido</button><button type="button" class="ghost" data-k="city">Volver a la ciudad</button>`}</div>`); }, 1500);
}
$('#mcam').addEventListener('click', () => { M.cam = M.cam === 'palco' ? 'tv' : 'palco'; $('#mcam').textContent = M.cam === 'palco' ? 'Cámara TV' : 'Palco'; });
$('#mexit').addEventListener('click', () => EMBED ? embedClose() : backToCity());
$('#mfoto').addEventListener('click', () => photo());
$('#mskip').addEventListener('click', () => { if (RM.phase !== 'cer') return; for (const w of [...RM.walk, RM.refW]) { w.x = w.kick[0]; w.z = w.kick[1]; w.path = []; } RM.cer = CER_END - .05; M.camPos.set(0, 8.3, Z + 27.6); M.camLook.set(0, .4, Z - 2); });
$('#mspd').addEventListener('click', () => { RM.speed = RM.speed === 1 ? 2 : RM.speed === 2 ? 4 : 1; $('#mspd').textContent = 'x' + RM.speed; });

/* ---------- celebración de títulos ---------- */
const COMP = {
  liga: { name: 'Liga', title: '¡CAMPEONES DE LIGA!', col: '#ffb21c', fw: ['#ffb21c', '#ffd36b', '#4bd474', '#f2f5ee'] },
  copa: { name: 'Copa', title: '¡CAMPEONES DE COPA!', col: '#f2f5ee', fw: ['#f2f5ee', '#ec4d55', '#ffb21c', '#9fd3ff'] },
  champions: { name: 'Champions', title: '¡CAMPEONES DE LA CHAMPIONS!', col: '#8fb8ff', fw: ['#8fb8ff', '#f2f5ee', '#3a7bd5', '#ffd36b'] }
};
const CEL = { kind: null, t: 0, cam: 'palco', trophy: null, board: null, nextFw: 0 };
function buildCeleb() {
  celG = group(false);
  blk(9, .7, 3.4, 0, 0, Z - .4, '#1c2723'); blk(9.2, .08, 3.6, 0, .7, Z - .4, '#ffb21c'); blk(5, .35, 1.6, 0, 0, Z + 1.8, '#1c2723');
  flush(celG);
  CEL.board = canvasPlane(14, 3.6, 1024, 264, celG); CEL.board.m.position.set(0, 3.5, Z - 3.1);
}
function celBoard(kind) {
  const { x, c, t } = CEL.board, C = COMP[kind];
  x.fillStyle = '#05080a'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = C.col; x.lineWidth = 10; x.strokeRect(8, 8, c.width - 16, c.height - 16);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = C.col; x.shadowColor = C.col; x.shadowBlur = 24;
  x.font = `900 132px ${DISP}`; x.fillText('CAMPEONES', 512, 116); x.shadowBlur = 0;
  x.fillStyle = '#f2f5ee'; x.font = `800 52px ${DISP}`; x.fillText(`${C.name.toUpperCase()} · TEMPORADA 1`, 512, 214);
  t.needsUpdate = true;
}
async function enterCeleb(kind) {
  await fadeTo();
  resetModes();
  mode = 'celeb'; musicForMode(); CEL.kind = kind; CEL.t = 0; CEL.cam = 'palco'; CEL.nextFw = .6; M.yawOff = 0;
  mSetup(); M.end = true; M.cele = 9999; M.celeTeam = 0;
  for (let i = 11; i < 23; i++) players.st[i].vis = false;
  const spots = [[-3.6, Z + .6], [-2.2, Z + .9], [2.2, Z + .9], [3.6, Z + .6], [-5.4, Z + 2.4], [-3.4, Z + 3.1], [-1.2, Z + 3.5], [1.2, Z + 3.5], [3.4, Z + 3.1], [5.4, Z + 2.4]];
  let si = 0;
  M.pl.forEach(p => {
    if (p.team) return; const s = players.st[p.i];
    Object.assign(s, { vis: true, ph: rnd(0, 6), amp: 0, ry: 0, roll: 0, upR: undefined });
    if (p.k === 9) { s.x = 0; s.z = Z - .3; s.cap = true; s.base = .7; } else { const [x, z] = spots[si++]; s.x = x; s.z = z; s.cap = false; s.base = z < Z + 1.2 ? .7 : 0; }
  });
  celBoard(kind); celG.visible = true;
  if (CEL.trophy) scene.remove(CEL.trophy);
  CEL.trophy = makeTrophy(kind); CEL.trophy.scale.setScalar(.5); scene.add(CEL.trophy);
  stadiumOn(); players.visible = true; ball.visible = false; animCrowd(0, true);
  sbDraw('TEMPORADA 1', 'CAMPEONES', COMP[kind].name.toUpperCase());
  const ct = $('#ctitle'); ct.textContent = COMP[kind].title; ct.style.color = COMP[kind].col; $('#csub').textContent = 'Tu equipo · visto desde el palco VIP';
  $('#celeb').classList.add('on'); $('#ccam').textContent = 'Cámara cerca';
  M.camPos.set(0, 8.3, Z + 27.6); M.camLook.set(0, 2, Z);
  ambient(true, .11); SFX.roar(4, .6);
  fadeIn();
}
function tickCeleb(dt) {
  CEL.t += dt; const t = CEL.t, cyc = t % 5, lift = cyc < .6 ? ease(cyc / .6) : cyc < 3.6 ? 1 : cyc < 4.2 ? 1 - ease((cyc - 3.6) / .6) : 0;
  if (cyc < dt * 1.5 && t > 1) { burst(0, 6, Z, 1.2, COMP[CEL.kind].fw); SFX.roar(3, .55); }
  M.pl.forEach(p => {
    if (p.team) return; const s = players.st[p.i];
    if (s.cap) { s.up = .35 + .65 * lift; s.y = s.base; s.amp = 0; s.head = -.3 * lift; }
    else { s.up = .5 + .5 * Math.max(0, Math.sin(t * 4 + p.i)); s.y = s.base + Math.max(0, Math.sin(t * 7 + p.i * 1.7)) * .7; s.ry = Math.sin(t * .8 + p.i) * .3; }
  });
  const cap = players.st[9];
  CEL.trophy.position.set(cap.x, cap.y + lerp(1.3, 2.35, lift), cap.z + lerp(.45, .05, lift));
  CEL.trophy.rotation.y = Math.sin(t * .7) * .25;
  if ((CEL.nextFw -= dt) <= 0) { CEL.nextFw = rnd(.35, .9); firework(rnd(-34, 34), rnd(20, 30), Z + rnd(-26, 8), pick(COMP[CEL.kind].fw)); }
  if (Math.random() < dt * .6) burst(rnd(-8, 8), 7, Z + rnd(-2, 3), .8, COMP[CEL.kind].fw);
}
$('#ccam').addEventListener('click', () => { CEL.cam = CEL.cam === 'palco' ? 'cerca' : 'palco'; $('#ccam').textContent = CEL.cam === 'palco' ? 'Cámara cerca' : 'Palco'; });
$('#cexit').addEventListener('click', () => backToCity());
$('#cfoto').addEventListener('click', () => photo());

/* ---------- minijuegos de entrenamiento ---------- */
const GX = 78, GZ = -18;
const P = { kind: 'pen', n: 0, goals: 0, res: [], phase: 'aim', t: 0, shot: null, ball: [71, GZ], fwd: [1, 0], right: [0, 1], targets: [] };
const ZONES = [];
for (const row of [0, 1]) for (const col of [0, 1, 2]) ZONES.push({ row, col, z: GZ + (col - 1) * 3, y: row ? 2.25 : .8 });
const zonesEl = $('#zones');
zonesEl.innerHTML = ZONES.map((z, i) => `<button type="button" data-z="${i}" aria-label="Tirar ${z.row ? 'arriba' : 'abajo'} ${['a la izquierda', 'al centro', 'a la derecha'][z.col]}"></button>`).join('');
zonesEl.addEventListener('click', ev => { const b = ev.target.closest('[data-z]'); if (!b) return; if (P.ext) return pkTap(+b.dataset.z); penShot(ZONES[+b.dataset.z]); });
const targetMeshes = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.55, .95, 28).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb21c', side: THREE.DoubleSide })); m.add(new THREE.Mesh(new THREE.CircleGeometry(.3, 20).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ec4d55', side: THREE.DoubleSide }))); m.visible = false; scene.add(m); return m; });
const SHOT_CFG = {
  pen: { title: n => `PENALTI ${n} DE 5`, total: 5, ball: [71, GZ], keeper: true },
  falta: { title: n => `FALTA ${n} DE 5`, total: 5, ball: [64.5, GZ + 3.4], keeper: true, wall: true },
  diana: { title: n => `PRECISIÓN · BALÓN ${n} DE 6`, total: 6, ball: [69.5, GZ - 1], keeper: false }
};
function placeShotCam() {
  const [bx, bz] = P.ball, dx = bx - GX, dz = bz - GZ, L = Math.hypot(dx, dz);
  const tanH = Math.tan(camera.fov * Math.PI / 360) * camera.aspect, d = Math.max(L + 6.4, 6.4 / tanH);
  camera.position.set(GX + dx / L * d, 2.2 + d * .05, GZ + dz / L * d); camera.lookAt(GX, 1.2, GZ); camera.updateMatrixWorld();
  const btns = zonesEl.children, H = innerHeight, Wd = innerWidth;
  const proj = (x, y, z) => { _v.set(x, y, z).project(camera); return [(_v.x + 1) / 2 * Wd, (1 - _v.y) / 2 * H]; };
  const [ax] = proj(GX, .8, GZ - 3), [cx2, ay] = proj(GX, .8, GZ), [, cy2] = proj(GX, 2.25, GZ);
  zonesEl.style.setProperty('--zw', Math.max(44, Math.abs(cx2 - ax) * .9) + 'px'); zonesEl.style.setProperty('--zh', Math.max(44, Math.abs(cy2 - ay) * .9) + 'px');
  ZONES.forEach((z, i) => { const [x, y] = proj(GX + .1, z.y, z.z); btns[i].style.left = x + 'px'; btns[i].style.top = y + 'px'; });
}
async function enterShots(kind) { await fadeTo(); resetModes(); mode = 'pens'; cityUI(false); for (const f of fans) people.st[f.i].vis = false; tagMe.visible = false; startShots(kind); fadeIn(); }
function startShots(kind) {
  const C = SHOT_CFG[kind]; P.kind = kind; P.n = 0; P.goals = 0; P.res = []; P.phase = 'aim'; P.ball = C.ball;
  const dx = GX - P.ball[0], dz = GZ - P.ball[1], L = Math.hypot(dx, dz); P.fwd = [dx / L, dz / L]; P.right = [-P.fwd[1], P.fwd[0]];
  $('#phud').classList.add('on'); $('#pctl').classList.add('on');
  if (kind === 'diana') { const a = (Math.random() * 6) | 0; let b; do b = (Math.random() * 6) | 0; while (b === a); P.targets = [a, b]; }
  resetShot(); updPHud(); placeShotCam(); zonesEl.classList.add('on');
}
function resetShot() {
  const C = SHOT_CFG[P.kind], [bx, bz] = P.ball, [fx, fz] = P.fwd, [rx, rz] = P.right;
  ball.visible = true; ball.position.set(bx, .24, bz);
  Object.assign(people.st[ME], { x: bx - fx * 1.6 - rx * 1.7, z: bz - fz * 1.6 - rz * 1.7, y: 0, ry: Math.atan2(fx, fz), seat: 0, amp: 0, kick: 0, vis: true });
  Object.assign(people.st[KEEPER], { x: GX - .5, y: 0, z: GZ, ry: -Math.PI / 2, roll: 0, amp: .25, up: 0, vis: C.keeper });
  WALL.forEach((i, k) => { const off = -2.1 + k * .7; Object.assign(people.st[i], { x: bx + fx * 5.5 + rx * off, z: bz + fz * 5.5 + rz * off, y: 0, ry: Math.atan2(-fx, -fz), up: 0, upR: 0, amp: 0, vis: !!C.wall }); });
  Object.assign(people.st[FRIEND], { x: 66, z: GZ + 7, y: 0, ry: Math.PI / 2 + .5, amp: 0, vis: true });
  targetMeshes.forEach(m => { m.visible = false; });
  if (P.kind === 'diana') P.targets.forEach((zi, k) => { const z = ZONES[zi]; targetMeshes[k].position.set(GX + .08, z.y, z.z); targetMeshes[k].visible = true; });
}
function updPHud() {
  const C = SHOT_CFG[P.kind];
  $('#pt').textContent = P.n < C.total ? C.title(P.n + 1) : `${P.goals} DE ${C.total}`;
  $('#pdots').innerHTML = Array.from({ length: C.total }, (_, i) => `<i class="${P.res[i] === true ? 'g' : P.res[i] === false ? 'f' : ''}"></i>`).join('');
  $('#pinfo').textContent = P.phase !== 'aim' ? '…' : P.kind === 'diana' ? 'Da a las dianas: cada diana es un punto' : P.kind === 'falta' ? 'Por abajo choca con la barrera: busca arriba' : 'Toca una zona de la portería';
}
function wallBlocks(z) {
  const [bx, bz] = P.ball, [fx, fz] = P.fwd, [rx, rz] = P.right, px = GX - bx, pz = z.z - bz, along = px * fx + pz * fz, s = 5.5 / along;
  const lat = (px * s - fx * 5.5) * rx + (pz * s - fz * 5.5) * rz;
  return z.row === 0 && lat > -2.5 && lat < .4;
}
function penShot(z) {
  if (P.phase !== 'aim') return;
  P.phase = 'shoot'; P.t = 0; zonesEl.classList.remove('on');
  const C = SHOT_CFG[P.kind];
  let saved = false, blockedW = false, hitT = -1, kcol = 1;
  if (P.kind === 'diana') hitT = P.targets.indexOf(ZONES.indexOf(z));
  else {
    kcol = Math.random() < (P.kind === 'falta' ? .3 : .36) ? z.col : (z.col + 1 + ((Math.random() * 2) | 0)) % 3;
    const krow = Math.random() < .5 ? 0 : 1;
    if (C.wall && wallBlocks(z)) blockedW = true;
    else saved = kcol === z.col && (z.row === 0 || krow === 1 || Math.random() < .35) && (P.kind !== 'falta' || Math.random() < .8);
  }
  const [bx, bz] = P.ball, [fx, fz] = P.fwd, [rx, rz] = P.right;
  const to = blockedW ? new THREE.Vector3(bx + fx * 5.3 + rx * rnd(-1.8, 0), 1.5, bz + fz * 5.3 + rz * rnd(-1.8, 0)) : new THREE.Vector3(GX + (saved ? -.5 : 1), z.y, z.z);
  P.shot = { z, kcol, saved, blockedW, hitT, from: ball.position.clone(), to, kicked: false };
  updPHud();
}
function tickShots(dt) {
  const k = people.st[KEEPER], C = SHOT_CFG[P.kind];
  if (P.phase === 'aim') { k.ph += dt * 3; k.x = GX - .5; k.z = GZ + Math.sin(P.t * 1.7) * .5; P.t += dt; targetMeshes.forEach((m, i) => { m.scale.setScalar(1 + Math.sin(P.t * 5 + i) * .06); }); return; }
  if (P.phase !== 'shoot' && P.phase !== 'after') return;
  P.t += dt; const s = P.shot, me0 = people.st[ME], [bx, bz] = P.ball, [fx, fz] = P.fwd, [rx, rz] = P.right;
  if (P.phase === 'shoot') {
    const u0 = Math.min(1, P.t / .25);
    me0.x = lerp(bx - fx * 1.6 - rx * 1.7, bx - fx * .55 - rx * .4, u0); me0.z = lerp(bz - fz * 1.6 - rz * 1.7, bz - fz * .55 - rz * .4, u0);
    me0.kick = P.t < .35 ? Math.sin(P.t / .35 * Math.PI) * 1.4 : 0;
    if (P.t > .2 && !s.kicked) { s.kicked = true; SFX.kick(); }
    const dur = P.kind === 'falta' ? .75 : .5, u = clamp((P.t - .22) / dur, 0, 1);
    if (P.t > .22) {
      ball.position.lerpVectors(s.from, s.to, u);
      if (P.kind === 'falta' && !s.blockedW) { const side = Math.sin(u * Math.PI) * 1.4; ball.position.x -= rx * side; ball.position.z -= rz * side; }
      ball.position.y = lerp(.24, s.to.y, u) + Math.sin(u * Math.PI) * (P.kind === 'falta' ? 1.6 : .4); ball.rotation.z -= .4;
      if (C.keeper) { const du = clamp((P.t - .26 - (P.kind === 'falta' ? .2 : 0)) / .38, 0, 1), dz = GZ + (s.kcol - 1) * 2.7; k.z = lerp(k.z, dz, du); k.y = Math.sin(du * Math.PI) * .45; k.roll = du * (s.kcol === 1 ? 0 : (s.kcol === 2 ? -1 : 1) * 1.2); k.up = s.kcol === 1 ? du : 0; }
      if (C.wall) WALL.forEach(i => { const w = people.st[i]; w.y = Math.sin(clamp((P.t - .15) / .5, 0, 1) * Math.PI) * .6; w.up = .3; });
    }
    if (u >= 1) {
      P.phase = 'after'; P.t = 0;
      let ok, msg;
      if (P.kind === 'diana') { ok = s.hitT >= 0; msg = ok ? '¡Diana!' : 'Sin diana'; if (ok) { SFX.ding(); const free = [0, 1, 2, 3, 4, 5].filter(zz => !P.targets.includes(zz)); P.targets[s.hitT] = pick(free); } }
      else if (s.blockedW) { ok = false; msg = 'Rebota en la barrera'; SFX.thud(); }
      else if (s.res) { ok = s.res === 'gol'; msg = { gol: '¡Gol!', parada: '¡Parada!', fuera: '¡Fuera!', palo: '¡Al palo!' }[s.res]; if (s.res === 'palo') SFX.thud(); }
      else { ok = !s.saved; msg = ok ? '¡Gol!' : '¡Parada del portero!'; }
      P.res.push(ok); if (ok) { P.goals++; if (P.kind !== 'diana') { burst(GX + 1, 1.2, GZ, .25); SFX.roar(1.4, .25); } }
      toast(msg, 1100); if (!P.ext) updPHud();
    }
  } else {
    if (s.saved || s.blockedW || s.res === 'palo') { ball.position.x -= fx * dt * 6; ball.position.z -= fz * dt * 6; ball.position.y = Math.max(.24, ball.position.y - dt * 3); }
    if (P.ext) { if (P.t > 1.6) { k.roll = 0; k.y = 0; k.up = 0; P.phase = 'wait'; } return; }
    if (P.t > 1.4) {
      P.n++; k.roll = 0; k.y = 0; k.up = 0;
      if (P.n >= C.total) {
        P.phase = 'done'; updPHud();
        const best = ST.best[P.kind] = Math.max(ST.best[P.kind] || 0, P.goals);
        const premio = P.goals >= C.total - 1 ? 'En el juego te llevarías 1 token.' : P.goals >= Math.ceil(C.total / 2) ? 'En el juego te llevarías 0,5 M€.' : 'Sin premio esta vez.';
        openSheet(`${head('diana', 'Minijuego terminado', `${P.goals} de ${C.total}`)}<p>${premio} Tu mejor marca hoy: ${best}. Los premios serían pequeños y una vez al día, para no romper la economía de la liga.</p><div class="acts"><button type="button" data-k="again">Repetir</button><button type="button" class="ghost" data-k="city">Volver a la ciudad</button></div>`);
      } else { P.phase = 'aim'; resetShot(); updPHud(); zonesEl.classList.add('on'); }
    }
  }
}
$('#pexit').addEventListener('click', () => backToCity());

/* regate entre conos */
const DRL = { t: 0, running: false, idx: 0, pen: 0, done: false, hitCD: 0 };
const CONES = [0, 1, 2, 3, 4, 5].map(i => [50 + i * 3.2, GZ]);
const CPS = CONES.map(([x], i) => [x, GZ + (i % 2 ? -2.3 : 2.3)]).concat([[71.5, GZ]]);
let drillG, cpMeshes = [];
function buildDrill() {
  drillG = group(false);
  for (const [x, z] of CONES) { blk(.5, .7, .5, x, 0, z, '#ff7a1a'); blk(.8, .08, .8, x, 0, z, '#ff7a1a'); blk(.52, .12, .52, x, .45, z, '#f2f5ee'); }
  blk(.2, 2.4, .2, 71.5, 0, GZ - 2.6, '#f2f5ee'); blk(.2, 2.4, .2, 71.5, 0, GZ + 2.6, '#f2f5ee'); blk(.2, .5, 5.4, 71.5, 2.2, GZ, '#ffb21c', { glow: true });
  flush(drillG);
  const rg = new THREE.RingGeometry(.8, 1.15, 28); rg.rotateX(-Math.PI / 2);
  cpMeshes = CPS.map(([x, z]) => { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#ffb21c', transparent: true, depthWrite: false })); m.position.set(x, .14, z); drillG.add(m); return m; });
}
async function enterDrill() { await fadeTo(); resetModes(); mode = 'drill'; cityUI(false); if (TOUCH) $('#joy').style.display = ''; for (const f of fans) people.st[f.i].vis = false; tagMe.visible = false; startDrill(); fadeIn(); }
function startDrill() {
  Object.assign(DRL, { t: 0, running: false, idx: 0, pen: 0, done: false, hitCD: 0 });
  me.x = 46.8; me.z = GZ; me.ry = Math.PI / 2; me.path = []; people.st[ME].vis = true;
  Object.assign(people.st[FRIEND], { x: 62, z: GZ + 8, y: 0, ry: Math.PI, amp: 0, vis: true });
  drillG.visible = true; ball.visible = true;
  camera.position.set(me.x - 10, 9, me.z);
  $('#phud').classList.add('on'); $('#pctl').classList.add('on'); $('#pdots').innerHTML = CPS.map(() => '<i></i>').join('');
  updDrillHud();
}
function updDrillHud() {
  $('#pt').textContent = DRL.done ? `${(DRL.t + DRL.pen).toFixed(1)} s` : `REGATE · ${(DRL.t + DRL.pen).toFixed(1)} s`;
  $('#pinfo').textContent = DRL.done ? 'Terminado' : `${TOUCH ? 'Joystick' : 'WASD o flechas'} · pasa por los aros en orden${DRL.pen ? ` · +${DRL.pen} s por conos` : ''}`;
  [...$('#pdots').children].forEach((d, i) => { d.className = i < DRL.idx ? 'g' : ''; });
  cpMeshes.forEach((m, i) => { m.visible = i >= DRL.idx; m.material.color.set(i === DRL.idx ? '#ffb21c' : '#5f6b63'); });
}
let drillHudT = 0;
function tickDrill(dt) {
  if (!DRL.done) {
    const d = inputDir(-Math.PI / 2);
    if (d) { me.path = [[me.x + d.fx * 2, me.z + d.fz * 2]]; me.speed = d.mag > .75 ? 7 : 4; DRL.running = true; }
    else me.path = [];
    tickWalker(me, dt);
    me.x = clamp(me.x, 45.5, 79); me.z = clamp(me.z, -28.3, -7.7);
    if (DRL.running) DRL.t += dt;
    const [cx, cz] = CPS[DRL.idx];
    if (Math.hypot(me.x - cx, me.z - cz) < 1.3) { DRL.idx++; SFX.ding(); if (DRL.idx >= CPS.length) finishDrill(); updDrillHud(); }
    DRL.hitCD -= dt;
    for (const [x, z] of CONES) if (Math.hypot(me.x - x, me.z - z) < .65 && DRL.hitCD <= 0) { DRL.pen += 1; DRL.hitCD = .8; SFX.thud(); toast('Has tocado un cono: +1 s', 900); }
    if ((drillHudT -= dt) <= 0) { drillHudT = .1; updDrillHud(); }
  } else { me.path = []; tickWalker(me, dt); }
  ball.position.set(me.x + Math.sin(me.ry) * .6, .24, me.z + Math.cos(me.ry) * .6); if (me.moving) ball.rotation.x += .25;
  cpMeshes.forEach((m, i) => { if (i === DRL.idx) m.scale.setScalar(1 + Math.sin(T * 6) * .08); });
  camera.position.lerp(camV.set(me.x - 9.5, 8.8, me.z), Math.min(1, dt * 6)); camera.lookAt(me.x + 3, 1, me.z);
  aimSun(me.x, me.z);
}
function finishDrill() {
  DRL.done = true; const total = DRL.t + DRL.pen, best = ST.best.regate = Math.min(ST.best.regate ?? 1e9, total);
  const premio = total < 9 ? 'En el juego te llevarías 1 token.' : total < 12 ? 'En el juego te llevarías 0,5 M€.' : 'Sin premio esta vez: baja de 12 s.';
  setTimeout(() => openSheet(`${head('diana', 'Regate terminado', `${total.toFixed(1)} s`)}<p>${DRL.pen ? `Incluye +${DRL.pen} s por tocar conos. ` : ''}${premio} Tu mejor tiempo hoy: ${best.toFixed(1)} s.</p><div class="acts"><button type="button" data-k="again">Repetir</button><button type="button" class="ghost" data-k="city">Volver a la ciudad</button></div>`), 500);
}

/* ---------- rueda de prensa ---------- */
const PRESS = [
  { q: 'El sábado juegas el derbi contra tu amigo. ¿Cómo llega tu equipo?', a: [['Con mucho respeto: son un gran equipo', 'humilde'], ['Vamos a ganar, y con goleada', 'chulo'], ['Partido a partido, como siempre', 'frio']] },
  { q: 'Tu amigo dice que tu defensa es lenta. ¿Qué le respondes?', a: [['Que hable en el campo el sábado', 'chulo'], ['Algo de razón tiene, lo estamos trabajando', 'humilde'], ['No voy a entrar en polémicas', 'frio']] },
  { q: '¿Habrá fichajes en el próximo mercado?', a: [['Llegará un crack, prometido', 'chulo'], ['Estamos contentos con la plantilla', 'frio'], ['Si sale una oportunidad, la miraremos', 'humilde']] }
];
const PRS = { step: 0, ans: [] };
function pressStep(i) {
  if (i === 0) PRS.ans = [];
  PRS.step = i; const p = PRESS[i];
  openSheet(`${head('periodico', `Pregunta ${i + 1} de 3`, 'Rueda de prensa')}<p class="q">«${p.q}»</p><div class="acts col">${p.a.map(([l], k) => `<button type="button" data-k="pr:${k}">${l}</button>`).join('')}</div>`);
}
function pressAnswer(k) {
  PRS.ans.push(PRESS[PRS.step].a[k]);
  if (PRS.step < 2) return pressStep(PRS.step + 1);
  const cnt = {}; PRS.ans.forEach(([, t]) => { cnt[t] = (cnt[t] || 0) + 1; });
  const tone = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], quote = PRS.ans[0][0];
  const H = { chulo: [`«${quote.toUpperCase()}»`, 'El míster calienta el derbi y el vestuario rival ya ha contestado en el grupo.', 'moral del equipo +5 % y más presión'], humilde: ['Máximo respeto antes del derbi', `«${quote}». El técnico rebaja la tensión antes del sábado.`, 'moral del equipo +2 %'], frio: ['Mensaje tranquilo desde el banquillo', `«${quote}». Sin titulares fáciles antes del derbi.`, 'sin cambios'] }[tone];
  openSheet(`${head('periodico', 'Así lo publicaría el bot', 'Noticia en el grupo')}<div class="news"><small>LIGA DE AMIGOS · RUEDA DE PRENSA</small><b>${H[0]}</b><p>${H[1]}</p></div><p class="note">Efecto en esta prueba: ${H[2]}. En el juego la noticia saldría en Telegram con imagen.</p><div class="acts"><button type="button" data-k="press">Repetir</button><button type="button" class="ghost" data-k="close">Cerrar</button></div>`);
  SFX.ding();
}

/* ---------- tienda: personalizar ---------- */
function openShop() {
  if (!shopOpen) { shopOpen = true; camS.distSave = camS.dist; camS.dist = 9.5; me.ry = Math.PI / 2; me.path = []; camS.yawT = Math.PI / 2; }
  const row = (id, it, kind, on) => { const owned = ST.owned.has(id); return `<button type="button" class="it ${on ? 'on' : ''}" data-k="sh:${kind}:${id}"><span>${it.n}</span><em>${on ? 'Puesto' : owned ? 'Usar' : it.price ? it.price + ' tokens' : 'Gratis'}</em></button>`; };
  openSheet(`${head('sobre-oro', CITY ? 'Gratis mientras esté en beta' : `Tienes ${ST.tokens} tokens de prueba`, 'Personaliza tu personaje')}
  <h3>Ropa</h3><div class="grid">${Object.entries(KITS).map(([id, it]) => row(id, it, 'kit', ST.av.kit === id)).join('')}</div>
  <h3>Peinado</h3><div class="grid">${Object.entries(HAIRS).map(([id, it]) => row(id, it, 'hair', ST.av.hair === id)).join('')}</div>
  <h3>Color de pelo</h3><div class="sw">${HAIR.map(c => `<button type="button" aria-label="Color de pelo" data-k="sh:hc:${c}" style="background:${c}" class="${ST.av.hairCol === c ? 'on' : ''}"></button>`).join('')}</div>
  <h3>Complementos</h3><div class="grid">${Object.entries(EXTRAS).map(([id, it]) => row(id, it, 'ex', ST.av[it.key])).join('')}</div>
  <p class="note">En el juego se pagaría con tus tokens reales. Aquí son de prueba.</p><div class="acts"><button type="button" class="ghost" data-k="close">Listo</button></div>`);
}
function shopAction(a) {
  const i = a.indexOf(':'), kind = a.slice(0, i), id = a.slice(i + 1);
  if (kind === 'hc') { ST.av.hairCol = id; applyAvatar(); return openShop(); }
  const it = kind === 'kit' ? KITS[id] : kind === 'hair' ? HAIRS[id] : EXTRAS[id];
  if (!ST.owned.has(id) && CITY) ST.owned.add(id);
  if (!ST.owned.has(id)) {
    if (ST.tokens < it.price) { toast('No te quedan tokens de prueba suficientes', 1800); return; }
    ST.tokens -= it.price; ST.owned.add(id); if (it.price) SFX.coin();
  }
  if (kind === 'kit') ST.av.kit = id; else if (kind === 'hair') ST.av.hair = id; else ST.av[it.key] = !ST.av[it.key];
  applyAvatar(); openShop(); if (CITY) try { localStorage.setItem('ciudad-av', JSON.stringify(ST.av)); } catch (e) { }
}

/* ---------- sorteos ---------- */
const TEAMS = {
  'TÚ': { n: 'Tu equipo', c: '#1f9d55' }, 'AMIGO': { n: 'Tu amigo', c: '#d93b3b' }, TRI: { n: 'CF Tritón', c: '#2f7bd6' }, NIE: { n: 'Racing Niebla', c: '#8a96a3' },
  SIE: { n: 'Olímpico Sierra', c: '#8b5a2b' }, BEN: { n: 'Beni United', c: '#f0c419' }, FAR: { n: 'Atlético Faro', c: '#e85d2a' }, BRI: { n: 'Real Brisa', c: '#6fd0e8' },
  CUM: { n: 'Deportivo Cumbre', c: '#5b4bb7' }, VOL: { n: 'Sporting Volcán', c: '#b8282f' }, MAR: { n: 'CD Marea', c: '#1d6f8a' }, PIN: { n: 'Unión Pinar', c: '#2e6b3a' },
  ATL: { n: 'Club Atlas', c: '#d9d9d9' }, RIB: { n: 'Inter Ribera', c: '#3a3a3a' }, DUN: { n: 'Rayo Duna', c: '#e6c27a' }, BOS: { n: 'Bosque FC', c: '#3f7a2d' }
};
const DX = 330, DZ = 0;
const DR = { k: 1, kind: 'champions', pots: [[], []], pairs: [], cur: [], phase: 'idle', t: 0, shake: 0, auto: false, pick: null, potIdx: 0, tense: false, dur: 1, hb: 0, cam: null };
let drawG, bowls = [], ballsIM, drawBall, drawScreen, dballs = [];
function buildDraw() {
  drawG = group(false);
  blk(40, .2, 34, DX, -.2, DZ, '#0c1220'); blk(16, .5, 9, DX, 0, DZ - 4, '#141c2e'); blk(16.2, .06, 9.2, DX, .5, DZ - 4, '#22315a');
  for (let i = 0; i < 9; i++) blk(.12, .07, 9, DX - 8 + i * 2, .52, DZ - 4, '#2c3d6c');
  blk(40, 14, .6, DX, 0, DZ - 13, '#0a0f1a'); blk(.6, 14, 34, DX - 20, 0, DZ, '#0a0f1a'); blk(.6, 14, 34, DX + 20, 0, DZ, '#0a0f1a'); blk(40, .4, 34, DX, 14, DZ, '#070b14'); blk(40, 14, .6, DX, 0, DZ + 17, '#0a0f1a');
  blk(16, .1, .15, DX, .55, DZ + .5, '#ffb21c', { glow: true }); blk(40, .14, .15, DX, 1, DZ - 12.6, '#ffb21c', { glow: true });
  for (let x = -18; x <= 18; x += 4) blk(.15, 13, .15, DX + x, 0, DZ - 12.6, '#1c2a4a', { glow: true });
  for (const s of [-1, 1]) { blk(1.8, 2.2, 1.8, DX + s * 4.2, .5, DZ - 4, '#1c2740'); blk(2, .12, 2, DX + s * 4.2, 2.7, DZ - 4, '#ffb21c', { glow: true }); }
  blk(1.2, 1.3, 1.2, DX, .5, DZ + 1.6, '#1c2740'); blk(1.3, .1, 1.3, DX, 1.8, DZ + 1.6, '#ffb21c', { glow: true });
  flush(drawG, { shadow: false });
  const bm = new THREE.MeshLambertMaterial({ color: '#cfe8ff', transparent: true, opacity: .26, depthWrite: false, emissive: '#2a4066' });
  for (const [x, z] of [[-9, -2], [9, -2], [0, 4]]) halo(DX + x, 10, DZ + z, 14, '#9fc6ff', .25, drawG);
  bowls = [-1, 1].map(s => { const b = new THREE.Mesh(new THREE.SphereGeometry(1.35, 28, 18), bm); b.position.set(DX + s * 4.2, 4.15, DZ - 4); drawG.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(1.36, .05, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffb21c' })); r.rotation.x = Math.PI / 2; b.add(r); halo(b.position.x, 6.5, b.position.z, 7, '#9fc6ff', .35, drawG); return b; });
  ballsIM = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 14, 10), new THREE.MeshLambertMaterial({ emissive: '#222' }), 16); ballsIM.frustumCulled = false; drawG.add(ballsIM);
  for (let i = 0; i < 16; i++) { _c.set('#ffffff'); ballsIM.setColorAt(i, _c); }
  drawBall = new THREE.Mesh(new THREE.SphereGeometry(.34, 18, 12), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#333' })); drawBall.visible = false; drawG.add(drawBall);
  halo(0, 0, 0, 2.2, '#ffe7b0', .6, drawBall);
  drawScreen = canvasPlane(15, 5, 1280, 426, drawG); drawScreen.m.position.set(DX, 6.9, DZ - 12.65);
  halo(DX, 2.6, DZ + 1.6, 4, '#ffcb6b', .5, drawG);
}
const isDerby = (a, b) => (a === 'TÚ' && b === 'AMIGO') || (a === 'AMIGO' && b === 'TÚ');
function drawScreenPaint() {
  const { x, c, t } = drawScreen; x.fillStyle = '#05080f'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#ffb21c'; x.lineWidth = 8; x.strokeRect(6, 6, c.width - 12, c.height - 12);
  x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#ffb21c'; x.font = `900 64px ${DISP}`;
  x.fillText(DR.kind === 'champions' ? 'SORTEO CHAMPIONS · CUARTOS' : 'SORTEO DE COPA · OCTAVOS', 40, 60);
  x.font = `800 38px ${DISP}`;
  const all = [...DR.pairs, ...(DR.cur.length ? [[DR.cur[0], null]] : [])];
  all.forEach(([a, b], i) => { const X = 40 + (i < 4 ? 0 : 620), Y = 140 + (i % 4) * 70; x.fillStyle = b && isDerby(a, b) ? '#ffb21c' : '#f2f5ee'; x.fillText(`${TEAMS[a].n}  vs  ${b ? TEAMS[b].n : '…'}`, X, Y); });
  t.needsUpdate = true;
}
function drawBallsSetup() {
  dballs = [];
  DR.pots.forEach((pot, bi) => pot.forEach(team => dballs.push({ team, bi, x: rnd(-.6, .6), y: rnd(-.6, .2), z: rnd(-.6, .6), vx: 0, vy: 0, vz: 0 })));
  dballs.forEach((b, i) => { _c.set(TEAMS[b.team].c); ballsIM.setColorAt(i, _c); });
  ballsIM.count = dballs.length; ballsIM.instanceColor.needsUpdate = true;
  bowls[1].visible = DR.kind === 'champions';
}
function tickDrawBalls(dt) {
  const k = DR.shake;
  dballs.forEach((b, i) => {
    if (b.gone) { ballsIM.setMatrixAt(i, ZERO); return; }
    const hot = DR.phase === 'shake' && (DR.kind !== 'champions' || b.bi === DR.potIdx) ? k : .12;
    b.vx += rnd(-1, 1) * (2 + hot * 26) * dt; b.vy += (rnd(-1, 1) * hot * 30 - 6) * dt; b.vz += rnd(-1, 1) * (2 + hot * 26) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= .96; b.vy *= .96; b.vz *= .96;
    const r = Math.hypot(b.x, b.y, b.z); if (r > .98) { b.x *= .98 / r; b.y *= .98 / r; b.z *= .98 / r; b.vx *= -.5; b.vy *= -.5; b.vz *= -.5; }
    const bw = bowls[b.bi].position; _m.makeTranslation(bw.x + b.x, bw.y + b.y, bw.z + b.z); ballsIM.setMatrixAt(i, _m);
  });
  ballsIM.instanceMatrix.needsUpdate = true;
}
async function enterDraw(kind) {
  await fadeTo(); if (!drawG) buildDraw(); resetModes(); mode = 'draw'; musicForMode(); cityUI(false); drawG.visible = true; scene.fog = null; tagMe.visible = tagFriend.visible = false;
  for (const f of fans) people.st[f.i].vis = false; people.st[ME].vis = people.st[FRIEND].vis = false;
  $('#draw').classList.add('on'); drawStart(kind); rotCheck(true); fadeIn();
}
function drawStart(kind) {
  DR.kind = kind; DR.pairs = []; DR.cur = []; DR.phase = 'idle'; DR.auto = false; DR.t = 0;
  DR.pots = kind === 'champions' ? [['TÚ', 'TRI', 'NIE', 'SIE'], ['AMIGO', 'BEN', 'FAR', 'BRI']] : [Object.keys(TEAMS), []];
  drawBallsSetup(); drawScreenPaint(); drawList();
  $('#dtitle').textContent = kind === 'champions' ? 'CHAMPIONS · CUARTOS DE FINAL' : 'COPA · OCTAVOS DE FINAL';
  $('#dsub').textContent = kind === 'champions' ? 'Bombo 1: cabezas de serie · Bombo 2: el resto' : 'Un solo bombo: cualquiera contra cualquiera';
  $('#dcard').className = ''; $('#dderby').classList.remove('on'); $('#dnext').disabled = false; $('#dauto').textContent = 'Automático'; $('#vig').classList.remove('on');
  camera.position.set(DX, 5.2, DZ + 12.5); camera.lookAt(DX, 3, DZ - 3); DR.cam = { p: camera.position.clone(), l: new THREE.Vector3(DX, 3, DZ - 3) };
}
function drawList() {
  const rows = DR.pairs.map(([a, b]) => `<li class="${isDerby(a, b) ? 'derby' : ''}${a === 'TÚ' || b === 'TÚ' ? ' mine' : ''}"><b>${TEAMS[a].n}</b><span>vs</span><b>${TEAMS[b].n}</b></li>`);
  if (DR.cur.length) rows.push(`<li class="pend"><b>${TEAMS[DR.cur[0]].n}</b><span>vs</span><b>?</b></li>`);
  const total = DR.kind === 'champions' ? 4 : 8;
  $('#dlist').innerHTML = `<h4>Cruces ${DR.pairs.length}/${total}</h4><ul>${rows.join('') || '<li class="empty">Pulsa «Sacar bola» para empezar</li>'}</ul>`;
  const ul = $('#dlist ul'); ul.scrollTop = ul.scrollHeight;
}
function drawNext() {
  if (DR.phase !== 'idle') return;
  const potIdx = DR.kind === 'champions' ? (DR.cur.length ? 1 : 0) : 0, pot = DR.pots[potIdx];
  if (!pot.length) return;
  const team = pot.splice((Math.random() * pot.length) | 0, 1)[0];
  DR.pick = team; DR.potIdx = potIdx;
  const first = DR.cur[0], inPot = pot.concat([team]);
  DR.tense = team === 'TÚ' || team === 'AMIGO' || (first && (first === 'TÚ' || first === 'AMIGO') && inPot.some(t => t === 'TÚ' || t === 'AMIGO'));
  DR.k = DR.auto && !DR.tense ? .55 : 1; DR.phase = 'shake'; DR.t = 0; DR.hb = 0; $('#dnext').disabled = true; $('#dcard').className = ''; $('#dderby').classList.remove('on');
  SFX.drum(1.5);
}
function tickDraw(dt) {
  DR.t += dt; tickDrawBalls(dt);
  const bw = bowls[DR.potIdx].position;
  const camP = new THREE.Vector3(DX, 5.2, DZ + 12.5), lookP = new THREE.Vector3(DX, 3, DZ - 3);
  if (DR.phase === 'shake') {
    DR.shake = 1; camP.set(bw.x * .35 + DX * .65, 4.6, DZ + 8.5); lookP.set(bw.x, 4, bw.z);
    bowls[DR.potIdx].rotation.y += dt * 6;
    if (DR.t > 1.5 * DR.k) {
      DR.phase = 'rise'; DR.t = 0; DR.shake = .15;
      const i = dballs.findIndex(b => b.team === DR.pick && !b.gone); if (i >= 0) dballs[i].gone = true;
      drawBall.visible = true; drawBall.scale.setScalar(1); drawBall.position.set(bw.x, bw.y + 1.45, bw.z);
    }
  } else if (DR.phase === 'rise') {
    const u = ease(Math.min(1, DR.t / (1.2 * DR.k))), from = new THREE.Vector3(bw.x, bw.y + 1.45, bw.z), to = new THREE.Vector3(DX, 2.25, DZ + 1.6);
    drawBall.position.lerpVectors(from, to, u); drawBall.position.y += Math.sin(u * Math.PI) * 1.6;
    camP.set(DX, 3.6, DZ + 9); lookP.set(DX, 2.6, DZ);
    if (DR.t > 1.2 * DR.k) { DR.phase = 'suspense'; DR.t = 0; DR.dur = DR.tense ? 2.8 : 1.1 * DR.k; $('#vig').classList.toggle('on', DR.tense); if (DR.tense) toast('Tensión en la sala…', 1400); }
  } else if (DR.phase === 'suspense') {
    const u = ease(Math.min(1, DR.t / DR.dur));
    camP.set(DX, lerp(3.6, 2.6, u), lerp(DZ + 9, DZ + 4.6, u)); lookP.set(DX, 2.25, DZ + 1.6);
    drawBall.rotation.y += dt * (2 + u * 10); drawBall.scale.setScalar(1 + Math.sin(DR.t * 12) * .03 * u);
    if (DR.tense && (DR.hb -= dt) <= 0) { DR.hb = .75; SFX.heart(); }
    if (DR.t > DR.dur) {
      DR.phase = 'reveal'; DR.t = 0; drawBall.visible = false; $('#vig').classList.remove('on');
      const T0 = TEAMS[DR.pick], c = $('#dcard'), star = DR.pick === 'TÚ' || DR.pick === 'AMIGO';
      $('#dpot').textContent = DR.kind === 'champions' ? `BOMBO ${DR.potIdx + 1}` : 'BOMBO ÚNICO';
      $('#dname').textContent = ''; $('#dcol').style.background = T0.c; c.className = 'on' + (star ? ' big' : '');
      let n = 0; const full = T0.n.toUpperCase(), tk = setInterval(() => { n++; $('#dname').textContent = full.slice(0, n); if (n >= full.length) clearInterval(tk); }, 40);
      SFX.reveal(star); burst(DX, 2.4, DZ + 1.6, .35, [T0.c, '#f2f5ee', '#ffb21c'], star ? 160 : 60);
      DR.cur.push(DR.pick);
      if (DR.cur.length === 2) {
        DR.pairs.push([DR.cur[0], DR.cur[1]]);
        if (isDerby(DR.cur[0], DR.cur[1])) setTimeout(() => { if (mode !== 'draw') return; $('#dderby').classList.add('on'); burst(DX, 3, DZ + 1, 1, ['#1f9d55', '#d93b3b', '#ffb21c', '#f2f5ee']); SFX.roar(3, .55); }, 700);
        DR.cur = [];
      }
      drawList(); drawScreenPaint();
    }
  } else if (DR.phase === 'reveal') {
    camP.set(DX, 2.9, DZ + 6); lookP.set(DX, 2.4, DZ);
    if (DR.t > (DR.auto ? (DR.tense ? 2.2 : 1.2) : 1.4)) {
      DR.phase = 'idle'; DR.t = 0; DR.shake = .15; $('#dnext').disabled = false;
      if (!DR.pots[0].length && !DR.pots[1].length) { $('#dnext').disabled = true; setTimeout(drawSummary, 1200); }
      else if (DR.auto) setTimeout(() => { if (mode === 'draw' && DR.auto) drawNext(); }, DR.tense ? 500 : 250);
    }
  } else { DR.shake = .15; bowls.forEach(b => { b.rotation.y += dt * .5; }); }
  DR.cam.p.lerp(camP, Math.min(1, dt * 2.6)); DR.cam.l.lerp(lookP, Math.min(1, dt * 2.6));
  camera.position.copy(DR.cam.p); camera.lookAt(DR.cam.l); aimSun(DX, DZ);
}
function drawSummary() {
  if (mode !== 'draw') return;
  const mine = DR.pairs.find(p => p.includes('TÚ')), friendP = DR.pairs.find(p => p.includes('AMIGO'));
  const derby = mine.includes('AMIGO');
  const other = (p, me) => TEAMS[p[0] === me ? p[1] : p[0]].n;
  openSheet(`${head('nav-liga', DR.kind === 'champions' ? 'Sorteo de Champions' : 'Sorteo de Copa', derby ? '¡Derbi de amigos!' : 'Sorteo terminado')}<p>${derby ? 'Os ha tocado juntos: el que gane pasa y el otro se queda fuera.' : `Tu rival: <b>${other(mine, 'TÚ')}</b>. Tu amigo se cruza con <b>${other(friendP, 'AMIGO')}</b>.`}</p><ul>${DR.pairs.map(([a, b]) => `<li>${TEAMS[a].n} <b>vs</b> ${TEAMS[b].n}</li>`).join('')}</ul><p class="note">En el juego el sorteo sería uno solo para todos y lo anunciaría el bot en el grupo.</p><div class="acts"><button type="button" data-k="again">Repetir sorteo</button><button type="button" class="ghost" data-k="city">Volver a la ciudad</button></div>`);
}
$('#dnext').addEventListener('click', () => drawNext());
$('#dauto').addEventListener('click', () => { DR.auto = !DR.auto; $('#dauto').textContent = DR.auto ? 'Manual' : 'Automático'; if (DR.auto) drawNext(); });
$('#dexit').addEventListener('click', () => backToCity());

/* ---------- volver a la ciudad ---------- */
function resetModes() {
  closeSheet(); scene.fog = FOG; ambient(false);
  players.visible = false; mp.visible = false; numIM.visible = false; RM.phase = 'off'; ball.visible = false; celG.visible = false; drillG.visible = false; if (drawG) drawG.visible = false; targetMeshes.forEach(m => { m.visible = false; });
  if (CEL.trophy) { scene.remove(CEL.trophy); CEL.trophy = null; }
  $('#goal').classList.remove('on'); camera.fov = BASE_FOV; camera.updateProjectionMatrix();
  for (let i = 0; i < 23; i++) players.st[i].vis = false;
  ['#mhud', '#mctl', '#mcomm', '#phud', '#pctl', '#zones', '#celeb', '#draw', '#vig', '#dderby'].forEach(s => $(s).classList.remove('on'));
  $('#dcard').className = '';
  for (const i of [...WALL, KEEPER]) Object.assign(people.st[i], { vis: false, roll: 0, y: 0, up: 0 });
  Object.assign(people.st[ME], { seat: 0, y: 0, kick: 0, roll: 0, up: 0 }); Object.assign(people.st[FRIEND], { seat: 0, y: 0, up: 0 });
  M.cele = 0; M.celeTeam = -1; M.end = true;
}
async function backToCity() {
  await fadeTo();
  const from = mode, celKind = CEL.kind;
  resetModes(); mode = 'city';
  cityUI(true); musicForMode();
  for (const f of fans) if (!(f.inside > 0)) people.st[f.i].vis = true;
  people.st[ME].vis = people.st[FRIEND].vis = true;
  tagMe.visible = tagFriend.visible = true; me.speed = me.base;
  setMD(ST.md, true);
  const backId = from === 'pens' || from === 'drill' ? 'entreno' : from === 'draw' ? 'oficina' : 'estadio', back = AREAS.find(a => a.id === backId);
  me.x = back.door[0] - back.look[0] * 2.2; me.z = back.door[1] - back.look[1] * 2.2; me.ry = Math.atan2(back.look[0], back.look[1]); me.path = [];
  friend.x = me.x - back.look[1] * 2; friend.z = me.z + back.look[0] * 2; friend.path = [];
  camS.yaw = Math.atan2(-back.look[0], -back.look[1]); camS.yawT = null; camS.tx = me.x; camS.tz = me.z;
  animCrowd(0);
  if (from === 'celeb') { ST.won.add(celKind); refreshShowcase(); const n = COMP[celKind].name; setTimeout(() => toast(`El trofeo de ${n} ya está en las vitrinas de la Sala de trofeos`, 3600), 500); }
  fadeIn();
}

/* ---------- bucle ---------- */
const clock = new THREE.Clock();
let frame = 0, T = 0;
const camV = new THREE.Vector3(), lookV = new THREE.Vector3();
function cityTick(dt) {
  const sheet = ui.sheetw.classList.contains('on'), d = sheet ? null : inputDir(camS.yaw);
  if (d) { me.path = [[me.x + d.fx * 2, me.z + d.fz * 2]]; me.onArrive = null; me.auto = false; me.speed = d.mag > .75 ? 7.5 : 4.2; }
  else me.speed = me.base;
  tickWalker(me, dt);
  if (friend.greet > 0) { friend.greet -= dt; const s = people.st[FRIEND]; s.up = .5 + Math.sin(T * 8) * .5; s.ry = Math.atan2(me.x - friend.x, me.z - friend.z); s.amp = 0; s.x = friend.x; s.z = friend.z; if (friend.greet <= 0) s.up = 0; }
  else { wander(friend, dt); tickWalker(friend, dt); }
  for (const f of fans) { wander(f, dt); if (!(f.inside > 0)) tickWalker(f, dt); }
  const all = [me, friend, ...fans.filter(f => !(f.inside > 0))];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], c = all[j], dx = c.x - a.x, dz = c.z - a.z, dd = Math.hypot(dx, dz);
    if (dd > 0 && dd < .9) { const k = (.9 - dd) * .5, ux = dx / dd * k, uz = dz / dd * k; if (a !== me && !blocked(a.x - ux, a.z - uz)) { a.x -= ux; a.z -= uz; } if (c !== me && !blocked(c.x + ux, c.z + uz)) { c.x += ux; c.z += uz; } }
  }
  tickBus(dt);
  let near = null; for (const a of AREAS) if (Math.hypot(a.door[0] - me.x, a.door[1] - me.z) < 3.2) near = a;
  if (near !== nearArea) {
    nearArea = near;
    if (near) { ui.act.querySelector('img').src = `img/${near.icon}.webp`; ui.act.querySelector('span').textContent = `ENTRAR · ${near.short.toUpperCase()}`; ui.act.classList.add('on'); }
    else ui.act.classList.remove('on');
    ui.chips.querySelectorAll('button').forEach(b => b.classList.toggle('here', !!near && b.dataset.go === near.id));
  }
  for (const a of AREAS) { a.ring.material.opacity = .45 + Math.sin(T * 3) * .25 + (a === nearArea ? .3 : 0); a.icon3d.position.y = 5.2 + Math.sin(T * 2 + a.door[0]) * .2; }
  if (marker.visible) { marker.material.opacity -= dt * 1.4; marker.scale.multiplyScalar(1 + dt * .6); if (marker.material.opacity <= 0) marker.visible = false; }
  camS.tx = lerp(camS.tx, me.x, Math.min(1, dt * 8)); camS.tz = lerp(camS.tz, me.z, Math.min(1, dt * 8));
  if (me.auto && me.moving && !drag) camS.yaw = lerpAngle(camS.yaw, me.ry + Math.PI, Math.min(1, dt * 1.6));
  if (camS.yawT != null) { camS.yaw = lerpAngle(camS.yaw, camS.yawT, Math.min(1, dt * 3)); if (Math.abs(((camS.yawT - camS.yaw + 9 * Math.PI) % (2 * Math.PI)) - Math.PI) < .01) camS.yawT = null; }
  const cp = Math.cos(camS.pitch); let cd = camS.dist;
  for (let t = .12; t <= 1.001; t += .06) {
    const px = camS.tx + Math.sin(camS.yaw) * camS.dist * cp * t, pz = camS.tz + Math.cos(camS.yaw) * camS.dist * cp * t, py = 1.5 + Math.sin(camS.pitch) * camS.dist * t;
    if (AABB.some(b => b[4] > py - .8 && (b[1] - b[0]) * (b[3] - b[2]) > 6 && px > b[0] - .8 && px < b[1] + .8 && pz > b[2] - .8 && pz < b[3] + .8)) { cd = Math.max(5, camS.dist * (t - .08)); break; }
  }
  camS.cd = lerp(camS.cd || cd, cd, Math.min(1, dt * (cd < (camS.cd || cd) ? 12 : 2.5)));
  camV.set(camS.tx + Math.sin(camS.yaw) * camS.cd * cp, 1.5 + Math.sin(camS.pitch) * camS.cd, camS.tz + Math.cos(camS.yaw) * camS.cd * cp);
  camera.position.lerp(camV, Math.min(1, dt * 10));
  if (shopOpen) { const o = camera.aspect >= 1 ? 2.8 : 0; camera.lookAt(camS.tx + Math.cos(camS.yaw) * o, camera.aspect >= 1 ? 1.6 : -1.6, camS.tz - Math.sin(camS.yaw) * o); }
  else camera.lookAt(camS.tx, 1.6, camS.tz);
  aimSun(me.x, me.z);
  tagMe.position.set(me.x, 2.6, me.z); tagFriend.position.set(friend.x, 2.6, friend.z);
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint.style.opacity = 0; }
  if (frame % 3 === 0) drawMap();
}
function stadiumCam(dt, focusX, focusZ, celeb) {
  const por = camera.aspect < 1, cam = celeb ? CEL.cam : M.cam;
  if (cam === 'free') { camera.position.copy(M.camPos); camera.lookAt(M.camLook); return; }
  if (cam === 'palco') { camV.set(M.yawOff * 5, 8.3, Z + 27.6); lookV.set(focusX * (por ? .7 : .45) + M.yawOff * 26, celeb ? 1.2 : (por ? -.6 : .4), Z + focusZ * .15 + (celeb ? 0 : por ? 3 : -2)); }
  else if (celeb) { const a = T * .18; camV.set(Math.sin(a) * 13, 4.2, Z + Math.cos(a) * 13 + 2); lookV.set(0, 2.2, Z); }
  else { camV.set(focusX * .85, por ? 12 : 8.5, Z + (por ? 26 : 19)); lookV.set(focusX * .95, .4, Z + focusZ * .35); }
  M.camPos.lerp(camV, Math.min(1, dt * 3)); M.camLook.lerp(lookV, Math.min(1, dt * 3));
  camera.position.copy(M.camPos); camera.lookAt(M.camLook);
  const fovT = celeb && cam === 'palco' ? BASE_FOV - Math.min(16, CEL.t * 2.4) : BASE_FOV;
  if (Math.abs(camera.fov - fovT) > .01) { camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * 1.5)); camera.updateProjectionMatrix(); }
  aimSun(0, Z);
}
function loop() {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  const dt = Math.min(clock.getDelta(), .05); T += dt; frame++;
  tickNets();
  for (let k = 0, n = window.__fast || 1; k < n; k++) {
    if (mode === 'city') cityTick(dt);
    else if (mode === 'match') tickReal(dt);
    else if (mode === 'celeb') { tickCeleb(dt); stadiumCam(dt, 0, 0, true); }
    else if (mode === 'pens') { tickShots(dt); aimSun(GX - 6, GZ); const f = people.st[FRIEND]; tagFriend.position.set(f.x, 2.6, f.z); }
    else if (mode === 'drill') { tickDrill(dt); const f = people.st[FRIEND]; tagFriend.position.set(f.x, 2.6, f.z); }
    else if (mode === 'draw') tickDraw(dt);
  }
  if (mode === 'match') { mp.update(); updNumbers(); if (frame % 2 === 0) animCrowd(T); }
  else if (mode === 'celeb') { players.update(); if (frame % 2 === 0) animCrowd(T); }
  people.update(); tickConfetti(dt); tickFireworks(dt);
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
}

/* ---------- arranque ---------- */
async function start() {
  try { await Promise.race([Promise.all([document.fonts.load(`900 64px "Big Shoulders Display"`), document.fonts.load('700 30px Barlow')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* sin fuentes */ }
  const step = async (txt, fn) => { const l = $('#load p'); if (l) l.textContent = txt; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); fn(); };
  await step('Colocando la plaza…', () => { ground(); plaza(); lamps(); flush(); });
  await step('Levantando el estadio…', () => stadium());
  await step('Construyendo la ciudad…', () => { town(); lightPools(); doorMarkers(); });
  await step('Llenando la grada…', () => { buildCrowd(); buildCeleb(); buildDrill(); });
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), new THREE.MeshBasicMaterial({ map: sbTex })); sb.position.set(0, 9.4, Z - 20.15); scene.add(sb);
  blk(14.6, 5, .4, 0, 6.9, Z - 20.45, COL.dark); flush();
  sign('LIGA DE AMIGOS', -43.85, 2.4, 20.6, Math.PI / 2, 1.6, .9, { bg: '#0b1f14', fg: '#4bd474' });
  refreshShowcase(); setLevel(1); drawMapBase();
  resize(); addEventListener('resize', resize);
  camera.position.set(0, 14, 34); camera.lookAt(0, 2, 0);
  setMD(true, true); BUS.t = 0; busG.position.x = -98;
  $('#load p').textContent = 'Encendiendo los focos…';
  renderer.compile(scene, camera);
  loop(); window.__loaded = true;
  setTimeout(() => { $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 600); rotCheck(true); }, 200);
}
window.__city = { get mode() { return mode; }, SND, MUS, mp, NETS, netHit, ball, me, friend, AREAS, M, P, DR, RM, DRL, CEL, ST, goTo, enterMatch, enterShots, enterDrill, enterDraw, enterCeleb, backToCity, setMD, setVisit, upgradeStadium, openShop, shopAction, pressStep, pressAnswer, drawNext, penShot, ZONES, photo, renderer, get nearArea() { return nearArea; } };
/* ---------- modo palco dentro del juego (iframe) ---------- */
function liveUpdate(m) {
  RM.m = m; RM.ext.m = m; RM.htT = null; const T = RM.tl = MV.build(m); RM.mot = MV.Motion(T, RM.mot.st); applyTL(T, false);
  RM.bi = 0; RM.ci = 0; RM.ki = 0;
  while (RM.bi < T.banners.length && T.banners[RM.bi].t <= RM.r) RM.bi++;
  while (RM.ci < T.comm.length && T.comm[RM.ci].t <= RM.r) RM.ci++;
  while (RM.ki < T.kicks.length && T.kicks[RM.ki].t <= RM.r) RM.ki++;
}
function cityAdapt() {
  const A = id => AREAS.find(a => a.id === id);
  Object.assign(A('estadio'), { text: 'Tu estadio. Desde el palco VIP ves tu último partido de liga, con el mismo resultado que en el juego. Las celebraciones saldrán aquí cuando ganes un título.', acts: [['Ver mi último partido desde el palco', 'lastmatch']] });
  Object.assign(A('entreno'), { text: 'Minijuegos para practicar. De momento no dan premio: más adelante contarán como entrenamiento de tus jugadores.' });
  Object.assign(A('vestuario'), { acts: [['Abrir mi alineación', 'nav:equipo']] });
  Object.assign(A('prensa'), { text: 'Próximamente: ruedas de prensa antes de los derbis, publicadas por el bot en el grupo.', acts: [] });
  Object.assign(A('tienda'), { text: 'Personaliza tu personaje: equipaciones, peinados, gorra y bufanda. Los sobres y la ruleta están en el juego.', acts: [['Personalizar mi personaje', 'shop'], ['Ir al mercado', 'nav:mercado']] });
  Object.assign(A('oficina'), { text: 'Finanzas, mejoras del estadio y tokens: se gestionan en el club. Los sorteos de Copa y Champions los retransmite el bot en el grupo.', acts: [['Ir a mi club', 'nav:club']] });
  Object.assign(A('museo'), { text: 'Las vitrinas guardan los títulos de tu club.' });
}
function cityInit() {
  document.body.classList.add('cityg'); cityAdapt();
  { const t = document.createElement('button'); t.id = 'tExit'; t.type = 'button'; t.textContent = 'Salir al juego'; t.addEventListener('click', embedClose); $('#tools').appendChild(t); }
  try { const av = JSON.parse(localStorage.getItem('ciudad-av') || 'null'); if (av) { Object.assign(ST.av, av); applyAvatar(); } } catch (e) { }
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'city-init') return;
    const d = e.data; CTX.team = d.team; CTX.rival = d.rival; CTX.last = d.last; CTX.news = d.news || []; CTX.trophies = d.trophies || [];
    try { setLevel(Math.max(1, Math.min(3, d.level || 1))); setMD(!!d.matchToday, true); } catch (err) { console.warn(err); }
    const bar = AREAS.find(a => a.id === 'bar');
    bar.extra = CTX.news.length ? '<ul>' + CTX.news.map(n => `<li>${esc(n)}</li>`).join('') + '</ul>' : '<p class="note">Aún no hay noticias.</p>';
    if (d.team) { const hp = document.querySelector('#club p, header p, h1 + p'); if (hp) hp.textContent = d.team.name + (d.rival && d.matchToday ? ' · hoy juegas contra ' + d.rival.name : ''); toast(`Bienvenido a la ciudad deportiva de ${d.team.name}`, 2600); }
  });
  parent.postMessage({ type: 'palco-ready' }, location.origin);
}
/* ---------- tanda de penaltis en directo: el juego manda el estado (pk-state) y aquí solo se dibuja ----------
   Zonas del motor: z 0-2 arriba y 3-5 abajo (izquierda, centro, derecha vistas desde detrás del lanzador); d 0-2 = estirada del portero. */
const PKX = { i: -1, shown: -1, ready: false };
async function pkEnter(d) {
  setKits(d.H.colors, d.A.colors); resetModes(); mode = 'pens'; cityUI(false); for (const f of fans) people.st[f.i].vis = false; tagMe.visible = false;
  P.ext = true; startShots('pen'); $('#phud').classList.remove('on'); $('#pctl').classList.remove('on'); zonesEl.classList.remove('on'); PKX.ready = true;
  tagFriend.visible = false; try { parent.postMessage({ type: 'pk-ok' }, location.origin); } catch (e) { }
}
function pkDress(st) {
  const kk = kitFor({ id: st.p, pos: 'DC', s: st.s }), gk = kitFor({ id: st.g, pos: 'POR', s: 1 - st.s });
  people.colors(ME, { ...kk, cap: '#111', scarf: kk.shirt, scarf2: kk.stripe || kk.shirt }); people.st[ME].opt = { ...(kk.opt || {}) };
  people.colors(KEEPER, gk); people.st[KEEPER].opt = {};
}
function pkShoot(k) {
  const row = k.z < 3 ? 1 : 0, col = k.z % 3, z = ZONES[row * 3 + col], side = col - 1, POST = 3.66;
  let to;
  if (k.res === 'gol') to = new THREE.Vector3(GX + 1, z.y, z.z);
  else if (k.res === 'parada') to = new THREE.Vector3(GX - .5, z.y, z.z);
  else if (k.res === 'palo') to = col === 1 ? new THREE.Vector3(GX, 2.44, z.z) : new THREE.Vector3(GX, z.y, GZ + side * POST);
  else to = row || col === 1 ? new THREE.Vector3(GX + 1.5, 3.3, z.z + side * .8) : new THREE.Vector3(GX + 1.5, z.y, GZ + side * (POST + 1.4));
  ball.visible = true; ball.position.set(P.ball[0], .24, P.ball[1]);
  P.shot = { z, kcol: k.d, saved: k.res === 'parada', blockedW: false, hitT: -1, from: ball.position.clone(), to, kicked: false, res: k.res };
  P.phase = 'shoot'; P.t = 0; zonesEl.classList.remove('on');
}
function pkState(st) {
  if (!PKX.ready) return;
  if (st.i !== PKX.i) { PKX.i = st.i; PKX.shown = -1; pkDress(st); P.phase = 'aim'; P.t = 0; resetShot(); people.st[FRIEND].vis = false; confetti.visible = false; placeShotCam(); }
  const aim = st.phase === 'choose' && st.role === 'shoot' && !st.picked;
  zonesEl.classList.toggle('on', aim && P.phase === 'aim');
  if (st.phase === 'show' && st.kick && PKX.shown !== st.i) { PKX.shown = st.i; pkShoot(st.kick); }
}
function pkTap(i) { const zz = ZONES[i]; zonesEl.classList.remove('on'); SFX.ding && SFX.ding(); try { parent.postMessage({ type: 'pk-pick', role: 's', v: (zz.row ? 0 : 3) + zz.col }, location.origin); } catch (e) { } }
function pkEmbedInit() {
  document.body.classList.add('embed', 'pkm'); cityUI(false);
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'pk-init') { try { ac(); } catch (err) { } pkEnter(e.data); }
    else if (e.data.type === 'pk-state') pkState(e.data);
  });
  parent.postMessage({ type: 'palco-ready' }, location.origin);
}
function embedClose() { try { parent.postMessage({ type: 'palco-close', r: mode === 'match' && RM.ext ? RM.r : 0 }, location.origin); } catch (e) { } }
function embedInit() {
  document.body.classList.add('embed'); cityUI(false);
  const w = document.createElement('div'); w.id = 'ewait'; w.innerHTML = '<h2>PALCO VIP</h2><p>Preparando el partido…</p><button type="button" disabled>Entrar al palco</button><a href="#" id="eback">Volver a la vista normal</a>';
  document.body.appendChild(w); let data = null;
  $('#eback').addEventListener('click', e => { e.preventDefault(); embedClose(); });
  const go = $('#ewait button');
  go.addEventListener('click', async () => { if (!data) return; ac(); SHORT_SND.forEach(loadSnd); loadSnd('canticos'); w.remove(); await enterMatch(data); });
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'palco-update') { if (data) data.m = e.data.m; if (mode === 'match' && RM.ext && !RM.end) liveUpdate(e.data.m); return; }
    if (e.data.type !== 'palco-match') return;
    data = e.data; go.disabled = false; $('#ewait p').textContent = `${data.H.name} – ${data.A.name}${data.live ? ' · en directo' : ''}`;
  });
  parent.postMessage({ type: 'palco-ready' }, location.origin);
}
start().then(() => { if (PKM) pkEmbedInit(); else if (EMBED) embedInit(); else if (CITY) cityInit(); }).catch(err => { if (EMBED) try { parent.postMessage({ type: 'palco-error', msg: String(err && err.message) }, location.origin); } catch (e) { } const e = $('#err'); e.style.display = 'block'; e.textContent = 'No se pudo cargar la ciudad: ' + err.message; console.error(err); });
