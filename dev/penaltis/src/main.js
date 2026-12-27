// Tanda de penaltis (27 dic 2026): escena 3D realista. Va en un iframe; el juego (app.js) manda el estado y aquí se dibuja y se recoge el gesto.
// Mensajes que llegan: pk-init {H,A}, pk-state {i,phase,role,picked,s,kick,tk,gk}, pk-free (entrenamiento). Mensajes que salen: palco-ready, pk-ok, pk-pick {v}, pk-done, pk-free-*.
// Zonas del motor: z 0-2 arriba, 3-5 abajo (izquierda, centro, derecha vistas desde el lanzador); d 0-2 = estirada del portero, vista igual.
import * as THREE from 'three';
import { cargar } from './jugador.js';
import { entorno, cesped, Porteria, Gradas, balon, GW, GH, SPOT } from './estadio.js';

const V3 = THREE.Vector3, $ = s => document.querySelector(s), cl = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
const suave = k => { k = cl(k, 0, 1); return k * k * (3 - 2 * k); }, VER = (/[?&]v=(\w+)/.exec(document.currentScript ? document.currentScript.src : '') || [])[1] || '';
const parentPost = m => { try { parent.postMessage(m, location.origin); } catch (e) { } };
const movil = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

/* ---------- sonido ---------- */
let AC = null; const BUF = {}, SND = ['ambiente', 'chut', 'gol', 'red', 'uy', 'silbato', 'latido']; let amb = null;
function ac() { try { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); SND.forEach(n => fetch('../palco/snd/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b)).then(b => { BUF[n] = b; if (n === 'ambiente') bucle(); }).catch(() => { })); } if (AC.state === 'suspended') AC.resume(); } catch (e) { } }
function bucle() { if (!AC || amb || !BUF.ambiente) return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = BUF.ambiente; s.loop = true; g.gain.value = .22; s.connect(g).connect(AC.destination); s.start(); amb = g; }
function son(n, v = 1, rate = 1) { if (!AC || !BUF[n] || AC.state !== 'running') return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = BUF[n]; s.playbackRate.value = rate; g.gain.value = v; s.connect(g).connect(AC.destination); s.start(); }
const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };

/* ---------- escena ---------- */
let R, scene, cam, por, gr, bola, K, G, sol, sombraB, cesp, MK, MG, conf; const reloj = { t: 0, last: 0, esc: 1 };
async function montar() {
  R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  $('#v').appendChild(R.domElement); scene = new THREE.Scene(); scene.fog = new THREE.Fog('#0a121c', 60, 190); cam = new THREE.PerspectiveCamera(50, 1, .1, 500);
  scene.environment = entorno(R); scene.environmentIntensity = .62;
  sol = new THREE.DirectionalLight('#f4f7ff', 2.5); sol.position.set(-13, 24, 24); sol.target.position.set(0, 0, 5); sol.castShadow = true; const sc = sol.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 11; sc.bottom = -9; sc.near = 8; sc.far = 60; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0004; sol.shadow.normalBias = .02; sol.shadow.radius = 3; scene.add(sol, sol.target);
  const l2 = new THREE.DirectionalLight('#dfe9ff', 1.25); l2.position.set(18, 22, -16); scene.add(l2); const l3 = new THREE.DirectionalLight('#cfdcff', .8); l3.position.set(-20, 20, -14); scene.add(l3);
  cesp = cesped(scene, movil ? 1 : 2); por = new Porteria(scene); gr = new Gradas(scene); bola = balon(); scene.add(bola);
  sombraB = new THREE.Mesh(new THREE.CircleGeometry(.17, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .34, depthWrite: false })); sombraB.rotation.x = -Math.PI / 2; sombraB.position.y = .008; sombraB.renderOrder = 1; scene.add(sombraB);
  [K, G] = await Promise.all([cargar('lanzador', 1.82, VER), cargar('portero', 1.91, VER)]); scene.add(K.root, G.root); K.enSitio('run'); K.enSitio('idle'); G.enSitio('ready');
  MK = K.medir('kick'); MG = { high: G.medir('high'), low: G.medir('low') }; confeti();
  const sz = () => { const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, Q.dpr)); R.setSize(w, h); cam.aspect = w / h; gr.focos.material.uniforms.esc.value = h * Math.min(devicePixelRatio || 1, Q.dpr) * .5 / Math.tan(cam.fov * Math.PI / 360) / 9.5 * 9; trazo(); }; addEventListener('resize', sz); sz(); montar.sz = sz;
}
const Q = { dpr: movil ? 2 : 1.75, n: 0, sum: 0, baja: 0 };
function calidad(ms) { // si el móvil no llega, se baja la resolución y luego los adornos
  if (ms > 200) return; Q.n++; Q.sum += ms; if (Q.n < 45) return; const m = Q.sum / Q.n; Q.n = Q.sum = 0; if (m < 26 || Q.baja > 3) return; Q.baja++; if (Q.baja <= 2) { Q.dpr = Math.max(1, Q.dpr - .5); montar.sz(); } else if (Q.baja === 3) { cesp.briznas.visible = false; sol.shadow.mapSize.set(1024, 1024); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } } else { gr.haces.visible = false; Q.dpr = 1; montar.sz(); }
}
function confeti() { const N = 260, g = new THREE.PlaneGeometry(.05, .085), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N); m.frustumCulled = false; m.visible = false; scene.add(m); conf = { m, p: [], t: 0 }; for (let i = 0; i < N; i++) conf.p.push({ p: new V3(), v: new V3(), r: rnd(0, 6), w: rnd(4, 12) }); }
function lanzaConfeti(c1, c2) { conf.t = 5; conf.m.visible = true; const C = new THREE.Color(); conf.p.forEach((q, i) => { const s = i % 2 ? 1 : -1; q.p.set(s * rnd(4.4, 5), rnd(.4, 1), rnd(-.5, 1)); q.v.set(-s * rnd(1, 5), rnd(5, 10), rnd(1, 6)); conf.m.setColorAt(i, C.set([c1, c2, '#ffb21e', '#ffffff'][i % 4])); }); if (conf.m.instanceColor) conf.m.instanceColor.needsUpdate = true; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _u = new V3(1, 1, 1);
function pasoConfeti(dt) { if (conf.t <= 0) return; conf.t -= dt; if (conf.t <= 0) { conf.m.visible = false; return; } conf.p.forEach((q, i) => { q.v.y -= 6 * dt; q.v.multiplyScalar(1 - 1.5 * dt); q.p.addScaledVector(q.v, dt); if (q.p.y < .02) { q.p.y = .02; q.v.set(0, 0, 0); } else q.r += q.w * dt; _e.set(q.r, q.r * .7, i); conf.m.setMatrixAt(i, _m.compose(q.p, _q.setFromEuler(_e), _u)); }); conf.m.instanceMatrix.needsUpdate = true; }

/* ---------- equipaciones ---------- */
const lum = c => { const k = new THREE.Color(c); return .3 * k.r + .59 * k.g + .11 * k.b; }, dist = (a, b) => { const p = new THREE.Color(a), q = new THREE.Color(b); return Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b); };
const PORT = ['#e8b90c', '#e2571a', '#12a3b8', '#c92a7b', '#22262b']; let EQ = [null, null];
function dorsalCv(nom, num, tinta, borde) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'); x.textAlign = 'center'; x.lineJoin = 'round'; x.fillStyle = tinta; x.strokeStyle = borde; const F = "'Big Shoulders Display',Impact,sans-serif";
  let s = 92; const N = String(nom || '').toUpperCase(); do { x.font = `800 ${s}px ${F}`; s -= 4; } while (x.measureText(N).width > 490 && s > 30); x.lineWidth = 6; x.strokeText(N, 256, 92); x.fillText(N, 256, 92); x.font = `900 380px ${F}`; x.lineWidth = 14; if (num != null) { x.strokeText(String(num), 256, 452); x.fillText(String(num), 256, 452); } return c;
}
let vest = '';
function vestir(st) {
  const s = st.s, E = EQ[s], O = EQ[1 - s], tk = st.tk || {}, gk = st.gk || {}, key = JSON.stringify([s, tk, gk]); if (key === vest) return; vest = key;
  let [p, c2] = E.colors; if (dist(p, c2) < .15) c2 = lum(p) > .5 ? '#15181c' : '#f4f4f0'; K.colores({ p, s: c2, k: p }); const ti = lum(p) > .45 ? '#14181c' : '#ffffff'; K.dorsal(dorsalCv(tk.n, tk.num, ti, lum(p) > .45 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.45)')); K.escudo(E.tex);
  const gc = O.gk || (O.gk = PORT.slice().sort((a, b) => Math.min(dist(b, EQ[0].colors[0]), dist(b, EQ[1].colors[0]), dist(b, '#2c5a1c')) - Math.min(dist(a, EQ[0].colors[0]), dist(a, EQ[1].colors[0]), dist(a, '#2c5a1c')))[s]); G.colores({ p: gc, s: '#15181c', k: gc }); G.dorsal(dorsalCv(gk.n, gk.num || 1, lum(gc) > .4 ? '#14181c' : '#fff', 'rgba(0,0,0,0)')); G.escudo(O.tex);
}
const escTex = u => { if (!u) return null; const t = new THREE.TextureLoader().load('../' + u); t.colorSpace = THREE.SRGBColorSpace; return t; };

/* ---------- la jugada: carrera, golpeo, vuelo del balón y estirada ----------
   Todo sale de un guion con tiempos fijos, así que se puede repetir igual desde otra cámara. */
const CHEER = .3, CONT = .45, KIN = .17, CARRERA = .60; // en la animación de golpeo el pie toca el balón en 0,45 s
let J = null, pose = 'listo';
const ADIR = new V3(Math.sin(.21), 0, -Math.cos(.21)), YAW = Math.atan2(ADIR.x, ADIR.z); let RAIZ, INI;
function raices() { const f = MK.reduce((a, b) => Math.abs(b.t - CONT) < Math.abs(a.t - CONT) ? b : a).foot, off = new V3(f.x, 0, f.z + .10).applyAxisAngle(new V3(0, 1, 0), YAW); RAIZ = new V3(0, 0, SPOT).sub(off); INI = RAIZ.clone().addScaledVector(ADIR, -2.75); }
function colocar() { // antes del lanzamiento
  J = null; pose = 'listo'; reloj.esc = 1; bola.position.set(0, .11, SPOT); bola.quaternion.identity(); por.reset(); K.mix.stopAllAction(); K.cur = null; G.mix.stopAllAction(); G.cur = null; K.root.visible = G.root.visible = true;
  K.root.position.copy(INI); K.root.rotation.set(0, YAW, 0); K.play('idle', { fade: 0, at: rnd(0, 4) }); G.root.position.set(0, 0, .12); G.root.rotation.set(0, 0, 0); G.mir.scale.set(1, 1, 1); G.play('ready', { fade: 0 }); gr.u.ex.value = .25;
}
// punto de la portería al que va el balón
function destino(k, aim) {
  const col = k.z % 3 - 1, alto = k.z < 3; let x = aim ? aim.x : col * rnd(2.35, 3.05) + (col ? 0 : rnd(-.5, .5)), y = aim ? aim.y : alto ? rnd(1.55, 2.12) : rnd(.18, .75);
  x = col ? col * cl(Math.abs(x), 1.35, 3.42) : cl(x, -1.1, 1.1); y = alto ? cl(y, 1.3, 2.26) : cl(y, .13, 1.12);
  const lado = k.d - 1, va = lado === col; if (k.res === 'gol' && va) { if (col) x = col * Math.max(Math.abs(x), alto ? 3.12 : 3.2); else { y = alto ? 2.24 : y; x = x >= 0 ? .95 : -.95; } }
  if (k.res === 'parada') { if (col) x = col * cl(Math.abs(x), 1.5, 2.95); else { x = cl(x, -.4, .4); y = alto ? cl(y, 1.9, 2.15) : cl(y, .85, 1.1); } }
  if (k.res === 'palo') { if (col) { x = col * (GW / 2 + .02); y = cl(y, .3, 2.2); } else y = GH + .03; }
  if (k.res === 'fuera') { if (alto || !col) { y = rnd(2.95, 3.5); x *= 1.08; } else { x = col * rnd(4.15, 4.7); } }
  return new V3(x, y, k.res === 'parada' && !col ? .48 : 0); // al centro la atrapa delante del cuerpo
}
function lanzar(k, o = {}) {
  const to = o.to || destino(k, o.aim), cur = o.curva != null ? o.curva : rnd(-.35, .35), vel = o.vel || 1, TF = (k.z < 3 ? .50 : .46) / vel;
  const tC = CARRERA + (CONT - KIN), tA = tC + TF, lado = k.d - 1; // tC: toque; tA: llega a la línea
  let port = null; if (lado) {
    const alto = o.dAlto != null ? o.dAlto : lado === k.z % 3 - 1 ? k.z < 3 : Math.random() < .5, n = alto ? 'high' : 'low', A = MG[n], tR = alto ? .86 : 1.02, t0 = alto ? .27 : .42, sp = 1.12, f = A.reduce((a, b) => Math.abs(b.t - tR) < Math.abs(a.t - tR) ? b : a);
    let gx = lado === k.z % 3 - 1 ? Math.abs(to.x) - .02 : rnd(2, 2.7), gy = lado === k.z % 3 - 1 ? to.y : alto ? rnd(1.4, 2) : rnd(.3, .7); if (k.res !== 'parada' && lado === k.z % 3 - 1) { gx -= k.res === 'gol' ? .52 : .35; gy -= alto ? .28 : -.05; } gx = cl(gx, 1.1, 3.0); gy = alto ? cl(gy, 1.15, 2.2) : cl(gy, .22, 1.05);
    port = { n, t0, sp, tR, ini: tA - (tR - t0) / sp, dx: gx - f.m.x, dy: gy - f.m.y, lado, z: k.res === 'parada' ? .14 - f.m.z : .05 };
  }
  J = { k, to, cur, TF, tC, tA, port, t: 0, golpe: false, llega: false, fin: tA + 2.2, vb: new V3(), libre: false, o, rep: !!o.rep, ev: o.ev || (() => { }) };
  K.root.position.copy(INI); K.root.rotation.set(0, YAW, 0); K.play('run', { fade: J.rep ? 0 : .12, speed: 1.05 }); pose = 'tiro'; if (!J.rep) son('silbato', .35);
}
const _d = new V3(), _a = new V3(), _b = new V3(), _c = new V3(), _w = new THREE.Quaternion(), _pq = new THREE.Quaternion();
function pBola(s, v) { const j = J, z = mix(SPOT, j.to.z, s), alto = j.to.y > 1.25, h = alto ? .34 : .06 + .1 * Math.abs(Math.sin(s * 7)) * (1 - s); return v.set(j.to.x * s + j.cur * Math.sin(Math.PI * s) * (.6 + .4 * s), mix(.11, j.to.y, Math.pow(s, alto ? .92 : 1.25)) + h * 4 * s * (1 - s) * .55, z); }
function pasoJugada(dt) {
  const j = J; if (!j) return; const t0 = j.t; j.t += dt; const t = j.t, kT = CARRERA;
  // lanzador
  if (t < kT) { const k = t / kT; K.root.position.lerpVectors(INI, RAIZ, k * .96); }
  else { if (t0 < kT) K.play('kick', { fade: .09, loop: false, at: KIN }); const k = cl((t - kT) / (j.tC - kT), 0, 1); K.root.position.lerpVectors(INI, RAIZ, .96 + .04 * k); }
  if (t > j.tC + .66 && !j.gesto && !j.rep) { j.gesto = true; const ok = j.k.res === 'gol'; K.play(ok ? 'cheer' : 'sad', { fade: .22, loop: false, at: ok ? CHEER : 0, speed: ok ? .55 : 1.05 }); }
  if (j.gesto) K.root.rotation.y = mix(K.root.rotation.y, YAW - .3, 1 - Math.exp(-dt * 6));
  // portero
  const p = j.port; if (p) {
    if (t0 < p.ini && t >= p.ini) { G.mir.scale.x = p.lado < 0 ? -1 : 1; G.play(p.n, { fade: .1, loop: false, speed: p.sp, at: p.t0 }); }
    if (t >= p.ini) { const ct = p.t0 + (t - p.ini) * p.sp, e = suave((ct - p.t0) / (p.tR - p.t0)), q = p.n === 'high' ? 1 - suave((ct - p.tR) / .42) : 1 - suave((ct - p.tR) / .3); G.root.position.set(p.lado * p.dx * e, Math.max(p.dy * e * q, p.n === 'low' ? -.02 : -.3 * e * q), mix(.12, p.z, e)); }
  } else if (j.k.d === 1) { const e = suave((t - j.tC + .05) / .35); G.root.position.x = mix(0, cl(j.to.x, -.5, .5), Math.abs(j.to.x) < 1.3 ? e : 0); }
  // balón
  if (!j.golpe && t >= j.tC) { j.golpe = true; son('chut', .9); if (!j.rep) vib(18); cam3.golpe = .5; }
  if (j.golpe && !j.libre) { const s = (t - j.tC) / j.TF; if (s < 1) { pBola(s, bola.position); giro(dt, 26); } else llega(j); }
  else if (j.libre && !j.pilla) fisica(j, dt);
  if (j.k.res === 'parada' && t > j.tC && t < j.tA + .12) { const w = suave((t - j.tC) / (j.TF * .8)); manos(w * (j.port ? .55 : 1)); }
  else if (j.pilla) { manos(1); G.root.updateMatrixWorld(true); bola.position.copy(G.pos('lh', _a)).add(G.pos('rh', _b)).multiplyScalar(.5); bola.position.z += .07; }
  if (t >= j.fin && !j.done) { j.done = true; j.ev('fin'); }
}
function manos(w) { G.root.updateMatrixWorld(true); for (const [u, f, h, dx] of [['la', 'lf', 'lh', .09], ['ra', 'rf', 'rh', -.09]]) { const T = _c.copy(J.libre ? J.to : bola.position); T.x += dx; if (J.port === null) T.z += .05; for (let i = 0; i < 2; i++) for (const b of [f, u]) { const o = G.b[b], a = o.getWorldPosition(_a), hh = G.b[h].getWorldPosition(_b).sub(a).normalize(), tt = T.clone().sub(a).normalize(); _w.setFromUnitVectors(hh, tt); _q.identity().slerp(_w, w); if (G.mir.scale.x < 0) { /* espejo: el giro se pasa al espacio reflejado */ _q.set(_q.x, -_q.y, -_q.z, _q.w); } o.parent.getWorldQuaternion(_pq); if (G.mir.scale.x < 0) { o.parent.matrixWorld.decompose(_a, _pq, _b); return; } o.quaternion.premultiply(_pq.clone().invert().multiply(_q).multiply(_pq)); o.updateMatrixWorld(true); } } G.ayuda(); }
const EJE = new V3(1, 0, 0); function giro(dt, w) { bola.quaternion.premultiply(_q.setFromAxisAngle(EJE, -w * dt)); }
function llega(j) {
  j.libre = true; pBola(1, bola.position); j.pilla = j.k.res === 'parada' && !j.port; const r = j.k.res, vz = -SPOT / j.TF; j.vb.set((j.to.x) / j.TF * .75 - j.cur * 1.2, r === 'gol' ? (j.to.y > 1.25 ? 1.2 : -.4) : 0, vz);
  if (r === 'parada') { const s = Math.sign(j.to.x) || (Math.random() < .5 ? -1 : 1); if (j.to.y > 1.25) j.vb.set(s * 5.2, 3.4, -vz * .03 + 2.2); else j.vb.set(s * 4.4, 1.7, 5.2); son('chut', .6, .75); son('gol', .55); }
  if (r === 'palo') { if (Math.abs(j.to.x) > 3) j.vb.set(-Math.sign(j.to.x) * 5, 1.2, 10.5); else j.vb.set(j.to.x * .6, 4.6, 8.6); son('chut', 1, 1.9); son('uy', .9); cam3.golpe = 1; }
  if (r === 'fuera') { son('uy', .9); } if (r === 'gol') { son('red', .9); son('gol', .95); gr.u.ex.value = 1; if (!j.rep) vib([30, 40, 90]); }
  if (r !== 'gol' && !j.rep) { gr.u.ex.value = r === 'parada' ? .8 : .1; vib([40, 40, 40]); } j.ev('llega');
}
function fisica(j, dt) {
  const b = bola.position, v = j.vb, n = Math.max(1, Math.ceil(dt / .006)), h = dt / n; for (let i = 0; i < n; i++) {
    v.y -= 9.8 * h; b.addScaledVector(v, h); if (b.y < .11) { b.y = .11; if (v.y < 0) v.y *= -.52; if (Math.abs(v.y) < .4) v.y = 0; v.x *= 1 - 1.4 * h * 6; v.z *= 1 - 1.4 * h * 6; }
    if (j.k.res === 'gol' && b.z < 0) { const zf = por.fondoZ(b.y) - .34; if (b.z - .11 < por.fondoZ(b.y)) { por.empuja(b); v.multiplyScalar(1 - Math.min(1, 26 * h)); v.z += 34 * h * (b.z < zf ? 3 : 1); } if (b.y > GH - .3) { por.empuja(b); v.y -= 60 * h; } const X = GW / 2 - .1; if (Math.abs(b.x) > X) { b.x = Math.sign(b.x) * X; v.x *= -.15; } }
    else if (b.z < -4.45 && b.y < 1 && v.z < 0 && j.k.res !== 'gol') { v.z *= -.4; } if (b.z < -8) { b.z = -8; v.z *= -.2; v.x *= .5; }
  } giro(dt, Math.min(26, v.length() / .11));
}

/* ---------- cámaras ---------- */
const cam3 = { m: 'intro', p: new V3(0, 6, 30), l: new V3(0, 2, 0), f: 50, t: 0, golpe: 0, T: 0 };
function encuadre(ancho, d) { const a = cam.aspect; return cl(2 * Math.atan(Math.max(ancho / 2 / d / a, .27)) * 180 / Math.PI, 30, 68); }
function corte(m) { cam3.m = m; cam3.t = 0; ponCam(0, true); }
function ponCam(dt, seco) {
  const c = cam3; c.t += dt; c.T += dt; const t = c.t, p = _a, l = _b, tall = cl((1.1 - cam.aspect) / .6, 0, 1); let f = 50, k = 3.2;
  if (c.m === 'intro') { const e = suave(t / 5); p.set(mix(-15, 1.0, e), mix(8.5, 2.5, e), mix(27, 19.4, e)); l.set(0, mix(5.5, 1.5, e), 0); f = encuadre(mix(11, 8.9, e), 19); k = 30; }
  else if (c.m === 'tiro') { const av = J && J.golpe ? suave((J.t - J.tC) / .8) : 0; const z = mix(19.2, 15.2, av); p.set(mix(.12, .3, av), mix(2.25, 1.8, av), z); l.set(0, mix(1.45, 1.3, av) + tall * .1, 0); f = encuadre(mix(8.7, 8.1, av), z); k = 6; }
  else if (c.m === 'para') { const av = J && J.golpe ? suave((J.t - J.tC) / .5) : 0, x = J && J.port ? J.port.lado * 1.15 * av : 0; p.set(x * .6, 2.35, -5.9); l.set(x, 1.15, 5); f = mix(58, 66, tall); k = 9; }
  else if (c.m === 'gol') { const h = K.pos('head', _c); p.set(h.x + .5 + t * .12, 1.36, h.z - 3.5); l.set(h.x, h.y - .30 - tall * .08, h.z); f = 34 + tall * 4; k = 8; }
  else if (c.m === 'gk') { const h = G.pos('head', _c), q = G.pos('hips', _d); p.set((h.x + q.x) * .3 + .3, 1.05, 5.1 - t * .15); l.set((h.x + q.x) / 2, Math.max(.75, (h.y + q.y) / 2), 0); f = 34 + tall * 10; k = 7; }
  else if (c.m === 'rep') { const s = J && J.to.x > 0 ? 1 : -1; p.set(s * -3.6, .75, 8.2 - t * .2); l.set((J ? J.to.x : 0) * .52, 1.25, 0); f = encuadre(5.4, 8.4); k = 8; }
  else if (c.m === 'rep2') { p.set(1.75, .42, 13.4); l.set(.1, 1.45, 0); f = encuadre(8, 13.6); k = 6; }
  if (seco) { c.p.copy(p); c.l.copy(l); c.f = f; } else { const e = 1 - Math.exp(-dt * k); c.p.lerp(p, e); c.l.lerp(l, e); c.f = mix(c.f, f, e); }
  c.golpe = Math.max(0, c.golpe - dt * 2.4); const g = c.golpe * c.golpe * .05, T = c.T; cam.position.set(c.p.x + Math.sin(T * .7) * .012 + Math.sin(T * 61) * g, c.p.y + Math.sin(T * .9 + 1) * .01 + Math.sin(T * 53) * g, c.p.z); cam.lookAt(c.l); if (Math.abs(cam.fov - c.f) > .01) { cam.fov = c.f; cam.updateProjectionMatrix(); }
  por.mat.uniforms.op.value = c.m === 'para' ? .42 : 1; if (gr.valla) gr.valla.visible = c.m !== 'para';
}

/* ---------- gesto: deslizar desde el balón hacia la portería ---------- */
const lienzo = $('#g'), cx = lienzo.getContext('2d'); const D = { on: false, pts: [], aim: null, hint: 0 };
function trazo() { const r = Math.min(devicePixelRatio || 1, 2); lienzo.width = innerWidth * r; lienzo.height = innerHeight * r; cx.setTransform(r, 0, 0, r, 0, 0); }
const ray = new THREE.Raycaster(), pl = new THREE.Plane(new V3(0, 0, 1), 0); function aPorteria(x, y) { ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, cam); const v = new V3(); return ray.ray.intersectPlane(pl, v) ? v : null; }
const aPant = v => { const q = v.clone().project(cam); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
function apunta() { // fin del gesto = destino; lo que se arquea el trazo = efecto
  const P = D.pts, a = P[0], b = P[P.length - 1], q = aPorteria(b[0], b[1]); if (!q) return null; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let dev = 0; if (L > 40) for (const p of P) { const d = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L; if (Math.abs(d) > Math.abs(dev)) dev = d; }
  const dt = Math.max(60, b[2] - a[2]); return { x: cl(q.x, -3.4, 3.4), y: cl(q.y, .16, 2.24), curva: cl(-dev / Math.max(80, L) * 5.5, -1.25, 1.25), fuerza: cl(L / dt / 1.6, 0, 1), L, dentro: Math.abs(q.x) < 4.4 && q.y > -.6 && q.y < 3.4 };
}
function zona(a) { return (a.y > 1.22 ? 0 : 3) + (a.x < -1.22 ? 0 : a.x > 1.22 ? 2 : 1); }
const NZ = ['Escuadra izquierda', 'Arriba al centro', 'Escuadra derecha', 'Abajo a la izquierda', 'Raso al centro', 'Abajo a la derecha'];
lienzo.addEventListener('pointerdown', e => { ac(); if (F.on && F.toque && F.toque()) return; if (saltar()) return; if (!modo) return; D.on = true; D.pts = [[e.clientX, e.clientY, performance.now()]]; D.aim = null; try { lienzo.setPointerCapture(e.pointerId); } catch (x) { } });
lienzo.addEventListener('pointermove', e => { if (!D.on) return; const l = D.pts[D.pts.length - 1]; if (Math.hypot(e.clientX - l[0], e.clientY - l[1]) < 3) return; D.pts.push([e.clientX, e.clientY, performance.now()]); if (D.pts.length > 90) D.pts.splice(1, 1); D.aim = apunta(); });
const suelta = () => {
  if (!D.on) return; D.on = false; const P = D.pts, a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!modo) return;
  if (modo === 'keep') { const dx = b[0] - a[0], dy = b[1] - a[1]; let v = null, alto = true; if (L < 26) v = b[0] < innerWidth * .36 ? -1 : b[0] > innerWidth * .64 ? 1 : 0; else { v = Math.abs(dx) < Math.abs(dy) * .45 ? 0 : Math.sign(dx); alto = dy < L * .12; } elegido('d', 1 - v, { alto }); return; } // desde detrás del portero, la derecha de la pantalla es la izquierda del lanzador
  const q = L < 26 ? (() => { const w = aPorteria(b[0], b[1]); return w && Math.abs(w.x) < 3.7 && w.y > -.2 && w.y < 2.7 ? { x: cl(w.x, -3.4, 3.4), y: cl(w.y, .16, 2.24), curva: 0, fuerza: .6 } : null; })() : D.aim || apunta();
  if (!q || (L >= 26 && !q.dentro)) { aviso('Desliza desde el balón hasta la portería'); return; } elegido('s', zona(q), q);
};
lienzo.addEventListener('pointerup', suelta); lienzo.addEventListener('pointercancel', () => { D.on = false; });
let modo = null, mio = null; // modo: 'shoot' | 'keep' | null
function elegido(rol, v, q) { mio = q; modo = null; vib(12); if (F.on) return F.elige(rol, v, q); parentPost({ type: 'pk-pick', role: rol, v, ...(rol === 's' && AN.on ? { q: AN.q(AN.v()) } : {}) }); }
let avT = 0; function aviso(t) { const e = $('#av'); e.textContent = t; e.classList.add('on'); avT = 1.6; }
function dibuja(dt) {
  cx.clearRect(0, 0, innerWidth, innerHeight); if (avT > 0 && (avT -= dt) <= 0) $('#av').classList.remove('on');
  const mira = (q, a = 1) => { const [x, y] = aPant(new V3(q.x, q.y, 0)), r = 15 + Math.sin(reloj.t * 7) * 1.5; cx.globalAlpha = a; cx.lineWidth = 3; cx.strokeStyle = '#ffb21e'; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.stroke(); cx.lineWidth = 2; cx.strokeStyle = '#fff'; for (let i = 0; i < 4; i++) { const n = i * Math.PI / 2, c = Math.cos(n), s = Math.sin(n); cx.beginPath(); cx.moveTo(x + c * (r - 5), y + s * (r - 5)); cx.lineTo(x + c * (r + 6), y + s * (r + 6)); cx.stroke(); } cx.fillStyle = '#ffb21e'; cx.beginPath(); cx.arc(x, y, 3, 0, 7); cx.fill(); cx.globalAlpha = 1; };
  if (D.on && modo === 'shoot' && D.pts.length > 2) { const P = D.pts, n = P.length; cx.lineCap = 'round'; for (let i = 1; i < n; i++) { const k = i / n; cx.strokeStyle = `rgba(255,${178 + 60 * (1 - k) | 0},${30 + 160 * (1 - k) | 0},${.15 + .8 * k})`; cx.lineWidth = 2 + 7 * k; cx.beginPath(); cx.moveTo(P[i - 1][0], P[i - 1][1]); cx.lineTo(P[i][0], P[i][1]); cx.stroke(); } if (D.aim && D.aim.dentro) { mira(D.aim); etiqueta(D.aim); } }
  else if (modo === 'shoot') { const k = (reloj.t * .75) % 1.35, a = aPant(new V3(0, .11, SPOT)), b = aPant(new V3(2.3, 1.75, 0)); if (k < 1) { const e = suave(k), X = i => a[0] + (b[0] - a[0]) * i + Math.sin(i * Math.PI) * -26, Y = i => a[1] + (b[1] - a[1]) * i; cx.lineCap = 'round'; cx.lineWidth = 4; for (let i = 0; i < 16; i++) { const s0 = e * i / 16, s1 = e * (i + 1) / 16; cx.strokeStyle = `rgba(255,255,255,${.5 * i / 16 * (1 - k * .5)})`; cx.beginPath(); cx.moveTo(X(s0), Y(s0)); cx.lineTo(X(s1), Y(s1)); cx.stroke(); } cx.fillStyle = `rgba(255,255,255,${.85 * (1 - k * .6)})`; cx.beginPath(); cx.arc(X(e), Y(e), 11, 0, 7); cx.fill(); } }
  else if (modo === 'keep') { if (D.on && D.pts.length > 2) { const a = D.pts[0], b = D.pts[D.pts.length - 1]; cx.lineCap = 'round'; cx.lineWidth = 9; cx.strokeStyle = 'rgba(120,205,255,.85)'; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); } else { const y = innerHeight * .62, w = (reloj.t * 1.1) % 1; cx.strokeStyle = `rgba(140,215,255,${.75 * (1 - w)})`; cx.lineWidth = 6; cx.lineCap = cx.lineJoin = 'round'; for (const s of [-1, 1]) { const x = innerWidth / 2 + s * (innerWidth * .2 + w * innerWidth * .17); cx.beginPath(); cx.moveTo(x - s * 13, y - 20); cx.lineTo(x + s * 5, y); cx.lineTo(x - s * 13, y + 20); cx.stroke(); } } }
  if (mio && !D.on && !J && !F.on && mio.x != null && E.role === 'shoot') mira(mio, .9);
  if (F.on) F.dibuja(cx); else if (AN.on && modo === 'shoot') { AN.t += dt; pintaAnillo(cx, AN.v()); }
}
function etiqueta(q) { const z = zona(q), [x, y] = aPant(new V3(q.x, q.y, 0)), t = NZ[z], r = z < 3 && z !== 1 ? 'difícil de parar, fácil de fallar' : ''; cx.font = "800 15px Barlow,system-ui,sans-serif"; cx.textAlign = 'center'; const w = Math.max(cx.measureText(t).width, r ? 192 : 0) + 20, X = cl(x, w / 2 + 8, innerWidth - w / 2 - 8), Y = y - 44 - (r ? 16 : 0); cx.fillStyle = 'rgba(5,12,8,.82)'; cx.beginPath(); cx.roundRect ? cx.roundRect(X - w / 2, Y - 14, w, r ? 42 : 26, 9) : cx.rect(X - w / 2, Y - 14, w, r ? 42 : 26); cx.fill(); cx.fillStyle = '#fff'; cx.fillText(t, X, Y + 4); if (r) { cx.font = "600 13px Barlow,system-ui,sans-serif"; cx.fillStyle = '#ffc65a'; cx.fillText(r, X, Y + 21); } }

