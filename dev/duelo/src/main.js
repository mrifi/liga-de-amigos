// Duelo: dos boxeadores 3D que se pegan según va el partido. La página (demo.html) manda: golpe(lado, tipo), gol(lado), final(lado | -1).
import * as THREE from 'three';
import { cargar } from './boxeador.js'; import { Ring, entorno, cinturon } from './ring.js';
const lim = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, _v = new THREE.Vector3(), _w = new THREE.Vector3();
class Duelo {
  constructor(host, o) { this.host = host; this.o = o; this.lis = false; }
  async carga() {
    const r = this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; this.host.appendChild(r.domElement); r.domElement.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%';
    const s = this.s = new THREE.Scene(); s.background = new THREE.Color('#04070a'); s.environment = entorno(r); this.cam = new THREE.PerspectiveCamera(30, 1, .1, 60); this.dpr = Math.min(2, devicePixelRatio || 1);
    s.add(new THREE.HemisphereLight('#dbe8ff', '#5a6a58', .9)); const l = this.luz = new THREE.DirectionalLight('#fff1d8', 2.7); l.position.set(1.2, 6.5, 4.2); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3, near: 1, far: 14 }); l.shadow.bias = -.0006; l.shadow.normalBias = .03; s.add(l, l.target);
    this.cL = [-1, 1].map(k => { const p = new THREE.PointLight('#fff', 16, 9, 1.8); p.position.set(k * 3.1, 2.3, -1.6); s.add(p); return p; });
    this.ring = new Ring(s, this.o.img); this.cin = cinturon(); this.cin.visible = false; s.add(this.cin); this.haz = new THREE.PointLight('#ffd070', 0, 4, 1.6); s.add(this.haz);
    const P = await Promise.all(['cresta', 'bigote'].map(n => cargar(this.o.base, n))); this.f = P.map((b, i) => { s.add(b.root); return { b, i, d: i ? -1 : 1, x: 0, tx: 0, z: 0, tz: 0, ry: 0, try: 0, caido: false }; }); P[1].espejo(); this.cabs = P.map(() => ({ p: new THREE.Vector3(), v: 0 }));
    this.ca = { x: 0, y: 1.02, d: 1, a: 0, tx: 0, ty: 1.02, td: 1, ta: 0, tem: 0, acer: 0 }; this.T = 0; this.ev = []; this.vel = 1; this.lento = 0; this.cx = 0; this.reinicia(); this.mide(); new ResizeObserver(() => this.mide()).observe(this.host);
    this.ult = performance.now(); this.med = { n: 0, t: 0 }; const k = t => { if (this.muerto) return; requestAnimationFrame(k); if (document.hidden) { this.ult = t; return; } const dt = Math.min(.05, (t - this.ult) / 1000); this.ult = t; this.calidad(dt); this.paso(dt); r.render(s, this.cam); }; r.compile(s, this.cam); requestAnimationFrame(k); this.lis = true; return this;
  }
  mide() { const w = this.host.clientWidth || 300, h = this.host.clientHeight || 300; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  calidad(dt) { const m = this.med; m.n++; m.t += dt; if (m.t > 2.5) { const f = m.n / m.t; m.n = m.t = 0; this.fps = Math.round(f); if (f < 38 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - .35); this.mide(); } } }
  equipos(A, B) { this.eq = [A, B]; this.f.forEach((f, i) => { const t = this.eq[i]; f.b.colores(t.colors[0], t.colors[1], i ? '#1c4fd0' : '#d01f2a'); }); this.ring.equipa(A, B); this.cL[0].color.set(A.luz); this.cL[1].color.set(B.luz); }
  reinicia() { this.ev = []; this.fase = 'pelea'; this.vel = 1; this.lento = 0; this.cx = 0; this.sep = 1.22; this.oc = 0; this.cola = []; this.ring.limpia(); this.ring.go = []; this.cin.visible = false; this.cin.parent !== this.s && this.s.add(this.cin); this.haz.intensity = 0; this.g = [0, 0]; Object.assign(this.ca, { tx: 0, ty: 1.02, td: 1, ta: 0 });
    this.f.forEach(f => { f.b.dano(0); f.b.grogui = f.grB = 0; f.b.cinto = 0; f.b.incT = 0; f.caido = false; f.tz = f.z = 0; f.try = f.ry = 0; f.libre = false; f.b.cl = null; f.b.guardia(); f.x = -f.d * 1.5; f.tx = -f.d * this.sep / 2; }); }
  en(t, f) { this.ev.push({ t: this.T + t, f }); }
  son(k, v) { this.o.son && this.o.son(k, v); }
  cab(i) { return this.f[i].b.hueso('head', new THREE.Vector3()).add(_w.set(0, .16, 0)); }
  // un golpe que llega a la cara del otro. f: fuerza
  da(i, f, o = {}) { const v = this.f[1 - i], at = this.f[i], p = this.cab(1 - i), c = p.clone().add(_v.set(-at.d * .12, -.02, .16)); this.son('golpe', f); if (o.para) { v.b.vAp -= f; v.b.recibe(f * .25, at.d); this.ca.tem = Math.max(this.ca.tem, f * .25); return; }
    v.b.recibe(f, at.d * (o.lado || 1)); this.ca.tem = Math.max(this.ca.tem, f * .75); v.tx += at.d * .07 * f; this.ring.salpica(c, at.d, Math.round(4 + f * 9), v.b.nivel > 1 ? .55 : .12, .6 + f * .5); this.ring.ani = Math.max(this.ring.ani, .3 + f * .25); if (!o.sin && (f > .55 || Math.random() < .4)) this.ring.onoma(c.add(_v.set(at.d * .22, .30, .3))); this.o.dado && this.o.dado(1 - i, f); }
  acerca(i, d, v = 7) { const a = this.f[i], b = this.f[1 - i]; a.tx = b.x - a.d * d; a.v = v; }
  libre() { return this.fase === 'pelea' && this.T > this.oc; }
  // tipos: jab, unodos, serie, gancho, fuerte, fallo
  golpe(i, tipo = 'jab') {
    if (!this.libre()) return false; const a = this.f[i], b = this.f[1 - i], B = a.b, V = b.b, k = 1.15; let fin = 1;
    const sigue = () => { B.guardia(); a.v = 3.2; }, tocado = (t1, q = 1.5) => { V.pon('cara', { t0: .1, t1, vel: q, mez: .08, fin: () => V.guardia() }); };
    if (tipo === 'jab') { const pa = Math.random() < .35; this.acerca(i, 1.02); B.pon('directos', { t0: .12, t1: .62, vel: k, mez: .1, fin: sigue }); this.en(.27 / k, () => this.da(i, pa ? .4 : .42, { para: pa })); fin = .75; }
    else if (tipo === 'unodos') { this.acerca(i, .98); B.pon('directos', { t0: .12, t1: .88, vel: k, mez: .1, fin: sigue }); this.en(.27 / k, () => this.da(i, .35)); this.en(.57 / k, () => { this.da(i, .7, { lado: -1 }); tocado(1.5, 1.9); }); fin = 1.3; }
    else if (tipo === 'serie') { this.acerca(i, .98); B.pon('directos', { t0: .12, t1: 1.65, vel: k, mez: .1, fin: sigue }); [.27, .57, .77, .98].forEach((t, n) => this.en(t / k, () => this.da(i, .36 + n * .1, { lado: n % 2 ? -1 : 1 }))); this.en(.98 / k, () => tocado(2.0, 1.6)); fin = 2; }
    else if (tipo === 'gancho') { this.acerca(i, .84); B.pon('gancho', { t0: .05, t1: .62, vel: k, mez: .1, fin: sigue }); this.en(.36 / k, () => { this.da(i, .85); tocado(2.0, 1.6); }); fin = 1.7; }
    else if (tipo === 'fuerte') { this.acerca(i, .78); B.pon('gancho', { t0: .42, t1: 1.75, vel: k, mez: .12, fin: sigue }); this.en(.52 / k, () => { this.da(i, 1.05); tocado(2.3, 1.35); V.grogui = Math.max(V.grogui, .55); }); fin = 2.1; }
    else { this.acerca(i, 1.0); B.pon('directos', { t0: .12, t1: .88, vel: 1, mez: .1, fin: sigue }); this.en(.12, () => { V.incT = 1.1; this.son('aire'); }); this.en(.72, () => { V.incT = 0; B.grogui = .35; }); fin = 1.1; }
    this.en(fin, () => { a.v = 2.2; b.v = 2.2; this.coloca(); }); this.oc = this.T + fin + .1; return true;
  }
  coloca() { if (this.fase === 'fin') return; this.f.forEach(f => { if (!f.caido) f.tx = lim(this.cx, -.7, .7) - f.d * this.sep / 2; }); }
  domina(k) { this.cx = k * .75; } // -1 aprieta el de la derecha, 1 el de la izquierda
  // gol: gancho a cámara lenta, el otro vuela, cae y se levanta hecho polvo
  gol(i) { if (this.fase === 'fin') return; if (this.fase === 'gol') { this.cola.push(i); return; } this.fase = 'gol'; this.ev = []; const a = this.f[i], b = this.f[1 - i], B = a.b, V = b.b; this.f.forEach(f => { f.b.incT = 0; }); this.g[i]++; const n = this.g[i]; V.guardia();
    this.tumba(i, () => { V.dano(Math.min(4, n)); this.ring.onoma(new THREE.Vector3(a.d * -.25, .62, .95), true); if (n === 3) this.ring.diente(this.cab(1 - i), a.d); });
    this.en(1.5, () => { B.pon('brazos', { bucle: true, mez: .3 }); a.libre = true; a.try = .9; a.tx = b.x - a.d * .72; a.v = 1.2; }); b.grB = Math.min(.75, .18 * n);
    this.en(4.1, () => { V.pon('cae', { t0: .1, t1: 2.45, vel: -1.9, mez: .12, fin: () => { V.guardia(); V.grogui = .9; b.caido = false; this.coloca(); } }); });
    this.en(4.9, () => { B.guardia(); a.libre = false; a.try = 0; a.v = 2; }); this.en(5.9, () => { this.fase = 'pelea'; this.ca.td = 1; this.ca.tx = 0; this.coloca(); this.oc = this.T + .6; if (this.cola.length) this.gol(this.cola.shift()); });
  }
  tumba(i, hit) { const a = this.f[i], b = this.f[1 - i], B = a.b, V = b.b; b.tx = -a.d * .12; b.v = 3; a.tx = b.tx - a.d * .8; a.v = 9; B.pon('gancho', { t0: .42, t1: 1.9, vel: 1, mez: .12 }); this.ca.td = .84; this.ca.tx = -a.d * .3; this.en(.36, () => { this.lento = .62; this.vel = .22; });
    this.en(.53, () => { this.da(i, 1.5, { sin: 1 }); b.caido = true; b.tx = b.x; V.pon('cae', { t0: .1, vel: 1, mez: .05, fin: () => {} }); V.cabS = 1.3; this.ring.salpica(this.cab(1 - i), a.d, 26, V.nivel > 0 ? .7 : .35, 1.1); this.ca.tem = 1; this.ring.ani = 1; hit && hit(); });
    this.en(1.42, () => { this.ca.tem = Math.max(this.ca.tem, .55); this.son('cae'); this.ca.td = this.fase === 'fin' ? 1 : 1.04; this.ca.tx = a.d * .22; }); }
  marca(a, b) { [b, a].forEach((n, i) => { const f = this.f[i]; f.b.dano(Math.min(4, n)); f.grB = Math.min(.75, .18 * n); }); this.g = [a, b]; } // daño de golpe, al saltar en el partido
  // final: gana = 0 o 1, o -1 si empatan (doble KO)
  final(gana, nombre, alFin) {
    if (this.fase === 'fin') return; const va = this.fase === 'gol'; if (va) { this.f.forEach(f => { f.caido = false; f.libre = false; f.try = 0; f.b.guardia(); }); } this.fase = 'fin'; this.ev = []; this.cola = []; this.cx = 0; this.f.forEach(f => { f.tx = -f.d * .62; f.v = 4; f.b.incT = 0; f.b.guardia(); });
    if (gana < 0) { const [a, b] = this.f; this.en(.7, () => { this.f.forEach(f => { f.tx = -f.d * .42; f.v = 6; f.b.pon('gancho', { t0: .42, t1: 1.9, mez: .12 }); }); this.ca.td = .8; }); this.en(1.05, () => { this.lento = .7; this.vel = .22; }); this.en(1.24, () => { [0, 1].forEach(i => { this.da(i, 1.4); this.f[i].b.pon('cae', { t0: .1, mez: .05 }); this.f[i].caido = true; this.f[i].tx = this.f[i].d * .12; this.f[i].v = .9; this.f[i].b.dano(Math.max(2, this.f[i].b.nivel), true); this.f[i].grB = .9; this.ring.salpica(this.cab(i), -this.f[i].d, 18, .6, 1); }); this.ca.tem = 1; this.ring.ani = 1; });
      this.en(2.2, () => { this.son('cae'); this.ca.td = 1.1; this.ca.tx = 0; this.ca.ty = .85; }); this.en(3.6, () => alFin && alFin()); return; }
    const a = this.f[gana], b = this.f[1 - gana], B = a.b, V = b.b, S = a.d; this.ca.td = .9;
    this.en(.5, () => { this.acerca(gana, .98); B.pon('directos', { t0: .12, t1: 1.3, vel: 1.25, mez: .1 }); [.27, .57, .77, .98].forEach((t, n) => this.en(t / 1.25, () => this.da(gana, .5 + n * .1, { lado: n % 2 ? -1 : 1 }))); V.grogui = 1; });
    this.en(1.65, () => this.tumba(gana, () => { V.dano(4, true); b.grB = .9; this.ring.diente(this.cab(1 - gana), S); this.ring.onoma(new THREE.Vector3(S * -.25, .62, .95), true, 6); }));
    this.en(3.35, () => { const h = this.cab(1 - gana); this.ring.ch.position.set(h.x + S * .05, .004, h.z + .05); this.ring.chT = .85; this.son('ko'); this.o.ko && this.o.ko(); });
    this.en(4.5, () => { B.guardia(); a.libre = true; a.v = 1.7; a.tx = b.x + S * .95; a.tz = -.78; a.try = 1; this.ca.tx = b.x + S * .95; this.ca.td = .98; this.ca.ty = .98; this.cin.graba(nombre); });
    this.en(5.6, () => { this.cin.visible = true; this.cT = this.T; this.cDe = 3.4; B.pon('baile', { bucle: true, t0: 0, t1: 5.9, mez: .5, vel: .9 }); this.son('cinturon'); this.ring.ani = 1; });
    this.en(7.2, () => { this.ca.td = .86; this.gloria = true; alFin && alFin(); }); this.gana = gana;
  }
  paso(dt0) {
    if (this.lento > 0) { this.lento -= dt0; if (this.lento <= 0) this.vel = 1; } const dt = dt0 * this.vel, T = this.T += dt; if (this.ev.length) { const l = this.ev.filter(e => e.t <= T); if (l.length) { this.ev = this.ev.filter(e => e.t > T); l.sort((p, q) => p.t - q.t).forEach(e => e.f()); } }
    const ab = .46; for (const f of this.f) { const b = f.b, dx = f.tx - f.x, m = (f.v || 2.2) * dt; f.x += Math.abs(dx) < m ? dx : Math.sign(dx) * m; f.z += (f.tz - f.z) * Math.min(1, dt * 2.2); f.ry += (f.try - f.ry) * Math.min(1, dt * 4); const an = mix(f.d * (Math.PI / 2 - ab), 0, f.ry); b.root.position.set(f.x, Math.abs(dx) > .03 && !f.caido ? Math.abs(Math.sin(T * 11)) * .035 : 0, f.z); b.root.rotation.y = an; b.grogui += ((f.grB || 0) - b.grogui) * Math.min(1, dt * .45); if (f.caido && b.cl && b.cl.n === 'cae' && b.cl.t > 1.6) b.grogui *= .9; b.paso(dt);
      const c = this.cabs[f.i]; b.hueso('head', c.p); if (f.caido) c.p.y += .34; else c.p.y += .47; c.v = f.caido ? (b.cl && b.cl.t > 1 ? 1 : 0) : (b.grogui > .42 ? 1 : 0); }
    if (this.cin.visible) { const a = this.f[this.gana], B = a.b, u = lim((T - this.cT) / 1.1, 0, 1); B.cinto = lim((T - this.cT) / .5, 0, 1); const l = B.hueso('lh'), r = B.hueso('rh', _w), my = Math.max(l.y, r.y) + .17, x = (l.x + r.x) / 2, z = Math.max(l.z, r.z) + .15, e = 1 - Math.pow(1 - u, 3); this.cin.position.set(x, mix(3.6, my, e), z + .04); this.cin.rotation.set(.06, (1 - e) * 9 + Math.sin(T * 1.3) * .10, Math.atan2(l.y - r.y, Math.abs(l.x - r.x) + .25) * (l.x > r.x ? 1 : -1) * .5); this.haz.position.set(x, my + .25, z + .9); this.haz.intensity = 5 * e; if (u >= 1 && !this.cin.ya) { this.cin.ya = true; this.son('atrapa'); } } else this.cin.ya = false;
    this.ring.paso(dt, this.cabs); this.camara(dt0);
  }
  camara(dt) { const c = this.ca, k = Math.min(1, dt * 2.6), T = this.T, cd = this.f ? (this.f[0].x + this.f[1].x) / 2 : 0; c.x += ((this.fase === 'pelea' ? cd * .8 : c.tx) - c.x) * k; c.y += (c.ty - c.y) * k; c.d += (c.td - c.d) * k; c.a += (c.ta - c.a) * k; c.tem = Math.max(0, c.tem - dt * 2.4);
    const asp = this.cam.aspect, an = this.fase === 'fin' ? 2.9 : 2.75, al = this.fase === 'fin' && this.cin.visible ? 2.95 : 2.28, tg = Math.tan(this.cam.fov * Math.PI / 360), d = Math.max(al / 2 / tg, an / 2 / tg / asp) * c.d, s = c.tem * c.tem * .07, y = this.fase === 'fin' && this.cin.visible ? c.y + .24 : c.y; if (this.fase !== 'fin') c.ta = Math.sin(T * .23) * .16; else c.ta = Math.sin(T * .4) * .12;
    this.cam.position.set(c.x + Math.sin(c.a) * d + Math.sin(T * 61) * s, y + .42 + d * .05 + Math.sin(T * 73) * s, Math.cos(c.a) * d); this.cam.lookAt(c.x, y - .02 + Math.sin(T * 53) * s * .5, 0); }
}
window.DUELO = { async crea(host, o) { return new Duelo(host, o).carga(); } };
