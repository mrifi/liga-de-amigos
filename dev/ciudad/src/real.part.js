/* ---------- partido real: lo calcula el motor del juego y lo coreografía el director del visor ---------- */
const ENG = window.ENG, MV = window.MV;
const SXF = 46 / 105, SZF = 30 / 68;
const fw = (x, y) => [(x - 52.5) * SXF, Z + (y - 34) * SZF];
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
function kitFor(p) {
  const h = ENG.hash(p.id), base = { skin: SKIN[h % 5], hair: HAIR[(h >> 3) % 5], eye: '#141414' };
  if (p.pos === 'POR') return { ...base, shirt: p.s ? '#3a7bd5' : '#f5d238', pants: '#151515', shoe: '#151515', sleeve: p.s ? '#3a7bd5' : '#f5d238', numc: '#151515' };
  return p.s ? { ...base, shirt: '#d93b3b', stripe: '#151515', pants: '#151515', shoe: '#f2f5ee', numc: '#ffffff', opt: { stripe: true } }
    : { ...base, shirt: '#1f9d55', stripe: '#f2f5ee', pants: '#f2f5ee', shoe: '#151515', numc: '#ffffff', opt: { stripe: true } };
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
  $('#mskip').style.display = 'none'; $('#mspd').style.display = '';
  for (let i = 0; i < 32; i++) mp.st[i].vis = false;
  RM.ref.x = -4; RM.ref.z = Z + 7;
}
function evName(id) { try { return ENG.player(id).name; } catch (e) { return ''; } }
function goalBanner(b) {
  const g = $('#goal'), mine = b.s === 0;
  g.innerHTML = `¡GOOOL!<small>${evName(b.p)}${b.a ? ` · asistencia de ${evName(b.a)}` : ''}</small>`; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on');
  setTimeout(() => g.classList.remove('on'), 3600 / Math.max(1, RM.speed * .7));
  const [bx, bz] = fw(mine ? 100 : 5, 34); burst(bx, 2, bz, 1, mine ? ['#1f9d55', '#f2f5ee', '#ffb21c'] : ['#d93b3b', '#151515', '#ffb21c']);
  M.cele = 4; M.celeTeam = b.s; SFX.roar(3.4, .55);
}
function tickReal(dt) {
  if (RM.phase === 'cer') return tickCeremony(dt);
  const sp = RM.end ? 1 : RM.speed;
  RM.r = Math.min(MV.LIVE_S, RM.r + dt * sp);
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
  }
  const [bx, bz] = fw(smp.x, smp.y); ball.position.set(bx, .24 + smp.z * SXF, bz); if (!smp.own) ball.rotation.x += .25 * sp;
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
  $('#mown').textContent = smp.own ? evName(smp.own) : '';
  if (smp.minute !== RM.lastMin) { RM.lastMin = smp.minute; mminEl.textContent = smp.minute + "'"; }
  const sc = `${smp.score[0]} - ${smp.score[1]}`;
  if ($('#msc').textContent !== sc) { $('#msc').textContent = sc; sbDraw('TÚ  vs  TU AMIGO', sc.replace('-', ' - '), `MINUTO ${smp.minute}'`); }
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
async function enterMatch() {
  await fadeTo();
  resetModes();
  let R;
  try { R = realMatch(); } catch (e) { console.error(e); fadeIn(); return toast('No se pudo generar el partido: ' + e.message, 4000); }
  mode = 'match'; M.end = false; M.cele = 0; M.celeTeam = -1; M.yawOff = 0; M.cam = 'palco';
  Object.assign(RM, { m: R.m, tl: R.tl, mot: MV.Motion(R.tl), r: 0, speed: 1, phase: 'cer', cer: 0, bi: 0, ci: 0, ki: 0, end: false, pmap: {}, lastMin: -1, roared: false });
  const nums = numIM.geometry.attributes.aNum;
  for (let i = 0; i < 32; i++) { mp.st[i].vis = false; mp.st[i].num = 0; }
  for (const p of R.tl.all) {
    if (p.i >= REFI) continue; RM.pmap[p.id] = p;
    const k = kitFor(p); mp.colors(p.i, k); mp.st[p.i].opt = { ...(k.opt || {}), crest: ENG.hash(p.id) % 9 === 1, long: ENG.hash(p.id) % 11 === 4, bald: ENG.hash(p.id) % 13 === 6 };
    mp.st[p.i].num = p.num; nums.setX(p.i, Math.min(99, p.num)); _c.set(k.numc); numIM.setColorAt(p.i, _c);
  }
  nums.needsUpdate = true; numIM.instanceColor.needsUpdate = true;
  mp.colors(REFI, { shirt: '#111', pants: '#111', skin: SKIN[1], hair: HAIR[2], shoe: '#111', eye: '#141414', stripe: '#ffb21c' }); mp.st[REFI].opt = { bald: true };
  cerSetup(); ball.visible = true; ball.position.set(0, .24, Z);
  stadiumOn(); mp.visible = true; numIM.visible = true; celG.visible = false;
  $('#mhud').classList.add('on'); $('#mctl').classList.add('on'); $('#mcomm').classList.add('on'); $('#mcam').textContent = 'Cámara TV';
  $('#mskip').style.display = ''; $('#mspd').style.display = 'none'; $('#mspd').textContent = 'x1';
  $('#msc').textContent = '0 - 0'; mminEl.textContent = "0'"; $('#mcomm').textContent = 'Los equipos saltan al campo…'; $('#mown').textContent = '';
  sbDraw('TÚ  vs  TU AMIGO', '0  -  0', 'SALEN LOS EQUIPOS');
  M.camPos.set(-3.5, 2.6, Z + 9.5); M.camLook.set(TUN[0], 1.5, TUN[1] - 2); ambient(true);
  fadeIn();
}
function endMatch() {
  RM.end = true; SFX.whistle(); setTimeout(() => SFX.whistle(), 400);
  const a = RM.m.hg, b = RM.m.ag, res = a > b ? 'Has ganado' : a < b ? 'Ha ganado tu amigo' : 'Empate';
  sbDraw('FINAL', `${a}  -  ${b}`, res.toUpperCase());
  const mvp = RM.m.mvp ? `<li><b>Mejor jugador</b> · ${evName(RM.m.mvp)}</li>` : '';
  const goals = RM.tl.goals.map(g => `<li>${g.m}' · ${evName(g.p)} <span class="note">(${g.s ? 'tu amigo' : 'tu equipo'})</span></li>`).join('');
  setTimeout(() => { if (mode !== 'match') return; openSheet(`${head('nav-liga', 'Final del partido', `${res} · ${a}-${b}`)}<p>Este partido lo ha calculado el motor real del juego, con plantillas de verdad. Solo cambia cómo se ve.</p><ul>${goals}${mvp}</ul><div class="acts">${a > b ? '<button type="button" data-k="cel:liga">Celebrar el título</button>' : ''}<button type="button" data-k="again">Otro partido</button><button type="button" class="ghost" data-k="city">Volver a la ciudad</button></div>`); }, 1500);
}
$('#mcam').addEventListener('click', () => { M.cam = M.cam === 'palco' ? 'tv' : 'palco'; $('#mcam').textContent = M.cam === 'palco' ? 'Cámara TV' : 'Palco'; });
$('#mexit').addEventListener('click', () => backToCity());
$('#mfoto').addEventListener('click', () => photo());
$('#mskip').addEventListener('click', () => { if (RM.phase !== 'cer') return; for (const w of [...RM.walk, RM.refW]) { w.x = w.kick[0]; w.z = w.kick[1]; w.path = []; } RM.cer = CER_END - .05; M.camPos.set(0, 8.3, Z + 27.6); M.camLook.set(0, .4, Z - 2); });
$('#mspd').addEventListener('click', () => { RM.speed = RM.speed === 1 ? 2 : RM.speed === 2 ? 4 : 1; $('#mspd').textContent = 'x' + RM.speed; });