/* ---------- estado que manda el juego (tanda en directo y reto diario) ---------- */
const E = { i: -1, visto: -1, role: '', fase: '', listo: false };
function estado(st) {
  if (!E.listo || F.on) return; const nuevo = st.i !== E.i;
  if (nuevo) { E.i = st.i; mio = null; rep = null; AN.on = !!st.anillo; AN.t = 0; AN.ph = rnd(0, 6); vestir(st); colocar(); corte(st.phase === 'intro' ? 'intro' : st.role === 'keep' ? 'para' : 'tiro'); $('#rp').classList.remove('on'); if (st.phase !== 'intro') son('silbato', .5); }
  if (E.fase === 'intro' && st.phase === 'choose') corte(st.role === 'keep' ? 'para' : 'tiro');
  if (st.phase === 'choose') E.role = st.role; E.fase = st.phase; modo = st.phase === 'choose' && !st.picked && !J ? (st.role === 'shoot' ? 'shoot' : st.role === 'keep' ? 'keep' : null) : null; if (!modo) D.on = false;
  if (st.phase === 'show' && st.kick && E.visto !== st.i) { E.visto = st.i; modo = null; const mk = E.role === 'shoot' && mio ? mio : null; lanzar(st.kick, { aim: mk, curva: mk ? mk.curva : null, ev: x => trasTiro(x, st) }); if (cam3.m === 'intro') corte('tiro'); }
}
let rep = null;
function trasTiro(x, st) { // tras el tiro: primer plano y, si hay tiempo (reto y entrenamiento), repetición a cámara lenta
  const r = st.kick.res; if (x === 'llega') { parentPost({ type: 'pk-llega', i: st.i }); if (cam3.m === 'tiro' || cam3.m === 'para') setTimeout(() => { if (J && !J.rep && E.i === st.i) corte(r === 'gol' ? 'gol' : r === 'parada' ? 'gk' : 'gol'); }, r === 'gol' ? 620 : 700); if (r === 'gol' && st.lento) lanzaConfeti(EQ[st.s].colors[0], EQ[st.s].colors[1]); }
  if (x === 'fin') { if (!st.lento) { return; } repite(st.kick, () => parentPost({ type: 'pk-done', i: st.i })); }
}
function repite(k, fin) { const j = J, o = { ...j.o, to: j.to, curva: j.cur, dAlto: j.port ? j.port.n === 'high' : null, rep: true }; colocar(); o.ev = x => { if (x === 'fin') { acaba(); } }; lanzar(k, o); J.fin = J.tA + .62; J.port && j.port && (J.port = { ...j.port }); J.t = CARRERA * .72; pasoJugada(0); reloj.esc = .42; corte(k.res === 'gol' && Math.random() < .5 ? 'rep2' : 'rep'); $('#rp').classList.add('on'); const acaba = () => { if (!rep) return; rep = null; reloj.esc = 1; $('#rp').classList.remove('on'); fin(); }; rep = { acaba }; }
function saltar() { if (rep) { rep.acaba(); return true; } return false; }

