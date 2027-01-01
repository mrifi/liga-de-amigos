// Noticias en imagen para el grupo de Telegram: medios y personajes inventados, datos reales de la liga.
// Textos: Groq (si hay clave) con textos de reserva si falla. Render: Chromium headless (puppeteer-core).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CSS = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clip = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const bgUrl = n => `url(../img/${n}.webp)`;
const fmtM = v => (v >= 1 ? (Math.round(v * 10) / 10).toString().replace('.', ',') + ' M€' : Math.round(v * 1000) + ' mil €');
const fechaLarga = t => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' }).replace(/^./, c => c.toUpperCase());
const hora = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
const k = n => n >= 1000 ? (Math.round(n / 100) / 10).toString().replace('.', ',') + 'K' : String(n);
const LINE = { POR: 'G', DFC: 'D', LD: 'D', LI: 'D', CAD: 'D', CAI: 'D', MCD: 'M', MC: 'M', MCO: 'M', MD: 'M', MI: 'M', ED: 'A', EI: 'A', DC: 'A', SD: 'A' };

/* ---------------- plantillas (HTML) ---------------- */
const crest = (t, size = 150) => { const [a, b] = t?.colors || ['#334', '#fff']; return `<div style="width:${size}px;height:${Math.round(size * 1.13)}px;margin:0 auto;background:${esc(a)};color:${esc(b)};clip-path:polygon(50% 0,100% 12%,100% 60%,50% 100%,0 60%,0 12%);display:grid;place-items:center;font-family:Anton;font-size:${Math.round(size * .37)}px">${esc(t?.short || '???')}</div>`; };
/* duelos entre amigos: fotos del ring con los boxeadores teñidos con los colores de cada equipo (img/duelo/bot-*: base en blanco + 4 máscaras) */
const dueCrest = (t, z) => t?.crestImg && /^img\/escudos\/[\w-]+\.webp$/.test(t.crestImg) ? `<img src="../${t.crestImg}" style="height:${Math.round(z * 1.13)}px;display:block;filter:drop-shadow(0 8px 12px #000a)">` : `<div>${crest(t, z)}</div>`;
const dueHex = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#888888';
function dueFoto(n, A, B) {
  const rgb = h => [1, 3, 5].map(i => parseInt(dueHex(h).slice(i, i + 2), 16)), a = A.colors || [], b = B.colors || [], igual = Math.hypot(...rgb(a[0]).map((v, i) => v - rgb(b[0])[i])) < 90;
  return `<div style="position:absolute;left:0;top:0;width:1080px;height:900px;isolation:isolate;background:url(../img/duelo/bot-${n}.webp)">${[a[0], a[1], b[igual ? 1 : 0], b[igual ? 0 : 1]].map((c, i) => { const m = `url(../img/duelo/bot-${n}-${i}.webp)`; return `<i style="position:absolute;inset:0;mix-blend-mode:multiply;background:${dueHex(c)};-webkit-mask:${m};mask:${m}"></i>`; }).join('')}</div><div style="position:absolute;left:0;right:0;top:0;height:900px;background:linear-gradient(180deg,transparent 62%,#07120c)"></div>`;
}
const dueTam = (s, max, ancho) => Math.min(max, Math.floor(ancho / (String(s).length * .47)));
const DUE = 'position:relative;width:1080px;height:1180px;overflow:hidden;background:#07120c;color:#fff;font-family:P', dueTok = n => `${n} ${n === 1 ? 'token' : 'tokens'}`;
const dueGem = z => `<img src="../img/ruleta/r5.webp" style="height:${z}px;vertical-align:-${Math.round(z * .22)}px">`;
const T = {
  /* d = { A, B, ap, cuando } (equipos con name, colors, crestImg, short) */
  dueloReto: d => `<section style="${DUE}">${dueFoto('cara', d.A, d.B)}<div style="position:absolute;left:0;right:0;top:34px;text-align:center"><span style="font:400 64px/1 Anton;background:#ffb21e;color:#1b1300;padding:10px 30px;border-radius:14px;display:inline-block">¡TE RETA!</span></div>
    <div style="position:absolute;left:44px;right:44px;top:812px;display:grid;grid-template-columns:1fr 90px 1fr;align-items:center;text-align:center">${[d.A, d.B].map(t => `<div style="display:flex;flex-direction:column;align-items:center;gap:14px">${dueCrest(t, 130)}<div style="font:400 ${dueTam(t.name, 62, 430)}px/1.1 Anton;white-space:nowrap">${esc(t.name)}</div></div>`).join('<div style="font:400 58px/1 Anton;color:#ffb21e">VS</div>')}</div>
    <div style="position:absolute;left:0;right:0;bottom:36px;text-align:center;font:700 36px/1.2 P">${dueGem(56)} <b style="color:#ffb21e">${dueTok(d.ap)}</b> cada uno, ${esc(d.cuando)}</div></section>`,
  /* d = { A, B, res: [a, b], ap } */
  dueloFin: d => { const g = Math.sign(d.res[0] - d.res[1]), W = g > 0 ? d.A : d.B, L = g > 0 ? d.B : d.A, tit = g ? W.name : '¡DOBLE K.O.!';
    return `<section style="${DUE}">${dueFoto(!g ? 'doble' : g > 0 ? 'gana0' : 'gana1', d.A, d.B)}
    <div style="position:absolute;left:44px;right:44px;top:${g ? 842 : 800}px;text-align:center"><div style="font:400 ${dueTam(tit, 104, 980)}px/1.1 Anton;white-space:nowrap;text-shadow:0 5px 18px #000">${esc(tit)}</div><div style="font:600 34px/1.3 P;color:#cfe3d6;margin-top:4px">${g ? `manda a la lona a ${esc(L.name)}` : 'Cada uno recupera sus tokens'}</div>
      <div style="display:flex;justify-content:center;align-items:center;gap:30px;margin-top:20px">${dueCrest(d.A, 84)}<div style="font:400 88px/1 Anton;color:#ffb21e;background:#000;border-radius:16px;padding:6px 32px 12px">${d.res[0]}-${d.res[1]}</div>${dueCrest(d.B, 84)}${g ? `<div style="font:400 68px/1 Anton;color:#4ade80">+${d.ap} ${dueGem(66)}</div>` : ''}</div></div></section>`; },
  /* d = { filas: [{ t, v, e, d, net }], rey, racha } */
  dueloTabla: d => { const mx = Math.max(1, ...d.filas.map(r => r.v + r.e + r.d)), seg = (n, c, k) => n ? `<div style="flex:${n};min-width:44px;background:${c};color:${k};display:grid;place-items:center;font:400 36px/1 Anton">${n}</div>` : '';
    return `<section style="position:relative;width:1080px;background:radial-gradient(900px 500px at 50% 0,#174029,#07120c 78%);color:#fff;font-family:P;padding:50px 56px 54px"><div style="text-align:center"><img src="../img/duelo/cinturon.webp" style="width:400px;filter:drop-shadow(0 16px 20px #000b)"><div style="font:400 84px/1.1 Anton;margin-top:14px">QUIÉN MANDA EN EL RING</div><div style="font:600 32px/1.35 P;color:#cfe3d6;margin-top:6px">${d.rey ? `El cinturón lo tiene <b style="color:#ffb21e">${esc(d.rey)}</b>${d.racha > 1 ? `, con ${d.racha} victorias seguidas` : ''}` : 'El cinturón sigue libre'}</div></div>
    <div style="display:flex;justify-content:center;gap:40px;font:600 26px P;color:#b9cabe;margin:28px 0 30px">${[['#e69a10', 'Ganados'], ['#8d9c94', 'Empates'], ['#c2414a', 'Perdidos']].map(([c, l]) => `<span><i style="display:inline-block;width:24px;height:24px;border-radius:5px;background:${c};margin-right:10px;vertical-align:-3px"></i>${l}</span>`).join('')}</div>
    ${d.filas.map(r => { const n = r.v + r.e + r.d; return `<div style="display:grid;grid-template-columns:96px 1fr;gap:24px;align-items:center;margin-top:26px">${dueCrest(r.t, 84)}<div><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span style="font:400 ${dueTam(r.t.name, 46, 560)}px/1.2 Anton">${esc(r.t.name)}</span><span style="font:400 42px/1.2 Anton">${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${Math.abs(r.net)} ${dueGem(42)}</span></div>${n ? `<div style="display:flex;gap:4px;height:54px;border-radius:0 8px 8px 0;overflow:hidden;width:${Math.max(12, n / mx * 100)}%">${seg(r.v, '#e69a10', '#1b1300')}${seg(r.e, '#8d9c94', '#0d1611')}${seg(r.d, '#c2414a', '#fff')}</div>` : '<div style="font:600 26px/54px P;color:#8fa79a">Aún no ha peleado</div>'}</div></div>`; }).join('')}</section>`; },
  /* posiciones secundarias: d = { titulo, sub, players: [{ name, team, pos: [..] }], pie } */
  posiciones: d => { const C = { POR: '#f59e0b', DFC: '#2563eb', LD: '#2563eb', LI: '#2563eb', MCD: '#16a34a', MC: '#16a34a', MCO: '#16a34a', ED: '#dc2626', EI: '#dc2626', DC: '#dc2626' };
    return `<section class="c pt" id="n24" style="background:radial-gradient(130% 80% at 80% 0%,#14532d 0%,#0a1f14 50%,#050d09 100%);color:#fff">
    <div style="position:absolute;inset:0;background:repeating-linear-gradient(115deg,rgba(255,255,255,.025) 0 2px,transparent 2px 26px)"></div>
    <div style="position:absolute;left:64px;right:64px;top:70px"><div style="display:inline-block;background:#facc15;color:#111;font:800 24px P;letter-spacing:.16em;padding:8px 18px;border-radius:8px">${esc(d.kicker)}</div>
      <div style="font:400 112px/0.95 Anton;margin-top:22px">${esc(d.titulo)}</div><div style="font:600 32px/1.3 P;color:#bbf7d0;margin-top:16px">${esc(d.sub)}</div></div>
    <div style="position:absolute;left:64px;right:64px;top:470px;display:grid;grid-template-columns:1fr 1fr;gap:18px">${d.players.map(p => `<div style="background:rgba(255,255,255,.07);border:2px solid rgba(255,255,255,.12);border-radius:18px;padding:18px 20px">
      <div style="font:700 30px/1.1 P;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</div><div style="font:600 19px P;color:#94a3b8;margin:4px 0 12px">${esc(p.team || '')}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${p.pos.map((x, i) => `<span style="font:400 30px/1 Anton;padding:8px 14px;border-radius:9px;background:${i ? 'transparent' : C[x]};border:3px solid ${C[x]};color:#fff">${x}</span>`).join('')}</div></div>`).join('')}</div>
    <div style="position:absolute;left:64px;right:64px;bottom:60px;display:flex;align-items:center;gap:18px;background:rgba(250,204,21,.12);border:2px solid rgba(250,204,21,.5);border-radius:16px;padding:18px 22px"><span style="font:400 64px/1 Anton;color:#facc15">100%</span><span style="font:600 26px/1.3 P">${esc(d.pie)}</span></div></section>`; },
  /* comparativa de formaciones: d = { titulo, sub, forms: [{ name, tag, slots: [[x, y, pos]] }], pie } */
  formaciones: d => { const C = { POR: '#f59e0b', DFC: '#2563eb', LD: '#2563eb', LI: '#2563eb', MCD: '#0d9488', MC: '#16a34a', MCO: '#65a30d', ED: '#dc2626', EI: '#dc2626', DC: '#dc2626' };
    const pitch = f => `<div style="flex:1;display:flex;flex-direction:column;gap:12px"><div style="text-align:center"><div style="font:400 50px/1 Anton">${esc(f.name)}</div><div style="font:700 20px P;color:${f.hl ? '#facc15' : '#94a3b8'};letter-spacing:.12em">${esc(f.tag)}</div></div>
      <div style="position:relative;aspect-ratio:68/90;border-radius:16px;border:3px solid ${f.hl ? '#facc15' : 'rgba(255,255,255,.25)'};background:repeating-linear-gradient(0deg,#1f6b37 0 9%,#1b5e31 9% 18%);overflow:hidden">
        <div style="position:absolute;left:0;right:0;top:50%;height:3px;background:rgba(255,255,255,.4)"></div><div style="position:absolute;left:50%;top:50%;width:90px;height:90px;transform:translate(-50%,-50%);border:3px solid rgba(255,255,255,.4);border-radius:50%"></div>
        <div style="position:absolute;left:25%;right:25%;top:0;height:14%;border:3px solid rgba(255,255,255,.4);border-top:0"></div><div style="position:absolute;left:25%;right:25%;bottom:0;height:14%;border:3px solid rgba(255,255,255,.4);border-bottom:0"></div>
        ${f.slots.map(([x, y, pos]) => `<div style="position:absolute;left:${x}%;top:${y}%;transform:translate(-50%,-50%);width:64px;height:64px;border-radius:50%;background:${C[pos]};border:3px solid ${f.diff && f.diff.includes(pos) ? '#facc15' : '#fff'};box-shadow:${f.diff && f.diff.includes(pos) ? '0 0 18px #facc15' : '0 3px 8px rgba(0,0,0,.5)'};display:grid;place-items:center;font:400 ${pos.length > 2 ? 21 : 25}px Anton;color:#fff">${pos}</div>`).join('')}</div></div>`;
    return `<section class="c pt" id="n25" style="background:linear-gradient(180deg,#0b1a12 0%,#050d09 100%);color:#fff">
    <div style="text-align:center;padding-top:50px"><div style="font:700 24px P;letter-spacing:.3em;color:#86efac">${esc(d.sub)}</div><div style="font:400 96px/1 Anton;margin-top:8px">${esc(d.titulo)}</div></div>
    <div style="position:absolute;left:56px;right:56px;top:240px;display:flex;gap:30px">${d.forms.map(pitch).join('')}</div>
    <div style="position:absolute;left:56px;right:56px;bottom:56px;text-align:center;font:600 28px/1.35 P;color:#e2e8f0">${esc(d.pie)}</div></section>`; },
  /* aviso genérico: d = { kicker, titulo, lines: [texto], pie, color } */
  aviso: d => `<section class="c pt" id="n22" style="background:radial-gradient(120% 75% at 50% 0%,${d.color || '#1e2a6b'} 0%,#0b1033 55%,#050817 100%);color:#fff">
    <div style="position:absolute;left:70px;right:70px;top:90px"><div style="display:inline-block;background:#facc15;color:#111;font:800 26px P;letter-spacing:.14em;padding:8px 18px;border-radius:8px">${esc(d.kicker)}</div>
    <div style="font:400 120px/0.95 Anton;margin-top:26px;text-transform:uppercase">${esc(d.titulo)}</div>
    <div style="margin-top:44px;display:flex;flex-direction:column;gap:22px">${d.lines.map(l => `<div style="display:flex;gap:18px;align-items:flex-start;font:600 36px/1.25 P"><span style="flex:none;width:14px;height:14px;margin-top:16px;border-radius:50%;background:#facc15"></span><span>${esc(l)}</span></div>`).join('')}</div></div>
    ${d.steps ? `<div style="position:absolute;left:70px;right:70px;bottom:140px"><div style="font:400 44px Anton;color:#facc15;margin-bottom:16px">${esc(d.stepsT || 'PARA EMPEZAR')}</div><div style="display:flex;flex-direction:column;gap:14px">${d.steps.map((st, i) => `<div style="display:flex;gap:18px;align-items:center;background:rgba(255,255,255,.07);border:2px solid rgba(255,255,255,.12);border-radius:16px;padding:16px 20px"><span style="flex:none;width:58px;height:58px;border-radius:50%;background:#facc15;color:#111;display:grid;place-items:center;font:400 34px Anton">${i + 1}</span><span style="font:600 28px/1.3 P">${esc(st)}</span></div>`).join('')}</div></div>` : ''}
    ${d.semis ? `<div style="position:absolute;left:70px;right:70px;bottom:150px;display:grid;grid-template-columns:1fr 90px 1fr;align-items:center">
      <div style="display:flex;flex-direction:column;gap:40px">${d.semis.map((sm, i) => `<div style="border:3px solid rgba(147,197,253,.6);border-radius:16px;padding:16px 20px;background:rgba(255,255,255,.06)"><div style="font:700 20px P;color:#93c5fd;letter-spacing:.12em">SEMIFINAL ${i + 1}</div><div style="font:400 40px/1.15 Anton">${esc(sm[0])}</div><div style="font:600 22px P;color:#94a3b8">contra</div><div style="font:400 40px/1.15 Anton">${esc(sm[1])}</div></div>`).join('')}</div>
      <div style="height:62%;border:4px solid #facc15;border-left:0;border-radius:0 18px 18px 0;position:relative"><div style="position:absolute;right:-48px;top:50%;width:48px;height:4px;background:#facc15"></div></div>
      <div style="margin-left:48px;border:4px solid #facc15;border-radius:18px;padding:26px 20px;text-align:center;background:rgba(250,204,21,.12)"><div style="font:400 64px Anton;color:#facc15">FINAL</div><div style="font:700 24px P">${esc(d.finalTxt || '')}</div></div></div>` : ''}
    <div style="position:absolute;bottom:56px;left:70px;right:70px;font:700 28px P;color:#fde68a">${esc(d.pie || '')}</div></section>`,
  /* calendario: d = { titulo, sub, items: [{ dia, hora, ico, name, done, live, lines: [{ txt, hum, derby, res }] }] } */
  calendario: d => `<section class="c pt" id="n23" style="background:linear-gradient(180deg,#0f1f17 0%,#08120d 100%);color:#fff">
    <div style="text-align:center;padding-top:44px"><div style="font:700 24px P;letter-spacing:.3em;color:#86efac">${esc(d.sub)}</div><div style="font:400 92px/1 Anton;margin-top:6px">${esc(d.titulo)}</div></div>
    <div style="position:absolute;left:50px;right:50px;top:200px;display:flex;flex-direction:column;gap:12px">${d.items.map(it => `<div style="display:grid;grid-template-columns:200px 1fr;gap:18px;padding:14px 18px;border-radius:14px;background:${it.live ? 'rgba(239,68,68,.18)' : it.done ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.08)'};border:2px solid ${it.live ? '#ef4444' : it.mine ? 'rgba(250,204,21,.5)' : 'rgba(255,255,255,.08)'}">
      <div style="line-height:1.1"><div style="font:700 24px P;color:${it.done ? '#94a3b8' : '#fde68a'};text-transform:capitalize">${esc(it.dia)}</div><div style="font:400 34px Anton;color:${it.done ? '#64748b' : '#fff'}">${esc(it.hora)}</div></div>
      <div style="min-width:0"><div style="font:400 30px Anton;letter-spacing:.02em;color:${it.done ? '#94a3b8' : '#fff'}">${esc(it.ico)} ${esc(it.name)}${it.live ? ' <span style="color:#ef4444">● EN JUEGO</span>' : ''}</div>
        ${it.lines.map(l => `<div style="display:flex;justify-content:space-between;gap:12px;font:${l.hum ? 700 : 500} 22px/1.45 P;color:${l.derby ? '#fca5a5' : l.hum ? '#fff' : '#94a3b8'}"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${l.derby ? '🔥 ' : ''}${esc(l.txt)}</span>${l.res ? `<b style="flex:none;font:400 26px Anton;color:#facc15">${esc(l.res)}</b>` : ''}</div>`).join('')}</div></div>`).join('')}</div></section>`,
  /* grupos de la champions: d = { titulo, sub, groups: [[{ name, nick, human, colors, pj, pts, gf, gc }]], pie } */
  grupos: d => { const L = 'ABCDEFGH';
    if (d.groups.length > 2) { // 4 grupos (Champions desde la T2): en 2 columnas y filas más bajas
      const row4 = (r, i) => `<div style="display:grid;grid-template-columns:30px 26px 1fr 44px 50px;align-items:center;height:62px;padding:0 12px;border-radius:12px;margin-bottom:6px;background:${r.human ? 'linear-gradient(90deg,rgba(250,204,21,.26),rgba(250,204,21,.06))' : 'rgba(255,255,255,.06)'};border:2px solid ${i < 2 ? 'rgba(250,204,21,.8)' : r.human ? 'rgba(250,204,21,.45)' : 'rgba(255,255,255,.1)'}">
        <div style="font:400 30px Anton;color:${i < 2 ? '#facc15' : '#94a3b8'}">${i + 1}</div>
        <div style="width:20px;height:24px;background:${esc((r.colors || [])[0] || '#334')};border:2px solid ${esc((r.colors || [])[1] || '#fff')};clip-path:polygon(50% 0,100% 12%,100% 60%,50% 100%,0 60%,0 12%)"></div>
        <div style="min-width:0;line-height:1.05"><div style="font:700 21px P;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.name)}</div><div style="font:600 14px P;color:${r.human ? '#fde68a' : '#94a3b8'}">${esc(r.nick || '')}</div></div>
        <div style="text-align:center;font:600 19px P;color:#cbd5e1">${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</div><div style="text-align:center;font:400 34px Anton;color:#fff">${r.pts}</div></div>`;
      return `<section class="c pt" id="n21" style="background:radial-gradient(120% 70% at 50% 0%,#1e2a6b 0%,#0b1033 55%,#060a1f 100%);color:#fff">
    <div style="position:relative;text-align:center;padding-top:46px"><div style="font:700 24px P;letter-spacing:.3em;color:#93c5fd">${esc(d.sub)}</div><div style="font:400 92px/1 Anton;margin-top:6px">${esc(d.titulo)}</div></div>
    <div style="position:absolute;left:36px;right:36px;top:215px;display:grid;grid-template-columns:1fr 1fr;gap:26px 22px">${d.groups.map((g, gi) => `<div><div style="display:grid;grid-template-columns:1fr 44px 50px;padding:0 12px 6px;font:700 15px P;color:#93c5fd"><div style="font:400 32px Anton;color:#facc15">GRUPO ${L[gi]}</div><div style="text-align:center;align-self:end">DG</div><div style="text-align:center;align-self:end">PTS</div></div>${g.map(row4).join('')}</div>`).join('')}</div>
    <div style="position:absolute;bottom:40px;left:0;right:0;text-align:center;font:700 26px P;color:#fde68a">⭐ ${esc(d.pie || '')}</div></section>`;
    }
    const row = (r, i) => `<div style="display:grid;grid-template-columns:44px 40px 1fr 60px 70px 74px;align-items:center;height:76px;padding:0 18px;border-radius:14px;margin-bottom:8px;background:${r.human ? 'linear-gradient(90deg,rgba(250,204,21,.26),rgba(250,204,21,.06))' : 'rgba(255,255,255,.06)'};border:2px solid ${i === 0 ? '#facc15' : r.human ? 'rgba(250,204,21,.55)' : 'rgba(255,255,255,.1)'}">
        <div style="font:400 40px Anton;color:${i === 0 ? '#facc15' : '#94a3b8'}">${i + 1}</div>
        <div style="width:30px;height:34px;background:${esc((r.colors || [])[0] || '#334')};border:3px solid ${esc((r.colors || [])[1] || '#fff')};clip-path:polygon(50% 0,100% 12%,100% 60%,50% 100%,0 60%,0 12%)"></div>
        <div style="min-width:0;line-height:1.1"><div style="font:700 28px P;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.name)}</div><div style="font:600 18px P;color:${r.human ? '#fde68a' : '#94a3b8'}">${esc(r.nick || '')}</div></div>
        <div style="text-align:center;font:600 24px P;color:#cbd5e1">${r.pj}</div><div style="text-align:center;font:600 24px P;color:#cbd5e1">${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</div><div style="text-align:center;font:400 44px Anton;color:#fff">${r.pts}</div></div>`;
    return `<section class="c pt" id="n21" style="background:radial-gradient(120% 70% at 50% 0%,#1e2a6b 0%,#0b1033 55%,#060a1f 100%);color:#fff">
    <div style="position:relative;text-align:center;padding-top:50px"><div style="font:700 26px P;letter-spacing:.3em;color:#93c5fd">${esc(d.sub)}</div><div style="font:400 104px/1 Anton;margin-top:8px">${esc(d.titulo)}</div></div>
    <div style="position:absolute;left:56px;right:56px;top:240px">${d.groups.map((g, gi) => `<div style="margin-bottom:34px"><div style="display:grid;grid-template-columns:44px 40px 1fr 60px 70px 74px;padding:0 18px 8px;font:700 18px P;color:#93c5fd;letter-spacing:.08em"><div></div><div></div><div style="font:400 38px Anton;color:#facc15;letter-spacing:.02em">GRUPO ${L[gi]}</div><div style="text-align:center;align-self:end">PJ</div><div style="text-align:center;align-self:end">DG</div><div style="text-align:center;align-self:end">PTS</div></div>${g.map(row).join('')}</div>`).join('')}</div>
    <div style="position:absolute;bottom:40px;left:0;right:0;text-align:center;font:700 26px P;color:#fde68a">⭐ ${esc(d.pie || '')}</div></section>`; },
  /* cuadro de la copa: d = { titulo, sub, rounds: [{ name, date, matches: [[A, B], ...] }] }; equipo = { name, nick, human, colors, win } o null (por decidir) */
  cuadro: d => { const R = d.rounds.length, H = 1350 - 300, colW = Math.floor((1080 - 120) / R);
    const team = (t, top) => !t ? `<div style="height:58px;display:flex;align-items:center;gap:12px;padding:0 14px;border-radius:12px;background:rgba(255,255,255,.05);border:2px dashed rgba(255,255,255,.18);color:#94a3b8;font:600 22px P">Por decidir</div>`
      : `<div style="height:58px;display:flex;align-items:center;gap:12px;padding:0 14px;border-radius:12px;background:${t.human ? 'linear-gradient(90deg,rgba(250,204,21,.28),rgba(250,204,21,.08))' : 'rgba(255,255,255,.07)'};border:2px solid ${t.human ? '#facc15' : 'rgba(255,255,255,.12)'};${t.win === false ? 'opacity:.45;' : ''}">
        <div style="flex:none;width:30px;height:34px;background:${esc((t.colors || [])[0] || '#334')};border:3px solid ${esc((t.colors || [])[1] || '#fff')};clip-path:polygon(50% 0,100% 12%,100% 60%,50% 100%,0 60%,0 12%)"></div>
        <div style="min-width:0;line-height:1.05"><div style="font:700 ${colW < 330 ? 21 : 24}px P;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</div><div style="font:600 16px P;color:${t.human ? '#fde68a' : '#94a3b8'}">${esc(t.human ? t.nick : 'IA')}</div></div></div>`;
    return `<section class="c pt" id="n20" style="background:radial-gradient(120% 70% at 50% 0%,#1d4f2a 0%,#0b1a12 55%,#06100b 100%);color:#fff">
    <div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(255,255,255,.025) 0 90px,transparent 90px 180px)"></div>
    <div style="position:relative;text-align:center;padding-top:54px"><div style="font:700 26px P;letter-spacing:.3em;color:#86efac">${esc(d.sub)}</div>
      <div style="font:400 112px/1 Anton;letter-spacing:.02em;margin-top:8px">${esc(d.titulo)}</div></div>
    <div style="position:absolute;left:60px;right:60px;top:250px;height:${H}px;display:grid;grid-template-columns:repeat(${R},1fr);gap:0">
      ${d.rounds.map((r, ri) => `<div style="position:relative;display:flex;flex-direction:column;padding:0 ${ri < R - 1 ? 22 : 0}px 0 ${ri ? 22 : 0}px">
        <div style="text-align:center;margin-bottom:14px"><div style="font:400 40px Anton;color:#facc15">${esc(r.name)}</div><div style="font:600 18px P;color:#cbd5e1">${esc(r.date || '')}</div></div>
        <div style="flex:1;display:flex;flex-direction:column;justify-content:space-around">${r.matches.map(([a, b]) => `<div style="display:flex;flex-direction:column;gap:8px;position:relative">${team(a)}${team(b)}
          ${ri < R - 1 ? `<div style="position:absolute;right:-22px;top:50%;width:22px;height:3px;background:rgba(250,204,21,.6)"></div>` : ''}</div>`).join('')}</div></div>`).join('')}
    </div>
    <div style="position:absolute;bottom:40px;left:0;right:0;text-align:center;font:700 26px P;color:#fde68a">🏆 ${esc(d.pie || '')}</div></section>`; },
  portada: d => `<section class="c pt" id="n1">
  <div class="mast"><h1><small>EL DIARIO QUE NADIE PIDIÓ</small>VESTUARIO</h1><div class="meta">${esc(d.fecha)}<br>Año ${esc(d.anyo)} · Nº ${esc(d.num)}<br>1,50 €</div></div>
  <div class="bar">LIGA DE AMIGOS <span>· ${esc(d.barra)} ·</span> COPA <span>·</span> CHAMPIONS <span>·</span> MERCADO</div>
  <div class="hero" style="background-image:${bgUrl(d.bg)}"><div class="txt"><span class="tag">${esc(d.tag)}</span><h2 style="font-size:${d.tsize}px">${d.titularHTML}</h2><p>${esc(d.entradilla)}</p></div></div>
  <div class="cols">${d.cols.map(c => `<div class="col"><b>${esc(c.k)}</b><h3>${esc(c.h)}</h3><p>${esc(c.p)}</p></div>`).join('')}</div><div class="barcode"></div></section>`,
  bombazo: d => `<section class="c sq" id="n2"><div class="card">
    <div class="hd"><div class="av">PB</div><div><div class="nm">Paco Bombazo <span class="ok">✓</span></div><div class="hn">@pacobombazo · Periodista de fichajes</div></div></div>
    <div class="tx">🚨 <b>${esc(d.etiqueta)}</b> | ${d.textoHTML}<br><span class="hw">${esc(d.remate)}</span></div>
    <div class="meta">${esc(d.hora)} · ${esc(d.fecha)} · Liga de Amigos</div>
    <div class="st"><span><b>${esc(d.r1)}</b> respuestas</span><span><b>${esc(d.r2)}</b> compartidos</span><span><b>${esc(d.r3)}</b> me gusta</span></div>
  </div><div class="src">LIGA DE AMIGOS · MEDIOS FICTICIOS</div></section>`,
  radio: d => `<section class="c pt" id="n3">
  <div class="top"><div class="logo">📻</div><div><h1>Radio Penalti</h1><small>El carrusel del vestuario</small></div><div class="air"><i></i>EN DIRECTO</div></div>
  <div class="q">${d.gritoHTML}</div><div class="who">🎙️ Manolo «El Pulmón» · ${esc(d.contexto)}</div>
  <div class="wave">${Array.from({ length: 44 }, (_, i) => `<i style="height:${Math.round(20 + Math.abs(Math.sin(i * 1.7 + d.seed) * Math.cos(i * .4)) * 140)}px"></i>`).join('')}</div>
  <div class="tick">${d.marcadores.map(x => `<span>${esc(x[0])} <b>${esc(x[1])}</b> ${esc(x[2])}</span>`).join('')}</div></section>`,
  ultimahora: d => `<section class="c sq" id="n4" style="background-image:${bgUrl(d.bg)}"><div class="live"><span>● EN DIRECTO</span><span>${esc(d.hora)}</span></div><div class="ch">AMIGOS 24H</div>
  <div class="lt"><div class="k">${esc(d.etiqueta)}</div><div class="h">${esc(d.titular)}</div><div class="s">${esc(d.sub)}</div></div>
  <div class="tk"><b>${esc(d.seccion)}</b><span>${esc(d.ticker)}</span></div></section>`,
  tierlist: d => `<section class="c pt" id="n5"><div class="u"><div class="a">😎</div><div><b>Kevin Golazos</b><small>1,2 M seguidores · influencer de fútbol</small></div></div>
  <h1>${esc(d.titulo)}</h1><div class="rows">${d.rows.map(r => `<div class="r"><div class="t" style="background:${r.col}">${r.tier}</div><div class="v">${esc(r.nombre)}<small>${esc(r.com)}</small></div></div>`).join('')}</div>
  <div class="cta">${esc(d.cta)}</div></section>`,
  encuesta: d => `<section class="c sq" id="n6"><div class="h"><span class="b">VESTUARIO</span><small>Encuesta · ${esc(d.votos)} votos</small></div>
  <h1>${esc(d.pregunta)}</h1><div class="bars">${d.ops.map((o, i) => `<div class="bar${i ? '' : ' win'}"><i style="width:${o.p}%"></i><span>${esc(o.n)}</span><span>${o.p}%</span></div>`).join('')}</div>
  <div class="f"><span>${esc(d.pie)}</span><span>Liga de Amigos</span></div></section>`,
  notas: d => `<section class="c pt" id="n7"><div class="hd"><span class="b">VESTUARIO</span><small>${esc(d.cab)}</small></div>
  <h1>${esc(d.l)} <em>${esc(d.sc)}</em> ${esc(d.r)}</h1><div class="sc">${esc(d.sub)}</div>
  <div class="list">${d.ps.map(p => `<div class="p"><div class="n" style="background:${p.n >= 8 ? '#3ddc84' : p.n >= 6 ? '#ffd400' : p.n >= 4 ? '#ff9a3d' : '#ff4d4d'}">${p.n}</div><div><b>${esc(p.nombre)}</b><span>${esc(p.com)}</span></div><span class="pos">${esc(p.pos)}</span></div>`).join('')}</div></section>`,
  comunicado: d => `<section class="c pt" id="n8">${crest(d.team, 150)}<div class="club">${esc(d.club)}</div><div class="t">COMUNICADO OFICIAL</div><hr>
  ${d.ps.map(p => `<p>${esc(p)}</p>`).join('')}<p>${esc(d.remate)}</p>
  <div class="sig"><div>${esc(d.lugar)}<br>${esc(d.fecha)}</div><div style="text-align:right"><b>La Directiva</b><br>${esc(d.club)}</div></div><div class="stamp">${esc(d.sello)}</div></section>`,
  fichaje: d => `<section class="c pt" id="n9" style="background:radial-gradient(circle at 70% 30%,${esc(d.c1)},#081038 65%)"><div class="num">${esc(d.dorsal)}</div><div class="of">✍️ OFICIAL</div>
  <div class="sil" style="padding-top:40px">${crest(d.team, 230)}</div><h2>${esc(d.club)} DA LA BIENVENIDA A</h2><h1>${d.nombreHTML}</h1>
  <div class="info">${d.info.map(i => `<div><b>${esc(i[0])}</b><span>${esc(i[1])}</span></div>`).join('')}</div></section>`,
  chat: d => `<section class="c pt" id="n10"><div class="bar"><div class="g">⚽</div><div><b>Vestuario ${esc(d.club)} 🔒</b><small>${esc(d.miembros)}</small></div></div><div class="leak">FILTRADO</div>
  <div class="msgs">${d.ms.map((m, i) => `<div class="m${m.yo ? ' me' : ''}">${m.yo ? '' : `<i style="color:${['#c8102e', '#0b6e4f', '#4b2c91', '#b35c00'][i % 4]}">${esc(m.de)}</i>`}${esc(m.texto)}<small>${esc(m.h)}${m.yo ? ' ✓✓' : ''}</small></div>`).join('')}</div>
  <div class="ft">Chat inventado por la redacción · Liga de Amigos</div></section>`,
  caraacara: d => `<section class="c pt" id="n11"><div class="half l" style="background:linear-gradient(135deg,${esc(d.a.c)},#140006)"></div><div class="half r" style="background:linear-gradient(225deg,${esc(d.b.c)},#00140d)"></div><div class="split"></div>
  <div class="top"><b>EL DERBI</b> <span>${esc(d.cuando)}</span></div>
  ${[d.a, d.b].map((x, i) => `<div class="tm ${i ? 'b' : 'a'}">${crest(x.team, 220)}<h2>${x.nombreHTML}</h2><p>${esc(x.mister)}</p><div class="st">${esc(x.pos)} · <b>${esc(x.pts)}</b><br>Racha: ${esc(x.racha)}</div></div>`).join('')}
  <div class="vs">VS</div><div class="bot"><div>${esc(d.lema)}</div><br><p>${esc(d.sub)}</p></div></section>`,
  onceideal: d => `<section class="c pt" id="n12"><h1><small>EL ONCE IDEAL · ${esc(d.cab)}</small>${esc(d.titulo)}</h1><div class="pitch">
  ${d.ps.map(p => `<div class="pl" style="left:${p.x}%;top:${p.y}%"><div class="s">${esc(p.r)}</div><b>${esc(p.nombre)}</b><span>${esc(p.eq)}</span></div>`).join('')}</div></section>`,
  clasificacion: d => `<section class="c sq" id="n13"><div class="hd"><span class="live">● AHORA</span><b>AMIGOS 24H</b></div><h1>${esc(d.titulo)}</h1>
  <table><tr><th>#</th><th>Equipo</th><th>PJ</th><th>DG</th><th style="text-align:right;padding-right:24px">PTS</th></tr>
  ${d.rows.map(r => `<tr class="${r.h ? 'h ' : ''}${r.cl ? 'cl' : ''}${r.dn ? ' dn' : ''}"><td>${r.pos}</td><td>${esc(r.n)}${r.tag ? ` <span class="tag">${esc(r.tag)}</span>` : ''}</td><td>${r.pj}</td><td>${r.dg > 0 ? '+' : ''}${r.dg}</td><td>${r.pts}</td></tr>`).join('')}</table>
  <div class="lg"><span><i style="background:#2b8cff"></i>Champions</span><span><i style="background:#e10600"></i>Último</span><span><i style="background:#23367a"></i>Amigos</span></div></section>`,
  sobres: d => { const zig = (n, h) => { const a = []; for (let i = 0; i <= n; i++) a.push(`${(i / n * 100).toFixed(2)}% ${i % 2 ? h : 0}px`); for (let i = n; i >= 0; i--) a.push(`${(i / n * 100).toFixed(2)}% calc(100% - ${i % 2 ? h : 0}px)`); return `polygon(${a.join(',')})`; };
    const art = k => `<img class="pk" src="../img/ui/sobre-${k}.webp">`;
    return `<section class="c pt" id="nS"><span class="k">NOVEDAD</span><h1>Llegan los <em>sobres</em></h1><div class="sub">Jugadores, cracks, dinero, tokens y bonos</div>
    <div class="row">${[['bronce', 'Bronce', '1 premio', 'GRATIS', 'cada día'], ['plata', 'Plata', '2 premios', '3 tokens', 'promesas y titulares'], ['oro', 'Oro', '3 premios', '8 tokens o 15 M€', '5% de crack 86+']].map(([k, n, p, pr, x]) => `<div class="col">${art(k)}<b>${n}</b><span>${pr}</span><small>${x}</small></div>`).join('')}</div>
    <div class="foot">Ábrelos en <b>Mercado → Sobres</b></div></section>`; },
  ruleta: () => {
    const L = [['0,5 M€', 3], ['1 TOKEN', 5], ['FORMA', 7], ['1 M€', 3], ['CURA', 8], ['3 TOKENS', 6], ['ENTRENO', 9], ['3 M€', 4], ['PLATA', 10], ['ORO', 11]], R = 152, SL = 36;
    const pt = (a, r) => [200 + r * Math.sin(a * Math.PI / 180), 200 - r * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(1));
    const fill = i => i === 9 ? ['#ff5a74', '#a3112f'] : i === 8 ? ['#eef2f8', '#7c8aa2'] : i % 2 ? ['#25c486', '#07603f'] : ['#3d74ff', '#10297a'];
    let defs = '', body = '';
    L.forEach(([s, im], i) => { const [a, b] = fill(i), [x0, y0] = pt(i * SL, R), [x1, y1] = pt(i * SL + SL, R);
      defs += `<radialGradient id="g${i}" cx="200" cy="200" r="${R}" gradientUnits="userSpaceOnUse"><stop offset=".15" stop-color="${b}"/><stop offset=".7" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
      body += `<path d="M200 200L${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}Z" fill="url(#g${i})"/><g transform="rotate(${i * SL + SL / 2} 200 200)"><image href="../img/ruleta/r${im}.webp" x="170" y="88" width="60" height="60"/><text x="200" y="78" text-anchor="middle" font-family="Anton" font-size="${s.length > 6 ? 13 : 16}" fill="${i === 8 ? '#1b2537' : '#fff'}" stroke="rgba(0,0,0,.45)" stroke-width="${i === 8 ? 0 : 2}" paint-order="stroke">${s}</text></g>`; });
    L.forEach((_, i) => { const [x, y] = pt(i * SL, R); body += `<line x1="200" y1="200" x2="${x}" y2="${y}" stroke="#f9d97c" stroke-width="2.4"/>`; });
    return `<section class="c pt" id="nR"><span class="k">NOVEDAD</span><h1>Llega la <em>ruleta</em></h1><div class="sub">Una tirada gratis cada día</div>
    <div class="wh"><svg viewBox="0 0 400 400" style="transform:rotate(-18deg)"><defs>${defs}</defs>${body}</svg><img class="rg" src="../img/ruleta/r0.webp"><img class="hb" src="../img/ruleta/r2.webp"><img class="pp" src="../img/ruleta/r1.webp"></div>
    <div class="foot">Gira en <b>Inicio → Ruleta diaria</b> · extra por 2 tokens</div></section>`; },
  carta: d => {
    const card = c => `<div class="lc lc-${c.esp}"><img class="lc-fr" src="../img/esp/${c.esp === 'her' ? 'marco-heroe' : 'marco'}.webp"><img class="lc-fig" src="../img/esp/fig-${c.fig}.webp"><div class="lc-ovr"><b>${c.o}</b><span>${c.pos}</span>${c.flag}</div><div class="lc-bot"><span class="lc-tag">${c.esp === 'her' ? 'HÉROE' : 'LEYENDA'}</span><b class="lc-name" style="font-size:${c.name.length <= 11 ? 10.5 : c.name.length <= 14 ? 8.6 : c.name.length <= 17 ? 7.4 : 6.6}cqw">${esc(c.name)}</b><span class="lc-meta">${c.flag}${c.nat}</span></div></div>`;
    const many = (d.cards || []).length > 1;
    return `<section class="c pt" id="nC" data-k="${d.k || 'ley'}"><span class="k">${esc(d.tag || 'SUBASTA')}</span><h1>${d.title}</h1><div class="sub">${esc(d.sub || '')}</div>
    <div class="cards${many ? ' many' : ''}">${(d.cards || []).map(card).join('')}</div>
    ${d.foot ? `<div class="foot">${d.foot}</div>` : ''}</section>`; },
  expectativa: d => `<section class="c sq" id="n14"><div class="p p1"><span class="lb">Expectativa</span><b>${esc(d.e)}</b></div><div class="mid"></div><div class="p p2"><span class="lb">Realidad</span><b>${esc(d.r)}</b></div><div class="by">vía Kevin Golazos 😎</div></section>`
};
// titular en dos colores: lo que va entre *asteriscos* sale en amarillo
const hi = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
const twoLines = s => { const w = String(s).split(' '); if (w.length < 2) return esc(s); const m = Math.ceil(w.length / 2); return esc(w.slice(0, m).join(' ')) + '<br>' + esc(w.slice(m).join(' ')); };

/* ---------------- render con Chromium ---------------- */
let browser = null, rq = Promise.resolve();
async function getBrowser() {
  if (browser && browser.connected) return browser;
  const { default: pptr } = await import('puppeteer-core');
  const exe = ['/usr/bin/chromium-browser', '/usr/bin/chromium', process.env.CHROME_PATH].find(p => p && fs.existsSync(p));
  browser = await pptr.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--font-render-hinting=none'] });
  return browser;
}
export function render(kind, data) {
  const job = rq.then(async () => {
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${T[kind](data)}</body></html>`;
    const file = path.join(DIR, '_render.html'); fs.writeFileSync(file, html);
    const b = await getBrowser(), pg = await b.newPage();
    try {
      await pg.setViewport({ width: 1080, height: 1350 });
      await pg.goto('file://' + file, { waitUntil: 'load', timeout: 30000 });
      await pg.evaluate(() => document.fonts.ready);
      const el = await pg.$('section');
      return await el.screenshot({ type: 'jpeg', quality: 90 });
    } finally { await pg.close().catch(() => {}); }
  });
  rq = job.catch(() => {});
  return job;
}

/* ---------------- textos con IA (Groq) ---------------- */
const SYS = `Eres la redacción de los medios FICTICIOS de una liga privada de fútbol manager entre amigos (un juego tipo Top Eleven). Escribes en español de España, con humor de vestuario, pique sano y tono de prensa deportiva sensacionalista. Reglas:
- Usa SOLO los datos que te doy (equipos, jugadores, resultados, cifras). No inventes resultados ni cifras distintas.
- Los "místers" son amigos reales: puedes picarles, nunca insultos fuertes, nada ofensivo (ni físico, ni origen, ni religión, ni familia).
- Los jugadores son los del juego: no les atribuyas declaraciones reales ni hables de su vida real; trátalos solo como piezas del juego.
- No menciones medios, periodistas ni marcas reales.
- Respeta los límites de caracteres indicados. Responde SOLO con JSON válido con las claves pedidas.`;
let aiKey = null, aiOff = 0;
export function setKey(k) { aiKey = k || null; aiOff = 0; }
async function ai(task, facts, keys) {
  if (!aiKey || Date.now() < aiOff) return null;
  const user = `${task}\n\nDATOS:\n${JSON.stringify(facts)}\n\nDevuelve JSON con estas claves: ${keys}`;
  for (const model of ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b']) {
    try {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000);
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + aiKey },
        body: JSON.stringify({ model, temperature: 1, max_tokens: 900, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYS }, { role: 'user', content: user }] }) });
      clearTimeout(to);
      if (r.status === 401) { console.warn('groq: clave no válida'); aiOff = Date.now() + 3600000; return null; }
      if (r.status === 429) { aiOff = Date.now() + 120000; continue; }
      const j = await r.json(); const txt = j?.choices?.[0]?.message?.content; if (!txt) continue;
      return JSON.parse(txt.replace(/^```json|```$/g, '').trim());
    } catch (e) { console.warn('groq', model, e.message); }
  }
  return null;
}
export async function testKey(key) {
  try { const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + key } }); return r.ok; } catch (e) { return null; }
}

