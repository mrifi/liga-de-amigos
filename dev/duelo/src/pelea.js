// La pelea de un duelo de la liga: el ring, las barras de vida, los sonidos y quién pega según va el partido de verdad.
// La usa app.js (openDuelo). v = { r(), tl(), vivo, listo(), hold(si), seek(t) } es el visor del partido.
import { Duelo } from './main.js';
const R = Math.random, al = a => a[R() * a.length | 0], esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const DICE = { mal: ['¡Sube la guardia, que te están matando!', '¡Despierta, que mi abuela pega más!', '¡Deja de parar los golpes con la cara!', '¡Respira y muévete!'], bien: ['¡Lo tienes! ¡Remátalo!', '¡Está frito! ¡Dale otra vez!', '¡Así, campeón, que no respire!', '¡No te confíes, que se levanta!'], igual: ['¡Más piernas y menos pelo!', '¡Está más cansado que tú!', '¡Sal ahí y túmbalo!', '¡El siguiente golpe es el bueno!'] };
const GRITOS = [(a, b) => `<b>${b}</b>, a la lona`, (a, b) => `<b>${a}</b> le ha puesto el ojo fino`, (a, b) => `<b>${b}</b> ve estrellitas`, (a, b) => `¡Menudo gancho de <b>${a}</b>!`];
class Sonido {
  constructor(mudo) { this.mudo = mudo; try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); } catch (e) { this.ac = null; } }
  fin() { try { this.ac && this.ac.close(); } catch (e) {} this.ac = null; }
  tono(f, d, o = {}) { const A = this.ac; if (!A || this.mudo()) return; const t = A.currentTime + (o.en || 0), g = A.createGain(), s = A.createOscillator(); s.type = o.w || 'sine'; s.frequency.setValueAtTime(f, t); if (o.a) s.frequency.exponentialRampToValueAtTime(o.a, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(o.v || .2, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(g).connect(A.destination); s.start(t); s.stop(t + d + .03); }
  ruido(d, f, v, o = {}) { const A = this.ac; if (!A || this.mudo()) return; const n = A.sampleRate * d | 0, b = A.createBuffer(1, n, A.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (R() * 2 - 1) * Math.pow(1 - i / n, o.c || 2); const s = A.createBufferSource(), g = A.createGain(), q = A.createBiquadFilter(), t = A.currentTime + (o.en || 0); s.buffer = b; q.type = o.t || 'bandpass'; q.frequency.value = f; q.Q.value = o.q || .8; g.gain.value = v; s.connect(q).connect(g).connect(A.destination); s.start(t); }
  campana(n = 1) { for (let i = 0; i < n; i++) [1180, 1770, 2490, 3130].forEach((f, k) => this.tono(f, 1.1 - k * .18, { en: i * .28, v: .17 / (k + 1), w: k ? 'sine' : 'triangle' })); }
  toca(k, f) { const t = this.tono.bind(this), r = this.ruido.bind(this);
    if (k === 'golpe') { r(.10 + f * .05, 900 + R() * 500, .35 + f * .35, { q: .7 }); r(.16, 180, .8 + f * .5, { t: 'lowpass' }); t(150 + R() * 30, .14 + f * .06, { a: 48, v: .3 + f * .25 }); if (f > .9) { r(.5, 500, .5, { en: .03 }); t(85, .5, { a: 32, v: .55 }); } }
    else if (k === 'sienta') { r(.12, 320, .35, { t: 'lowpass' }); t(120, .1, { a: 70, v: .2 }); } else if (k === 'aire') r(.22, 1500, .22, { q: 1.6, c: 1 }); else if (k === 'cae') { t(70, .38, { a: 30, v: .75 }); r(.3, 240, .9, { t: 'lowpass' }); } else if (k === 'ko') this.campana(4);
    else if (k === 'cinturon') [523, 659, 784, 1047, 1319, 1568].forEach((q, i) => t(q, .35, { en: i * .09, v: .15, w: 'triangle' })); else if (k === 'atrapa') { [784, 988, 1175, 1568].forEach(q => t(q, 1.1, { v: .11, w: 'triangle' })); r(.9, 1100, .22, { c: 1 }); } else if (k === 'cura') { t(880, .12, { v: .1, w: 'triangle' }); t(1320, .25, { en: .1, v: .12, w: 'triangle' }); } }
}
export class Pelea {
  constructor(host, o) { this.h = host; this.o = o; this.q = [o.A, o.B]; this.vida = [100, 100]; this.T = []; this.snd = new Sonido(o.mudo || (() => false)); }
  async carga() {
    this.h.innerHTML = '<div class="du-tv"></div><div class="du-vid" aria-hidden="true"><div class="du-vi"><i class="f"></i><i class="v"></i></div><div class="du-vi r"><i class="f"></i><i class="v"></i></div></div><div class="du-cab" aria-live="assertive"></div><div class="du-voz" aria-live="polite"></div>';
    const $ = s => this.h.querySelector(s); this.cab = $('.du-cab'); this.vz = $('.du-voz'); this.vs = [...this.h.querySelectorAll('.du-vi')];
    const d = new Duelo($('.du-tv'), { base: this.o.base, img: this.o.img, son: (k, f) => this.snd.toca(k, f), dado: (v, f) => this.toca(v, f), curado: i => { this.vida[i] = Math.min(100, this.vida[i] + 8); this.pinta(); this.snd.toca('cura'); } });
    try { await d.carga(); } catch (e) { d.destruye(); throw e; } if (this.muerto) { d.destruye(); return this; } this.d = d; d.equipos(...this.q); this.pinta(); return this;
  }
  luego(ms, f) { this.T.push(setTimeout(() => { if (!this.muerto) f(); }, ms)); }
  destruye() { this.muerto = true; this.T.forEach(clearTimeout); cancelAnimationFrame(this.raf); this.snd.fin(); this.d && this.d.destruye(); this.h.innerHTML = ''; }
  cartel(t, ms = 1100) { this.cab.innerHTML = `<span>${t}</span>`; clearTimeout(this.ct); this.ct = setTimeout(() => { this.cab.innerHTML = ''; }, ms); this.T.push(this.ct); }
  voz(h, ms = 2600) { this.vz.innerHTML = h; this.vz.classList.add('on'); clearTimeout(this.vt); this.vt = setTimeout(() => this.vz.classList.remove('on'), ms); this.T.push(this.vt); }
  pinta() { this.vs.forEach((e, i) => { const k = Math.max(0, this.vida[i]) / 100; e.querySelectorAll('i').forEach(q => { q.style.transform = `scaleX(${k})`; }); e.querySelector('.v').className = 'v ' + (k < .3 ? 'b' : k < .62 ? 'm' : ''); }); }
  // los golpes sueltos bajan un poco la vida; solo los goles hacen daño de verdad
  toca(v, f) { if (this.acabado) this.vida[v] = this.gana < 0 || this.gana === 1 - v ? 0 : this.vida[v]; else { const g = this.sc ? this.sc[1 - v] : 0; this.vida[v] = Math.min(this.vida[v], Math.max(100 - 24 * g - 16, this.vida[v] - f * .7, 8)); } this.pinta(); }
  gol(s, nom) { const sc = this.sc.slice(), v = 1 - s; this.d.gol(s); this.luego(1000, () => { this.vida[v] = Math.max(12, Math.min(this.vida[v] - 8, 100 - 24 * sc[s])); this.pinta(); }); this.luego(2100, () => this.voz(`${nom ? `<b>Gol de ${esc(nom)}</b><br>` : ''}${al(GRITOS)(esc(this.q[s].corto), esc(this.q[v].corto))}`, 3200)); }
  pone() { this.d.marca(this.sc[0], this.sc[1]); [0, 1].forEach(k => { this.vida[k] = Math.min(this.vida[k], Math.max(12, 100 - 24 * this.sc[1 - k])); }); this.pinta(); }
  // engancha la pelea a un partido (en directo, repetido o a medias)
  empieza(v) {
    this.v = v; this.sc = [0, 0]; this.visto = new Set(); this.dom = 0; this.pri = true; this.desc = 0; this.px = performance.now() + 900; const r = v.r();
    if (r < 3) { this.cartel(`${esc(this.q[0].corto)}<br>contra<br>${esc(this.q[1].corto)}`, 1700); this.luego(1800, () => { this.cartel('¡A pelear!', 900); this.snd.campana(1); }); }
    const k = () => { if (this.muerto || this.acabado) return; this.raf = requestAnimationFrame(k); try { this.paso(performance.now()); } catch (e) { if (!this.err) { this.err = 1; console.warn('pelea', e); } } }; this.raf = requestAnimationFrame(k);
  }
  paso(t) {
    const v = this.v, r = v.r(), tl = v.tl(); if (!tl) return; const d = this.d, MV = window.MV, HT = (window.ENG.HT_MS || 40000) / 1000, lead = v.vivo ? 1 : .3, half = tl.banners.find(b => b.type === 'half'), end = tl.banners.find(b => b.type === 'end'), fin = end ? end.t : MV.LIVE_S;
    // marcador: se cuenta por goles ya vistos, así da igual que el partido se vaya completando por tramos
    const sc = [0, 0]; let ult = null; tl.goals.forEach(g => { if (g.t <= r + lead) { sc[g.s]++; ult = g; } });
    if (sc[0] !== this.sc[0] || sc[1] !== this.sc[1]) {
      const a = sc[0] - this.sc[0], b = sc[1] - this.sc[1], fresco = !this.pri && a + b === 1 && a >= 0 && b >= 0 && r - ult.t < 2.5 && (d.fase === 'pelea' || d.fase === 'gol');
      this.sc = sc; if (fresco) { const s = a ? 0 : 1, bn = tl.banners.find(x => x.type === 'goal' && Math.abs(x.t - ult.t) < 2); let n = ''; try { n = bn ? window.ENG.player(bn.p).name : ''; } catch (e) {} this.dom = Math.max(-1, Math.min(1, this.dom + (s ? -.4 : .4))); this.gol(s, n); } else { if (d.fase === 'gol') { this.luego(6500, () => { if (d.fase === 'pelea') this.pone(); }); } else this.pone(); }
    }
    // paradas, palos, fallos y penaltis
    for (const b of tl.banners) { if (b.t > r) break; const id = b.type + ':' + b.s + ':' + Math.round(b.t); if (this.visto.has(id)) continue; this.visto.add(id); if (this.pri || r - b.t > 1.6) continue;
      if (b.type === 'save' || b.type === 'pal') { this.pend = { s: b.s, k: 'fuerte', t, x: b.type === 'pal' ? 'El tiro de <b>$</b>, ¡al palo!' : '¡Paradón al tiro de <b>$</b>!' }; this.dom += b.s ? -.15 : .15; } else if (b.type === 'miss') this.pend = { s: b.s, k: 'fallo', t, x: 'El tiro de <b>$</b>, ¡fuera!' }; else if (b.type === 'pen') this.voz('<b>¡Penalti!</b>', 1800); else if (b.type === 'roja') this.voz(`<b>Roja para ${esc(this.q[b.s].corto)}</b>`, 2200); }
    this.pri = false;
    // descanso en la esquina
    if (half && !this.desc && r >= half.t) { if (r < half.t + HT - 6) { this.desc = 1; this.pend = null; if (!v.vivo) v.hold(true); this.snd.campana(2); this.cartel('Descanso', 1300); } else this.desc = 3; }
    if (this.desc === 1) { if (d.fase === 'pelea' && !d.ev.length) { this.desc = 2; d.descanso(v.vivo ? 999 : 10, i => { const q = this.sc[i] - this.sc[1 - i]; this.voz(`<b>Entrenador de ${esc(this.q[i].corto)}</b><br>${al(DICE[q < 0 ? 'mal' : q > 0 ? 'bien' : 'igual'])}`, 4300); }, () => this.vuelve(half, HT)); } else if (v.vivo && r > half.t + HT - 4) this.desc = 3; return; }
    if (this.desc === 2) { if (v.vivo && r >= half.t + HT - 1.6) d.finDescanso(); if (!d.de) this.desc = 3; return; }
    if (r >= fin && (v.listo() || r > fin + 3)) { const q = v.res ? v.res() : this.sc, g = q[0] === q[1] ? -1 : q[0] > q[1] ? 0 : 1; if (d.fase === 'gol' && !this.esp) { this.esp = t; return; } if (this.esp && t - this.esp < 3600) return; this.final(g); return; }
    const N = tl.N, i = Math.min(N - 1, Math.max(0, Math.round(r / ((MV.LIVE_S + 40) / (N - 2))))), s = tl.BS[i]; if (s === 0 || s === 1) this.dom += ((s ? -.55 : .55) - this.dom) * (v.vivo ? .004 : .016); this.dom = Math.max(-1, Math.min(1, this.dom));
    if (r >= fin - 2) return; if (this.pend && t - this.pend.t < 2600) { if (d.golpe(this.pend.s, this.pend.k)) { const p = this.pend; this.voz(p.x.replace('$', () => esc(this.q[p.s].corto)), 1700); this.pend = null; } } else if (t > this.px) { d.domina(this.dom); d.pega(this.dom, MV.minuteAt(r) / 94); }
  }
  vuelve(half, HT) { this.desc = 3; this.snd.campana(1); this.cartel('Segunda parte', 1000); if (!this.v.vivo) { this.v.seek(Math.max(this.v.r(), half.t + HT - .5)); this.v.hold(false); } }
  salta() { if (this.desc === 2) { this.d.finDescanso(); return true; } return this.desc === 1; } // saltar el descanso (solo en la repetición)
  get enDescanso() { return this.desc === 1 || this.desc === 2; }
  final(g) { if (this.acabado) return; this.acabado = true; this.gana = g; cancelAnimationFrame(this.raf); this.snd.campana(3); if (!this.v.vivo) this.v.hold(true); this.o.antes && this.o.antes(g); this.d.final(g, g < 0 ? '' : this.q[g].corto, () => { if (!this.muerto) this.o.alFin(g, this.sc.slice()); }); if (g >= 0) this.luego(3600, () => this.cartel('¡K.O.!', 1500)); }
}
window.DUELO = Object.assign(window.DUELO || {}, { async pelea(host, o) { const p = new Pelea(host, o); try { return await p.carga(); } catch (e) { p.destruye(); throw e; } } });