/* ---------- entrenamiento libre: tirar y parar por turnos, con puntería, efecto, potencia y tiempo de verdad ---------- */
const F = { on: false, n: 0, racha: 0, mejor: 0, rol: 'shoot', fase: '', nivel: 0 };
F.empieza = d => { F.on = true; F.n = F.racha = F.gol = F.par = 0; F.mejor = +d.mejor || 0; F.d = d; F.turno('shoot'); };
F.turno = rol => { F.rol = rol; F.n++; F.nivel = Math.min(1, F.racha / 10); mio = null; rep = null; const d = F.d, i = (F.n - 1 >> 1) % d.tk.length; vestir(rol === 'shoot' ? { s: 0, tk: d.tk[i], gk: d.gkR } : { s: 1, tk: d.tkR[i % d.tkR.length], gk: d.gk }); colocar(); corte(rol === 'shoot' ? 'tiro' : 'para'); F.fase = 'elige'; F.t = 0; F.ph = rnd(0, 6); modo = rol; $('#rp').classList.remove('on'); F.avisa(); son('silbato', .4); if (rol === 'keep') { modo = null; F.fase = 'espera'; F.esp = rnd(1.1, 2.0); } };
F.avisa = (x = {}) => parentPost({ type: 'pk-free', rol: F.rol, n: F.n, racha: F.racha, mejor: F.mejor, gol: F.gol, par: F.par, fase: F.fase, ...x });
F.anillo = () => .5 + .5 * Math.sin(F.t * (3.4 + 2.2 * F.nivel) + F.ph); // 0 = perfecto
const AN = { on: false, t: 0, ph: 0, v: () => .5 + .5 * Math.sin(AN.t * 3.4 + AN.ph), q: a => a < .12 ? 'verde' : a < .42 ? 'amarillo' : 'malo' };
function pintaAnillo(c, a) { const [x, y] = aPant(bola.position), [, y2] = aPant(new V3(0, .33, SPOT)), r0 = Math.max(9, (y - y2) * .62), r = r0 * (1.35 + a * 2.6); c.lineWidth = 3.5; c.strokeStyle = a < .12 ? '#36e07a' : a < .42 ? '#ffd23e' : 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(54,224,122,.8)'; c.beginPath(); c.arc(x, y, r0 * 1.35, 0, 7); c.stroke(); }
F.elige = (rol, v, q) => {
  if (rol === 's') { const a = F.anillo(), pre = 1 - a, vel = mix(.86, 1.16, q.fuerza), riesgo = .10 + .62 * a * a + .22 * Math.max(0, q.fuerza - .8) * 2; const ang = rnd(0, 6.28), r = riesgo * Math.sqrt(Math.random()), x = q.x + Math.cos(ang) * r * 1.25, y = q.y + Math.sin(ang) * r;
    const lee = Math.random() < .40 + .22 * F.nivel, col = x < -1.22 ? 0 : x > 1.22 ? 2 : 1, d = lee ? col : [0, 1, 2, 0, 2][Math.random() * 5 | 0], z = (y > 1.22 ? 0 : 3) + col; let res = 'gol', to = new V3(x, y, 0); const ax = Math.abs(x);
    if (Math.abs(ax - GW / 2) < .10 && y < GH + .1) { res = 'palo'; to.x = Math.sign(x) * (GW / 2 + .02); } else if (Math.abs(y - GH) < .09 && ax < GW / 2) { res = 'palo'; to.y = GH + .03; } else if (ax > GW / 2 || y > GH) res = 'fuera'; else if (d === col) { const alc = col === 1 ? 9 : mix(2.72, 3.12, F.nivel) + (lee ? .1 : 0) - (vel - 1) * 1.3 - Math.abs(q.curva) * .18; if (col === 1 ? y < 2.05 : Math.hypot(ax, Math.max(0, y - 1.5) * .9) < alc) res = 'parada'; }
    if (to.y < .13) to.y = .13; F.lanza({ z, d, res }, { to, curva: q.curva, vel }, pre > .9 ? '¡Golpeo perfecto!' : pre > .6 ? 'Buen golpeo' : 'Golpeo forzado'); }
  else F.dive = { d: v, alto: q.alto, t: J ? J.t : 0 };
};
F.lanza = (k, o, txt) => { F.fase = 'tiro'; F.avisa({ txt }); lanzar(k, { ...o, ev: x => F.tras(x, k) }); };
F.tras = (x, k) => { const bien = F.rol === 'shoot' ? k.res === 'gol' : k.res !== 'gol'; if (x === 'llega') { if (bien) { F.racha++; F.rol === 'shoot' ? F.gol++ : F.par++; } else F.racha = 0; F.mejor = Math.max(F.mejor, F.racha); F.fase = 'res'; F.avisa({ res: k.res, bien }); if (k.res === 'gol' && F.rol === 'shoot' && F.racha % 5 === 0) lanzaConfeti(EQ[0].colors[0], EQ[0].colors[1]); setTimeout(() => { if (F.on && J && !J.rep) corte(k.res === 'parada' ? 'gk' : 'gol'); }, 640); } if (x === 'fin') { const s = () => F.on && F.turno(F.rol === 'shoot' ? 'keep' : 'shoot'); if (F.rol === 'keep' || k.res === 'parada' || k.res === 'palo' || Math.random() < .5) repite(k, s); else s(); } };
F.paso = dt => { F.t += dt; if (F.rol !== 'keep') return;
  if (F.fase === 'espera' && F.t > F.esp) { F.fase = 'para'; F.dive = null; const col = [0, 0, 1, 2, 2][Math.random() * 5 | 0], alto = Math.random() < .42, x = col === 1 ? rnd(-.7, .7) : (col - 1) * rnd(1.9, 3.0 + .3 * F.nivel), to = new V3(x, alto ? rnd(1.4, 2.15) : rnd(.2, .9), 0); F.sk = { z: (alto ? 0 : 3) + col, col, alto }; F.avisa(); lanzar({ z: F.sk.z, d: 1, res: 'gol' }, { to, vel: mix(.62, .84, F.nivel), curva: rnd(-.4, .4), ev: q => F.tras(q, J.k) }); J.port = null; J.espera = true; modo = 'keep'; F.lim = J.tA - .10; }
  if (F.fase === 'para' && J && J.espera && !J.libre) { if (F.dive && !F.ya) { F.ya = true; modo = null; const d = F.dive.d, s = F.sk, ok = d === s.col, n = F.dive.alto ? 'high' : 'low', lado = d - 1, tarde = J.t > F.lim; const bueno = ok && !tarde && (d === 1 || F.dive.alto === s.alto || Math.abs(J.to.x) < 2.45); J.k = { z: s.z, d, res: bueno ? 'parada' : 'gol' }; J.o = { ...J.o, dAlto: F.dive.alto };
      if (lado) { const A = MG[n], tR = n === 'high' ? .86 : 1.02, q = Math.max(.16, J.tA - J.t), t0 = n === 'high' ? .30 : .46, sp = cl((tR - t0) / q, .8, 2.1), f = A.reduce((a, b) => Math.abs(b.t - tR) < Math.abs(a.t - tR) ? b : a), gx = ok ? Math.abs(J.to.x) - (bueno ? .02 : .5) : 2.3, gy = ok ? J.to.y - (bueno ? 0 : .3) : n === 'high' ? 1.7 : .5; J.port = { n, t0, sp, tR, ini: J.t + .001, dx: cl(gx, 1.1, 3.05) - f.m.x, dy: cl(gy, n === 'high' ? 1.15 : .22, n === 'high' ? 2.2 : 1.05) - f.m.y, lado, z: bueno ? .14 - f.m.z : .05 }; } } }
  if (F.fase !== 'para') F.ya = false; };
F.dibuja = c => { if (F.fase === 'elige' && F.rol === 'shoot') pintaAnillo(c, F.anillo()); };

/* ---------- bucle y arranque ---------- */
function cuadro(dt) { reloj.t += dt; const d = dt * reloj.esc; K.paso(d); G.paso(d); if (F.on) F.paso(d); pasoJugada(d); por.paso(d); gr.paso(dt, reloj.t); pasoConfeti(dt); ponCam(dt); const b = bola.position, s = 1 + b.y * .5; sombraB.position.set(b.x + b.y * .35, .008, b.z - b.y * .5); sombraB.scale.setScalar(s); sombraB.material.opacity = Math.max(0, .34 - b.y * .16); dibuja(dt); }
let parado = false; function bucleR(now) { if (parado) return; requestAnimationFrame(bucleR); if (document.hidden) { reloj.last = now; return; } const ms = now - reloj.last; reloj.last = now; cuadro(Math.min(.05, ms / 1000)); R.render(scene, cam); calidad(ms); }
async function empezar() {
  await montar(); raices(); EQ = [{ colors: ['#1f9d55', '#ffffff'] }, { colors: ['#c8102e', '#ffffff'] }]; colocar(); corte('intro'); try { await Promise.race([document.fonts.load("900 40px 'Big Shoulders Display'"), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  addEventListener('message', e => { if (e.origin !== location.origin || !e.data) return; const d = e.data;
    if (d.type === 'pk-init') { EQ = [d.H, d.A].map(t => ({ name: t.name, colors: t.colors || ['#1f9d55', '#ffffff'], tex: escTex(t.crest) })); vest = ''; const nm = EQ.map(x => String(x.name || '').toUpperCase()).filter(Boolean); gr.led(['LIGA DE AMIGOS', nm[0] || '', '¡VAMOS!', 'LIGA DE AMIGOS', nm[1] || 'PENALTIS', 'EN DIRECTO'].filter(Boolean), EQ[0].colors[0], EQ[1].colors[0]); ac(); E.listo = true; E.i = -1; R.compile(scene, cam); parentPost({ type: 'pk-ok' }); }
    else if (d.type === 'pk-state') estado(d); else if (d.type === 'pk-final') { gr.u.ex.value = 1; son('gol', 1); lanzaConfeti(EQ[d.s].colors[0], EQ[d.s].colors[1]); } else if (d.type === 'pk-free') { F.empieza(d); } });
  window.__pk = { E, F, get J() { return J; }, cam3, corte, colocar, lanzar, repite, K, G, bola, reloj, vestir, para: () => { parado = true; }, paso: dt => { cuadro(dt); }, pinta: () => R.render(scene, cam), R, scene, cam, por, gr, set EQ(v) { EQ = v; vest = ''; }, get modo() { return modo; }, elegido, aPant, V3 };
  reloj.last = performance.now(); requestAnimationFrame(bucleR); $('#ld').remove(); parentPost({ type: 'palco-ready' });
}
empezar().catch(err => { console.error(err); parentPost({ type: 'palco-error', msg: String(err && err.message) }); $('#ld').textContent = 'No se ha podido cargar el 3D'; });