/* ---------------- constructores de noticias ---------------- */
export function createNews(X) {
  // X: { E, teamsArr, idxName, isHuman, nick, mgr, seasonDocs, tableOf, streak, h2h, scorers, humansIdx, sendPhoto }
  const { E } = X;
  const team = (lg, i) => i < lg.cfg.n ? X.teamsArr(lg)[i] : { short: (X.idxName(lg, i) || 'EUR').slice(0, 3).toUpperCase(), colors: ['#334', '#fff'] };
  const tname = (lg, i) => X.idxName(lg, i);
  const label = (lg, i) => X.isHuman(lg, i) ? `${tname(lg, i)}${X.mgr(lg, i) ? ' (' + X.mgr(lg, i) + ')' : ''}` : `${tname(lg, i)} (IA)`;
  const formStr = f => (f || []).slice(-5).join('') || '—';
  const sideOf = (m, pid) => (m.min?.[0] && pid in m.min[0]) ? 0 : (m.min?.[1] && pid in m.min[1]) ? 1 : (m.xi?.[0] || []).includes(pid) ? 0 : 1;
  const ratingsOf = m => Object.entries(m.rat || {}).map(([pid, r]) => ({ pid, r: +r, s: sideOf(m, pid), mins: m.min?.[sideOf(m, pid)]?.[pid] ?? 90 }));
  const pname = pid => { try { return E.player(pid).name; } catch (e) { return pid; } };
  const ppos = pid => { try { return E.player(pid).pos; } catch (e) { return ''; } };
  const goalsOf = (m, s) => (m.ev || []).filter(e => e.t === 'gol' && e.s === s);
  const resultFacts = (lg, d) => d.m.filter(m => X.isHuman(lg, m.h) || X.isHuman(lg, m.a)).map(m => ({ local: label(lg, m.h), visitante: label(lg, m.a), resultado: `${m.hg}-${m.ag}`, derbi: X.isHuman(lg, m.h) && X.isHuman(lg, m.a), goles: (m.ev || []).filter(e => e.t === 'gol').map(e => `${pname(e.p)} ${e.m}' (${tname(lg, e.s ? m.a : m.h)})`), expulsados: (m.ev || []).filter(e => e.t === 'roja').map(e => pname(e.p)), mvp: m.mvp ? pname(m.mvp) : null }));
  const standFacts = (lg, md) => { const P = X.tableOf(lg, X.seasonDocs(lg, md)); return P.tb.map((r, i) => ({ pos: i + 1, equipo: label(lg, r.t), pts: r.pts, racha: formStr(r.form) })); };
  const recentBuys = (lg, days = 7) => { const now = Date.now(), out = []; X.humansIdx(lg).forEach(i => (X.teamsArr(lg)[i].ledger || []).forEach(e => { if (e.d > now - days * 864e5 && /^(Fichaje|Subasta)/.test(e.why || '')) out.push({ equipo: label(lg, i), jugador: String(e.why).split(': ').slice(1).join(': '), precio: fmtM(Math.abs(e.amt)), t: e.d }); })); return out.sort((a, b) => b.t - a.t).map(({ t, ...x }) => x); };

  // la historia principal de una jornada
  function mainStory(lg, d) {
    const H = new Set(X.humansIdx(lg)); let best = null;
    d.m.forEach(m => {
      const hh = H.has(m.h), ha = H.has(m.a); if (!hh && !ha) return;
      const diff = Math.abs(m.hg - m.ag), w = m.hg === m.ag ? -1 : m.hg > m.ag ? m.h : m.a, l = w < 0 ? -1 : w === m.h ? m.a : m.h;
      let score = diff + (hh && ha ? 10 : 0) + (w >= 0 && !H.has(w) ? 4 : 0);
      if (!best || score > best.score) best = { m, score, w, l, derby: hh && ha, diff };
    });
    return best;
  }

  async function portada(lg, d, extra = {}) {
    const st = mainStory(lg, d); if (!st) return null;
    const { m } = st, sc = `${m.hg}-${m.ag}`, md = d.md || 0;
    const facts = { jornada: md || extra.ronda, historia_principal: { local: label(lg, m.h), visitante: label(lg, m.a), resultado: sc, derbi: st.derby, ganador: st.w >= 0 ? label(lg, st.w) : 'empate', goles: (m.ev || []).filter(e => e.t === 'gol').map(e => `${pname(e.p)} ${e.m}'`) }, otros_resultados: resultFacts(lg, d), clasificacion: md ? standFacts(lg, md).slice(0, 8) : undefined, pichichi: X.scorers(lg).map(s => `${pname(s.p)} (${tname(lg, s.t)}) ${s.n} goles`), fichajes_recientes: recentBuys(lg).slice(0, 4), competicion: extra.comp || 'Liga' };
    const a = await ai('Escribe la PORTADA de "Vestuario", diario deportivo sensacionalista de la liga, sobre la historia principal. "titular": máximo 34 caracteres, en MAYÚSCULAS, rodea con *asteriscos* 1-2 palabras clave para destacarlas. "tag": máx 16 (p.ej. "DERBI · 4-0"). "entradilla": máx 130. "cols": 3 noticias breves de otros datos (pichichi, mercado, clasificación, otros partidos, polémicas) con "k" (sección, máx 12, mayúsculas), "h" (titular, máx 30) y "p" (máx 95).', facts, '{"tag","titular","entradilla","cols":[{"k","h","p"}]}');
    const wN = st.w >= 0 ? tname(lg, st.w) : null, lN = st.l >= 0 ? tname(lg, st.l) : null;
    const fb = { tag: `${st.derby ? 'DERBI' : extra.comp || 'LIGA'} · ${sc}`, titular: wN ? pick([`¡*${wN}* ${st.diff >= 3 ? 'ARRASA' : 'GANA'}!`, `${wN} *TUMBA* A ${lN}`, `*${wN}* NO PERDONA`]) : `TABLAS EN ${tname(lg, m.h)}`, entradilla: wN ? `${wN} se impone ${sc} a ${lN}. ${X.isHuman(lg, st.l) ? 'En ' + lN + ' toca dar explicaciones.' : 'La IA no pudo hacer nada.'}` : `Empate ${sc} entre ${tname(lg, m.h)} y ${tname(lg, m.a)}. Nadie presume.`,
      cols: [(() => { const s = X.scorers(lg)[0]; return s ? { k: 'PICHICHI', h: `${pname(s.p)} manda`, p: `Ya suma ${s.n} goles con ${tname(lg, s.t)}.` } : { k: 'PICHICHI', h: 'Sin dueño', p: 'Nadie se ha adueñado aún de la tabla de goleadores.' }; })(), (() => { const b = recentBuys(lg)[0]; return b ? { k: 'MERCADO', h: `${b.jugador} ya es de ${b.equipo.split(' (')[0]}`, p: `Operación cerrada por ${b.precio}.` } : { k: 'MERCADO', h: 'Mercado en calma', p: 'Nadie mueve ficha. ¿Miedo o falta de dinero?' }; })(), (() => { const s = md ? standFacts(lg, md)[0] : null; return s ? { k: 'CLASIFICACIÓN', h: `${s.equipo.split(' (')[0]}, líder`, p: `${s.pts} puntos tras ${md} jornadas.` } : { k: 'LIGA', h: 'Arranca la batalla', p: 'Todo por decidir.' }; })()] };
    const x = { ...fb, ...(a || {}) }; const cols = Array.isArray(x.cols) && x.cols.length >= 3 ? x.cols.slice(0, 3) : fb.cols;
    return { kind: 'portada', caption: `📰 Vestuario · ${md ? 'Jornada ' + md : extra.comp || 'Hoy'}`, data: { fecha: fechaLarga(Date.now()), anyo: lg.cfg.season, num: md || 1, barra: md ? 'JORNADA ' + md : (extra.comp || 'HOY').toUpperCase(), bg: pick(['stadium', 'grada', 'vestuario']), tag: clip(x.tag, 18), titularHTML: hi(clip(x.titular, 40).toUpperCase()), tsize: (L => L <= 18 ? 116 : L <= 26 ? 96 : L <= 32 ? 84 : 74)(clip(x.titular, 40).replace(/\*/g, '').length), entradilla: clip(x.entradilla, 140), cols: cols.map(c => ({ k: clip(c.k, 14).toUpperCase(), h: clip(c.h, 34), p: clip(c.p, 100) })) } };
  }

  async function radio(lg, d) {
    let best = null;
    d.m.forEach(m => { if (!X.isHuman(lg, m.h) && !X.isHuman(lg, m.a)) return; const fin = [m.hg, m.ag];
      (m.ev || []).filter(e => e.t === 'gol' && e.m >= 80).forEach(e => { if (fin[e.s] >= fin[1 - e.s] && (!best || e.m > best.e.m)) best = { m, e }; }); });
    if (!best) return null;
    const { m, e } = best, sc = tname(lg, e.s ? m.a : m.h), vic = tname(lg, e.s ? m.h : m.a);
    const a = await ai('Eres Manolo «El Pulmón», narrador de "Radio Penalti". Escribe el GRITO de gol tal cual lo cantarías en directo. "grito": máx 85 caracteres, en mayúsculas, rodea con *asteriscos* 1-2 palabras a destacar, puedes picar al rival si es de un amigo. "contexto": máx 45 (p.ej. "narrando el derbi de la jornada 3").', { goleador: pname(e.p), minuto: e.m, equipo_que_marca: label(lg, e.s ? m.a : m.h), rival: label(lg, e.s ? m.h : m.a), resultado_final: `${tname(lg, m.h)} ${m.hg}-${m.ag} ${tname(lg, m.a)}`, derbi: X.isHuman(lg, m.h) && X.isHuman(lg, m.a), jornada: d.md }, '{"grito","contexto"}');
    const g = a?.grito || `¡¡GOOOOL!! ¡GOL DE *${sc}* EN EL ${e.m}'! ¡${vic}, *VETE A CASA*!`;
    const marc = d.m.filter(x => X.isHuman(lg, x.h) || X.isHuman(lg, x.a)).slice(0, 2).map(x => [tname(lg, x.h), `${x.hg}-${x.ag}`, tname(lg, x.a)]);
    return { kind: 'radio', caption: `📻 Radio Penalti · gol en el ${e.m}'`, data: { gritoHTML: '“' + hi(clip(g, 95).toUpperCase()) + '”', contexto: clip(a?.contexto || `narrando la jornada ${d.md}`, 50), marcadores: marc, seed: Math.random() * 9 } };
  }

  async function notas(lg, d) {
    const st = mainStory(lg, d); if (!st || st.w < 0) return null;
    const { m } = st, ws = st.w === m.h ? 0 : 1, rs = ratingsOf(m).filter(x => x.mins >= 25);
    const top = rs.filter(x => x.s === ws).sort((a, b) => b.r - a.r).slice(0, 3), bot = rs.filter(x => x.s !== ws).sort((a, b) => a.r - b.r).slice(0, 2);
    if (top.length < 2 || !bot.length) return null;
    const list = [...top, ...bot].map(x => ({ nombre: pname(x.pid), nota: Math.max(1, Math.min(10, Math.round(x.r))), equipo: tname(lg, x.s ? m.a : m.h), goles: goalsOf(m, x.s).filter(e => e.p === x.pid).length, roja: (m.ev || []).some(e => e.t === 'roja' && e.p === x.pid) }));
    const loserHuman = X.isHuman(lg, st.l);
    const a = await ai('Escribe "Las notas" del partido en el diario "Vestuario": un comentario corto y gracioso por jugador según su nota (1-10), goles y expulsión. "coms": array con un comentario por jugador en el mismo orden (máx 42 caracteres cada uno). "sub": subtítulo picante (máx 60). "mister": comentario para el míster perdedor (máx 42).', { partido: `${label(lg, m.h)} ${m.hg}-${m.ag} ${label(lg, m.a)}`, jugadores: list, mister_perdedor: loserHuman ? label(lg, st.l) : null }, '{"sub","coms":[],"mister"}');
    const fbc = p => p.nota >= 9 ? 'Partidazo. De otro planeta.' : p.nota >= 7 ? (p.goles ? 'Gol y liderazgo.' : 'Cumplió con nota.') : p.nota >= 5 ? 'Ni fu ni fa.' : p.roja ? 'Expulsado. Dejó al equipo tirado.' : 'Para olvidar.';
    const ps = list.map((p, i) => ({ n: p.nota, nombre: p.nombre, com: clip(a?.coms?.[i] || fbc(p), 46), pos: `${ppos([...top, ...bot][i].pid)} · ${(team(lg, [...top, ...bot][i].s ? m.a : m.h)?.short || '').toUpperCase()}` }));
    if (loserHuman) ps.push({ n: 1, nombre: `El míster de ${tname(lg, st.l)}`, com: clip(a?.mister || 'Alineación misteriosa. Sin explicación.', 46), pos: (team(lg, st.l)?.short || '').toUpperCase() });
    return { kind: 'notas', caption: `📝 Las notas · ${tname(lg, m.h)} ${m.hg}-${m.ag} ${tname(lg, m.a)}`, data: { cab: `Las notas de la jornada ${d.md}`, l: tname(lg, m.h), sc: `${m.hg}-${m.ag}`, r: tname(lg, m.a), sub: clip(a?.sub || 'Uno a uno: quién brilló y quién debería pedir perdón', 64), ps } };
  }

  async function chat(lg, d) {
    const H = X.humansIdx(lg); let pickM = null;
    d.m.forEach(m => { [m.h, m.a].forEach((t, s) => { if (!H.includes(t)) return; const g = s ? m.ag - m.hg : m.hg - m.ag; if (g <= -2 && (!pickM || g < pickM.g)) pickM = { m, t, s, g }; }); });
    if (!pickM) return null;
    const { m, t, s } = pickM, xi = (m.xi?.[s] || []).filter(Boolean).map(pname).slice(0, 11);
    if (xi.length < 3) return null;
    const a = await ai('Inventa el CHAT FILTRADO del vestuario del equipo perdedor justo durante/después del partido. 6 mensajes cortos, graciosos, de jugadores quejándose del míster y del míster defendiéndose ("yo": true para el míster). Usa nombres de jugadores de la lista. "msgs": [{"de","texto","yo"}], texto máx 60 caracteres.', { equipo: label(lg, t), rival: label(lg, s ? m.h : m.a), resultado: `${m.hg}-${m.ag}`, jugadores: xi }, '{"msgs":[{"de","texto","yo"}]}');
    let ms = Array.isArray(a?.msgs) ? a.msgs.slice(0, 6).map(x => ({ de: clip(x.de, 22), texto: clip(x.texto, 64), yo: !!x.yo })) : null;
    if (!ms || ms.length < 4) ms = [{ de: xi[1], texto: 'Míster, ¿qué táctica es esta?' }, { yo: 1, texto: 'Es nueva. Confiad 🙏' }, { de: xi[2], texto: `Vamos perdiendo ${Math.abs(pickM.g)} y aún queda 💀` }, { de: xi[0], texto: 'Yo pido el traspaso ya' }, { yo: 1, texto: 'Eso es una broma, ¿no?' }, { de: xi[1], texto: '…' }];
    const base = d.at || Date.now(); ms.forEach((x, i) => { x.h = hora(base + (i * 7 + 3) * 60000); });
    return { kind: 'chat', caption: `🔒 Filtrado: el vestuario de ${tname(lg, t)}`, data: { club: tname(lg, t), miembros: `Míster, ${xi.slice(0, 3).join(', ')} y ${Math.max(1, xi.length - 3 + 8)} más`, ms } };
  }

  async function comunicado(lg, d) {
    const md = d.md; if (!md) return null; const P = X.tableOf(lg, X.seasonDocs(lg, md));
    const cand = X.humansIdx(lg).map(i => ({ i, ls: X.streak(P.row(i)?.form || [], 'P'), pos: P.pos[i] })).filter(x => x.ls >= 3 || (md >= 4 && x.pos === P.tb.length)).sort((a, b) => b.ls - a.ls)[0];
    if (!cand) return null; const i = cand.i;
    const a = await ai('Escribe el COMUNICADO OFICIAL de la directiva del club, dando "total confianza" al míster de forma claramente irónica (todo el mundo entiende que está en la cuerda floja). "ps": 2 párrafos (máx 200 caracteres cada uno), "remate": frase final seca y graciosa (máx 30), "sello": texto del sello de goma (máx 18, mayúsculas).', { club: label(lg, i), racha_derrotas: cand.ls, posicion: cand.pos, de: P.tb.length, puntos: P.row(i)?.pts, jornada: md }, '{"ps":[],"remate","sello"}');
    const ps = Array.isArray(a?.ps) && a.ps.length >= 2 ? a.ps.slice(0, 2).map(p => clip(p, 210)) : [`El ${tname(lg, i)} quiere expresar su total confianza en su míster tras ${cand.ls >= 3 ? cand.ls + ' derrotas seguidas' : 'la última jornada'}.`, 'La temporada es larga y los rumores de destitución son completamente falsos.'];
    return { kind: 'comunicado', caption: `📄 Comunicado oficial del ${tname(lg, i)}`, data: { team: team(lg, i), club: tname(lg, i).toUpperCase(), ps, remate: clip(a?.remate || 'Por el momento.', 34), sello: clip(a?.sello || 'CONFIANZA TOTAL*', 20).toUpperCase(), lugar: 'Ciudad de los Amigos', fecha: new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' }) } };
  }

  async function expectativa(lg, d) {
    const md = d.md; if (!md || md < 3) return null; const P = X.tableOf(lg, X.seasonDocs(lg, md)), H = X.humansIdx(lg);
    const worst = [...H].sort((a, b) => P.pos[b] - P.pos[a])[0]; if (worst == null || P.pos[worst] < P.tb.length - 1) return null;
    const a = await ai('Meme "Expectativa vs Realidad" del influencer Kevin Golazos sobre el míster que va mal. "e": lo que prometía en verano (máx 60), "r": la realidad con datos (máx 66). Usa emojis.', { equipo: label(lg, worst), posicion: P.pos[worst], de: P.tb.length, puntos: P.row(worst).pts, racha: formStr(P.row(worst).form), jornada: md }, '{"e","r"}');
    return { kind: 'expectativa', caption: '😂 Kevin Golazos ha publicado', data: { e: clip(a?.e || `${tname(lg, worst)} en verano: «Este año la liga es mía» 🏆`, 70), r: clip(a?.r || `Jornada ${md}: ${P.pos[worst]}º con ${P.row(worst).pts} puntos 🤖`, 76) } };
  }

  function onceIdeal(lg, d) {
    const all = []; d.m.forEach(m => ratingsOf(m).forEach(x => { if (x.mins >= 45) all.push({ ...x, t: x.s ? m.a : m.h, l: LINE[ppos(x.pid)] || 'M' }); }));
    const by = l => all.filter(x => x.l === l).sort((a, b) => b.r - a.r);
    const G = by('G').slice(0, 1), D = by('D').slice(0, 4), M = by('M').slice(0, 3), A = by('A').slice(0, 3);
    if (G.length < 1 || D.length < 4 || M.length < 3 || A.length < 3) return null;
    const P = (x, px, py) => ({ x: px, y: py, r: x.r.toFixed(1), nombre: pname(x.pid), eq: tname(lg, x.t) });
    const ps = [P(G[0], 50, 90), ...D.map((x, i) => P(x, [16, 38, 62, 84][i], [70, 74, 74, 70][i])), ...M.map((x, i) => P(x, [24, 50, 76][i], [49, 44, 49][i])), ...A.map((x, i) => P(x, [18, 50, 82][i], [16, 10, 16][i]))];
    const hs = ps.filter(p => X.humansIdx(lg).some(i => tname(lg, i) === p.eq)).length;
    return { kind: 'onceideal', caption: `⭐ El once ideal de la jornada ${d.md}`, data: { cab: 'JORNADA ' + d.md, titulo: hs ? 'Los mejores de la jornada' : 'La IA domina el once', ps } };
  }

  function clasificacion(lg, md) {
    const P = X.tableOf(lg, X.seasonDocs(lg, md)), n = P.tb.length, H = new Set(X.humansIdx(lg)), q = Math.min(4, Math.floor(lg.cfg.n / 2));
    const show = P.tb.map((r, i) => ({ r, i })).filter(({ r, i }) => i < 5 || H.has(r.t) || i === n - 1).slice(0, 7);
    const rows = show.map(({ r, i }) => ({ pos: i + 1, n: X.isHuman(lg, r.t) ? tname(lg, r.t) : tname(lg, r.t) + ' (IA)', tag: H.has(r.t) ? (i === n - 1 ? 'farolillo' : X.mgr(lg, r.t) || '') : '', pj: r.pj ?? (r.g + r.e + r.p) ?? md, dg: (r.gf ?? 0) - (r.gc ?? 0), pts: r.pts, h: H.has(r.t), cl: i < q, dn: i === n - 1 }));
    return { kind: 'clasificacion', caption: `📊 Así va la liga · jornada ${md}`, data: { titulo: 'Así va la liga', rows } };
  }

  async function tierlist(lg, md) {
    const P = X.tableOf(lg, X.seasonDocs(lg, md)), H = X.humansIdx(lg); if (!H.length) return null;
    const bestAI = P.tb.find(r => !X.isHuman(lg, r.t)); const ids = [...H, ...(bestAI ? [bestAI.t] : [])].sort((a, b) => P.pos[a] - P.pos[b]).slice(0, 5);
    const tiers = ['S', 'A', 'B', 'C', 'F'], cols = { S: '#ffd400', A: '#7dff6a', B: '#5ad1ff', C: '#c9a0ff', F: '#ff5a7a' };
    const assign = ids.map((t, k) => ids.length === 1 ? 'A' : k === ids.length - 1 ? 'F' : tiers[Math.min(k, 3)]);
    const a = await ai('Eres Kevin Golazos, influencer de fútbol con mucho postureo. Haz tu TIER LIST de místers. "titulo": máx 44 caracteres. "coms": un comentario por equipo en el mismo orden (máx 48 cada uno), según su tier, puntos y racha. "cta": llamada a comentar (máx 32).', { jornada: md, equipos: ids.map((t, k) => ({ equipo: label(lg, t), tier: assign[k], pos: P.pos[t], pts: P.row(t).pts, racha: formStr(P.row(t).form), ia: !X.isHuman(lg, t) })) }, '{"titulo","coms":[],"cta"}');
    const fb = (t, k) => !X.isHuman(lg, t) ? pick(['Una máquina compitiendo mejor que humanos 💀', 'La IA no descansa ni cobra.']) : assign[k] === 'S' ? pick(['Ni lo despeinan.', 'Esto ya huele a título.']) : assign[k] === 'F' ? pick(['Sin palabras. Bueno, alguna sí.', 'Que alguien le quite el mando.']) : assign[k] === 'A' ? pick(['Ahí ahí, pero falta algo.', 'Candidato serio. De momento.']) : pick(['Ni fu ni fa.', 'Mucho mercado, poco campo.', 'Regular tirando a mal.']);
    return { kind: 'tierlist', caption: '😎 Kevin Golazos ha publicado su tier list', data: { titulo: clip(a?.titulo || `Tier list de místers tras la jornada ${md}`, 48), rows: ids.map((t, k) => ({ tier: assign[k], col: cols[assign[k]], nombre: label(lg, t), com: clip(a?.coms?.[k] || fb(t, k), 52) })), cta: clip(a?.cta || 'Comenta 🔥 si estás de acuerdo', 36) } };
  }

  function encuesta(lg) {
    const docs = X.seasonDocs(lg), P = X.tableOf(lg, docs), H = X.humansIdx(lg); if (!H.length) return null;
    const bestAI = P.tb.find(r => !X.isHuman(lg, r.t));
    const qs = [{ q: '¿Quién ganará la liga?', ids: [...H, ...(bestAI ? [bestAI.t] : [])], w: t => Math.exp((P.row(t)?.pts || 0) / 4) * (0.6 + Math.random()) }];
    if (H.length >= 2) qs.push({ q: '¿Quién acabará último de los amigos?', ids: H, w: t => Math.exp(-(P.row(t)?.pts || 0) / 4) * (0.6 + Math.random()) }, { q: '¿Quién ficha mejor?', ids: H, w: () => 0.4 + Math.random() });
    const Q = pick(qs), ws = Q.ids.map(t => ({ t, w: Q.w(t) })), tot = ws.reduce((a, x) => a + x.w, 0);
    let ops = ws.map(x => ({ n: X.isHuman(lg, x.t) ? tname(lg, x.t) : `La IA (${tname(lg, x.t)})`, p: Math.max(1, Math.round(x.w / tot * 100)) })).sort((a, b) => b.p - a.p).slice(0, 4);
    const diff = 100 - ops.reduce((a, o) => a + o.p, 0); ops[0].p += diff;
    return { kind: 'encuesta', caption: '🗳️ Encuesta de Vestuario', data: { votos: (800 + Math.floor(Math.random() * 3200)).toLocaleString('es-ES'), pregunta: Q.q, ops, pie: docs.length ? `Votación cerrada · Jornada ${docs.length}` : 'Votación cerrada · Pretemporada' } };
  }

  async function bombazo(lg, f) {
    // f: { tipo: 'oferta'|'rumor', from, to, pid, price }
    const pn = pname(f.pid), now = Date.now();
    const a = await ai('Eres Paco Bombazo, periodista de fichajes exagerado. Escribe tu post. "etiqueta": EXCLUSIVA / ÚLTIMA HORA / BOMBAZO (máx 14). "texto": máx 210 caracteres, menciona club comprador, vendedor, jugador y cifra; pon en **dobles asteriscos** los nombres y la cifra. "remate": tu coletilla final, por ejemplo "¡ATADO Y BIEN ATADO! 🔒" u otra parecida tuya (máx 28).', { tipo: f.tipo === 'oferta' ? 'oferta real hecha en el juego' : 'rumor (no confirmado)', comprador: label(lg, f.from), vendedor: f.to != null ? label(lg, f.to) : 'agente libre', jugador: pn, posicion: ppos(f.pid), cifra: fmtM(f.price) }, '{"etiqueta","texto","remate"}');
    const txt = a?.texto || (f.tipo === 'oferta' ? `**${tname(lg, f.from)}** ha ofrecido **${fmtM(f.price)}** a **${f.to != null ? tname(lg, f.to) : 'nadie'}** por **${pn}**. Contactos muy avanzados 👀` : `**${tname(lg, f.from)}** sigue muy de cerca a **${pn}**. Hay sondeo por **${fmtM(f.price)}**. Atentos 👀`);
    const r = 200 + Math.random() * 3000;
    return { kind: 'bombazo', caption: `🚨 Paco Bombazo · ${pn}`, data: { etiqueta: clip(a?.etiqueta || (f.tipo === 'oferta' ? 'EXCLUSIVA' : 'BOMBAZO'), 16).toUpperCase(), textoHTML: esc(clip(txt, 230)).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'), remate: clip(a?.remate || '¡ATADO Y BIEN ATADO! 🔒', 30), hora: hora(now), fecha: new Date(now).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' }), r1: k(Math.round(r * 4)), r2: k(Math.round(r * 15)), r3: k(Math.round(r * 70)) } };
  }

  async function ultimaHora(lg, f) {
    // f: { tipo: 'rechazo'|'venta', ...datos }
    const a = await ai('Rótulo de "ÚLTIMA HORA" del canal de noticias "Amigos 24H". "titular": máx 58 caracteres en mayúsculas. "sub": declaración inventada o detalle (máx 100). "ticker": noticia secundaria corta con otros datos que te doy (máx 110).', f.facts, '{"titular","sub","ticker"}');
    return { kind: 'ultimahora', caption: '📺 Amigos 24H · Última hora', data: { bg: pick(['despacho', 'stadium', 'vestuario']), hora: hora(Date.now()), etiqueta: 'Última hora', seccion: 'MERCADO', titular: clip(a?.titular || f.fb.titular, 62).toUpperCase(), sub: clip(a?.sub || f.fb.sub, 110), ticker: clip(a?.ticker || f.fb.ticker, 120) } };
  }

  function fichaje(lg, i, name, amt, via) {
    const t = X.teamsArr(lg)[i]; const pid = (t.squad || []).find(id => pname(id) === name); if (!pid) return null;
    const p = E.player(pid), w = name.split(' '), last = w.length > 1 ? w.slice(0, -1).join(' ') + '<br>' + esc(w[w.length - 1]) : esc(name);
    return { kind: 'fichaje', caption: `✍️ OFICIAL · ${name} ficha por ${t.name}`, data: { team: t, c1: (t.colors || ['#2b5cff'])[0], dorsal: 2 + (name.length * 7) % 27, club: t.name.toUpperCase(), nombreHTML: w.length > 1 ? esc(w.slice(0, -1).join(' ')) + '<br>' + esc(w[w.length - 1]) : last, info: [[fmtM(Math.abs(amt)), via], [String(E.ovr(pid, lg.cfg.season, t.xp?.[pid] || 0)), 'Media'], [String(E.age(p, lg.cfg.season)), 'Años'], [p.pos, 'Posición']] } };
  }

  async function caraacara(lg, ev, h, aT) {
    const P = X.tableOf(lg, X.seasonDocs(lg)), r = X.h2h(lg, h, aT);
    const side = t => ({ team: team(lg, t), c: (team(lg, t).colors || ['#c8102e'])[0], nombreHTML: twoLines(tname(lg, t)), mister: X.mgr(lg, t) || 'Míster', pos: `${P.pos[t]}º`, pts: `${P.row(t)?.pts ?? 0} pts`, racha: formStr(P.row(t)?.form) });
    const a = await ai('Cartel del DERBI estilo velada de boxeo. "lema": frase épica corta en mayúsculas (máx 26). "sub": frase de pique (máx 60), menciona la apuesta o el cara a cara si quieres.', { local: label(lg, h), visitante: label(lg, aT), cara_a_cara: `${r.wa} victorias ${tname(lg, h)}, ${r.dr} empates, ${r.wb} victorias ${tname(lg, aT)}` }, '{"lema","sub"}');
    return { kind: 'caraacara', caption: `🥊 Esta noche, el derbi: ${tname(lg, h)} vs ${tname(lg, aT)}`, data: { cuando: `${ev.name} · ${hora(ev.at)}`, a: side(h), b: side(aT), lema: clip(a?.lema || pick(['SOLO PUEDE QUEDAR UNO', 'NOCHE DE DERBI', 'EL GRUPO MIRA']), 28).toUpperCase(), sub: clip(a?.sub || `El que pierda paga las cañas 🍻 · Cara a cara: ${r.wa}-${r.dr}-${r.wb}`, 70) } };
  }

  return { portada, radio, notas, chat, comunicado, expectativa, onceIdeal, clasificacion, tierlist, encuesta, bombazo, ultimaHora, fichaje, caraacara, mainStory };
}
