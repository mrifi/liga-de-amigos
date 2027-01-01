{
'use strict';
const E = window.ENG, DAY = E.DAY, LIVE = E.LIVE_MS;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AI_NAMES = [['Atlético Tormenta', 'ATO'], ['Real Faro', 'RFA'], ['Deportivo Brisa', 'DBR'], ['Unión Volcán', 'UVO'], ['Racing Mareas', 'RMA'], ['CD Halcones', 'HAL'], ['Sporting Lince', 'SLI'], ['Olímpico Sierra', 'OSI'], ['Dinamo Arena', 'DAR'], ['Inter Cobalto', 'ICO'], ['Juventud Acero', 'JAC'], ['CF Tritón', 'TRI'], ['Real Olivo', 'ROL'], ['Atlético Norte', 'ANO'], ['Club Relámpago', 'REL'], ['Unión Coral', 'UCO'], ['Racing Niebla', 'RNI'], ['Deportivo Roble', 'DRO'], ['Sporting Cometa', 'SCO'], ['Real Ámbar', 'RAM']];
const COLORS = [['#d62828', '#ffffff'], ['#1d4ed8', '#ffffff'], ['#111827', '#facc15'], ['#16a34a', '#ffffff'], ['#7c3aed', '#ffffff'], ['#f97316', '#111827'], ['#0ea5e9', '#0b1d13'], ['#be123c', '#fde68a'], ['#ffffff', '#1d4ed8'], ['#ffffff', '#d62828'], ['#facc15', '#111827'], ['#0f766e', '#facc15'], ['#334155', '#f97316'], ['#9333ea', '#facc15'], ['#dc2626', '#1d4ed8'], ['#065f46', '#ffffff'], ['#1e3a8a', '#facc15'], ['#a16207', '#ffffff'], ['#e11d48', '#111827'], ['#475569', '#ffffff']];
const MENT = { def: 'Defensiva', equ: 'Equilibrada', ofe: 'Ofensiva' }, PRESS = { baj: 'Baja', med: 'Media', alt: 'Alta' }, EST = { pos: 'Posesión', mix: 'Mixto', dir: 'Directo', con: 'Contraataque' };
const FOCUS = { general: ['General', 'Todos por igual'], ataque: ['Ataque', 'Delanteros y extremos'], medio: ['Medio campo', 'Centrocampistas'], defensa: ['Defensa', 'Defensas y porteros'] };
const LN = { G: 'Porteros', D: 'Defensas', M: 'Centrocampistas', A: 'Delanteros' };
const SCOUT_COST = 1.5, SQ_MAX = 30, SQ_MIN = 16; // plantilla de hasta 30 desde el 10 dic 2026 (antes 25)
const relPct = () => D && D.Sx >= 2 ? .65 : .5;
// índice de precios del mercado (sí de Rifi, 10 dic 2026): sube si la liga tiene mucho dinero y baja si va justa. Se recalcula una vez al día
// (como mucho ±5 %, entre ×0,8 y ×2) y multiplica subastas, compras y ventas a la IA, ofertas de la IA, venta rápida, liberar y fichar libres.
const PIDX = () => { const x = S.cfg && S.cfg.pidx; return x && x.v ? x.v : 1; };
const mval = (id, S0, xp) => E.pval(id, S0, xp) * PIDX(); // al liberar: 65 % del valor desde la T2 (antes 50 %; sí de Rifi, 9 dic 2026)

const S = { db: null, user: null, me: null, canWrite: true, owner: false, cfg: null, cfgOk: false, teams: {}, jor: {}, offers: {}, orders: {}, auctions: {}, cup: {}, cl: {}, cupRaw: {}, clRaw: {}, pres: {}, vivo: {}, muro: {}, names: {}, view: 'inicio', sub: 'xi', lsub: 'tabla', msub: 'subastas', mdSel: null, sel: null, lin: null, linDirty: false, modal: null, q: '', fpos: '', sort: 'ovr', otherTeam: null, busy: false, loadErr: '', toast: null, rp: null, sig: '' };
let D = null;

/* ---------- utilidades ---------- */
const moneyK = v => v < 1 ? Math.round(v * 1000).toLocaleString('es-ES') + ' mil €' : money(v);
const money = v => v !== 0 && Math.abs(v) < .095 ? (v < 0 ? '−' : '') + Math.round(Math.abs(v) * 1000).toLocaleString('es-ES') + ' mil €' : (Math.round(v * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' M€';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const kickAt = md => S.cfg.forcedAt?.[md] ?? (S.cfg.firstKick + (md - 1) * DAY);
const fmtKick = t => new Date(t).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function cdText(t) { const d = t - Date.now(); if (d <= 0) return 'ya'; const tm = Math.ceil(d / 60000), h = Math.floor(tm / 60), m = tm % 60; return h >= 24 ? 'en ' + Math.floor(h / 24) + ' d ' + (h % 24) + ' h' : h ? 'en ' + h + ' h' + (m ? ' ' + m + ' min' : '') : 'en ' + m + ' min'; }
// apellido corto para el campo: la última palabra (con partículas: «De Jong», «Ter Stegen»); «Junior» -> nombre
const shortSur = n => { const p = n.split(' '); if (p.length < 2) return n; const l = p[p.length - 1]; if (/^J[úu]nior$/.test(l)) return p[0]; const pre = p[p.length - 2]; const PART = /^(de|van|von|ter|da|di|del|dos|du|le|el|al|ben|mac|mc)$/i, cap = w => w[0].toUpperCase() + w.slice(1); if (!(PART.test(pre) && p.length > 2)) return l; const pre2 = p.length > 3 && PART.test(p[p.length - 3]) ? cap(p[p.length - 3]) + ' ' : ''; return pre2 + (pre2 ? pre : cap(pre)) + ' ' + l; };
const surname = n => { const p = n.split(' '); if (p.length < 2) return n; return /^J[úu]nior$/.test(p[p.length - 1]) ? p[0] : p.slice(1).join(' '); };
const lineOf = pos => E.LINE[pos];
const posTag = p => p.alt && p.alt.length ? `<span class="posw"><span class="pos ${lineOf(p.pos)}">${p.pos}</span><span class="pos2" title="También juega de ${p.alt.join(', ')}">${p.alt.join('·')}</span></span>` : `<span class="pos ${lineOf(p.pos)}">${p.pos}</span>`;
const teamByIdx = i => i < D.n ? D.teams[i] : ((C2() ? c2().all[i] : clSetup()?.eu[i - D.n]) || D.teams[0]);
function toast(msg) { S.toast = msg; renderToast(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toast = null; renderToast(); }, 3200); }
function renderToast() { let el = $('#toast'); if (!S.toast) { el && el.remove(); return; } if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = S.toast; }
const chains = {};
function write(path, fn) { const p = (chains[path] || Promise.resolve()).then(fn); chains[path] = p.catch(() => {}); return p.catch(e => { console.warn(e); toast(e?.code === 'invalid_argument' ? 'No tienes permiso para guardar. Pide acceso de Editor.' : 'No se pudo guardar (' + (e?.code || 'error') + ')'); throw e; }); }
const saveTeam = (id, patch) => write('equipos/' + id, () => S.db.doc('equipos/' + id).update(patch));
/* cambios que tocan a dos equipos (traspasos y subastas): se hacen sobre los datos recién leídos y se guardan los dos o ninguno.
   Antes se guardaba la copia que tenía el móvil: si el otro equipo acababa de hacer algo, se podía perder un apunte de la caja (26 dic 2026). */
async function saveTeams(ids, fn) {
  const ps = ids.map(i => 'equipos/' + i); await Promise.all(ps.map(p => chains[p]).filter(Boolean));
  if (!S.db.tx) { const out = fn(ids.map(i => { const t = S.teams[i]; return t && { ...t, xp: t.xp0 || t.xp || {} }; })); if (!out) return null; await Promise.all(ids.map((i, k) => out[k] && saveTeam(i, out[k]))); return out; }
  const p = S.db.tx(ps, fn); ps.forEach(x => { chains[x] = p.catch(() => {}); });
  try { return await p; } catch (e) { console.warn(e); toast('No se pudo guardar (' + (e?.code || 'error') + ')'); throw e; }
}
const mgrName = id => S.names[id] || 'Mánager';

// escudos generados con IA (img/escudos/*.webp): si el equipo tiene uno elegido (crestImg), se usa en lugar del escudo de colores
const CRESTS = 'ancla,ambar,toro,aguila,volcan,mareas,triton,montes,cobalto,tormenta,norte,olivo,halcon,acero,faro,lince,leon,lobo,fenix,dragon,tiburon,oso,pantera,rino,corona,torre,cohete,abeja,buho,escorpion,ciervo,cobra'.split(',').map(x => 'img/escudos/' + x + '.webp'); // 32 escudos modernos (Higgsfield, 10 dic 2026)
// amistosos y «Mejorar táctica»: quitados para los jugadores (10 dic 2026, decisión de Rifi). Solo para pruebas: localStorage 'liga-pruebas' = '1'
const frOk = () => { try { return localStorage.getItem('liga-pruebas') === '1'; } catch (e) { return false; } };
// color de luz de cada club, para el foco que lleva detrás su escudo en la portada
const LUZ = { ancla: '#2f6fe6', ambar: '#ff8a1f', toro: '#f0333f', aguila: '#e0a52a', volcan: '#ff5a22', mareas: '#1fc4c4', triton: '#28b862', montes: '#3a86f0', cobalto: '#2a78ff', tormenta: '#9a4dff', norte: '#3f9cf5', olivo: '#a8b93c', halcon: '#f0742a', acero: '#86a4cc', faro: '#f0424a', lince: '#f2b41c', leon: '#4a68f0', lobo: '#6f92e0', fenix: '#ff4a2e', dragon: '#2fd062', tiburon: '#38a0ee', oso: '#c88648', pantera: '#8f45ee', rino: '#ff7a2a', corona: '#dc2f58', torre: '#46a4f5', cohete: '#5a80e0', abeja: '#ffc01e', buho: '#35b4bc', escorpion: '#ee5a3c', ciervo: '#4fa873', cobra: '#74d82e' };
const luzDe = t => { const k = t && t.crestImg && (/escudos\/([\w-]+)\.webp$/.exec(t.crestImg) || [])[1]; if (k && LUZ[k]) return LUZ[k]; const [a, b] = (t && t.colors) || ['#33ad52', '#ffffff'], v = h => { const n = parseInt(String(h).slice(1, 7), 16) || 0, c = [n >> 16, n >> 8 & 255, n & 255]; return Math.max(...c) - Math.min(...c); }; return v(a) < 40 && v(b) > v(a) ? b : a; };
const focos = (H, A) => `--lh:${luzDe(H)};--la:${luzDe(A)}`;
function crest(t, sz = 40) {
  if (!t) return '';
  if (t.crestImg && /^img\/escudos\/[\w-]+\.webp$/.test(t.crestImg)) return `<img class="crest crest-img" src="${t.crestImg}" width="${sz}" height="${Math.round(sz * 1.12)}" alt=""${sz < 38 ? ' loading="lazy"' : ''} decoding="async">`;
  const [a, b] = t.colors || ['#888', '#fff'], cid = 'c' + t.id + sz;
  const txt = sz >= 34 ? `<text x="20" y="29" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="11" fill="${b}" stroke="${a}" stroke-width="2.5" paint-order="stroke">${esc(t.short || '')}</text>` : '';
  return `<svg class="crest" width="${sz}" height="${Math.round(sz * 1.12)}" viewBox="0 0 40 45" aria-hidden="true"><defs><clipPath id="${cid}"><path d="M20 2L37 7V22C37 33 29 40 20 43C11 40 3 33 3 22V7Z"/></clipPath></defs><path d="M20 2L37 7V22C37 33 29 40 20 43C11 40 3 33 3 22V7Z" fill="${a}"/><g clip-path="url(#${cid})"><path d="M27 0H35L13 46H5Z" fill="${b}" opacity=".85"/></g><path d="M20 2L37 7V22C37 33 29 40 20 43C11 40 3 33 3 22V7Z" fill="none" stroke="${b === '#ffffff' && a === '#ffffff' ? '#ccc' : b}" stroke-width="2"/>${txt}</svg>`;
}
function shirt(c1, c2, txt, sz = 34) {
  const stroke = c1.toLowerCase() === '#ffffff' && c2.toLowerCase() === '#ffffff' ? '#aab' : c2;
  return `<svg class="shirt" width="${sz}" height="${sz}" viewBox="0 0 40 40" aria-hidden="true"><path d="M13 3.5 4 8.5l3.2 8.3 4-2V37h17.6V14.8l4 2L36 8.5l-9-5c-1 3-3.8 5-7 5s-6-2-7-5z" fill="${c1}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/><path d="M13 3.5c1 3 3.8 5 7 5s6-2 7-5" fill="none" stroke="${stroke}" stroke-width="2.2"/>${txt !== '' ? `<text x="20" y="27.5" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="14" fill="${c2}" stroke="${c1}" stroke-width="2.4" paint-order="stroke">${txt}</text>` : ''}</svg>`;
}
function stars(o) {
  const v = Math.max(.5, Math.min(5, Math.round((o - 52) / 8 * 2) / 2)); let h = '';
  for (let i = 1; i <= 5; i++) h += `<i class="st ${v >= i ? 'f' : v >= i - .5 ? 'h' : ''}"></i>`;
  return `<span class="stars" role="img" aria-label="${String(v).replace('.', ',')} estrellas">${h}</span>`;
}
const DUO = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const NAV = {
  inicio: DUO('<path d="M3.5 20.5h17"/><path d="M5 20.5 6.6 12h10.8l1.6 8.5z" fill="currentColor" fill-opacity=".22"/><path d="M6.6 12 8 8.5h8l1.4 3.5"/><path d="M12 20.5V16"/><path d="M19.5 9.5V3.5M17.6 3.5h3.8"/><path d="M4.5 9.5V3.5M2.6 3.5h3.8"/>'),
  equipo: DUO('<path d="M8.2 3.5 3.5 6.2l1.9 4.4 2.1-.9V20.5h9V9.7l2.1.9 1.9-4.4-4.7-2.7c-.6 1.6-2 2.6-3.8 2.6s-3.2-1-3.8-2.6z" fill="currentColor" fill-opacity=".22"/><path d="M10 13h4"/>'),
  liga: DUO('<path d="M7 3.5h10v4.6a5 5 0 0 1-10 0z" fill="currentColor" fill-opacity=".22"/><path d="M7 5.5H4.2v1.2A3.3 3.3 0 0 0 7.4 10M17 5.5h2.8v1.2a3.3 3.3 0 0 1-3.2 3.3"/><path d="M12 13.2v3.3"/><path d="M8.5 20.5h7l-.8-4h-5.4z" fill="currentColor" fill-opacity=".22"/>'),
  mercado: DUO('<path d="M4 8.5h13.5"/><path d="m14 5 3.5 3.5L14 12"/><path d="M20 15.5H6.5"/><path d="m10 12-3.5 3.5L10 19"/>'),
  club: DUO('<path d="M12 3 4.5 5.8v6c0 4.4 3.1 7.6 7.5 9.2 4.4-1.6 7.5-4.8 7.5-9.2v-6z" fill="currentColor" fill-opacity=".22"/><path d="M12 3v18M4.6 11h14.8"/>')
};
/* iconos 3D de las pestañas y secciones (generados con IA, en img/ui) */
const SUBI = { xi: 'ui/pizarra', squad: 'ui/nav-equipo', train: 'ruleta/r9', tabla: 'ui/nav-liga', jornadas: 'ui/calendario', copas: 'comp/copa', copa: 'comp/copa', champions: 'comp/champions', muro: 'ui/megafono', goles: 'premios/bota', premios: 'premios/balon', clubes: 'ui/nav-club', subastas: 'ui/mazo', sobres: 'ui/sobre-oro', libres: 'ui/prismaticos', equipos: 'ui/nav-mercado', ofertas: 'ui/apreton', eco: 'ui/finanzas', inst: 'ui/grua', vit: 'ui/vitrina', tok: 'ruleta/r5', pen: 'ui/diana', gest: 'ui/mazo', evento: 'ui/calendario', roja: 'roja/roja', club: 'ui/nav-club' };
const subI = k => SUBI[k] ? `<img class="si" src="img/${SUBI[k]}.webp" alt="" aria-hidden="true">` : '';
const hI = n => `<img class="hi" src="img/${n.includes('/') ? n : 'ui/' + n}.webp" alt="" aria-hidden="true">`;
/* iconos propios: gema de tokens y moneda de euro, dibujados a mano */
const IC = {
  gem: '<img class="ic ic3" src="img/ruleta/r5.webp" alt="" aria-hidden="true">',
  coin: '<img class="ic ic3" src="img/ruleta/r3.webp" alt="" aria-hidden="true">',
  play: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>',
  x: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  med: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="#ec4d55"/><path d="M12 7v10M7 12h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
  build: DUO('<path d="M3.5 20.5h17M6 20.5V8l6-4.5L18 8v12.5"/><path d="M9.5 20.5v-6h5v6" fill="currentColor" fill-opacity=".22"/>'),
  stadium: DUO('<ellipse cx="12" cy="13" rx="9" ry="5.5" fill="currentColor" fill-opacity=".22"/><ellipse cx="12" cy="13" rx="5" ry="2.6"/><path d="M3 13v3.5c0 3 4 5 9 5s9-2 9-5V13"/>')
};
function bgFor() { if (!D) return 'aereo'; return { inicio: 'stadium', equipo: S.sub === 'train' ? 'entreno' : 'vestuario', liga: 'aereo', mercado: 'despacho', club: 'despacho' }[S.view] || 'stadium'; }
const ICONS = {
  gol: '<svg class="ico" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="#fff" stroke="#111" stroke-width="1.4"/><path d="M10 5.5l3.3 2.4-1.3 3.9H8l-1.3-3.9z" fill="#111"/></svg>',
  ama: '<svg class="ico" viewBox="0 0 20 20"><rect x="5" y="2.5" width="10" height="15" rx="1.5" fill="#ffd400" stroke="#0004"/></svg>',
  roja: '<svg class="ico" viewBox="0 0 20 20"><rect x="5" y="2.5" width="10" height="15" rx="1.5" fill="#e0393c" stroke="#0004"/></svg>',
  les: '<svg class="ico" viewBox="0 0 20 20"><rect x="2" y="2" width="16" height="16" rx="4" fill="#e0393c"/><path d="M10 5v10M5 10h10" stroke="#fff" stroke-width="2.6"/></svg>',
  cam: '<svg class="ico" viewBox="0 0 20 20"><path d="M4 7h10l-3-3M16 13H6l3 3" fill="none" stroke="#1f9d4e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

/* ---------- estado derivado ---------- */
const RES = {};
// órdenes del míster durante el partido: liga en ordenes/s<T>-m<J>-t<eq>; copa y Champions en ordenes/<cup|cl>-s<T>-r<ronda>-t<eq>
const ordKey = (col, doc, ti) => col === 'jor' ? 's' + doc.season + '-m' + doc.md + '-t' + ti : col + '-s' + doc.season + '-r' + doc.round + '-t' + ti;
function ordersFor(doc, k, col = 'jor') {
  const p = doc.pre[k], out = [];
  [p.h, p.a].forEach((ti, s) => { const o = S.orders[ordKey(col, doc, ti)]; if (o && o.list) o.list.forEach(x => out.push({ ...x, s, m: ordMin(doc, x) })); });
  return out;
}
function manageFor(col, doc, k) {
  const m = doc.m[k]; if (!(doc.pre && doc.pre[k] && D.my && S.canWrite && (m.h === D.myIdx || m.a === D.myIdx) && Date.now() < doc.at + LIVE)) return null;
  const side = m.h === D.myIdx ? 0 : 1, okey = ordKey(col, doc, D.myIdx);
  const manage = { side, bench: doc.pre[k].side[side].bench, onOrder: o => {
    if (Date.now() > doc.at + (col === 'due' ? E.MATCH_MS - 3000 : LIVE)) return toast('El partido ya ha terminado');
    const cur = S.orders[okey]?.list || [], nowMin = E.minAt(Date.now() - doc.at), ord = { ...o, m: Math.max(o.m, nowMin), t: Date.now() };
    write('ordenes/' + okey, () => S.db.doc('ordenes/' + okey).set({ season: doc.season, md: doc.md ?? null, round: doc.round ?? null, col, team: D.myIdx, list: [...cur, ord] })).then(() => toast((o.k === 'sub' ? 'Cambio hecho' : o.k === 'swap' ? 'Cambio de puesto hecho' : o.k === 'cant' ? '📣 Cántico lanzado: +6 % 10 minutos' : 'Táctica cambiada') + ' · entra en el min ' + o.m));
  }, openPanel: info => openTacPanel(col === 'due' ? { ...info, full: true } : info, manage, okey) };
  // cántico de la afición (fase 2, 16 dic 2026): solo liga, solo el de casa, una vez por partido
  manage.cantOk = () => col === 'jor' && side === 0 && !!doc.pre[k].ct && Date.now() < doc.at + LIVE && !(S.orders[okey]?.list || []).some(x => x.k === 'cant');
  manage.cant = () => { if (manage.cantOk()) manage.onOrder({ k: 'cant', m: E.minAt(Date.now() - doc.at) }); };
  return manage;
}
/* ---------- partido en directo: el resultado se sortea por tramos de 3 minutos justo antes de jugarse ---------- */
const MAXSEG = Math.floor(92 / E.SEG), PRES_TTL = 40000;
const curMin = (doc, now) => E.minAt(now - doc.at);
// se sortean dos tramos por delante: la animación necesita unos segundos para preparar cada jugada
// cuántos tramos se pueden sortear ya: antes eran 2 por adelantado; ahora solo el que empieza en ≤3 s (ver segReady en engine.js)
const segNeed = (doc, now) => (doc.at || 0) >= E.FAIR_FROM ? Math.min(MAXSEG, E.segReady(now - doc.at)) : Math.min(MAXSEG, Math.floor((curMin(doc, now) - 1 + 2 * E.SEG) / E.SEG));
// minuto desde el que cuenta una orden en un partido en directo (juego limpio): nunca antes del primer tramo sin sortear
const ordMin = (doc, x) => (doc.at || 0) >= E.FAIR_FROM && doc.lv && x.t ? Math.max(x.m, E.ordFrom(x.t - doc.at)) : x.m;
// las semillas en directo van en un documento pequeño aparte (vivo/<colección>_<id>) para no reescribir la jornada entera
const withVivo = (col, id, d) => { const v = S.vivo[col + '_' + id]; if (!(v && d && d.lv)) return d; const pkraw = {}; for (const f in v) if (f.startsWith('pk_')) pkraw[f] = v[f]; return { ...d, sl: { ...(d.sl || {}), ...(v.sl || {}) }, pr: { ...(d.pr || {}), ...(v.pr || {}) }, pkraw }; };
/* penaltis en directo: elecciones guardadas en vivo/<col>_<id> como pk_<partido>_<lanzamiento>_<s|d> = { v, t, by } */
const pkStartAt = (at0, i) => at0 + E.PK_INTRO + i * E.PK_MS;
function pkPicksOf(doc, k) {
  const out = {}, pre = doc.pre[k], at0 = doc.at + E.MATCH_MS, own = [pre.h, pre.a].map(i => (S.teams['t' + i] || {}).owner || null); // sin depender de D: esto corre antes de que exista
  for (const f in doc.pkraw || {}) {
    const [, kk, ii, role] = f.split('_'); if (+kk !== k) continue; const i = +ii, x = doc.pkraw[f]; if (!x || i >= E.PK_LIVE) continue;
    const side = i % 2, by = role === 's' ? own[side] : own[1 - side];
    if (!by || x.by !== by || x.t > pkStartAt(at0, i) + E.PK_CHOOSE + 1500) continue;
    (out[i] = out[i] || {})[role] = x.v;
  }
  return out;
}
const pkHere = (doc, k, lv) => { const pr = (lv && lv.pr && lv.pr[MAXSEG]) || [], p = doc.pre[k]; return [pr.includes(p.h), pr.includes(p.a)]; };
const pkSeed = (doc, k, lv) => doc.pre[k].seed + ':' + lv.sl[MAXSEG];
const newSalt = () => { try { return [...crypto.getRandomValues(new Uint32Array(2))].map(x => x.toString(36)).join(''); } catch (e) { return Math.random().toString(36).slice(2) + Date.now().toString(36); } };
const presentTeams = now => Object.entries(S.pres).filter(([, x]) => x && now - x.t < PRES_TTL).map(([k]) => +k.slice(1));
// ¿está conectado el mánager de un equipo? (lo mismo que mira el motor al sortear cada tramo). Se ve desde 2 min antes del partido.
const rivTxt = (i, at, now = Date.now()) => { const t = S.teams['t' + i]; if (!t || !t.owner || (at && now < at - 120000)) return ''; const on = presentTeams(now).includes(i); return `<i></i>${t.owner === S.me ? 'Tú' : esc(t.short || t.name)}: ${on ? 'conectado' : 'no conectado'}`; };
const rivChip = (i, at) => `<span class="rivp ${presentTeams(Date.now()).includes(i) ? 'on' : 'off'}" data-rivp="${i}" data-at="${at || 0}">${rivTxt(i, at)}</span>`;
setInterval(() => { const now = Date.now(); document.querySelectorAll('[data-rivp]').forEach(el => { const i = +el.dataset.rivp, h = rivTxt(i, +el.dataset.at || 0, now); el.className = 'rivp ' + (presentTeams(now).includes(i) ? 'on' : 'off'); el.hidden = !h; if (el.innerHTML !== h) el.innerHTML = h; }); }, 3000);
// el panel final se prepara al abrir el visor: hay que mirar el documento de ahora, con todos los tramos que se sortearon después
// (si no, quien entra a mitad de partido sale como «no se conectó» aunque el motor sí le contó la presencia)
const docNow = doc => { if (!doc) return doc; for (const [, , d] of liveDocs()) if (d && d.at === doc.at && d.season === doc.season && (d.md ?? d.round) === (doc.md ?? doc.round)) return d; return doc; };
// resumen de conexión en un partido ya jugado, a partir de los tramos que guardó el directo (doc.pr)
function presSummary(doc, m) {
  doc = docNow(doc);
  if (!doc || !doc.lv || !doc.pr || !doc.pre) return '';
  const k = doc.pre.findIndex(p => p.h === m.h && p.a === m.a); if (k < 0) return '';
  const out = [m.h, m.a].map(i => {
    const t = S.teams['t' + i]; if (!t || !t.owner) return '';
    const segs = Object.keys(doc.pr).map(Number).filter(g => g <= MAXSEG - 1 && (doc.pr[g] || []).includes(i)).sort((a, b) => a - b);
    const name = t.owner === S.me ? 'Tú' : esc(t.short || t.name);
    if (!segs.length) return `<span class="rivp off"><i></i>${name}: no se conectó</span>`;
    return `<span class="rivp on"><i></i>${name}: conectado desde el min ${segs[0] * E.SEG + 1} (${Math.round(segs.length / MAXSEG * 100)} % del partido)</span>`;
  }).filter(Boolean);
  return out.length ? `<p class="mv-endpres">${out.join('')}</p>` : '';
}
// semillas que faltan hasta el tramo `upto`; la presencia solo cuenta para tramos que aún no se han jugado
function moreSalts(doc, upto, now) {
  const sl = { ...(doc.sl || {}) }, pr = { ...(doc.pr || {}) }, cm = curMin(doc, now), here = presentTeams(now); let ch = false;
  for (let i = 0; i <= upto; i++) if (sl[i] == null) { sl[i] = newSalt(); pr[i] = i * E.SEG + 1 >= cm ? here : []; ch = true; }
  return ch ? { sl, pr } : null;
}
function lvOf(doc, now) {
  const sl = { ...(doc.sl || {}) };
  // si nadie estaba conectado durante el partido, los tramos sin sortear se cierran con una semilla fija al acabar
  if (now >= doc.at + E.MATCH_MS) for (let i = 0; i <= MAXSEG; i++) if (sl[i] == null) sl[i] = 'z' + i;
  return { sl, pr: doc.pr || {} };
}
function resolveDoc(doc, col) {
  if (!doc.pre || doc.fin) return doc;
  col = col || 'jor';
  const lv = doc.lv ? lvOf(doc, Date.now()) : null, lk = lv ? Object.keys(lv.sl).length + ':' + E.hash(JSON.stringify(lv.sl)) : '';
  let changed = false;
  const m = doc.pre.map((p, k) => {
    const ords = ordersFor(doc, k, col); if (!ords.length && !lv) return doc.m[k];
    const key = col + doc.season + '-' + (doc.md ?? doc.round) + '-' + k + ':' + lk + JSON.stringify(ords);
    if (!RES[key]) RES[key] = E.resultFromPre(p, ords, lv);
    changed = true; return RES[key];
  });
  if (!changed) return doc;
  const out = { ...doc, m };
  if (lv && (col !== 'jor' || (doc.at || 0) >= E.PENS_FROM)) out.pens = m.map((x, k) => E.pensNeeded(doc, k, x) ? ((doc.at || 0) >= E.PENS_FROM ? E.shootout(doc.pre[k], x, pkSeed(doc, k, lv), pkPicksOf(doc, k), pkHere(doc, k, lv)).score : E.penaltyShootout(doc.pre[k].seed + ':' + lv.sl[MAXSEG])) : null);
  return out;
}
const liveDocs = () => [...Object.entries(S.jor).map(([id, d]) => ['jornadas', id, withVivo('jornadas', id, d)]), ...Object.entries(S.cupRaw).map(([id, d]) => ['copa', id, withVivo('copa', id, d)]), ...Object.entries(S.clRaw).map(([id, d]) => ['champions', id, withVivo('champions', id, d)]), ...Object.entries(S.dup || {}).map(([id, d]) => ['duelosp', id, withVivo('duelosp', id, d)])];
let liveBusy = false;
async function liveTick() {
  if (liveBusy || !S.db || !S.canWrite) return;
  const now = Date.now(), todo = liveDocs().filter(([, , d]) => d.lv && !d.fin && now >= d.at && now < d.at + E.MATCH_MS - 2000 && moreSalts(d, segNeed(d, now), now));
  if (!todo.length) return;
  liveBusy = true;
  try {
    for (const [col, id, d] of todo) {
      const ref = S.db.doc('vivo/' + col + '_' + id), l = await ref.acquire({ holder: S.me || 'anon', ttlMs: 6000 }); if (!l.acquired) continue;
      const v = (await ref.get()).data() || {}, cur = { ...d, sl: { ...(d.sl || {}), ...(v.sl || {}) }, pr: { ...(d.pr || {}), ...(v.pr || {}) } };
      const t = Date.now(), add = moreSalts(cur, segNeed(cur, t), t); if (add) { await ref.update(add); S.vivo[col + '_' + id] = { ...(S.vivo[col + '_' + id] || {}), ...add }; }
    }
  } catch (e) { console.warn('live', e); } finally { liveBusy = false; }
}
setInterval(liveTick, 2500);
// presencia: si estás viendo en directo un partido de tu equipo, tu equipo rinde más (ver PRES_R, PRES_P2 y ORD_R en engine.js)
let presT = 0;
function myLiveMatch(now) {
  if (!D || D.myIdx < 0) return null;
  for (const [col, id, d] of liveDocs()) { if (!d.pre || (col === 'duelosp' && d.fin) || now < d.at - 120000 || now >= d.at + LIVE) continue; const k = d.pre.findIndex(p => p.h === D.myIdx || p.a === D.myIdx); if (k >= 0) return { col, id, d, k }; }
  if (!D.done && D.nextMd <= D.total) { const at = kickAt(D.nextMd); if (now >= at - 120000 && now < at + LIVE) return { col: 'jornadas', id: null, d: { at }, k: -1 }; }
  return null;
}
function presenceOn() { return !!(VW && VW.key && VW.liveMine) || !!(DU && DU.mio && !DU.rep && DU.V && !DU.fin) || (document.visibilityState === 'visible' && !!myLiveMatch(Date.now()) && S.view === 'inicio'); }
setInterval(() => {
  if (!S.db || !S.canWrite || !D || D.myIdx < 0 || !presenceOn()) return;
  const now = Date.now(); if (now - presT < 15000) return; presT = now;
  S.db.doc('presencia/t' + D.myIdx).set({ t: now, by: S.me || '' }).catch(() => {});
}, 3000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') presT = 0; });
// si hay una versión nueva publicada, recargar (salvo viendo un partido): así nadie calcula partidos con código viejo
// el baúl caduca a las 72 h: se vende solo al 80 % (lo hace el dueño al entrar)
async function baulExpire() { if (!D || !D.my || S.baulBusy) return; const old = (D.my.baul || []).filter(x => Date.now() > x.t + BAUL_MS); if (!old.length) return; S.baulBusy = true; try { const t = D.my; let led = t.ledger || []; old.forEach(x => { led = ledgerAdd({ ledger: led }, E.r1(E.pval(x.pid, D.Sx, 0) * .8), 'Baúl caducado: ' + E.player(x.pid).name); }); await saveTeam(t.id, { baul: (t.baul || []).filter(x => !old.includes(x)), ledger: led }); render(); toast('🧳 Se vendieron ' + old.length + ' jugador(es) del baúl que caducaron'); } finally { S.baulBusy = false; } }
setInterval(baulExpire, 60000); setTimeout(baulExpire, 8000);
setInterval(() => miniAuto(), 20000); setTimeout(() => miniAuto(), 9000);
document.addEventListener('toggle', e => { const d = e.target; if (!d || !d.dataset || !d.dataset.tog) return; try { localStorage.setItem(d.dataset.tog, d.open ? '1' : '0'); } catch (x) {} const c = d.querySelector('.tacd-c'); if (c) c.textContent = d.open ? 'Ocultar' : 'Cambiar'; }, true);
let verT = 0, lastAct = Date.now();
['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
// ¿se puede recargar sin molestar? (sin partido abierto, sin panel ni ventana, sin escribir, y sin tocar la pantalla en 15 s)
const updBusy = () => !!(VW || PK || DU || S.modal || document.querySelector('.tacov,.pk-ov,.palco-ov,.mvov') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)));
// ¿empieza pronto o se está jugando un partido mío? (desde 3 min antes): entonces hay que jugar con el código nuevo sí o sí
const myMatchSoon = () => { try { const now = Date.now(); if (!D || D.myIdx < 0) return false; if (myLiveMatch(now + 60000) || duList().some(d => duMio(d) && duEst(d, now) === 'ok' && d.at - now < 180000)) return true; return upcoming().some(u => u.at - now < 3 * 60000 && u.at + LIVE > now); } catch (e) { return false; } };
/* versión nueva (15 dic 2026: más insistente, para que nadie juegue con código viejo):
   - se mira cada 45 s, al volver a la app y al cambiar de pestaña;
   - si la app está tranquila (sin partido abierto ni ventanas, 15 s sin tocar) o queda poco para un partido tuyo, se recarga sola;
   - si no, sale arriba en todas las pantallas el aviso con el botón «Actualizar». Nunca se recarga en bucle (1 intento por versión cada 2 min). */
async function checkVersion(back) {
  if (!back && Date.now() - verT < 40000) return; verT = Date.now();
  try {
    const cur = (document.querySelector('script[src*="app.js"]') || {}).src || '', mv = cur.match(/v=(\d+)/); if (!mv) return;
    const html = await (await fetch('/index.html?x=' + Date.now(), { cache: 'no-store' })).text(), nv = html.match(/app\.js\?v=(\d+)/);
    if (!nv || nv[1] === mv[1]) { if (S.newVer) { S.newVer = null; render(); } return; }
    if (S.newVer !== nv[1]) { S.newVer = nv[1]; render(); }
    updMaybe(back);
  } catch (e) {}
}
function updMaybe(back) {
  const v = S.newVer; if (!v || updBusy()) return;
  let tried = null; try { tried = JSON.parse(sessionStorage.getItem('upd-try') || 'null'); } catch (e) {}
  if (tried && tried.v === v && Date.now() - tried.t < 120000) return; // ya lo intentamos hace nada: que lo pulse a mano
  if (back || myMatchSoon() || Date.now() - lastAct > 15000) appUpdate(v);
}
// recarga pidiendo la página nueva al servidor (la dirección cambia, así que no puede salir la vieja de la caché)
function appUpdate(v) { try { sessionStorage.setItem('upd', '1'); sessionStorage.setItem('upd-try', JSON.stringify({ v, t: Date.now() })); } catch (e) {} location.replace(location.pathname + '?u=' + (v || Date.now())); }
if (/[?&]u=/.test(location.search)) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(true); });
addEventListener('focus', () => checkVersion(true));
setInterval(checkVersion, 45000);
setInterval(() => updMaybe(false), 5000);
function derive() {
  const c = S.cfg;
  if (!c || !c.started) { D = null; return; }
  const n = c.n, teams = [...Array(n)].map((_, i) => S.teams['t' + i]);
  if (teams.some(t => !t)) { D = null; return; }
  const Sx = c.season, now = Date.now(), total = 2 * (n - 1);
  S.cup = Object.fromEntries(Object.entries(S.cupRaw).map(([k, d]) => [k, resolveDoc(withVivo('copa', k, d), 'cup')]));
  S.cl = Object.fromEntries(Object.entries(S.clRaw).map(([k, d]) => [k, resolveDoc(withVivo('champions', k, d), 'cl')]));
  const all = Object.entries(S.jor).filter(([, d]) => d && d.m).map(([k, d]) => resolveDoc(withVivo('jornadas', k, d), 'jor')).sort((a, b) => a.season - b.season || a.md - b.md);
  // experiencia por jugar (16 dic 2026): se suma a la del entreno. t.xp0 = la guardada en Firestore; t.xp = total.
  // Todo lo que guarda experiencia tiene que partir de t.xp0 (si no, se guardaría la de los partidos y contaría doble).
  const mxp = E.matchXp([...all, ...Object.values(S.cup), ...Object.values(S.cl)].filter(d => d && d.m && now >= d.at + LIVE));
  S.mxp = mxp;
  teams.forEach(t => { if (!('xp0' in t)) t.xp0 = t.xp || {}; const x = { ...t.xp0 }; for (const id of t.squad || []) if (mxp[id]) x[id] = (x[id] || 0) + mxp[id]; t.xp = x; });
  const cur = all.filter(d => d.season === Sx);
  const revealed = cur.filter(d => now >= d.at + LIVE), live = cur.filter(d => now >= d.at && now < d.at + LIVE);
  const played = new Set(cur.map(d => d.md));
  let nextMd = 1; while (played.has(nextMd)) nextMd++;
  const owned = new Set(); teams.forEach(t => { t.squad.forEach(id => owned.add(id)); (t.baul || []).forEach(b => owned.add(b.pid)); });
  const myIdx = S.me ? teams.findIndex(t => t.owner === S.me) : -1;
  // lesiones de Copa, Champions, Europa League y Supercopa (desde la T2): también cuentan para la liga y para las demás copas
  const inj = [];
  if (E.C2_ON(Sx, total)) for (const store of [S.cup, S.cl]) for (const id in store) { const d = store[id]; if (!d || !d.m || d.season !== Sx || !d.day || now < d.at + LIVE) continue; d.m.forEach(m => (m.ev || []).forEach(e => { if (e.t === 'les' && (e.s ? m.a : m.h) < n) inj.push({ day: d.day, p: e.p, n: e.n }); })); }
  D = { n, teams, Sx, total, all, cur, revealed, live, nextMd, inj, state: E.deriveState(cur, E.adjOf(teams), inj), stats: E.deriveState(revealed), table: E.table(n, revealed), fx: E.fixtures(n, c.seed + ':' + Sx), owned, myIdx, my: myIdx >= 0 ? teams[myIdx] : null, done: revealed.length >= total };
  const done = all.filter(d => now >= d.at + LIVE);
  D.fin = i => { const f = E.finances(i, teams[i], done, n), c = cupMoney(i) + clMoney(i) + objPrizes(i).c + c2Money(i).c + awards(i).c; return c ? { ...f, prizes: E.r1(f.prizes + c), cash: E.r1(f.cash + c) } : f; };
  D.tok = i => E.tokens(i, teams[i], done, n) + clTokens(i) + objPrizes(i).t + c2Money(i).t + awards(i).t + duelTok(i);
  D.fans = i => E.fansOf(i, teams[i], done);
  D.ctx = t => E.makeCtx(t, Sx, D.state, Math.min(D.nextMd, total));
}
const ovrOf = (id, t) => E.ovr(id, D.Sx, t?.xp?.[id] || 0);
const nf = n => Math.round(n || 0).toLocaleString('es-ES');
const ownerOf = id => D.teams.find(t => t.squad.includes(id)) || null;
function status(id) { const st = D.state[id]; if (st && st.out >= D.nextMd) return { why: st.why, n: st.out - D.nextMd + 1 }; return null; }
const cond = id => Math.round(D.state[id]?.cond ?? 100);
// forma física: chip con rayo y color (no es una barra, para no confundirla con el progreso)
const condCls = c => c < 60 ? 'r' : c < 80 ? 'a' : 'g';
const condChip = c => `<span class="cchip ${condCls(c)}" title="Forma física ${c}%">⚡${c}%</span>`;
function liveMinute(doc) { const now = Date.now(); if (S.rp && S.rp.key === doc.season + '-' + doc.md) { const el = now - S.rp.t0; if (el < 21000) return Math.min(94, Math.floor(el / 20000 * 94)); S.rp = null; } if (now >= doc.at + LIVE) return 99; return Math.max(0, E.minAt(now - doc.at) - 1); }
function scoreAt(m, min) { let h = 0, a = 0; m.ev.forEach(e => { if (e.t === 'gol' && e.m <= min) e.s ? a++ : h++; }); return [h, a]; }

/* ---------- simulación perezosa: el primero que abre tras el pitido juega la jornada ---------- */
const needFin = now => liveDocs().find(([col, , d]) => col !== 'duelosp' && d.pre && !d.fin && now > d.at + LIVE + 3000);
async function finalize() {
  const now = Date.now(), hit = needFin(now);
  if (!hit) return false;
  const [col, key] = hit, ref = S.db.doc(col + '/' + key), cc = { jornadas: 'jor', copa: 'cup', champions: 'cl' }[col];
  const l = await ref.acquire({ holder: S.me || 'anon' + Math.random(), ttlMs: 15000 }); if (!l.acquired) return true;
  const fresh = (await ref.get()).data(); if (!fresh || fresh.fin) return true;
  const vv = (await S.db.doc('vivo/' + col + '_' + key).get()).data(); if (vv) S.vivo[col + '_' + key] = vv;
  const res = resolveDoc(withVivo(col, key, { ...fresh }), cc), upd = { m: res.m, fin: true }; if ((cc !== 'jor' || (fresh.at || 0) >= E.PENS_FROM) && res.pens) upd.pens = res.pens;
  await ref.update(upd); const store = col === 'jornadas' ? S.jor : col === 'copa' ? S.cupRaw : S.clRaw; store[key] = { ...fresh, ...upd };
  return true;
}
async function tick() {
  if (S.busy || !S.db || !S.canWrite || !D) return;
  if (needFin(Date.now())) { S.busy = true; try { await finalize(); } catch (e) { console.warn('fin', e); } finally { S.busy = false; } setTimeout(tick, 300); return; }
  if (!S.busy) { S.busy = true; let did = false; try { did = (await settleAuctions()) || (C2() ? await c2Tick() : (await cupTick()) || (await clTick())) || (await ensureExpand()) || (await seasonRoll()) || (await ensureRealSquads()) || (await ensureCrests()) || (await priceIndexTick()); ensureDailyAuctions().catch(() => {}); ensureSpecialAuctions().catch(() => {}); ensureAiOffers().catch(() => {}); } catch (e) { console.warn('extra', e); } finally { S.busy = false; } if (did) { setTimeout(tick, 300); return; } }
  if (D.done) return;
  const md = D.nextMd; if (md > D.total || kickAt(md) > Date.now()) return;
  S.busy = true;
  try {
    const key = 's' + D.Sx + '-m' + md, ref = S.db.doc('jornadas/' + key);
    const l = await ref.acquire({ holder: S.me || 'anon' + Math.random(), ttlMs: 20000 });
    if (!l.acquired) return;
    const snap = await ref.get();
    if (snap.exists && snap.data().m) return;
    const prev = D.cur.filter(d => d.md < md);
    const at = kickAt(md), t = Date.now(), up = t >= at + LIVE ? MAXSEG : segNeed({ at }, t);
    const doc = E.simulateMatchday(S.cfg, D.teams, prev, D.Sx, md, at, D.all, moreSalts({ at }, up, t), D.inj);
    await ref.set(doc);
    S.jor[key] = doc; derive(); render();
  } catch (e) { console.warn('tick', e); if (e?.code === 'invalid_argument') S.canWrite = false; }
  finally { S.busy = false; }
  setTimeout(tick, 400);
}

/* ---------- copa ---------- */
/* ---------- calendario: liga cada día a la misma hora; copa (días pares) y Champions (impares) a otra hora ---------- */
const CUP_OFF = () => { if (S.cfg.cupOff != null) return S.cfg.cupOff; const h = parseInt(S.cfg.hour || '21', 10); return (h >= 15 ? -7 : 6) * 3600000; };
const dayAt = (d, off) => S.cfg.firstKick + (d - 1) * DAY + (off || 0);
const cupDay = (r, R) => { const T = D.total, step = 4 * R <= T - 3 ? 4 : 2; return Math.min(T, 4 + step * r); };
const cupAt = r => dayAt(cupDay(r, E.cupBracket(D.n, S.cfg.seed + ':' + D.Sx).rounds), CUP_OFF());
const restEnd = () => dayAt(D.total + 2);
function cupState() {
  if (!D) return null;
  const b = E.cupBracket(D.n, S.cfg.seed + ':' + D.Sx), now = Date.now(), rounds = [];
  let entrants = null;
  for (let r = 0; r < b.rounds; r++) {
    const calc = r === 0 ? b.first : []; if (r > 0) { for (let i = 0; i < entrants.length; i += 2) calc.push([entrants[i], entrants[i + 1]]); }
    const doc = S.cup['s' + D.Sx + '-r' + r] || null, at = doc ? doc.at : cupAt(r), pairs = E.cupDocPairs(calc, doc);
    const revealed = doc && now >= doc.at + LIVE, ready = pairs.every(p => p[0] !== undefined && p[1] !== undefined);
    const winners = pairs.map(([h, a]) => {
      if (h == null && a == null) return null; if (h == null) return a; if (a == null) return h;
      if (!doc) return undefined; const k = doc.pairs.findIndex(p => p[0] === h && p[1] === a); return k >= 0 && revealed ? E.cupWinner(doc, k) : undefined;
    });
    rounds.push({ r, name: E.cupRoundName(r, b.rounds), pairs, doc, at, revealed, ready, winners });
    entrants = winners;
  }
  const fin = rounds[rounds.length - 1];
  const champ = fin.revealed && fin.winners[0] != null ? fin.winners[0] : null, finalist = champ != null ? fin.pairs[0].find(t => t !== champ) : null;
  return { rounds, champ, finalist };
}
async function cupTick() {
  const cs = cupState(); if (!cs) return false;
  for (const R of cs.rounds) {
    if (R.doc) continue;
    if (!R.ready || R.at > Date.now()) return false;
    const pairs = R.pairs.filter(p => p[0] != null && p[1] != null && p[0] !== undefined && p[1] !== undefined);
    const key = 's' + D.Sx + '-r' + R.r, ref = S.db.doc('copa/' + key);
    const l = await ref.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 15000 }); if (!l.acquired) return true;
    if ((await ref.get()).data()?.m) return true;
    const t = Date.now(), lv = moreSalts({ at: R.at }, t >= R.at + LIVE ? MAXSEG : segNeed({ at: R.at }, t), t);
    const doc = { ...E.simulateCupRound(S.cfg, D.teams, pairs, D.Sx, R.r, R.at, D.state, lv), pairs };
    await ref.set(doc); S.cupRaw[key] = doc; S.cup[key] = resolveDoc(doc, 'cup'); return true;
  }
  return false;
}
function drawPanel(kind, at, inner) {
  const now = Date.now(), live = now >= at, tg = !!WEB();
  return `<section class="panel draw-pend"><div class="comph">${compLogo(kind, 56)}<div><h3>${live ? '🔴 Sorteo en directo' : '🎱 Sorteo pendiente'}</h3><small class="mute">${{ copa: 'Copa', champions: 'Champions', europa: 'Europa League', supercopa: 'Supercopa' }[kind] || 'Champions'} · temporada ${D.Sx}</small></div></div>
  <p style="margin-top:10px">${live ? 'Se está sorteando ahora mismo' : `El sorteo es el <b>${fmtKick(at)}</b>`}${tg ? ', en directo en el grupo de Telegram de la liga.' : '.'} Los cruces aparecerán aquí cuando termine.</p>${inner || ''}</section>`;
}
function cupView() {
  if (C2()) return c2View('cup');
  const cs = cupState(); if (!cs) return '';
  const now = Date.now();
  if (cupHidden()) return drawPanel('copa', CUP_DRAW_AT(), `<div class="rows" style="margin-top:10px">${cs.rounds.map(R => `<div class="prow" style="cursor:default;grid-template-columns:1fr auto"><span>${R.name}</span><small class="mute">${fmtKick(R.at)}</small></div>`).join('')}</div>`);
  return `<section class="panel"><div class="comph">${compLogo('copa', 56)}<div><h3>Copa</h3><small class="mute">Temporada ${D.Sx}</small></div></div><p class="small mute">Eliminatoria a partido único entre todos los equipos. Si hay empate, penaltis. Campeón: ${money(CUP_PRIZE(D.Sx).champ)} y finalista: ${money(CUP_PRIZE(D.Sx).final)}. No cansa ni lesiona.</p>
  ${cs.champ != null ? `<div class="champ" style="margin:12px 0">${prizeImg('copa', 110)}<div>${crest(teamByIdx(cs.champ), 48)}<h2>${esc(teamByIdx(cs.champ).name)}, campeón de copa</h2></div></div>` : ''}
  ${cs.rounds.map(R => `<div class="grp">${R.name} · ${fmtKick(R.at)}</div><div class="rows">${R.pairs.map(([h, a]) => {
    if (h === undefined || a === undefined) return `<div class="mrow" style="cursor:default"><span class="h"><span>Por decidir</span></span><span class="sc">–</span><span class="a"><span>Por decidir</span></span></div>`;
    if (h == null && a == null) return '';
    if (h == null || a == null) { const t = teamByIdx(h ?? a); if (!t) return ''; return `<div class="mrow" style="cursor:default"><span class="h"><span>${esc(t.name)}</span>${crest(t, 24)}</span><span class="sc"><small>pasa</small></span><span class="a"><span class="mute small">Pase directo</span></span></div>`; }
    const H = teamByIdx(h), A = teamByIdx(a), k = R.doc ? R.doc.pairs.findIndex(p => p[0] === h && p[1] === a) : -1;
    let sc = new Date(R.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), btn = false;
    if (R.doc && k >= 0 && now >= R.doc.at) { btn = true; const m = R.doc.m[k]; if (now < R.doc.at + LIVE) { const [x, y] = scoreAt(m, liveMinute(R.doc)); sc = `${x}-${y}<small>vivo</small>`; } else { const p = R.doc.pens[k]; sc = `${m.hg}-${m.ag}${p ? `<small>pen ${p[0]}-${p[1]}</small>` : ''}`; } }
    const inner = `<span class="h"><span>${esc(H.name)}</span>${crest(H, 24)}</span><span class="sc">${sc}</span><span class="a">${crest(A, 24)}<span>${esc(A.name)}</span></span>`;
    return btn ? `<button class="mrow" data-act="cupmatch" data-arg="${R.r}-${k}">${inner}</button>` : `<div class="mrow" style="cursor:default">${inner}</div>`;
  }).join('')}</div>`).join('')}</section>`;
}

/* ---------- subastas ---------- */
function auctionEnd(d) { const e = new Date(d); e.setHours(23, 0, 0, 0); if (e.getTime() - Date.now() < 3600000) e.setDate(e.getDate() + 1); return e.getTime(); }
async function ensureDailyAuctions() {
  if (!D || !S.canWrite || ensureDailyAuctions.done === today()) return;
  ensureDailyAuctions.done = today();
  const id0 = 'auto-' + today() + '-0'; if (S.auctions[id0]) return;
  const ref = S.db.doc('subastas/' + id0); const l = await ref.acquire({ holder: S.me || 'x', ttlMs: 10000 }); if (!l.acquired) return;
  if ((await ref.get()).data()?.pid) return;
  const r = E.rng('sub' + today() + S.cfg.seed), shuf = a => a.map(x => [r(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const used = new Set(Object.values(S.auctions).filter(a => a.status === 'open').map(a => a.pid)), out = [];
  const pool = E.freeAgents(D.owned).filter(id => !used.has(id)).map(id => ({ id, o: ovrOf(id), a: E.age(E.player(id), D.Sx) }));
  const take = (list, n, kind, f = .7) => { let k = 0; for (const x of shuf(list)) { if (k >= n) break; if (used.has(x.id)) continue; used.add(x.id); out.push({ pid: x.id, seller: null, kind, min: E.r1(mval(x.id, D.Sx, 0) * f) }); k++; } };
  const byO = [...pool].sort((a, b) => b.o - a.o);
  take(byO.slice(0, 40), 3, 'estrella');                                   // 3 cracks (desde el 10 dic 2026; antes 2)
  take(pool.filter(x => x.o >= 76 && x.o <= 84), 4, 'titular');            // 4 de nivel medio (antes 3)
  take(pool.filter(x => x.a <= 21).sort((a, b) => b.o - a.o).slice(0, 40), 3, 'joven', .6);   // 3 promesas
  take(pool.filter(x => x.a >= 31 && x.o >= 78), 1, 'veterano', .5);       // 1 veterano barato
  take(pool.filter(x => x.o < 76), 1, 'ganga', .5);                        // 1 ganga
  // 4 jugadores que vende la IA (de su fondo de armario; antes 2)
  shuf(D.teams.filter(t => !t.owner && t.squad.length > SQ_MIN && !Object.values(S.auctions).some(x => x.status === 'open' && x.seller === t.id))).slice(0, 4).forEach(t => {
    const sq = [...t.squad].sort((a, b) => ovrOf(b, t) - ovrOf(a, t)).slice(12).filter(id => !used.has(id)); if (!sq.length) return;
    const pid = shuf(sq)[0]; used.add(pid); out.push({ pid, seller: t.id, kind: 'ia', min: E.r1(mval(pid, D.Sx, t.xp?.[pid] || 0) * .8) });
  });
  const ends = auctionEnd(Date.now());
  for (let i = 0; i < out.length; i++) { const x = out[i], id = 'auto-' + today() + '-' + i; await S.db.doc('subastas/' + id).set({ id, pid: x.pid, seller: x.seller, kind: x.kind, min: x.min, ends, bids: [], status: 'open', t: Date.now() }); }
}
const topBid = a => (a.bids || []).reduce((b, x) => (!b || x.amt > b.amt ? x : b), null);
const nextBid = a => { const tb = topBid(a); return tb ? E.r1(tb.amt + Math.max(.5, tb.amt * .05)) : a.min; };
async function bid(id) {
  const a0 = S.auctions[id], t = D.my; if (!a0 || !t) return;
  if (a0.seller === t.id) return toast('No puedes pujar por tu propio jugador');
  if (topBid(a0)?.team === t.id) return toast('Ya vas ganando esta subasta');
  const amt = nextBid(a0), cost = bidCost(a0);
  if (espFull(t, a0.pid)) return toast(`Ya tienes el máximo de ${ESP_N[espOf(a0.pid)].toLowerCase()}s (${ESP_MAX[espOf(a0.pid)]})`);
  if (D.tok(D.myIdx) < cost) return toast(`Pujar cuesta ${cost} token${cost > 1 ? 's' : ''}`);
  if (!canAfford(amt)) return toast('No te llega el dinero');
  if (t.squad.length >= SQ_MAX) return toast('Tu plantilla está llena');
  const ref = S.db.doc('subastas/' + id); const l = await ref.acquire({ holder: S.me, ttlMs: 8000 }); if (!l.acquired) return toast('Otra puja entrando, prueba otra vez');
  const a = (await ref.get()).data(); if (!a || a.status !== 'open' || Date.now() > a.ends) return toast('La subasta ya ha terminado');
  if (topBid(a)?.team === t.id) return toast('Ya vas ganando esta subasta');
  const amt2 = nextBid(a); if (!canAfford(amt2)) return toast('No te llega el dinero');
  const ends = a.ends - Date.now() < 60000 ? Date.now() + 60000 : a.ends;
  await write('subastas/' + id, () => ref.set({ ...a, bids: [...(a.bids || []), { team: t.id, amt: amt2, t: Date.now() }], ends }));
  await saveTeam(t.id, { tok: tokAdd(t, -cost, 'Puja: ' + E.player(a.pid).name) });
  toast('Pujas ' + money(amt2) + ' por ' + E.player(a.pid).name);
}
/* ---------- temporada: objetivos de la directiva, vitrina, muro y ofertas de la IA ---------- */
const OBJ_PRIZE_S = Sx => Sx >= 2 ? { cash: 20, tok: 10 } : { cash: 8, tok: 5 }; // T2+: 20 M€ y 10 tokens (sí de Rifi, 10 dic 2026)
const seasonDocs = Sx => D.all.filter(d => d.season === Sx);
// equipos y jornadas de cada temporada: la actual con cfg.n; las pasadas, con lo que se jugó (T1: 8 equipos, 14 jornadas)
const nOfS = Sx => Sx === D.Sx ? D.n : E.nOfDocs(seasonDocs(Sx), D.n), totOf = Sx => 2 * (nOfS(Sx) - 1);
const seasonsPlayed = () => [...new Set(D.all.map(d => d.season))].sort((a, b) => a - b);
// nivel de cada equipo al empezar la temporada (alineaciones de la primera jornada): fija el objetivo
function expectedRanks(Sx) {
  const key = 'er' + Sx; if (D[key]) return D[key];
  const d1 = seasonDocs(Sx).find(d => d.md === 1), str = new Array(nOfS(Sx)).fill(0);
  if (d1 && d1.pre) d1.pre.forEach(p => p.side.forEach((sd, s) => { const ids = sd.xi.filter(Boolean); str[[p.h, p.a][s]] = ids.reduce((a, id) => a + (sd.p[id] ? sd.p[id][0] : 75), 0) / Math.max(1, ids.length); }));
  else D.teams.forEach((t, i) => { str[i] = teamAvg(t); });
  const rank = []; str.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).forEach((o, k) => { rank[o.i] = k + 1; });
  return (D[key] = rank);
}
function objective(i, Sx) {
  const nS = nOfS(Sx); if (i >= nS) return { exp: null, target: null, txt: '', pos: null, done: true, met: false, onTrack: false }; // equipo que no existía esa temporada
  const exp = expectedRanks(Sx)[i], target = Math.min(nS, exp + (exp <= 2 ? 1 : 2));
  const docs = seasonDocs(Sx).filter(d => Date.now() >= d.at + LIVE), done = docs.length >= totOf(Sx);
  const pos = docs.length ? E.table(nS, docs).findIndex(r => r.t === i) + 1 : null;
  return { exp, target, txt: target === 1 ? 'Ganar la liga' : `Terminar entre los ${target} primeros`, pos, done, met: done && pos <= target, onTrack: pos != null && pos <= target };
}
// segundo objetivo desde la T2: copas. Puesto esperado 1-2: ganar un título; 3-6: llegar a semis de alguna; resto: llegar a cuartos de la Copa (o a semis de la Europa League)
const OBJC_PRIZE = { cash: 15, tok: 5 };
function objectiveC(i, Sx) {
  const st = c2For(Sx); if (!st || i >= nOfS(Sx)) return null;
  const exp = expectedRanks(Sx)[i], tier = exp <= 2 ? 'tit' : exp <= 6 ? 'sf' : 'qf';
  const inR = (comp, rid) => { const R = st[comp].rounds.find(Q => Q.rid === rid); return !!(R && R.ready && R.pairs.some(p => p.includes(i))); };
  const titles = ['cup', 'cl', 'el'].filter(c => st[c].champ === i).length;
  const met = tier === 'tit' ? titles > 0 : tier === 'sf' ? (inR('cup', 'r4') || inR('cl', 'r8') || inR('el', 'e6')) : (inR('cup', 'r2') || inR('cl', 'r6') || inR('el', 'e6'));
  const done = met || ['cup', 'cl', 'el'].every(c => st[c].champ != null);
  return { tier, txt: tier === 'tit' ? 'Ganar un título (Copa, Champions o Europa League)' : tier === 'sf' ? 'Llegar a semifinales de alguna competición' : 'Llegar a cuartos de la Copa o de la Champions, o a semis de la Europa League', met, done };
}
function objPrizes(i) {
  if (!D.teams[i] || !D.teams[i].owner) return { c: 0, t: 0 };
  const key = 'op' + i; if (D[key]) return D[key];
  let c = 0, t = 0; for (const Sx of seasonsPlayed()) { if (objective(i, Sx).met) { c += OBJ_PRIZE_S(Sx).cash; t += OBJ_PRIZE_S(Sx).tok; } const oc = Sx >= 2 && objectiveC(i, Sx); if (oc && oc.met) { c += OBJC_PRIZE.cash; t += OBJC_PRIZE.tok; } }
  return (D[key] = { c, t });
}
/* vitrina: títulos, premios individuales, medallas de la directiva y derbis ganados */
const TROPHY = { liga: ['Liga', 'liga'], copa: ['Copa', 'copa'], champions: ['Champions', 'champions'], europa: ['Europa League', 'europa'], supercopa: ['Supercopa', 'supercopa'], bota: ['Bota de oro', 'bota'], balon: ['Balón de oro', 'balon'], medalla: ['Objetivo cumplido', 'medalla'], derbi: ['Derbis ganados', 'derbi'] };
function trophies(i) {
  const key = 'tr' + i; if (D[key]) return D[key];
  const out = [], now = Date.now();
  for (const Sx of seasonsPlayed()) {
    const docs = seasonDocs(Sx).filter(d => now >= d.at + LIVE), full = docs.length >= totOf(Sx);
    if (full && E.table(nOfS(Sx), docs)[0].t === i) out.push({ k: 'liga', Sx });
    const st2 = E.C2_ON(Sx, totOf(Sx)) ? c2For(Sx) : null;
    if (st2) { if (i < nOfS(Sx)) for (const [comp, k] of [['cup', 'copa'], ['cl', 'champions'], ['el', 'europa'], ['sc', 'supercopa']]) if (st2[comp].champ === i) out.push({ k, Sx }); }
    else {
      const R = E.cupBracket(nOfS(Sx), S.cfg.seed + ':' + Sx).rounds, cf = S.cup['s' + Sx + '-r' + (R - 1)];
      if (cf && now >= cf.at + LIVE && E.cupWinner(cf, 0) === i) out.push({ k: 'copa', Sx });
      const clf = S.cl['s' + Sx + '-r4']; if (i < nOfS(Sx) && clf && now >= clf.at + LIVE && E.cupWinner(clf, 0) === i) out.push({ k: 'champions', Sx });
    }
    if (full) {
      const g = {}, apps = {}, rs = {}, teamOf = {}, asis = {}, T2 = Sx >= 2;
      for (const d of docs) for (const m of d.m) {
        for (const e of m.ev) if (e.t === 'gol') { g[e.p] = (g[e.p] || 0) + 1; teamOf[e.p] = e.s ? m.a : m.h; if (e.a) asis[e.a] = (asis[e.a] || 0) + 1; }
        for (const s of [0, 1]) for (const pid in m.min[s]) if (m.min[s][pid] > 0) { apps[pid] = (apps[pid] || 0) + 1; rs[pid] = (rs[pid] || 0) + (m.rat[pid] || 6); if (teamOf[pid] == null) teamOf[pid] = s ? m.a : m.h; }
      }
      const top = Object.entries(g).sort((a, b) => b[1] - a[1] || (T2 ? (asis[b[0]] || 0) - (asis[a[0]] || 0) || (apps[a[0]] || 0) - (apps[b[0]] || 0) : 0))[0];
      if (top && teamOf[top[0]] === i) out.push({ k: 'bota', Sx, p: top[0], n: top[1] });
      const best = Object.keys(apps).filter(p => apps[p] >= totOf(Sx) / 2 && !(T2 && NO_GK && isGK(p))).map(p => [p, rs[p] / apps[p]]).sort((a, b) => b[1] - a[1])[0];
      if (best && teamOf[best[0]] === i) out.push({ k: 'balon', Sx, p: best[0], n: best[1] });
    }
    if (D.teams[i].owner && objective(i, Sx).met) out.push({ k: 'medalla', Sx });
    for (const d of docs) for (const m of d.m) if (m.derby && ((m.h === i && m.hg > m.ag) || (m.a === i && m.ag > m.hg))) out.push({ k: 'derbi', Sx });
  }
  return (D[key] = out);
}
const prizeImg = (k, sz) => `<img class="prz" src="img/premios/${TROPHY[k][1]}.webp" alt="" width="${sz}" height="${sz}" loading="lazy">`;
const compLogo = (k, sz) => `<img class="clogo" src="img/comp/${k}.webp" alt="" width="${sz}" height="${sz}">`;
function vitrinaHTML(i) {
  const tr = trophies(i), by = {}; tr.forEach(x => { (by[x.k] = by[x.k] || []).push(x); });
  return `<section class="panel"><h3>${hI('vitrina')}Vitrina</h3><div class="vit">${Object.keys(TROPHY).map(k => { const l = by[k] || []; const extra = l.length && (k === 'bota' || k === 'balon') ? l.map(x => `T${x.Sx}: ${esc(surname(E.player(x.p).name))}`).join(' · ') : l.length ? [...new Set(l.map(x => 'T' + x.Sx))].join(' · ') : 'Todavía no'; return `<div class="vt ${l.length ? 'won' : ''}">${prizeImg(k, 96)}<b>${l.length > 1 ? '×' + l.length + ' ' : ''}${TROPHY[k][0]}</b><small>${extra}</small></div>`; }).join('')}</div></section>`;
}
function objectiveHTML() {
  if (!D.my) return '';
  const o = objective(D.myIdx, D.Sx);
  const st = o.done ? (o.met ? `<b class="pos-amt">¡Cumplido!</b> +${money(OBJ_PRIZE_S(D.Sx).cash)} y +${OBJ_PRIZE_S(D.Sx).tok} tokens` : '<b class="neg-amt">No cumplido</b>. La directiva espera más la próxima temporada.') : o.pos ? `Vas ${o.pos}º · ${o.onTrack ? '<b class="pos-amt">dentro del objetivo</b>' : '<b class="neg-amt">fuera del objetivo</b>'}` : 'Empieza la temporada.';
  const oc = D.Sx >= 2 ? objectiveC(D.myIdx, D.Sx) : null;
  const c2l = oc ? `<p class="objt" style="margin-top:10px">${oc.txt}</p><p class="small mute">${oc.met ? `<b class="pos-amt">¡Cumplido!</b> +${money(OBJC_PRIZE.cash)} y +${OBJC_PRIZE.tok} tokens` : oc.done ? '<b class="neg-amt">No cumplido</b>' : `Premio: ${money(OBJC_PRIZE.cash)} y ${OBJC_PRIZE.tok} ${IC.gem}`}</p>` : '';
  return `<section class="panel obj">${prizeImg('medalla', 64)}<div><h3>${hI('diana')}Objetivos de la directiva</h3><p class="objt">${o.txt}</p><p class="small mute">${st}${o.done ? '' : ` · Premio: ${money(OBJ_PRIZE_S(D.Sx).cash)} y ${OBJ_PRIZE_S(D.Sx).tok} ${IC.gem}`}</p>${c2l}</div></section>`;
}
/* prensa de la liga: noticias que publica el bot (imágenes de los medios ficticios y crónicas en texto) */
const agoTxt = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' d'; };
function prensaHTML() {
  const list = Object.entries(S.noticias || {}).map(([id, x]) => ({ id, ...x })).filter(x => x.t).sort((a, b) => b.t - a.t).slice(0, 40);
  if (!list.length && !WEB()) return '';
  const item = x => x.img
    ? `<button class="prensa-it" data-act="noticia" data-arg="${esc(x.id)}"><img src="${esc(x.img)}" alt="${esc(x.caption || 'Noticia')}" loading="lazy"><span><b>${esc(x.caption || '')}</b><small class="mute">${agoTxt(x.t)}</small></span></button>`
    : `<button class="prensa-it txt" data-act="noticia" data-arg="${esc(x.id)}"><span><b>${esc(x.caption || 'Crónica')}</b><small class="mute">${agoTxt(x.t)}</small><p>${esc(String(x.text || '').slice(0, 220))}${String(x.text || '').length > 220 ? '…' : ''}</p></span></button>`;
  return `<section class="panel"><div class="ph"><h3>${hI('periodico')}Prensa de la liga</h3><small class="mute">${list.length ? list.length + ' noticias' : ''}</small></div>
  ${list.length ? `<div class="prensa" tabindex="0" aria-label="Noticias recientes">${list.map(item).join('')}</div>` : '<p class="mute small">Aquí saldrán las portadas, rumores y crónicas de la liga. Las publica el bot cuando la liga está vinculada a vuestro grupo de Telegram (Club → Avisos por Telegram).</p>'}</section>`;
}
/* muro de la liga: mensajes cortos entre los amigos */
function muroHTML(limit) {
  const msgs = Object.values(S.muro || {}).sort((a, b) => b.t - a.t).slice(0, limit);
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' d'; };
  return `<section class="panel"><div class="ph"><h3>${hI('megafono')}Muro de la liga</h3>${limit < 50 ? '<button class="btn sm ghost" data-act="go" data-arg="liga:muro">Ver todo</button>' : ''}</div>
  ${S.canWrite && D.my ? `<div class="muro-f"><input type="text" id="muro-txt" maxlength="180" placeholder="Pica a tus amigos…" aria-label="Mensaje"><button class="btn sm y" data-act="muro">Enviar</button></div>` : ''}
  <ul class="muro">${msgs.map(x => { const t = S.teams[x.team]; return `<li>${t ? crest(t, 30) : ''}<div><b>${esc(t ? t.name : 'Míster')}</b> <small class="mute">${ago(x.t)}</small><p>${esc(x.txt)}</p></div></li>`; }).join('') || '<li class="mute small">Nadie ha escrito todavía. Rompe el hielo.</li>'}</ul></section>`;
}
/* ofertas de la IA por tus jugadores: hasta 2 al día por equipo (una por tus 8 mejores y otra por el resto), caducan en 24 h.
   Desde el 10 dic 2026 (sí de Rifi): 80 % cada una y entre 1,0 y 1,4 veces su valor (antes 1 al día, 55 % y 1,15-1,5). */
async function ensureAiOffers() {
  if (!D || !S.canWrite) return;
  const day = today(); S.aiOffDone = S.aiOffDone || {};
  for (const t of D.teams) {
    if (!t.owner) continue;
    for (const slot of ['', '-b']) {
      const id = 'ai-' + day + '-' + t.id + slot; if (S.offers[id] || S.aiOffDone[id]) continue;
      S.aiOffDone[id] = 1;
      const r = E.rng(id); if (r() > .8) continue;
      const buyers = D.teams.filter(x => !x.owner && x.squad.length < SQ_MAX).map(x => ({ x, cash: D.fin(x.idx).cash })).sort((a, b) => b.cash - a.cash).slice(0, 3); if (!buyers.length) continue;
      const { x: buyer, cash } = buyers[Math.floor(r() * buyers.length)], mult = 1 + r() * .4;
      const pend = new Set(Object.values(S.offers).filter(o => o.status === 'pend').map(o => o.pid));
      const all = t.squad.filter(pid => !espOf(pid) && !pend.has(pid)).map(pid => ({ pid, o: ovrOf(pid, t), price: E.r1(mval(pid, D.Sx, t.xp?.[pid] || 0) * mult) })).sort((a, b) => b.o - a.o);
      const cand = (slot ? all.slice(8) : all.slice(0, 8)).filter(c => c.price <= cash * .8);
      if (!cand.length) continue;
      const { pid, price } = slot ? cand[Math.floor(r() * cand.length)] : cand[0];
      await S.db.doc('ofertas/' + id).set({ id, from: buyer.id, to: t.id, pid, price, status: 'pend', t: Date.now(), ai: true, exp: Date.now() + DAY });
    }
  }
}

/* ---------- Champions: los mejores de la liga contra clubes europeos de la IA ---------- */
const CL_ON = () => !!(D && D.total >= 9);
const clAt = r => dayAt(3 + 2 * r, CUP_OFF());
const leagueKicks = () => [...Array(D.total)].map((_, i) => kickAt(i + 1));
const CL_DRAW_AT = () => E.drawTime(clAt(0), leagueKicks());
const CUP_DRAW_AT = () => E.drawTime(cupAt(0), leagueKicks());
const clDrawDoc = () => S.sorteos && S.sorteos['s' + D.Sx + '-cl'];
// los cruces se ven en el juego cuando acaba el sorteo en directo (o si ya hay partido jugado)
const cupHidden = () => !S.cup['s' + D.Sx + '-r0'] && Date.now() < CUP_DRAW_AT() + E.DRAW_SHOW;
const clHidden = () => !S.cl['s' + D.Sx + '-r0'] && Date.now() < CL_DRAW_AT() + E.DRAW_SHOW;
const CL_PRIZE = { win: 1, final: 8, champ: 20 }, CL_TOK = { win: 1, champ: 10 };
const teamAvg = t => t.squad.reduce((a, id) => a + ovrOf(id, t), 0) / Math.max(1, t.squad.length);
function clSetup() {
  if (!CL_ON()) return null;
  if (D._cls) return D._cls;
  const r0 = S.cl['s' + D.Sx + '-r0'], sd = clDrawDoc();
  let qual = (r0 && r0.qual) || (sd && sd.qual), lvl = (r0 && r0.lvl) || (sd && sd.lvl), groups = (r0 && r0.groups) || (sd && sd.groups);
  const q = Math.min(4, Math.floor(D.n / 2));
  if (!qual) {
    // temporada 2+: los primeros de la anterior; temporada 1: equipos de amigos y, si faltan, los más fuertes de la IA
    const prev = D.all.filter(d => d.season === D.Sx - 1);
    if (D.Sx > 1 && prev.length) qual = E.table(nOfS(D.Sx - 1), prev).slice(0, q).map(r => r.t);
    else qual = D.teams.map((t, i) => ({ i, h: t.owner ? 1 : 0, a: teamAvg(t) })).sort((x, y) => y.h - x.h || y.a - x.a).slice(0, q).map(x => x.i);
    lvl = Math.round(qual.reduce((a, i) => a + teamAvg(D.teams[i]), 0) / qual.length);
  }
  const eu = E.euroClubs(S.cfg.seed, D.Sx, 8 - qual.length, lvl);
  eu.forEach((t, k) => { t.idx = D.n + k; });
  if (!groups) groups = E.clDraw(S.cfg.seed, D.Sx, qual, eu.map(t => t.idx)).groups;
  return (D._cls = { qual, lvl, eu, groups, all: [...D.teams, ...eu], provisional: !r0 && !sd, drawn: !!(r0 || sd), hidden: clHidden(), drawAt: CL_DRAW_AT() });
}
function clState() {
  const st = clSetup(); if (!st) return null;
  if (D._clst) return D._clst;
  const now = Date.now(), rounds = [];
  for (let r = 0; r < 3; r++) {
    const pairs = st.groups.flatMap(g => E.CL_RR[r].map(([a, b]) => [g[a], g[b]])), doc = S.cl['s' + D.Sx + '-r' + r] || null, at = doc ? doc.at : clAt(r);
    rounds.push({ r, name: 'Grupos · jornada ' + (r + 1), pairs, doc, at, revealed: !!doc && now >= doc.at + LIVE, ready: true });
  }
  const gDocs = rounds.filter(R => R.revealed).map(R => R.doc);
  const tables = st.groups.map(g => E.groupTable(g, gDocs));
  const groupsDone = rounds.every(R => R.revealed);
  // semifinales cruzadas: 1.º A contra 2.º B y 1.º B contra 2.º A; luego la final
  const sdoc = S.cl['s' + D.Sx + '-r3'] || null;
  const spairs = groupsDone ? [[tables[0][0].t, tables[1][1].t], [tables[1][0].t, tables[0][1].t]] : [[undefined, undefined], [undefined, undefined]];
  const SF = { r: 3, name: 'Semifinales', pairs: sdoc ? sdoc.pairs : spairs, doc: sdoc, at: sdoc ? sdoc.at : clAt(3), revealed: !!sdoc && now >= sdoc.at + LIVE, ready: groupsDone, ph: [['1.º grupo A', '2.º grupo B'], ['1.º grupo B', '2.º grupo A']] };
  rounds.push(SF);
  const fdoc = S.cl['s' + D.Sx + '-r4'] || null;
  const fpairs = SF.revealed ? [[E.cupWinner(SF.doc, 0), E.cupWinner(SF.doc, 1)]] : [[undefined, undefined]];
  const F = { r: 4, name: 'Final', pairs: fdoc ? fdoc.pairs : fpairs, doc: fdoc, at: fdoc ? fdoc.at : clAt(4), revealed: !!fdoc && now >= fdoc.at + LIVE, ready: SF.revealed, ph: [['Ganador semi 1', 'Ganador semi 2']] };
  rounds.push(F);
  let champ = null, finalist = null;
  if (F.revealed) { champ = E.cupWinner(F.doc, 0); finalist = F.pairs[0].find(t => t !== champ); }
  return (D._clst = { ...st, rounds, tables, champ, finalist });
}
// premios de Copa y Champions de TODAS las temporadas (antes solo contaba la actual y al cambiar de temporada se perdían)
const CUP_PRIZE = Sx => Sx >= 2 ? { champ: 25, final: 10 } : { champ: 12, final: 5 }; // desde la T2 (sí de Rifi, 9 dic 2026)
const finDone = doc => !!doc && doc.m && doc.m[0] && Date.now() >= doc.at + LIVE;
const finSides = doc => { const champ = E.cupWinner(doc, 0), m = doc.m[0]; return { champ, finalist: m.h === champ ? m.a : m.h }; };
function cupMoney(i) {
  let v = 0;
  for (let Sx = 1; Sx <= D.Sx; Sx++) {
    if (E.C2_ON(Sx, totOf(Sx))) continue; // desde la T2: c2Money
    const R = E.cupBracket(nOfS(Sx), S.cfg.seed + ':' + Sx).rounds, f = S.cup['s' + Sx + '-r' + (R - 1)]; if (!finDone(f)) continue;
    const r = finSides(f), P = CUP_PRIZE(Sx); if (r.champ === i) v += P.champ; else if (r.finalist === i) v += P.final;
  }
  return v;
}
// ojo: en cada temporada los clubes europeos llevan idx = n + k; con el n de esa temporada (T1: 8) no se confunden con los equipos nuevos t8-t13
function clSeasons(i, f) { let v = 0; for (let Sx = 1; Sx <= D.Sx; Sx++) { if (i >= nOfS(Sx) || E.C2_ON(Sx, totOf(Sx))) continue; for (let r = 0; r < 5; r++) { const doc = S.cl['s' + Sx + '-r' + r]; if (doc && doc.m && Date.now() >= doc.at + LIVE) v += f(doc, r, Sx); } } return v; }
function clMoney(i) {
  return clSeasons(i, (doc, r) => {
    let v = 0; doc.m.forEach(m => { if ((m.h === i && m.hg > m.ag) || (m.a === i && m.ag > m.hg)) v += CL_PRIZE.win; });
    if (r === 4) { const x = finSides(doc); if (x.champ === i) v += CL_PRIZE.champ; else if (x.finalist === i) v += CL_PRIZE.final; }
    return v;
  });
}
function clTokens(i) {
  return clSeasons(i, (doc, r) => {
    let v = 0; doc.m.forEach((m, k) => { const p = r >= 3 && doc.pens && doc.pens[k]; if ((m.h === i && (m.hg > m.ag || (p && p[0] > p[1]))) || (m.a === i && (m.ag > m.hg || (p && p[1] > p[0])))) v += CL_TOK.win; });
    if (r === 4 && finSides(doc).champ === i) v += CL_TOK.champ;
    return v;
  });
}
async function clTick() {
  const cs = clState(); if (!cs) return false;
  if (!cs.drawn && Date.now() >= cs.drawAt + 2 * 60000) {
    const ref = S.db.doc('sorteos/s' + D.Sx + '-cl');
    if (!(await ref.get()).data()) { await ref.set({ qual: cs.qual, lvl: cs.lvl, groups: cs.groups, at: cs.drawAt, by: 'app' }); S.sorteos = { ...(S.sorteos || {}), ['s' + D.Sx + '-cl']: { qual: cs.qual, lvl: cs.lvl, groups: cs.groups } }; D._cls = D._clst = null; return true; }
  }
  for (const R of cs.rounds) {
    if (R.doc) continue;
    if (!R.ready || R.at > Date.now() || R.pairs.some(p => p[0] === undefined)) return false;
    const key = 's' + D.Sx + '-r' + R.r, ref = S.db.doc('champions/' + key);
    const l = await ref.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 15000 }); if (!l.acquired) return true;
    if ((await ref.get()).data()?.m) return true;
    const t = Date.now(), lv = moreSalts({ at: R.at }, t >= R.at + LIVE ? MAXSEG : segNeed({ at: R.at }, t), t);
    const doc = { ...E.simulateCupRound(S.cfg, cs.all, R.pairs, D.Sx, 'cl' + R.r, R.at, D.state, lv), pairs: R.pairs, groups: cs.groups, qual: cs.qual, lvl: cs.lvl };
    await ref.set(doc); S.clRaw[key] = doc; S.cl[key] = resolveDoc(doc, 'cl'); D._cls = D._clst = null; return true;
  }
  return false;
}
function clMatchRow(R, h, a, k) {
  const H = teamByIdx(h), A = teamByIdx(a), now = Date.now();
  let sc = new Date(R.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), btn = false;
  if (R.doc && k >= 0 && now >= R.doc.at) { btn = true; const m = R.doc.m[k]; if (now < R.doc.at + LIVE) { const [x, y] = scoreAt(m, liveMinute(R.doc)); sc = `${x}-${y}<small>vivo</small>`; } else { const p = R.doc.pens && E.pensOf(R.doc, k); sc = `${m.hg}-${m.ag}${p ? `<small>pen ${p[0]}-${p[1]}</small>` : ''}`; } }
  const mine = D.my && (h === D.myIdx || a === D.myIdx);
  const inner = `<span class="h"><span>${esc(H.name)}</span>${crest(H, 24)}</span><span class="sc ${R.doc && now >= R.doc.at && now < R.doc.at + LIVE ? 'lv' : ''}">${sc}</span><span class="a">${crest(A, 24)}<span>${esc(A.name)}</span></span>`;
  return btn ? `<button class="mrow ${mine ? 'mine' : ''}" data-act="clmatch" data-arg="${R.r}-${k}">${inner}</button>` : `<div class="mrow ${mine ? 'mine' : ''}" style="cursor:default">${inner}</div>`;
}
function clView() {
  if (C2()) return c2View('cl');
  if (!CL_ON()) return `<section class="panel"><h3>Champions</h3><p class="mute">Con tan pocos equipos la temporada es demasiado corta para la Champions. Se juega en ligas de 6 equipos o más.</p></section>`;
  const cs = clState(), ours = new Set(cs.qual);
  if (clHidden()) {
    const pot = (ids, t) => `<div class="grp">${t}</div><div class="rows">${ids.map(i => { const x = teamByIdx(i); return `<div class="prow" style="cursor:default;grid-template-columns:auto 1fr">${crest(x, 24)}<span>${esc(x.name)}${D.my && i === D.myIdx ? ' <small class="mute">(tú)</small>' : ''}</span></div>`; }).join('')}</div>`;
    return drawPanel('champions', cs.drawAt, `<p class="small mute" style="margin-top:6px">Dos grupos de 4. Los dos primeros de cada grupo pasan a semifinales (1.º contra el 2.º del otro grupo) y los ganadores juegan la final.${cs.provisional ? ' Los clasificados de tu liga se cierran en el sorteo.' : ''}</p>${pot(cs.qual, 'Bombo 1 · tu liga')}${pot(cs.eu.map(t => t.idx), 'Bombo 2 · Europa')}`);
  }
  const tableHTML = (g, rows, gi) => `<section class="panel"><h3>Grupo ${'AB'[gi]}</h3><div class="scroll"><table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead><tbody>${rows.map((r, i) => { const t = teamByIdx(r.t); return `<tr class="${D.my && r.t === D.myIdx ? 'me' : ''}"><td>${i + 1}</td><td><span class="tn">${crest(t, 22)}<span>${esc(t.name)}</span>${ours.has(r.t) ? '' : `<span class="tag ia">${esc(t.short)}</span>`}</span></td><td>${r.pj}</td><td>${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</td><td>${r.pts}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  const qualTxt = cs.provisional ? 'Clasificados provisionales: se cierran al empezar la primera jornada.' : '';
  let html = `<section class="panel"><div class="comph">${compLogo('champions', 56)}<div><h3>Champions</h3><small class="mute">Temporada ${D.Sx}</small></div></div><ul class="facts"><li>${cs.qual.length} de tu liga + ${cs.eu.length} europeos</li><li>Ganar: +${money(CL_PRIZE.win)} y +${CL_TOK.win} ${IC.gem}</li><li>Campeón: ${money(CL_PRIZE.champ)} y +${CL_TOK.champ} ${IC.gem}</li><li>Finalista: ${money(CL_PRIZE.final)}</li></ul>${qualTxt ? `<p class="small mute">${qualTxt}</p>` : ''}
  ${cs.champ != null ? `<div class="champ" style="margin-top:12px">${prizeImg('champions', 110)}<div>${crest(teamByIdx(cs.champ), 48)}<h2>${esc(teamByIdx(cs.champ).name)}, campeón de la Champions</h2></div></div>` : ''}</section>`;
  html += `<div class="grid">${cs.groups.map((g, gi) => tableHTML(g, cs.tables[gi], gi)).join('')}</div>`;
  html += `<section class="panel">${cs.rounds.map(R => `<div class="grp">${R.name} · ${fmtKick(R.at)}</div><div class="rows">${R.pairs.map(([h, a], k) => h === undefined ? `<div class="mrow" style="cursor:default"><span class="h"><span>${(R.ph && R.ph[k] || ['Por decidir'])[0]}</span></span><span class="sc">–</span><span class="a"><span>${(R.ph && R.ph[k] || ['', 'Por decidir'])[1]}</span></span></div>` : clMatchRow(R, h, a, R.doc ? R.doc.pairs.findIndex(p => p[0] === h && p[1] === a) : -1)).join('')}</div>`).join('')}</section>`;
  return html;
}
/* ---------- desde la T2: Copa, Champions, Europa League y Supercopa a ida y vuelta (planificador E.comp2 del motor) ----------
   Sí de Rifi (10 dic 2026). La T1 sigue con cupState/clState. El bot usa el mismo planificador. */
const C2 = () => !!(D && E.C2_ON(D.Sx, D.total));
const C2_LOGO = { cup: 'copa', cl: 'champions', el: 'europa', sc: 'supercopa' };
const C2_DRAW = { cup: 'copa', cl: 'cl', el: 'el' };
function c2For(Sx) {
  if (!D) return null;
  const key = '_c2_' + Sx, now = Date.now(); if (D[key] && now - D[key].t < 2500) return D[key].v;
  const n = nOfS(Sx), T = totOf(Sx); if (!E.C2_ON(Sx, T)) return null;
  const prev = D.all.filter(d => d.season === Sx - 1), prevRank = prev.length ? E.table(nOfS(Sx - 1), prev).map(r => r.t) : [];
  const v = E.comp2({ cfg: S.cfg, S: Sx, n, T, teams: D.teams.slice(0, n), prevRank, docs: { copa: S.cup, champions: S.cl }, sorteos: S.sorteos || {}, rev: d => !!(d && d.m && d.m[0] && Date.now() >= d.at + LIVE), dayAt: d => dayAt(d, CUP_OFF()), kicks: leagueKicks() });
  D[key] = { t: now, v }; return v;
}
const c2 = () => (C2() ? c2For(D.Sx) : null);
const c2Reset = () => { if (D) for (const k in D) if (k.startsWith('_c2_')) D[k] = null; };
// los cruces y grupos se ven cuando acaba el sorteo en directo (o si ya hay algún partido jugado)
const c2Hidden = comp => { const st = c2(); if (!st || comp === 'sc') return false; const X = st[comp]; return !X.rounds[0].doc && Date.now() < X.drawAt + E.DRAW_SHOW; };
// estado para un partido de copa: lesionados (de cualquier competición) fuera; sancionados solo por una roja en su último partido de ESTA competición
function c2State(st, R) {
  const out = {}; for (const id in D.state) { const x = D.state[id]; out[id] = { cond: x.cond, out: x.why === 'Lesión' && x.out >= R.day ? 1e9 : 0 }; }
  const rs = st[R.comp].rounds.filter(Q => Q.doc && Q.doc.m && Q.at < R.at).sort((a, b) => a.at - b.at), last = {}, red = {};
  rs.forEach((Q, qi) => Q.doc.m.forEach(m => { last[m.h] = qi; last[m.a] = qi; (m.ev || []).forEach(e => { if (e.t === 'roja') red[e.p] = { qi, t: e.s ? m.a : m.h }; }); }));
  for (const p in red) if (last[red[p].t] === red[p].qi) out[p] = { cond: (out[p] || {}).cond ?? 100, out: 1e9 };
  return out;
}
async function c2Tick() {
  const st = c2(); if (!st || !S.canWrite) return false; const now = Date.now();
  // sorteos: los guarda el bot al empezar el sorteo en directo; si no, la web 2 minutos después de su hora
  for (const [comp, data] of [['cl', () => ({ qual: st.cl.qual, lvl: st.cl.lvl, groups: st.cl.groups })], ['el', () => ({ qual: st.el.qual, lvl: st.el.lvl, groups: st.el.groups })], ['cup', () => ({ byes: st.cup.byes, first: st.cup.first })]]) {
    const id = 's' + D.Sx + '-' + C2_DRAW[comp]; if ((S.sorteos || {})[id] || now < st[comp].drawAt + 2 * 60000) continue;
    const ref = S.db.doc('sorteos/' + id), l = await ref.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 10000 }); if (!l.acquired) return true;
    const ex = (await ref.get()).data(); if (ex) { S.sorteos = { ...(S.sorteos || {}), [id]: ex }; c2Reset(); continue; }
    const d = { ...data(), at: st[comp].drawAt, by: 'app' }; await ref.set(d); S.sorteos = { ...(S.sorteos || {}), [id]: d }; c2Reset(); return true;
  }
  for (const R of st.rounds) {
    if (R.doc || !R.ready || R.at > now) continue;
    if (C2_DRAW[R.comp] && !(S.sorteos || {})['s' + D.Sx + '-' + C2_DRAW[R.comp]]) continue; // primero el sorteo
    const ref = S.db.doc(R.col + '/' + R.id), l = await ref.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 15000 }); if (!l.acquired) return true;
    if ((await ref.get()).data()?.m) return true;
    const t = Date.now(), lv = moreSalts({ at: R.at }, t >= R.at + LIVE ? MAXSEG : segNeed({ at: R.at }, t), t);
    const doc = { ...E.simulateCupRound(S.cfg, st.all, R.pairs, D.Sx, R.comp + R.rid, R.at, c2State(st, R), lv, { leg: R.leg || 0, agg: R.leg === 2 ? R.agg : null }), pairs: R.pairs, comp: R.comp, rid: R.rid, day: R.day };
    await ref.set(doc);
    if (R.col === 'copa') { S.cupRaw[R.id] = doc; S.cup[R.id] = resolveDoc(doc, 'cup'); } else { S.clRaw[R.id] = doc; S.cl[R.id] = resolveDoc(doc, 'cl'); }
    c2Reset(); return true;
  }
  return false;
}
/* dinero de las copas (desde la T2): por jugar, por ganar el partido, la taquilla si juegas en casa, y premios por ronda */
const C2_MONEY = { cup: { p: .75, w: 2 }, cl: { p: 1.5, w: 3 }, el: { p: 1, w: 2 }, sc: { p: 1.5, w: 3 } };
const C2_PRIZE = { cup: { qf: 3, sf: 5, final: 10, champ: 25 }, cl: { qf: 5, sf: 8, final: 15, champ: 40 }, el: { sf: 4, final: 8, champ: 20 }, sc: { champ: 10 } };
const C2_TOK = { cup: { w: 0, champ: 0 }, cl: { w: 1, champ: 10 }, el: { w: 1, champ: 5 }, sc: { w: 0, champ: 10 } };
// ganador de ESE partido (goles; si hubo penaltis, el de los penaltis). En una ida empatada no gana nadie.
const c2MatchWin = (doc, k) => { const x = doc.m[k]; if (x.hg !== x.ag) return x.hg > x.ag ? x.h : x.a; const p = doc.pens && doc.pens[k]; return p ? (p[0] > p[1] ? x.h : x.a) : null; };
const c2Gate = d => d ? ((d.tix || 0) + (d.bar || 0) + (d.park || 0)) : 0;
// rondas que dan premio por llegar: Copa cuartos (r2) y semis (r4); Champions cuartos (r6) y semis (r8); Europa League semis (e6)
const C2_REACH = { cup: [['r2', 'qf'], ['r4', 'sf']], cl: [['r6', 'qf'], ['r8', 'sf']], el: [['e6', 'sf']], sc: [] };
function c2Money(i) {
  const key = 'cm' + i; if (D[key] && Date.now() - D[key].t < 2500) return D[key].v;
  let c = 0, t = 0; const det = [];
  for (let Sx = 2; Sx <= D.Sx; Sx++) {
    const st = c2For(Sx); if (!st || i >= nOfS(Sx)) continue;
    for (const comp of ['cup', 'cl', 'el', 'sc']) {
      const X = st[comp], M = C2_MONEY[comp], P = C2_PRIZE[comp], TK = C2_TOK[comp];
      for (const R of X.rounds) {
        if (!R.revealed) continue;
        R.doc.m.forEach((m, k) => { if (m.h !== i && m.a !== i) return; c += M.p; if (c2MatchWin(R.doc, k) === i) { c += M.w; t += TK.w; } if (m.h === i && m.fin) c += c2Gate(m.fin[0].d); });
      }
      for (const [rid, kk] of C2_REACH[comp]) { const R = X.rounds.find(Q => Q.rid === rid); if (R && R.ready && R.pairs.some(p => p.includes(i))) c += P[kk]; }
      if (X.champ === i) { c += P.champ; t += TK.champ; } else if (X.finalist === i && P.final) c += P.final;
    }
  }
  const v = { c: E.r1(c), t }; D[key] = { t: Date.now(), v }; return v;
}
/* premios individuales (desde la T2): Bota de oro y mejor jugador de la liga 10 M€ + 10 tokens; máximo goleador de cada copa 5 M€ + 5 tokens */
const AWARD = { liga: { c: 10, t: 10 }, copa: { c: 5, t: 5 } };
function compScorer(st, comp, n) {
  const X = st[comp]; if (X.champ == null) return null; const g = {}, as = {}, ap = {}, team = {};
  X.rounds.forEach(R => { if (R.revealed) R.doc.m.forEach(m => { for (const s of [0, 1]) for (const pid in (m.min || [{}, {}])[s]) if (m.min[s][pid] > 0) ap[pid] = (ap[pid] || 0) + 1; (m.ev || []).forEach(e => { if (e.t === 'gol') { g[e.p] = (g[e.p] || 0) + 1; team[e.p] = e.s ? m.a : m.h; if (e.a) as[e.a] = (as[e.a] || 0) + 1; } }); }); });
  // desempate (20 dic 2026): más asistencias y, si sigue, menos partidos
  const top = Object.entries(g).sort((a, b) => b[1] - a[1] || (as[b[0]] || 0) - (as[a[0]] || 0) || (ap[a[0]] || 0) - (ap[b[0]] || 0))[0]; return top ? { p: top[0], n: top[1], t: team[top[0]] } : null;
}
function awards(i) {
  const key = 'aw' + i; if (D[key] && Date.now() - D[key].t < 2500) return D[key].v;
  let c = 0, t = 0;
  for (const x of trophies(i)) if (x.Sx >= 2 && (x.k === 'bota' || x.k === 'balon')) { c += AWARD.liga.c; t += AWARD.liga.t; }
  if (PREMIOS2_ON) for (let Sx = 2; Sx <= D.Sx; Sx++) { // jugador de la jornada, máximo asistente y rey de la jornada: al acabar la liga
    if (i >= nOfS(Sx) || seasonDocs(Sx).filter(d => Date.now() >= d.at + LIVE).length < totOf(Sx)) continue;
    const nj = jdjList(Sx).filter(x => x.t === i).length; c += nj * AWARD2.jdj.c; t += nj * AWARD2.jdj.t;
    const R = races(Sx); if (R.asis[0] && R.asis[0].t === i) { c += AWARD2.asis.c; t += AWARD2.asis.t; } if (R.jdj[0] && R.jdj[0].t === i) { c += AWARD2.jdjMax.c; t += AWARD2.jdjMax.t; }
  }
  for (let Sx = 2; Sx <= D.Sx; Sx++) { const st = c2For(Sx); if (!st || i >= nOfS(Sx)) continue; for (const comp of ['cup', 'cl', 'el']) { const sc = compScorer(st, comp); if (sc && sc.t === i) { c += AWARD.copa.c; t += AWARD.copa.t; } } }
  const v = { c, t }; D[key] = { t: Date.now(), v }; return v;
}
/* ---------- resumen, goleadores y premios (20 dic 2026) ---------- */
// Premios nuevos (propuestos a Rifi; no se pagan hasta su sí → PREMIOS2_ON)
const PREMIOS2_ON = true; // sí de Rifi 20 dic 2026: todo se cobra al acabar la liga
const AWARD2 = { jdj: { c: 2, t: 1 }, asis: { c: 5, t: 5 }, jdjMax: { c: 5, t: 5 } };
// los porteros sacan notas mucho más altas (T2, J1-J9: media 8,2 frente a 6,5 de los de campo; 7 de 9 «mejores notas» eran porteros) → fuera del jugador de la jornada y del Balón de oro (propuesta)
const NO_GK = true, isGK = id => E.player(id).pos === 'POR';
const pName = id => esc(E.player(id).name), pSur = id => esc(surname(E.player(id).name)), d1 = v => (+v).toFixed(1).replace('.', ','), d2 = v => (+v).toFixed(2).replace('.', ',');
// estadísticas de una competición: goles, asistencias, partidos y nota por jugador (equipo = el del último partido)
function compStats(comp, Sx = D.Sx) {
  const key = '_cs_' + comp + Sx, now = Date.now(); if (D[key] && now - D[key].t < 2500) return D[key].v;
  let ms = [];
  if (comp === 'liga') seasonDocs(Sx).filter(d => now >= d.at + LIVE).forEach(d => d.m.forEach(m => ms.push(m)));
  else { const st = c2For(Sx); if (st && st[comp]) st[comp].rounds.forEach(R => { if (R.revealed) R.doc.m.forEach(m => ms.push(m)); }); }
  const o = {}, get = id => (o[id] = o[id] || { g: 0, a: 0, apps: 0, rs: 0, t: null });
  ms.forEach(m => {
    for (const s of [0, 1]) for (const pid in (m.min || [{}, {}])[s]) if (m.min[s][pid] > 0) { const x = get(pid); x.apps++; x.rs += (m.rat && m.rat[pid]) || 6; x.t = s ? m.a : m.h; }
    (m.ev || []).forEach(e => { if (e.t !== 'gol') return; const x = get(e.p); x.g++; if (x.t == null) x.t = e.s ? m.a : m.h; if (e.a) get(e.a).a++; });
  });
  const v = { pl: o, n: ms.length }; D[key] = { t: now, v }; return v;
}
// jugador de la jornada: la mejor nota de la jornada de liga (empate: más goles + asistencias en ese partido, luego id)
function jdjList(Sx = D.Sx) {
  const key = '_jdj' + Sx, now = Date.now(); if (D[key] && now - D[key].t < 2500) return D[key].v;
  const v = seasonDocs(Sx).filter(d => now >= d.at + LIVE).sort((a, b) => a.md - b.md).map(d => {
    let best = null;
    d.m.forEach(m => { for (const s of [0, 1]) for (const pid in (m.min || [{}, {}])[s]) { if (!(m.min[s][pid] > 0) || (NO_GK && isGK(pid))) continue; const r = (m.rat && m.rat[pid]) || 0, ga = (m.ev || []).filter(e => e.t === 'gol' && (e.p === pid || e.a === pid)).length; const c = { md: d.md, p: pid, t: s ? m.a : m.h, r, ga, g: (m.ev || []).filter(e => e.t === 'gol' && e.p === pid).length, a: (m.ev || []).filter(e => e.t === 'gol' && e.a === pid).length }; if (!best || r > best.r || (r === best.r && (ga > best.ga || (ga === best.ga && pid < best.p)))) best = c; } });
    return best;
  }).filter(Boolean);
  D[key] = { t: now, v }; return v;
}
// carreras de la temporada (liga): Bota de oro, Balón de oro, máximo asistente y más veces jugador de la jornada
function races(Sx = D.Sx) {
  const cs = compStats('liga', Sx), P = Object.entries(cs.pl), played = seasonDocs(Sx).filter(d => Date.now() >= d.at + LIVE).length, minApps = Math.ceil(played / 2);
  const jd = {}; jdjList(Sx).forEach(x => { jd[x.p] = jd[x.p] || { n: 0, t: x.t, r: 0 }; jd[x.p].n++; jd[x.p].t = x.t; jd[x.p].r += x.r; });
  return {
    bota: P.filter(([, x]) => x.g).sort((a, b) => b[1].g - a[1].g || b[1].a - a[1].a || a[1].apps - b[1].apps).map(([id, x]) => ({ id, t: x.t, v: x.g, sub: x.apps + ' PJ' })),
    balon: P.filter(([id, x]) => x.apps >= minApps && x.apps && !(NO_GK && isGK(id))).map(([id, x]) => ({ id, t: x.t, v: x.rs / x.apps, sub: x.apps + ' PJ' })).sort((a, b) => b.v - a.v),
    asis: P.filter(([, x]) => x.a).sort((a, b) => b[1].a - a[1].a || b[1].g - a[1].g || a[1].apps - b[1].apps).map(([id, x]) => ({ id, t: x.t, v: x.a, sub: x.apps + ' PJ' })),
    jdj: Object.entries(jd).sort((a, b) => b[1].n - a[1].n || b[1].r / b[1].n - a[1].r / a[1].n).map(([id, x]) => ({ id, t: x.t, v: x.n, sub: 'nota media ' + d1(x.r / x.n) })),
    minApps, played
  };
}
const teamTag = i => { const t = i != null ? teamByIdx(i) : null; return t ? `<span class="aw-tm">${crest(t, 18)}${esc(t.short || t.name)}</span>` : ''; };
/* resumen de un partido terminado */
function sumMoments(m) {
  const ev = m.ev || [], out = [], sc = [0, 0], fin = [m.hg, m.ag];
  const gk = e => e.g ? pSur(e.g) : 'El portero';
  ev.forEach(e => {
    if (e.t === 'gol') {
      sc[e.s]++; const d = sc[e.s] - sc[1 - e.s], win = fin[e.s] > fin[1 - e.s];
      const w = (win && sc[e.s] === fin[1 - e.s] + 1) ? 5 : d === 0 ? 4 : sc[0] + sc[1] === 1 ? 3.5 : 3;
      out.push({ m: e.m, w, s: e.s, ico: '⚽', txt: `<b>${pSur(e.p)}</b> marca${e.k === 'pen' ? ' de penalti' : e.k === 'cab' ? ' de cabeza' : e.k === 'fal' ? ' de falta' : e.k === 'con' ? ' a la contra' : ''}${e.a ? ` tras pase de ${pSur(e.a)}` : ''} <span class="mute">(${sc[0]}-${sc[1]})</span>` });
    } else if (e.t === 'tiro' && e.k === 'pen') out.push({ m: e.m, w: 4.5, s: e.s, ico: e.r === 'par' ? '🧤' : '❌', txt: e.r === 'par' ? `<b>${gk(e)}</b> le para un penalti a ${pSur(e.p)}` : `<b>${pSur(e.p)}</b> manda fuera un penalti` });
    else if (e.t === 'tiro' && e.r === 'pal') out.push({ m: e.m, w: 3, s: e.s, ico: '🥅', txt: `<b>${pSur(e.p)}</b> la estrella en el palo` });
    else if (e.t === 'tiro' && e.r === 'par' && e.k === 'con') out.push({ m: e.m, w: 2.2, s: e.s, ico: '🧤', txt: `Paradón de <b>${gk(e)}</b> a ${pSur(e.p)}` });
    else if (e.t === 'tiro' && e.r === 'fue' && e.k === 'con') out.push({ m: e.m, w: 1.6, s: e.s, ico: '😱', txt: `<b>${pSur(e.p)}</b> falla una ocasión clarísima` });
    else if (e.t === 'roja') out.push({ m: e.m, w: 2.5, s: e.s, ico: '🟥', txt: `<b>${pSur(e.p)}</b> ve la roja${e.dbl ? ' (segunda amarilla)' : ''}` });
  });
  return out.map((x, i) => ({ ...x, i })).sort((a, b) => b.w - a.w || a.m - b.m).slice(0, 5).sort((a, b) => a.m - b.m || a.i - b.i);
}
function sumHTML(opts) {
  const c = opts.ctx, m = opts.match, H = teamByIdx(m.h), A = teamByIdx(m.a), doc = c.doc, pens = c.pens || null, agg = doc && doc.agg && c.k != null ? doc.agg[c.k] : null;
  const ev = m.ev || [], goals = ev.filter(e => e.t === 'gol'), reds = ev.filter(e => e.t === 'roja');
  const gl = s => goals.filter(e => e.s === s).map(e => `<li><span class="mn">${e.m}'</span><span><b>${pSur(e.p)}</b>${e.k === 'pen' ? ' <small>(p)</small>' : ''}${e.a ? `<small> · ${pSur(e.a)}</small>` : ''}</span></li>`).join('') + reds.filter(e => e.s === s).map(e => `<li class="rj"><span class="mn">${e.m}'</span><span>🟥 ${pSur(e.p)}</span></li>`).join('');
  const st = m.st, bar = (lab, a, b, pct) => { const t = (a + b) || 1, l = pct ? a : Math.round(100 * a / t); return `<div class="sm-st"><b>${a}${pct ? '%' : ''}</b><span>${lab}<i><u style="width:${l}%"></u></i></span><b>${b}${pct ? '%' : ''}</b></div>`; };
  const mvp = m.mvp, rt = mvp && m.rat ? m.rat[mvp] : null, mvpT = mvp ? (Object.keys((m.min || [{}, {}])[1] || {}).includes(mvp) ? A : H) : null;
  const mo = sumMoments(m), jd = c.kind === 'league' ? jdjList(doc.season).find(x => x.md === doc.md) : null;
  return `<div class="sm-box" style="${focos(H, A)}"><div class="sm-top">${c.logo ? compLogo(c.logo, 30) : ''}<span>${esc(c.label || '')}</span><small>${doc && doc.at ? fmtKick(doc.at) : ''}</small></div>
  <div class="sm-sc"><div class="sm-t">${crest(H, 52)}<b>${esc(H.name)}</b></div><div class="sm-r"><b>${m.hg}-${m.ag}</b>${pens ? `<small>pen. ${pens[0]}-${pens[1]}</small>` : ''}${agg ? `<small>global ${m.hg + agg[0]}-${m.ag + agg[1]}</small>` : ''}</div><div class="sm-t">${crest(A, 52)}<b>${esc(A.name)}</b></div></div>
  ${goals.length || reds.length ? `<div class="sm-gl"><ul>${gl(0)}</ul><ul class="a">${gl(1)}</ul></div>` : '<p class="small mute sm-c">Sin goles</p>'}
  ${st ? `<div class="sm-sts">${bar('Posesión', st.pos[0], st.pos[1], 1)}${bar('Tiros', st.sh[0], st.sh[1])}${bar('A puerta', st.ot[0], st.ot[1])}${st.cor ? bar('Córners', st.cor[0], st.cor[1]) : ''}</div>` : ''}
  ${mvp ? `<div class="sm-mvp">${pcard(mvp, mvpT, 'xs')}<div><small>Mejor jugador</small><b>${pName(mvp)}</b><span>${rt ? d1(rt) : ''}${jd && jd.p === mvp ? ' · ⭐ Jugador de la jornada' : ''}</span></div></div>` : ''}
  ${mo.length ? `<div class="sm-mo"><h4>Momentos</h4><ul>${mo.map(x => `<li class="${x.s ? 'a' : 'h'}"><span class="mn">${x.m}'</span><span class="ic">${x.ico}</span><span>${x.txt}</span></li>`).join('')}</ul></div>` : ''}
  <div class="sm-act"><button class="btn y" data-sm="ver">▶ Ver partido</button><button class="btn ghost" data-sm="x">Cerrar</button></div></div>`;
}
function openSum(opts) {
  opener = document.activeElement;
  const ov = document.createElement('div'); ov.className = 'smov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Resumen del partido');
  ov.innerHTML = sumHTML(opts); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  const close = () => { ov.remove(); document.body.style.overflow = ''; };
  ov.addEventListener('click', e => { const b = e.target.closest('[data-sm]'); if (b) { close(); if (b.dataset.sm === 'ver') openViewer({ ...opts, noSum: true }); else render(); return; } if (e.target === ov) { close(); render(); } });
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); render(); } trapTab(e, ov); });
  ov.querySelector('[data-sm=ver]').focus();
}
/* pantalla Goleadores (por competición) */
function golesView() {
  const comps = [['liga', 'Liga', 'liga'], ...(C2() ? [['cup', 'Copa', 'copa'], ['cl', 'Champions', 'champions'], ['el', 'Europa', 'europa']] : [])];
  const comp = comps.some(x => x[0] === S.gComp) ? S.gComp : 'liga', by = S.gBy === 'a' ? 'a' : 'g', cs = compStats(comp);
  const rows = Object.entries(cs.pl).filter(([, x]) => x[by]).sort((a, b) => b[1][by] - a[1][by] || b[1][by === 'g' ? 'a' : 'g'] - a[1][by === 'g' ? 'a' : 'g'] || a[1].apps - b[1].apps);
  let rk = 0, prev = null; const GN = 25, shown = S.gAll ? rows : rows.filter(([, x], k) => k < GN || (D.my && x.t === D.myIdx && k < 100));
  const tr = rows.map(([id, x], k) => { const key = x[by] + ':' + x[by === 'g' ? 'a' : 'g']; if (key !== prev) { rk = k + 1; prev = key; } const mine = D.my && x.t === D.myIdx; return `<button class="gl-r ${mine ? 'me' : ''}" data-act="player" data-arg="${id}"><span class="rk">${rk}</span><span class="nm"><b>${pName(id)}</b> ${teamTag(x.t)}</span><span class="n ${by === 'g' ? 'on' : ''}">${x.g}</span><span class="n ${by === 'a' ? 'on' : ''}">${x.a}</span><span class="n pj">${x.apps}</span></button>`; }).filter((_, k) => shown.includes(rows[k])).join('');
  return `<div class="chips gl-c">${comps.map(([k, l, lg]) => `<button aria-pressed="${k === comp}" data-act="gcomp" data-arg="${k}">${compLogo(lg, 18)}${l}</button>`).join('')}</div>
  <section class="panel"><div class="ph"><h3>${by === 'g' ? 'Goleadores' : 'Asistentes'} · ${comps.find(x => x[0] === comp)[1]}</h3><div class="seg gl-seg"><button aria-pressed="${by === 'g'}" data-act="gby" data-arg="g">Goles</button><button aria-pressed="${by === 'a'}" data-act="gby" data-arg="a">Asist.</button></div></div>
  ${rows.length ? `<div class="gl-h"><span></span><span>Jugador</span><span>G</span><span>A</span><span>PJ</span></div><div class="gl-l">${tr}</div>${rows.length > GN ? `<button class="btn ghost sm more" data-act="golall">${S.gAll ? 'Ver solo los primeros' : 'Ver los ' + rows.length}</button>` : ''}` : `<p class="mute">Todavía no hay ${by === 'g' ? 'goles' : 'asistencias'} en esta competición.</p>`}
  <p class="small mute">${cs.n} partidos jugados. Toca un jugador para ver su ficha.</p></section>`;
}
/* pantalla Premios: cómo va cada carrera y qué da */
function premiosView() {
  const R = races(), jl = jdjList(), last = jl[jl.length - 1], fmtP = p => `${money(p.c)} + ${p.t} token${p.t === 1 ? "" : "s"}`;
  const top = (arr, fmt, n = 5) => arr.length ? `<ol class="aw-l">${arr.slice(0, n).map((x, k) => `<li class="${D.my && x.t === D.myIdx ? 'me' : ''}"><span class="rk">${arr.findIndex(y => fmt(y) === fmt(x)) + 1}</span><span class="nm"><b>${pName(x.id)}</b>${teamTag(x.t)}</span><span class="v">${fmt(x)}</span></li>`).join('')}</ol>` : '<p class="small mute">Todavía nadie.</p>';
  const card = (img, ico, t, prize, desc, body, isNew) => `<section class="panel aw"><div class="aw-hd">${img ? `<img src="img/premios/${img}.webp" alt="" width="52" height="52">` : `<span class="aw-ico">${ico}</span>`}<div><h3>${t}${isNew ? ' <span class="tag new">nuevo</span>' : ''}</h3><p class="small mute">${desc}</p></div><span class="aw-pr">${prize}</span></div>${body}</section>`;
  const cups = C2() ? [['cup', 'Copa', 'copa'], ['cl', 'Champions', 'champions'], ['el', 'Europa League', 'europa']] : [];
  const cupBody = cups.map(([k, l, lg]) => { const cs = compStats(k), arr = Object.entries(cs.pl).filter(([, x]) => x.g).sort((a, b) => b[1].g - a[1].g).map(([id, x]) => ({ id, t: x.t, v: x.g })); return `<div class="aw-sub">${compLogo(lg, 20)}<b>${l}</b></div>${top(arr, x => x.v + ' g', 3)}`; }).join('');
  const lastHTML = last ? `<div class="aw-jdj">${pcard(last.p, teamByIdx(last.t), 'xs')}<div><small>Jornada ${last.md}</small><b>${pName(last.p)}</b>${teamTag(last.t)}<span>Nota ${d1(last.r)}${last.g ? ` · ${last.g} gol${last.g > 1 ? 'es' : ''}` : ''}${last.a ? ` · ${last.a} asist.` : ''}</span></div></div>` : '';
  const hist = jl.length ? `<details class="aw-his"><summary>Todas las jornadas (${jl.length})</summary><ol>${[...jl].reverse().map(x => `<li><span class="rk">J${x.md}</span><span class="nm"><b>${pSur(x.p)}</b>${teamTag(x.t)}</span><span class="v">${d1(x.r)}</span></li>`).join('')}</ol></details>` : '';
  return `<section class="panel aw-intro"><h3>Premios de la temporada ${D.Sx}</h3><p class="small">Todo se cobra al acabar la liga (las copas, al acabar cada una), y va al club donde jugaba el premiado.${PREMIOS2_ON ? '' : ' <b>Los premios marcados «nuevo» son una propuesta: todavía no se pagan.</b>'} Empates: más asistencias y, si sigue, menos partidos.</p></section>
  ${card(null, '⭐', 'Jugador de la jornada', fmtP(AWARD2.jdj) + ' por jornada ganada', 'La mejor nota de cada jornada de liga' + (NO_GK ? ' (sin porteros)' : '') + '. Se suma y se cobra al acabar la liga.', lastHTML + hist, 1)}
  ${card('bota', '', 'Bota de oro', fmtP(AWARD.liga), 'Máximo goleador de la liga. Se entrega al acabar la liga.', top(R.bota, x => x.v + ' g'))}
  ${card('balon', '', 'Balón de oro', fmtP(AWARD.liga), `Mejor nota media de la liga, con al menos la mitad de las jornadas jugadas (ahora ${R.minApps})${NO_GK ? '. Sin porteros' : ''}.`, top(R.balon, x => d2(x.v)))}
  ${card(null, '🎯', 'Máximo asistente', fmtP(AWARD2.asis), 'Más asistencias en la liga. Se entrega al acabar la liga.', top(R.asis, x => x.v + ' a'), 1)}
  ${card(null, '🌟', 'Rey de la jornada', fmtP(AWARD2.jdjMax), 'Más veces jugador de la jornada en la liga. Empate: mejor nota media en esas jornadas.', top(R.jdj, x => x.v + '×'), 1)}
  ${cups.length ? card(null, '🏆', 'Goleadores de las copas', fmtP(AWARD.copa) + ' cada una', 'Máximo goleador de la Copa, la Champions y la Europa League, al acabar cada una.', cupBody) : ''}`;
}
/* vistas */
const c2Score = (R, k) => {
  const m = R.doc.m[k], now = Date.now();
  if (now < R.doc.at + LIVE) { const [x, y] = scoreAt(m, liveMinute(R.doc)); return `${x}-${y}<small>vivo</small>`; }
  const p = R.doc.pens && E.pensOf(R.doc, k), g = R.doc.agg && R.doc.agg[k];
  const sub = [g ? `global ${m.hg + g[0]}-${m.ag + g[1]}` : '', p ? `pen ${p[0]}-${p[1]}` : ''].filter(Boolean).join(' · ');
  return `${m.hg}-${m.ag}${sub ? `<small>${sub}</small>` : ''}`;
};
function c2Row(R, h, a, k, ph) {
  if (h === undefined || h === null || a === undefined || a === null) { const t = ph || ['Por decidir', 'Por decidir']; return `<div class="mrow" style="cursor:default"><span class="h"><span>${h != null ? esc(teamByIdx(h).name) : t[0]}</span></span><span class="sc">–</span><span class="a"><span>${a != null ? esc(teamByIdx(a).name) : t[1]}</span></span></div>`; }
  const H = teamByIdx(h), A = teamByIdx(a), now = Date.now(), kk = R.doc ? R.doc.pairs.findIndex(p => p[0] === h && p[1] === a) : -1, on = R.doc && kk >= 0 && now >= R.doc.at;
  const sc = on ? c2Score(R, kk) : new Date(R.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const mine = D.my && (h === D.myIdx || a === D.myIdx), win = R.revealed && kk >= 0 && R.leg !== 1 ? E.matchWinner(R.doc, kk) : null;
  const nm = (t, i) => `${esc(t.name)}${win === i ? ' ✓' : ''}`;
  const inner = `<span class="h"><span>${nm(H, h)}</span>${crest(H, 24)}</span><span class="sc ${R.doc && now >= R.doc.at && now < R.doc.at + LIVE ? 'lv' : ''}">${sc}</span><span class="a">${crest(A, 24)}<span>${nm(A, a)}</span></span>`;
  return on ? `<button class="mrow ${mine ? 'mine' : ''}" data-act="c2match" data-arg="${R.col}|${R.id}|${kk}">${inner}</button>` : `<div class="mrow ${mine ? 'mine' : ''}" style="cursor:default">${inner}</div>`;
}
const c2Rounds = X => { const now = Date.now(), nx = X.rounds.findIndex(R => !R.revealed), lastDone = nx < 0 ? X.rounds.length - 1 : nx - 1;
  return X.rounds.map((R, i) => `<details class="c2r" ${i === nx || i === lastDone || (R.doc && now >= R.doc.at && now < R.doc.at + LIVE) ? 'open' : ''}><summary><div class="grp">${R.name} · ${fmtKick(R.at)}</div></summary><div class="rows">${R.pairs.map(([h, a], k) => c2Row(R, h, a, k, R.ph && R.ph[k])).join('')}</div></details>`).join(''); };
function c2Table(X, rows, gi, ours) {
  return `<section class="panel"><h3>Grupo ${'ABCD'[gi]}</h3><div class="scroll"><table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead><tbody>${rows.map((r, i) => { const t = teamByIdx(r.t); return `<tr class="${D.my && r.t === D.myIdx ? 'me' : ''}${i < 2 ? ' qual' : ''}"><td>${i + 1}</td><td><span class="tn">${crest(t, 22)}<span>${esc(t.name)}</span>${r.t >= D.n ? `<span class="tag ia">${esc(t.short)}</span>` : ''}</span></td><td>${r.pj}</td><td>${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</td><td>${r.pts}</td></tr>`; }).join('')}</tbody></table></div></section>`;
}
function c2PrizeFacts(comp) {
  const M = C2_MONEY[comp], P = C2_PRIZE[comp], TK = C2_TOK[comp], li = [];
  li.push(`Por jugar: ${money(M.p)} · ganar: +${money(M.w)}${TK.w ? ` y +${TK.w} ${IC.gem}` : ''}`);
  li.push('En casa cobras también la taquilla');
  if (P.qf) li.push(`Llegar a cuartos: ${money(P.qf)}`); if (P.sf) li.push(`Llegar a semis: ${money(P.sf)}`);
  li.push(`Campeón: ${money(P.champ)}${TK.champ ? ` y +${TK.champ} ${IC.gem}` : ''}${P.final ? ` · finalista: ${money(P.final)}` : ''}`);
  return `<ul class="facts">${li.map(x => `<li>${x}</li>`).join('')}</ul>`;
}
function c2View(comp) {
  const st = c2(); if (!st) return '';
  const X = st[comp], title = E.C2_NAME[comp], logo = C2_LOGO[comp];
  if (c2Hidden(comp)) {
    const pot = (ids, t) => `<div class="grp">${t}</div><div class="rows">${ids.map(i => { const x = teamByIdx(i); return `<div class="prow" style="cursor:default;grid-template-columns:auto 1fr">${crest(x, 24)}<span>${esc(x.name)}${D.my && i === D.myIdx ? ' <small class="mute">(tú)</small>' : ''}</span></div>`; }).join('')}</div>`;
    const inner = comp === 'cup' ? `<p class="small mute" style="margin-top:6px">Octavos, cuartos y semis a ida y vuelta; la final, a partido único. ${X.byes.map(i => esc(teamByIdx(i).name)).join(' y ')} pasan directos a cuartos por ser los 2 primeros de la temporada anterior.</p>`
      : `<p class="small mute" style="margin-top:6px">${X.groups.length} grupos de 4 a ida y vuelta. Pasan los 2 primeros; después, eliminatorias a ida y vuelta y final a partido único.</p>${pot(X.qual, 'Vuestra liga')}${pot(X.eu.map(t => t.idx), 'Europa')}`;
    return drawPanel(logo, X.drawAt, inner);
  }
  let html = `<section class="panel"><div class="comph">${compLogo(logo, 56)}<div><h3>${title}</h3><small class="mute">Temporada ${D.Sx}</small></div></div>${c2PrizeFacts(comp)}${comp !== 'sc' ? '<p class="small mute">Ida y vuelta: si el global queda empatado, penaltis al final de la vuelta. Sin empates en grupos: se decide en los penaltis.</p>' : ''}
  ${X.champ != null ? `<div class="champ" style="margin-top:12px">${prizeImg(comp === 'cup' ? 'copa' : comp === 'cl' ? 'champions' : comp === 'el' ? 'europa' : 'supercopa', 110)}<div>${crest(teamByIdx(X.champ), 48)}<h2>${esc(teamByIdx(X.champ).name)}, campeón de ${comp === 'cup' ? 'la Copa' : comp === 'sc' ? 'la Supercopa' : 'la ' + title}</h2></div></div>` : ''}</section>`;
  if (X.groups) html += `<div class="grid">${X.groups.map((g, gi) => c2Table(X, X.tables[gi], gi)).join('')}</div>`;
  html += `<section class="panel">${c2Rounds(X)}</section>`;
  return html;
}
async function openC2Match(arg) {
  const [col, id, k0] = arg.split('|'), k = +k0, doc = (col === 'copa' ? S.cup : S.cl)[id]; if (!doc) return;
  const cc = col === 'copa' ? 'cup' : 'cl', m = doc.m[k], st = c2(), R = st && st.rounds.find(Q => Q.id === id && Q.col === col);
  openViewer({ match: m, H: teamByIdx(m.h), A: teamByIdx(m.a), ...liveOpts(cc, id, doc, k), speed: 4, manage: manageFor(cc, doc, k), ctx: { kind: cc, doc, k, logo: R ? C2_LOGO[R.comp] : (cc === 'cup' ? 'copa' : 'champions'), label: R ? R.cname + ' · ' + R.name + (R.leg ? (R.leg === 1 ? ' (ida)' : ' (vuelta)') : '') : (cc === 'cup' ? 'Copa' : 'Champions'), pens: doc.pens && doc.pens[k] }, summary: endSummary(cc, doc, { pens: doc.pens && doc.pens[k], c2: R ? { comp: R.comp, name: R.name, leg: R.leg, final: R.phase === 'f' } : null }) });
}
/* próximos partidos del míster en todas las competiciones */
const LOGO_OF = { Liga: 'liga', Copa: 'copa', Champions: 'champions', 'Europa League': 'europa', Supercopa: 'supercopa' };
function upcoming() {
  if (!D.my) return [];
  const i = D.myIdx, out = [], now = Date.now();
  for (let md = Math.max(D.nextMd, D.revealed.length + 1); md <= D.total && out.length < 2; md++) { const p = D.fx[md - 1]?.find(([h, a]) => h === i || a === i); if (p && kickAt(md) + LIVE > now) out.push({ c: 'Liga', at: kickAt(md), h: p[0], a: p[1], tag: 'J' + md }); }
  if (C2()) {
    const st = c2(); if (st) for (const comp of ['cup', 'cl', 'el', 'sc']) { if (c2Hidden(comp)) continue; for (const R of st[comp].rounds) { if (R.revealed) continue; const p = R.pairs.find(x => x && (x[0] === i || x[1] === i)); if (p && p[0] != null && p[1] != null) { out.push({ c: E.C2_NAME[comp], at: R.at, h: p[0], a: p[1], tag: R.name }); break; } } }
    return out.sort((x, y) => x.at - y.at);
  }
  const cup = cupHidden() ? null : cupState(); if (cup) for (const R of cup.rounds) { const p = R.pairs.find(x => x && (x[0] === i || x[1] === i)); if (p && p[0] != null && p[1] != null && p[0] !== undefined && p[1] !== undefined && !R.revealed) { out.push({ c: 'Copa', at: R.at, h: p[0], a: p[1], tag: R.name }); break; } }
  const cl = clState(); if (cl && !clHidden() && cl.qual.includes(i)) for (const R of cl.rounds) { const p = R.pairs.find(x => x[0] === i || x[1] === i); if (p && !R.revealed) { out.push({ c: 'Champions', at: R.at, h: p[0], a: p[1], tag: R.r < 3 ? 'Grupos' : R.name }); break; } }
  return out.sort((x, y) => x.at - y.at);
}
// si antes de la liga juegas Copa o Champions, ese partido va primero en Inicio
function firstCompHTML(nx) {
  const u = upcoming()[0]; if (!u || u.c === 'Liga' || (nx && nx.live) || u.at <= Date.now()) return '';
  if (nx && nx.at != null && nx.at <= u.at) return '';
  const H = teamByIdx(u.h), A = teamByIdx(u.a), mine = t => t.idx === D.myIdx ? 'Tú' : t.owner ? 'Amigo' : 'IA';
  return `<section class="hero hx copa" style="${focos(H, A)}"><div class="meta"><span class="hm">${compLogo(LOGO_OF[u.c] || 'champions', 40)}<span>${u.c} · ${esc(u.tag)}<small>${cap1(fmtDia(u.at))}</small></span></span></div>
    ${vsHTML(H, A, mine, `<b class="led">${hhmm(u.at)}</b><span data-cd="${u.at}">${cdText(u.at)}</span>`)}
    <p class="small hx-n">La ${u.c} no cansa: no gasta forma para la liga.</p>
    <div class="acts"><button class="btn y" data-act="go" data-arg="equipo:xi">Alineación</button></div></section>`;
}
function upcomingHTML() {
  const up = upcoming(); if (!up.length) return '';
  return `<section class="panel"><h3>${hI('calendario')}Próximos partidos</h3><div class="rows">${up.map(u => { const op = teamByIdx(u.h === D.myIdx ? u.a : u.h), home = u.h === D.myIdx; return `<div class="prow" style="cursor:default;grid-template-columns:auto minmax(0,1fr) auto"><span class="compl">${compLogo(LOGO_OF[u.c] || 'champions', 36)}<small>${u.c}</small></span><span class="pname">${home ? '' : '@ '}${esc(op.name)}<small>${esc(u.tag)} · ${fmtKick(u.at)}</small></span><b class="small" data-cd="${u.at}">${cdText(u.at)}</b></div>`; }).join('')}</div></section>`;
}
/* la IA también puja en las subastas: interés según lo que necesita y su caja */
function aiBids(a) {
  if (!D || espOf(a.pid)) return []; // la IA no puja por leyendas ni héroes
  const p = E.player(a.pid), o = ovrOf(a.pid, null), out = [];
  D.teams.forEach((t, i) => {
    if (t.owner || a.seller === t.id) return; // con la plantilla llena también puja: si gana, libera a su peor jugador de esa línea (aiMakeRoom)
    const r = E.rng('aib' + a.id + t.id)();
    const same = t.squad.filter(id => E.player(id).pos === p.pos).map(id => ovrOf(id, t)).sort((x, y) => y - x);
    const need = same.length < 2 || o >= (same[0] || 0) ? .7 : o > (same[1] || 0) ? .45 : .2; // desde el 10 dic 2026 (antes .55/.3/.08)
    if (r > need) return;
    const amt = E.r1(a.min * (1.05 + (need - r) / need * .5)), cash = D.fin(i).cash;
    if (amt > cash * .6) return; // antes .5
    out.push({ team: t.id, amt, ai: true, t: 0 });
  });
  return out.sort((x, y) => y.amt - x.amt).slice(0, 2); // hasta 2 clubes de la IA (antes 1)
}


/* ---------- sobres: premios al azar con tokens o dinero del juego (nunca dinero real) ---------- */
const PACKS = {
  bronce: { name: 'Sobre Bronce', n: 1, note: '1 gratis al día', cost: null },
  plata: { name: 'Sobre Plata', n: 2, note: '1 gratis al día · 3 tokens', cost: { tok: 3 } },
  oro: { name: 'Sobre Oro', n: 3, note: '8 tokens o 15 M€ · máx. 3 por semana', cost: { tok: 8, cash: 15 } },
  icono: { name: 'Sobre Icono', n: 1, note: '25 tokens · máx. 2 por semana · héroe o leyenda seguro', cost: { tok: 25 } }
};
const PACK_K = ['bronce', 'plata', 'oro', 'icono'], ICON_COST = 25, ICON_LEY = .15, GOLD_WEEK = 3, ICON_WEEK = 2, LEY_S = 2, CRACK_S = 2; // Sobre Icono 85 % héroe / 15 % leyenda; desde el 10 dic 2026: 25 tokens y 2 por semana, oro 3 por semana, 2 leyendas y 2 cracks de oro por temporada
const PACK_ODDS = {
  bronce: [['Jugador de 65-74', 40], ['1-3 M€', 35], ['1 token', 25]],
  plata: [['Jugador de 75-82', 35], ['Promesa joven (≤21)', 15], ['3-6 M€', 25], ['2 tokens', 10], ['Bono (forma, cura o entreno)', 15]],
  oro: [['1º premio: jugador de 80-85', 76], ['1º premio: CRACK de 86+ (2 por temporada)', 8], ['1º premio: HÉROE (84-89)', 12], ['1º premio: LEYENDA (88-96, 2 por temporada)', 4], ['Otros: jugador de 76-84', 30], ['Otros: 6-12 M€', 30], ['Otros: 3-4 tokens', 15], ['Otros: bono', 25]],
  icono: [['HÉROE (84-89)', 85], ['LEYENDA (88-96)', 15], ['Si ya tienes el máximo de uno (5 héroes o 3 leyendas), sale el otro', '']]
};
const ITEM_N = { forma: 'Bono de forma', cura: 'Bono de curación', entreno: 'Entreno extra' };
const rnd = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
const wpick = list => { const tot = list.reduce((a, x) => a + x[1], 0); let r = rnd() * tot; for (const x of list) { r -= x[1]; if (r <= 0) return x[0]; } return list[list.length - 1][0]; };
const isoWeek = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const w1 = new Date(d.getFullYear(), 0, 4); return d.getFullYear() + '-W' + (1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7)); };
const packState = t => { const pk = t.packs || {}; return { freeOk: pk.free !== today(), freePOk: pk.freeP !== today(), goldLeft: GOLD_WEEK - (pk.week === isoWeek() ? pk.gold || 0 : 0), iconLeft: ICON_WEEK - (pk.iweek === isoWeek() ? pk.icon || 0 : 0), crackUsed: pk.crack === D.Sx && (pk.crackN || 1) >= CRACK_S, leyUsed: pk.leyS === D.Sx && (pk.leyN || 1) >= LEY_S }; };
// qué puede salir hoy en un Sobre Icono (topes: ESP_MAX héroes y leyendas; y que quede alguno libre)
const iconCan = t => ({ her: espCount(t, 'her') < ESP_MAX.her && espFree('her').length > 0, ley: espCount(t, 'ley') < ESP_MAX.ley && espFree('ley').length > 0 });
function rollPack(kind, used) {
  const t = D.my, st = packState(t), inAuc = new Set(Object.values(S.auctions).filter(a => a.status === 'open').map(a => a.pid)), pool = E.freeAgents(D.owned).filter(id => !used.has(id) && !inAuc.has(id)).map(id => ({ id, o: ovrOf(id), a: E.age(E.player(id), D.Sx) }));
  const player = (f, tag) => { const c = pool.filter(x => !used.has(x.id) && f(x)); if (!c.length) return { k: 'dinero', v: 3 }; const x = c[Math.floor(rnd() * c.length)]; used.add(x.id); return { k: 'jugador', pid: x.id, o: x.o, tag }; };
  const cash = (a, b) => ({ k: 'dinero', v: E.r1(a + rnd() * (b - a)) });
  const item = () => ({ k: 'bono', it: wpick([['forma', 40], ['cura', 30], ['entreno', 30]]) });
  const out = [];
  if (kind === 'bronce') out.push(wpick([[() => player(x => x.o >= 65 && x.o <= 74), 40], [() => cash(1, 3), 35], [() => ({ k: 'tokens', v: 1 }), 25]])());
  if (kind === 'plata') for (let i = 0; i < 2; i++) out.push(wpick([[() => player(x => x.o >= 75 && x.o <= 82), 35], [() => player(x => x.a <= 21 && x.o >= 66, 'promesa'), 15], [() => cash(3, 6), 25], [() => ({ k: 'tokens', v: 2 }), 10], [item, 15]])());
  const espPick = k => { const pool = espFree(k, used); if (!pool.length) return null; const id = pool[Math.floor(rnd() * pool.length)]; used.add(id); return { k: 'jugador', pid: id, o: E.player(id).base, tag: k }; };
  if (kind === 'icono') {
    const ok = iconCan(t); let k = rnd() < ICON_LEY ? 'ley' : 'her'; if (!ok[k]) k = k === 'ley' ? 'her' : 'ley';
    const x = ok[k] ? espPick(k) : null; out.push(x || { k: 'tokens', v: ICON_COST }); // si no queda ninguno, devuelve los tokens
  }
  if (kind === 'oro') {
    const rr = rnd(), full = t.squad.length >= SQ_MAX, legOk = !full && !st.leyUsed && espCount(t, 'ley') < ESP_MAX.ley, herOk = !full && espCount(t, 'her') < ESP_MAX.her;
    // desde el 10 dic 2026: leyenda 4 %, héroe 12 % y crack 8 % (antes 2, 8 y 4,5)
    const sp = rr < .04 ? (legOk ? espPick('ley') : null) : rr < .16 && herOk ? espPick('her') : null;
    const crackOk = !st.crackUsed && pool.some(x => x.o >= 86 && !used.has(x.id)); // si no hay ningún crack libre, sale un 80-85 (no dinero)
    out.push(sp || (crackOk && rnd() < .08 / .84 ? player(x => x.o >= 86, 'crack') : player(x => x.o >= 80 && x.o <= 85)));
    for (let i = 0; i < 2; i++) out.push(wpick([[() => player(x => x.o >= 76 && x.o <= 84), 30], [() => cash(6, 12), 30], [() => ({ k: 'tokens', v: 3 + Math.floor(rnd() * 2) }), 15], [item, 25]])());
  }
  return out;
}
async function openPack(kind, pay) {
  const t = D.my, P = PACKS[kind]; if (!t || !P || S.opening) return;
  const st = packState(t);
  const vale = ((t.packs || {}).vale || {})[kind] || 0;
  if (pay === 'vale' ? !vale : kind === 'bronce' ? pay !== 'free' : kind === 'plata' && pay === 'free' ? false : !(P.cost && P.cost[pay])) return; // solo formas de pago válidas para ese sobre
  if (kind === 'bronce' && !st.freeOk) return toast('Ya has abierto tu sobre gratis de hoy');
  if (kind === 'plata' && pay === 'free' && !st.freePOk) return toast('Ya has abierto tu Sobre Plata gratis de hoy');
  if (kind === 'oro' && pay !== 'vale' && st.goldLeft <= 0) return toast('Ya has abierto ' + GOLD_WEEK + ' sobres de oro esta semana');
  if (kind === 'icono') {
    if (st.iconLeft <= 0) return toast('Ya has abierto tus ' + ICON_WEEK + ' Sobres Icono de esta semana');
    if (t.squad.length >= SQ_MAX) return toast(`Tienes la plantilla llena (${SQ_MAX}): haz hueco antes de abrirlo`);
    const ok = iconCan(t); if (!ok.her && !ok.ley) return toast(`Ya tienes el máximo de héroes (${ESP_MAX.her}) y leyendas (${ESP_MAX.ley})`);
  }
  if (pay === 'tok' && D.tok(D.myIdx) < P.cost.tok) return toast('No tienes tokens suficientes');
  if (pay === 'cash' && D.fin(D.myIdx).cash < P.cost.cash) return toast('No tienes dinero suficiente');
  S.opening = true;
  try {
    const prizes = rollPack(kind, new Set()); let squad = [...t.squad], led = t.ledger || [], tok = t.tok || [], items = { ...(t.items || {}) }, baul = [...(t.baul || [])];
    const pk = { ...(t.packs || {}) }; if (kind === 'bronce') pk.free = today(); if (kind === 'plata' && pay === 'free') pk.freeP = today(); if (kind === 'oro' && pay !== 'vale') { pk.gold = (pk.week === isoWeek() ? pk.gold || 0 : 0) + 1; pk.week = isoWeek(); }
    if (kind === 'icono') { pk.icon = (pk.iweek === isoWeek() ? pk.icon || 0 : 0) + 1; pk.iweek = isoWeek(); }
    if (pay === 'vale') pk.vale = { ...(pk.vale || {}), [kind]: vale - 1 };
    if (pay === 'tok') tok = tokAdd({ tok }, -P.cost.tok, P.name);
    if (pay === 'cash') led = ledgerAdd({ ledger: led }, -P.cost.cash, P.name);
    for (const x of prizes) {
      if (x.k === 'jugador') { if (x.tag === 'crack') { pk.crackN = (pk.crack === D.Sx ? pk.crackN || 1 : 0) + 1; pk.crack = D.Sx; } if (x.tag === 'ley') { pk.leyN = (pk.leyS === D.Sx ? pk.leyN || 1 : 0) + 1; pk.leyS = D.Sx; } if (squad.length >= SQ_MAX && baul.length < BAUL_MAX) { baul.push({ pid: x.pid, t: Date.now(), src: P.name }); x.baul = 1; } else if (squad.length >= SQ_MAX) { x.sold = E.r1(E.pval(x.pid, D.Sx, 0) * .8); led = ledgerAdd({ ledger: led }, x.sold, 'Sobre (plantilla y baúl llenos): ' + E.player(x.pid).name); } else { squad.push(x.pid); led = ledgerAdd({ ledger: led }, 0, 'Sobre: ' + E.player(x.pid).name); } }
      if (x.k === 'dinero') led = ledgerAdd({ ledger: led }, x.v, P.name + ': premio');
      if (x.k === 'tokens') tok = tokAdd({ tok }, x.v, P.name);
      if (x.k === 'bono') items[x.it] = (items[x.it] || 0) + 1;
    }
    await saveTeam(t.id, { squad, ledger: led, tok, items, packs: pk, baul });
    const ref = S.db.collection('sobres').doc(); ref.set({ t: Date.now(), team: t.id, tipo: kind, premios: prizes }).catch(() => {});
    S.modal = { type: 'pack', kind, prizes, t0: Date.now() }; render();
  } finally { S.opening = false; }
}
// arte de los sobres (lo usa también el bot para el anuncio)
const zig = (n, h) => { const pts = []; for (let i = 0; i <= n; i++) pts.push(`${(i / n * 100).toFixed(2)}% ${i % 2 ? h : 0}px`); for (let i = n; i >= 0; i--) pts.push(`${(i / n * 100).toFixed(2)}% calc(100% - ${i % 2 ? h : 0}px)`); return `polygon(${pts.join(',')})`; };
const PACK_CLIP = zig(22, 7);
function packArt(kind, big) {
  const P = PACKS[kind];
  return `<div class="pack pack-img pack-${kind}${big ? ' big' : ''}"><img src="img/ui/sobre-${kind}.webp" alt="${P.name}" draggable="false"></div>`;
}
const rarity = o => o >= 86 ? 'crack' : o >= 80 ? 'oro' : o >= 75 ? 'plata' : 'bronce';
function prizeCard(x) {
  if (x.k === 'jugador') return `<div class="pz pz-card">${pcard(x.pid, x.sold || x.baul ? null : D.my, 'md', x.o)}${x.tag === 'promesa' ? '<small class="pz-note">Promesa</small>' : ''}${x.sold ? `<small class="pz-sold">Plantilla y baúl llenos: vendido por ${money(x.sold)}</small>` : x.baul ? `<small class="pz-sold">Plantilla llena: guardado en tu baúl (72 h)</small>` : ''}</div>`;
  if (x.k === 'dinero') return `<div class="pz pz-cash"><span class="pz-big">${money(x.v)}</span><b>Dinero</b><small>Para fichajes y obras</small></div>`;
  if (x.k === 'tokens') return `<div class="pz pz-tok"><span class="pz-big">+${x.v}</span><b>${x.v > 1 ? 'Tokens' : 'Token'}</b><small>Para pujar, curar o entrenar</small></div>`;
  return `<div class="pz pz-item"><span class="pz-big">🎟️</span><b>${esc(ITEM_N[x.it])}</b><small>Se usa gratis en lugar de tokens</small></div>`;
}
function packModal(m) {
  const el = (Date.now() - m.t0) / 1000, d = v => `${(v - el).toFixed(2)}s`;
  return `<div class="pack-open"><div class="pack-stage" style="animation-delay:${d(0)}">${packArt(m.kind, true)}</div>
    <div class="pz-row">${m.prizes.map((x, i) => `<div class="pz-flip" style="animation-delay:${d(1.6 + i * .75)}"><div class="pz-inner" style="animation-delay:${d(1.6 + i * .75)}"><div class="pz-back">${packArt(m.kind)}</div><div class="pz-front">${prizeCard(x)}</div></div></div>`).join('')}</div>
    <div class="pack-ok" style="animation-delay:${d(1.9 + m.prizes.length * .75)};display:flex;gap:8px;justify-content:center">${m.prizes.some(x => x.baul) ? `<button class="btn" data-act="gobaul">Ir al baúl</button>` : ''}<button class="btn y" data-act="close">¡Genial!</button></div></div>`;
}
function packsView() {
  const t = D.my, st = packState(t), it = t.items || {};
  const card = k => { const P = PACKS[k]; let btns = '';
    if (k === 'bronce') btns = `<button class="btn y" data-act="pack" data-arg="bronce:free" ${st.freeOk ? '' : 'disabled'}>${st.freeOk ? 'Abrir gratis' : 'Mañana otro'}</button>`;
    if (k === 'plata') btns = (st.freePOk ? `<button class="btn y" data-act="pack" data-arg="plata:free">Abrir gratis</button>` : '') + `<button class="btn${st.freePOk ? '' : ' y'}" data-act="pack" data-arg="plata:tok">Abrir · 3 ${IC.gem}</button>`;
    if (k === 'icono') { const ok = iconCan(t), why = st.iconLeft <= 0 ? 'Vuelve la semana que viene' : t.squad.length >= SQ_MAX ? 'Plantilla llena' : !ok.her && !ok.ley ? 'Ya tienes el máximo' : ''; btns = why ? `<button class="btn" disabled>${why}</button>` : `<button class="btn y" data-act="pack" data-arg="icono:tok">Abrir · ${ICON_COST} ${IC.gem}</button>`; }
    if (k === 'oro') btns = st.goldLeft > 0 ? `<button class="btn y" data-act="pack" data-arg="oro:tok">8 ${IC.gem}</button><button class="btn" data-act="pack" data-arg="oro:cash">${money(15)}</button>` : '<button class="btn" disabled>Vuelve la semana que viene</button>';
    const nv = ((t.packs || {}).vale || {})[k] || 0; if (nv > 0) btns = `<button class="btn y" data-act="pack" data-arg="${k}:vale">Abrir con vale (${nv})</button>` + btns;
    return `<div class="pack-card">${packArt(k)}<div class="pack-info"><b>${P.name}</b><small class="mute">${P.note}${k === 'oro' ? ` · te quedan ${Math.max(0, st.goldLeft)}` : ''}</small><div class="pack-btns">${btns}</div></div></div>`; };
  const items = Object.entries(it).filter(([, n]) => n > 0);
  return `<section class="panel"><div class="ph"><h3>${hI('sobre-oro')}Sobres</h3><small class="mute">${D.tok(D.myIdx)} ${IC.gem} · ${money(D.fin(D.myIdx).cash)}</small></div>
    <div class="packs">${PACK_K.map(card).join('')}</div>
    ${items.length ? `<p class="small" style="margin-top:12px">Tus bonos: ${items.map(([k, n]) => `<b>${ITEM_N[k]} ×${n}</b>`).join(' · ')}. Se usan solos en lugar de tokens.</p>` : ''}
    <details class="odds"><summary>Ver probabilidades</summary>${PACK_K.map(k => `<b>${PACKS[k].name}</b><ul>${PACK_ODDS[k].map(([l, p]) => `<li><span>${l}</span><span>${p === '' ? '' : p + '%'}</span></li>`).join('')}</ul>`).join('')}
    <p class="small mute">Solo salen jugadores libres, nunca los de otro equipo. Con la plantilla llena (${SQ_MAX}), el jugador va a tu baúl (máx. ${BAUL_MAX}, 72 h): fíchalo haciendo hueco o véndelo al 80 %. Si el baúl también está lleno, se vende solo al 80 %. Los sobres se pagan con tokens o dinero del juego, nunca con dinero real.</p></details></section>`;
}

/* ---------- ruleta diaria: 1 tirada gratis al día y hasta 5 más por 2 tokens (oro 4 %, desde el 9 dic 2026) (nunca dinero real) ---------- */
const RUL = [
  { s: '0,5 M€', n: 'Medio millón', img: 3, w: 21, k: 'dinero', v: .5 },
  { s: '1 TOKEN', n: '1 token', img: 5, w: 15, k: 'tokens', v: 1 },
  { s: 'FORMA', n: 'Bono de forma', img: 7, w: 12, k: 'bono', it: 'forma' },
  { s: '1 M€', n: '1 millón', img: 3, w: 15, k: 'dinero', v: 1 },
  { s: 'CURA', n: 'Bono de curación', img: 8, w: 8, k: 'bono', it: 'cura' },
  { s: '3 TOKENS', n: '3 tokens', img: 6, w: 5, k: 'tokens', v: 3 },
  { s: 'ENTRENO', n: 'Entreno extra', img: 9, w: 8, k: 'bono', it: 'entreno' },
  { s: '3 M€', n: '3 millones', img: 4, w: 6, k: 'dinero', v: 3 },
  { s: 'PLATA', n: 'Sobre de plata', img: 10, w: 6, k: 'vale', p: 'plata' },
  { s: 'ORO', n: 'Sobre de oro', img: 11, w: 4, k: 'vale', p: 'oro' }
];
const RUL_COST = 2, RUL_MAXPAID = 5, RUL_SL = 360 / RUL.length, RUL_W = RUL.reduce((a, p) => a + p.w, 0);
const RUL_TXT = { dinero: 'Ya está en tu caja.', tokens: 'Ya están en tu saldo de tokens.', bono: 'Se usa solo, gratis, en lugar de tokens.', vale: 'Ábrelo gratis en Mercado → Sobres.' };
const RUL_BULB = [0, 15.5, 32.8, 49.4, 66.1, 80.6, 96.5, 113.2, 129.5, 146.7, 163.1, 181.1, 198.5, 214, 230.9, 247.7, 263.3, 278.4, 293.7, 310.7, 327.3, 343.9];
const rulImg = n => `img/ruleta/r${n}.webp`;
const rulState = t => { const r = (t && t.ruleta) || {}, td = r.d === today(); return { freeOk: !(td && r.free), paid: td ? r.paid || 0 : 0 }; };
const rulUnder = rot => Math.floor(((360 - rot % 360) % 360 + 360) % 360 / RUL_SL) % RUL.length;
const rulEase = t => 1 - Math.pow(1 - t, 4);
const rulAngle = m => m.phase === 'spin' ? m.from + (m.to - m.from) * rulEase(Math.min(1, (Date.now() - m.t0) / m.dur)) : (m.phase === 'won' ? m.to : (S.rulRot ?? -18));
let RUL_SVG = '';
function rulDisc() {
  if (RUL_SVG) return RUL_SVG;
  const R = 152, pt = (a, r) => [200 + r * Math.sin(a * Math.PI / 180), 200 - r * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(1));
  const fill = i => i === 9 ? ['#ff5a74', '#a3112f'] : i === 8 ? ['#eef2f8', '#7c8aa2'] : i % 2 ? ['#25c486', '#07603f'] : ['#3d74ff', '#10297a'];
  let defs = '', body = '';
  RUL.forEach((p, i) => {
    const [a, b] = fill(i), a0 = i * RUL_SL, [x0, y0] = pt(a0, R), [x1, y1] = pt(a0 + RUL_SL, R);
    defs += `<radialGradient id="rlg${i}" cx="200" cy="200" r="${R}" gradientUnits="userSpaceOnUse"><stop offset=".15" stop-color="${b}"/><stop offset=".7" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
    body += `<path d="M200 200L${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}Z" fill="url(#rlg${i})"/><g transform="rotate(${a0 + RUL_SL / 2} 200 200)"><image href="${rulImg(p.img)}" x="170" y="88" width="60" height="60"/><text x="200" y="78" text-anchor="middle" class="rl-lab" font-size="${p.s.length > 6 ? 14 : 17}" fill="${i === 8 ? '#1b2537' : '#fff'}" stroke="rgba(0,0,0,.45)" stroke-width="${i === 8 ? 0 : 2.2}" paint-order="stroke">${p.s}</text></g>`;
  });
  RUL.forEach((p, i) => { const [x, y] = pt(i * RUL_SL, R); body += `<line x1="200" y1="200" x2="${x}" y2="${y}" stroke="#f9d97c" stroke-width="2.4"/>`; });
  return RUL_SVG = `<defs>${defs}</defs>${body}<circle cx="200" cy="200" r="${R - 1}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="6"/>`;
}
function rulWheel(rot, big, fast) {
  const ph = -((Date.now() % 1200) / 1000).toFixed(2);
  const bulbs = RUL_BULB.map((a, i) => `<circle class="rl-b" style="animation-delay:${(ph - (i % 3) * .4).toFixed(2)}s" cx="${(200 + 167.5 * Math.sin(a * Math.PI / 180)).toFixed(1)}" cy="${(200 - 167.5 * Math.cos(a * Math.PI / 180)).toFixed(1)}" r="11"/>`).join('');
  return `<div class="rl-wheel${big ? ' big' : ''}${fast ? ' fast' : ''}" aria-hidden="true">
    <svg class="rl-disc" viewBox="0 0 400 400"><g${big ? ' id="rl-disc"' : ''} transform="rotate(${rot.toFixed(2)} 200 200)">${rulDisc()}</g></svg>
    <img class="rl-ring" src="${rulImg(0)}" alt=""><svg class="rl-lights" viewBox="0 0 400 400"><defs><radialGradient id="rlb"><stop offset="0" stop-color="#fffbe6"/><stop offset=".35" stop-color="rgba(255,214,110,.9)"/><stop offset="1" stop-color="rgba(255,180,40,0)"/></radialGradient></defs>${bulbs}</svg>
    <img class="rl-hub" src="${rulImg(2)}" alt=""><img class="rl-ptr"${big ? ' id="rl-ptr"' : ''} src="${rulImg(1)}" alt=""></div>`;
}
/* ---------- recompensas de hoy: todo lo gratis del día en un sitio, para que nadie se lo deje ---------- */
// token diario (la racha se pierde si un día no entras)
const dailyTok = streak => streak % 7 === 0 ? 10 : 2; // desde el 10 dic 2026 (sí de Rifi): 2 al día y el 7.º día 10 + un vale de Sobre Oro (antes 1 y 3)
const streakNow = t => { const d = t.daily || {}; return d.d === today() ? d.streak || 1 : d.d === yesterday() ? (d.streak || 0) + 1 : 1; };
const streakTxt = (st, got) => { const k = ((st - 1) % 7) + 1, left = 7 - k; return `Racha: día ${k} de 7${got ? '' : ` (hoy +${dailyTok(st)})`}. ${left ? `Dentro de ${left} día${left > 1 ? 's' : ''} seguido${left > 1 ? 's' : ''}: +10 y un Sobre Oro gratis.` : 'Hoy toca el premio gordo: +10 y un Sobre Oro gratis.'}`; };
// cuánto da cada instalación y en cuántas temporadas se paga (con las jornadas de esta temporada; antes contaba 14 fijas)
function facIncHTML(k, l, cost) {
  const inc = E.FAC_INC[k]; if (!inc) return '';
  const per = k === 'tie' ? 'por jornada' : 'por partido en casa', n = k === 'tie' ? D.total : D.total / 2, now = inc[l], nx = l < 4 ? inc[l + 1] - inc[l] : 0;
  const back = nx ? (cost / ((nx - E.MANT.fac) * n)).toFixed(1).replace('.', ',') : '';
  return `<p class="facinc">${now ? `Ahora: <b>+${money(now)}</b> ${per}` : 'Aún no te da nada'}${nx ? `<br>Nivel ${l + 1}: <b>+${money(nx)}</b> más ${per} · se paga en ~${back} temporadas` : ''}</p>`;
}
function stadiumGainHTML(t, lvl, nextL) {
  const eco = E.ecoOf(D.myIdx, t, D.all, D.Sx), a = E.matchIncome({ ...eco, price: E.STADIUM[lvl].fair }, true, .5, false, false, .5), b = E.matchIncome({ ...eco, sl: lvl + 1, cap: nextL.cap, fair: nextL.fair, price: nextL.fair, fans: Math.round(eco.fans * (1 + .1 * (lvl + 1)) / (1 + .1 * lvl)) }, true, .5, false, false, .5);
  const g = (b.d.tix + b.d.bar + b.d.park) - (a.d.tix + a.d.bar + a.d.park), full = eco.fans * .85 > E.STADIUM[lvl].cap;
  return `<small class="facinc" style="display:block;white-space:normal">${g > .005 ? `Con tus ${eco.fans.toLocaleString('es-ES')} aficionados: <b>+${money(g)}</b> por partido en casa${g > 0 ? ` · se paga en ~${(nextL.cost / (g * D.total / 2)).toFixed(1).replace('.', ',')} temporadas` : ''}` : `Con ${eco.fans.toLocaleString('es-ES')} aficionados aún no llenas el estadio actual: amplía cuando se te quede pequeño.`}${full ? ' · ¡Tu estadio ya se llena!' : ''}</small>`;
}
// «revisa tu alineación»: pendiente si un titular está por debajo del 80 % sin recargar o no está disponible
function linTodo(t) {
  const nx = myNext(); if (!nx || nx.live) return [];
  try {
    const ctx = D.ctx(t), lin = E.resolveLineup(t, ctx), key = D.Sx + ':' + D.nextMd;
    const bad = lin.xi.filter(id => id && ((cond(id) < 80 && (t.boost || {})[id] !== key) || status(id))).length;
    const na = newAuctions();
    return [{ k: 'lin', ico: '📋', n: 'Alineación para la jornada ' + nx.md, d: bad ? bad + ' titular' + (bad > 1 ? 'es' : '') + ' cansado' + (bad > 1 ? 's' : '') + ' o de baja' : 'Todo listo', done: !bad, act: 'go', arg: 'equipo:xi', btn: 'Revisar' },
      { k: 'auc', ico: '🔨', n: 'Subastas nuevas', d: na ? na + ' desde la última vez que miraste' : 'Nada nuevo', done: !na, act: 'go', arg: 'mercado:subastas', btn: 'Ver' }];
  } catch (e) { return []; }
}
function dailyList(t) {
  const st = streakNow(t), tokDone = (t.daily || {}).d === today();
  return [
    { k: 'tok', ico: '💎', n: 'Token diario' + (tokDone ? '' : ' · +' + dailyTok(st)), d: streakTxt(st, tokDone), done: tokDone, act: 'daily', arg: '', btn: 'Recoger' },
    { k: 'kit', ico: '🎁', n: 'Botiquín', d: `+${KIT_DAY.forma} bonos de forma ⚡ y +${KIT_DAY.cura} curación ✚`, done: t.botiq === today(), act: 'botiq', arg: '', btn: 'Recoger' },
    { k: 'pack', ico: '🃏', n: 'Sobre bronce gratis', d: 'Jugador, dinero o un token', done: !packState(t).freeOk, act: 'pack', arg: 'bronce:free', btn: 'Abrir' },
    { k: 'packp', ico: '🥈', n: 'Sobre plata gratis', d: '2 premios: jugador de 75-82, promesa, dinero, tokens o bono', done: !packState(t).freePOk, act: 'pack', arg: 'plata:free', btn: 'Abrir' },
    { k: 'rul', ico: '🎡', n: 'Tirada gratis de la ruleta', d: 'Dinero, tokens, bonos o un sobre de oro', done: !rulState(t).freeOk, act: 'rulopen', arg: '', btn: 'Girar' },
    { k: 'train', ico: '🏋', n: 'Entrenamiento', d: 'Experiencia para tus jugadores', done: t.lastTrain === today(), act: 'go', arg: 'equipo:train', btn: 'Entrenar' },
    ...(rojaIsDay() ? [{ k: 'roja', ico: '🟥', n: 'Tarjeta Roja', d: 'Solo los viernes: 1 partida gratis', done: rojaToday(t).n > 0, act: 'mini', arg: 'roja', btn: 'Jugar' }] : []),
    { k: 'pen', ico: '🥅', n: 'Reto de penaltis', d: '5 tiros: +1 token al 4.º gol y +1 al 5.º', done: !!(t.reto && t.reto.d === today() && t.reto.k.length >= 5), act: 'retoopen', arg: '', btn: 'Tirar' },
    ...linTodo(t)
  ];
}
const DL_SHORT = { roja: 'Roja', pen: 'Penaltis', tok: 'Token', kit: 'Botiquín', pack: 'Bronce', packp: 'Plata', rul: 'Ruleta', train: 'Entreno', lin: 'Once', auc: 'Subastas' };
const DL_IMG = { lin: 'ui/pizarra', auc: 'ui/mazo', tok: 'ruleta/r5', kit: 'ruleta/r8', pack: 'ui/sobre-bronce', packp: 'ui/sobre-plata', rul: 'ruleta/r2', train: 'ruleta/r9', pen: 'ui/diana', roja: 'roja/roja' };
// «Tu día»: una tira de iconos; los pendientes brillan y se recogen con un toque, los hechos quedan marcados
function dailyHTML() {
  const L = dailyList(D.my), left = L.filter(x => !x.done).length, al = alertsList(), st = streakNow(D.my), tokDone = (D.my.daily || {}).d === today();
  const alHTML = al.length ? `<ul class="small dl-al">${al.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
  const badge = x => x.k === 'tok' && !x.done ? `<em>+${dailyTok(st)}</em>` : x.k === 'auc' && !x.done ? `<em>${newAuctions()}</em>` : '';
  const tile = x => `<button class="dl-t2 ${x.done ? 'ok' : 'on'}" ${x.done ? 'data-act="toastmsg"' : `data-act="${x.act}"`} data-arg="${x.done ? esc(x.n + ' · ' + x.d) : x.arg}" title="${esc(x.n + ' · ' + x.d)}" aria-label="${esc(x.n)}${x.done ? ', hecho' : ', pendiente'}"><span class="dl-ic">${DL_IMG[x.k] ? `<img src="img/${DL_IMG[x.k]}.webp" alt="">` : x.ico}${badge(x)}${x.done ? '<i>✓</i>' : ''}</span><span class="dl-lb">${DL_SHORT[x.k] || x.n}</span></button>`;
  return `<section class="panel daily"><div class="ph"><h3>${hI('cofre')}Tu día</h3><span class="tag ${left ? '' : 'sus'}">${left ? left + ' pendiente' + (left > 1 ? 's' : '') : 'Todo hecho'}</span></div>
    <div class="dl-strip">${L.map(tile).join('')}</div><p class="small mute dl-hint">${left ? 'Toca los iconos que brillan para recogerlos.' : 'Mañana hay más recompensas.'} ${tokDone ? streakTxt(st, true) : ''} <button class="linkb" data-act="help">¿Qué es cada cosa?</button></p>${alHTML}</section>`;
}
function rulCard() {
  const st = rulState(D.my);
  return `<section class="panel rl-card"><div class="rl-mini">${rulWheel(S.rulRot ?? -18, false, false)}</div><div class="rl-ci"><h3>Ruleta diaria</h3><p class="small mute">${st.freeOk ? 'Tienes una tirada <b>gratis</b> hoy: dinero, tokens, bonos o un sobre de oro.' : `Gratis ya usada (vuelve mañana). Extra: ${RUL_COST} ${IC.gem}, te quedan ${RUL_MAXPAID - st.paid} hoy.`}</p><button class="btn y" data-act="rulopen">${st.freeOk ? '¡Girar gratis!' : 'Abrir la ruleta'}</button></div></section>`;
}
function rulModal(m) {
  const st = rulState(D.my), spin = m.phase === 'spin', won = m.phase === 'won', p = m.win != null ? RUL[m.win] : null;
  const ago = won ? -((Date.now() - (m.tw || Date.now())) / 1000).toFixed(2) : 0;
  const stat = spin ? 'Girando…<small>&nbsp;</small>' : won ? `${p.p === 'oro' ? '¡¡Premio gordo!!' : 'Te ha tocado'}<small>${esc(p.n)}</small>` : st.freeOk ? `Tirada gratis lista<small>Una gratis al día · hasta ${RUL_MAXPAID} más por ${RUL_COST} tokens</small>` : `Gratis ya usada hoy<small>${st.paid >= RUL_MAXPAID ? 'Ya no quedan tiradas extra hoy: vuelve mañana' : `Te quedan ${RUL_MAXPAID - st.paid} tiradas extra por ${RUL_COST} tokens`}</small>`;
  const dis = c => c ? ' aria-disabled="true"' : '';
  const winCard = won ? `<div class="rl-win${p.p === 'oro' ? ' jack' : ''}" style="animation-delay:${ago}s"><div class="rl-rays" style="animation-delay:${ago}s"></div><img src="${rulImg(p.img)}" alt="" style="animation-delay:${ago}s,${(ago + 1).toFixed(2)}s"><h2>${esc(p.n)}</h2><p>${RUL_TXT[p.k]}</p><button class="btn y" data-act="rulok">¡Recoger!</button></div>` : '';
  return `<div class="ov rl-ov" data-act="ovclose"><div class="rl-sheet sheet-rl" role="dialog" aria-modal="true" aria-label="Ruleta diaria">
    <div class="rl-top"><h2>Ruleta <span>diaria</span></h2><span class="rl-tok">${IC.gem}${D.tok(D.myIdx)}</span><button class="rl-x" data-act="close" aria-label="Cerrar">${IC.x}</button></div>
    ${rulWheel(rulAngle(m), true, spin)}
    <div class="rl-status" aria-live="polite">${stat}</div>
    <div class="rl-btns"><button class="rl-free" data-act="rulspin" data-arg="free"${dis(spin || !st.freeOk)}>Tirar gratis<small>${st.freeOk ? 'disponible' : 'vuelve mañana'}</small></button><button class="rl-paid" data-act="rulspin" data-arg="tok"${dis(spin || st.paid >= RUL_MAXPAID || D.tok(D.myIdx) < RUL_COST)}>Tirar · ${RUL_COST} ${IC.gem}<small>${RUL_MAXPAID - st.paid} de ${RUL_MAXPAID} hoy</small></button></div>
    <details class="odds rl-odds"><summary>Premios y probabilidades</summary><ul>${RUL.map(x => `<li><span><img src="${rulImg(x.img)}" alt="" width="26" height="26"> ${esc(x.n)}</span><span>${Math.round(x.w / RUL_W * 100)}%</span></li>`).join('')}</ul><p class="small mute">Todas las casillas miden igual, pero cada premio tiene su probabilidad. El premio se decide y se guarda antes de girar. Se paga con tokens del juego, nunca con dinero real.</p></details>
    ${winCard}</div></div>`;
}
let rulAC = null;
const rulBeep = (f, d, type = 'triangle', g0 = .1, at = 0) => { try { rulAC = rulAC || new (window.AudioContext || window.webkitAudioContext)(); const o = rulAC.createOscillator(), g = rulAC.createGain(), t = rulAC.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(rulAC.destination); o.start(t); o.stop(t + d + .01); } catch (e) { /* sin sonido */ } };
function rulLoop() {
  const m = S.modal; if (!m || m.type !== 'ruleta' || m.phase !== 'spin') return;
  const rot = rulAngle(m), d = document.getElementById('rl-disc'); if (d) d.setAttribute('transform', `rotate(${rot.toFixed(2)} 200 200)`);
  const u = rulUnder(rot);
  if (u !== m.last) { m.last = u; rulBeep(1500, .05); const ptr = document.getElementById('rl-ptr'); if (ptr) { ptr.classList.add('kick'); setTimeout(() => ptr.classList.remove('kick'), 70); } }
  if (Date.now() - m.t0 >= m.dur) { m.phase = 'won'; m.tw = Date.now(); S.rulRot = m.to % 360; rulCelebrate(m.win); render(); return; }
  requestAnimationFrame(rulLoop);
}
function rulCelebrate(i) {
  const jack = RUL[i].p === 'oro', big = jack || i >= 5;
  [523, 659, 784, big ? 1047 : 0].forEach((f, k) => f && rulBeep(f, .25, 'square', .05, k * .11));
  try { navigator.vibrate && navigator.vibrate(jack ? [80, 60, 80, 60, 200] : 60); } catch (e) { /* sin vibración */ }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let cv = document.getElementById('rl-fx'); if (!cv) { cv = document.createElement('canvas'); cv.id = 'rl-fx'; document.body.appendChild(cv); }
  const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight, cx = cv.getContext('2d'); cv.width = W * dpr; cv.height = H * dpr;
  const cols = jack ? ['#ffd54a', '#fff3b0', '#f2a81d', '#ffffff'] : ['#ffd54a', '#3d74ff', '#25c486', '#ff5a74', '#ffffff'];
  let parts = [...Array(jack ? 260 : big ? 140 : 70)].map((_, k) => ({ x: W / 2, y: H * .42, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - .5) * .4, c: cols[k % cols.length], l: 0 }));
  const step = () => { cx.clearRect(0, 0, cv.width, cv.height); parts = parts.filter(p => p.l < 170 && p.y < H + 30);
    parts.forEach(p => { p.l++; p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; cx.save(); cx.translate(p.x * dpr, p.y * dpr); cx.rotate(p.a); cx.globalAlpha = Math.max(0, 1 - p.l / 170); cx.fillStyle = p.c; cx.fillRect(-p.r * dpr / 2, -p.r * dpr / 4, p.r * dpr, p.r * dpr / 2); cx.restore(); });
    if (parts.length) requestAnimationFrame(step); else cx.clearRect(0, 0, cv.width, cv.height); };
  requestAnimationFrame(step);
}
async function rulSpin(how) {
  const t = D && D.my, m0 = S.modal; if (!t || S.rulBusy || (m0 && m0.type === 'ruleta' && m0.phase === 'spin')) return;
  const st = rulState(t), paid = how === 'tok';
  if (!paid && !st.freeOk) return toast('La tirada gratis vuelve mañana');
  if (paid && st.paid >= RUL_MAXPAID) return toast(`Ya has hecho las ${RUL_MAXPAID} tiradas extra de hoy`);
  if (paid && D.tok(D.myIdx) < RUL_COST) return toast('No tienes tokens suficientes');
  S.rulBusy = true;
  rulBeep(1, .01, 'sine', .0001); // desbloquea el audio en iPhone dentro del toque
  try {
    const win = wpick(RUL.map((p, i) => [i, p.w])), p = RUL[win], td = today(), r = t.ruleta || {}, prev = r.d === td ? r : {};
    const ru = { d: td, free: !!prev.free || !paid, paid: (prev.paid || 0) + (paid ? 1 : 0) };
    let tok = t.tok || [], led = t.ledger || [];
    const items = { ...(t.items || {}) }, packs = { ...(t.packs || {}) };
    if (paid) tok = tokAdd({ tok }, -RUL_COST, 'Ruleta: tirada extra');
    if (p.k === 'dinero') led = ledgerAdd({ ledger: led }, p.v, 'Ruleta: premio');
    if (p.k === 'tokens') tok = tokAdd({ tok }, p.v, 'Ruleta: premio');
    if (p.k === 'bono') items[p.it] = (items[p.it] || 0) + 1;
    if (p.k === 'vale') packs.vale = { ...(packs.vale || {}), [p.p]: ((packs.vale || {})[p.p] || 0) + 1 };
    await saveTeam(t.id, { ruleta: ru, tok, ledger: led, items, packs });
    S.db.collection('ruleta').doc().set({ t: Date.now(), team: t.id, premio: win, paid }).catch(() => {});
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, from = S.rulRot ?? -18, land = win * RUL_SL + RUL_SL * (.18 + rnd() * .64);
    const to = from + 360 * (reduce ? 2 : 7) + (((360 - land) - from % 360) % 360 + 360) % 360;
    S.modal = { type: 'ruleta', phase: 'spin', from, to, t0: Date.now(), dur: reduce ? 1500 : 5600, win, last: rulUnder(from) };
    render(); requestAnimationFrame(rulLoop);
  } catch (e) { console.warn('ruleta', e); } finally { S.rulBusy = false; }
}

/* ---------- cartas especiales: Leyendas y Héroes ---------- */
const ESP_N = { ley: 'Leyenda', her: 'Héroe' }, ESP_MAX = { ley: 3, her: 5 }, ESP_MIN = { ley: 60, her: 30 };
const espOf = id => E.espOf(id);
const espCount = (t, k) => (t && t.squad || []).filter(id => espOf(id) === k).length;
const espFull = (t, id) => { const k = espOf(id); return !!k && espCount(t, k) >= ESP_MAX[k]; };
const FLAG = window.FLAGS || {};
const flag = c => FLAG[c] ? `<svg class="flag" viewBox="0 0 30 20" role="img" aria-label="${c}">${FLAG[c]}</svg>` : '';
const POS_N = { DC: 'Delantero', MCO: 'Mediapunta', EI: 'Extremo izq.', ED: 'Extremo der.', DFC: 'Central', POR: 'Portero', MC: 'Medio', MCD: 'Pivote', LI: 'Lateral izq.', LD: 'Lateral der.' };
/* ---------- cartas de jugador (diseño propio, sin caras): espalda de la camiseta con apellido y dorsal, marco según la rareza ---------- */
// rarezas: base (normal), crack (media de base 86+, como el crack de los sobres; el entreno no cambia la rareza), her (héroe), ley (leyenda)
const TIER_N = { base: '', crack: 'Crack', her: 'Héroe', ley: 'Leyenda' };
const cardTier = id => { const k = espOf(id); return k === 'ley' ? 'ley' : k === 'her' ? 'her' : E.player(id).base >= 86 ? 'crack' : 'base'; };
// dorsales: los clásicos por puesto para los mejores de cada plantilla (1 portero, 4-5 centrales, 9 delantero, 10 mediapunta…) y el resto libres por orden
const DOR_PREF = { POR: [1, 13, 25, 31], LD: [2, 12, 22], LI: [3, 15, 26], DFC: [4, 5, 15, 24, 6, 32], MCD: [6, 16, 18], MC: [8, 14, 16, 18, 20], MCO: [10, 20, 21], ED: [7, 17, 19], EI: [11, 17, 19], DC: [9, 19, 21, 23] };
const dorCache = {};
function dorsals(t) {
  const key = t.id + ':' + t.squad.join(','); if (dorCache[t.id] && dorCache[t.id].key === key) return dorCache[t.id].map;
  const map = {}, used = new Set(), ids = [...t.squad].sort((a, b) => E.player(b).base - E.player(a).base || (a < b ? -1 : 1));
  for (const id of ids) { const pr = DOR_PREF[E.player(id).pos] || []; let n = pr.find(x => !used.has(x)); if (n == null) { n = 2; while (used.has(n)) n++; } used.add(n); map[id] = n; }
  dorCache[t.id] = { key, map }; return map;
}
const dorsalOf = (id, t) => t && t.squad && t.squad.includes(id) ? dorsals(t)[id] : (DOR_PREF[E.player(id).pos] || [99])[0];
// espalda de la camiseta: apellido arriba y dorsal grande (sin cara ni parecido con nadie)
function jerseyBack(c1, c2, num, name) {
  const lite = /^#(f|e|d)/i.test(c1), ink = c2.toLowerCase() === c1.toLowerCase() ? (lite ? '#111' : '#fff') : c2, edge = lite ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.35)';
  const nfs = name ? Math.min(13, 118 / Math.max(4, name.length)) : 0;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30 8 9 19l7 20 8-4v57h52V35l8 4 7-20-21-11c-3 5-11 8-20 8s-17-3-20-8z" fill="${c1}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/><path d="M30 8c3 5 11 8 20 8s17-3 20-8" fill="none" stroke="${ink}" stroke-width="2.4" opacity=".8"/><path d="M24 35V92M76 35V92" stroke="${ink}" stroke-width="1.4" opacity=".25"/>${name ? `<text x="50" y="36" text-anchor="middle" font-family="Big Shoulders Display,Barlow Condensed,Arial Narrow,sans-serif" font-weight="900" font-size="${nfs.toFixed(1)}" letter-spacing=".6" fill="${ink}" stroke="${c1}" stroke-width="1.2" paint-order="stroke">${esc(name.toUpperCase())}</text>` : ''}<text x="50" y="${name ? 80 : 76}" text-anchor="middle" font-family="Big Shoulders Display,Barlow Condensed,Arial Narrow,sans-serif" font-weight="900" font-size="${name ? 40 : 50}" fill="${ink}" stroke="${c1}" stroke-width="2.4" paint-order="stroke">${num}</text></svg>`;
}
// tamaños: xs (filas: subastas, plantilla, libres), md (sobres), lg (ficha)
function pcard(id, t, size = 'xs', o) {
  const p = E.player(id); if (o == null) o = ovrOf(id, t); const tier = cardTier(id), gk = p.pos === 'POR';
  const [c1, c2] = t ? (gk ? ['#facc15', '#111111'] : t.colors) : tier === 'ley' ? ['#e0ac2b', '#241703'] : tier === 'her' ? ['#2f7bf0', '#ffffff'] : tier === 'crack' ? ['#13a26c', '#ffffff'] : ['#5b6b94', '#ffffff'];
  const sn = surname(p.name), big = size !== 'xs', nfs = sn.length <= 9 ? 11 : sn.length <= 12 ? 9.4 : sn.length <= 15 ? 8 : 6.8;
  const cr = t ? `<span class="pc-cr">${crest(t, 40)}</span>` : big ? `<span class="pc-cr pc-free">${flag(p.nat)}</span>` : '';
  return `<div class="pc pc-${tier} pc-${size}" role="img" aria-label="${esc(p.name)}, ${o}, ${p.pos}${TIER_N[tier] ? ', ' + TIER_N[tier] : ''}"><i class="pc-b"></i><div class="pc-in"><i class="pc-fx"></i>
    <span class="pc-o"><b>${o}</b><small>${p.pos}</small></span>${cr}<span class="pc-sh">${jerseyBack(c1, c2, dorsalOf(id, t), big ? sn : '')}</span>
    ${big ? `<span class="pc-ft">${flag(p.nat)}${p.nat}<i>·</i>${E.age(p, D.Sx)} años</span>` : ''}${TIER_N[tier] && big ? `<span class="pc-tag">${TIER_N[tier]}</span>` : ''}</div></div>`;
}
// las tarjetas viejas de héroe/leyenda pasan a la carta nueva (mismo sitio, mismo tamaño aproximado)
function espCard(id, cls = '', o) {
  if (!espOf(id)) return '';
  const own = D && D.teams ? ownerOf(id) : null, size = cls === 'xs' ? 'xs' : cls === 'mid' ? 'lg' : 'md';
  return pcard(id, own, size, o);
}
const LAUREL = '<svg class="lau" viewBox="0 0 60 26" aria-hidden="true"><g fill="#ffcf4a" stroke="#8a5a06" stroke-width=".6"><path d="M30 24C20 23 10 17 6 6c6 4 13 9 24 12z"/><path d="M30 24c10-1 20-7 24-18-6 4-13 9-24 12z"/><ellipse cx="11" cy="8" rx="2.4" ry="5" transform="rotate(-35 11 8)"/><ellipse cx="17" cy="13" rx="2.4" ry="5" transform="rotate(-50 17 13)"/><ellipse cx="49" cy="8" rx="2.4" ry="5" transform="rotate(35 49 8)"/><ellipse cx="43" cy="13" rx="2.4" ry="5" transform="rotate(50 43 13)"/></g></svg>';
const STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l3 7 7.5.6-5.7 4.9 1.8 7.3L12 17.4 5.4 21.3l1.8-7.3L1.5 9.1 9 8.5z" fill="#dbeeff" stroke="#4d8fe6" stroke-width="1"/></svg>';
const espBadge = id => { const k = espOf(id); return k ? `<span class="espb espb-${k}">${ESP_N[k]}</span>` : ''; };
const espBusy = () => new Set(Object.values(S.auctions).filter(a => a.status === 'open').map(a => a.pid));
const espFree = (k, extra) => { const busy = espBusy(); return E.ESP[k].filter(id => !D.owned.has(id) && !busy.has(id) && !(extra && extra.has(id))); };
/* subastas especiales: un héroe cada 3 días (de 12:00 a 12:00) y una leyenda cada domingo a las 20:00 durante 24 h */
function espSlots(now = Date.now()) {
  const out = [], d = new Date(now);
  const h = new Date(d); h.setHours(12, 0, 0, 0); if (now < h.getTime()) h.setDate(h.getDate() - 1);
  const hDay = Math.floor((h.getTime() - h.getTimezoneOffset() * 60000) / DAY);
  if (hDay % 3 === 0) out.push({ k: 'her', id: 'esp-her-' + hDay, start: h.getTime(), end: h.getTime() + DAY });
  const l = new Date(d); l.setHours(20, 0, 0, 0); l.setDate(l.getDate() - ((l.getDay() + 7) % 7)); if (l.getTime() > now) l.setDate(l.getDate() - 7);
  const lDay = Math.floor((l.getTime() - l.getTimezoneOffset() * 60000) / DAY);
  if (now < l.getTime() + DAY) out.push({ k: 'ley', id: 'esp-ley-' + lDay, start: l.getTime(), end: l.getTime() + DAY });
  return out;
}
async function ensureSpecialAuctions(now = Date.now()) {
  if (!D || !S.canWrite || !S.cfg || !S.cfg.started || D.done) return;
  for (const sl of espSlots(now)) {
    if (now < sl.start || now >= sl.end) continue;
    if (S.auctions[sl.id] || (ensureSpecialAuctions.tried || {})[sl.id]) continue;
    (ensureSpecialAuctions.tried = ensureSpecialAuctions.tried || {})[sl.id] = 1;
    const ref = S.db.doc('subastas/' + sl.id), l = await ref.acquire({ holder: S.me || 'x', ttlMs: 10000 }); if (!l.acquired) continue;
    if ((await ref.get()).data()?.pid) continue;
    const uref = S.db.doc('especiales/s' + D.Sx), used = new Set(((await uref.get()).data() || {}).used || []);
    let pool = espFree(sl.k, used); if (!pool.length) pool = espFree(sl.k); if (!pool.length) continue;
    const r = E.rng(sl.id + S.cfg.seed), pid = pool[Math.floor(r() * pool.length)];
    await ref.set({ id: sl.id, pid, seller: null, kind: sl.k === 'ley' ? 'leyenda' : 'heroe', min: ESP_MIN[sl.k], ends: sl.end, bids: [], status: 'open', t: Date.now() });
    await uref.set({ used: [...used, pid] });
  }
}
const bidCost = a => a && a.kind === 'leyenda' ? 2 : 1;
/* el amigo que va último en la liga puja por leyendas con un 10% de descuento */
const lastHuman = () => { if (!D || !D.table) return null; const hs = D.table.filter(r => D.teams[r.t] && D.teams[r.t].owner); return hs.length >= 2 ? D.teams[hs[hs.length - 1].t] : null; };
const espPrice = (a, team, amt) => a.kind === 'leyenda' && !a.seller && lastHuman() && lastHuman().id === team.id ? E.r1(amt * .9) : amt;
/* premios de campeón: la liga da a elegir una leyenda entre 3; la Champions, un héroe */
function espClaims() {
  if (!D || !D.my) return [];
  const t = D.my, got = t.esp || {}, out = [];
  for (const tr of trophies(D.myIdx)) {
    if (tr.k !== 'liga' && tr.k !== 'champions') continue;
    const key = tr.k + tr.Sx; if (got[key]) continue;
    const k = tr.k === 'liga' ? 'ley' : 'her', pool = espFree(k), r = E.rng('premio' + key + S.cfg.seed), opts = [];
    const p2 = pool.slice(); while (p2.length && opts.length < (k === 'ley' ? 3 : 1)) opts.push(p2.splice(Math.floor(r() * p2.length), 1)[0]);
    if (opts.length) out.push({ key, k, Sx: tr.Sx, opts });
  }
  return out;
}
function espClaimHTML() {
  const cl = espClaims(); if (!cl.length) return '';
  const t = D.my, full = t.squad.length >= SQ_MAX;
  return cl.map(c => `<section class="panel esp-claim esp-claim-${c.k}"><h3>${c.k === 'ley' ? '🏆 Premio de campeón de liga' : '🏆 Premio de campeón de Champions'} · T${c.Sx}</h3>
    <p class="small mute">${c.k === 'ley' ? 'Elige una leyenda para tu plantilla.' : 'Un héroe se une a tu plantilla.'}${full ? ` <b class="neg-amt">Tienes la plantilla llena (${SQ_MAX}): libera o vende a alguien primero.</b>` : ''}${espCount(t, c.k) >= ESP_MAX[c.k] ? ` <b class="neg-amt">Ya tienes el máximo de ${ESP_N[c.k].toLowerCase()}s (${ESP_MAX[c.k]}).</b>` : ''}</p>
    <div class="esp-opts">${c.opts.map(id => `<div class="esp-opt">${espCard(id, 'sm')}<button class="btn y sm" data-act="espclaim" data-arg="${c.key}:${id}" ${full || espCount(t, c.k) >= ESP_MAX[c.k] ? 'disabled' : ''}>${c.k === 'ley' ? 'Elegir' : 'Recoger'}</button></div>`).join('')}</div></section>`).join('');
}
async function espClaim(arg) {
  const [key, pid] = arg.split(':'), t = D.my, c = espClaims().find(x => x.key === key);
  if (!t || !c || !c.opts.includes(pid) || t.squad.length >= SQ_MAX || espCount(t, c.k) >= ESP_MAX[c.k] || D.owned.has(pid)) return toast('No se puede recoger ahora');
  if (!(await lockPlayer(pid))) return toast('Inténtalo en unos segundos');
  await saveTeam(t.id, { squad: [...t.squad, pid], esp: { ...(t.esp || {}), [key]: pid }, ledger: ledgerAdd(t, 0, 'Premio de campeón: ' + E.player(pid).name) });
  S.modal = { type: 'espwin', pid }; render();
}

/* ampliación de la liga (sí de Rifi, 10 dic 2026): en la T2 la Liga de los Panas pasa de 8 a 14 equipos, a ida y vuelta.
   Una sola vez, antes de la primera jornada de la T2: crea t8-t13 para la IA con plantillas de jugadores inventados
   (once de ~85-86, como la parte baja de los 8 que ya había) y después pone n = 14. Quien coja uno recibe la bienvenida. */
const EXPAND = { seed: '8qq2bt7z', season: 2, from: 8, n: 14, lvl: [84, 84.5, 85, 85, 85.5, 86] };
const WELCOME = { cash: 120, tok: 15 };
const NEW_POS = ['POR', 'POR', 'DFC', 'DFC', 'DFC', 'DFC', 'LD', 'LD', 'LI', 'LI', 'MCD', 'MCD', 'MC', 'MC', 'MC', 'MCO', 'ED', 'EI', 'EI', 'DC', 'DC', 'DC'];
function newSquad(k, lvl) { // 22 jugadores inventados: el primero de cada puesto, titular (~lvl+1); los demás, ~lvl-4
  const r = E.rng('nuevo' + EXPAND.seed + k), seen = {};
  return NEW_POS.map((pos, j) => { const first = !seen[pos]; seen[pos] = 1; return 'e-' + EXPAND.season + '-N' + k + '-' + pos + '-' + j + '-' + Math.round(lvl + (first ? 1 : -4) + (r() * 4 - 2)); });
}
async function ensureExpand() {
  const c = S.cfg;
  if (!c || !c.started || !S.canWrite || c.seed !== EXPAND.seed || c.season !== EXPAND.season || c.n !== EXPAND.from) return false;
  if (Object.values(S.jor).some(d => d && d.season === EXPAND.season) || Date.now() >= c.firstKick - 60000) return false;
  if (ensureExpand.t && Date.now() - ensureExpand.t < 60000) return false; ensureExpand.t = Date.now();
  const ref = S.db.doc('liga/config'), l = await ref.acquire({ holder: S.me || 'x', ttlMs: 20000 }); if (!l.acquired) return false;
  const cf = (await ref.get()).data(); if (!cf || cf.n !== EXPAND.from || cf.season !== EXPAND.season) return false;
  const used = new Set(Object.values(S.teams).map(t => t && t.name));
  const pool = AI_NAMES.map((x, i) => [x, COLORS[i]]).sort((a, b) => E.hash(c.seed + a[0][0]) - E.hash(c.seed + b[0][0])).slice(EXPAND.from).filter(([[nm]]) => !used.has(nm));
  for (let i = EXPAND.from; i < EXPAND.n; i++) {
    const k = i - EXPAND.from + 1, tref = S.db.doc('equipos/t' + i); if ((await tref.get()).data()) continue;
    const [[nm, sh], col] = pool[k - 1];
    await write('equipos/t' + i, () => tref.set({ id: 't' + i, idx: i, name: nm, short: sh, colors: col, owner: null, squad: newSquad(k, EXPAND.lvl[k - 1]), lineup: null, tac: { ment: 'equ', press: 'med', est: 'mix' }, xp: {}, stadium: 0, ledger: [], lastTrain: '', lastScout: '', scouts: 0, nuevo: EXPAND.season }));
  }
  await write('liga/config', () => ref.update({ n: EXPAND.n, expanded: { from: EXPAND.from, season: EXPAND.season, t: Date.now() } }));
  return true;
}

/* fin de temporada: un día de descanso y la siguiente arranca sola */
/* plantillas reales para los equipos nuevos (sí de Rifi, 10 dic 2026): una sola vez y antes de la primera jornada de la T2, los jugadores inventados
   de t8-t13 se cambian por jugadores reales libres (los de antes más la lista nueva) repartidos en serpiente: 22 por equipo */
async function ensureRealSquads() {
  const c = S.cfg; if (!D || !S.canWrite || !c || c.seed !== EXPAND.seed || c.realSquads || c.n !== EXPAND.n || D.Sx !== EXPAND.season) return false;
  if (D.cur.length || Date.now() >= c.firstKick - 60000 || E.REAL.length < 400) return false; // espera a que esté la lista nueva de jugadores reales
  const nuevos = D.teams.slice(EXPAND.from); if (!nuevos.every(t => t.squad.every(id => /^e-2-N/.test(id)))) return false;
  const ref = S.db.doc('liga/config'), l = await ref.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 20000 }); if (!l.acquired) return false;
  const fresh = (await ref.get()).data(); if (!fresh || fresh.realSquads) return false;
  const owned = new Set(); D.teams.slice(0, EXPAND.from).forEach(t => { t.squad.forEach(id => owned.add(id)); (t.baul || []).forEach(b => owned.add(b.pid)); });
  Object.values(S.auctions || {}).filter(a => a.status === 'open').forEach(a => owned.add(a.pid));
  const pool = E.REAL.map(p => p.id).filter(id => !owned.has(id)), sq = E.draftFrom(pool, nuevos.length, c.seed + ':reales', D.Sx, 3);
  for (let k = 0; k < nuevos.length; k++) await saveTeam(nuevos[k].id, { squad: sq[k], lineup: null, xp: {} });
  await write('liga/config', () => ref.update({ realSquads: 1 })); return true;
}
/* escudos nuevos (10 dic 2026): una sola vez, cada equipo recibe el escudo de su nombre (los de los amigos, uno parecido a su club); luego cada uno lo cambia en Club */
const CREST_BY_ID = { t0: 'ancla', t2: 'toro', t3: 'aguila', t7: 'montes' };
const CREST_BY_WORD = [['Volcán', 'volcan'], ['Mareas', 'mareas'], ['Tritón', 'triton'], ['Ámbar', 'ambar'], ['Cobalto', 'cobalto'], ['Tormenta', 'tormenta'], ['Norte', 'norte'], ['Olivo', 'olivo'], ['Halcones', 'halcon'], ['Acero', 'acero'], ['Faro', 'faro'], ['Lince', 'lince'], ['Relámpago', 'tormenta'], ['Sierra', 'montes'], ['Arena', 'escorpion'], ['Brisa', 'mareas']];
async function ensureCrests() {
  const c = S.cfg; if (!D || !S.canWrite || !c || c.seed !== EXPAND.seed || c.crests || c.n !== EXPAND.n) return false;
  const ref = S.db.doc('liga/config'), l = await ref.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 15000 }); if (!l.acquired) return false;
  const fresh = (await ref.get()).data(); if (!fresh || fresh.crests) return false;
  const used = new Set(D.teams.map(t => t.crestImg).filter(Boolean));
  for (const t of D.teams) {
    if (t.crestImg) continue;
    const w = CREST_BY_ID[t.id] || (CREST_BY_WORD.find(([k]) => (t.name || '').includes(k)) || [])[1], img = w && 'img/escudos/' + w + '.webp';
    const pick = img && !used.has(img) ? img : CRESTS.slice(16).find(x => !used.has(x)); if (!pick) continue;
    used.add(pick); await saveTeam(t.id, { crestImg: pick });
  }
  await write('liga/config', () => ref.update({ crests: 1 })); return true;
}
async function priceIndexTick() {
  if (!D || !S.canWrite || D.Sx < 2) return false;
  const day = today(), cur = S.cfg.pidx || {}; if (cur.d === day) return false;
  const avg = D.teams.reduce((a, t, i) => a + D.fin(i).cash, 0) / Math.max(1, D.n), ref = S.cfg.pidxRef || Math.max(1, avg);
  const v0 = cur.v || 1, target = Math.min(2, Math.max(.8, avg / ref)), v = Math.round(Math.min(2, Math.max(.8, v0 * Math.min(1.05, Math.max(.95, target / v0)))) * 1000) / 1000;
  const ref2 = S.db.doc('liga/config'), l = await ref2.acquire({ holder: S.me || 'x' + Math.random(), ttlMs: 8000 }); if (!l.acquired) return false;
  const fresh = (await ref2.get()).data(); if (fresh && fresh.pidx && fresh.pidx.d === day) return false;
  await write('liga/config', () => ref2.update({ pidx: { d: day, v, avg: Math.round(avg * 10) / 10 }, ...(S.cfg.pidxRef ? {} : { pidxRef: Math.round(Math.max(1, avg) * 10) / 10 }) }));
  return true;
}
async function seasonRoll() {
  if (!D || !D.done || !S.canWrite || S.cfg.season !== D.Sx) return false;
  const next = restEnd(); if (Date.now() < next - 6 * 3600000) return false;
  if (C2()) { const st = c2(); if (!st || st.cup.champ == null || st.cl.champ == null || st.el.champ == null || st.sc.champ == null) return false; }
  else { const cs = cupState(), cl = clState(); if ((cs && cs.champ == null) || (cl && cl.champ == null)) return false; }
  await write('liga/config', () => S.db.doc('liga/config').update({ season: D.Sx + 1, firstKick: next, forcedAt: {} }));
  return true;
}
/* la IA hace hueco cuando gana una subasta con 23 o más: libera al peor (menos media) de la línea del que llega y cobra lo mismo que un humano al liberar */
const AI_ROOM = 28; // la IA libera a uno si gana una subasta con 28 o más (con el máximo de 30)
function aiDrop(t, pid) {
  const ln = lineOf(E.player(pid).pos), val = id => ovrOf(id, t) * 1000 + E.pval(id, D.Sx, (t.xp || {})[id] || 0);
  const c = t.squad.filter(id => !espOf(id) && lineOf(E.player(id).pos) === ln).sort((x, y) => val(x) - val(y)); // el de menos media (a igualdad, el de menos valor)
  return c[0] || null;
}
async function aiMakeRoom(t, pid) {
  if (t.squad.length < AI_ROOM) return t;
  const out = aiDrop(t, pid); if (!out) return t;
  const xp = { ...(t.xp0 || t.xp || {}) }; delete xp[out];
  const lin = t.lineup ? { ...t.lineup, xi: (t.lineup.xi || []).map(x => x === out ? null : x), bench: (t.lineup.bench || []).filter(x => x !== out) } : null;
  const v = E.r1(mval(out, D.Sx, (t.xp || {})[out] || 0) * relPct());
  const upd = { squad: t.squad.filter(x => x !== out), xp, lineup: lin, ledger: ledgerAdd(t, v, 'Liberado: ' + E.player(out).name) };
  await saveTeam(t.id, upd);
  return { ...t, ...upd };
}
async function settleAuctions() {
  const due = Object.values(S.auctions).find(a => a.status === 'open' && Date.now() > a.ends + 2000); if (!due) return false;
  const ref = S.db.doc('subastas/' + due.id); const l = await ref.acquire({ holder: S.me || 'x', ttlMs: 15000 }); if (!l.acquired) return true;
  const a = (await ref.get()).data(); if (!a || a.status !== 'open') return true;
  const byTeam = {}; [...(a.bids || []), ...aiBids(a)].forEach(b => { if (!byTeam[b.team] || b.amt > byTeam[b.team].amt) byTeam[b.team] = b; });
  const order = Object.values(byTeam).sort((x, y) => y.amt - x.amt);
  let winner = null;
  for (const b of order) { const tm = S.teams[b.team]; if (tm && D.fin(tm.idx).cash >= espPrice(a, tm, b.amt) && (tm.squad.length < SQ_MAX || (!tm.owner && aiDrop(tm, a.pid))) && !espFull(tm, a.pid)) { winner = { ...b, amt: espPrice(a, tm, b.amt) }; break; } }
  const seller = a.seller ? S.teams[a.seller] : null;
  if (winner && seller && !seller.squad.includes(a.pid)) winner = null;
  if (winner && !seller && D.owned.has(a.pid)) winner = null;
  if (winner) {
    let to = S.teams[winner.team];
    if (!to.owner) to = await aiMakeRoom(to, a.pid);
    const done = seller ? await movePlayer(seller, to, a.pid, winner.amt)
      : await saveTeams([to.id], ([t]) => !t || t.squad.includes(a.pid) || t.squad.length >= SQ_MAX ? null : [{ squad: [...t.squad, a.pid], ledger: ledgerAdd(t, -winner.amt, 'Subasta: ' + E.player(a.pid).name) }]);
    if (!done) winner = null;
  }
  await ref.set({ ...a, status: winner ? 'done' : 'void', winner: winner ? winner.team : null, price: winner ? winner.amt : null });
  return true;
}
// cuántos tienes por línea y dónde vas corto (portero 2, defensa 6, medio 6, ataque 4)
const NEED_MIN = { G: 2, D: 6, M: 6, A: 4 };
function needLines() { const c = { G: 0, D: 0, M: 0, A: 0 }; (D.my ? D.my.squad : []).forEach(id => c[lineOf(E.player(id).pos)]++); const n = {}; for (const k in c) n[k] = c[k] < NEED_MIN[k]; return { c, n }; }
const AFIL = [['', 'Todas'], ['G', 'Porteros'], ['D', 'Defensas'], ['M', 'Medios'], ['A', 'Delanteros'], ['need', 'Te hacen falta']];
function auctionsView() {
  const nl = needLines(), af = S.afil || '', fit = a => { const ln = lineOf(E.player(a.pid).pos); return !af || (af === 'need' ? nl.n[ln] : ln === af); };
  const list = Object.values(S.auctions), open = list.filter(a => a.status === 'open' && fit(a)).sort((a, b) => (espOf(b.pid) === 'ley') - (espOf(a.pid) === 'ley') || !!espOf(b.pid) - !!espOf(a.pid) || a.ends - b.ends), done = list.filter(a => a.status !== 'open').sort((a, b) => b.ends - a.ends).slice(0, 6);
  const row = a => { const p = E.player(a.pid), tb = topBid(a), lead = tb ? S.teams[tb.team] : null, mine = tb && D.my && tb.team === D.my.id, nb = nextBid(a), seller = a.seller ? S.teams[a.seller] : null;
    const k = p.esp, cost = bidCost(a), disc = k === 'ley' && !a.seller && D.my && lastHuman() && lastHuman().id === D.my.id;
    return `<div class="auc${k ? ' auc-' + k : ''}"><button class="prow" data-act="player" data-arg="${a.pid}"><span class="av">${pcard(a.pid, seller, 'xs', ovrOf(a.pid, seller))}</span><span class="pname">${esc(p.name)} ${k ? flag(p.nat) : ''}<small>${k ? `${ESP_N[k]} · ${p.pos} · ${p.nat}` : `${stars(ovrOf(a.pid, seller))} · ${E.age(p, D.Sx)} años`} · ${seller ? 'Vende ' + esc(seller.name) : k ? 'Subasta especial' : 'Agente libre'}</small></span><span class="val">${tb ? money(tb.amt) : 'Salida ' + money(a.min)}</span><span class="ovr">${ovrOf(a.pid, seller)}</span></button>
    <div class="auc-b"><span class="small ${mine ? 'pos-amt' : 'mute'}">${posTag(p)} ${aucTag(a, seller)}${nl.n[lineOf(p.pos)] && (!seller || seller.id !== D.my?.id) ? '<span class="auc-tag need">Te hace falta</span>' : ''} ${tb ? (mine ? 'Vas ganando' : 'Gana ' + esc(lead ? lead.name : '?')) : 'Sin pujas'}${aiBids(a).length ? ' · <b class="ai-int">la IA está interesada</b>' : ''} · termina <b data-cd="${a.ends}">${cdText(a.ends)}</b></span>${D.my && (!seller || seller.id !== D.my.id) ? `<button class="btn sm y" data-act="bid" data-arg="${a.id}" ${mine ? 'disabled' : ''}>Pujar ${money(nb)} · ${cost} ${IC.gem}</button>` : ''}${disc ? '<span class="small pos-amt" style="flex-basis:100%">Vas último entre los amigos: si ganas, pagas un 10% menos.</span>' : ''}</div></div>`; };
  return `<div class="grid"><section class="panel"><div class="ph"><h3>${hI('mazo')}Subastas abiertas</h3><button class="infob" data-act="aucinfo" aria-expanded="${!!S.aucInfo}" aria-label="Cómo funcionan las subastas">ℹ️</button></div>${S.aucInfo ? `<ul class="facts aucinfo"><li>Cada día: cracks, titulares, promesas, gangas y jugadores que vende la IA</li><li>Héroe cada 3 días · Leyenda los domingos a las 20:00</li><li>1 ${IC.gem} por puja (2 en leyendas)</li><li>Puja de último minuto: +1 min</li><li>Precios del mercado: ×${PIDX().toFixed(2).replace('.', ',')} (se ajustan cada día según el dinero que haya en la liga)</li></ul>` : ''}<div class="chips">${AFIL.map(([k, l]) => `<button data-act="afil" data-arg="${k}" aria-pressed="${af === k}">${l}${k && k !== 'need' ? ' · ' + nl.c[k] : ''}</button>`).join('')}</div><div class="rows">${open.map(row).join('') || '<p class="mute">No hay subastas abiertas ahora.</p>'}</div></section>
  <section class="panel"><h3>Últimas cerradas</h3><ul class="ledger">${done.map(a => `<li><span>${esc(E.player(a.pid).name)}</span><b>${a.winner ? esc(S.teams[a.winner]?.name || '?') + ' · ' + money(a.price) : 'Sin comprador'}</b></li>`).join('') || '<li><span class="mute">Todavía ninguna.</span></li>'}</ul></section></div>`;
}
async function auctionMine(pid, mins = 30) {
  const t = D.my, v = mval(pid, D.Sx, t.xp?.[pid] || 0), min = espOf(pid) ? ESP_MIN[espOf(pid)] : E.r1(v * .6);
  if (Object.values(S.auctions).some(a => a.pid === pid && a.status === 'open')) return toast('Ya está en subasta');
  const ref = S.db.collection('subastas').doc();
  await write('subastas/' + ref.id, () => ref.set({ id: ref.id, pid, seller: t.id, min, mins, ends: Date.now() + mins * 60000, bids: [], status: 'open', t: Date.now() }));
  S.modal = null; S.view = 'mercado'; S.msub = 'subastas'; toast('En subasta ' + durTxt(mins)); render();
}

/* ---------- render ---------- */
function render() {
  const app = $('#app'), act = document.activeElement, aid = act?.id, val = act && act.tagName === 'INPUT' ? act.value : null; let sel = null; try { sel = act && act.tagName === 'INPUT' && act.type === 'text' ? [act.selectionStart, act.selectionEnd] : null; } catch (e) {}
  document.body.dataset.bg = bgFor();
  app.innerHTML = header() + '<main>' + body() + '</main>' + modal();
  if (aid) { const el = document.getElementById(aid); if (el) { if (val != null && el.tagName === 'INPUT') el.value = val; el.focus(); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
  const sb = document.querySelector('main .sub [aria-pressed=true]'); if (sb && sb.parentElement.scrollWidth > sb.parentElement.clientWidth) { const P = sb.parentElement; P.scrollLeft = Math.max(0, sb.offsetLeft - (P.clientWidth - sb.offsetWidth) / 2); }
  const sh = document.querySelector('.sheet');
  if (sh) { sh.onkeydown = e => trapTab(e, sh); if (!sh.contains(document.activeElement)) { const f = sh.querySelector('[data-foco]') || sh.querySelector('select,input,.btn,button:not(.x)') || sh.querySelector('.x'); f && f.focus({ preventScroll: true }); } }
}
function header() {
  const my = D?.my, cash = my ? D.fin(D.myIdx).cash : null;
  const title = my ? `<span>${crest(my, 38)}</span><span><b>${esc(my.name)}</b><small>Jornada ${Math.min(D.revealed.length + (D.live.length ? 1 : 0), D.total)} de ${D.total}</small></span>` : `<span><b>${esc(S.cfg?.name || 'Liga de Amigos')}</b><small>${D ? 'Temporada ' + D.Sx + ' · ' + D.n + ' equipos' : 'Fútbol manager entre amigos'}</small></span>`;
  const vales = D && D.my ? Object.values((D.my.packs || {}).vale || {}).reduce((a, n) => a + (n > 0 ? n : 0), 0) : 0, nRul = D && D.my && rulState(D.my).freeOk ? 1 : 0;
  const nDu = duIn().length, nDaily = D && D.my ? dailyList(D.my).filter(x => !x.done).length : 0;
  const nAuc = newAuctions() + vales + (D && D.my && packState(D.my).freeOk ? 1 : 0), tabs = D ? `<nav class="tabs">${[['inicio', 'Inicio'], ['equipo', 'Equipo'], ['liga', 'Liga'], ['mercado', 'Mercado'], ['club', 'Club']].map(([k, l]) => `<button data-act="view" data-arg="${k}" aria-current="${S.view === k}"><img class="nv" src="img/ui/nav-${k}.webp" alt="" aria-hidden="true">${l}${k === 'mercado' && nAuc ? `<span class="nbadge" aria-label="${nAuc} subastas nuevas">${nAuc}</span>` : ''}${k === 'inicio' && nDaily + nDu ? `<span class="nbadge" aria-label="${nDu ? nDu + ' retos sin contestar y ' : ''}${nDaily} recompensas de hoy sin recoger">${nDaily + nDu}</span>` : ''}</button>`).join('')}</nav>` : '';
  const upd = S.newVer ? `<div class="updbar" role="status"><span>🔄 Hay una versión nueva del juego.</span><button class="btn y sm" data-act="appupd">Actualizar</button></div>` : '';
  const err = S.snapErr ? `<div class="updbar err" role="alert"><span>⚠️ No llegan todos los datos de la liga (${esc(S.snapErr)}). Lo que ves puede no estar al día.</span><button class="btn y sm" data-act="reload">Recargar</button></div>` : '';
  return `${upd}${err}<header class="top"><div class="row"><div class="club">${title}</div>${cash != null ? `<button class="tokchip" data-act="go" data-arg="club:tok" aria-label="Tokens: ${D.tok(D.myIdx)}">${IC.gem}${D.tok(D.myIdx)}</button><div class="cash ${cash < 0 ? 'neg' : ''}" aria-label="Caja">${IC.coin}${money(cash)}</div>` : ''}</div>${tabs}</header>`;
}
function body() {
  if (S.loadErr) return `<div class="panel"><h2>No se puede abrir la liga</h2><p class="mute">${esc(S.loadErr)}</p></div>`;
  if (!S.cfgOk) return `<div class="boot">Cargando la liga…</div>`;
  if (!S.cfg || !S.cfg.started) return setupView();
  if (!D) return `<div class="boot">Cargando equipos…</div>`;
  return ({ inicio: homeView, equipo: teamView, liga: leagueView, mercado: marketView, club: clubView, mini: () => D.my ? miniView() : homeView(), due: () => D.my && duOn() ? dueView() : homeView() }[S.view] || homeView)();
}

/* ---------- crear liga ---------- */
function setupView() {
  const canCreate = S.owner;
  const tm = new Date(Date.now() + DAY), dv = tm.toISOString().slice(0, 10);
  return `${webPanel()}<div class="grid"><section class="panel"><h2>Crea vuestra liga</h2><p class="mute">Cada amigo coge un equipo. Los que queden libres los entrena la IA. Se juega un partido al día a la hora que elijas, con directo de 15 minutos.</p>
  ${canCreate ? `<form id="newleague" class="stackp"><div class="fields">
  <label class="f">Nombre de la liga<input type="text" id="lg-name" maxlength="30" value="Liga de los Panas"></label>
  <label class="f">Equipos<select id="lg-n">${[6, 8, 10, 12, 14, 16, 18, 20].map(n => `<option ${n === 8 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f">Hora del partido<input type="time" id="lg-hour" value="21:00"></label>
  <label class="f">Primera jornada<input type="date" id="lg-date" value="${dv}"></label></div>
  <p class="small mute">Las plantillas se reparten con un draft equilibrado entre ${E.REAL.length} futbolistas reales (valoraciones aproximadas). Si hacen falta más jugadores, se completan con canteranos.</p>
  <button class="btn y" type="submit">Crear liga y repartir jugadores</button></form>` : `<p class="note">El creador de esta página todavía no ha montado la liga. Cuando lo haga, aquí podrás elegir equipo.</p>`}</section>
  <section class="panel"><h3>Cómo funciona</h3><ul class="small"><li>Liga cada día a la misma hora; copa y Champions (contra clubes europeos de la IA) en días alternos, a otra hora.</li><li>Tras la última jornada hay un día de descanso y la siguiente temporada arranca sola.</li><li>Partidos en directo de ${Math.round(LIVE / 60000)} minutos: todos veis lo mismo a la vez, nadie puede adelantarlo y el resultado se decide mientras se juega.</li><li>Verlo en directo da +8% de posesión a tu equipo; jugar en casa también suma.</li><li>Alineación, táctica y suplentes antes de cada partido.</li><li>Cansancio, lesiones y sanciones que duran jornadas.</li><li>Entrenamiento diario, ojeador de promesas y mercado de fichajes.</li><li>Taquilla, salarios, premios y estadio ampliable.</li><li>Al acabar, nueva temporada: los jugadores envejecen y evolucionan.</li></ul></section></div>`;
}
async function createLeague(e) {
  e.preventDefault();
  const name = $('#lg-name').value.trim() || 'Liga de Amigos', n = +$('#lg-n').value, hour = $('#lg-hour').value || '21:00', date = $('#lg-date').value;
  const firstKick = new Date(date + 'T' + hour).getTime();
  if (!isFinite(firstKick)) return toast('Revisa la fecha y la hora');
  const seed = Math.random().toString(36).slice(2, 10);
  const squads = E.draft(n, seed);
  const shuffled = AI_NAMES.map((x, i) => [x, COLORS[i]]).sort((a, b) => E.hash(seed + a[0][0]) - E.hash(seed + b[0][0]));
  toast('Repartiendo jugadores…');
  try {
    await wipe();
    for (let i = 0; i < n; i++) {
      const [[nm, sh], col] = shuffled[i];
      await S.db.doc('equipos/t' + i).set({ id: 't' + i, idx: i, name: nm, short: sh, colors: col, owner: null, squad: squads[i], lineup: null, tac: { ment: 'equ', press: 'med', est: 'mix' }, xp: {}, stadium: 0, ledger: [], lastTrain: '', lastScout: '', scouts: 0 });
    }
    await S.db.doc('liga/config').set({ name, n, seed, season: 1, hour, firstKick, forcedAt: {}, started: true, createdBy: S.me, created: Date.now() });
    toast('Liga creada. Elige tu equipo.');
  } catch (err) { console.warn(err); toast('No se pudo crear la liga'); }
}
async function wipe() {
  for (const col of ['jornadas', 'ofertas', 'equipos', 'copa', 'champions', 'subastas', 'muro', 'ordenes', 'vivo', 'presencia', 'duelos', 'duelosp']) { const q = await S.db.collection(col).get(); for (const d of q.docs) await S.db.doc(col + '/' + d.id).delete(); }
  S.jor = {}; S.offers = {}; S.teams = {}; S.duelos = {};
}

/* ---------- inicio ---------- */
function myNext() {
  if (!D.my) return null;
  const i = D.myIdx;
  const liveDoc = D.live.find(d => d.m.some(m => m.h === i || m.a === i));
  if (liveDoc) return { live: true, doc: liveDoc, m: liveDoc.m.find(m => m.h === i || m.a === i) };
  if (D.done) return null;
  const md = Math.max(D.nextMd, D.revealed.length + 1);
  const pair = D.fx[md - 1]?.find(([h, a]) => h === i || a === i);
  return pair ? { live: false, md, h: pair[0], a: pair[1], at: kickAt(md) } : null;
}
/* Copa o Champions en directo con mi equipo: aviso en Inicio para entrar al directo */
function liveCompHTML() {
  if (!D.my) return '';
  const now = Date.now(), out = [];
  if (C2()) { const st = c2(); if (st) for (const R of st.rounds) { const doc = R.doc; if (!doc || !doc.m || now < doc.at || now >= doc.at + LIVE) continue; const i = doc.m.findIndex(m => m && (m.h === D.myIdx || m.a === D.myIdx)); if (i < 0) continue;
    const m = doc.m[i], H = teamByIdx(m.h), A = teamByIdx(m.a), [x, y] = scoreAt(m, liveMinute(doc));
    out.push(`<section class="panel livecomp"><div class="ph"><h3><span class="lvdot"></span> ${R.cname} en directo · ${esc(R.name)}</h3></div><div class="mrow mine" style="cursor:default"><span class="h"><span>${esc(H.name)}</span>${crest(H, 24)}</span><span class="sc lv">${x}-${y}</span><span class="a">${crest(A, 24)}<span>${esc(A.name)}</span></span></div><div class="acts"><button class="btn y" data-act="c2match" data-arg="${R.col}|${R.id}|${i}">Ver en directo</button></div></section>`); } }
  else for (const [k, src, act, name] of [['cup', S.cup, 'cupmatch', 'Copa'], ['cl', S.cl, 'clmatch', 'Champions']]) {
    for (const id in src || {}) {
      const doc = src[id]; if (!doc || !doc.m || !id.startsWith('s' + D.Sx + '-r') || now < doc.at || now >= doc.at + LIVE) continue;
      const i = doc.m.findIndex(m => m && (m.h === D.myIdx || m.a === D.myIdx)); if (i < 0) continue;
      const m = doc.m[i], H = teamByIdx(m.h), A = teamByIdx(m.a), [x, y] = scoreAt(m, liveMinute(doc));
      out.push(`<section class="panel livecomp"><div class="ph"><h3><span class="lvdot"></span> ${name} en directo</h3></div><div class="mrow mine" style="cursor:default"><span class="h"><span>${esc(H.name)}</span>${crest(H, 24)}</span><span class="sc lv">${x}-${y}</span><span class="a">${crest(A, 24)}<span>${esc(A.name)}</span></span></div><div class="acts"><button class="btn y" data-act="${act}" data-arg="${id.split('-r')[1]}-${i}">Ver en directo</button></div></section>`);
    }
  }
  for (const [cc, store] of Object.entries(PK_RAW())) for (const id in store || {}) {
    const d = store[id]; if (!d || !d.pre || !d.lv || (d.at || 0) < E.PENS_FROM || now < d.at + E.MATCH_MS || now >= d.at + LIVE) continue;
    const r = resolveDoc(withVivo(PK_COL[cc], id, d), cc), k = r.m.findIndex((m, kk) => E.pensNeeded(r, kk, m) && (m.h === D.myIdx || m.a === D.myIdx)); if (k < 0) continue;
    const m = r.m[k], H = teamByIdx(m.h), A = teamByIdx(m.a);
    out.unshift(`<section class="panel livecomp"><div class="ph"><h3><span class="lvdot"></span> ¡Penaltis en directo!</h3></div><div class="mrow mine" style="cursor:default"><span class="h"><span>${esc(H.name)}</span>${crest(H, 24)}</span><span class="sc lv">${m.hg}-${m.ag}</span><span class="a">${crest(A, 24)}<span>${esc(A.name)}</span></span></div><div class="acts"><button class="btn y" data-act="pkopen" data-arg="${cc}|${id}|${k}">Entrar a la tanda</button></div></section>`);
  }
  return out.join('');
}
function homeView() {
  if (!D.my) return pickTeamView();
  const nx = myNext(), lastDoc = [...D.revealed].reverse().find(d => d.m.some(m => m.h === D.myIdx || m.a === D.myIdx));
  const last = lastDoc && lastDoc.m.find(m => m.h === D.myIdx || m.a === D.myIdx);
  let main = '';
  if (D.done) {
    const ch = teamByIdx(D.table[0].t);
    main = `<div class="champ">${prizeImg('liga', 120)}<div>${crest(ch, 56)}<h2>${esc(ch.name)}, campeón de la temporada ${D.Sx}</h2><p class="small">${D.table[0].pts} puntos. Día de descanso: la temporada ${D.Sx + 1} arranca sola el ${fmtKick(restEnd())}.</p></div></div>`;
  }
  if (nx && nx.live) main += liveBoard(nx.doc, nx.m);
  else if (nx) main += nextBoard(nx);
  else main += `<section class="hero"><div class="meta"><span>Temporada ${D.Sx}</span></div><h2 style="margin-top:40px">Temporada terminada</h2>${frOk() ? '<div class="acts"><button class="btn y" data-act="friendly">Jugar amistoso</button></div>' : ''}</section>`;
  const rows = D.table, myPos = rows.findIndex(r => r.t === D.myIdx);
  const show = rows.filter((r, k) => k < 4 || Math.abs(k - myPos) <= 1);
  return `<div class="grid"><div class="stackp">${duHome()}${espClaimHTML()}${liveCompHTML()}${firstCompHTML(nx)}${main}${duBanner()}${dailyHTML()}${miniCard()}${prepHTML(nx)}${last ? `<section class="panel"><div class="ph"><h3>${hI('periodico')}Último partido · J${lastDoc.md}</h3><button class="btn sm" data-act="match" data-arg="${lastDoc.season}-${lastDoc.md}-${lastDoc.m.indexOf(last)}">${IC.play}Ver partido</button></div>${matchRow(last, lastDoc, lastDoc.m.indexOf(last))}</section>` : ''}</div>
  <div class="stackp"><section class="panel"><div class="ph"><h3>${hI('nav-liga')}Clasificación</h3><button class="btn sm ghost" data-act="go" data-arg="liga:tabla">Completa</button></div>${tableHTML(show, true)}</section></div></div>`;
}
// avisos que piden hacer algo (antes en «Avisos del míster»): van dentro de «Tu día»
function alertsList() {
  const t = D.my, out = [];
  t.squad.forEach(id => { const s = status(id); if (s) out.push(`${ICONS[s.why === 'Lesión' ? 'les' : 'roja']} ${esc(E.player(id).name)}: ${s.why.toLowerCase()}, ${s.n} jornada${s.n > 1 ? 's' : ''}`); });
  if ((t.baul || []).length) out.push(`🧳 Tienes ${t.baul.length} jugador${t.baul.length > 1 ? 'es' : ''} en el baúl: fíchalo o véndelo antes de que caduque. <button class="linkb" data-act="go" data-arg="equipo:squad">Ver</button>`);
  const pend = Object.values(S.offers).filter(o => o.to === t.id && o.status === 'pend').length;
  if (pend) out.push(`Tienes ${pend} oferta${pend > 1 ? 's' : ''} por tus jugadores. <button class="linkb" data-act="go" data-arg="mercado:ofertas">Ver</button>`);
  if (D.fin(D.myIdx).cash < 0) out.push('<b class="neg-amt">Saldo negativo.</b> Vende algún jugador o los salarios te hundirán.');
  return out;
}
/* ---------- botiquín y preparación del partido de liga ---------- */
const KIT_DAY = { forma: 2, cura: 1 }, KIT_MAX = { forma: 10, cura: 5 };
function kitHTML(t) {
  const it = t.items || {}, got = t.botiq === today();
  return `<div class="kit"><span class="kc"><img src="img/ruleta/r7.webp" alt=""><b>${it.forma || 0}</b><small>Bonos de forma</small></span><span class="kc"><img src="img/ruleta/r8.webp" alt=""><b>${it.cura || 0}</b><small>Curaciones</small></span><span class="kc"><img src="img/ruleta/r9.webp" alt=""><b>${it.entreno || 0}</b><small>Entrenos extra</small></span></div>
    ${got ? `<p class="small mute" style="margin:6px 0 0">Regalo de hoy recogido. Mañana: +${KIT_DAY.forma} ⚡ y +${KIT_DAY.cura} ✚.</p>` : `<button class="btn y" style="width:100%;margin-top:8px" data-act="botiq">Recoger +${KIT_DAY.forma} bonos y +${KIT_DAY.cura} cura</button>`}`;
}
function prepHTML(nx) {
  const t = D.my; if (!t) return '';
  const ctx = D.ctx(t), lin = E.resolveLineup(t, ctx), slots = E.FORMS[lin.form], key = D.Sx + ':' + D.nextMd;
  const boosted = id => (t.boost || {})[id] === key, it = t.items || {};
  const rot = (lin.rot || []).map(([a, b, pos]) => `<li><b>${pos}</b>: entra ${esc(surname(E.player(b).name))} ${condChip(cond(b))} por ${esc(surname(E.player(a).name))} ${condChip(cond(a))}</li>`).join('');
  const tired = lin.xi.map((id, i) => id && cond(id) < 80 ? { id, pos: slots[i] } : null).filter(Boolean).sort((a, b) => cond(a.id) - cond(b.id));
  const inj = t.squad.filter(id => status(id)?.why === 'Lesión');
  const row = (id, extra, btn) => `<div class="prep-r"><span>${posTag(E.player(id))}<b>${esc(surname(E.player(id).name))}</b> ${extra}</span>${btn}</div>`;
  const live = nx && nx.live;
  return `<section class="panel prep"><div class="ph"><h3>${live ? 'Botiquín' : nx ? 'Prepara la jornada ' + nx.md : 'Botiquín'}</h3><button class="btn sm ghost" data-act="go" data-arg="equipo:xi">Alineación</button></div>
    ${kitHTML(t)}
    ${!live && nx ? `<div class="grp">Rotación automática</div>
      <label class="chk"><input type="checkbox" data-chg="trot" ${t.rot !== false ? 'checked' : ''}> Si un titular está por debajo del 80 %, entra el suplente más descansado que rinda más en su puesto</label>
      ${t.rot !== false ? (rot ? `<ul class="small prep-l">${rot}</ul>` : '<p class="small mute" style="margin:4px 0 0">Con tu once de ahora no hace falta ningún cambio.</p>') : ''}
      <div class="grp">Titulares cansados${tired.length ? ' · ' + tired.length : ''}</div>
      ${tired.length ? tired.map(x => row(x.id, condChip(cond(x.id)), boosted(x.id) ? '<span class="small mute">Recargado</span>' : `<button class="btn sm" data-act="boost" data-arg="${x.id}">${it.forma > 0 ? '⚡ Recargar' : '⚡ 2 tokens'}</button>`)).join('')
        + (tired.length > 1 && it.forma > 1 ? `<button class="btn ghost sm" style="margin-top:6px" data-act="boostall">⚡ Recargar a los ${Math.min(it.forma, tired.length)} más cansados</button>` : '')
        : '<p class="small mute" style="margin:4px 0 0">Ningún titular por debajo del 80 %. 👌</p>'}` : ''}
    ${inj.length ? `<div class="grp">Lesionados</div>${inj.map(id => row(id, `<span class="tag inj">${status(id).n}j</span>`, (t.heal || {})[id] === key ? '<span class="small mute">Ya gastaste una cura en él hoy</span>' : `<button class="btn sm" data-act="heal" data-arg="${id}">${it.cura > 0 ? '✚ Curar' : '✚ 4 tokens'}</button>`)).join('')}` : ''}
    <p class="small mute" style="margin:10px 0 0">Solo cansa la <b>liga</b>: cada partido entero quita unos 26 puntos de forma (29 con presión alta) y entre jornada y jornada se recuperan 18. La Copa y la Champions <b>no cansan</b>. Un bono ⚡ deja al jugador al 100 % para la próxima jornada de liga.</p></section>`;
}
/* ---------- probabilidades del próximo partido de liga y buscador de táctica (simulación en el navegador con el motor real) ---------- */
const ODDS_N = 160;
function oddsCtx() {
  const nx = myNext(); if (!nx || nx.live) return null;
  const md = nx.md, prev = D.cur.filter(d => d.md < md);
  return { nx, md, prev, state: E.deriveState(prev, E.adjOf(D.teams)), formOf: E.formHelper(D.n, prev) };
}
function simOdds(c, tac, N, salt) {
  const me = D.myIdx, teams = tac ? D.teams.map(t => t.id === D.my.id ? { ...t, tac: { ...(t.tac || {}), ...tac } } : t) : D.teams;
  let w = 0, d = 0, l = 0;
  for (let s = 0; s < N; s++) {
    const pre = E.buildPre(S.cfg, teams, c.nx.h, c.nx.a, D.Sx, c.md, c.state, c.formOf, 'odds:' + salt + ':' + s, D.all), m = E.resultFromPre(pre, []);
    const g = c.nx.h === me ? m.hg - m.ag : m.ag - m.hg; if (g > 0) w++; else if (g < 0) l++; else d++;
  }
  return { w: w / N, d: d / N, l: l / N };
}
const oddsKey = c => JSON.stringify([c.md, D.revealed.length, D.my.tac, D.my.lineup, D.my.boost, D.my.heal, teamByIdx(c.nx.h === D.myIdx ? c.nx.a : c.nx.h).tac, teamByIdx(c.nx.h === D.myIdx ? c.nx.a : c.nx.h).lineup]);
const pct = x => Math.round(x * 100) + '\u00a0%';
const oddsLine = r => `<span class="od w"><b>${pct(r.w)}</b>Ganas</span><span class="od d"><b>${pct(r.d)}</b>Empate<small>se decide en penaltis</small></span><span class="od l"><b>${pct(r.l)}</b>Pierdes</span>`;
const oddsHTML = () => S.odds && S.odds.r ? oddsLine(S.odds.r) : '<span class="mute small">Calculando probabilidades…</span>';
function oddsTick() {
  const el = document.getElementById('winp'); if (!el || !D || !D.my) return;
  const c = oddsCtx(); if (!c) { el.innerHTML = ''; return; }
  const k = oddsKey(c);
  if (S.odds && S.odds.k === k) { if (S.odds.r) el.innerHTML = oddsLine(S.odds.r); return; }
  if (S.oddsBusy) return; S.oddsBusy = true;
  setTimeout(() => {
    try { const r = simOdds(c, null, ODDS_N, 'card'); S.odds = { k, r }; const e2 = document.getElementById('winp'); if (e2) e2.innerHTML = oddsLine(r); }
    catch (e) { console.warn('odds', e); S.odds = { k, r: null }; const e2 = document.getElementById('winp'); if (e2) e2.innerHTML = ''; }
    finally { S.oddsBusy = false; }
  }, 80);
}
const TAC_COMBOS = (() => { const o = []; for (const m of Object.keys(MENT)) for (const p of Object.keys(PRESS)) for (const e of Object.keys(EST)) o.push({ ment: m, press: p, est: e }); return o; })();
const tacName = t => `${MENT[t.ment]} · presión ${PRESS[t.press].toLowerCase()} · ${EST[t.est].toLowerCase()}`;
const sameTac = (a, b) => a.ment === b.ment && a.press === b.press && a.est === b.est;
function tacOptStart() {
  const c = oddsCtx(); if (!c) return toast('No tienes un partido de liga por delante');
  const t = D.my.tac || {}, cur = { ment: t.ment || 'equ', press: t.press || 'med', est: t.est || 'mix' };
  const st = { type: 'tacopt', done: 0, total: TAC_COMBOS.length, res: [], cur, md: c.md, fin: false };
  S.modal = st; render();
  let i = 0;
  const step = () => {
    if (S.modal !== st) return;
    const t0 = performance.now();
    while (i < TAC_COMBOS.length && performance.now() - t0 < 120) { const tac = TAC_COMBOS[i++]; const r = simOdds(c, tac, 80, 'opt'); st.res.push({ tac, r }); }
    st.done = i; const bar = document.getElementById('optp'); if (bar) bar.style.width = Math.round(i / st.total * 85) + '%';
    if (i < TAC_COMBOS.length) return setTimeout(step, 0);
    // repaso fino (más partidos) de las 4 mejores y de la tuya
    const pts = r => 3 * r.w + 1.5 * r.d;
    st.res.sort((a, b) => pts(b.r) - pts(a.r));
    const fine = st.res.slice(0, 4).map(x => x.tac); if (!fine.some(x => sameTac(x, cur))) fine.push(cur);
    let j = 0; const out = [];
    const step2 = () => {
      if (S.modal !== st) return;
      const tac = fine[j++]; out.push({ tac, r: simOdds(c, tac, 400, 'fine') });
      const b2 = document.getElementById('optp'); if (b2) b2.style.width = Math.round(85 + j / fine.length * 15) + '%';
      if (j < fine.length) return setTimeout(step2, 0);
      out.sort((a, b) => pts(b.r) - pts(a.r)); st.best = out; st.fin = true; render();
    };
    setTimeout(step2, 0);
  };
  setTimeout(step, 50);
}
function tacOptHTML(m) {
  const nx = myNext(), riv = nx && teamByIdx(nx.h === D.myIdx ? nx.a : nx.h);
  const head = `<h2>🎯 Mejorar mi táctica</h2><p class="mute">Simulo la jornada ${m.md}${riv ? ' contra ' + esc(riv.name) : ''} con tu once y la forma de hoy, probando las ${TAC_COMBOS.length} combinaciones de mentalidad, presión y estilo.</p>`;
  if (!m.fin) return head + `<div class="optbar"><i id="optp" style="width:${Math.round(m.done / m.total * 85)}%"></i></div><p class="small mute">Probando… (unos segundos)</p>`;
  const row = (x, k) => { const cur = sameTac(x.tac, m.cur); return `<div class="opt-r${cur ? ' cur' : ''}"><div><b>${k === 0 && !cur ? '⭐ ' : ''}${tacName(x.tac)}</b>${cur ? ' <span class="tag role r-bench">La tuya</span>' : ''}<div class="opt-o"><div class="odds">${oddsLine(x.r)}</div></div></div>${cur ? '' : `<button class="btn y sm" data-act="tacapply" data-arg="${x.tac.ment}|${x.tac.press}|${x.tac.est}">Aplicar</button>`}</div>`; };
  const best = m.best[0], cur = m.best.find(x => sameTac(x.tac, m.cur)), pts = r => 3 * r.w + 1.5 * r.d, dp = cur ? pts(best.r) - pts(cur.r) : 0;
  const verdict = sameTac(best.tac, m.cur) ? '✅ Tu táctica ya es la mejor de las que he probado.'
    : dp < .12 ? '✅ Tu táctica está entre las mejores: la diferencia con la primera es tan pequeña que puede ser suerte.'
    : `Con la mejor pasas de ganar el ${pct(cur.r.w)} a ganar el ${pct(best.r.w)}, y de perder el ${pct(cur.r.l)} a perder el ${pct(best.r.l)}.`;
  return head + `<p class="small">${verdict}</p>${m.best.map(row).join('')}
    <p class="small mute" style="margin-top:10px">Es una estimación: el resultado real tiene suerte, y si tu rival cambia de táctica, cambian los números. ${riv && riv.owner ? 'Tu rival es un amigo: puede cambiar la suya hasta el partido.' : 'La IA elige su táctica para contrarrestar la de tu último partido: si repites, te pilla.'}</p>`;
}
const HELP = [
  ['💎', 'Tokens', 'La moneda especial. Se ganan con victorias (+3, y +6 en un derbi), partidos resueltos en penaltis (+1), el token diario, los minijuegos y la ruleta. Sirven para sobres, recargar forma (2), curar (4), pujar en subastas (1 por puja) y la ruleta.'],
  ['💶', 'Dinero (M€)', 'Para fichar, pujar y construir. Entra por partidos (tele, taquilla, tienda, bares), premios y ventas. Salen los sueldos y el mantenimiento en cada jornada.'],
  ['⚡', 'Forma física', 'Solo cansa la liga: un partido entero quita unos 26 puntos y entre jornadas se recuperan 18. Por debajo del 80 % rinde bastante menos. Copa y Champions no cansan.'],
  ['⚡', 'Bono de forma', 'Deja a un jugador al 100 % para la próxima jornada de liga. Te dan 2 cada día en el botiquín. Sin bono cuesta 2 tokens.'],
  ['✚', 'Curación', 'Un lesionado vuelve para el próximo partido. Te dan 1 cada día. Sin bono cuesta 4 tokens.'],
  ['🏋', 'Entrenamiento', 'Una sesión gratis al día: da experiencia y los jugadores suben de media. La ciudad deportiva da más.'],
  ['🃏', 'Sobres', 'Jugadores, dinero, tokens o bonos. Uno de bronce y uno de plata gratis al día. Con la plantilla llena (30), el jugador va al baúl.'],
  ['🧳', 'Baúl', 'Hasta 3 jugadores de sobres esperando 72 h: fíchalo haciendo hueco o véndelo al 80 %. Si no decides, se vende solo.'],
  ['🔨', 'Subastas', 'Pujan tus amigos y la IA. La puja de último minuto alarga 1 minuto. Si nadie puja, el jugador se queda contigo.'],
  ['🔄', 'Rotación automática', 'Si un titular baja del 80 %, entra el suplente más descansado que rinda más en su puesto. Se puede apagar en Inicio.']
];
const helpHTML = () => `<h2>¿Qué es cada cosa?</h2><div class="help">${HELP.map(([i, n, d]) => `<div class="help-r"><span class="help-i">${i}</span><div><b>${n}</b><p>${d}</p></div></div>`).join('')}</div>`;
function nextBoard(nx) {
  const H = teamByIdx(nx.h), A = teamByIdx(nx.a);
  const st = [H, A].map(t => { const ctx = D.ctx(t); return E.lineStrength(E.resolveLineup(t, ctx), ctx); });
  const rowsC = [['ATA', 'A'], ['MED', 'M'], ['DEF', 'D'], ['POR', 'G']].map(([l, k]) => { const a = st[0][k], b = st[1][k], mx = Math.max(a, b, 1); return `<div class="cmp"><span class="n">${Math.round(a)}</span><span class="bar r"><i style="width:${a / mx * 100}%"></i></span><span class="l">${l}</span><span class="bar"><i style="width:${b / mx * 100}%"></i></span><span class="n">${Math.round(b)}</span></div>`; }).join('');
  const who = t => t.owner ? (t.owner === S.me ? 'Tú' : esc(mgrName(t.owner))) + (t.owner !== S.me ? ' ' + rivChip(+t.id.slice(1), nx.at) : '') : 'IA';
  const derby = H.owner && A.owner;
  return `<section class="hero hx" style="${focos(H, A)}"><div class="meta"><span class="hm">${compLogo('liga', 34)}<span>Jornada ${nx.md} de ${D.total}${derby ? ' <b class="derby">Derbi</b>' : ''}<small>${cap1(fmtDia(nx.at))}</small></span></span></div>
  ${vsHTML(H, A, who, `<b class="led">${hhmm(nx.at)}</b><span data-cd="${nx.at}">${cdText(nx.at)}</span>`)}
  <div class="cmps">${rowsC}</div><div class="acts"><button class="btn y" data-act="go" data-arg="equipo:xi">Alineación</button>${frOk() ? '<button class="btn" data-act="tacopt">🎯 Mejorar táctica</button>' : ''}${frOk() ? '<button class="btn ghost" data-act="friendly">Amistoso</button>' : ''}</div></section>`;
}
const fmtDia = t => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
// los dos escudos con su foco y, en medio, el marcador del estadio
const vsHTML = (H, A, who, mid) => `<div class="vs"><div class="t h">${crest(H, 92)}<b>${esc(H.name)}</b><small>${who(H)}</small></div><div class="ledb">${mid}</div><div class="t a">${crest(A, 92)}<b>${esc(A.name)}</b><small>${who(A)}</small></div></div>`;
function liveBoard(doc, m) {
  const k = doc.m.indexOf(m), mn = liveMinute(doc), [hg, ag] = scoreAt(m, mn), H = teamByIdx(m.h), A = teamByIdx(m.a);
  const evs = m.ev.filter(e => e.m <= mn && ['gol', 'ama', 'roja', 'les'].includes(e.t)).slice(-4).reverse();
  return `<section class="hero hx" style="${focos(H, A)}"><div class="meta"><span class="hm">${compLogo('liga', 34)}<span>Jornada ${doc.md}</span></span><span class="live"><i></i> EN DIRECTO</span></div>
  ${vsHTML(H, A, t => t.owner ? (t.owner === S.me ? 'Tú' : rivChip(+t.id.slice(1))) : 'IA', `<b class="led">${hg}-${ag}</b><span>${Math.min(mn, 90)}${mn > 90 ? '+' + (mn - 90) : ''}'</span>`)}
  <ul class="evs">${evs.map(e => evLi(e, m)).join('')}</ul>
  <div class="acts"><button class="btn y" data-act="match" data-arg="${doc.season}-${doc.md}-${k}">${IC.play}Ver en directo y dirigir</button>${frOk() ? '<button class="btn" data-act="friendly">Amistoso</button>' : ''}</div></section>`;
}
function evLi(e, m) {
  const t = teamByIdx(e.s ? m.a : m.h), p = E.player(e.p);
  const txt = e.t === 'gol' ? `<b>${esc(p.name)}</b>${e.a ? ` <span class="mute small">(${esc(surname(E.player(e.a).name))})</span>` : ''}` : e.t === 'cam' ? `Entra ${esc(surname(p.name))}, sale ${esc(surname(E.player(e.q).name))}` : e.t === 'les' ? `${esc(p.name)} se lesiona (${e.n} j.)` : e.t === 'roja' ? `${esc(p.name)} expulsado${e.dbl ? ' (doble amarilla)' : ''}` : esc(p.name);
  return `<li><span class="mn">${Math.min(e.m, 90)}${e.m > 90 ? '+' + (e.m - 90) : ''}'</span>${ICONS[e.t]}<span>${txt} <span class="small mute">· ${esc(t.short)}</span></span></li>`;
}
function pickTeamView() {
  const free = D.teams.filter(t => !t.owner), taken = D.teams.filter(t => t.owner);
  return `<section class="panel"><h2>Elige tu equipo</h2><p class="mute">Coge cualquier equipo de la IA. Te quedas con su plantilla, su dinero y su puesto en la tabla.</p>
  ${!S.canWrite ? '<p class="note bad">Ahora mismo solo puedes mirar. Pide al creador que te invite por email con permiso para editar y entra con ese mismo email de Claude.</p>' : ''}
  <div class="teams">${free.map(t => { const avg = Math.round(t.squad.reduce((a, id) => a + ovrOf(id, t), 0) / t.squad.length); return `<div class="tm">${crest(t, 40)}<div><b>${esc(t.name)}</b><div class="small mute">Media ${avg} · ${t.squad.length} jugadores</div></div>${S.canWrite ? `<button class="btn sm" data-act="claim" data-arg="${t.id}">Coger</button>` : ''}</div>`; }).join('')}</div>
  ${taken.length ? `<h3 style="margin-top:18px">Ya tienen mánager</h3><div class="teams" style="margin-top:8px">${taken.map(t => `<div class="tm">${crest(t, 34)}<div><b>${esc(t.name)}</b><div class="small mute">${esc(mgrName(t.owner))}</div></div></div>`).join('')}</div>` : ''}</section>${webPanel()}`;
}
async function claim(id) {
  if (!S.me) return toast('Necesitas iniciar sesión');
  if (D.my) return toast('Ya tienes equipo');
  const ref = S.db.doc('equipos/' + id);
  try {
    const l = await ref.acquire({ holder: S.me, ttlMs: 8000 }); if (!l.acquired) return toast('Otro mánager lo está cogiendo, prueba otro');
    const snap = await ref.get(); if (snap.data()?.owner) return toast('Ese equipo ya tiene dueño');
    const t0 = snap.data() || {}, nw = D.Sx >= 2 && !D.teams.some(x => (x.welcomed || []).includes(S.me)); // bienvenida: cualquier equipo de la IA, una sola vez por persona
    await saveTeam(id, { owner: S.me, lineup: null, ...(nw ? { welcome: Date.now(), welcomed: [...(t0.welcomed || []), S.me], ledger: ledgerAdd(t0, WELCOME.cash, 'Bienvenida a la liga'), tok: tokAdd(t0, WELCOME.tok, 'Bienvenida a la liga') } : {}) });
    S.view = 'inicio'; S.tutoSeen = false;
  } catch (e) { console.warn(e); }
}

/* ---------- equipo ---------- */
function teamView() {
  if (!D.my) return pickTeamView();
  const subs = [['xi', 'Alineación'], ['squad', 'Plantilla'], ['train', 'Entreno']];
  return `<div class="sub i3">${subs.map(([k, l]) => `<button data-act="sub" data-arg="${k}" aria-pressed="${S.sub === k}">${subI(k)}${l}</button>`).join('')}</div>` + (S.sub === 'squad' ? squadView() : S.sub === 'train' ? trainView() : lineupView());
}
function ensureLin() {
  const t = D.my, ctx = D.ctx(t);
  if (!S.lin || S.lin.team !== t.id) {
    const L = t.lineup && E.FORMS[t.lineup.form] ? { form: t.lineup.form, xi: (t.lineup.xi || []).slice(0, 11), bench: (t.lineup.bench || []).slice(0, 7) } : E.autoXI(t.squad, '4-3-3', ctx);
    while (L.xi.length < 11) L.xi.push(null);
    const sq = new Set(t.squad); L.xi = L.xi.map(id => id && sq.has(id) ? id : null); L.bench = L.bench.filter(id => sq.has(id));
    S.lin = { team: t.id, ...L };
  }
  return S.lin;
}
function fitClass(id, pos) { const f = E.fitP(E.player(id), pos); return f >= .99 ? '' : f >= .84 ? 'mid' : 'bad'; }
function tokHTML(id, pos, k, i, style) {
  const sel = S.sel && S.sel.k === k && S.sel.i === i, t = D.my, c1 = t.colors[0], c2 = t.colors[1];
  // con un jugador elegido: en cada puesto del campo, cuánto encajaría él ahí
  const sid = S.sel && selId(S.sel), hint = sid && !sel && pos ? Math.round(E.fitP(E.player(sid), pos) * 100) : null;
  const hintB = hint != null ? `<span class="fitb ${hint >= 99 ? 'ok' : hint >= 84 ? 'mid' : 'bad'}">${hint}%</span>` : '';
  if (!id) return `<button class="tok empty ${sel ? 'sel' : ''}" style="${style}" data-act="slot" data-arg="${k}:${i}" aria-label="Puesto ${pos || 'suplente'} vacío"><span class="jw">${shirt('#ffffff22', '#ffffff', '+', 44)}${hintB}</span><span class="n">${pos || 'Vacío'}</span></button>`;
  const p = E.player(id), st = status(id), c = cond(id), isGk = p.pos === 'POR', ek = p.esp, sn = shortSur(p.name);
  const ring = `<svg class="ring ${condCls(c)}" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23" pathLength="100" class="rb"/><circle cx="26" cy="26" r="23" pathLength="100" class="rf" stroke-dasharray="${Math.max(2, Math.min(100, c))} 100"/></svg>`;
  return `<button class="tok ${ek ? 'tok-' + ek + ' ' : ''}${pos ? fitClass(id, pos) : ''} ${st ? 'out' : ''} ${sel ? 'sel' : ''}" style="${style}" data-act="slot" data-arg="${k}:${i}" aria-label="${esc(p.name)}, ${pos || p.pos}, forma ${c} %"><span class="jw">${ring}${ek ? `<span class="aura"></span>${ek === 'ley' ? LAUREL : STAR}` : ''}${ek ? shirt(`url(#espg-${ek})`, ek === 'ley' ? '#5a3a00' : '#06204a', ovrOf(id, t), 40) : shirt(isGk ? '#facc15' : c1, isGk ? '#111111' : c2, ovrOf(id, t), 40)}<span class="tp">${pos || p.pos}</span>${hintB}</span><span class="n ${sn.length > 10 ? 'n3' : sn.length > 8 ? 'n2' : ''}">${esc(sn)}</span></button>`;
}
/* perfil de la formación: qué gana y qué pierde en ataque, medio y defensa */
/* ---------- contrapartidas (21 dic 2026): qué gana y qué pierde cada opción y cuál es la contra del rival ---------- */
const cxLbl = ([k, v]) => k === 'press' ? 'presión ' + PRESS[v].toLowerCase() : ({ ment: MENT, est: EST })[k][v].toLowerCase();
const cap1 = x => x.charAt(0).toUpperCase() + x.slice(1);
function cxLine(k, v) { const o = E.cxOf(k, v); return `<b>${esc(cap1(cxLbl([k, v])))}</b>: ${o.beats.length ? 'gana a ' + o.beats.map(cxLbl).join(' y ') : 'no gana a nada'} · <span class="cx-l">pierde contra ${o.loses.map(cxLbl).join(' y ') || 'nada'}</span>`; }
function famLine(f) { const a = E.famOf(f), win = E.CX_FBEAT[a], lose = Object.keys(E.CX_FBEAT).find(k => E.CX_FBEAT[k] === a); return `<b>${esc(f)} · ${E.CX_FAM[a].toLowerCase()}</b>: gana a ${E.CX_FAM[win].toLowerCase()} · <span class="cx-l">pierde contra ${E.CX_FAM[lose].toLowerCase()}</span>`; }
// táctica y formación que pondrá la IA en el próximo partido de liga (contra la de tu último partido).
// Con un amigo no se enseña nada (como antes). Se calcula una vez por jornada y táctica previa.
function rivalSeen() {
  const nx = myNext(); if (!nx || nx.live) return null;
  const ri = nx.h === D.myIdx ? nx.a : nx.h, riv = teamByIdx(ri);
  if (riv.owner) return null;
  const key = JSON.stringify([nx.md, ri, D.revealed.length, E.prevTac(D.all, D.myIdx)]);
  if (S.cxRiv && S.cxRiv.k === key) return S.cxRiv.v;
  let v = null;
  try { const c = oddsCtx(); if (c) { const pre = E.buildPre(S.cfg, D.teams, c.nx.h, c.nx.a, D.Sx, c.md, c.state, c.formOf, 'cx', D.all), sd = pre.side[c.nx.h === D.myIdx ? 1 : 0]; v = { riv, tac: sd.tac, form: sd.form }; } } catch (e) { console.warn('cx', e); }
  S.cxRiv = { k: key, v }; return v;
}
function cxHTML(tac, form) {
  const rv = rivalSeen(), my = { ment: tac.ment || 'equ', press: tac.press || 'med', est: tac.est || 'mix' };
  let r = '';
  if (rv) {
    const ct = E.cxCounter(rv.tac, my), e = E.cxTacEdge(my, rv.tac), fe = E.cxFormEdge(form, rv.form), tot = Math.max(-E.CX_CAP, Math.min(E.CX_CAP, e)) + fe;
    r = `<div class="cx-riv"><p class="small" style="margin:0 0 4px"><b>${esc(rv.riv.name)}</b> ${E.prevTac(D.all, D.myIdx) ? 'jugará (la IA contrarresta la táctica de tu último partido)' : 'jugará'}: ${esc(tacName(rv.tac))} · ${esc(rv.form)} (${E.CX_FAM[E.famOf(rv.form)].toLowerCase()})</p>
      <p class="small" style="margin:0 0 6px">Con lo que tienes puesto: <b class="${tot > 0 ? 'cx-up' : tot < 0 ? 'cx-dn' : ''}">${tot > 0 ? '+' + tot + ' ventaja' + (tot > 1 ? 's' : '') : tot < 0 ? tot + ' (te contrarresta)' : 'sin ventaja'}</b>${sameTac(ct, my) ? '' : ` · su contra: ${esc(tacName(ct))}`}</p>
      ${sameTac(ct, my) ? '' : `<button class="btn sm y" data-act="tacapply" data-arg="${ct.ment}|${ct.press}|${ct.est}">Poner su contra</button>`}</div>`;
  }
  return `<div class="cxbox"><p class="small" style="margin:0 0 4px"><b>Contrapartidas</b> · cada opción gana a una y pierde contra otra (hasta +2 por táctica y +1 por formación)</p><ul class="cx-ul small">${['ment', 'press', 'est'].map(k => `<li>${cxLine(k, my[k])}</li>`).join('')}<li>${famLine(form)}</li></ul>${r}</div>`;
}
function formProfHTML(f) {
  const p = E.formProfile(f), lab = ['Ataque', 'Medio', 'Defensa'];
  return `<div class="fprof"><p class="small mute" style="margin:0 0 6px">${esc(E.FDESC[f] || '')}</p><div class="fprof-r">${p.map((v, i) => { const d = Math.round((v - 1) * 100); return `<span class="fp ${d >= 2 ? 'up' : d <= -2 ? 'dn' : ''}"><b>${lab[i]}</b>${d > 0 ? '+' : ''}${d}%</span>`; }).join('')}</div></div>`;
}
function lineupView() {
  const L = ensureLin(), t = D.my, slots = E.FORMS[L.form], co = E.COORD[L.form], ctx = D.ctx(t);
  const str = E.lineStrength({ form: L.form, xi: L.xi }, ctx);
  const nx = myNext();
  const toks = L.xi.map((id, i) => tokHTML(id, slots[i], 'xi', i, `left:${co[i][0]}%;top:${co[i][1]}%`)).join('');
  const bench = [...Array(7)].map((_, i) => tokHTML(L.bench[i] || null, '', 'bench', i, '')).join('');
  const inL = new Set([...L.xi, ...L.bench].filter(Boolean)), resIds = t.squad.filter(id => !inL.has(id)).sort((a, b) => 'GDMA'.indexOf(lineOf(E.player(a).pos)) - 'GDMA'.indexOf(lineOf(E.player(b).pos)) || ovrOf(b, t) - ovrOf(a, t));
  const res = resIds.map(id => tokHTML(id, '', 'res', t.squad.indexOf(id), '')).join('');
  const sid = S.sel && selId(S.sel), sp = sid && E.player(sid);
  const bar = S.sel ? `<div class="linbar">${sp ? `<span>Elegido <b>${esc(surname(sp.name))}</b>${S.sel.k === 'xi' ? ' (' + slots[S.sel.i] + ')' : ''} · toca otro para <b>cambiarlos</b><small>% en el campo = lo que rendiría en cada puesto</small></span>` : `<span>Puesto vacío elegido. Toca al jugador que quieres poner.</span>`}<button class="btn sm ghost" data-act="unsel">Cancelar</button>${sid ? `<div class="qa lin-qa">${quickActsHTML(sid, true)}<button class="btn sm ghost" data-act="player" data-arg="${sid}">Ficha</button></div>` : ''}</div>` : '<div class="linbar idle"><span>👆 Toca un jugador para ver sus opciones (recargar, curar, subastar) o tócalo y luego otro para <b>intercambiarlos</b> (campo, banquillo o reserva).</span></div>';
  const tac = t.tac || { ment: 'equ', press: 'med', est: 'mix' };
  const sel = (id, obj, v) => `<select id="${id}" data-chg="${id}">${Object.entries(obj).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const outXI = L.xi.filter(id => id && status(id)).length;
  const tacOpen = (() => { try { return localStorage.getItem('tac-open') === '1'; } catch (e) { return false; } })();
  return `<div class="grid"><section class="panel"><div class="ph"><h3>${nx && !nx.live ? 'Para la jornada ' + nx.md : 'Tu once'}</h3><div style="display:flex;gap:6px"><button class="btn sm ghost" data-act="autoxi">Automática</button></div></div>
  <div class="lin-top"><select id="t-form" data-chg="form" aria-label="Formación">${Object.keys(E.FORMS).map(f => `<option value="${f}" ${f === L.form ? 'selected' : ''}>Formación ${f} · ${E.CX_FAM[E.famOf(f)].toLowerCase()}</option>`).join('')}</select>${frOk() ? '<button class="btn sm" data-act="tacopt">🎯 Mejorar táctica</button>' : ''}</div>
  <div class="pitch">${pitchLines()}${toks}</div>
  <div class="grp">Banquillo · ${L.bench.filter(Boolean).length}/7</div><div class="bench">${bench}</div>
  ${resIds.length ? `<div class="grp">Reserva (no convocados) · ${resIds.length}</div><div class="bench resv">${res}</div>` : ''}
  ${bar}
  <div class="str"><div><b>${Math.round(str.A)}</b><span>Ataque</span></div><div><b>${Math.round(str.M)}</b><span>Medio</span></div><div><b>${Math.round(str.D)}</b><span>Defensa</span></div><div><b>${Math.round(str.G)}</b><span>Portería</span></div></div>
  <details class="tacd" ${tacOpen ? 'open' : ''} data-tog="tac-open"><summary><span><b>Táctica</b> · ${MENT[tac.ment]} · presión ${PRESS[tac.press].toLowerCase()} · ${EST[tac.est].toLowerCase()}</span><span class="tacd-c">${tacOpen ? 'Ocultar' : 'Cambiar'}</span></summary>
  <div class="fields" style="margin:10px 0"><label class="f">Mentalidad${sel('t-ment', MENT, tac.ment)}</label><label class="f">Presión${sel('t-press', PRESS, tac.press)}</label><label class="f">Estilo${sel('t-est', EST, tac.est)}</label></div>${formProfHTML(L.form)}${cxHTML(tac, L.form)}
  ${presetsHTML(L.form, tac)}
  <label class="chk"><input type="checkbox" id="t-auto" data-chg="tauto" ${tac.auto !== false ? 'checked' : ''}> Cambios automáticos por cansancio si no haces ninguno</label></details>
  ${outXI ? `<p class="note bad">Tienes ${outXI} jugador${outXI > 1 ? 'es' : ''} no disponible${outXI > 1 ? 's' : ''} en el once. Si no los cambias, entrará el mejor suplente.</p>` : ''}
  <p class="small mute">Junto a cada camiseta, la posición en la que juega. Nombre en verde: en su puesto; amarillo: puesto parecido; rojo: fuera de sitio. El aro es la forma física: cuanto más lleno, más fresco (verde 80 % o más, ámbar 60-79 %, rojo menos de 60 %). Toca un jugador para ver el número exacto. Los cambios se guardan solos.</p></section>
  <section class="panel">${pickerHTML(L)}</section></div>`;
}
/* ---------- tácticas guardadas: hasta 3 (formación + mentalidad, presión y estilo), se ponen con un toque ---------- */
const PRESET_N = ['A', 'B', 'C'];
const presetTxt = p => `${p.form} · ${MENT[p.tac.ment]} · presión ${PRESS[p.tac.press].toLowerCase()} · ${EST[p.tac.est].toLowerCase()}`;
const presetSame = (p, form, tac) => p && p.form === form && ['ment', 'press', 'est'].every(k => p.tac[k] === tac[k]);
function presetsHTML(form, tac) {
  const ps = D.my.presets || [];
  return `<div class="grp">Tácticas guardadas <span class="mute small">· un toque para ponerla, 💾 para guardar la actual</span></div><div class="presets">${PRESET_N.map((n, i) => { const p = ps[i];
    return `<div class="pre ${presetSame(p, form, tac) ? 'on' : ''}">${p ? `<button class="pre-b" data-act="preset" data-arg="${i}"><b>${n}</b><span>${esc(presetTxt(p))}</span></button>` : `<span class="pre-b empty"><b>${n}</b><span>Vacía</span></span>`}<button class="pre-s" data-act="presetsave" data-arg="${i}" title="Guardar la táctica actual en ${n}" aria-label="Guardar la táctica actual en ${n}">💾</button></div>`; }).join('')}</div>`;
}
function pitchLines() { return `<svg class="lines" viewBox="0 0 68 88" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#ffffff8c" stroke-width=".5"><rect x="2" y="2" width="64" height="84"/><line x1="2" y1="44" x2="66" y2="44"/><circle cx="34" cy="44" r="7"/><rect x="16" y="2" width="36" height="13"/><rect x="25" y="2" width="18" height="5"/><rect x="16" y="73" width="36" height="13"/><rect x="25" y="81" width="18" height="5"/></g></svg>`; }
function pickerHTML(L) {
  if (!S.sel || S.sel.k === 'res') return `<h3>Plantilla</h3><p class="mute">También puedes elegir un puesto del campo o del banquillo y escoger aquí, ordenado por rendimiento en ese puesto.</p>${squadList(D.my, null)}`;
  const pos = S.sel.k === 'xi' ? E.FORMS[L.form][S.sel.i] : null, ctx = D.ctx(D.my);
  const ids = D.my.squad.slice().sort((a, b) => pos ? ctx.eff(b, pos) - ctx.eff(a, pos) : ovrOf(b, D.my) - ovrOf(a, D.my));
  const cur = S.sel.k === 'xi' ? L.xi[S.sel.i] : L.bench[S.sel.i];
  return `<div class="ph"><h3>${pos ? 'Elige ' + pos : 'Elige suplente'}</h3><div style="display:flex;gap:6px">${cur ? `<button class="btn sm ghost" data-act="clearslot">Dejar vacío</button>` : ''}<button class="btn sm ghost" data-act="unsel">Cerrar</button></div></div>
  <div class="rows">${ids.map(id => { const p = E.player(id), where = L.xi.indexOf(id) >= 0 ? 'Titular' : L.bench.indexOf(id) >= 0 ? 'Banquillo' : '', st = status(id), f = pos ? Math.round(E.fitP(p, pos) * 100) : null;
    return `<button class="prow" data-act="assign" data-arg="${id}">${posTag(p)}<span class="pname">${esc(p.name)}${espBadge(id)}${st ? `<span class="tag ${st.why === 'Lesión' ? 'inj' : 'sus'}">${st.why} ${st.n}j</span>` : ''}<small>${where ? where + ' · ' : ''}${f != null ? 'Encaje ' + f + '% · ' : ''}Forma ${cond(id)}%</small></span><span class="val">${pos ? Math.round(ctx.eff(id, pos)) + ' ef.' : ''}</span><span class="ovr">${ovrOf(id, D.my)}</span></button>`; }).join('')}</div>`;
}
const selId = s => !s ? null : s.k === 'xi' ? S.lin.xi[s.i] : s.k === 'bench' ? (S.lin.bench[s.i] || null) : D.my.squad[s.i];
function swapSel(a, b) {
  const L = S.lin, ida = selId(a), idb = selId(b);
  const put = (s, id) => { if (s.k === 'xi') L.xi[s.i] = id; else if (s.k === 'bench') { if (s.i < L.bench.length) L.bench[s.i] = id; else if (id) L.bench.push(id); } };
  if (a.k === 'res' && b.k === 'res') { S.sel = b; return render(); }
  // si uno viene de la reserva, el otro sale de la convocatoria
  put(a, idb); put(b, ida);
  const seen = new Set(); L.xi = L.xi.map(id => id && !seen.has(id) ? (seen.add(id), id) : (id && seen.has(id) ? null : id));
  L.bench = L.bench.filter(id => id && !seen.has(id) && (seen.add(id), true)).slice(0, 7);
  S.sel = null; saveLin(); render();
  if (ida && idb) toast(`⇄ ${surname(E.player(ida).name)} por ${surname(E.player(idb).name)}`);
}
function saveLin() {
  const L = S.lin, t = D.my; if (!L || !t) return;
  clearTimeout(saveLin.t); S.linDirty = true;
  saveLin.t = setTimeout(() => { saveTeam(t.id, { lineup: { form: L.form, xi: L.xi, bench: L.bench.filter(Boolean) } }).finally(() => { S.linDirty = false; }); }, 700);
}
function assign(pid) {
  const L = S.lin, s = S.sel; if (!L || !s) return;
  const inX = L.xi.indexOf(pid), inB = L.bench.indexOf(pid);
  const cur = s.k === 'xi' ? L.xi[s.i] : L.bench[s.i] || null;
  if (s.k === 'xi' && inX === s.i) { S.sel = null; return render(); }
  if (inX >= 0) L.xi[inX] = cur; else if (inB >= 0) { if (cur) L.bench[inB] = cur; else L.bench.splice(inB, 1); }
  if (s.k === 'xi') L.xi[s.i] = pid; else { if (s.i < L.bench.length) L.bench[s.i] = pid; else L.bench.push(pid); }
  L.bench = L.bench.filter(Boolean).slice(0, 7);
  S.sel = null; saveLin(); render();
}
function changeForm(f) {
  const L = S.lin, t = D.my, ctx = D.ctx(t);
  const keep = L.xi.filter(Boolean), auto = E.autoXI(keep, f, ctx);
  const used = new Set(auto.xi.filter(Boolean));
  auto.xi = auto.xi.map((id, i) => id || (() => { let b = null, bv = -1; for (const c of t.squad) { if (used.has(c) || !ctx.ok(c)) continue; const v = ctx.eff(c, E.FORMS[f][i]); if (v > bv) { bv = v; b = c; } } if (b) used.add(b); return b; })());
  L.form = f; L.xi = auto.xi; L.bench = L.bench.filter(id => !used.has(id)).slice(0, 7);
  S.sel = null; saveLin(); render();
}
// acciones de un jugador propio: recargar forma, curar, subastar y liberar (las mismas en la ficha y en la alineación)
function quickActsHTML(id, sm) {
  const t = D.my, ss = status(id), key = D.Sx + ':' + D.nextMd, it = t.items || {}, c = cond(id), b = sm ? ' sm' : '', can = t.squad.length > SQ_MIN;
  const onAuc = Object.values(S.auctions || {}).some(a => a.pid === id && a.status === 'open'), out = [];
  if (ss && ss.why === 'Lesión') out.push((t.heal || {})[id] === key ? '<span class="small mute">✚ Ya gastaste una cura en él para esta jornada</span>' : `<button class="btn y${b}" data-act="heal" data-arg="${id}">✚ Curar · ${it.cura > 0 ? 'bono (' + it.cura + ')' : '4 tokens'}</button>`);
  if ((t.boost || {})[id] === key) out.push('<span class="qa-ok">⚡ Recargado al 100 %</span>');
  else if (!ss && c < 100) out.push(`<button class="btn y${b}" data-act="boost" data-arg="${id}">⚡ Al 100 % · ${it.forma > 0 ? 'bono (' + it.forma + ')' : '2 tokens'}</button>`);
  out.push(onAuc ? '<span class="qa-ok">🔨 Ya está en subasta</span>' : `<button class="btn${b}" data-act="auction" data-arg="${id}" ${can ? '' : 'disabled'}>🔨 Subastar</button>`);
  if (!espOf(id) && !onAuc) { const q = quickBuyer(id); out.push(`<button class="btn${b}" data-act="quicksell" data-arg="${id}" ${can && q ? '' : 'disabled'} title="${q ? 'Te lo compra ' + esc(q.buyer.name) : 'Ningún club de la IA puede pagarlo ahora'}">💰 Venta rápida · ${money(q ? q.price : E.r1(E.pval(id, D.Sx, t.xp?.[id] || 0) * QUICK_PCT))}</button>`); }
  if (!espOf(id)) out.push(`<button class="btn ghost${b}" data-act="release" data-arg="${id}" ${can ? '' : 'disabled'}>Liberar · ${money(E.r1(mval(id, D.Sx, t.xp?.[id] || 0) * relPct()))}</button>`);
  return out.join('');
}
// papel de cada jugador en la alineación guardada: titular (con su puesto), suplente o no convocado
function rolesOf() {
  const L = ensureLin(), slots = E.FORMS[L.form], r = {};
  L.xi.forEach((id, i) => { if (id) r[id] = { k: 'xi', t: 'Titular · ' + slots[i] }; });
  L.bench.forEach(id => { if (id && !r[id]) r[id] = { k: 'bench', t: 'Suplente' }; });
  return r;
}
function squadByRole(t) {
  const R = rolesOf(), ord = id => 'GDMA'.indexOf(lineOf(E.player(id).pos)), L = ensureLin();
  const xi = L.xi.filter(Boolean), bench = L.bench.filter(Boolean), res = t.squad.filter(id => !R[id]).sort((a, b) => ord(a) - ord(b) || ovrOf(b, t) - ovrOf(a, t));
  const tag = id => { const x = R[id]; return x ? `<span class="tag role r-${x.k}">${x.t}</span>` : '<span class="tag role r-res">No convocado</span>'; };
  const grp = (title, ids, hint) => ids.length ? `<div class="grp">${title} · ${ids.length}${hint ? ` <span class="mute small">${hint}</span>` : ''}</div><div class="rows">${ids.map(id => playerRow(id, t, '', tag(id))).join('')}</div>` : '';
  return grp('Titulares', xi) + grp('Suplentes', bench, 'pueden entrar en el partido') + grp('No convocados', res, 'no juegan, pero entrenan y cobran');
}
function squadList(t, actPrefix) {
  const groups = { G: [], D: [], M: [], A: [] };
  t.squad.forEach(id => groups[lineOf(E.player(id).pos)].push(id));
  return Object.entries(groups).map(([g, ids]) => ids.length ? `<div class="grp">${LN[g]}</div><div class="rows">${ids.sort((a, b) => ovrOf(b, t) - ovrOf(a, t)).map(id => playerRow(id, t)).join('')}</div>` : '').join('');
}
function playerRow(id, t, extra, role) {
  const p = E.player(id), own = t || (D.owned.has(id) ? ownerOf(id) : null), st = D.owned.has(id) ? status(id) : null, o = ovrOf(id, own), v = E.value(o, E.age(p, D.Sx)), c = cond(id);
  const cols = own ? own.colors : ['#5b6b94', '#ffffff'], gk = p.pos === 'POR', k = p.esp;
  return `<button class="prow${k ? ' esp-' + k : ''}" data-act="player" data-arg="${id}"><span class="av">${pcard(id, own, 'xs', o)}</span><span class="pname">${esc(p.name)}${espBadge(id)}${st ? `<span class="tag ${st.why === 'Lesión' ? 'inj' : 'sus'}">${st.why} ${st.n}j</span>` : ''}<small>${stars(o)} · ${k ? ESP_N[k] + ' · ' + flag(p.nat) : E.age(p, D.Sx) + ' años · '}${p.nat}${extra ? ' · ' + extra : ''}</small><span class="prow-chips">${role ? '' : posTag(p)}${t ? condChip(c) : ''}${role || ''}</span></span><span class="val">${v >= 100 ? Math.round(v) + ' M€' : money(v)}</span><span class="ovr">${o}</span></button>`;
}
/* ---------- baúl: jugadores de sobres con la plantilla llena (máx. 3, 72 h; luego se venden al 80 %) ---------- */
const BAUL_MAX = 3, BAUL_MS = 72 * 3600000;
function baulHTML(t) {
  const b = t.baul || []; if (!b.length) return '';
  const left = ms => { const h = Math.max(0, Math.floor(ms / 3600000)), m = Math.max(0, Math.floor(ms % 3600000 / 60000)); return h ? h + ' h ' + m + ' min' : m + ' min'; };
  return `<section class="panel baul"><div class="ph"><h3>🧳 Baúl · ${b.length}/${BAUL_MAX}</h3><span class="mute small">Te tocaron con la plantilla llena</span></div>
    <p class="small mute" style="margin:0 0 10px">Aquí no juegan ni cobran. Haz hueco y fíchalos, o véndelos al 80 %. Si se acaba el tiempo, se venden solos al 80 %.</p>
    <div class="rows">${b.map(x => { const p = E.player(x.pid), v = E.r1(E.pval(x.pid, D.Sx, 0) * .8), ms = x.t + BAUL_MS - Date.now();
      return `<div class="baul-r"><button class="prow" data-act="player" data-arg="${x.pid}">${posTag(p)}<span class="pname">${esc(p.name)}${espBadge(x.pid)}<small>${E.age(p, D.Sx)} años · ${esc(x.src || 'Sobre')} · ⏳ ${left(ms)}</small></span><span class="ovr">${E.ovr(x.pid, D.Sx, 0)}</span></button>
        <div class="baul-b"><button class="btn y sm" data-act="baulin" data-arg="${x.pid}">${t.squad.length < SQ_MAX ? 'Fichar' : 'Fichar (hacer hueco)'}</button><button class="btn ghost sm" data-act="baulsell" data-arg="${x.pid}">Vender · ${money(v)}</button></div></div>`; }).join('')}</div></section>`;
}
async function baulIn(pid, outId) {
  const t = D.my, b = t.baul || [], it = b.find(x => x.pid === pid); if (!it) return;
  if (espOf(pid) && espCount(t, espOf(pid)) >= ESP_MAX[espOf(pid)]) return toast('Ya tienes el máximo de cartas de ese tipo');
  let squad = [...t.squad], led = t.ledger || [], xp = { ...(t.xp0 || t.xp || {}) }, lineup = t.lineup;
  if (squad.length >= SQ_MAX) {
    if (!outId) { S.modal = { type: 'baulswap', pid }; return render(); }
    if (espOf(outId)) return toast('Las leyendas y los héroes no se pueden liberar');
    const v = E.r1(mval(outId, D.Sx, xp[outId] || 0) * relPct()); squad = squad.filter(x => x !== outId); delete xp[outId];
    led = ledgerAdd({ ledger: led }, v, 'Liberado (hueco para ' + E.player(pid).name + '): ' + E.player(outId).name);
    if (lineup) lineup = { ...lineup, xi: (lineup.xi || []).map(x => x === outId ? null : x), bench: (lineup.bench || []).filter(x => x !== outId) };
    if (S.lin) { S.lin.xi = S.lin.xi.map(x => x === outId ? null : x); S.lin.bench = S.lin.bench.filter(x => x !== outId); }
  }
  squad.push(pid); led = ledgerAdd({ ledger: led }, 0, 'Del baúl: ' + E.player(pid).name);
  await saveTeam(t.id, { squad, xp, lineup, ledger: led, baul: b.filter(x => x.pid !== pid) });
  S.modal = null; toast('✅ ' + E.player(pid).name + ' ya está en tu plantilla'); render();
}
async function baulSell(pid, auto) {
  const t = D.my, b = t.baul || [], it = b.find(x => x.pid === pid); if (!it) return;
  const v = E.r1(E.pval(pid, D.Sx, 0) * .8);
  await saveTeam(t.id, { baul: b.filter(x => x.pid !== pid), ledger: ledgerAdd(t, v, (auto ? 'Baúl caducado' : 'Vendido del baúl') + ': ' + E.player(pid).name) });
  S.modal = null; if (!auto) toast('Vendido por ' + money(v)); render();
}
function baulSwapModal(pid) {
  const t = D.my, p = E.player(pid), list = t.squad.filter(id => !espOf(id)).sort((a, b) => ovrOf(a, t) - ovrOf(b, t));
  return `<h2>Hacer hueco para ${esc(p.name)}</h2><p class="mute">Tu plantilla está llena (${SQ_MAX}). Elige a quién liberas: cobras el ${Math.round(relPct() * 100)} % de su valor y ${esc(surname(p.name))} (${E.posList(p).join('·')}, ${E.ovr(pid, D.Sx, 0)}) entra en su lugar.</p>
    <div class="rows">${list.map(id => { const q = E.player(id), v = E.r1(mval(id, D.Sx, t.xp?.[id] || 0) * relPct());
      return `<button class="prow" data-act="baulswap" data-arg="${pid}|${id}">${posTag(q)}<span class="pname">${esc(q.name)}<small>Forma ${cond(id)}% · cobras ${money(v)}</small></span><span class="ovr">${ovrOf(id, t)}</span></button>`; }).join('')}</div>
    <div style="margin-top:12px"><button class="btn ghost" data-act="close">Cancelar</button></div>`;
}
function squadView() {
  const t = D.my, avg = Math.round(t.squad.reduce((a, id) => a + ovrOf(id, t), 0) / t.squad.length);
  const wages = t.squad.reduce((a, id) => a + E.wage(E.pval(id, D.Sx, t.xp?.[id] || 0)), 0);
  return `${baulHTML(t)}<div class="grid"><section class="panel"><div class="ph"><h3>Plantilla · ${t.squad.length}/${SQ_MAX}</h3><span class="mute small">Media ${avg}</span></div><p class="small mute" style="margin:0 0 6px">Según tu alineación guardada. Para cambiar quién juega, ve a <button class="linkb" data-act="go" data-arg="equipo:xi">Alineación</button>.</p>${squadByRole(t)}</section>
  <section class="panel"><h3>Resumen</h3><div class="kv" style="margin-top:10px"><div><b>${money(t.squad.reduce((a, id) => a + E.pval(id, D.Sx, t.xp?.[id] || 0), 0))}</b><span>Valor de la plantilla</span></div><div><b>${money(wages)}</b><span>Salarios por jornada</span></div><div><b>${t.squad.filter(id => status(id)).length}</b><span>Bajas</span></div></div>
  <p class="small mute" style="margin-top:12px">Toca un jugador para ver sus números, recargarlo, curarlo, subastarlo o liberarlo. También puedes hacerlo desde Alineación. Mínimo ${SQ_MIN} jugadores, máximo ${SQ_MAX}.</p></section></div>`;
}
function trainView() {
  const t = D.my, done = t.lastTrain === today(), f = S.focus || t.lastFocus || 'general';
  const gains = done ? t.lastGains || {} : null;
  const ids = t.squad.slice().sort((a, b) => ovrOf(b, t) - ovrOf(a, t));
  return `<div class="grid"><section class="panel"><h3>Sesión de hoy</h3><ul class="facts"><li>1 sesión al día</li><li>Los jóvenes suben más rápido</li><li>100 exp = +1 de media</li><li>Jugar también suma: 10 exp por partido entero (más si es joven), +5 por gol o asistencia y +5 con nota de 7,5 o más. En todas las competiciones</li></ul>
  <div class="focus" style="margin:12px 0">${Object.entries(FOCUS).map(([k, [l, d]]) => `<button data-act="focus" data-arg="${k}" aria-pressed="${f === k}" ${done ? 'disabled' : ''}>${l}<small>${d}</small></button>`).join('')}</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn y" data-act="train" ${done ? 'disabled' : ''}>${done ? 'Entrenado hoy' : 'Entrenar ahora'}</button>${done && t.lastTrain2 !== today() ? `<button class="btn" data-act="train2">Sesión extra · ${D.my.items?.entreno > 0 ? 'bono' : '2 tokens'}</button>` : ''}</div><p class="small mute" style="margin-top:8px">La ciudad deportiva (nivel ${E.facLvl(t, 'ent')}) da un ${E.facLvl(t, 'ent') * 15}% más de experiencia.</p></section>
  <section class="panel"><h3>Progreso</h3><div class="rows" style="margin-top:6px">${ids.map(id => { const p = E.player(id), xp = t.xp?.[id] || 0, o = ovrOf(id, t), cap = E.xpCap(p), atMax = xp >= cap, top = E.ceilOvr(id, D.Sx), mx = S.mxp?.[id] || 0; return `<div class="prow" style="cursor:default">${posTag(p)}<span class="pname">${esc(p.name)}<small style="white-space:normal">${atMax ? 'Entreno al máximo' : (xp % 100) + '/100 · ' + nf(xp) + ' de ' + nf(cap) + ' exp'}${mx ? ' (' + nf(mx) + ' jugando)' : ''} · techo ${top}${gains && gains[id] ? ' · <b style="color:var(--good)">+' + gains[id] + '</b>' : ''}</small></span><span class="xp"><i style="width:${atMax ? 100 : xp % 100}%"></i></span><span class="ovr">${o}</span></div>`; }).join('')}</div></section></div>`;
}
async function doTrain() {
  const t = D.my, f = S.focus || t.lastFocus || 'general', day = today();
  if (t.lastTrain === day) return;
  const g = E.trainGains(t, D.Sx, f, t.lastTrain2 === day ? day + 'b' : day), xp = { ...(t.xp0 || t.xp || {}) };
  for (const id in g) xp[id] = (xp[id] || 0) + g[id];
  const before = t.squad.map(id => ovrOf(id, t));
  await saveTeam(t.id, { xp, lastTrain: day, lastGains: g, lastFocus: f });
  const up = t.squad.filter((id, k) => E.ovr(id, D.Sx, (xp[id] || 0) + (S.mxp?.[id] || 0)) > before[k]).map(id => surname(E.player(id).name));
  toast(up.length ? 'Suben de media: ' + up.slice(0, 4).join(', ') + (up.length > 4 ? '…' : '') : 'Buena sesión. Experiencia sumada.');
}

/* ---------- liga ---------- */
function tableHTML(rows, compact) {
  return `<div class="scroll"><table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th>${compact ? '' : '<th class="hide-s">G</th><th class="hide-s">E</th><th class="hide-s">P</th>'}<th>DG</th><th>Pts</th>${compact ? '' : '<th class="hide-s">Racha</th>'}</tr></thead><tbody>${rows.map(r => { const t = teamByIdx(r.t), k = D.table.indexOf(r); return `<tr class="${r.t === D.myIdx ? 'me ' : ''}${k < 3 ? 'top' + (k + 1) : ''}"><td><span class="rk">${k + 1}</span></td><td><span class="tn">${crest(t, 22)}<span>${esc(t.name)}</span>${t.owner ? '' : '<span class="tag ia">IA</span>'}</span></td><td>${r.pj}</td>${compact ? '' : `<td class="hide-s">${r.g}</td><td class="hide-s">${r.e}</td><td class="hide-s">${r.p}</td>`}<td>${r.gf - r.gc > 0 ? '+' : ''}${r.gf - r.gc}</td><td class="pts"><b>${r.pts}</b></td>${compact ? '' : `<td class="hide-s"><span class="form">${r.form.slice(-5).map(x => `<i class="${x}"></i>`).join('')}</span></td>`}</tr>`; }).join('')}</tbody></table></div>`;
}
function matchRow(m, doc, k) {
  const H = teamByIdx(m.h), A = teamByIdx(m.a), now = Date.now();
  let sc, lv = false;
  if (!doc || now < doc.at) sc = new Date(doc ? doc.at : kickAt(S.mdSel)).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  else if (now < doc.at + LIVE) { const mn = liveMinute(doc), [h, a] = scoreAt(m, mn); sc = `${h}-${a}<small>${Math.min(mn, 90)}'</small>`; lv = true; }
  else { const p = m.hg === m.ag && E.pensOf(doc, k); sc = m.hg + '-' + m.ag + (p ? `<small>pen. ${p[0]}-${p[1]}</small>` : ''); }
  const inner = `<span class="h"><span>${esc(H.name)}</span>${crest(H, 26)}</span><span class="sc ${lv ? 'lv' : ''}">${sc}</span><span class="a">${crest(A, 26)}<span>${esc(A.name)}</span></span>`;
  return doc && now >= doc.at ? `<button class="mrow" data-act="match" data-arg="${doc.season}-${doc.md}-${k}" aria-label="Ver partido">${inner}</button>` : `<div class="mrow" style="cursor:default">${inner}</div>`;
}
// máximos goleadores y asistentes (antes pestaña aparte), debajo de la tabla
function scorersHTML() {
  const ent = Object.entries(D.stats).filter(([, s]) => s.g || s.a); if (!ent.length) return '';
  const li = (arr, key, lab) => arr.map(([id, s]) => { const o = ownerOf(id); return `<li><span>${esc(E.player(id).name)} <span class="small mute">${o ? esc(o.short || o.name) : 'Libre'}</span></span><b>${s[key]} ${lab}</b></li>`; }).join('');
  const g = [...ent].sort((a, b) => b[1].g - a[1].g || b[1].a - a[1].a).filter(e => e[1].g).slice(0, 5), a = [...ent].sort((x, y) => y[1].a - x[1].a || y[1].g - x[1].g).filter(e => e[1].a).slice(0, 5);
  return `<div class="two"><div><div class="grp">Goleadores</div><ul class="ledger">${li(g, 'g', 'goles') || '<li><span class="mute">Aún no hay goles.</span></li>'}</ul></div><div><div class="grp">Asistentes</div><ul class="ledger">${li(a, 'a', 'asist.') || '<li><span class="mute">Aún no hay asistencias.</span></li>'}</ul></div></div>`;
}
function leagueView() {
  // pestañas antiguas → nuevas (por si algún botón aún apunta a ellas)
  if (S.lsub === 'copa' || S.lsub === 'champions') { S.cupSel = S.lsub; S.lsub = 'copas'; }
  if (S.lsub === 'clubes') S.lsub = 'tabla';
  const subs = [['tabla', 'Tabla'], ['jornadas', 'Calendario'], ['copas', 'Copas'], ['goles', 'Goles'], ['premios', 'Premios'], ['muro', 'Muro']];
  let html = `<div class="sub i3">${subs.map(([k, l]) => `<button data-act="lsub" data-arg="${k}" aria-pressed="${S.lsub === k}">${subI(k)}${l}</button>`).join('')}</div>`;
  if (S.lsub === 'jornadas') {
    const md = S.mdSel = S.mdSel || Math.min(D.total, Math.max(1, D.live.length ? D.live[0].md : D.revealed.length + (D.done ? 0 : 1)));
    const doc = D.cur.find(d => d.md === md);
    const list = doc ? doc.m.map((m, k) => matchRow(m, doc, k)).join('') : D.fx[md - 1].map(([h, a]) => matchRow({ h, a, ev: [] }, null, 0)).join('');
    html += upcomingHTML() + `<section class="panel"><div class="ph mdnav"><button class="btn sm ghost" data-act="md" data-arg="${md - 1}" ${md <= 1 ? 'disabled' : ''} aria-label="Jornada anterior">‹</button><h3>Jornada ${md}<small>${fmtKick(doc ? doc.at : kickAt(md))}</small></h3><button class="btn sm ghost" data-act="md" data-arg="${md + 1}" ${md >= D.total ? 'disabled' : ''} aria-label="Jornada siguiente">›</button></div>${list}</section>`;
  } else if (S.lsub === 'goles') { html += golesView();
  } else if (S.lsub === 'premios') { html += premiosView();
  } else if (S.lsub === 'golesOld') {
    const ent = Object.entries(D.stats).filter(([, s]) => s.g || s.a);
    const row = ([id, s], k, key) => { const o = ownerOf(id); return `<button class="prow" data-act="player" data-arg="${id}"><span class="num" style="font-size:20px;text-align:center">${k + 1}</span><span class="pname">${esc(E.player(id).name)}<small>${o ? esc(o.name) : 'Libre'} · ${s.apps} PJ</small></span><span class="val">${key === 'g' ? s.a + ' asist.' : s.g + ' goles'}</span><span class="ovr">${s[key]}</span></button>`; };
    html += `<div class="grid"><section class="panel"><h3>Goleadores</h3><div class="rows">${ent.sort((a, b) => b[1].g - a[1].g || b[1].a - a[1].a).slice(0, 15).map((e, k) => row(e, k, 'g')).join('') || '<p class="mute">Aún no hay goles.</p>'}</div></section>
    <section class="panel"><h3>Asistentes</h3><div class="rows">${ent.sort((a, b) => b[1].a - a[1].a || b[1].g - a[1].g).filter(e => e[1].a).slice(0, 15).map((e, k) => row(e, k, 'a')).join('') || '<p class="mute">Aún no hay asistencias.</p>'}</div></section></div>`;
  } else if (S.lsub === 'copas') {
    const opts = C2() ? [['copa', 'Copa'], ['champions', 'Champions'], ['europa', 'Europa'], ['supercopa', 'Supercopa']] : [['copa', 'Copa'], ['champions', 'Champions']];
    const cs = opts.some(o => o[0] === S.cupSel) ? S.cupSel : 'copa';
    html += `<div class="seg cupseg${opts.length > 2 ? ' seg4' : ''}">${opts.map(([k, l]) => `<button data-act="cupsel" data-arg="${k}" aria-pressed="${cs === k}">${compLogo(k, 22)}${l}</button>`).join('')}</div>` + (cs === 'copa' ? cupView() : cs === 'champions' ? clView() : c2View(cs === 'europa' ? 'el' : 'sc'));
  } else if (S.lsub === 'muro') {
    html += prensaHTML() + muroHTML(50);
  } else if (S.lsub === 'clubes') {
    html += `<section class="panel"><div class="teams">${D.teams.map(t => { const avg = Math.round(t.squad.reduce((a, id) => a + ovrOf(id, t), 0) / t.squad.length); return `<div class="tm">${crest(t, 40)}<div><b>${esc(t.name)}</b><div class="small mute">${t.owner ? esc(t.owner === S.me ? 'Tú' : mgrName(t.owner)) : 'IA'} · media ${avg}</div></div><button class="btn sm ghost" data-act="seeteam" data-arg="${t.id}">Ver</button></div>`; }).join('')}</div></section>`;
  } else html += `<section class="panel"><div class="comph">${compLogo('liga', 56)}<div><h3>${esc(S.cfg.name)}</h3><small class="mute">Temporada ${D.Sx} · jornada ${Math.min(D.revealed.length, D.total)} de ${D.total}</small></div></div>${tableHTML(D.table, false)}<p class="small mute" style="margin-top:10px">Premio final: de ${money(E.prize(0, D.n, D.Sx))} al campeón a ${money(E.prize(D.n - 1, D.n, D.Sx))} al último.</p><div class="tb-links"><button class="btn sm ghost" data-act="lsub" data-arg="goles">⚽ Goleadores</button><button class="btn sm ghost" data-act="lsub" data-arg="premios">🏆 Premios</button></div></section>`;
  return html;
}

/* ---------- mercado ---------- */
// subastas nuevas desde la última vez que miraste el mercado
const aucSeen = () => { try { return +localStorage.getItem('aucSeen') || 0; } catch (e) { return 0; } };
const newAuctions = () => !D || !D.my ? 0 : Object.values(S.auctions).filter(a => a.status === 'open' && a.ends > Date.now() && a.seller !== D.my.id && (a.t || 0) > aucSeen()).length;
const AUC_TAG = { leyenda: '🏆 Subasta de leyenda', heroe: '⭐ Subasta de héroe', estrella: '⭐ Destacado', titular: 'Titular', joven: 'Promesa', veterano: 'Veterano', ganga: 'Ganga', ia: 'Vende la IA' };
const aucTag = (a, seller) => { const l = seller && seller.owner ? 'Vende ' + seller.name : AUC_TAG[a.kind] || (seller ? 'Vende la IA' : ''); return l ? `<span class="auc-tag${seller && seller.owner ? ' friend' : ''}">${esc(l)}</span>` : ''; };
const AUC_DUR = [[30, '30 minutos'], [120, '2 horas'], [360, '6 horas'], [720, '12 horas'], [1440, '24 horas']];
const durTxt = m => (AUC_DUR.find(x => x[0] === m) || [0, m + ' min'])[1];
function canAfford(price) { return D.fin(D.myIdx).cash >= price; }
function marketView() {
  if (!D.my) return pickTeamView();
  if (S.msub === 'subastas') { try { localStorage.setItem('aucSeen', Date.now()); } catch (e) {} }
  const subs = [['subastas', 'Subastas'], ['sobres', 'Sobres'], ['libres', 'Libres'], ['equipos', 'Rivales'], ['ofertas', 'Ofertas']];
  let html = `<div class="sub i3">${subs.map(([k, l]) => `<button data-act="msub" data-arg="${k}" aria-pressed="${S.msub === k}">${subI(k)}${l}</button>`).join('')}</div>`;
  if (S.msub === 'sobres') {
    html += packsView();
  } else if (S.msub === 'subastas') {
    html += auctionsView();
  } else if (S.msub === 'equipos') {
    const others = D.teams.filter(t => t.id !== D.my.id), t = others.find(x => x.id === S.otherTeam) || others[0];
    html += `<section class="panel"><label class="f">Equipo<select id="m-team" data-chg="mteam">${others.map(x => `<option value="${x.id}" ${x === t ? 'selected' : ''}>${esc(x.name)}${x.owner ? '' : ' (IA)'}</option>`).join('')}</select></label>
    <p class="small mute" style="margin:10px 0">${t.owner ? 'Equipo de un amigo: le mandas una oferta y él decide.' : 'Equipo de la IA: vende si pagas un 35% más de lo que vale el jugador.'}</p>${squadList(t)}</section>`;
  } else if (S.msub === 'ofertas') {
    const offs = Object.values(S.offers).sort((a, b) => b.t - a.t);
    const rec = offs.filter(o => o.to === D.my.id), sent = offs.filter(o => o.from === D.my.id);
    const li = (o, mine) => { const p = E.player(o.pid), other = S.teams[mine ? o.to : o.from]; const exp = o.ai && o.status === 'pend' && Date.now() > o.exp, stt = exp ? 'Caducada' : { pend: 'Pendiente', ok: 'Aceptada', no: 'Rechazada' }[o.status] + (o.ai ? ' · IA' : ''); const act = o.status === 'pend' && !exp, poor = act && !mine && other && D.fin(other.idx).cash < o.price; return `<div class="prow offr">${posTag(p)}<span class="pname">${esc(p.name)}<small>${mine ? 'A' : 'De'} ${esc(other?.name || '?')} · ${poor ? '<b class="neg-amt">ahora no le llega el dinero</b>' : stt}</small></span><span class="val">${money(o.price)}</span>${act ? `<span class="offb">` : ''}${act ? (mine ? `<button class="btn sm ghost" data-act="offcancel" data-arg="${o.id}">Retirar</button>` : `<button class="btn sm" data-act="offok" data-arg="${o.id}" ${poor ? 'disabled' : ''}>Aceptar</button><button class="btn sm ghost" data-act="offno" data-arg="${o.id}">Rechazar</button>`) + '</span>' : ''}</div>`; };
    html += `<div class="grid"><section class="panel"><h3>${hI('apreton')}Recibidas</h3><div class="rows">${rec.map(o => li(o, false)).join('') || '<p class="mute">Nadie ha pujado por tus jugadores todavía.</p>'}</div></section><section class="panel"><h3>${hI('nav-mercado')}Enviadas</h3><div class="rows">${sent.map(o => li(o, true)).join('') || '<p class="mute">No has enviado ofertas.</p>'}</div></section></div>`;
  } else {
    let ids = E.freeAgents(D.owned);
    if (S.fpos) ids = ids.filter(id => E.posList(E.player(id)).includes(S.fpos));
    if (S.q) { const q = S.q.toLowerCase(); ids = ids.filter(id => E.player(id).name.toLowerCase().includes(q)); }
    const sorters = { ovr: (a, b) => ovrOf(b) - ovrOf(a), precio: (a, b) => E.pval(a, D.Sx, 0) - E.pval(b, D.Sx, 0), edad: (a, b) => E.age(E.player(a), D.Sx) - E.age(E.player(b), D.Sx) };
    ids.sort(sorters[S.sort] || sorters.ovr);
    html += `<section class="panel"><div class="fields" style="margin-bottom:10px"><label class="f">Buscar<input type="text" id="m-q" data-inp="q" value="${esc(S.q)}" placeholder="Nombre"></label><label class="f">Posición<select id="m-pos" data-chg="fpos"><option value="">Todas</option>${E.POS.map(p => `<option ${p === S.fpos ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label class="f">Ordenar<select id="m-sort" data-chg="sort">${[['ovr', 'Media'], ['precio', 'Precio'], ['edad', 'Edad']].map(([k, l]) => `<option value="${k}" ${k === S.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <p class="small mute">${ids.length} jugadores sin equipo. Fichar cuesta su valor de mercado. Tienes ${money(D.fin(D.myIdx).cash)} y ${D.my.squad.length}/${SQ_MAX} en plantilla.</p><div class="rows">${ids.slice(0, S.libN || 60).map(id => playerRow(id, null)).join('') || '<p class="mute">Nadie con ese filtro.</p>'}</div>${ids.length > (S.libN || 60) ? `<button class="btn ghost sm more" data-act="libmore">Ver 60 más (quedan ${ids.length - (S.libN || 60)})</button>` : ''}</section>`;
  }
  return html;
}

/* ---------- ciudad del club en Club → Construir: el estadio y las 6 instalaciones crecen con cada obra ----------
   Ilustraciones de Higgsfield (12 dic 2026): img/club/est0-5 (estadio por nivel), <inst>1 (niveles 1-2) y <inst>2 (niveles 3-4). */
const CPX_SPOT = { can: [18, 25], ent: [82, 25], tie: [12, 60], bar: [88, 60], park: [26, 88], med: [74, 88] };
const CPX_N = { can: 'Cantera', ent: 'Entreno', tie: 'Tienda', bar: 'Bares', park: 'Parking', med: 'Médico' };
function complexHTML(t) {
  const now = Date.now(), b = t.build && t.build.done > now ? t.build : null, lvl = E.stLvl(t);
  const spr = (src, x, y, w, cls = '') => `<img class="cpx-s ${cls}" src="${src}" alt="" draggable="false" style="left:${x}%;top:${y}%;width:${w}%;z-index:${Math.round(y)}" loading="lazy" decoding="async">`;
  const stB = b && b.k === 'stadium';
  let html = spr(`img/club/est${lvl}.webp`, 50, 57, 50) + (stB ? `<span class="cpx-crane" style="left:50%;top:30%">🏗️ ${cdText(b.done)}</span>` : '');
  for (const k of Object.keys(CPX_SPOT)) {
    const [x, y] = CPX_SPOT[k], l = E.facLvl(t, k), wip = b && b.k === k;
    if (l) html += spr(`img/club/${k}${l >= 3 ? 2 : 1}.webp`, x, y, l >= 3 ? 25 : 21) + `<span class="cpx-pip" style="left:${x}%;top:${y + 11}%">${'●'.repeat(l)}${'○'.repeat(4 - l)}</span>`;
    else html += `<span class="cpx-lot" style="left:${x}%;top:${y}%"><i>${wip ? '🏗️' : '+'}</i><small>${CPX_N[k]}</small></span>`;
    if (wip && l) html += `<span class="cpx-crane" style="left:${x}%;top:${y - 9}%">🏗️</span>`;
  }
  const lots = Object.values(CPX_SPOT).map(([x, y]) => `M180 ${152} L${(x * 3.6).toFixed(0)} ${(y * 2.7).toFixed(0)}`).join(' ');
  return `<div class="cpx" role="img" aria-label="Tu club: ${esc(E.STADIUM[lvl].n)} y ${Object.keys(CPX_SPOT).filter(k => E.facLvl(t, k)).length} instalaciones"><svg class="cpx-g" viewBox="0 0 360 270" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="cpxg" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#3f8a4a"/><stop offset="1" stop-color="#1d4a27"/></radialGradient></defs><polygon points="180,6 356,138 180,266 4,138" fill="url(#cpxg)" stroke="#0e2a17" stroke-width="2"/><path d="${lots}" stroke="#d8c79b" stroke-width="7" stroke-linecap="round" opacity=".35" fill="none"/></svg>${html}</div>`;
}
/* ---------- club ---------- */
function clubView() {
  if (!D.my) return pickTeamView() + adminPanel();
  const t = D.my, f = D.fin(D.myIdx), lvl = E.stLvl(t), nextL = E.STADIUM[(t.stadium || 0) + 1], tok = D.tok(D.myIdx), fans = D.fans(D.myIdx);
  const sub = S.csub || 'eco';
  const subs = [['eco', 'Finanzas'], ['inst', 'Construir'], ['vit', 'Vitrina'], ['tok', 'Tokens'], ['club', 'Mi club'], ...(S.owner ? [['gest', 'Gestión']] : [])];
  let html = `<div class="sub i3">${subs.map(([k, l]) => `<button data-act="csub" data-arg="${k}" aria-pressed="${sub === k}">${subI(k)}${l}</button>`).join('')}</div>`;
  if (sub === 'eco') {
    const ledA = (t.ledger || []).filter(x => x.why), led = ledA.slice(S.ledAll ? -60 : -8).reverse();
    const lastHome = [...D.all].reverse().map(d => d.m.find(m => m.h === D.myIdx)).find(Boolean);
    const bd = lastHome && lastHome.fin[0].d;
    const offers = E.sponsorOffers(t, D.Sx, fans), sp = t.spon && t.spon.s === D.Sx ? t.spon : null;
    html += `<div class="grid"><div class="stackp">${objectiveHTML()}<section class="panel"><div class="ph"><h3>${hI('finanzas')}Caja</h3><span class="big ${f.cash < 0 ? 'neg-amt' : ''}">${money(f.cash)}</span></div>
    <div class="kv"><div><b class="pos-amt">+${money(f.inc)}</b><span>Ingresos de partidos</span></div><div><b class="neg-amt">−${money(f.wage)}</b><span>Salarios y mantenimiento</span></div><div><b>${f.prizes ? '+' + money(f.prizes) : money(0)}</b><span>Premios de liga</span></div><div><b class="${f.ledger < 0 ? 'neg-amt' : 'pos-amt'}">${money(f.ledger)}</b><span>Fichajes y obras</span></div></div>
    ${bd ? `<h3 style="margin-top:16px">Último partido en casa</h3><ul class="ledger">${[['Entradas', bd.tix], ['Bares', bd.bar], ['Aparcamiento', bd.park], ['Merchandising', bd.merch], ['Patrocinio', bd.spon], ['Televisión', bd.tv], ['Prima del partido', bd.prz]].map(([l, v]) => `<li><span>${l}</span><b class="pos-amt">+${money(v || 0)}</b></li>`).join('')}<li><span>${(lastHome.att || 0).toLocaleString('es-ES')} espectadores</span><b></b></li></ul>` : ''}
    ${led.length ? `<h3 style="margin-top:16px">Movimientos</h3><ul class="ledger">${led.map(x => `<li><span>${esc(x.why)}</span><b class="${x.amt < 0 ? 'neg-amt' : 'pos-amt'}">${x.amt > 0 ? '+' : ''}${money(x.amt)}</b></li>`).join('')}</ul>${ledA.length > 8 ? `<button class="btn ghost sm more" data-act="ledall">${S.ledAll ? 'Ver menos' : 'Ver más movimientos'}</button>` : ''}` : ''}</section></div>
    <div class="stackp"><section class="panel"><h3>${hI('apreton')}Patrocinador de la temporada ${D.Sx}</h3>
    ${sp ? `<div class="kv" style="margin-top:10px"><div><b>${esc(sp.name)}</b><span>${esc(sp.tipo)}</span></div><div><b>${money(sp.pm)}</b><span>Por partido</span></div><div><b>${money(sp.pw)}</b><span>Extra por victoria</span></div></div>` :
    `<p class="small mute">Elige un contrato. Dura toda la temporada.</p><div class="rows">${offers.map(o => `<div class="prow spr"><span class="pname">${esc(o.name)} <span class="tag">${esc(o.tipo)}</span><small>${money(o.pm)} por partido${o.pw ? ' + ' + money(o.pw) + ' por victoria' : ''}</small></span><button class="btn sm" data-act="sponsor" data-arg="${o.id}">Firmar</button></div>`).join('')}</div>`}</section>
    <section class="panel"><h3>${hI('megafono')}Aficionados</h3><div class="kv" style="margin-top:10px"><div><b>${fans.toLocaleString('es-ES')}</b><span>Socios y seguidores</span></div><div><b>${t.squad.filter(id => ovrOf(id, t) >= 85).length}</b><span>Estrellas (85+): venden más camisetas</span></div></div><p class="small mute" style="margin-top:8px">Ganar atrae aficionados; perder los aleja. Más aficionados llenan el estadio y compran en la tienda.</p></section></div></div>`;
  } else if (sub === 'inst') {
    const now = Date.now(), b = t.build && t.build.done > now ? t.build : null, fair = E.STADIUM[lvl].fair, price = t.price || fair;
    const eco = E.ecoOf(D.myIdx, { ...t, price }, D.all, D.Sx), est = E.matchIncome(eco, true, .5, false, false, .5);
    const SL = E.STADIUM[lvl], stB = b && b.k === 'stadium', full = fans * .85 > SL.cap;
    const bName = b ? (b.k === 'stadium' ? E.STADIUM[b.lvl].n : E.FAC[b.k].n + ' · nivel ' + b.lvl) : '';
    html += `<div class="grid"><div class="stackp"><section class="panel">
    ${complexHTML(t)}<div class="cpx-cap"><b>${esc(SL.n)}</b><span>${SL.cap.toLocaleString('es-ES')} asientos${stB ? ' · en obras ' + cdText(b.done) : ''}</span></div>
    <div class="ladder" aria-label="Nivel ${lvl + 1} de ${E.STADIUM.length}">${E.STADIUM.map((x, i) => `<i class="${i <= lvl ? 'on' : stB && i === b.lvl ? 'wip' : ''}"></i>`).join('')}</div>
    <div class="fanbar"><b>${fans.toLocaleString('es-ES')}</b><span class="mute">aficionados${full ? ' · se te queda gente fuera: toca ampliar' : ''}</span></div>
    ${b ? `<p class="note" style="margin-top:12px">En obras: <b>${esc(bName)}</b>. Termina ${cdText(b.done)}. <button class="btn sm y" data-act="finishbuild">Terminar ya · ${Math.ceil((b.done - now) / 43200000) * 2} ${IC.gem}</button></p>` : ''}
    ${nextL ? `<div class="prow" style="cursor:default;grid-template-columns:minmax(0,1fr) auto;margin-top:8px;border-top:1px solid var(--line)"><span class="pname" style="white-space:normal">Siguiente: ${esc(nextL.n)}<small style="white-space:normal">${esc(nextL.d)} ${nextL.cap.toLocaleString('es-ES')} asientos · ${nextL.h} h de obra</small>${stadiumGainHTML(t, lvl, nextL)}</span><button class="btn" data-act="stadium" ${b || !canAfford(nextL.cost) ? 'disabled' : ''}>${IC.build}${money(nextL.cost)}</button></div>` : '<p class="mute">Estadio al máximo.</p>'}
    </section>
    <section class="panel"><h3>${hI('ruleta/r3')}Precio de la entrada</h3><div class="price"><input type="range" id="c-price" min="5" max="150" step="1" value="${price}" data-chg="price" aria-label="Precio de la entrada"><b>${price} €</b></div>
    <p class="small mute">Precio justo para tu estadio: <b>${fair} €</b>. Con ${price} € esperas <b>${est.att.toLocaleString('es-ES')}</b> espectadores y <b>${money(est.d.tix + est.d.bar + est.d.park)}</b> entre taquilla, bares y parking por partido en casa.</p></section></div>
    <div class="stackp"><section class="panel"><h3>${hI('grua')}Instalaciones</h3><div class="facs">${Object.entries(E.FAC).map(([k, F]) => { const l = (t.fac || {})[k] || 0, act = E.facLvl(t, k), cost = F.cost[l], wip = b && b.k === k; return `<div class="facc"><div class="im" style="background-image:url(img/inst/${k}${act >= 3 ? '' : '1'}.webp);${act ? '' : 'filter:grayscale(1) brightness(.45)'}">${wip ? `<span class="crane" style="position:absolute;top:8px;left:8px;background:var(--tape);color:var(--tape-ink);font-family:var(--disp);font-weight:900;padding:1px 8px;text-transform:uppercase">En obras</span>` : ''}</div><div class="bd"><b>${esc(F.n)}</b><span class="pips" aria-label="Nivel ${act} de 4">${[1, 2, 3, 4].map(n => `<i class="${n <= act ? 'on' : ''}"></i>`).join('')}</span><p>${esc(F.d)}</p>${facIncHTML(k, l, cost)}<div class="row2">${l < 4 ? `<span class="small mute">Nivel ${l + 1} · ${12 * (l + 1)} h</span><button class="btn sm" data-act="build" data-arg="${k}" ${b || !canAfford(cost) ? 'disabled' : ''}>${money(cost)}</button>` : '<span class="tag sus">Máximo</span>'}</div></div></div>`; }).join('')}</div></section></div></div>`;
  } else if (sub === 'gest') {
    html += adminPanel();
  } else if (sub === 'vit') {
    html += vitrinaHTML(D.myIdx);
  } else if (sub === 'tok') {
    const d = t.daily || {}, todayK = today(), claimed = d.d === todayK, streak = d.d === yesterday() ? (d.streak || 0) + 1 : 1;
    const shop = [['Forma al 100%', '2 ' + IC.gem, 'En la ficha del jugador'], ['Curar una lesión', '4 ' + IC.gem, 'En la ficha del jugador'], ['Entreno extra', '2 ' + IC.gem, 'En Equipo · Entreno'], ['Ojeador premium', '3 ' + IC.gem, 'En Club · Mi club'], ['Terminar obras', '2 ' + IC.gem + ' / 12 h', 'En Club · Construir']];
    html += `<div class="grid"><section class="panel"><div class="ph"><h3>${hI('cofre')}Tus tokens</h3><span class="big">${tok}</span></div><ul class="facts"><li>+3 por victoria (+6 en un derbi)</li><li>+30 por ganar la liga</li>${duOn() ? `<li>Duelos contra amigos: de 1 a 5 tokens${duelTok(D.myIdx, true) ? `. Llevas ${duelTok(D.myIdx, true) > 0 ? '+' : '−'}${Math.abs(duelTok(D.myIdx, true))}` : ''}</li>` : ''}<li>Token diario: +2, y el 7.º día seguido +10 y un Sobre Oro gratis</li></ul>
    <button class="btn y" data-act="daily" ${claimed ? 'disabled' : ''}>${claimed ? 'Premio de hoy recogido' : `Recoger premio diario · +${dailyTok(streak)}`}</button><p class="small mute">${streakTxt(streak, claimed)}</p></section>
    <div class="stackp">${rulCard()}<section class="panel"><h3>${hI('ruleta/r6')}En qué gastarlos</h3><ul class="ledger">${shop.map(([a, b2, c]) => `<li><span><b>${a}</b><br><span class="small mute">${c}</span></span><b class="tk">${b2}</b></li>`).join('')}</ul></section></div></div>`;
  } else {
    html += `<div class="grid"><div class="stackp"><section class="panel"><h3>${hI('prismaticos')}Ojeador</h3><ul class="facts"><li>Promesa de 17-19 años</li><li>1 al día · ${money(SCOUT_COST)}</li><li>Cantera nivel ${E.facLvl(t, 'can')}</li></ul><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="scout" ${t.lastScout === today() || !canAfford(SCOUT_COST) || t.squad.length >= SQ_MAX ? 'disabled' : ''}>${t.lastScout === today() ? 'Ya buscó hoy' : 'Enviar al ojeador'}</button><button class="btn y" data-act="scout" data-arg="p" ${t.lastScout === today() || !canAfford(SCOUT_COST) || t.squad.length >= SQ_MAX || tok < 3 ? 'disabled' : ''}>Premium · 3 tokens</button></div></section>
    <section class="panel"><h3>${hI('nav-club')}Tu club</h3><div class="fields" style="margin-top:10px"><label class="f">Nombre<input type="text" id="c-name" maxlength="24" value="${esc(t.name)}"></label><label class="f">Siglas<input type="text" id="c-short" maxlength="3" value="${esc(t.short)}"></label></div>
    ${CRESTS.length ? `<div class="grp">Escudo</div><div class="crests"><button data-act="crestpick" data-arg="" aria-pressed="${!(S.pickCrest ?? t.crestImg)}" title="Escudo con tus colores">${crest({ ...t, crestImg: null }, 44)}</button>${CRESTS.filter(c => { const own = D.teams.find(x => x.crestImg === c); return !own || own.id === t.id; }).map(c => `<button data-act="crestpick" data-arg="${c}" aria-pressed="${(S.pickCrest ?? t.crestImg) === c}"><img src="${c}" width="44" height="49" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    <div class="grp">Colores</div><div class="colors">${COLORS.map((c, i) => `<button data-act="color" data-arg="${i}" aria-pressed="${c[0] === t.colors[0] && c[1] === t.colors[1]}" aria-label="Colores ${i + 1}" style="background:linear-gradient(135deg,${c[0]} 55%,${c[1]} 55%)"></button>`).join('')}</div>
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="saveclub">Guardar</button><button class="btn ghost" data-act="leave">Dejar el equipo a la IA</button></div></section>
    <section class="panel"><h3>${hI('pizarra')}¿Cómo se juega?</h3><p class="small mute">Repasa en un minuto lo básico: horarios, directo, alineación, mercado y club.</p><button class="btn" data-act="tutoagain">Ver el tutorial</button></section>${webPanel()}</div><div class="stackp">${tgPanel()}${S.owner ? `<section class="panel"><h3>${hI('mazo')}Eres el administrador</h3><p class="small mute">Quién lleva cada equipo, adelantar una jornada o empezar de cero: todo está en Gestión.</p><button class="btn y" data-act="csub" data-arg="gest">Abrir Gestión</button></section>` : ''}</div></div>`;
  }
  return html;
}
function yesterday() { const d = new Date(Date.now() - DAY); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
// los saldos (dinero y tokens) se calculan sumando estos registros: al recortar, lo recortado se suma en una línea de "saldo anterior" para que el saldo no cambie
const capLog = (arr, max, k) => { if (arr.length <= max) return arr; const cut = arr.slice(0, arr.length - max + 1); return [{ d: cut[cut.length - 1].d || 0, [k]: E.r1(cut.reduce((a, x) => a + (+x[k] || 0), 0)), why: 'Saldo anterior', carry: true }, ...arr.slice(arr.length - max + 1)]; };
const tokAdd = (t, n, why) => capLog([...(t.tok || []), { n, why, d: Date.now() }], 200, 'n');
function spendTok(n, why, patch) { const t = D.my; if (D.tok(D.myIdx) < n) { toast('No tienes tokens suficientes'); return null; } return saveTeam(t.id, { ...patch, tok: tokAdd(t, -n, why) }); }
/* ---------- versión web (Firebase): código de la liga ---------- */
const WEB = () => window.LIGA_WEB || null;
function webPanel() {
  const w = WEB(); if (!w) return '';
  return `<section class="panel"><h3>Código de la liga</h3><div class="code-big" aria-label="Código ${esc(w.code.split('').join(' '))}">${esc(w.code)}</div><p class="small mute">Pásaselo a tus amigos: entran en <b>${esc(w.host)}</b>, inician sesión y escriben este código. Cada uno coge un equipo libre.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn y" data-act="webshare">Invitar amigos</button><button class="btn ghost" data-act="webswitch">Mis ligas</button><button class="btn ghost" data-act="weblogout">Cerrar sesión</button></div></section>`;
}
const TG_BOT = 'LigaDeAmigosRifiBot';
function tgPanel() {
  const w = WEB(); if (!w) return '';
  return `<section class="panel"><h3>Avisos por Telegram</h3><p class="small mute">El bot avisa 10 minutos antes de cada partido (liga, copa y Champions), manda los resultados con goleadores y la clasificación, las ofertas por vuestros jugadores y lo que escribáis en el muro. Y pica: comenta cada jornada, hace la previa de los derbis, retransmite en directo los sorteos de Copa y Champions y trae noticias cada mañana.</p>
  <ol class="small" style="margin:8px 0 10px 18px;line-height:1.6"><li>Crea un grupo de Telegram con tus amigos (o usa uno que ya tengáis).</li><li>Añade a <b>@${TG_BOT}</b> al grupo.</li><li>En el grupo escribe: <code>/vincular ${esc(w.code)}</code></li></ol>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn y" href="https://t.me/${TG_BOT}?startgroup=liga" target="_blank" rel="noopener">Añadir el bot a un grupo</a><button class="btn ghost" data-act="tgcopy">Copiar /vincular ${esc(w.code)}</button></div></section>`;
}
/* ---------- gestión del administrador (27 dic 2026): los 14 equipos, quién los lleva y cambiarlo (IA o un amigo de la liga) ---------- */
const ctrlName = t => t.owner ? (t.owner === S.me ? 'Tú' : mgrName(t.owner)) : 'IA';
async function loadMembers(force) {
  if (!S.owner || !S.user || !S.user.members || S.memBusy || (S.mem && !force)) return; S.memBusy = true;
  try { S.mem = (await S.user.members()).filter(m => !m.bot); render(); } catch (e) { console.warn(e); S.mem = S.mem || []; } finally { S.memBusy = false; }
}
function adminTeams() {
  const pos = {}; D.table.forEach((r, i) => { pos[r.t] = i + 1; });
  const rows = D.teams.slice().sort((a, b) => (b.owner ? 1 : 0) - (a.owner ? 1 : 0) || (pos[a.idx] || 99) - (pos[b.idx] || 99)), hum = rows.filter(t => t.owner).length;
  const free = (S.mem || []).filter(m => !D.teams.some(t => t.owner === m.id));
  return `<section class="panel"><h3>${hI('nav-club')}Quién lleva cada equipo</h3><p class="small mute">${hum} con mánager y ${D.n - hum} de la IA. Pulsa <b>Cambiar</b> para dárselo a un amigo o pasarlo a la IA.</p>
  ${free.length ? `<p class="note">En la liga y sin equipo: <b>${free.map(m => esc(m.name || 'Sin nombre')).join(', ')}</b>.</p>` : ''}
  <div class="teams adm">${rows.map(t => { const avg = Math.round(t.squad.reduce((a, id) => a + ovrOf(id, t), 0) / t.squad.length); return `<div class="tm">${crest(t, 40)}<div><b>${esc(t.name)}</b><div class="small mute"><span class="ctl ${t.owner ? 'hu' : 'ia'}">${esc(ctrlName(t))}</span> ${pos[t.idx] ? pos[t.idx] + 'º · ' : ''}media ${avg}</div></div><button class="btn sm ghost" data-act="seeteam" data-arg="${t.id}">Ver</button><button class="btn sm" data-act="ctrl" data-arg="${t.id}">Cambiar</button></div>`; }).join('')}</div>
  <p class="small mute" style="margin-top:10px">Solo salen los amigos que ya han entrado en la liga con el código.</p>${WEB() ? '<button class="btn y" data-act="webshare">Invitar a un amigo</button>' : ''}</section>`;
}
function ctrlModal(id) {
  const t = S.teams[id], mem = S.mem || D.teams.filter(x => x.owner).map(x => ({ id: x.owner, name: mgrName(x.owner) }));
  const row = (uid, name, sub, on) => `<button class="ctlrow" data-act="ctrlset" data-arg="${t.id}:${uid}" ${on ? 'disabled' : ''}><b>${name}</b><small>${sub}</small>${on ? '<span class="tag sus">Ahora</span>' : ''}</button>`;
  return `<div class="ph" style="margin-right:48px"><h2>${esc(t.name)}</h2>${crest(t, 48)}</div><p class="mute small">Ahora lo lleva: <b>${esc(ctrlName(t))}</b>. ¿Quién quieres que lo lleve?</p>
  <div class="ctllist">${row('', 'La IA', 'Pone la alineación, la táctica y ficha sola', !t.owner)}
  ${mem.map(m => { const cur = D.teams.find(x => x.owner === m.id); return row(m.id, esc(m.id === S.me ? 'Tú' : m.name || 'Sin nombre'), cur ? (cur.id === t.id ? 'Ya lleva este equipo' : 'Lleva ' + esc(cur.name) + ': pasaría a la IA') : 'Sin equipo', t.owner === m.id); }).join('')}</div>
  <button class="btn ghost" data-act="seeteam" data-arg="${t.id}">Ver la plantilla</button>`;
}
// un equipo por persona: si el amigo ya llevaba otro, ese pasa a la IA. Los dos cambios se guardan juntos o ninguno.
// La bienvenida (WELCOME) es la misma que al coger equipo: una vez por persona y solo si nunca ha llevado ninguno.
async function ctrlGo(id, uid, cur0) {
  const old = uid && D.teams.find(x => x.owner === uid && x.id !== id), ids = old ? [id, old.id] : [id];
  const nw = uid && !old && D.Sx >= 2 && !D.teams.some(x => (x.welcomed || []).includes(uid)); let bad = false;
  const out = await saveTeams(ids, ([t, o]) => {
    if (!t || (t.owner || '') !== (cur0 || '') || (old && (!o || o.owner !== uid))) { bad = true; return null; }
    const w = [...new Set([...(t.welcomed || []), t.owner, uid].filter(Boolean))];
    return [{ owner: uid || null, lineup: null, welcomed: w, ...(nw ? { welcome: Date.now(), ledger: ledgerAdd(t, WELCOME.cash, 'Bienvenida a la liga'), tok: tokAdd(t, WELCOME.tok, 'Bienvenida a la liga') } : {}) }, ...(old ? [{ owner: null, lineup: null, welcomed: [...new Set([...(o.welcomed || []), uid])] }] : [])];
  });
  if (bad || !out) return toast('Ese equipo acaba de cambiar de mánager. Míralo otra vez.');
  const nm = uid === S.me ? 'ti' : (S.mem || []).find(m => m.id === uid)?.name || 'tu amigo'; toast(S.teams[id].name + (uid ? ' es ahora de ' + nm : ' lo lleva ahora la IA'));
}
function adminPanel() {
  if (!S.owner || !D) return '';
  const nextMd = D.nextMd; if (!S.mem) setTimeout(loadMembers, 0);
  return `<div class="grid">${adminTeams()}<div class="stackp"><section class="panel"><h3>${hI('calendario')}Calendario</h3><p class="small mute">Solo lo ves tú, como creador.</p>
  ${!D.done && nextMd <= D.total ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><button class="btn y" data-act="force" data-arg="live">Jugar jornada ${nextMd} ya (con directo)</button><button class="btn ghost" data-act="force" data-arg="now">Jugar jornada ${nextMd} sin directo</button></div><p class="small mute">El resto del calendario se mantiene: un partido al día a las ${esc(S.cfg.hour)}.</p>` : ''}
  ${D.done ? `<button class="btn y" data-act="newseason">Empezar temporada ${D.Sx + 1}</button><p class="small mute">Empieza mañana a las ${esc(S.cfg.hour)}. Se reparten los premios y los jugadores cumplen un año.</p>` : ''}</section>
  <section class="panel"><h3>Zona peligrosa</h3><p class="small mute">Borra equipos, resultados y ofertas de todos. No se puede deshacer.</p><button class="btn red" data-act="askwipe">Borrar liga y empezar de cero</button></section></div></div>`;
}

/* ---------- modales ---------- */
/* ---------- tutorial de bienvenida ---------- */
const hhmm = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
function tutoSteps() {
  const my = D.my, lg = hhmm(kickAt(1)), cp = hhmm(kickAt(1) + CUP_OFF()), fans = D.fans(D.myIdx).toLocaleString('es-ES'), cap = E.STADIUM[0].cap.toLocaleString('es-ES');
  const rivals = D.teams.filter(t => t.owner && t.id !== my.id).length, pres = Math.round(E.PRES_P * 100);
  return [
    { img: 'img/estadio/l0.webp', k: 'Bienvenido, míster', t: `El ${esc(my.name)} es tuyo`, d: `Empiezas desde abajo: un campo de regional para ${cap} personas y ${fans} aficionados. El objetivo es ganar la liga a tus amigos${rivals ? ` (${rivals} ya ${rivals > 1 ? 'están' : 'está'} dentro)` : ''} y convertir esto en un estadio de Champions.` },
    { img: 'img/stadium.webp', nav: 'inicio', k: 'Un partido al día', t: `Liga cada día a las ${lg}`, d: `Copa y Champions van en días alternos a las ${cp}. Si no te conectas, tu equipo juega igual con tu última alineación, así que nunca pierdes un partido por no estar.` },
    { img: 'img/grada.webp', nav: 'inicio', k: 'En directo y a la vez', t: 'Todos veis el mismo partido', d: `Dura ${Math.round(LIVE / 60000)} minutos y nadie puede adelantarlo: el resultado se decide mientras se juega. Si lo ves en directo, tu equipo rinde <b>+${Math.round(E.PRES_R * 100)}%</b> y tiene <b>+${Math.round(E.PRES_P2 * 100)}% de posesión</b>, y cada cambio de verdad (sustitución, puesto, táctica o formación) le da otro <b>+${Math.round(E.ORD_R * 100)}%</b> durante ${E.ORD_MIN} minutos. Verás si tu rival está conectado. Desde ahí cambias táctica y haces cambios.` },
    { img: 'img/vestuario.webp', nav: 'equipo', k: 'Alineación', t: 'Elige once, formación y táctica', d: 'En Equipo colocas a tus jugadores en la pizarra. Cada partido les quita en torno a un 25% de forma y recuperan un 18% al día: si no rotas, llegan fundidos al final de temporada.' },
    { img: 'img/entreno.webp', nav: 'equipo', k: 'Entreno y cantera', t: 'Hazlos mejores cada día', d: 'Un entrenamiento diario da experiencia y sube la media. El ojeador de la cantera te trae promesas jóvenes que pueden acabar siendo estrellas.' },
    { img: 'img/despacho.webp', nav: 'mercado', k: 'Mercado', t: 'Subastas, libres y ofertas', d: 'Puja en las subastas diarias, ficha jugadores libres o roba a tus amigos. Los clubes de la IA también harán ofertas por tus estrellas: tú decides si vendes.' },
    { img: 'img/estadio/l3.webp', nav: 'club', k: 'Tu club', t: 'Estadio, entradas e instalaciones', d: 'Amplía el estadio, ajusta el precio de la entrada (caro = menos gente) y construye tienda, bares, centro médico o ciudad deportiva. Los tokens sirven para curar lesiones y recuperar forma.' },
    { img: 'img/premios/derbi.webp', nav: 'liga', k: 'Entre amigos', t: 'Derbis, muro y vitrina', d: 'Ganar a un amigo da prima doble y el doble de tokens. Picaos en el muro de la liga, cumple el objetivo de la directiva y llena tu vitrina de trofeos.', last: true }
  ];
}
function tutoHTML(i) {
  const st = tutoSteps(), x = st[i];
  return `<div class="tuto-ov" role="dialog" aria-modal="true" aria-labelledby="tuto-t"><div class="tuto-card">
    <div class="tuto-img" style="background-image:url('${x.img}')"><span class="tuto-k">${x.k}</span></div>
    <div class="tuto-b"><h2 id="tuto-t">${x.t}</h2><p>${x.d}</p>
    <div class="tuto-dots" aria-label="Paso ${i + 1} de ${st.length}">${st.map((_, j) => `<i class="${j === i ? 'on' : j < i ? 'done' : ''}"></i>`).join('')}</div>
    <div class="tuto-a">${i ? `<button class="btn ghost" data-act="tuto" data-arg="${i - 1}">Atrás</button>` : `<button class="btn ghost" data-act="tutoend" data-arg="skip">Saltar</button>`}
    ${x.last ? `<button class="btn y" data-act="tutoend" data-arg="club">Personalizar mi club</button>` : `<button class="btn y" data-act="tuto" data-arg="${i + 1}">Siguiente</button>`}</div></div></div></div>`;
}
function maybeTuto() {
  if (!D || !D.my || D.my.tuto || S.tutoSeen || S.modal || VW) return;
  S.tutoSeen = true; S.modal = { type: 'tuto', i: 0 };
}
function modal() {
  const m = S.modal && !(S.modal.type === 'tuto' && !(D && D.my)) ? S.modal : null; // el tutorial necesita equipo (al coger uno, puede pintarse antes de que llegue el dueño)
  document.body.dataset.tutonav = m && m.type === 'tuto' ? (tutoSteps()[m.i].nav || '') : ''; if (!m) return '';
  if (m.type === 'tuto') return tutoHTML(m.i);
  let inner = '';
  if (m.type === 'ruleta') return rulModal(m);
  if (m.type === 'espwin') { const p = E.player(m.pid); return `<div class="ov rl-ov" data-act="ovclose"><div class="esp-win esp-win-${p.esp}" role="dialog" aria-modal="true" aria-label="${esc(p.name)}"><div class="rl-rays"></div>${espCard(m.pid, 'big')}<h2>¡${esc(p.name)}!</h2><p>Nueva ${p.esp === 'ley' ? 'leyenda' : 'carta de héroe'} en tu plantilla.</p><button class="btn y" data-act="close">¡Vamos!</button></div></div>`; }
  if (m.type === 'pack') return `<div class="ov pack-ov"><div class="pack-sheet" role="dialog" aria-modal="true" aria-label="Abriendo ${PACKS[m.kind].name}">${packModal(m)}</div></div>`;
  if (m.type === 'player') inner = playerModal(m.id);
  if (m.type === 'tacopt') inner = tacOptHTML(m);
  if (m.type === 'help') inner = helpHTML();
  if (m.type === 'baulswap') inner = baulSwapModal(m.pid);
  if (m.type === 'auction') { const p = E.player(m.id), v = mval(m.id, D.Sx, D.my.xp?.[m.id] || 0); let dv = 720; try { dv = +localStorage.getItem('auc-dur') || 720; } catch (e) {}
    inner = `<h2>Subastar a ${esc(p.name)}</h2><p class="mute">Precio de salida: <b>${money(E.r1(v * .6))}</b> (60% de su valor). Pujan tus amigos y los equipos de la IA que necesiten un ${esc(p.pos)}. Se lo lleva la puja más alta.</p>
    <label class="f">Duración<select id="auc-dur">${AUC_DUR.map(([k, l]) => `<option value="${k}" ${k === dv ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="small mute" style="margin:8px 0 12px">Cuanto más dure, más gente la verá. El bot la anuncia en el grupo de Telegram.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn y" data-act="auctiongo" data-arg="${m.id}">Poner en subasta</button><button class="btn ghost" data-act="close">Cancelar</button></div>`; }
  if (m.type === 'noticia') { const x = (S.noticias || {})[m.id]; inner = !x ? '<p class="mute">Esta noticia ya no está disponible.</p>' : x.img ? `<h2 style="margin-right:48px">${esc(x.caption || 'Noticia')}</h2><img class="noticia-big" src="${esc(x.img)}" alt="${esc(x.caption || 'Noticia')}"><p class="mute small">${agoTxt(x.t)}</p>` : `<h2 style="margin-right:48px">${esc(x.caption || 'Crónica')}</h2><p style="white-space:pre-line;line-height:1.55">${esc(x.text || '')}</p><p class="mute small">${agoTxt(x.t)}</p>`; }
  if (m.type === 'confirm') inner = `<h2>${esc(m.title)}</h2><p>${esc(m.text)}</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ${m.danger ? 'red' : 'y'}" data-act="confirm">${esc(m.ok || 'Confirmar')}</button><button class="btn ghost" data-act="close">Cancelar</button></div>`;
  if (m.type === 'team') { const t = S.teams[m.id]; inner = `<div class="ph" style="margin-right:48px"><h2>${esc(t.name)}</h2>${crest(t, 48)}</div><p class="mute small">${t.owner ? esc(mgrName(t.owner)) : 'Equipo de la IA'} · ${esc(E.STADIUM[E.stLvl(t)].n).toLowerCase()} de ${E.STADIUM[E.stLvl(t)].cap.toLocaleString('es-ES')} asientos</p>${S.owner ? `<button class="btn sm" style="margin:0 0 12px" data-act="ctrl" data-arg="${t.id}">Cambiar quién lo lleva</button>` : ''}${duOn() && D && D.my && t.owner && t.id !== D.my.id ? `<button class="btn y sm" style="margin:0 0 12px" data-act="duelos" data-arg="${+t.id.slice(1)}">Retar a un duelo</button>` : ''}${squadList(t)}`; }
  if (m.type === 'duelo') inner = duelModal(m.id);
  if (m.type === 'ctrl') inner = ctrlModal(m.id);
  if (m.type === 'offer') { const p = E.player(m.id); inner = `<h2>Oferta por ${esc(p.name)}</h2><p class="mute">Valor de mercado ${money(m.val)}. Tienes ${money(D.fin(D.myIdx).cash)}.</p><label class="f">Tu oferta (M€)<input type="number" id="o-price" min="0.1" step="0.1" value="${m.val}"></label><div style="display:flex;gap:8px;margin-top:12px"><button class="btn y" data-act="sendoffer" data-arg="${m.id}">Enviar oferta</button><button class="btn ghost" data-act="close">Cancelar</button></div>`; }
  if (m.type === 'friendly') {
    inner = `<h2>Partido amistoso</h2><p class="mute">Se simula al momento con tu alineación y tu táctica guardadas. No cuenta para la liga, no cansa ni lesiona a nadie, y no lo ve nadie más.</p>
    <label class="f">Rival<select id="f-rival">${D.teams.filter(t => t.id !== D.my.id).map(t => `<option value="${t.idx}">${esc(t.name)}${t.owner ? '' : ' (IA)'}</option>`).join('')}</select></label>
    <div class="fields" style="margin:12px 0">
    <label class="f">Ritmo<select id="f-speed"><option value="1">Ritmo de directo (${Math.round(LIVE / 60000)} min)</option><option value="4">Rápido x4 (${Math.round(LIVE / 240000)} min)</option><option value="h">Solo las jugadas</option></select></label></div>
    <button class="btn y" data-act="playfriendly">${IC.play}Jugar amistoso</button>`;
  }
  return `<div class="ov" data-act="ovclose"><div class="sheet" role="dialog" aria-modal="true"><button class="x" data-act="close" aria-label="Cerrar">${IC.x}</button>${inner}</div></div>`;
}
function playerModal(id) {
  const p = E.player(id), own = ownerOf(id), mine = own && D.my && own.id === D.my.id, o = ovrOf(id, own), a = E.age(p, D.Sx), v = E.value(o, a), st = D.stats[id] || {}, ss = own ? status(id) : null;
  let acts = '';
  const inBaul = !own && D.teams.find(t => (t.baul || []).some(b => b.pid === id));
  if (inBaul) acts = inBaul.id === D.my?.id ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn y" data-act="baulin" data-arg="${id}">Fichar desde el baúl</button><button class="btn ghost" data-act="baulsell" data-arg="${id}">Vender al 80 %</button></div>` : `<p class="small mute">🧳 Está en el baúl de ${esc(inBaul.name)}.</p>`;
  else if (D.my && !own && p.esp) acts = `<p class="small mute">Solo se consigue en su subasta especial, en el sobre de oro o como premio de campeón.</p>`;
  else if (D.my && !own) acts = `<button class="btn y" data-act="buyfree" data-arg="${id}" ${canAfford(v) && D.my.squad.length < SQ_MAX ? '' : 'disabled'}>Fichar por ${money(v)}</button>`;
  else if (D.my && own && !mine) acts = own.owner ? `<button class="btn y" data-act="offer" data-arg="${id}">Hacer oferta</button>` : `<button class="btn y" data-act="buyai" data-arg="${id}" ${canAfford(E.r1(v * 1.35)) && D.my.squad.length < SQ_MAX && own.squad.length > 17 ? '' : 'disabled'}>Comprar por ${money(E.r1(v * 1.35))}</button>${own.squad.length <= 17 ? '<p class="small mute">La IA no vende: se quedaría corta de plantilla.</p>' : ''}`;
  else if (mine) acts = `<div class="qa">${quickActsHTML(id)}</div>`;
  const cols = own ? own.colors : ['#5b6b94', '#ffffff'];
  return `<div class="pcard2">${pcard(id, own, 'lg', o)}<div class="pcard2-i"><h2>${esc(p.name)}</h2><div class="mute">${posTag(p)} ${flag(p.nat)} ${p.nat} · ${a} años</div><div class="mute pc-club">${own ? `${crest(own, 18)} ${esc(own.name)} · dorsal ${dorsalOf(id, own)}` : 'Sin equipo'}</div><div style="margin-top:4px">${stars(o)}</div>${p.esp ? `<p class="small mute" style="margin:6px 0 0">${p.esp === 'ley' ? 'Leyenda' : 'Héroe'}: no baja de media con la edad, no se puede liberar ni vender a la IA. Máximo ${ESP_MAX[p.esp]} por plantilla.</p>` : ''}</div></div>
  ${ss ? `<p class="note bad">${ss.why}: ${ss.n} jornada${ss.n > 1 ? 's' : ''} más.</p>` : ''}
  <div class="attrs">${(() => { const at = E.attrs(id, o), ks = p.pos === 'POR' ? ['por', 'fis', 'pas', 'vel'] : E.ATR; return ks.map(k => `<div><span>${E.ATR_N[k]}</span><span class="ab"><i style="width:${at[k]}%;background:${at[k] >= 85 ? 'var(--good)' : at[k] >= 70 ? 'var(--gold)' : 'var(--warn)'}"></i></span><b>${at[k]}</b></div>`).join(''); })()}</div>
  <div class="kv kv3" style="margin:12px 0"><div><b>${money(v)}</b><span>Valor</span></div><div><b>${moneyK(E.wage(v))}</b><span>Salario/jornada</span></div><div><b>${E.ceilOvr(id, D.Sx)}</b><span>Techo${own && !p.esp ? ' · exp. ' + nf(own.xp?.[id] || 0) + ' de ' + nf(E.xpCap(p)) : ''}</span></div><div><b>${own ? cond(id) + '%' : '100%'}</b><span>Forma</span></div><div><b>${st.apps || 0}</b><span>Partidos</span></div><div><b>${st.g || 0} / ${st.a || 0}</b><span>Goles / asist.</span></div><div><b>${st.apps ? (st.rs / st.apps).toFixed(1) : '–'}</b><span>Nota media</span></div></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">${acts}</div>`;
}
let VW = null;
let opener = null;
function trapTab(e, box) { if (e.key !== 'Tab') return; const f = [...box.querySelectorAll('button:not([disabled]),input,select,[tabindex="0"]')].filter(x => x.offsetParent); if (!f.length) return; const first = f[0], lastEl = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); } else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); } }

/* panel al acabar un partido: resultado, mejor jugador y, si es tu partido de liga, dinero, tokens y aficionados */
function endSummary(kind, doc, extra) {
  return m => {
    const H = teamByIdx(m.h), A = teamByIdx(m.a), my = D && D.my ? D.myIdx : -1, side = m.h === my ? 0 : m.a === my ? 1 : -1;
    const me = side < 0 ? null : side ? m.ag : m.hg, op = side < 0 ? null : side ? m.hg : m.ag;
    let pens = extra && extra.pens; const kk0 = doc && doc.pre ? doc.pre.findIndex(p => p.h === m.h && p.a === m.a) : -1; if ((kk0 >= 0 ? E.pensNeeded(doc, kk0, m) : m.hg === m.ag) && !pens && doc && (doc.at || 0) >= E.PENS_FROM && Date.now() < doc.at + LIVE) return `<h3 class="mv-endt">Empate</h3><div class="mv-ends">${crest(teamByIdx(m.h), 40)}<b>${m.hg}-${m.ag}</b>${crest(teamByIdx(m.a), 40)}</div><p class="mv-endp">¡Se decide en los penaltis! La tanda empieza ahora.</p>${(() => { const cc = { league: 'jor', cup: 'cup', cl: 'cl' }[kind], kk = doc.pre ? doc.pre.findIndex(p => p.h === m.h && p.a === m.a) : -1, pid = cc === 'jor' ? 's' + doc.season + '-m' + doc.md : 's' + doc.season + '-r' + doc.round; return cc && kk >= 0 ? `<div class="mv-endpk"><button class="btn y" data-act="pkopen" data-arg="${cc}|${pid}|${kk}">Ir a la tanda de penaltis</button></div>` : ''; })()}`;
    const res = side < 0 ? 'Final' : me > op ? '¡Victoria!' : me < op ? (pens && (side ? pens[1] > pens[0] : pens[0] > pens[1]) ? '¡Pasáis por penaltis!' : 'Derrota') : pens ? ((side ? pens[1] > pens[0] : pens[0] > pens[1]) ? (kind === 'league' ? '¡Ganáis en los penaltis!' : '¡Pasáis por penaltis!') : (kind === 'league' ? 'Perdéis en los penaltis' : 'Fuera por penaltis')) : 'Empate';
    const mvp = m.mvp ? E.player(m.mvp) : null, rt = m.mvp && m.rat ? m.rat[m.mvp] : null;
    const lg = extra && extra.c2 ? C2_LOGO[extra.c2.comp] : kind === 'cup' ? 'copa' : kind === 'cl' ? 'champions' : kind === 'league' ? 'liga' : null;
    let h = `${lg ? `<div class="mv-endl0">${compLogo(lg, 52)}</div>` : ''}<h3 class="mv-endt">${res}</h3><div class="mv-ends">${crest(H, 40)}<b>${m.hg}-${m.ag}</b>${crest(A, 40)}</div>${pens ? `<p class="mv-endp">Penaltis ${pens[0]}-${pens[1]}</p>` : ''}${presSummary(doc, m)}`;
    if (mvp) h += `<p class="mv-endp">Mejor jugador: <b>${esc(mvp.name)}</b>${rt ? ` · ${(+rt).toFixed(1)}` : ''}</p>`;
    if (kind === 'friendly') { if (S.fr) S.fr.m = m; return h + (m.hg === m.ag && S.fr ? `<div class="mv-endpk"><button class="btn y" data-act="pkfriendly">¡A penaltis! Chuta y para tú</button></div>` : '') + `<p class="mv-endn">Amistoso: no da dinero, tokens ni aficionados. Sirve para probar alineaciones y tácticas.</p>`; }
    if (side < 0) return h;
    if (extra && extra.c2 && (kind === 'cup' || kind === 'cl')) {
      const c = extra.c2, M = C2_MONEY[c.comp], TK = C2_TOK[c.comp], k0 = doc.pre ? doc.pre.findIndex(p => p.h === m.h && p.a === m.a) : -1, pz = extra.pens, won = m.hg !== m.ag ? (m.hg > m.ag ? m.h : m.a) === my : !!(pz && (pz[0] > pz[1] ? m.h : m.a) === my);
      const gate = side === 0 && m.fin ? c2Gate(m.fin[0].d) : 0, tot = M.p + (won ? M.w : 0) + gate;
      const g = doc.agg && k0 >= 0 && doc.agg[k0], glob = g ? `<p class="mv-endp">Global: ${m.hg + g[0]}-${m.ag + g[1]}</p>` : c.leg === 1 ? '<p class="mv-endp">Partido de ida: se decide en la vuelta</p>' : '';
      return h + glob + `<ul class="ledger mv-endl"><li><span>Por jugar · ${esc(E.C2_NAME[c.comp])}</span><b class="pos-amt">+${money(M.p)}</b></li>${won ? `<li><span>Por ganar el partido</span><b class="pos-amt">+${money(M.w)}</b></li>` : ''}${gate > 0 ? `<li><span>Taquilla</span><b class="pos-amt">+${money(gate)}</b></li>` : ''}<li class="tot"><span>Total del partido</span><b class="pos-amt">+${money(tot)}</b></li></ul>${won && TK.w ? `<div class="mv-endk"><span>${IC.gem}<b>+${TK.w}</b> tokens</span></div>` : ''}`;
    }
    if (kind === 'cup') return h + `<p class="mv-endn">En la copa no hay taquilla ni tokens: el campeón se lleva ${money(12)} y el finalista ${money(5)}.</p>`;
    if (kind === 'cl') { const won = me > op || (pens && (side ? pens[1] > pens[0] : pens[0] > pens[1])); return h + (extra && extra.final ? `<p class="mv-endn">${won ? `¡Campeones de la Champions! +${money(CL_PRIZE.champ + CL_PRIZE.win)} y +${CL_TOK.champ + CL_TOK.win} tokens.` : `Subcampeones: +${money(CL_PRIZE.final)}.`}</p>` : `<div class="mv-endk"><span>${IC.gem}<b>+${won ? CL_TOK.win : 0}</b> tokens</span><span><b class="pos-amt">+${money(won ? CL_PRIZE.win : 0)}</b> premio</span></div>`); }
    const f = m.fin && m.fin[side]; if (!f) return h;
    const d = f.d || {}, rows = [['Entradas' + (f.att ? ` · ${f.att.toLocaleString('es-ES')} espectadores` : ''), d.tix], ['Bares y restaurantes', d.bar], ['Aparcamiento', d.park], ['Tienda y camisetas', d.merch], ['Patrocinador', d.spon], ['Televisión', d.tv], ['Prima del partido', d.prz]].filter(x => x[1] > 0);
    const T2 = (doc.season || 1) >= 2, cost = (f.wage || 0) + (f.mant || 0), net = (f.inc || 0) - cost, tk = me > op ? (m.derby ? (T2 ? 6 : 4) : (T2 ? 3 : 2)) : me === op ? 1 : 0;
    if (m.derby) h += `<p class="mv-endn"><b class="derby">Derbi</b> ${me > op ? 'ganado: prima doble y tokens dobles.' : 'entre amigos: el ganador cobra prima doble y tokens dobles.'}</p>`;
    const before = D.all.filter(x => x.season < doc.season || (x.season === doc.season && x.md < doc.md)), team = teamByIdx(my);
    const fansGain = E.fansOf(my, team, [...before, { m: [m] }]) - E.fansOf(my, team, before);
    h += `<ul class="ledger mv-endl">${rows.map(([l, v]) => `<li><span>${l}</span><b class="pos-amt">+${money(v)}</b></li>`).join('')}<li><span>Sueldos y mantenimiento</span><b class="neg-amt">−${money(cost)}</b></li><li class="tot"><span>Balance del partido</span><b class="${net < 0 ? 'neg-amt' : 'pos-amt'}">${net < 0 ? '−' : '+'}${money(Math.abs(net))}</b></li></ul>
    <div class="mv-endk"><span>${IC.gem}<b>+${tk}</b> tokens</span><span><b class="${fansGain < 0 ? 'neg-amt' : 'pos-amt'}">${fansGain < 0 ? '' : '+'}${fansGain.toLocaleString('es-ES')}</b> aficionados</span></div>`;
    return h;
  };
}
function liveOpts(col, id, doc, k) {
  const m = doc.m[k], live = Date.now() < doc.at + LIVE ? { at: doc.at } : null, mine = !!(D && D.myIdx >= 0 && (m.h === D.myIdx || m.a === D.myIdx));
  const note = !live ? null : () => {
    const now = Date.now(), here = presentTeams(now), mySide = mine ? (m.h === D.myIdx ? 0 : 1) : -1, opp = mySide < 0 ? null : mySide ? m.h : m.a;
    const chips = [m.h, m.a].filter(i => i !== D.myIdx && (S.teams['t' + i] || {}).owner).map(i => `<span class="rivp ${here.includes(i) ? 'on' : 'off'}">${rivTxt(i, 0, now)}</span>`).join(' ');
    if (mySide < 0) return 'Mismo partido y mismo minuto para todos' + (chips ? ' · ' + chips : '');
    const nb = !!(doc.pre && doc.pre[k] && doc.pre[k].pb);
    const bonus = nb ? `+${Math.round(E.PRES_R * 100)}% rendimiento y +${Math.round(E.PRES_P2 * 100)}% posesión` : `+${Math.round(E.PRES_P * 100)}% posesión`;
    return `<b>${bonus}</b> mientras lo veas${nb ? ` · cada cambio real: +${Math.round(E.ORD_R * 100)}% durante ${E.ORD_MIN} min` : ''}${chips ? '<br>' + chips : (opp != null && !(S.teams['t' + opp] || {}).owner ? ' · rival de la IA' : '')}`;
  };
  // para el visor: mi lado y mis órdenes (el chip «+6 % · 15'» y el aviso cuando el rival hace una sustitución; su táctica solo si es de la IA)
  const mySide = mine ? (m.h === D.myIdx ? 0 : 1) : null, myOrders = mine ? () => ((S.orders[ordKey(col, doc, D.myIdx)] || {}).list || []) : null;
  return { live, liveNote: note, mySide, myOrders, after: v => { v.key = { col, id, k }; v.sig = null; v.liveMine = !!(live && mine); if (live && mine) presT = 0; } };
}
/* Palco VIP 3D: va en un iframe aparte (palco/). Si no carga o falla, se cierra solo y sigue la vista normal. */
let PALCO = null;
/* Ciudad deportiva 3D (beta): mismo iframe aislado que el palco, en modo ciudad */
const cityCard = () => S.flags && S.flags.ciudad === false ? '' : `<section class="panel city-card"><div class="ph"><h3>Ciudad deportiva 3D <span class="beta">beta</span></h3></div><p class="small mute">Pasea por tu club: estadio con palco VIP, entrenamientos, tienda y bar con las noticias de la liga. Mejor con el móvil en horizontal.</p><div class="acts"><button class="btn y" data-act="ciudad">Entrar en la ciudad</button></div></section>`;
function openCity() {
  if (PALCO || !D || !D.my) return;
  const team = t => ({ name: (t && t.name) || 'Equipo', short: (t && (t.short || (t.name || '').slice(0, 3).toUpperCase())) || 'EQU', colors: (t && t.colors) || ['#1f9d55', '#f2f5ee'] });
  const el = document.createElement('div'); el.className = 'palco-ov city'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ciudad deportiva 3D');
  el.innerHTML = '<iframe src="palco/index.html?city=1" title="Ciudad deportiva 3D" allow="autoplay; fullscreen"></iframe><button class="palco-x" aria-label="Salir de la ciudad">' + IC.x + '</button>';
  document.body.appendChild(el);
  const fr = el.querySelector('iframe');
  const on = e => {
    if (e.origin !== location.origin || e.source !== fr.contentWindow || !e.data) return;
    const t = e.data.type;
    if (t === 'palco-ready') {
      clearTimeout(PALCO.to); PALCO.ready = true; el.classList.add('ready');
      let d = {};
      try {
        const nx = myNext(), lastDoc = [...D.revealed].reverse().find(x => x.m.some(m => m.h === D.myIdx || m.a === D.myIdx)), lm = lastDoc && lastDoc.m.find(m => m.h === D.myIdx || m.a === D.myIdx);
        const lv = E.stLvl(D.my), rivIdx = nx ? (nx.live ? (nx.m.h === D.myIdx ? nx.m.a : nx.m.h) : (nx.h === D.myIdx ? nx.a : nx.h)) : -1, riv = rivIdx >= 0 ? teamByIdx(rivIdx) : null;
        const today = nx && (nx.live || new Date(nx.at).toDateString() === new Date().toDateString());
        const news = [];
        if (nx && riv) news.push(`${nx.live ? 'EN DIRECTO' : today ? 'HOY ' + S.cfg.hour : 'PRÓXIMO'} · ${D.my.name} contra ${riv.name}`);
        if (lm) news.push(`ÚLTIMO PARTIDO · ${teamByIdx(lm.h).name} ${lm.hg}-${lm.ag} ${teamByIdx(lm.a).name}`);
        Object.values(S.noticias || {}).filter(x => x && x.t && x.caption).sort((a, b) => b.t - a.t).slice(0, 3).forEach(x => news.push(String(x.caption).slice(0, 140)));
        d = { team: team(D.my), level: lv <= 1 ? 1 : lv <= 3 ? 2 : 3, matchToday: !!today, rival: riv ? team(riv) : null, news, trophies: [],
          last: lm ? { m: lm, H: team(teamByIdx(lm.h)), A: team(teamByIdx(lm.a)) } : null };
      } catch (err) { console.warn(err); }
      fr.contentWindow.postMessage({ type: 'city-init', ...d }, location.origin);
    } else if (t === 'city-nav') { const tab = String(e.data.tab || ''); closePalco(); if (['equipo', 'mercado', 'club', 'liga', 'inicio'].includes(tab)) ACT.go(tab); }
    else if (t === 'palco-close') closePalco();
    else if (t === 'palco-error') closePalco('La ciudad no ha podido cargar. Sigues en el juego normal.');
  };
  PALCO = { el, on, to: setTimeout(() => closePalco('La ciudad tarda demasiado en cargar. Sigues en el juego normal.'), 45000) };
  addEventListener('message', on);
  el.querySelector('.palco-x').addEventListener('click', () => closePalco());
}
function closePalco(msg) { if (!PALCO) return; clearTimeout(PALCO.to); removeEventListener('message', PALCO.on); PALCO.el.remove(); PALCO = null; if (VW && VW.hold) VW.hold(false); if (msg) toast(msg); VW && VW.el && VW.el.querySelector('.mvx')?.focus(); }
function openPalco(opts, r) {
  if (PALCO || !opts.match) return;
  const team = t => ({ name: (t && t.name) || 'Equipo', short: (t && (t.short || (t.name || '').slice(0, 3).toUpperCase())) || 'EQU', colors: (t && t.colors) || ['#1f9d55', '#f2f5ee'] });
  const el = document.createElement('div'); el.className = 'palco-ov'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Palco VIP 3D');
  el.innerHTML = '<iframe src="palco/index.html?embed=1" title="Palco VIP 3D" allow="autoplay; fullscreen"></iframe><button class="palco-x" aria-label="Cerrar palco">' + IC.x + '</button>';
  document.body.appendChild(el);
  const fr = el.querySelector('iframe');
  const on = e => {
    if (e.origin !== location.origin || e.source !== fr.contentWindow || !e.data) return;
    const t = e.data.type;
    if (t === 'palco-ready') { clearTimeout(PALCO.to); PALCO.ready = true; fr.contentWindow.postMessage({ type: 'palco-match', m: (VW && VW.curM) || opts.match, H: team(opts.H), A: team(opts.A), live: opts.live && Date.now() < opts.live.at + LIVE ? opts.live.at : 0, startR: opts.live || !(r > 3) ? 0 : r }, location.origin); }
    else if (t === 'palco-close') { const pr = +e.data.r; closePalco(); if (VW && !opts.live && pr > 0) VW.seek(pr); }
    else if (t === 'palco-error') closePalco('El palco no ha podido cargar. Sigues en la vista normal.');
  };
  if (VW && VW.hold) VW.hold(true);
  PALCO = { el, on, to: setTimeout(() => closePalco('El palco tarda demasiado en cargar. Sigues en la vista normal.'), 45000) };
  addEventListener('message', on);
  el.querySelector('.palco-x').addEventListener('click', () => { let pr = 0; try { const c = fr.contentWindow.__city; if (c && c.mode === 'match') pr = c.RM.r; } catch (e) { } closePalco(); if (VW && !opts.live && pr > 0) VW.seek(pr); });
}
/* ---------- tanda de penaltis (en directo o en amistoso) ---------- */
const PK_COL = { jor: 'jornadas', cup: 'copa', cl: 'champions' }, PK_RAW = () => ({ jor: S.jor, cup: S.cupRaw, cl: S.clRaw });
let PK = null; const pkSeen = {};
function pkLiveState(o) {
  const raw = PK_RAW()[o.cc][o.id]; if (!raw) return null;
  const d = withVivo(PK_COL[o.cc], o.id, raw), lv = lvOf(d, Date.now()), r = resolveDoc(d, o.cc), m = r.m[o.k];
  const picks = pkPicksOf(d, o.k); for (const i in o.mine) picks[i] = { ...(picks[i] || {}), ...o.mine[i] };
  return { m, res: E.shootout(d.pre[o.k], m, pkSeed(d, o.k, lv), picks, pkHere(d, o.k, lv)) };
}
// ¿se puede usar la vista 3D? (WebGL2 y no desactivada por el usuario)
const pk3dOk = () => { try { if (localStorage.getItem('pk-3d') === '0') return false; } catch (e) { } try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } };
function pkOpen(o) {
  if (PK) pkClose();
  try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => { }); } catch (e) { }
  if (PALCO) closePalco();
  const el = document.createElement('div'); el.className = 'pk-ov'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Tanda de penaltis');
  const H = o.H, A = o.A, use3d = pk3dOk();
  el.innerHTML = `<div class="pk-box"><button class="pk-x" aria-label="Cerrar">${IC.x}</button>
  <div class="pk-head"><div class="pk-t">${crest(H, 34)}<b>${esc(H.short || H.name)}</b></div><div class="pk-sc">0 - 0</div><div class="pk-t r"><b>${esc(A.short || A.name)}</b>${crest(A, 34)}</div></div>
  <div class="pk-dots"><div class="pk-d0"></div><div class="pk-d1"></div></div>
  <div class="pk-role" aria-live="assertive"></div>
  <div class="pk-stage"><div class="pk-goal">${[0, 1, 2, 3, 4, 5].map(z => `<button class="pk-z" data-z="${z}" aria-label="Chutar ${z < 3 ? 'arriba' : 'abajo'} ${['a la izquierda', 'al centro', 'a la derecha'][z % 3]}" disabled></button>`).join('')}<div class="pk-gk"><i class="pk-arm l"></i><i class="pk-arm r"></i></div><div class="pk-ball"></div></div>
    ${use3d ? '<iframe class="pk-3d" src="penaltis/index.html" title="Tanda de penaltis en 3D" allow="autoplay"></iframe><div class="pk-load"><i></i>Preparando el estadio…</div>' : ''}</div>
  <div class="pk-who"></div><div class="pk-ctl"></div><div class="pk-msg" aria-live="polite"></div>
  <div class="pk-foot">${use3d ? '<button class="pk-vt" data-pkv="2d">Vista simple</button>' : (() => { try { return localStorage.getItem('pk-3d') === '0' ? '<button class="pk-vt" data-pkv="3d">Ver en 3D (la próxima tanda)</button>' : ''; } catch (e) { return ''; } })()}</div></div>`;
  document.body.appendChild(el);
  PK = { ...o, el, mine: {}, last: -1, sent: '', llega: -1, fr: el.querySelector('.pk-3d') }; el.classList.toggle('wait3d', !!PK.fr);
  el.querySelector('.pk-x').addEventListener('click', pkClose);
  el.querySelectorAll('.pk-z').forEach(b => b.addEventListener('click', () => pkPick('s', +b.dataset.z)));
  el.querySelector('.pk-ctl').addEventListener('click', e => { const b = e.target.closest('[data-dv]'); if (b) pkPick('d', +b.dataset.dv); });
  el.querySelector('.pk-foot').addEventListener('click', e => { const b = e.target.closest('[data-pkv]'); if (!b) return; const v = b.dataset.pkv; try { localStorage.setItem('pk-3d', v === '2d' ? '0' : '1'); } catch (er) { } if (v === '2d') { pkDrop3d(); b.remove(); } else toast('Hecho: la próxima tanda se verá en 3D'); });
  if (PK.fr) {
    const fr = PK.fr;
    PK.onMsg = e => {
      if (!PK || e.source !== fr.contentWindow || e.origin !== location.origin || !e.data) return; const t = e.data.type;
      if (t === 'palco-ready') fr.contentWindow.postMessage({ type: 'pk-init', H: pkKit(H), A: pkKit(A) }, location.origin);
      else if (t === 'pk-ok') { clearTimeout(PK.to3d); PK.sent = ''; el.classList.remove('wait3d'); el.classList.add('is3d'); pkRender(); }
      else if (t === 'pk-pick') pkPick(e.data.role === 'd' ? 'd' : 's', +e.data.v);
      else if (t === 'pk-llega') { PK.llega = +e.data.i; pkRender(); }
      else if (t === 'palco-error') pkDrop3d();
    };
    addEventListener('message', PK.onMsg);
    PK.to3d = setTimeout(() => { if (PK && !PK.el.classList.contains('is3d')) pkDrop3d(); }, 30000);
  }
  PK.timer = setInterval(pkRender, 200); pkRender();
}
// lo que necesita la escena 3D de cada equipo y de cada jugador (apellido y dorsal para la espalda)
const pkKit = t => ({ name: t.short && t.name.length > 16 ? t.short : t.name, colors: t.colors, crest: t.crestImg || null });
const pkTk = (id, t) => { try { return { n: shortSur(E.player(id).name), num: dorsalOf(id, t) }; } catch (e) { return { n: '', num: '' }; } };
// si el 3D falla o tarda, se sigue con la vista simple sin cortar la tanda
function pkDrop3d() { if (!PK || !PK.fr) return; clearTimeout(PK.to3d); PK.el.classList.remove('is3d', 'wait3d'); PK.fr.remove(); PK.el.querySelector('.pk-load')?.remove(); PK.fr = null; if (PK.onMsg) removeEventListener('message', PK.onMsg); }
function pkClose() { if (!PK) return; clearInterval(PK.timer); clearTimeout(PK.to3d); if (PK.onMsg) removeEventListener('message', PK.onMsg); PK.el.remove(); PK = null; }
function pkPhase(now) {
  const t = now - PK.at0 - E.PK_INTRO; if (t < 0) return { intro: true, left: Math.ceil(-t / 1000) };
  const cur = Math.floor(t / E.PK_MS), e = t - cur * E.PK_MS; return { cur, choosing: cur < E.PK_LIVE && e < E.PK_CHOOSE, left: Math.ceil((E.PK_CHOOSE - e) / 1000) };
}
function pkPick(role, v) {
  if (!PK) return; const ph = pkPhase(Date.now()); if (ph.intro || !ph.choosing) return;
  const i = ph.cur, s = i % 2, mine = PK.mySide; if ((role === 's' && mine !== s) || (role === 'd' && mine !== 1 - s)) return;
  if (PK.mine[i] && PK.mine[i][role] != null) return;
  (PK.mine[i] = PK.mine[i] || {})[role] = v;
  if (PK.mode === 'local') (PK.local[i] = PK.local[i] || {})[role] = v;
  else S.db.doc('vivo/' + PK_COL[PK.cc] + '_' + PK.id).update({ ['pk_' + PK.k + '_' + i + '_' + role]: { v, t: Date.now(), by: S.me } }).catch(e => { console.warn(e); toast('No se ha podido enviar tu elección'); });
  pkRender();
}
const PK_RES = { gol: '¡GOL!', parada: '¡PARADA!', fuera: '¡FUERA!', palo: '¡AL PALO!' };
function pkSend(msg) { if (!PK || !PK.fr || !PK.fr.contentWindow) return; const j = JSON.stringify(msg); if (j === PK.sent) return; PK.sent = j; try { PK.fr.contentWindow.postMessage(msg, location.origin); } catch (e) { } }
function pkRender() {
  if (!PK) return; const now = Date.now(), el = PK.el;
  const st = PK.mode === 'local' ? { res: E.shootout(PK.pre, PK.m, PK.seed, PK.local, PK.here) } : pkLiveState(PK); if (!st) return;
  const K = st.res.kicks, ph = pkPhase(now), H = PK.H, A = PK.A, nm = id => esc(E.player(id).name.split(' ').slice(-1)[0]);
  // en 3D el resultado no se enseña hasta que el balón llega a la portería (avisa la escena; por si acaso, como mucho 1,9 s)
  const cae = !ph.intro && !ph.choosing && (!el.classList.contains('is3d') || PK.llega === ph.cur || now - PK.at0 - E.PK_INTRO - ph.cur * E.PK_MS > E.PK_CHOOSE + 1900);
  const shown = ph.intro ? 0 : ph.cur >= E.PK_LIVE ? K.length : Math.min(K.length, ph.cur + (cae ? 1 : 0));
  const xt = k => ({ tk: pkTk(k.p, k.s ? A : H), gk: pkTk(k.g, k.s ? H : A) }), v3 = el.classList.contains('is3d');
  if (!ph.intro && el.classList.contains('wait3d')) el.classList.remove('wait3d'); // aún cargando y ya toca elegir: vista simple
  // la tanda se da por acabada cuando ya se ha visto el último lanzamiento entero (antes saltaba al resultado justo cuando
  // empezaba a verse el último tiro y no se veía: arreglado el 15 dic 2026)
  const sc = shown ? K[shown - 1].sc : [0, 0], done = !ph.intro && ph.cur >= Math.min(K.length, E.PK_LIVE);
  el.querySelector('.pk-sc').textContent = `${sc[0]} - ${sc[1]}`;
  [0, 1].forEach(s => { const mine = K.slice(0, shown).filter(k => k.s === s); const n = Math.max(5, mine.length + (done ? 0 : 1)); el.querySelector('.pk-d' + s).innerHTML = [...Array(n)].map((_, j) => { const k = mine[j]; return `<i class="${k ? (k.res === 'gol' ? 'ok' : 'ko') : ''}"></i>`; }).join(''); });
  const gk = el.querySelector('.pk-gk'), ball = el.querySelector('.pk-ball'), who = el.querySelector('.pk-who'), ctl = el.querySelector('.pk-ctl'), msg = el.querySelector('.pk-msg'), role = el.querySelector('.pk-role'), zs = el.querySelectorAll('.pk-z');
  const setZ = on => zs.forEach(b => { b.disabled = !on; b.classList.toggle('on', !!on); });
  const side = PK.mySide, tname = t => esc(t.short || t.name);
  const setRole = (cls, big, small) => { role.className = 'pk-role ' + cls; role.innerHTML = `<b>${big}</b>${small ? `<small>${small}</small>` : ''}`; };
  if (done) {
    const w = sc[0] > sc[1] ? H : A, iWon = side >= 0 && (sc[0] > sc[1] ? 0 : 1) === side; setZ(false); ctl.innerHTML = '';
    setRole(side < 0 ? 'watch' : iWon ? 'win' : 'lose', side < 0 ? 'Final de la tanda' : iWon ? '¡HABÉIS GANADO!' : 'Habéis perdido', `${esc(w.name)} gana ${Math.max(...sc)}-${Math.min(...sc)} en los penaltis`); pkSend({ type: 'pk-final', s: w === H ? 0 : 1 });
    who.innerHTML = ''; msg.innerHTML = ''; el.querySelector('.pk-load')?.remove(); return;
  }
  if (ph.intro) {
    setZ(false); ctl.innerHTML = ''; gk.className = 'pk-gk'; ball.className = 'pk-ball';
    setRole('intro', `¡A PENALTIS EN ${ph.left}!`, side >= 0 ? 'Cuando chuta tu equipo, <b>desliza el dedo desde el balón</b> hasta donde quieres tirar. Cuando chuta el rival, <b>desliza hacia donde se tira tu portero</b>. Tienes 8 segundos cada vez.' : 'Empate: se decide en los penaltis.');
    const k0 = K[0]; who.innerHTML = k0 ? `Empieza ${tname(k0.s ? A : H)}: chuta <b>${nm(k0.p)}</b>` : ''; msg.innerHTML = '';
    if (k0) pkSend({ type: 'pk-state', i: 0, phase: 'intro', role: 'watch', picked: false, p: k0.p, g: k0.g, s: k0.s, ...xt(k0), kick: null });
    return;
  }
  const i = Math.min(ph.cur, K.length - 1), k = K[i], s = k.s, shoot = side === s, keep = side === 1 - s, T = s ? A : H;
  const n = Math.floor(i / 2) + 1;
  who.innerHTML = `Lanzamiento ${n}${i >= 10 ? ' · muerte súbita' : ' de 5'} de ${tname(T)}: chuta <b>${nm(k.p)}</b> · para <b>${nm(k.g)}</b>`;
  const picked = PK.mine[i] || {};
  if (ph.choosing) {
    gk.className = 'pk-gk'; ball.className = 'pk-ball'; msg.textContent = '';
    const cd = `<span class="pk-cd">${ph.left}</span>`;
    if (shoot) { setZ(picked.s == null); setRole('shoot', `⚽ TE TOCA CHUTAR ${picked.s == null ? cd : ''}`, picked.s == null ? v3 ? (i < 4 ? '<b>Desliza desde el balón</b> hasta donde quieres tirar. Si no eliges, chutas mal.' : '') : 'Toca en la portería dónde quieres tirar. Si no eliges, chutas mal.' : 'Elegido ✓ Esperando al portero…'); ctl.innerHTML = ''; }
    else if (keep) { setZ(false); setRole('keep', `🧤 TE TOCA PARAR ${picked.d == null ? cd : ''}`, picked.d == null ? v3 ? (i < 4 ? '<b>Desliza</b> hacia donde se tira tu portero, o pulsa un botón.' : '') : 'Elige hacia dónde se tira tu portero.' : 'Elegido ✓ Esperando el disparo…'); ctl.innerHTML = picked.d == null ? `<div class="pk-dv"><button class="btn" data-dv="${v3 ? 2 : 0}">← Izq.</button><button class="btn" data-dv="1">Centro</button><button class="btn" data-dv="${v3 ? 0 : 2}">Der. →</button></div>` : ''; } // en 3D se ve desde detrás del portero: su izquierda es la derecha del lanzador
    else { setZ(false); setRole('watch', `Chuta ${tname(T)} ${cd}`, ''); ctl.innerHTML = ''; }
    pkSend({ type: 'pk-state', i, phase: 'choose', role: shoot ? 'shoot' : keep ? 'keep' : 'watch', picked: shoot ? picked.s != null : keep ? picked.d != null : false, p: k.p, g: k.g, s, ...xt(k), kick: null });
  } else {
    setZ(false); ctl.innerHTML = '';
    gk.className = 'pk-gk d' + k.d; ball.className = 'pk-ball z' + k.z + ' ' + k.res;
    const good = side < 0 ? null : (s === side) === (k.res === 'gol');
    if (cae) setRole(good == null ? 'watch' : good ? 'win' : 'lose', PK_RES[k.res], `${nm(k.p)} (${tname(T)})${k.bad ? ' · tiro sin elegir' : ''}`); else setRole('watch', '&nbsp;', '');
    msg.innerHTML = '';
    pkSend({ type: 'pk-state', i, phase: 'show', role: 'watch', picked: true, p: k.p, g: k.g, s, ...xt(k), kick: { z: k.z, d: k.d, res: k.res } });
    if (cae && PK.last !== i) { PK.last = i; try { navigator.vibrate && navigator.vibrate(k.res === 'gol' ? 60 : [40, 40, 40]); } catch (e) { } }
  }
}
// abre la tanda en cuanto acaba un partido empatado tuyo (o el que estás viendo). Un partido con datos raros no bloquea a los demás.
function pkCheck() {
  if (PK || !D) return; const now = Date.now();
  for (const [cc, store] of Object.entries(PK_RAW())) for (const id in store || {}) {
    try {
      const d = store[id]; if (!d || !d.pre || !d.lv || (d.at || 0) < E.PENS_FROM || now < d.at + E.MATCH_MS || now >= d.at + LIVE) continue;
      const r = resolveDoc(withVivo(PK_COL[cc], id, d), cc);
      r.m.forEach((m, k) => {
        if (PK || !E.pensNeeded(r, k, m)) return; const key = cc + id + k; if (pkSeen[key]) return;
        const mine = D.myIdx >= 0 && (m.h === D.myIdx || m.a === D.myIdx), watching = VW && VW.key && VW.key.col === cc && VW.key.id === id && VW.key.k === k;
        if (!mine && !watching) return; pkOpenLive(cc, id, k);
      });
    } catch (e) { console.warn('pk', cc, id, e); }
  }
}
function pkOpenLive(cc, id, k) {
  const d = PK_RAW()[cc][id]; if (!d) return; const p = d.pre[k]; pkSeen[cc + id + k] = 1;
  pkOpen({ mode: 'live', cc, id, k, at0: d.at + E.MATCH_MS, H: teamByIdx(p.h), A: teamByIdx(p.a), mySide: D.myIdx === p.h ? 0 : D.myIdx === p.a ? 1 : -1 });
}
/* Panel de tácticas y cambios durante el partido (estilo Top Eleven): campo con tu once, banquillo debajo,
   tocas al que sale y al que entra, y confirmas. */
function openTacPanel(info, mg, okey) {
  document.querySelector('.tacov')?.remove();
  S.tacPend = S.tacPend || {}; const pend = S.tacPend[okey] = (S.tacPend[okey] || []).filter(x => x.m > info.mnow);
  const t = D.my, c1 = t.colors[0], c2 = t.colors[1];
  S.swapPend = S.swapPend || {}; const sw = S.swapPend[okey] = (S.swapPend[okey] || []).filter(x => x.m > info.mnow);
  // formación que hay de verdad en el campo ahora mismo (la del visor) y la pedida que aún no ha entrado (15 dic 2026: tras «Aplicar
  // táctica» el dibujo volvía a la formación vieja hasta que entraba la orden; ahora se dibuja ya la nueva con su minuto)
  const onForm = info.form; S.formPend = S.formPend || {}; S.tacPendT = S.tacPendT || {};
  const fp = S.formPend[okey], tp0 = S.tacPendT[okey];
  if (fp && fp.m > info.mnow && E.FORMS[fp.form]) info.form = fp.form; else delete S.formPend[okey];
  if (tp0 && tp0.m > info.mnow) info.tac = { ...info.tac, ...tp0.tac }; else delete S.tacPendT[okey];
  const st = { sel: null, bsel: null, swp: null, tac: { ...info.tac }, form: info.form };
  const fitLbl = (pl, pos) => { const f = E.fitP(pl, pos); return f >= .99 ? '<span class="tfit ok">Juega en su puesto</span>' : f >= .84 ? '<span class="tfit mid">Puesto parecido</span>' : '<span class="tfit bad">Fuera de su puesto</span>'; };
  const ov = document.createElement('div'); ov.className = 'tacov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Tácticas y cambios');
  document.body.appendChild(ov);
  const outIds = () => new Set(pend.map(x => x.out)), inIds = () => new Set(pend.map(x => x.in));
  const energy = p => Math.max(5, Math.round((info.full ? 100 : cond(p.id)) - 22 * Math.max(0, info.mnow - p.min0) / 90));
  const tokB = (p, cls, style, key) => {
    const pl = E.player(p.id), gk = p.pos === 'POR', en = energy(p), sel = st.sel === p.id || st.bsel === p.id || st.swp === p.id;
    return `<button class="tok tt ${cls} ${sel ? 'sel' : ''}" style="${style}" data-tp="${key}:${p.id}" aria-label="${esc(pl.name)}, ${p.pos || pl.pos}">
      <span class="jw">${shirt(gk ? '#facc15' : c1, gk ? '#111111' : c2, ovrOf(p.id, t), key === 'bn' ? 40 : 42)}${p.badge ? `<span class="tbadge ${p.badge.c}">${p.badge.t}</span>` : ''}<span class="tp">${p.pos || pl.pos}${p.arrow || ''}</span></span>
      <span class="n">${esc(surname(pl.name))}</span><span class="ce ${condCls(en)}" title="Forma física">⚡${en}</span></button>`;
  };
  function render() {
    const outs = outIds(), ins = inIds(), used = info.used + pend.length, left = Math.max(0, 5 - used);
    const field = info.on.filter(p => !outs.has(p.id)).map(p => ({ ...p }));
    pend.forEach(x => { const o = info.on.find(p => p.id === x.out); if (o) field.push({ ...o, id: x.in, min0: x.m, badge: { c: 'pend', t: 'min ' + x.m } }); });
    // cambios de puesto pedidos que aún no han entrado: se dibujan ya en su nuevo sitio
    sw.forEach(x => { const a = field.find(p => p.id === x.a), b = field.find(p => p.id === x.b); if (a && b) { [a.pos, b.pos] = [b.pos, a.pos]; [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y]; a.badge = b.badge = { c: 'pend', t: 'min ' + x.m }; } });
    // formación elegida pero aún sin aplicar: se dibuja ya cómo quedaría cada uno en la nueva pizarra
    if (st.form !== onForm && E.FORMS[st.form]) { const sl = E.FORMS[st.form], co = E.COORD[st.form], done = new Set();
      sl.map((pos, i) => ({ pos, i })).sort((a, b) => (a.pos === 'POR' ? -1 : b.pos === 'POR' ? 1 : 0)).forEach(({ pos, i }) => { let b = null, bv = -1; for (const p of field) { if (done.has(p)) continue; const pl = E.player(p.id), v = ovrOf(p.id, t) * E.fitP(pl, pos); if (v > bv) { bv = v; b = p; } } if (b) { done.add(b); b.pos = pos; b.x = co[i][0]; b.y = co[i][1]; } }); }
    const selP = field.find(p => p.id === st.sel), swpP = field.find(p => p.id === st.swp), bench = info.bench.filter(id => !ins.has(id));
    const toks = field.map(p => tokB({ ...p, badge: p.badge || (p.inj ? { c: 'inj', t: '✚' } : p.ama ? { c: 'ama', t: '' } : null) }, '', `left:${(7 + p.x * .86).toFixed(1)}%;top:${(5 + p.y * .88).toFixed(1)}%`, p.badge && p.badge.c === 'pend' ? 'pend' : 'xi')).join('');
    const btoks = bench.map(id => { const pl = E.player(id); return tokB({ id, pos: '', min0: info.mnow }, selP ? fitClass(id, selP.pos) : '', '', 'bn'); }).join('') || '<p class="small mute" style="margin:8px">No te quedan suplentes.</p>';
    const bp = st.bsel && E.player(st.bsel), sp = selP && E.player(selP.id);
    const fitTxt = selP && st.bsel ? (() => { const f = E.fitP(bp, selP.pos); return f >= .99 ? '<span class="tfit ok">Juega en su puesto</span>' : f >= .84 ? '<span class="tfit mid">Puesto parecido</span>' : '<span class="tfit bad">Fuera de su puesto</span>'; })() : '';
    const wp = swpP && E.player(swpP.id);
    const bar = selP && swpP ? `<div class="tbar"><div class="tsw"><div><small>${esc(surname(sp.name))}</small><b>${selP.pos} → ${swpP.pos}</b><span>${fitLbl(sp, swpP.pos)}</span></div><span class="tarr">⇄</span><div><small>${esc(surname(wp.name))}</small><b>${swpP.pos} → ${selP.pos}</b><span>${fitLbl(wp, selP.pos)}</span></div></div>
          <div class="tbtns"><button class="btn ghost" data-ta="cancel">Cancelar</button><button class="btn" data-ta="swap">Cambiar de puesto</button></div></div>`
      : left <= 0 ? `<div class="tbar"><p>Ya has hecho los 5 cambios.${selP ? ` Puedes tocar a otro jugador del campo para cambiarle el puesto a <b>${esc(surname(sp.name))}</b>.` : ' Aún puedes cambiar de puesto a dos jugadores del campo.'}</p></div>`
      : selP && st.bsel ? `<div class="tbar"><div class="tsw"><div><small>Sale</small><b>${esc(surname(sp.name))}</b><span>${selP.pos}</span></div><span class="tarr">⇄</span><div><small>Entra</small><b>${esc(surname(bp.name))}</b><span>${bp.pos} · ${fitTxt}</span></div></div>
          <div class="tbtns"><button class="btn ghost" data-ta="cancel">Cancelar</button><button class="btn" data-ta="sub">Confirmar cambio</button></div></div>`
      : `<div class="tbar"><p>${selP ? `Has elegido a <b>${esc(surname(sp.name))}</b> (${selP.pos}). Ahora toca quién entra del banquillo, o a otro jugador del campo para intercambiarles el puesto.` : st.bsel ? `Va a entrar <b>${esc(surname(bp.name))}</b>. Ahora toca en el campo a quién sustituye.` : 'Toca un jugador del campo y luego uno del banquillo para cambiarlos, o dos del campo para intercambiarles el puesto.'}</p></div>`;
    const seg = (k, obj) => `<div class="tseg" role="group">${Object.entries(obj).map(([v, l]) => `<button data-tk="${k}:${v}" aria-pressed="${st.tac[k] === v}">${l}</button>`).join('')}</div>`;
    const tacDirty = ['ment', 'press', 'est'].some(k => st.tac[k] !== info.tac[k]) || st.form !== info.form;
    ov.innerHTML = `<div class="tacbox">
      <div class="tach"><div><b>Tácticas y cambios</b><small>Minuto ${info.mnow}' · Cambios ${used}/5 · lo que hagas entra en el minuto ${Math.max(info.next, E.minAt(Date.now() - info.at) + 1, info.at >= E.FAIR_FROM ? E.ordFrom(Date.now() - info.at) : 0)}</small></div><button class="mvx" data-ta="close" aria-label="Cerrar">${IC.x}</button></div>
      ${st.form !== info.form ? `<p class="small" style="margin:0 0 6px;color:var(--amber)">Vista previa con ${st.form}: pulsa «Aplicar táctica» para que entre en el partido.</p>` : st.form !== onForm && S.formPend[okey] ? `<p class="small" style="margin:0 0 6px;color:var(--amber)">${st.form} pedida: entra en el minuto ${S.formPend[okey].m}. Así quedará tu equipo.</p>` : ''}<div class="pitch tpitch">${pitchLines()}${toks}</div>
      <div class="grp">Banquillo · ${left} cambio${left === 1 ? '' : 's'} disponible${left === 1 ? '' : 's'}</div><div class="tbench">${btoks}</div>
      ${bar}
      <div class="grp">Táctica</div>
      ${(D.my.presets || []).some(Boolean) ? `<div class="presets live">${(D.my.presets || []).map((p, i) => p ? `<div class="pre ${presetSame(p, info.form, info.tac) ? 'on' : ''}"><button class="pre-b" data-tpre="${i}"><b>${PRESET_N[i]}</b><span>${esc(presetTxt(p))}</span></button></div>` : '').join('')}</div>` : '<p class="small mute" style="margin:0 0 8px">Consejo: guarda hasta 3 tácticas en Alineación y aquí las pones con un toque.</p>'}
      <div class="ttac"><label>Mentalidad</label>${seg('ment', MENT)}<label>Presión</label>${seg('press', PRESS)}<label>Estilo</label>${seg('est', EST)}
        <label>Formación</label><div class="tseg tform">${Object.keys(E.FORMS).map(f => `<button data-tf="${f}" aria-pressed="${st.form === f}">${f}</button>`).join('')}</div>
        <button class="btn" data-ta="tac" ${tacDirty ? '' : 'disabled'}>${tacDirty ? 'Aplicar táctica' : 'Sin cambios en la táctica'}</button></div></div>`;
  }
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', e => {
    if (e.target === ov) return close();
    const b = e.target.closest('button'); if (!b) return;
    const tp = b.dataset.tp;
    if (tp) {
      const [k, id] = tp.split(':');
      if (k === 'pend') return toast('Ese cambio ya está pedido');
      if (k === 'xi') { if (st.sel && st.sel !== id && !st.bsel) st.swp = st.swp === id ? null : id; else { st.sel = st.sel === id ? null : id; st.swp = null; } }
      if (k === 'bn') { st.bsel = st.bsel === id ? null : id; st.swp = null; }
      return render();
    }
    if (b.dataset.tk) { const [k, v] = b.dataset.tk.split(':'); st.tac[k] = v; return render(); }
    if (b.dataset.tf) { st.form = b.dataset.tf; return render(); }
    if (b.dataset.tpre != null) {
      const p = (D.my.presets || [])[+b.dataset.tpre]; if (!p) return;
      const m0 = Math.max(info.next, E.minAt(Date.now() - info.at) + 1, info.at >= E.FAIR_FROM ? E.ordFrom(Date.now() - info.at) : 0);
      if (['ment', 'press', 'est'].some(k => p.tac[k] !== info.tac[k])) { mg.onOrder({ k: 'tac', tac: { ...p.tac }, m: m0 }); S.tacPendT[okey] = { tac: { ...p.tac }, m: m0 }; }
      if (p.form !== info.form) { mg.onOrder({ k: 'form', form: p.form, m: m0 }); S.formPend[okey] = { form: p.form, m: m0 }; }
      st.tac = { ...p.tac }; st.form = p.form; info.tac = { ...p.tac }; info.form = p.form; toast('Táctica ' + PRESET_N[+b.dataset.tpre] + ': entra en el minuto ' + m0); return render();
    }
    const a = b.dataset.ta;
    if (a === 'close') return close();
    if (a === 'cancel') { st.sel = st.bsel = st.swp = null; return render(); }
    if (a === 'swap' && st.sel && st.swp) {
      const m0 = Math.max(info.next, E.minAt(Date.now() - info.at) + 1, info.at >= E.FAIR_FROM ? E.ordFrom(Date.now() - info.at) : 0);
      mg.onOrder({ k: 'swap', a: st.sel, b: st.swp, m: m0 }); sw.push({ a: st.sel, b: st.swp, m: m0 }); st.sel = st.swp = null; return render();
    }
    if (a === 'sub' && st.sel && st.bsel) {
      if (info.used + pend.length >= 5) return toast('Ya has hecho los 5 cambios');
      const m0 = Math.max(info.next, E.minAt(Date.now() - info.at) + 1, info.at >= E.FAIR_FROM ? E.ordFrom(Date.now() - info.at) : 0);
      mg.onOrder({ k: 'sub', out: st.sel, in: st.bsel, m: m0 }); pend.push({ out: st.sel, in: st.bsel, m: m0 }); st.sel = st.bsel = null; return render();
    }
    if (a === 'tac') {
      const m0 = Math.max(info.next, E.minAt(Date.now() - info.at) + 1, info.at >= E.FAIR_FROM ? E.ordFrom(Date.now() - info.at) : 0);
      if (['ment', 'press', 'est'].some(k => st.tac[k] !== info.tac[k])) { mg.onOrder({ k: 'tac', tac: { ...st.tac }, m: m0 }); S.tacPendT[okey] = { tac: { ...st.tac }, m: m0 }; }
      if (st.form !== info.form) { mg.onOrder({ k: 'form', form: st.form, m: m0 }); S.formPend[okey] = { form: st.form, m: m0 }; }
      info.tac = { ...st.tac }; info.form = st.form; return render();
    }
  });
  render();
}
function openViewer(opts) {
  if (opts.ctx && !opts.live && !opts.noSum) return openSum(opts);
  opener = document.activeElement; closeViewer(true);
  const ov = document.createElement('div'); ov.className = 'mvov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = `<div class="mvbox"><button class="mvx" aria-label="Cerrar">${IC.x}</button><div class="mvroot"></div></div>`;
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  ov.querySelector('.mvx').addEventListener('click', closeViewer);
  const stad = opts.H ? E.stLvl(opts.H) : 3, f0 = opts.match && opts.match.fin && opts.match.fin[0], fill = f0 && f0.att ? f0.att / E.STADIUM[stad].cap : .6;
  // el partido se ve en 2D (el 3D del visor y el Palco VIP se quitaron el 10 dic 2026; la tanda de penaltis sigue en 3D)
  const dors = Object.assign({}, ...[opts.H, opts.A].filter(t => t && t.squad).map(t => dorsals(t)));
  VW = window.MV.mount(ov.querySelector('.mvroot'), { stad, fill, ...opts, dors, view: '2d', crest, esc, league: S.cfg.name }); VW.el = ov; if (opts.after) opts.after(VW);
  ov.addEventListener('keydown', e => trapTab(e, ov)); ov.querySelector('.mvx').focus();
}
function closeViewer(silent) { closePalco(); if (!VW) return; VW.destroy(); VW.el.remove(); VW = null; document.body.style.overflow = ''; if (silent === true) return; render(); const back = opener && opener.id ? document.getElementById(opener.id) : null; (back || document.querySelector('nav.tabs [aria-current=true]'))?.focus(); }
/* ---------- acciones de mercado ---------- */
async function lockPlayer(pid) { const l = await S.db.doc('bloqueos/p-' + pid).acquire({ holder: S.me, ttlMs: 10000 }); return l.acquired; }
const ledgerAdd = (t, amt, why) => capLog([...(t.ledger || []), { d: Date.now(), amt: E.r1(amt), why }], 150, 'amt');
async function buyFree(pid) {
  if (espOf(pid)) return toast('Las leyendas y los héroes no se fichan como libres');
  const v = mval(pid, D.Sx, 0), t = D.my;
  if (!canAfford(v) || t.squad.length >= SQ_MAX || D.owned.has(pid)) return;
  if (!(await lockPlayer(pid))) return toast('Otro mánager está fichándolo ahora mismo');
  if (D.owned.has(pid)) return toast('Ya lo ha fichado otro');
  await saveTeam(t.id, { squad: [...t.squad, pid], ledger: ledgerAdd(t, -v, 'Fichaje: ' + E.player(pid).name) });
  S.modal = null; toast(E.player(pid).name + ' ya es tuyo'); render();
}
// devuelve null (y no toca nada) si el jugador ya no está en el equipo que vende o el que compra no tiene hueco
function movePlayer(from0, to0, pid, price) {
  const name = E.player(pid).name;
  return saveTeams([to0.id, from0.id], ([to, from]) => {
    if (!to || !from || !from.squad.includes(pid) || to.squad.includes(pid) || to.squad.length >= SQ_MAX) return null;
    const xpF = { ...(from.xp || {}) }, xpT = { ...(to.xp || {}) }; if (xpF[pid]) { xpT[pid] = xpF[pid]; delete xpF[pid]; }
    const lin = from.lineup ? { ...from.lineup, xi: (from.lineup.xi || []).map(x => x === pid ? null : x), bench: (from.lineup.bench || []).filter(x => x !== pid) } : null;
    return [
      { squad: [...to.squad, pid], xp: xpT, ledger: ledgerAdd(to, -price, 'Fichaje: ' + name) },
      { squad: from.squad.filter(x => x !== pid), xp: xpF, lineup: lin, ledger: ledgerAdd(from, price, 'Venta: ' + name) }
    ];
  });
}
const onAuction = pid => Object.values(S.auctions || {}).some(a => a.pid === pid && a.status === 'open');
async function buyAI(pid) {
  const own = ownerOf(pid), price = E.r1(mval(pid, D.Sx, own.xp?.[pid] || 0) * 1.35);
  if (own.owner || !canAfford(price) || own.squad.length <= 17 || D.my.squad.length >= SQ_MAX) return;
  if (!(await lockPlayer(pid))) return toast('Inténtalo en unos segundos');
  if (!(await movePlayer(own, D.my, pid, price))) return toast('Ese jugador ya no está disponible'); S.modal = null; toast('Fichado ' + E.player(pid).name); render();
}
/* venta rápida (sí de Rifi, 10 dic 2026): el club de la IA con más caja que pueda pagarlo te lo compra al momento por el 85 % de su valor.
   Si tiene la plantilla llena, libera a su peor jugador de esa línea (aiMakeRoom), como cuando gana una subasta. */
const QUICK_PCT = .85;
function quickBuyer(pid) {
  const t = D.my; if (!t || espOf(pid)) return null;
  const price = E.r1(mval(pid, D.Sx, t.xp?.[pid] || 0) * QUICK_PCT);
  const c = D.teams.filter(x => !x.owner && (x.squad.length < SQ_MAX || aiDrop(x, pid))).map(x => ({ x, cash: D.fin(x.idx).cash })).filter(o => o.cash >= price).sort((a, b) => b.cash - a.cash)[0];
  return c ? { buyer: c.x, price } : null;
}
async function quickSell(pid) {
  const t = D.my; if (!t || espOf(pid) || t.squad.length <= SQ_MIN || !t.squad.includes(pid)) return;
  if (onAuction(pid)) return toast('Está en subasta');
  const q = quickBuyer(pid); if (!q) return toast('Ahora mismo ningún club de la IA puede pagarlo');
  if (!(await lockPlayer(pid))) return toast('Inténtalo en unos segundos');
  const to = await aiMakeRoom(q.buyer, pid);
  if (!(await movePlayer(t, to, pid, q.price))) return toast('No se ha podido vender. Prueba otra vez');
  if (S.lin) { S.lin.xi = S.lin.xi.map(x => x === pid ? null : x); S.lin.bench = S.lin.bench.filter(x => x !== pid); }
  S.modal = null; toast('Vendido a ' + to.name + ' por ' + money(q.price)); render();
}
async function release(pid) {
  if (espOf(pid)) return toast('Las leyendas y los héroes no se pueden liberar: súbastalo o véndelo a un amigo');
  const t = D.my, v = E.r1(mval(pid, D.Sx, t.xp?.[pid] || 0) * relPct());
  if (t.squad.length <= SQ_MIN || !t.squad.includes(pid)) return;
  if (onAuction(pid)) return toast('Está en subasta: espera a que acabe');
  const xp = { ...(t.xp0 || t.xp || {}) }; delete xp[pid];
  const lin = t.lineup ? { ...t.lineup, xi: (t.lineup.xi || []).map(x => x === pid ? null : x), bench: (t.lineup.bench || []).filter(x => x !== pid) } : null;
  await saveTeam(t.id, { squad: t.squad.filter(x => x !== pid), xp, lineup: lin, ledger: ledgerAdd(t, v, 'Liberado: ' + E.player(pid).name) });
  if (S.lin) { S.lin.xi = S.lin.xi.map(x => x === pid ? null : x); S.lin.bench = S.lin.bench.filter(x => x !== pid); }
  S.modal = null; toast('Jugador liberado'); render();
}
async function sendOffer(pid) {
  const price = E.r1(+$('#o-price').value), own = ownerOf(pid);
  if (!(price > 0)) return toast('Pon una cantidad');
  if (!canAfford(price)) return toast('No te llega el dinero');
  if (espFull(D.my, pid)) return toast('Ya tienes el máximo de ' + ESP_N[espOf(pid)].toLowerCase() + 's (' + ESP_MAX[espOf(pid)] + ')');
  const ref = S.db.collection('ofertas').doc();
  await write('ofertas/' + ref.id, () => ref.set({ id: ref.id, from: D.my.id, to: own.id, pid, price, status: 'pend', t: Date.now() }));
  S.modal = null; toast('Oferta enviada'); render();
}
async function acceptOffer(oid) {
  const o = (await S.db.doc('ofertas/' + oid).get()).data(); if (!o || o.status !== 'pend') return toast('Esa oferta ya no está abierta');
  if (o.exp && Date.now() > o.exp) return toast('Esa oferta ha caducado');
  const from = S.teams[o.to], to = S.teams[o.from]; if (!from || !to) return;
  if (!from.squad.includes(o.pid)) { await setOffer(oid, 'no'); return toast('Ese jugador ya no está en tu plantilla'); }
  if (onAuction(o.pid)) return toast('Está en subasta: espera a que acabe');
  if (from.squad.length <= SQ_MIN) return toast('Te quedarías con menos de ' + SQ_MIN + ' jugadores');
  if (to.squad.length >= SQ_MAX) return toast('El comprador tiene la plantilla llena');
  if (espFull(to, o.pid)) { await setOffer(oid, 'no'); return toast('El comprador ya tiene el máximo de ' + ESP_N[espOf(o.pid)].toLowerCase() + 's'); }
  if (D.fin(to.idx).cash < o.price) return toast('Al comprador no le llega el dinero');
  if (!(await lockPlayer(o.pid))) return toast('Inténtalo en unos segundos');
  if (!(await movePlayer(from, to, o.pid, o.price))) return toast('No se ha podido cerrar el traspaso');
  await setOffer(oid, 'ok');
  if (S.lin) { S.lin.xi = S.lin.xi.map(x => x === o.pid ? null : x); S.lin.bench = S.lin.bench.filter(x => x !== o.pid); }
  toast('Traspaso cerrado');
}
const setOffer = (oid, status) => write('ofertas/' + oid, () => S.db.doc('ofertas/' + oid).update({ status }));

/* ---------- minijuegos (fase 2, sí de Rifi el 16 dic 2026: versión completa y «gana 1 derbi") ----------
   Penaltis diario, cántico de la afición (motor), evento semanal y Tarjeta Roja. La porra y el álbum se quitaron el 20 dic 2026 (no se usaban).
   Todo lo que da tokens o dinero se apunta en team.tok (tokAdd) y en el ledger (ledgerAdd), con «Minijuegos: …» en el motivo. */
const MINI = {
  RETO_POR: 82,                // portero de la IA del reto (se estira 1/3 a cada lado → ~75 % de gol en cualquier zona)
  RETO_TOK: { 4: 1, 5: 1 },    // +1 token al marcar el 4.º gol y +1 al 5.º
  RETO_WEEK: [6, 3, 1],        // tabla semanal de goles entre amigos (empates: mismo puesto, mismo premio)
  EV_TOK: 3, EV_CASH: 3,       // por cada objetivo del evento semanal; los 3 → vale de Sobre Plata
};
const wkOf = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const w1 = new Date(d.getFullYear(), 0, 4); return d.getFullYear() + '-W' + (1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7)); };
const wkStart = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
const humansIdx = () => D.teams.map((t, i) => t.owner ? i : -1).filter(i => i >= 0);
const rankShare = (rows, prizes) => { // rows [{i, v}] con v > 0; empates comparten puesto
  const s = rows.filter(r => r.v > 0).sort((a, b) => b.v - a.v), out = {};
  s.forEach((r, k) => { const pos = s.findIndex(x => x.v === r.v); if (pos < prizes.length) out[r.i] = { pos, p: prizes[pos] }; });
  return out;
};
const rndInt = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
// ganador de un partido (con la tanda de penaltis si hubo empate; en copas, con la ida)
function winOf(doc, k, cup) { if (cup && E.matchWinner) return E.matchWinner(doc, k); const m = doc.m[k]; if (m.hg !== m.ag) return m.hg > m.ag ? m.h : m.a; const p = E.pensOf(doc, k); return p ? (p[0] > p[1] ? m.h : m.a) : null; }
// todos los partidos ya jugados de la temporada (liga y copas) con el que juega i
function myPlayed(i, from = 0, to = Infinity) {
  const now = Date.now(), out = [];
  for (const d of D.cur) if (now >= d.at + LIVE && d.at >= from && d.at < to) d.m.forEach((m, k) => { if (m.h === i || m.a === i) out.push({ d, k, m, cup: false, lg: true }); });
  for (const store of [S.cup, S.cl]) for (const id in store) { const d = store[id]; if (!d || !d.m || d.season !== D.Sx || now < d.at + LIVE || d.at < from || d.at >= to) continue; d.m.forEach((m, k) => { if (m.h === i || m.a === i) out.push({ d, k, m, cup: true, lg: false }); }); }
  return out;
}

/* ---- penaltis diario ---- */
const retoToday = t => t.reto && t.reto.d === today() ? t.reto : null;
function retoTakers(t) { const st = D.state || {}; return t.squad.filter(id => E.player(id).pos !== 'POR').map(id => ({ id, tir: E.attrs(id, ovrOf(id, t)).tir })).sort((a, b) => b.tir - a.tir).slice(0, 5); }
function retoWeek(wk) { return humansIdx().map(i => ({ i, v: ((D.teams[i].retoH || {})[wk]) || 0 })); }
let RETO = null;
function retoOpen() {
  const t = D.my; if (!t) return; const r0 = retoToday(t);
  if (r0 && r0.k.length >= 5) return toast('Ya has tirado hoy: ' + r0.g + ' de 5. Mañana más.');
  if (RETO) retoClose();
  const takers = retoTakers(t), use3d = pk3dOk(), AI = { name: 'Portero IA', short: 'IA', colors: ['#1f2937', '#facc15'] };
  const el = document.createElement('div'); el.className = 'pk-ov reto'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Reto de penaltis');
  el.innerHTML = `<div class="pk-box"><button class="pk-x" aria-label="Cerrar">${IC.x}</button>
  <div class="pk-head"><div class="pk-t">${crest(t, 34)}<b>${esc(t.short || t.name)}</b></div><div class="pk-sc">0 / 5</div><div class="pk-t r"><b>IA</b><span class="reto-gk">🧤</span></div></div>
  <div class="pk-dots"><div class="pk-d0"></div></div>
  <div class="pk-role" aria-live="assertive"></div>
  <div class="pk-stage"><div class="pk-goal">${[0, 1, 2, 3, 4, 5].map(z => `<button class="pk-z" data-z="${z}" aria-label="Chutar ${z < 3 ? 'arriba' : 'abajo'} ${['a la izquierda', 'al centro', 'a la derecha'][z % 3]}"></button>`).join('')}<div class="pk-gk"><i class="pk-arm l"></i><i class="pk-arm r"></i></div><div class="pk-ball"></div></div>
    ${use3d ? '<iframe class="pk-3d" src="penaltis/index.html" title="Reto de penaltis en 3D" allow="autoplay"></iframe><div class="pk-load"><i></i>Preparando el estadio…</div>' : ''}</div>
  <div class="pk-who"></div><div class="pk-msg" aria-live="polite"></div>
  <div class="pk-foot small mute">5 tiros contra el portero de la IA. +1 token al marcar el 4.º gol y +1 al 5.º. Los goles cuentan para la tabla de la semana.</div></div>`;
  document.body.appendChild(el);
  RETO = { el, t, takers, r: r0 ? JSON.parse(JSON.stringify(r0)) : { d: today(), k: [], g: 0 }, busy: false, fr: el.querySelector('.pk-3d'), sent: '' }; el.classList.toggle('wait3d', !!RETO.fr);
  el.querySelector('.pk-x').addEventListener('click', retoClose);
  el.querySelectorAll('.pk-z').forEach(b => b.addEventListener('click', () => retoShoot(+b.dataset.z)));
  if (RETO.fr) {
    const fr = RETO.fr;
    RETO.onMsg = e => {
      if (!RETO || e.source !== fr.contentWindow || e.origin !== location.origin || !e.data) return; const ty = e.data.type;
      if (ty === 'palco-ready') fr.contentWindow.postMessage({ type: 'pk-init', H: pkKit(t), A: { name: AI.name, colors: AI.colors } }, location.origin);
      else if (ty === 'pk-ok') { clearTimeout(RETO.to3d); RETO.sent = ''; el.classList.remove('wait3d'); el.classList.add('is3d'); retoDraw(); }
      else if (ty === 'pk-pick') retoShoot(+e.data.v);
      else if (ty === 'pk-llega') { if (RETO.busy) retoDraw(true); }
      else if (ty === 'pk-done') { if (RETO.busy) retoSigue(); }
      else if (ty === 'palco-error') retoDrop3d();
    };
    addEventListener('message', RETO.onMsg);
    RETO.to3d = setTimeout(() => { if (RETO && !RETO.el.classList.contains('is3d')) retoDrop3d(); }, 30000);
  }
  retoDraw();
}
function retoDrop3d() { if (!RETO || !RETO.fr) return; clearTimeout(RETO.to3d); RETO.el.classList.remove('is3d', 'wait3d'); RETO.fr.remove(); RETO.el.querySelector('.pk-load')?.remove(); RETO.fr = null; if (RETO.onMsg) removeEventListener('message', RETO.onMsg); }
function retoClose() { if (!RETO) return; clearTimeout(RETO.to3d); clearTimeout(RETO.nx); clearTimeout(RETO.ny); if (RETO.onMsg) removeEventListener('message', RETO.onMsg); RETO.el.remove(); RETO = null; render(); }
function retoSend(msg) { if (!RETO || !RETO.fr || !RETO.fr.contentWindow) return; const j = JSON.stringify(msg); if (j === RETO.sent) return; RETO.sent = j; try { RETO.fr.contentWindow.postMessage(msg, location.origin); } catch (e) { } }
function retoSigue() { if (!RETO) return; clearTimeout(RETO.nx); clearTimeout(RETO.ny); RETO.busy = false; retoDraw(); }
// lo que se manda a la escena: `lento` = con primer plano y repetición a cámara lenta
function retoTiro() { const { r, takers, t } = RETO, j = r.k.length - 1, k = r.k[j], tk = takers[j] || takers[0]; retoSend({ type: 'pk-state', i: j, phase: 'show', role: 'watch', picked: true, s: 0, tk: pkTk(tk.id, t), gk: { n: '', num: 1 }, lento: true, kick: { z: k.z, d: k.d, res: k.res } }); }
function retoDraw(show) {
  if (!RETO) return; const { el, r, takers } = RETO, i = r.k.length, done = i >= 5, tk = takers[Math.min(i, 4)] || takers[0];
  el.querySelector('.pk-sc').textContent = r.g + ' / 5';
  el.querySelector('.pk-d0').innerHTML = [0, 1, 2, 3, 4].map(j => { const k = r.k[j]; return `<i class="${k ? (k.res === 'gol' ? 'ok' : 'ko') : ''}"></i>`; }).join('');
  el.querySelectorAll('.pk-z').forEach(b => { b.disabled = done || RETO.busy; });
  const role = el.querySelector('.pk-role'), who = el.querySelector('.pk-who'), msg = el.querySelector('.pk-msg');
  if (show) { const k = r.k[r.k.length - 1]; role.className = 'pk-role ' + (k.res === 'gol' ? 'win' : 'lose'); role.innerHTML = `<b>${PK_RES[k.res] || k.res}</b><span>${r.g} de ${r.k.length}</span>`; }
  else if (done) { role.className = 'pk-role ' + (r.g >= 4 ? 'win' : 'watch'); role.innerHTML = `<b>${r.g} de 5</b><span>${r.g === 5 ? '¡Pleno!' : r.g >= 4 ? '¡Muy bien!' : 'Mañana más'}</span>`; }
  else { role.className = 'pk-role shoot'; role.innerHTML = `<b>⚽ TE TOCA CHUTAR</b><span>Tiro ${i + 1} de 5</span>`; }
  const qs = show ? takers[i - 1] || takers[0] : tk; who.textContent = done && !show ? '' : tk ? (show ? 'Ha chutado ' : 'Chuta ') + E.player(qs.id).name : '';
  if (done) { const wk = wkOf(Date.now()), rows = retoWeek(wk), mine = rows.find(x => x.i === D.myIdx); msg.innerHTML = `Esta semana llevas <b>${mine ? mine.v : r.g}</b> goles. ${RETO.tokMsg || ''}<br><button class="btn sm" data-reto="x">Cerrar</button>`; const b = msg.querySelector('[data-reto]'); b && b.addEventListener('click', retoClose); }
  else msg.textContent = RETO.busy ? '' : el.classList.contains('is3d') ? 'Desliza desde el balón hasta donde quieres tirar.' : 'Toca la portería para chutar.';
  if (RETO.fr && tk && !show) retoSend({ type: 'pk-state', i, phase: done ? 'show' : 'choose', role: done ? 'watch' : 'shoot', picked: false, s: 0, tk: pkTk(tk.id, RETO.t), gk: { n: '', num: 1 }, kick: null });
}
async function retoShoot(z) {
  if (!RETO || RETO.busy) return; const { r, takers, t } = RETO, i = r.k.length; if (i >= 5) return;
  RETO.busy = true; const tk = takers[i] || takers[0], d = rndInt(3), seed = 'reto:' + t.id + ':' + Date.now() + ':' + rndInt(1e9);
  const k = E.penKick(seed, i, tk.tir, MINI.RETO_POR, z, d), shot = { z: k.z, d: k.d, res: k.res };
  const nr = { d: r.d, k: [...r.k, shot], g: r.g + (k.res === 'gol' ? 1 : 0) }, wk = wkOf(Date.now()), cur = D.my;
  const h = { ...(cur.retoH || {}) }; if (k.res === 'gol') h[wk] = (h[wk] || 0) + 1;
  for (const w of Object.keys(h).sort().slice(0, -12)) delete h[w]; // solo las últimas 12 semanas
  const gain = k.res === 'gol' ? (MINI.RETO_TOK[nr.g] || 0) : 0, patch = { reto: nr, retoH: h };
  if (gain) patch.tok = tokAdd(cur, gain, 'Minijuegos: reto de penaltis (' + nr.g + '.º gol)');
  // se guarda ANTES de enseñar el resultado: cerrar y volver a abrir no deja repetir el tiro
  try { await saveTeam(cur.id, patch); } catch (e) { RETO && (RETO.busy = false); toast('No se ha podido guardar el tiro'); return; }
  if (!RETO) return;
  RETO.r = nr; if (gain) RETO.tokMsg = (RETO.tokMsg ? '' : '') + `+${nr.g === 5 ? 2 : 1} token${nr.g === 5 ? 's' : ''} hoy.`;
  if (RETO.fr && RETO.el.classList.contains('is3d')) { // el resultado sale cuando el balón llega; se sigue al acabar la repetición (o tras unos segundos, si algo falla)
    const role = RETO.el.querySelector('.pk-role'); role.className = 'pk-role watch'; role.innerHTML = '<b>&nbsp;</b>'; RETO.el.querySelector('.pk-msg').textContent = ''; retoTiro();
    RETO.ny = setTimeout(() => { if (RETO && RETO.busy) retoDraw(true); }, 2600); RETO.nx = setTimeout(retoSigue, 11000);
  } else { retoDraw(true); RETO.nx = setTimeout(retoSigue, 1600); }
}

/* ---- entrenamiento de penaltis: sin límite y sin premio. Tiras y paras por turnos; cuentan la puntería, el efecto, la fuerza y el momento ---- */
let LIBRE = null;
function libreClose() { if (!LIBRE) return; clearTimeout(LIBRE.to); removeEventListener('message', LIBRE.onMsg); LIBRE.el.remove(); LIBRE = null; }
function libreOpen() {
  const t = D.my; if (!t) return; if (!pk3dOk()) return toast('El entrenamiento necesita la vista 3D, y este navegador no la tiene activada'); if (LIBRE) libreClose();
  const riv = D.teams.filter(x => x.id !== t.id && x.owner), o = (riv.length ? riv : D.teams.filter(x => x.id !== t.id))[rndInt(riv.length || D.teams.length - 1)], gkOf = x => x.squad.filter(id => E.player(id).pos === 'POR').sort((a, b) => ovrOf(b, x) - ovrOf(a, x))[0];
  let mejor = 0; try { mejor = +localStorage.getItem('pk-mejor') || 0; } catch (e) { }
  const el = document.createElement('div'); el.className = 'pk-ov reto libre wait3d'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Entrenar penaltis');
  el.innerHTML = `<div class="pk-box"><button class="pk-x" aria-label="Cerrar">${IC.x}</button>
  <div class="pk-head"><div class="pk-t">${crest(t, 34)}<b>Racha</b></div><div class="pk-sc">0</div><div class="pk-t r"><b class="lib-m">Mejor ${mejor}</b></div></div>
  <div class="pk-role" aria-live="assertive"></div><div class="pk-stage"><iframe class="pk-3d" src="penaltis/index.html" title="Entrenar penaltis en 3D" allow="autoplay"></iframe><div class="pk-load"><i></i>Preparando el estadio…</div></div>
  <div class="pk-who"></div><div class="pk-msg" aria-live="polite"></div></div>`;
  document.body.appendChild(el); const fr = el.querySelector('.pk-3d'), q = c => el.querySelector(c); el.querySelector('.pk-x').addEventListener('click', libreClose);
  const onMsg = e => {
    if (!LIBRE || e.source !== fr.contentWindow || e.origin !== location.origin || !e.data) return; const d = e.data;
    if (d.type === 'palco-ready') fr.contentWindow.postMessage({ type: 'pk-init', H: pkKit(t), A: pkKit(o) }, location.origin);
    else if (d.type === 'pk-ok') { clearTimeout(LIBRE.to); el.classList.remove('wait3d'); el.classList.add('is3d'); fr.contentWindow.postMessage({ type: 'pk-free', mejor, tk: retoTakers(t).map(x => pkTk(x.id, t)), tkR: retoTakers(o).map(x => pkTk(x.id, o)), gk: pkTk(gkOf(t), t), gkR: pkTk(gkOf(o), o) }, location.origin); }
    else if (d.type === 'palco-error') { libreClose(); toast('No se ha podido cargar el estadio en 3D'); }
    else if (d.type === 'pk-free') {
      q('.pk-sc').textContent = d.racha; q('.lib-m').textContent = 'Mejor ' + d.mejor; if (d.mejor > mejor) { mejor = d.mejor; try { localStorage.setItem('pk-mejor', mejor); } catch (x) { } }
      const role = q('.pk-role'), tiro = d.rol === 'shoot', set = (c, b, m) => { role.className = 'pk-role ' + c; role.innerHTML = `<b>${b}</b>`; q('.pk-msg').innerHTML = m; };
      if (d.res) set(d.bien ? 'win' : 'lose', PK_RES[d.res], LIBRE.txt || ''); else if (d.fase === 'tiro') { LIBRE.txt = d.txt || ''; set('watch', '&nbsp;', ''); }
      else { LIBRE.txt = ''; if (tiro) set('shoot', '⚽ TE TOCA CHUTAR', '<b>Desliza desde el balón</b> y suelta cuando el anillo esté verde. Si arqueas el trazo, coge efecto.'); else set('keep', d.fase === 'para' ? '🧤 ¡AHORA!' : '🧤 TE TOCA PARAR', 'Mira el balón y <b>desliza hacia donde va</b>, arriba o abajo.'); }
    }
  };
  LIBRE = { el, onMsg, txt: '' }; addEventListener('message', onMsg); LIBRE.to = setTimeout(() => { if (LIBRE && !el.classList.contains('is3d')) { libreClose(); toast('El estadio 3D está tardando demasiado. Prueba con mejor conexión.'); } }, 45000);
}
// se descarga la escena de penaltis antes de que haga falta (último minuto de un partido tuyo), para que la tanda empiece ya en 3D
let pkPre = 0;
async function pkPrecarga() { if (pkPre) return; pkPre = 1; try { const h = await (await fetch('penaltis/index.html')).text(), v = (h.match(/main\.js\?v=(\w+)/) || [])[1]; if (!v) return; const f = ['main.js', ...['lanzador', 'portero'].flatMap(n => ['.glb', '_c.webp', '_m.webp', '_n.webp'].map(x => n + x))]; await Promise.all(f.map(x => fetch('penaltis/' + x + '?v=' + v))); } catch (e) { pkPre = 0; } }
setInterval(() => { if (pkPre || !D) return; const L = myLiveMatch(Date.now()); if (L && L.d && L.col !== 'duelosp' && Date.now() > L.d.at + E.MATCH_MS - 75000 && pk3dOk()) pkPrecarga(); }, 7000);

/* ---- evento semanal ---- */
const EV_POOL = [
  { k: 'g10', n: 'Marca 10 goles en liga', goal: 10, f: (L, i) => L.filter(x => x.lg).reduce((a, x) => a + (x.m.h === i ? x.m.hg : x.m.ag), 0) },
  { k: 'derbi', n: 'Gana 1 derbi (contra un amigo)', goal: 1, f: (L, i) => L.filter(x => { const o = x.m.h === i ? x.m.a : x.m.h; return o < D.n && D.teams[o]?.owner && winOf(x.d, x.k, x.cup) === i; }).length },
  { k: 'w3', n: 'Gana 3 partidos', goal: 3, f: (L, i) => L.filter(x => winOf(x.d, x.k, x.cup) === i).length },
  { k: 'cs2', n: 'Deja la portería a cero 2 veces', goal: 2, f: (L, i) => L.filter(x => (x.m.h === i ? x.m.ag : x.m.hg) === 0).length },
  { k: 'away', n: 'Gana un partido fuera de casa', goal: 1, f: (L, i) => L.filter(x => x.lg && x.m.a === i && winOf(x.d, x.k, false) === i).length },
  { k: 'g3', n: 'Marca 3 goles o más en un partido', goal: 1, f: (L, i) => L.filter(x => (x.m.h === i ? x.m.hg : x.m.ag) >= 3).length }
];
function evWeek(ts = Date.now()) {
  const wk = wkOf(ts), r = E.rng('evento:' + S.cfg.seed + ':' + wk), pool = EV_POOL.slice(), out = [];
  // «gana 1 derbi» siempre que haya otro amigo en la liga; los otros dos, al azar de la semana
  const hasFriend = humansIdx().length > 1; if (hasFriend) out.push(pool.splice(pool.findIndex(x => x.k === 'derbi'), 1)[0]); else pool.splice(pool.findIndex(x => x.k === 'derbi'), 1);
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const from = wkStart(ts), L = myPlayed(D.myIdx, from, from + 7 * DAY), c = (D.my && D.my.evC) || {};
  return { wk, from, to: from + 7 * DAY, list: out.map(o => { const v = o.f(L, D.myIdx); return { ...o, v, ok: v >= o.goal, claimed: !!c[wk + ':' + o.k] }; }), allClaimed: !!c[wk + ':all'] };
}
async function evClaim(k) {
  const E2 = evWeek(), o = E2.list.find(x => x.k === k), t = D.my; if (!o || !o.ok || o.claimed) return;
  const c = { ...(t.evC || {}), [E2.wk + ':' + k]: 1 }; for (const key of Object.keys(c)) if (key.slice(0, 8) < wkOf(Date.now() - 35 * DAY).slice(0, 8)) delete c[key];
  const patch = { evC: c, tok: tokAdd(t, MINI.EV_TOK, 'Minijuegos: evento «' + o.n + '»'), ledger: ledgerAdd(t, MINI.EV_CASH, 'Minijuegos: evento «' + o.n + '»') };
  const all = E2.list.every(x => x.k === k || x.claimed); let extra = '';
  if (all && !E2.allClaimed) { c[E2.wk + ':all'] = 1; const pk = t.packs || {}; patch.packs = { ...pk, vale: { ...(pk.vale || {}), plata: ((pk.vale || {}).plata || 0) + 1 } }; extra = ' y un Sobre Plata gratis'; }
  await saveTeam(t.id, patch); toast('+' + MINI.EV_TOK + ' tokens y +' + MINI.EV_CASH + ' M€' + extra);
}

/* ---- tareas automáticas de los minijuegos (solo escribe en tu equipo) ---- */
async function miniAuto() {
  if (!D || !D.my || !S.canWrite || S.miniBusy || Date.now() - (S.miniT || 0) < 8000) return; S.miniT = Date.now(); S.miniBusy = true;
  try {
    const t = D.my, patch = {}, msgs = [];
    // 1) premio de la tabla semanal de penaltis de la semana pasada
    const lastWk = wkOf(Date.now() - 7 * DAY), claimed = t.retoP || [];
    if (!claimed.includes(lastWk) && humansIdx().length) {
      const res = rankShare(retoWeek(lastWk), MINI.RETO_WEEK)[D.myIdx];
      patch.retoP = [...claimed, lastWk].slice(-12);
      if (res) { patch.tok = tokAdd(t, res.p, 'Minijuegos: ' + (res.pos + 1) + '.º en los penaltis de la semana'); msgs.push('+' + res.p + ' tokens: ' + (res.pos + 1) + '.º en los penaltis de la semana'); }
    }
    // (porra y álbum quitados el 20 dic 2026 a petición de Rifi)
    // 2) Tarjeta Roja: partida del viernes que quedó a medias
    rojaAuto(t, patch, msgs);
    if (Object.keys(patch).length) { await saveTeam(t.id, patch); if (msgs.length) toast(msgs.join(' · ')); }
  } catch (e) { console.warn(e); } finally { S.miniBusy = false; }
}

/* ---- Tarjeta Roja (sí de Rifi el 16 dic 2026): los viernes, todo el día. 12 niveles, 4 cartas, una roja (salvo 5, 10 y 12).
   1 partida gratis; extra 5 tokens (máx. 3). Tras una roja: pagar para seguir (5 / 10 / 15 tokens según el nivel, x2 por cada roja ya pagada) o perderlo todo.
   Simulado (300.000 partidas, 1 M€ = 0,5 tokens): gratis sin pagar 1,7-2,7; pagando hasta el final ~5 netos → la entrada de 5 queda en tablas. */
const ROJA = {
  DAY: 5, EXTRA: 5, EXTRA_MAX: 3, N: 12, LUCKY: [5, 10, 12],
  COST: L => (L <= 4 ? 5 : L <= 9 ? 10 : 15),
  POOL: {
    a: [{ k: 'tok', n: 1 }, { k: 'cash', n: 2 }, { k: 'cash', n: 3 }, { k: 'bono', it: 'forma', n: 1 }, { k: 'bono', it: 'entreno', n: 1 }, { k: 'tok', n: 1 }],
    l5: [{ k: 'vale', it: 'plata', n: 1 }, { k: 'tok', n: 3 }, { k: 'cash', n: 8 }, { k: 'bono', it: 'cura', n: 1 }],
    b: [{ k: 'tok', n: 2 }, { k: 'tok', n: 3 }, { k: 'cash', n: 4 }, { k: 'cash', n: 5 }, { k: 'bono', it: 'cura', n: 1 }, { k: 'vale', it: 'plata', n: 1 }],
    l10: [{ k: 'tok', n: 6 }, { k: 'cash', n: 12 }, { k: 'vale', it: 'oro', n: 1 }, { k: 'bono', it: 'cura', n: 2 }],
    c: [{ k: 'tok', n: 4 }, { k: 'tok', n: 6 }, { k: 'cash', n: 8 }, { k: 'cash', n: 10 }, { k: 'vale', it: 'oro', n: 1 }, { k: 'bono', it: 'forma', n: 3 }],
    l12: [{ k: 'vale', it: 'oro', n: 1 }, { k: 'tok', n: 10 }, { k: 'cash', n: 20 }, { k: 'vale', it: 'plata', n: 2 }]
  }
};
const rojaPool = L => ROJA.POOL[L === 5 ? 'l5' : L === 10 ? 'l10' : L === 12 ? 'l12' : L <= 4 ? 'a' : L <= 9 ? 'b' : 'c'];
const rojaLucky = L => ROJA.LUCKY.includes(L);
const rojaIsDay = (ts = Date.now()) => new Date(ts).getDay() === ROJA.DAY;
const rojaNext = () => { const d = new Date(); d.setHours(0, 0, 0, 0); do d.setDate(d.getDate() + 1); while (d.getDay() !== ROJA.DAY); return d; };
const rojaToday = t => (t.roja && t.roja.d === today()) ? t.roja : { d: today(), n: 0, run: null };
const rojaCost = run => ROJA.COST(run.lv) * 2 ** (run.reds || 0);
const rojaPrize = L => ({ ...rojaPool(L)[rndInt(rojaPool(L).length)] });
const RJ_IT = { forma: ['⚡', 'Bono de forma', 'Bonos de forma'], cura: ['✚', 'Curación', 'Curaciones'], entreno: ['🏋️', 'Entreno extra', 'Entrenos extra'] };
const rjIco = p => p.k === 'roja' ? '🟥' : p.k === 'tok' ? '💎' : p.k === 'cash' ? '💶' : p.k === 'vale' ? (p.it === 'oro' ? '🥇' : '🥈') : (RJ_IT[p.it] || ['🎁'])[0];
const rjTxt = p => p.k === 'roja' ? 'Tarjeta roja' : p.k === 'tok' ? p.n + ' token' + (p.n > 1 ? 's' : '') : p.k === 'cash' ? p.n + ' M€' : p.k === 'vale' ? (p.n > 1 ? p.n + ' vales ' : 'Vale ') + 'Sobre ' + (p.it === 'oro' ? 'Oro' : 'Plata') : (p.n > 1 ? p.n + ' ' + RJ_IT[p.it][2].toLowerCase() : RJ_IT[p.it][1]);
// mete el bote en el equipo (patch) y devuelve el texto
function rojaApply(t, pot, patch) {
  let tok = patch.tok || t.tok || [], led = patch.ledger || t.ledger || []; const items = { ...(patch.items || t.items || {}) }, packs = { ...(patch.packs || t.packs || {}) };
  const nTok = pot.filter(p => p.k === 'tok').reduce((a, p) => a + p.n, 0), nCash = pot.filter(p => p.k === 'cash').reduce((a, p) => a + p.n, 0);
  if (nTok) tok = tokAdd({ tok }, nTok, 'Minijuegos: Tarjeta Roja');
  if (nCash) led = ledgerAdd({ ledger: led }, nCash, 'Minijuegos: Tarjeta Roja');
  pot.filter(p => p.k === 'bono').forEach(p => items[p.it] = (items[p.it] || 0) + p.n);
  pot.filter(p => p.k === 'vale').forEach(p => packs.vale = { ...(packs.vale || {}), [p.it]: ((packs.vale || {})[p.it] || 0) + p.n });
  Object.assign(patch, { tok, ledger: led, items, packs });
  return rojaSum(pot);
}
function rojaSum(pot) { // agrupa el bote para enseñarlo
  const g = {}; pot.forEach(p => { const key = p.k + ':' + (p.it || ''); g[key] = g[key] ? { ...g[key], n: g[key].n + p.n } : { ...p }; });
  return Object.values(g).map(p => rjIco(p) + ' ' + rjTxt(p)).join(' · ');
}
async function rojaSave(r, extra) { const t = D.my; S.rojaBusy = true; try { await saveTeam(t.id, { roja: r, ...(extra || {}) }); return true; } catch (e) { console.warn(e); toast('No se ha podido guardar'); return false; } finally { S.rojaBusy = false; } }
async function rojaStart() {
  const t = D.my; if (!t || S.rojaBusy) return; if (!rojaIsDay()) return toast('La Tarjeta Roja se juega los viernes');
  const r = rojaToday(t); if (r.run && (r.run.st === 'play' || r.run.st === 'red')) return;
  const paid = r.n >= 1; if (paid && r.n > ROJA.EXTRA_MAX) return toast('Ya has jugado todas las partidas de hoy');
  if (paid && D.tok(D.myIdx) < ROJA.EXTRA) return toast('Hacen falta ' + ROJA.EXTRA + ' tokens');
  const nr = { d: today(), n: r.n + 1, run: { lv: 1, pot: [], reds: 0, st: 'play', t: Date.now() } };
  if (await rojaSave(nr, paid ? { tok: tokAdd(t, -ROJA.EXTRA, 'Minijuegos: Tarjeta Roja (entrada)') } : null)) { S.rojaShow = null; render(); }
}
async function rojaPick(i) {
  const t = D.my, r = rojaToday(t), run = r.run; if (!run || run.st !== 'play' || S.rojaBusy || !(i >= 0 && i < 4)) return;
  const L = run.lv, after = !!run.after; if (after && i === run.redAt) return;
  // la carta se decide al tocarla y se guarda ANTES de enseñarse: cerrar la app no deja repetir
  const redAt = after || rojaLucky(L) ? -1 : rndInt(4), cards = [0, 1, 2, 3].map(k => k === redAt ? { k: 'roja' } : rojaPrize(L));
  if (after) cards[run.redAt] = { k: 'roja' };
  const nrun = { ...run, last: { lv: L, cards, pick: i }, after: false, redAt: null };
  let msg = '', extra = null;
  if (i === redAt) { nrun.st = 'red'; nrun.redAt = i; nrun.last.cards = cards.map((c, k) => k === i ? c : null); }
  else { nrun.pot = [...run.pot, cards[i]]; nrun.lv = L + 1;
    if (L >= ROJA.N) { nrun.st = 'done'; extra = {}; msg = rojaApply(t, nrun.pot, extra); } }
  if (await rojaSave({ ...r, run: nrun }, extra)) { S.rojaShow = { lv: L, t: Date.now() }; render(); if (msg) toast('🏆 ¡Bote final! ' + msg); }
}
async function rojaCash() {
  const t = D.my, r = rojaToday(t), run = r.run; if (!run || run.st !== 'play' || !run.pot.length || run.after || S.rojaBusy) return;
  const extra = {}, msg = rojaApply(t, run.pot, extra);
  if (await rojaSave({ ...r, run: { ...run, st: 'done' } }, extra)) { S.rojaShow = null; render(); toast('Cobrado: ' + msg); }
}
async function rojaPay() {
  const t = D.my, r = rojaToday(t), run = r.run; if (!run || run.st !== 'red' || S.rojaBusy) return;
  const c = rojaCost(run); if (D.tok(D.myIdx) < c) return toast('Hacen falta ' + c + ' tokens');
  S.rojaShow = null;
  if (await rojaSave({ ...r, run: { ...run, st: 'play', reds: (run.reds || 0) + 1, after: true } }, { tok: tokAdd(t, -c, 'Minijuegos: Tarjeta Roja (seguir en el nivel ' + run.lv + ')') })) { S.rojaShow = null; render(); }
}
async function rojaQuit() {
  const t = D.my, r = rojaToday(t), run = r.run; if (!run || run.st !== 'red' || S.rojaBusy) return;
  if (await rojaSave({ ...r, run: { ...run, st: 'out' } })) { S.rojaShow = null; render(); }
}
// al día siguiente: lo que quedó a medias sin roja se cobra solo; con la roja delante se pierde
function rojaAuto(t, patch, msgs) {
  const r = t.roja; if (!r || r.d === today() || !r.run || !(r.run.st === 'play' || r.run.st === 'red')) return;
  if (r.run.st === 'play' && r.run.pot.length && !r.run.after) { const s = rojaApply(t, r.run.pot, patch); msgs.push('Tarjeta Roja del viernes cobrada: ' + s); }
  patch.roja = { ...r, run: { ...r.run, st: r.run.st === 'play' && !r.run.after ? 'done' : 'out' } };
}
function rojaCard(c, k, o) {
  const back = o.lucky ? `<span class="rj-back lucky"><img src="img/roja/suerte.webp" alt=""></span>` : `<img class="rj-back" src="img/roja/dorso.webp" alt="">`;
  const face = !c ? '' : c.k === 'roja' ? `<img class="rj-face red" src="img/roja/roja.webp" alt="Tarjeta roja">` : `<span class="rj-face prize ${c.k}"><i>${rjIco(c)}</i><b>${esc(rjTxt(c))}</b></span>`;
  return `<button class="rj-c ${c ? 'up' : ''} ${o.pick ? 'pick' : ''} ${o.anim && c ? 'anim' : ''}" ${o.act ? `data-act="rojapick" data-arg="${k}"` : 'disabled'} aria-label="${c ? (c.k === 'roja' ? 'Tarjeta roja' : esc(rjTxt(c))) : 'Carta ' + (k + 1)}"><span class="rj-in">${back}${face}</span></button>`;
}
function miniRoja() {
  const t = D.my, r = rojaToday(t), run = r.run, day = rojaIsDay(), tok = D.tok(D.myIdx);
  const playing = run && (run.st === 'play' || run.st === 'red');
  const head = `<section class="panel rj-head ${playing ? 'mini' : ''}"><img src="img/roja/cab.webp" alt=""><div><h3>Tarjeta Roja</h3><p class="small">Los <b>viernes</b>, todo el día. 12 niveles: elige 1 carta de 4 y suma premios. Una es <b>roja</b> y te lo quita todo (los niveles <b>5, 10 y 12</b> no tienen roja). Te puedes plantar cuando quieras.</p></div>
    <button class="btn sm ghost rj-i" data-act="rojainfo" aria-expanded="${!!S.rojaInfo}">ℹ️</button>${S.rojaInfo ? `<div class="infob small">
    <p><b>Partidas:</b> la primera del viernes es gratis; luego ${ROJA.EXTRA} tokens cada una (máx. ${ROJA.EXTRA_MAX} más).</p>
    <p><b>Si sale roja:</b> pierdes todo lo acumulado, o pagas para seguir en el mismo nivel eligiendo entre las 3 cartas que quedan: ${ROJA.COST(1)} tokens (niveles 1-4), ${ROJA.COST(6)} (6-9) o ${ROJA.COST(11)} (11), y el doble por cada roja que ya hayas pagado en esa partida.</p>
    <p><b>Premios:</b> tokens, dinero, bonos de forma, curación y entreno y vales de Sobre Plata y Oro. Cuanto más alto, mejores. Bote del nivel 12: Sobre Oro, 10 tokens, 20 M€ o 2 Sobres Plata.</p>
    <p><b>Si cierras la app:</b> la partida te espera. Si acaba el viernes a medias, lo que llevabas se cobra solo (salvo que tengas la roja delante: entonces se pierde).</p></div>` : ''}</section>`;
  if (!day && !(run && run.st === 'play')) { const nx = rojaNext(); return head + `<section class="panel"><p><b>Vuelve el viernes ${nx.getDate()}.</b> Ese día tienes una partida gratis.</p>${run && run.st === 'done' && run.pot.length ? `<p class="small mute">Tu última partida: ${esc(rojaSum(run.pot))}</p>` : ''}</section>`; }
  const ladder = `<div class="rj-lad">${Array.from({ length: ROJA.N }, (_, k) => k + 1).map(L => `<span class="${rojaLucky(L) ? 'lk' : ''} ${run && run.st !== 'done' && run.st !== 'out' ? (L < run.lv ? 'ok' : L === run.lv ? 'on' : '') : ''}">${L === 12 ? '🏆' : rojaLucky(L) ? '🍀' : L}</span>`).join('')}</div>`;
  const potH = run && run.pot.length ? `<div class="rj-pot"><small class="mute">${run.st === 'red' ? 'En juego' : 'Llevas'}</small><b>${esc(rojaSum(run.pot))}</b></div>` : '';
  const show = S.rojaShow && run && run.last && run.last.lv === S.rojaShow.lv ? run.last : null, anim = show && Date.now() - S.rojaShow.t < 1500;
  if (!run || run.st === 'done' || run.st === 'out') {
    const used = r.n, left = used === 0 ? 1 : Math.max(0, ROJA.EXTRA_MAX + 1 - used), paid = used > 0;
    const res = run ? (run.st === 'done' ? `<p>✅ Cobrado: <b>${esc(rojaSum(run.pot))}</b></p>` : `<p>🟥 Tarjeta roja en el nivel ${run.lv}. Has perdido ${run.pot.length ? esc(rojaSum(run.pot)) : 'nada (aún no llevabas premios)'}.</p>`) : '';
    const lastRow = show ? `<div class="rj-row">${show.cards.map((c, k) => rojaCard(c, k, { pick: k === show.pick, anim: anim && k === show.pick, lucky: rojaLucky(show.lv) })).join('')}</div>` : '';
    return head + `<section class="panel">${ladder}${lastRow}${res}<div class="acts">${left ? `<button class="btn y" data-act="rojastart" ${paid && tok < ROJA.EXTRA ? 'disabled' : ''}>${paid ? 'Jugar otra · ' + ROJA.EXTRA + ' tokens' : 'Empezar · gratis'}</button>` : ''}</div>
      <p class="small mute">${paid ? (left ? `Te quedan ${left} partida${left > 1 ? 's' : ''} de pago hoy.` : 'Ya no quedan partidas hoy. Hasta el próximo viernes.') : 'Hoy tienes 1 partida gratis.'}</p></section>`;
  }
  if (run.st === 'red') {
    const c = rojaCost(run), cards = run.last.cards;
    return head + `<section class="panel rj-redp">${ladder}<div class="rj-row">${cards.map((x, k) => rojaCard(x, k, { pick: k === run.last.pick, anim: anim && k === run.last.pick, lucky: false })).join('')}</div>
      <h3 class="rj-big">🟥 ¡Tarjeta roja!</h3>${potH}<p class="small">Pagas y sigues en el nivel ${run.lv}: la roja se retira y eliges entre las otras 3, todas con premio. Si te rindes, pierdes lo que llevas.</p>
      <div class="acts"><button class="btn y" data-act="rojapay" ${tok < c ? 'disabled' : ''}>Seguir · ${c} 💎</button><button class="btn ghost" data-act="rojaquit">Rendirme</button></div>${tok < c ? `<p class="small mute">Tienes ${tok} tokens.</p>` : ''}</section>`;
  }
  const L = run.lv, lucky = rojaLucky(L), cards = [0, 1, 2, 3].map(k => run.after && k === run.redAt ? { k: 'roja' } : null);
  const lastRow = show ? `<p class="small mute rj-lastt">Nivel ${show.lv}: ${show.cards[show.pick] ? rjIco(show.cards[show.pick]) + ' ' + esc(rjTxt(show.cards[show.pick])) : ''}</p><div class="rj-row sm">${show.cards.map((c, k) => rojaCard(c, k, { pick: k === show.pick, anim: anim && k === show.pick, lucky: rojaLucky(show.lv) })).join('')}</div>` : '';
  return head + `<section class="panel">${ladder}${lastRow}<h3 class="rj-big ${lucky ? 'lk' : ''}">${L === 12 ? '🏆 Bote final' : lucky ? '🍀 Nivel ' + L + ' · sin roja' : run.after ? 'Nivel ' + L + ' · sin la roja' : 'Nivel ' + L}</h3>
    <div class="rj-row">${cards.map((c, k) => rojaCard(c, k, { act: !c, lucky })).join('')}</div>${potH}
    <p class="small mute">Premios de este nivel: ${esc([...new Set(rojaPool(L).map(rjTxt))].join(', '))}.</p>
    <div class="acts">${run.pot.length && !run.after ? `<button class="btn" data-act="rojacash">Plantarme y cobrar</button>` : ''}</div></section>`;
}

/* ---- pantalla de minijuegos ---- */
function miniCard() {
  if (!D.my) return '';
  const r = retoToday(D.my);
  const ev = evWeek(), evOk = ev.list.filter(x => x.ok).length, evPend = ev.list.filter(x => x.ok && !x.claimed).length;
  const tile = (k, ico, n, d, hot) => `<button class="mg-t ${hot ? 'on' : ''}" data-act="mini" data-arg="${k}"><span class="mg-i">${ico}</span><b>${n}</b><small>${d}</small></button>`;
  return `<section class="panel mini-card"><div class="ph"><h3>${hI('ruleta/r2')}Minijuegos</h3></div><div class="mg-grid">
    ${tile('pen', '<img src="img/ui/diana.webp" alt="">', 'Penaltis', r ? (r.k.length >= 5 ? 'Hoy: ' + r.g + ' de 5' : 'Te quedan ' + (5 - r.k.length) + ' tiros') : '5 tiros hoy', !r || r.k.length < 5)}
    ${tile('evento', '<img src="img/ui/calendario.webp" alt="">', 'Evento', evOk + ' de 3 objetivos', evPend > 0)}</div>${rojaBan()}</section>`;
}
function rojaBan() {
  const r = rojaToday(D.my), run = r.run, day = rojaIsDay(), live = run && (run.st === 'play' || run.st === 'red');
  const d = live ? (run.st === 'red' ? '🟥 Roja en el nivel ' + run.lv + ': ¿sigues?' : 'Vas por el nivel ' + run.lv) : day ? (r.n ? 'Hoy: ' + r.n + ' partida' + (r.n > 1 ? 's' : '') : 'Hoy es viernes: partida gratis') : 'El viernes ' + rojaNext().getDate();
  return `<button class="rj-ban ${day || live ? 'on' : ''}" data-act="mini" data-arg="roja"><img src="img/roja/cab.webp" alt=""><span><b>Tarjeta Roja</b><small>${d}</small></span></button>`;
}
function miniView() {
  const tabs = [['pen', 'Penaltis'], ['evento', 'Evento'], ['roja', 'Tarjeta Roja']], sub = tabs.some(x => x[0] === S.mini) ? S.mini : 'pen';
  const nav = `<div class="sub i3" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${sub === k}" data-act="mini" data-arg="${k}">${subI(k)}${l}</button>`).join('')}</div>`;
  const back = `<button class="btn sm ghost" data-act="view" data-arg="inicio">← Inicio</button>`;
  return `<div class="stackp"><div class="ph"><h2 style="margin:0">Minijuegos</h2>${back}</div>${nav}${({ pen: miniPen, evento: miniEvento, roja: miniRoja }[sub] || miniPen)()}</div>`;
}
function miniPen() {
  const r = retoToday(D.my), wk = wkOf(Date.now()), rows = retoWeek(wk).sort((a, b) => b.v - a.v), pr = rankShare(retoWeek(wk), MINI.RETO_WEEK);
  const last = wkOf(Date.now() - 7 * DAY), lp = rankShare(retoWeek(last), MINI.RETO_WEEK);
  return `<section class="panel"><div class="ph"><h3>${hI('diana')}Reto de penaltis diario</h3></div><p class="small mute">5 tiros contra el portero de la IA, una vez al día. Tiran tus 5 mejores rematadores. El portero se tira a cualquier lado, así que todas las zonas valen lo mismo (~75 % de gol). <b>+1 token al 4.º gol y +1 al 5.º.</b></p>
    ${r ? `<p><b>Hoy:</b> ${r.g} de ${r.k.length} ${r.k.length >= 5 ? '· vuelve mañana' : ''}</p>` : ''}
    <div class="acts"><button class="btn y" data-act="retoopen" ${r && r.k.length >= 5 ? 'disabled' : ''}>${r && r.k.length >= 5 ? 'Hecho por hoy' : r && r.k.length ? 'Seguir tirando' : 'Tirar penaltis'}</button></div></section>
  <section class="panel"><div class="ph"><h3>${hI('ruleta/r9')}Entrenar penaltis</h3></div><p class="small mute">Tira y para por turnos, sin límite. No da premio: es para jugar y mejorar tu racha. Aquí manda tu pulso: puntería, efecto, fuerza y soltar en el momento justo.</p><div class="acts"><button class="btn" data-act="libreopen">Entrenar</button></div></section>
  <section class="panel"><div class="ph"><h3>${hI('nav-liga')}Tabla de la semana</h3></div><p class="small mute">Goles de lunes a domingo. Premio al acabar la semana: 1.º 6 tokens, 2.º 3, 3.º 1 (los empatados se llevan lo mismo).</p>
    <table class="tbl"><tbody>${rows.map((x, k) => `<tr class="${x.i === D.myIdx ? 'me' : ''}"><td>${k + 1}</td><td><span class="tn">${crest(D.teams[x.i], 22)}<span>${esc(D.teams[x.i].name)}</span></span></td><td class="r"><b>${x.v}</b></td><td class="r small mute">${pr[x.i] ? '+' + pr[x.i].p : ''}</td></tr>`).join('')}</tbody></table>
    ${Object.keys(lp).length ? `<p class="small mute">Semana pasada: ${Object.entries(lp).map(([i, x]) => esc(D.teams[i].short || D.teams[i].name) + ' +' + x.p).join(' · ')}</p>` : ''}</section>`;
}
function miniEvento() {
  const ev = evWeek();
  return `<section class="panel"><div class="ph"><h3>${hI('calendario')}Evento de la semana</h3><span class="tag">hasta el dom ${new Date(ev.to - 1).getDate()}</span></div>
    <p class="small mute">3 objetivos de lunes a domingo, con partidos de liga y de copas. Cada uno: <b>+${MINI.EV_TOK} tokens y +${MINI.EV_CASH} M€</b>. Los 3: un Sobre Plata gratis.</p>
    ${ev.list.map(o => `<div class="ev-row ${o.ok ? 'ok' : ''}"><div><b>${esc(o.n)}</b><div class="ev-bar"><i style="width:${Math.min(100, Math.round(100 * o.v / o.goal))}%"></i></div><small class="mute">${Math.min(o.v, o.goal)} / ${o.goal}</small></div>${o.claimed ? '<span class="tag sus">Cobrado</span>' : o.ok ? `<button class="btn y sm" data-act="evclaim" data-arg="${o.k}">Cobrar</button>` : ''}</div>`).join('')}
    ${ev.allClaimed ? '<p class="small">✅ Sobre Plata de la semana conseguido.</p>' : ''}</section>`;
}

/* ---------- acciones ---------- */
function ask(title, text, ok, fn, danger) { S.modal = { type: 'confirm', title, text, ok, fn, danger }; render(); }
/* ---------- Duelos (sí de Rifi, 1 ene 2027): amistoso con apuesta de tokens entre dos amigos y boxeadores 3D que se pegan según va el partido ----------
   - duelos/<id>: ficha ligera { t, de, a, ap, hora|null, st: pend|ok|no|can, ta, at, ini, res: [de, a], fin }. La leen todos.
   - duelosp/<id>: el partido entero (como una ronda de copa de un solo partido: col 'due', ida, campo neutral). Solo se escucha mientras se juega.
   - Los tokens NO se guardan en el equipo: salen de las fichas (duelTok), así es imposible cobrar o pagar dos veces.
   - Lo que caduca no se escribe: sale de la hora (duEst). Aceptar, empezar y cerrar van en transacción: aunque lo hagan dos móviles a la vez, solo cuenta uno. */
const DU_MAX = 5, DU_DIA = 2, DU_ESPERA = 60 * 60000, DU_TARDE = 15 * 60000, DU_PRE = 45000, DU_FIN = 4000, DU_DUR = E.MATCH_MS + 90000;
S.duelos = {}; S.dup = {}; S.due = { riv: null, ap: 1, hora: 'ya' };
const duOn = () => !(S.flags && S.flags.duelo === false), duTks = n => n + (n === 1 ? ' token' : ' tokens');
const duDia = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }), duVence = d => d.hora || d.t + DU_ESPERA;
function duEst(d, now = Date.now()) {
  if (d.st === 'no' || d.st === 'can') return d.st;
  if (d.st === 'pend') return now < duVence(d) ? 'pend' : 'cad';
  if (d.res) return 'fin'; if (d.ini) return now < d.ini + E.MATCH_MS ? 'vivo' : 'cierra';
  return now < d.at + DU_TARDE ? 'ok' : 'anu';
}
const duList = () => Object.values(S.duelos), duMio = d => !!D && D.myIdx >= 0 && (d.de === D.myIdx || d.a === D.myIdx), duRiv = d => d.de === D.myIdx ? d.a : d.de;
const duIn = () => D && D.my && duOn() ? duList().filter(d => d.a === D.myIdx && duEst(d) === 'pend').sort((a, b) => b.t - a.t) : [];
// tokens de los duelos de un equipo: lo apostado queda apartado hasta que se sabe quién gana
function duelTok(i, soloFin) {
  let n = 0; const now = Date.now();
  for (const d of duList()) { if (d.de !== i && d.a !== i) continue; const e = duEst(d, now);
    if (e === 'fin') { const k = d.de === i ? 0 : 1, x = d.res[k] - d.res[1 - k]; n += x > 0 ? d.ap : x < 0 ? -d.ap : 0; }
    else if (!soloFin && ((e === 'pend' && d.de === i) || e === 'ok' || e === 'vivo' || e === 'cierra')) n -= d.ap; }
  return n;
}
// nombre corto para el ring: palabras enteras hasta 14 letras, sin dejar una partícula colgando
function duCorto(t) { const w = String(t.name || '').trim().split(/\s+/); let s = w[0] || ''; for (let i = 1; i < w.length && (s + ' ' + w[i]).length <= 14; i++) s += ' ' + w[i]; return s.replace(/(\s+(de|del|la|las|el|los|y|f\.?c\.?))+$/i, '').slice(0, 14); }
/* cuándo se puede: nunca encima de un partido oficial ni de otro duelo de cualquiera de los dos, y como mucho 2 al día por persona */
function duOficiales() {
  const out = []; for (let md = 1; md <= D.total; md++) out.push([kickAt(md), 'la liga']);
  try { if (C2()) { const st = c2(); if (st) for (const R of st.rounds) if (R.at) out.push([R.at, 'la ' + E.C2_NAME[R.comp]]); } else { for (const st of [cupState(), clState()]) if (st) st.rounds.forEach(R => R.at && out.push([R.at, 'copa'])); } } catch (e) { console.warn('duelo', e); }
  return out;
}
const duChoque = at => duOficiales().find(([o]) => at < o + LIVE + 60000 && at + DU_DUR > o) || null;
function duNo(i, at, menos) {
  const now = Date.now(), nom = i === D.myIdx ? 'Ya tienes' : duCorto(D.teams[i]) + ' ya tiene'; let n = 0;
  for (const d of duList()) { if (d.id === menos || (d.de !== i && d.a !== i)) continue; const e = duEst(d, now); if (e === 'pend' ? d.de !== i : !['ok', 'vivo', 'cierra', 'fin'].includes(e)) continue;
    const t = d.ini || d.at || d.hora || now + DU_PRE; if (duDia(t) === duDia(at)) n++; if (e !== 'fin' && Math.abs(t - at) < DU_DUR + 60000) return nom + (e === 'pend' ? ' otro reto para esa hora' : ' otro duelo a esa hora'); }
  return n >= DU_DIA ? `${nom} ${DU_DIA} duelos ese día` : '';
}
const duPega = at => { const c = duChoque(at); return c ? `A las ${hhmm(c[0])} se juega ${c[1]}. Elige otra hora` : ''; };
// la hora elegida: 'ya' o 'HH:MM' (si ya ha pasado hoy, es mañana)
function duHora(h) { if (h === 'ya') return null; const [a, b] = h.split(':').map(Number), d = new Date(); d.setHours(a, b, 0, 0); if (d.getTime() < Date.now() + 120000) d.setDate(d.getDate() + 1); return d.getTime(); }
const duCuando = t => (duDia(t) === duDia(Date.now()) ? 'hoy' : duDia(t) === duDia(Date.now() + DAY) ? 'mañana' : 'el ' + new Date(t).toLocaleDateString('es-ES', { weekday: 'long' })) + ' a las ' + hhmm(t);
function duHuecos() { const out = []; let t = Math.ceil((Date.now() + 30 * 60000) / 1800000) * 1800000; for (let k = 0; k < 40 && out.length < 2; k++, t += 1800000) { const h = new Date(t).getHours(); if (h < 10 || duChoque(t) || duNo(D.myIdx, t)) continue; out.push(hhmm(t)); t += 5400000; } return out; }
const duRivales = () => humansIdx().filter(i => i !== D.myIdx);
let duBusy = false, duReloj = false;
async function duReta() {
  const f = S.due, now = Date.now(), my = D.myIdx, riv = D.teams[f.riv]; if (duBusy || !D.my || !S.canWrite || !riv || !riv.owner || f.riv === my) return;
  const hora = duHora(f.hora), at = hora || now + DU_PRE, no = duPega(at) || duNo(my, at) || duNo(f.riv, at); if (no) return toast(no);
  if (!(f.ap >= 1 && f.ap <= DU_MAX) || D.tok(my) < f.ap) return toast('No tienes tokens suficientes');
  if (duList().some(d => duEst(d) === 'pend' && ((d.de === my && d.a === f.riv) || (d.a === my && d.de === f.riv)))) return toast('Ya hay un reto sin contestar entre vosotros');
  const id = now.toString(36) + Math.random().toString(36).slice(2, 6), ficha = { t: now, de: my, a: f.riv, ap: f.ap, hora, st: 'pend', by: S.me || '' }; duBusy = true;
  try { await S.db.tx(['duelos/' + id], ([x]) => x ? null : [ficha]); S.duelos[id] = { ...ficha, id }; render(); window.scrollTo(0, 0); toast(`Reto enviado a ${duCorto(riv)}`); } catch (e) { console.warn(e); toast('No se ha podido enviar el reto. Prueba otra vez'); } finally { duBusy = false; }
}
async function duContesta(id, si) {
  const d = S.duelos[id], now = Date.now(); if (duBusy || !d || !D.my || d.a !== D.myIdx) return; if (d.st === 'ok') return; if (duEst(d) !== 'pend') { S.modal = null; render(); return toast('Ese reto ya no está disponible'); }
  const at = d.hora || Math.ceil((now + DU_PRE) / 1000) * 1000;
  if (si) { const no = duPega(at) || duNo(d.a, at, id) || duNo(d.de, at, id); if (no) return toast(no); if (D.tok(D.myIdx) < d.ap) return toast(`Te hacen falta ${duTks(d.ap)} para aceptar`); }
  duBusy = true; let ok = null;
  try { ok = await S.db.tx(['duelos/' + id], ([x]) => !x || x.st !== 'pend' || Date.now() >= duVence(x) ? null : [si ? { st: 'ok', ta: now, at } : { st: 'no', ta: now }]); } catch (e) { console.warn(e); duBusy = false; return toast('No se ha podido contestar. Prueba otra vez'); }
  duBusy = false; S.modal = null; if (!ok) { render(); return toast('Ese reto ya no está disponible'); }
  S.duelos[id] = { ...d, ...ok[0] }; render(); if (!si) return toast('Le has dicho que no'); if (d.hora) return toast(`Aceptado. Duelo ${duCuando(at)}`); duVisto('ya:' + id); openDuelo(id);
}
async function duCancela(id) {
  const d = S.duelos[id]; if (duBusy || !d || d.de !== D.myIdx) return; duBusy = true;
  try { const ok = await S.db.tx(['duelos/' + id], ([x]) => !x || x.st !== 'pend' ? null : [{ st: 'can', ta: Date.now() }]); if (ok) { S.duelos[id] = { ...d, ...ok[0] }; toast('Reto retirado. Tus tokens han vuelto'); } else toast('Demasiado tarde: ya ha contestado'); } catch (e) { toast('No se ha podido retirar'); } finally { duBusy = false; } render();
}
/* el partido: lo monta el primer móvil abierto a la hora (o uno de los dos hasta 15 min después) y lo cierra cualquiera al acabar */
async function duEmpieza(d) {
  const t = Date.now(), ini = t - d.at < 20000 ? d.at : Math.ceil((t + 4000) / 1000) * 1000; if (duChoque(ini)) return;
  const st = {}; for (const p in D.state) { const x = D.state[p]; if (x.why === 'Lesión' && x.out >= D.nextMd) st[p] = { cond: 100, out: 1e9 }; } // todos al 100 %; los lesionados no juegan
  const doc = E.simulateCupRound(S.cfg, D.teams, [[d.de, d.a]], D.Sx, d.id, ini, st, moreSalts({ at: ini }, Math.max(0, segNeed({ at: ini }, t)), t), { leg: 1, neu: 1 });
  await S.db.tx(['duelos/' + d.id, 'duelosp/' + d.id], ([x, p]) => !x || x.st !== 'ok' || x.ini || x.res || p ? null : [{ ini }, doc]);
}
async function duCierra(d) {
  const p0 = S.dup[d.id] || (await S.db.doc('duelosp/' + d.id).get()).data(); if (!p0 || !p0.pre) return;
  await S.db.tx(['duelos/' + d.id, 'duelosp/' + d.id, 'vivo/duelosp_' + d.id, ...[d.de, d.a].map(i => 'ordenes/' + ordKey('due', p0, i))], ([x, p, v, oh, oa]) => {
    if (!x || x.res || !x.ini || !p || !p.pre) return null;
    const doc = { ...p, sl: { ...(p.sl || {}), ...((v && v.sl) || {}) }, pr: { ...(p.pr || {}), ...((v && v.pr) || {}) } }, lv = lvOf(doc, Math.max(Date.now(), p.at + E.MATCH_MS)), ords = [];
    [oh, oa].forEach((o, s) => { if (o && o.list) o.list.forEach(z => ords.push({ ...z, s, m: ordMin(doc, z) })); });
    const m = E.resultFromPre(p.pre[0], ords, lv); return [{ res: [m.hg, m.ag], fin: Date.now() }, { m: [m], sl: lv.sl, pr: lv.pr, fin: true }, null, null, null];
  });
}
async function duTick() {
  if (duReloj || !S.db || !S.db.tx || !S.canWrite || !D || !duOn()) return; duReloj = true;
  try { for (const d of duList()) { const now = Date.now(), e = duEst(d, now), mio = duMio(d); if (e === 'ok' && now >= d.at && (mio || now < d.at + 15000)) await duEmpieza(d); else if (e === 'cierra' && now >= d.ini + E.MATCH_MS + DU_FIN + (mio ? 0 : 15000)) await duCierra(d); } } catch (e) { console.warn('duelo', e); } finally { duReloj = false; }
}
setInterval(duTick, 2000);
// el partido pesa: solo se escucha mientras se juega o mientras se está viendo
const duSub = {};
function duSync() {
  if (!S.db) return;
  for (const d of duList()) { const quiero = !!(d.ini && !d.res) || !!(DU && !DU.rep && DU.id === d.id && d.ini); if (quiero && !duSub[d.id]) { duSub[d.id] = S.db.doc('duelosp/' + d.id).onSnapshot(s => { if (!duSub[d.id] || !s.exists) return; S.dup[d.id] = s.data(); changed(); }, e => console.warn('duelosp', e)) || (() => {}); } else if (!quiero && duSub[d.id]) { duSub[d.id](); delete duSub[d.id]; delete S.dup[d.id]; } }
}
const duDoc = id => { const p = S.dup[id]; return p && p.pre ? resolveDoc(withVivo('duelosp', id, p), 'due') : null; };
// llegan las fichas: avisa a quien retó de lo que le han contestado
function duLlega(o) {
  const antes = S.duelos, lis = S.dueOk; S.duelos = o; S.dueOk = true; duSync(); if (!lis || !D || D.myIdx < 0) return;
  for (const id in o) { const d = o[id], a = antes[id]; if (!a || d.de !== D.myIdx || a.st !== 'pend' || a.st === d.st) continue; const n = duCorto(D.teams[d.a]); if (d.st === 'no') toast(`${n} ha dicho que no. Tus tokens han vuelto`); else if (d.st === 'ok' && d.hora) toast(`${n} ha aceptado: duelo ${duCuando(d.at)}`); }
}
/* avisos dentro del juego: salta una ventana cuando te retan y otra cuando empieza tu duelo (una vez cada uno) */
const duVistos = () => { try { return JSON.parse(localStorage.getItem('duelos-vistos:' + S.me) || '[]'); } catch (e) { return S.duVis || []; } };
function duVisto(k) { const v = duVistos().filter(x => x !== k).slice(-40); v.push(k); S.duVis = v; try { localStorage.setItem('duelos-vistos:' + S.me, JSON.stringify(v)); } catch (e) {} }
function duPop() {
  if (S.modal && S.modal.type === 'duelo') { const d = S.duelos[S.modal.id]; if (!d || !['pend', 'ok', 'vivo'].includes(duEst(d))) { S.modal = null; render(); toast('Ese reto ya no está disponible'); } return; }
  if (!D || !D.my || !S.dueOk || !duOn() || S.modal || S.toast || VW || PK || DU || document.querySelector('.tacov,.pk-ov,.palco-ov,.mvov,.tuto-ov') || document.visibilityState !== 'visible') return;
  if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const v = duVistos(), now = Date.now(), L = duList().filter(duMio), ya = L.find(d => { const e = duEst(d, now); return (e === 'vivo' || (e === 'ok' && d.at - now < 60000)) && !v.includes('ya:' + d.id); }), pe = ya || L.find(d => d.a === D.myIdx && duEst(d, now) === 'pend' && !v.includes(d.id));
  if (!pe) return; duVisto((ya ? 'ya:' : '') + pe.id); S.modal = { type: 'duelo', id: pe.id }; render();
}
function duelModal(id) {
  const d = S.duelos[id], e = d && duEst(d); if (!d || !['pend', 'ok', 'vivo'].includes(e)) return `<h2>Ese duelo ya no está disponible</h2><button class="btn y" data-act="close">Vale</button>`;
  const r = D.teams[duRiv(d)], n = esc(duCorto(r));
  if (e === 'pend') return `<img class="du-foto" src="img/duelo/cara.webp" alt=""><div class="du-av">${crest(r, 54)}<div><h2>${n} te reta a un duelo</h2><p>${d.hora ? cap1(duCuando(d.hora)) : 'Ahora mismo'}. Os jugáis <b>${duTks(d.ap)}</b> cada uno y el que gane se lleva los ${d.ap * 2}.</p></div></div>${duSiNo(d)}`;
  return `<img class="du-foto" src="img/duelo/golpe.webp" alt=""><h2>${e === 'vivo' ? '¡Tu duelo ha empezado!' : '¡Al ring!'}</h2><p>Contra <b>${n}</b>, por ${duTks(d.ap)}. ${e === 'vivo' ? 'Entra ya: mientras lo ves tu equipo rinde más y puedes hacer cambios.' : `Empieza <b data-cs="${d.at}" style="white-space:nowrap">${duSeg(d.at)}</b>.`}</p><button class="btn y du-big" data-act="duver" data-arg="${id}">Entrar al ring</button>`;
}
const duSeg = t => { const s = Math.ceil((t - Date.now()) / 1000); return s <= 0 ? 'ya' : s < 100 ? 'en ' + s + ' s' : cdText(t); };
const duSiNo = d => `<div class="du-dos"><button class="btn ghost" data-act="duno" data-arg="${d.id}">Paso</button><button class="btn y" data-foco data-act="dusi" data-arg="${d.id}">Aceptar${d.ap ? ` · ${d.ap} ${IC.gem}` : ''}</button></div>`;
// la tarjeta de un duelo vivo: reto recibido, reto enviado, con hora, en directo
function duCard(d) {
  const e = duEst(d), H = D.teams[d.de], A = D.teams[d.a], mio = duMio(d), r = mio ? D.teams[duRiv(d)] : null, n = r ? esc(duCorto(r)) : '', who = t => t.owner === S.me ? 'Tú' : esc(mgrName(t.owner)); let tit = '', led = '', sub = '', act = '';
  if (e === 'pend') { const yo = d.a === D.myIdx; tit = yo ? `${n} te reta` : `Esperando a ${n}`; led = d.hora ? hhmm(d.hora) : 'Ahora'; sub = yo ? `caduca <span data-cd="${duVence(d)}">${cdText(duVence(d))}</span>` : `caduca <span data-cd="${duVence(d)}">${cdText(duVence(d))}</span>`; act = yo ? duSiNo(d) : `<button class="btn ghost" data-act="ducan" data-arg="${d.id}">Retirar el reto</button>`; }
  else if (e === 'ok') { const ya = d.at - Date.now(); tit = ya > 0 ? 'Duelo ' + duCuando(d.at) : 'Empieza ya'; led = hhmm(d.at); sub = `<span data-cs="${d.at}">${duSeg(d.at)}</span>`; act = `<button class="btn y" data-act="duver" data-arg="${d.id}">${ya < 180000 ? 'Entrar al ring' : 'Ver el ring'}</button>${mio && ya > 180000 ? '<button class="btn ghost" data-act="go" data-arg="equipo:xi">Alineación</button>' : ''}`; }
  else if (e === 'vivo') { const doc = duDoc(d.id), mn = doc ? liveMinute(doc) : 0, sc = doc ? scoreAt(doc.m[0], mn) : [0, 0]; tit = '<span class="lvdot"></span>Duelo en directo'; led = sc[0] + '-' + sc[1]; sub = Date.now() < d.ini ? 'empieza ya' : Math.min(mn, 90) + "'"; act = `<button class="btn y" data-act="duver" data-arg="${d.id}">${IC.play}${mio ? 'Entrar al ring' : 'Ver el combate'}</button>`; }
  else { tit = 'Contando los tokens…'; led = 'Final'; sub = 'un segundo'; }
  return `<section class="hero hx du-c ${e === 'pend' && d.a === D.myIdx ? 'yo' : ''}" style="${focos(H, A)}"><div class="meta"><span class="hm"><img class="du-cin" src="img/duelo/cinturon.webp" alt=""><span>${tit}<small>${duTks(d.ap)} cada uno, el ganador se lleva ${d.ap * 2}</small></span></span></div>${vsHTML(H, A, who, `<b class="led">${led}</b><span>${sub}</span>`)}${act ? `<div class="acts">${act}</div>` : ''}</section>`;
}
const DU_ORD = { vivo: 0, cierra: 1, pend: 2, ok: 3 }, duVivos = todos => duOn() ? duList().filter(d => { const e = duEst(d); return e in DU_ORD && (duMio(d) || (todos ? e !== 'pend' : e === 'vivo')); }).sort((a, b) => DU_ORD[duEst(a)] - DU_ORD[duEst(b)] || (a.at || a.t) - (b.at || b.t)) : [];
/* quién manda en el ring */
function duTabla() {
  const f = duList().filter(d => duEst(d) === 'fin').sort((a, b) => a.fin - b.fin);
  return humansIdx().map(i => { const r = { i, v: 0, e: 0, d: 0, net: duelTok(i, true), rac: 0, yo: [0, 0], ult: 0 };
    for (const d of f) { if (d.de !== i && d.a !== i) continue; const k = d.de === i ? 0 : 1, x = Math.sign(d.res[k] - d.res[1 - k]), o = k ? d.de : d.a; r.ult = d.fin; if (x > 0) { r.v++; r.rac = Math.max(0, r.rac) + 1; } else if (x < 0) { r.d++; r.rac = Math.min(0, r.rac) - 1; } else { r.e++; r.rac = 0; } if (o === D.myIdx) { if (x > 0) r.yo[1]++; else if (x < 0) r.yo[0]++; } }
    r.n = r.v + r.e + r.d; return r; }).sort((a, b) => b.v - a.v || a.d - b.d || b.net - a.net || a.i - b.i);
}
function duGrafico() {
  const T = duTabla(), mx = Math.max(1, ...T.map(r => r.n)), rey = T[0] && T[0].v ? T[0] : null;
  const seg = (c, n, l) => n ? `<i class="${c}" style="flex:${n}" title="${n} ${l}">${n}</i>` : '';
  return `<section class="panel du-g"><div class="ph"><h3>Quién manda en el ring</h3></div>${rey ? `<div class="du-rey"><img src="img/duelo/cinturon.webp" alt=""><p><b>${esc(duCorto(D.teams[rey.i]))}</b> tiene el cinturón con ${rey.v} ${rey.v === 1 ? 'victoria' : 'victorias'}${rey.rac > 1 ? ` y lleva ${rey.rac} seguidas` : ''}.</p></div>` : '<p class="mute">El cinturón está libre. Se lo lleva el primero que gane un duelo.</p>'}
  <div class="du-leg"><span><i class="g"></i>Ganados</span><span><i class="e"></i>Empates</span><span><i class="p"></i>Perdidos</span></div>
  <ol class="du-bar">${T.map(r => { const t = D.teams[r.i], yo = r.i === D.myIdx, txt = `${t.name}: ${r.v} ganados, ${r.e} empates, ${r.d} perdidos, ${r.net} tokens`; return `<li class="${yo ? 'yo' : ''}" aria-label="${esc(txt)}">${crest(t, 42)}<div><p><b>${esc(duCorto(t))}</b><span class="du-net">${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${Math.abs(r.net)} ${IC.gem}</span></p><div class="du-b">${r.n ? `<div style="width:${Math.max(10, r.n / mx * 100)}%">${seg('g', r.v, 'ganados')}${seg('e', r.e, 'empates')}${seg('p', r.d, 'perdidos')}</div>` : '<em>Aún no ha peleado</em>'}</div>${!yo && (r.yo[0] || r.yo[1]) ? `<small>Contra ti: le has ganado ${r.yo[0]} y te ha ganado ${r.yo[1]}</small>` : ''}</div></li>`; }).join('')}</ol></section>`;
}
function duHist() {
  const now = Date.now(), L = duList().filter(d => { const e = duEst(d, now); return e === 'fin' || (duMio(d) && ['no', 'cad', 'anu'].includes(e) && now - (d.ta || d.t) < DAY); }).sort((a, b) => (b.fin || b.ta || b.t) - (a.fin || a.ta || a.t)).slice(0, 8); if (!L.length) return '';
  return `<section class="panel"><h3>Últimos combates</h3><ul class="du-h">${L.map(d => { const e = duEst(d, now), H = D.teams[d.de], A = D.teams[d.a]; if (e !== 'fin') return `<li class="x"><span>${esc(duCorto(H))} retó a ${esc(duCorto(A))}: ${e === 'no' ? 'dijo que no' : e === 'cad' ? 'no contestó a tiempo' : 'no apareció nadie, anulado'}.</span></li>`;
    const g = Math.sign(d.res[0] - d.res[1]); return `<li><span class="du-hn ${g > 0 ? 'w' : ''}">${crest(H, 30)}<b>${esc(duCorto(H))}</b></span><strong>${d.res[0]}-${d.res[1]}</strong><span class="du-hn r ${g < 0 ? 'w' : ''}"><b>${esc(duCorto(A))}</b>${crest(A, 30)}</span><small>${g ? `${esc(duCorto(g > 0 ? H : A))} ganó ${duTks(d.ap)}` : 'Doble K.O.'} · <span style="white-space:nowrap">${agoTxt(d.fin)}</span></small><button class="btn sm ghost" data-act="durep" data-arg="${d.id}">${IC.play}Ver</button></li>`; }).join('')}</ul></section>`;
}
function duForm() {
  const f = S.due, L = duRivales(), tok = D.tok(D.myIdx); if (!L.length) return '<section class="panel"><h3>Retar a un amigo</h3><p class="mute">Todavía no hay más amigos con equipo en la liga.</p></section>';
  if (!L.includes(f.riv)) f.riv = L[0]; const max = Math.max(0, Math.min(DU_MAX, tok)); if (f.ap > max) f.ap = Math.max(1, max); const hs = duHuecos(), otra = f.hora !== 'ya' && !hs.includes(f.hora), at = duHora(f.hora) || Date.now() + DU_PRE, r = D.teams[f.riv], no = tok < 1 ? 'No te quedan tokens para apostar' : duPega(at) || duNo(D.myIdx, at) || duNo(f.riv, at);
  const b = (k, v, t, o = '') => `<button data-act="due" data-arg="${k}|${v}" aria-pressed="${String(f[k]) === String(v)}" ${o}>${t}</button>`;
  return `<section class="panel du-f" id="du-f"><h3>¿A quién retas?</h3><div class="du-o riv">${L.map(i => b('riv', i, `${crest(D.teams[i], 50)}<span>${esc(duCorto(D.teams[i]))}</span>`)).join('')}</div>
  <h4>Tokens que os jugáis cada uno</h4><div class="du-o">${[1, 2, 3, 4, 5].map(n => b('ap', n, n, n > max ? 'disabled' : '')).join('')}</div>
  <h4>¿A qué hora?</h4><div class="du-o ho">${b('hora', 'ya', 'Ahora')}${hs.map(h => b('hora', h, h)).join('')}<label class="${otra ? 'on' : ''}"><span>${otra ? f.hora : 'Otra'}</span><input type="time" id="du-hora" data-chg="duehora" aria-label="Otra hora" value="${otra ? f.hora : ''}"></label></div>
  ${no ? `<p class="du-no">${esc(no)}.</p>` : `<p class="small mute du-ok">${f.hora === 'ya' ? `${esc(duCorto(r))} tiene una hora para aceptar y empieza en cuanto acepte.` : `Sería ${duCuando(at)}. Tiene que aceptar antes.`}</p>`}
  <button class="btn y du-big" data-act="dureta" ${no ? 'disabled' : ''}>Retar a ${esc(duCorto(r))}</button></section>`;
}
const DU_REGLAS = ['Es un partido normal de unos 9 minutos, en campo neutral, con tu alineación y tu táctica. Puedes hacer cambios en directo.', 'Cada uno pone de 1 a 5 tokens y el que gana se lo lleva todo. Si empatáis, doble K.O. y cada uno recupera lo suyo.', 'Máximo 2 duelos al día por persona, y nunca encima de un partido oficial.', 'No cansa, no lesiona y no cuenta para la liga. Los lesionados no juegan.', 'Si no aceptan a tiempo, o si nadie aparece en 15 minutos, se anula y los tokens vuelven.'];
function dueView() {
  const act = duVivos(true).map(duCard).join(''), form = duForm(), g = duGrafico() + duHist();
  return `<div class="stackp"><div class="ph"><h2 style="margin:0">Duelos</h2><button class="btn sm ghost" data-act="view" data-arg="inicio">← Inicio</button></div><div class="grid"><div class="stackp">${S.dueTop ? g + act : act + form}</div><div class="stackp">${S.dueTop ? form : g}<section class="panel"><h3>Cómo funciona</h3><ul class="facts">${DU_REGLAS.map(x => `<li>${x}</li>`).join('')}</ul></section></div></div></div>`;
}
// al mover la hora no se repinta la pantalla entera (en el iPhone se cerraría la ruedecita): solo lo que depende de ella
function duCambiaHora(v) {
  if (!/^\d\d:\d\d$/.test(v)) return; S.due.hora = v; const a = document.getElementById('du-f'); if (!a) return; const t = document.createElement('template'); t.innerHTML = duForm(); const b = t.content.firstElementChild;
  ['.du-ok,.du-no', '.du-big', '.ho label span'].forEach(c => { const x = a.querySelector(c), y = b.querySelector(c); if (x && y) x.replaceWith(y); }); a.querySelectorAll('.ho button').forEach(x => x.setAttribute('aria-pressed', x.dataset.arg === 'hora|' + v)); a.querySelector('.ho label').className = b.querySelector('.ho label').className;
}
// en Inicio: lo que está pendiente arriba del todo, y el cartel para retar
const duHome = () => duVivos(false).map(duCard).join('');
function duBanner() {
  if (!duOn() || !duRivales().length) return ''; const T = duTabla()[0], rey = T && T.v ? T : null;
  return `<button class="du-ban" data-act="duelos"><img src="img/duelo/golpe.webp" alt=""><span><b>Reta a un amigo</b><small>${rey ? `El cinturón lo tiene ${rey.i === D.myIdx ? 'tu equipo' : esc(duCorto(D.teams[rey.i]))}.` : 'El cinturón está libre.'} Duelo de boxeo por 1 a 5 tokens.</small></span></button>`;
}
/* ---------- el ring a pantalla completa ---------- */
let DU = null, duJs = null;
function duCarga() { // el 3D se baja la primera vez que alguien entra en un ring
  if (window.DUELO && window.DUELO.pelea) return Promise.resolve(); if (duJs) return duJs;
  duJs = new Promise((ok, no) => { const v = ((document.querySelector('script[src*="app.js"]') || {}).src || '').match(/v=(\d+)/), s = document.createElement('script'); s.src = 'duelo/main.js' + (v ? '?v=' + v[1] : ''); s.onload = ok; s.onerror = () => { duJs = null; s.remove(); no(new Error('duelo/main.js')); }; document.head.appendChild(s); }); return duJs;
}
const duMudo = () => { try { return (JSON.parse(localStorage.getItem('mv-snd') || '{}')).on === false; } catch (e) { return false; } };
const DU_SND = m => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>${m ? '<path d="m16 9.5 5 5m0-5-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'}</svg>`;
async function openDuelo(id, rep) {
  const d = S.duelos[id]; if (!d || !D || DU) return; closeViewer(true); S.modal = null; render(); rep = !!rep || duEst(d) === 'fin';
  const H = D.teams[d.de], A = D.teams[d.a], el = document.createElement('div'); el.className = 'du-ov espera'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Duelo');
  el.innerHTML = `<div class="du-top"><button class="du-ib" data-act="dusnd" aria-label="Sonido">${DU_SND(duMudo())}</button><span class="du-bote">${IC.gem}<b>${d.ap * 2}</b> en juego</span><button class="du-ib" data-act="ducierra" aria-label="Cerrar">${IC.x}</button></div>
  <div class="du-mar"><div>${crest(H, 40)}<span>${esc(duCorto(H))}</span></div><p><b class="du-sc">0-0</b><i class="du-min">${rep ? 'Repetición' : 'Por empezar'}</i></p><div class="r"><span>${esc(duCorto(A))}</span>${crest(A, 40)}</div></div>
  <div class="du-cue"><div class="du-campo"></div><div class="du-ring"><div class="du-esp">Preparando el ring…</div></div><div class="du-pan"></div></div><div class="du-pie"></div><canvas class="du-cf" aria-hidden="true"></canvas>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden'; const me = DU = { id, rep, d, el, H, A, mio: duMio(d), V: null, P: null, m: null, sig: '', pie: null, fin: false, q: c => el.querySelector(c) };
  el.addEventListener('keydown', e => trapTab(e, el)); me.q('[data-act=ducierra]').focus(); me.ro = new ResizeObserver(() => duEncaja(me)); me.ro.observe(me.q('.du-campo')); duSync(); if (me.mio && !rep) presT = 0;
  if (rep) try { const p = (await S.db.doc('duelosp/' + id).get()).data(); if (DU !== me) return; if (!p || !p.m) throw new Error('sin partido'); me.doc = p; } catch (e) { console.warn(e); if (DU === me) { closeDuelo(true); toast('No se ha podido cargar ese combate'); } return; }
  me.iv = setInterval(() => { if (DU === me) try { duPaso(me); } catch (e) { if (!me.err) { me.err = 1; console.warn('duelo', e); } } }, 250);
  const rgb = h => { const n = parseInt(String(h).slice(1, 7), 16) || 0; return [n >> 16, n >> 8 & 255, n & 255]; }, iguales = Math.hypot(...rgb(H.colors[0]).map((v, i) => v - rgb(A.colors[0])[i])) < 90, lado = (t, rev) => ({ name: t.name, corto: duCorto(t), colors: rev ? [t.colors[1], t.colors[0]] : t.colors, luz: luzDe(t) }); // si visten igual, el segundo sale con los colores al revés
  try {
    await Promise.race([duCarga(), new Promise((o, no) => setTimeout(() => no(new Error('lento')), 25000))]); if (DU !== me) return;
    const P = await window.DUELO.pelea(me.q('.du-ring'), { base: 'duelo/', img: 'img/', A: lado(H), B: lado(A, iguales), mudo: duMudo, antes: () => duAntes(me), alFin: () => duFinal(me) });
    if (DU !== me) return P.destruye(); me.P = P; const w = document.createElement('div'); w.className = 'du-esp'; me.q('.du-ring').appendChild(w);
  } catch (e) { console.warn('ring', e); if (DU !== me) return; me.sin3d = true; el.classList.add('sin3d'); me.q('.du-ring').innerHTML = '<div class="du-esp">Este móvil no puede abrir el ring en 3D. El partido y la apuesta siguen igual.</div>'; }
  duPaso(me);
}
// el campo entero y tumbado también en el móvil: el visor se dibuja a 700 px de ancho y se encoge
function duEncaja(me) { const h = me.q('.du-campo'), r = h && h.querySelector('.mv-r2'); if (!r || !h.clientWidth) return; const w = h.clientWidth, k = Math.min(1, w / 700), t = 36 - 86 * k - (k < 1 ? 14 : 0); r.style.width = w / k + 'px'; r.style.height = (h.clientHeight - t + (k < 1 ? 14 : 0)) / k + 'px'; r.style.transform = `translateY(${t}px) scale(${k})`; }
function duArranca(me, doc) {
  const m = doc.m[0], lo = me.rep ? { live: null, mySide: null } : liveOpts('due', me.id, doc, 0), V = window.MV.mount(me.q('.du-campo'), { match: m, H: me.H, A: me.A, ...lo, manage: me.rep ? null : manageFor('due', doc, 0), stad: 3, fill: .9, dors: { ...dorsals(me.H), ...dorsals(me.A) }, view: '2d', crest, esc, speed: 4, league: S.cfg.name });
  me.V = V; me.m = m; me.at = doc.at; me.sig = duFirma(m); if (duMudo()) V.sonido(false); me.el.classList.remove('espera'); duEncaja(me); const w = me.q('.du-esp'); if (w && !me.sin3d) w.remove();
  if (me.P) me.P.empieza({ r: () => V.r, tl: () => V.tl, vivo: !me.rep, listo: () => me.m.part == null, res: () => [me.m.hg, me.m.ag], hold: s => V.hold(s), seek: t => V.seek(t) });
}
const duFirma = m => m.ev.length + ':' + m.hg + m.ag + ':' + (m.part ?? 'f') + ':' + E.hash(JSON.stringify(m.ev));
function duPaso(me) {
  const d = S.duelos[me.id] || me.d, now = Date.now(), e = duEst(d, now); me.d = d;
  if (!me.V) {
    const doc = me.rep ? me.doc : duDoc(me.id), w = me.q('.du-esp');
    if (doc && doc.m && (me.rep || now >= doc.at) && (me.P || me.sin3d)) return duArranca(me, doc);
    if (w && (me.P || me.sin3d)) { const t = d.ini || d.at, h = e === 'anu' ? 'No ha aparecido nadie a tiempo. Duelo anulado: cada uno recupera sus tokens.' : t > now ? `<small>Empieza en</small><b>${t - now < 100000 ? Math.ceil((t - now) / 1000) : cdText(t).replace('en ', '')}</b>` : '<small>Subiendo al ring…</small>'; if (w.innerHTML !== h) w.innerHTML = h; }
    const pie = me.mio && e === 'ok' && d.at - now > 60000 ? '<button class="btn ghost" data-act="dualin">Preparar mi alineación</button>' : ''; if (pie !== me.pie) me.q('.du-pie').innerHTML = me.pie = pie; return;
  }
  if (me.fin) return; const V = me.V;
  if (!me.rep) { const doc = duDoc(me.id); if (doc && doc.m[0]) { const s = duFirma(doc.m[0]); if (s !== me.sig) { me.sig = s; me.m = doc.m[0]; V.update(me.m); duEncaja(me); } } }
  const r = V.r, tl = V.tl, half = tl.banners.find(b => b.type === 'half'), end = tl.banners.find(b => b.type === 'end'), HT = E.HT_MS / 1000, des = half && r >= half.t && r < half.t + HT - 1, mn = window.MV.minuteAt(r), sc = [0, 0]; tl.goals.forEach(g => { if (g.t <= r) sc[g.s]++; });
  const acaba = end && r >= end.t && me.m.part == null, tx = (c, t) => { const q = me.q(c); if (q.textContent !== t) q.textContent = t; }; tx('.du-sc', acaba ? me.m.hg + '-' + me.m.ag : sc.join('-')); tx('.du-min', acaba ? 'Final' : des ? 'Descanso' : mn > 90 ? '90+' + (mn - 90) + "'" : mn + "'");
  const pie = acaba ? '' : me.rep ? `<div class="du-vel" role="group" aria-label="Velocidad">${[1, 4, 10].map(v => `<button data-act="duvel" data-arg="${v}" aria-pressed="${(me.vel || 4) === v}">x${v}</button>`).join('')}</div><button class="btn ghost" data-act="dusalta">${me.P && me.P.enDescanso ? 'Saltar descanso' : 'Ir al final'}</button>` : me.mio && V.tl && r < window.MV.LIVE_S - 4 ? `<button class="btn ${des ? 'y' : 'ghost'}" data-act="dutac">${des ? 'Prepara la segunda parte' : 'Cambios y táctica'}</button>` : ''; if (pie !== me.pie) me.q('.du-pie').innerHTML = me.pie = pie;
  if (me.sin3d && acaba && r >= end.t + 1.5) { duAntes(me); duFinal(me); }
}
function duAntes(me) { if (DU !== me) return; document.querySelector('.tacov')?.remove(); me.el.classList.add('fin'); me.q('.du-pie').innerHTML = me.pie = ''; }
function duFinal(me) {
  if (DU !== me || me.fin) return; me.fin = true; const d = me.d, sc = d.res || [me.m.hg, me.m.ag], g = Math.sign(sc[0] - sc[1]), W = g > 0 ? me.H : me.A, L = g > 0 ? me.A : me.H, yo = me.mio && g ? (W.owner === S.me ? 1 : -1) : 0, n = esc(duCorto(yo > 0 ? L : W)), al = a => a[Math.random() * a.length | 0];
  me.q('.du-sc').textContent = sc.join('-'); me.q('.du-min').textContent = 'Final';
  const h = !g ? `<h2>¡Doble K.O.!</h2><p>Empate a ${sc[0]}. Cada uno recupera sus ${duTks(d.ap)}.</p>` : yo > 0 ? `<h2>¡Campeón!</h2><p class="du-pr w">+${d.ap} ${IC.gem}</p><p>${al([`<b>${n}</b> te los paga desde el suelo.`, `<b>${n}</b> pide hielo y una ambulancia.`, `A <b>${n}</b> no lo levanta ni su madre.`])}</p>` : yo < 0 ? `<h2>K.O.: a la lona</h2><p class="du-pr l">−${d.ap} ${IC.gem}</p><p>${al([`<b>${n}</b> baila encima de ti con tu dinero.`, `<b>${n}</b> se lleva el cinturón. Tú, el ojo morado.`, `<b>${n}</b> ya está presumiendo en el grupo.`])}</p>` : `<h2>Gana ${n}</h2><p>Se lleva ${duTks(d.ap)} de ${esc(duCorto(L))}.</p>`;
  me.q('.du-pan').innerHTML = `${h}<div class="du-dos">${me.mio ? '<button class="btn ghost" data-act="durev">Revancha</button>' : ''}<button class="btn y" data-act="ducierra">Ver quién manda</button></div>`; if (g) duConfeti(me, [...W.colors, '#ffc247', '#ffffff']); me.q('.du-pan .btn.y').focus({ preventScroll: true });
}
function duConfeti(me, col) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const C = me.q('.du-cf'), x = C.getContext('2d'), k = Math.min(2, devicePixelRatio || 1), R = Math.random; C.width = innerWidth * k; C.height = innerHeight * k;
  let p = [...Array(140)].map((_, i) => ({ x: R() * C.width, y: -R() * C.height * .6, vx: (R() - .5) * 3 * k, vy: (2 + R() * 3.5) * k, r: R() * 6, w: (5 + R() * 6) * k, c: col[i % col.length] }));
  const f = () => { if (DU !== me) return; x.clearRect(0, 0, C.width, C.height); p = p.filter(q => q.y < C.height + 20); for (const q of p) { q.x += q.vx + Math.sin(q.r) * .8; q.y += q.vy; q.r += .11; x.save(); x.translate(q.x, q.y); x.rotate(q.r); x.fillStyle = q.c; x.fillRect(-q.w / 2, -q.w / 4, q.w, q.w / 2 * Math.abs(Math.cos(q.r * 1.4)) + 1); x.restore(); } if (p.length) requestAnimationFrame(f); }; requestAnimationFrame(f);
}
// al cerrar un duelo acabado se ve la clasificación del ring; si sigue en juego, se vuelve a donde se estaba
function closeDuelo(quieto) {
  const me = DU; if (!me) return; DU = null; clearInterval(me.iv); me.ro && me.ro.disconnect(); document.querySelector('.tacov')?.remove(); try { me.P && me.P.destruye(); } catch (e) { console.warn(e); } try { me.V && me.V.destroy(); } catch (e) { console.warn(e); } me.el.remove(); document.body.style.overflow = ''; duSync();
  if (me.fin && quieto !== true) { S.view = 'due'; S.dueTop = true; render(); window.scrollTo(0, 0); } else render();
}
const ACT = {
  duelos: a => { S.view = 'due'; S.dueTop = false; S.sel = null; S.modal = null; if (a) S.due.riv = +a; render(); if (a) document.getElementById('du-f')?.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0); },
  due: a => { const [k, v] = a.split('|'); S.due[k] = k === 'hora' ? v : +v; render(); }, dureta: () => duReta(), dusi: id => duContesta(id, true), duno: id => duContesta(id, false),
  ducan: id => { const d = S.duelos[id]; if (d) ask('¿Retirar el reto?', `${duCorto(D.teams[d.a])} ya no podrá aceptarlo y recuperas tus ${duTks(d.ap)}.`, 'Retirar', () => duCancela(id)); },
  duver: id => openDuelo(id), durep: id => openDuelo(id, true), ducierra: () => closeDuelo(),
  dusnd: (a, b) => { const m = !duMudo(); if (DU && DU.V) DU.V.sonido(!m); let o = {}; try { o = JSON.parse(localStorage.getItem('mv-snd') || '{}'); localStorage.setItem('mv-snd', JSON.stringify({ vol: .6, ...o, on: !m })); } catch (e) {} b.innerHTML = DU_SND(duMudo()); },
  duvel: v => { if (DU && DU.V) { DU.vel = +v; DU.V.speed(+v); } }, dutac: () => { const b = DU && DU.q('.du-campo [data-act2=tacs]'); if (b) b.click(); },
  dusalta: () => { const me = DU; if (!me || !me.V || !me.rep || (me.P && me.P.salta())) return; const e = me.V.tl.banners.find(b => b.type === 'end'); me.V.seek(Math.max(me.V.r, (e ? e.t : window.MV.LIVE_S) - 1)); },
  dualin: () => { closeDuelo(true); S.view = 'equipo'; S.sub = 'xi'; render(); window.scrollTo(0, 0); },
  durev: () => { const d = DU && DU.d; closeDuelo(true); if (!d) return; S.due = { riv: duRiv(d), ap: d.ap, hora: 'ya' }; S.view = 'due'; S.dueTop = false; render(); document.getElementById('du-f')?.scrollIntoView({ block: 'center' }); },
  mini: k => { S.view = 'mini'; S.mini = k || 'pen'; S.sel = null; S.modal = null; render(); window.scrollTo(0, 0); },
  retoopen: () => retoOpen(), libreopen: () => libreOpen(),
  rojastart: () => rojaStart(), rojapick: k => rojaPick(+k), rojacash: () => rojaCash(), rojapay: () => rojaPay(), rojaquit: () => rojaQuit(),
  rojainfo: () => { S.rojaInfo = !S.rojaInfo; render(); },
  evclaim: k => evClaim(k).catch(e => { console.warn(e); toast('No se ha podido cobrar'); }),
  toastmsg: t => toast(t),
  aucinfo: () => { S.aucInfo = !S.aucInfo; render(); },
  view: v => { S.view = v; S.sel = null; S.modal = null; render(); window.scrollTo(0, 0); checkVersion(); },
  ciudad: () => openCity(),
  pkopen: a => { const [cc, id, k] = a.split('|'); pkOpenLive(cc, id, +k); },
  pkfriendly: () => { const f = S.fr; if (!f || !f.m) return; pkOpen({ mode: 'local', pre: f.pre, m: f.m, seed: 'am' + Date.now(), local: {}, here: [true, false], at0: Date.now() - E.PK_INTRO + 2500, H: teamByIdx(f.m.h), A: teamByIdx(f.m.a), mySide: 0 }); },
  go: a => { const [v, s] = a.split(':'); S.view = v; if (v === 'equipo') S.sub = s; if (v === 'liga') S.lsub = s; if (v === 'mercado') S.msub = s; if (v === 'club') S.csub = s; render(); window.scrollTo(0, 0); },
  sub: v => { S.sub = v; S.sel = null; render(); }, lsub: v => { S.lsub = v; render(); }, msub: v => { S.msub = v; render(); },
  md: v => { S.mdSel = Math.max(1, Math.min(D.total, +v)); render(); },
  claim, player: id => { S.modal = { type: 'player', id }; render(); }, seeteam: id => { S.modal = { type: 'team', id }; render(); },
  match: key => {
    const [ss, md, k] = key.split('-').map(Number), doc = D.all.find(d => d.season === ss && d.md === md); if (!doc) return;
    const m = doc.m[k], lo = liveOpts('jor', 's' + ss + '-m' + md, doc, k), live = lo.live; S.modal = null; render();
    const manage = live ? manageFor('jor', doc, k) : null;
    openViewer({ match: m, H: teamByIdx(m.h), A: teamByIdx(m.a), ...lo, speed: 4, manage, ctx: { kind: 'league', doc, k, logo: 'liga', label: 'Liga · Jornada ' + md, pens: m.hg === m.ag ? E.pensOf(doc, k) : null }, summary: endSummary('league', doc, { get pens() { const d = (D.all || []).find(x => x.season === doc.season && x.md === doc.md) || doc, mm = d.m[k]; return mm && mm.hg === mm.ag ? E.pensOf(d, k) : null; } }) });
  },
  friendly: () => { if (!frOk()) return toast('Los amistosos no están disponibles'); S.modal = { type: 'friendly' }; render(); },
  pack: a => { const [k, pay] = a.split(':'); openPack(k, pay); },
  espclaim: a => espClaim(a),
  rulopen: () => { S.modal = { type: 'ruleta', phase: 'idle' }; render(); },
  rulspin: (a, el) => { if (el.getAttribute('aria-disabled') === 'true') { const st = rulState(D.my); return toast(a === 'free' ? 'La tirada gratis vuelve mañana' : st.paid >= RUL_MAXPAID ? 'Ya no quedan tiradas extra hoy' : S.modal?.phase === 'spin' ? 'Espera a que pare' : 'No tienes tokens suficientes'); } rulSpin(a); },
  rulok: () => { S.modal = { type: 'ruleta', phase: 'idle' }; render(); },
  noticia: id => { S.modal = { type: 'noticia', id }; render(); },
  playfriendly: () => { if (!frOk()) return; const rival = +$('#f-rival').value, view = '2d', sp = $('#f-speed').value; const fr = E.simulateFriendly(S.cfg, D.teams, D.myIdx, rival, D.Sx, D.cur, Date.now() + ':' + Math.random()), ords = []; const m = fr.m; S.fr = { pre: fr.pre, m }; S.modal = null; render(); const manage = { side: 0, bench: fr.pre.side[0].bench, onOrder: o => { ords.push({ ...o, s: 0, t: Date.now() }); VW && VW.update(E.resultFromPre(fr.pre, ords)); toast((o.k === 'sub' ? 'Cambio hecho' : o.k === 'swap' ? 'Cambio de puesto hecho' : 'Táctica cambiada') + ' · entra en el min ' + o.m); } }; const fkey = 'fr' + Date.now(); manage.openPanel = info => openTacPanel(info, manage, fkey); openViewer({ match: m, H: teamByIdx(m.h), A: teamByIdx(m.a), live: null, view, mySide: 0, myOrders: () => ords, speed: sp === 'h' ? 4 : +sp, highlights: sp === 'h', summary: endSummary('friendly'), manage }); },
  close: () => { const m = S.modal; if (m && m.type === 'ruleta' && m.phase === 'spin') { S.rulRot = m.to % 360; toast('Te ha tocado: ' + RUL[m.win].n); } S.modal = null; S.rp = null; render(); },
  tuto: i => { S.modal = { type: 'tuto', i: +i }; render(); document.querySelector('.tuto-card .btn.y')?.focus(); },
  tutoend: to => { S.modal = null; if (D.my && !D.my.tuto) saveTeam(D.my.id, { tuto: 1 }); if (to === 'club') { S.view = 'club'; S.csub = 'club'; } render(); window.scrollTo(0, 0); },
  tgcopy: async () => { const w = WEB(); if (!w) return; try { await navigator.clipboard.writeText('/vincular ' + w.code); toast('Copiado: pégalo en el grupo de Telegram'); } catch (e) { toast('Escribe en el grupo: /vincular ' + w.code); } },
  webshare: async () => { const w = WEB(); if (!w) return; const txt = `Únete a mi liga "${S.cfg?.name || 'Liga de Amigos'}": entra en ${w.link} y pon el código ${w.code}`; try { if (navigator.share) { await navigator.share({ title: 'Liga de Amigos', text: txt, url: w.link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(txt); toast('Invitación copiada: pégala en WhatsApp'); } catch (e) { toast('Código: ' + w.code); } },
  webswitch: () => WEB()?.switch(), weblogout: () => WEB()?.logout(),
  tutoagain: () => { S.modal = { type: 'tuto', i: 0 }; render(); }, ovclose: (a, el, e) => { if (e.target === el) ACT.close(); },
  confirm: async () => { const fn = S.modal?.fn; S.modal = null; render(); if (fn) await fn(); },
  slot: a => { const [k, i] = a.split(':'); const s = { k, i: +i };
    if (S.sel && S.sel.k === s.k && S.sel.i === s.i) { S.sel = null; return render(); }
    if (S.sel && (selId(S.sel) || selId(s))) return swapSel(S.sel, s);
    S.sel = s; render(); },
  assign, unsel: () => { S.sel = null; render(); },
  clearslot: () => { const L = S.lin, s = S.sel; if (s.k === 'xi') L.xi[s.i] = null; else L.bench.splice(s.i, 1); S.sel = null; saveLin(); render(); },
  autoxi: () => { const a = E.autoXI(D.my.squad, S.lin.form, D.ctx(D.my)); S.lin.xi = a.xi; S.lin.bench = a.bench; S.sel = null; saveLin(); render(); },
  focus: f => { S.focus = f; render(); }, train: doTrain,
  buyfree: id => { const p = E.player(id), v = mval(id, D.Sx, 0); ask('Fichar a ' + p.name, `Cuesta ${money(v)} y cobrará ${moneyK(E.wage(v))} por jornada. Te quedarán ${money(D.fin(D.myIdx).cash - v)}.`, 'Fichar', () => buyFree(id)); },
  buyai: id => { const own = ownerOf(id), price = E.r1(mval(id, D.Sx, own.xp?.[id] || 0) * 1.35); ask('Comprar a ' + E.player(id).name, `${own.name} lo vende por ${money(price)}. Te quedarán ${money(D.fin(D.myIdx).cash - price)}.`, 'Comprar', () => buyAI(id)); },
  baulin: id => baulIn(id), baulsell: id => ask('Vender del baúl', `Vendes a ${E.player(id).name} por ${money(E.r1(E.pval(id, D.Sx, 0) * .8))} (80 % de su valor).`, 'Vender', () => baulSell(id)), baulswap: a => { const [pid, out] = a.split('|'); baulIn(pid, out); },
  gobaul: () => { S.modal = null; S.view = 'equipo'; S.sub = 'squad'; render(); window.scrollTo(0, 0); },
  quicksell: id => { const q = quickBuyer(id); if (!q) return toast('Ahora mismo ningún club de la IA puede pagarlo'); ask('Venta rápida: ' + E.player(id).name, `${q.buyer.name} te lo compra ahora por ${money(q.price)} (el 85 % de su valor).`, 'Vender', () => quickSell(id)); },
  release: id => { const v = E.r1(mval(id, D.Sx, D.my.xp?.[id] || 0) * relPct()); ask('Liberar a ' + E.player(id).name, `Se va al mercado de agentes libres y cobras ${money(v)}. Cualquiera podrá ficharlo.`, 'Liberar', () => release(id), true); },
  offer: id => { S.modal = { type: 'offer', id, val: mval(id, D.Sx, ownerOf(id).xp?.[id] || 0) }; render(); },
  sendoffer: sendOffer, offok: acceptOffer, offno: id => setOffer(id, 'no'), offcancel: id => write('ofertas/' + id, () => S.db.doc('ofertas/' + id).delete()),
  stadium: () => { const t = D.my, l = (t.stadium || 0) + 1, nx = E.STADIUM[l]; if (!nx) return; if (t.build && t.build.done > Date.now()) return toast('Ya tienes una obra en marcha.'); ask('Construir: ' + nx.n, `${nx.cap.toLocaleString('es-ES')} asientos por ${money(nx.cost)}. La obra dura ${nx.h} horas; mientras tanto juegas en tu estadio actual.`, 'Construir', () => saveTeam(t.id, { stadium: l, build: { k: 'stadium', lvl: l, done: Date.now() + nx.h * 3600000 }, ledger: ledgerAdd(t, -nx.cost, 'Obras: ' + nx.n) })); },
  scout: async prem => { const t = D.my, id = 'y-' + D.Sx + '-' + t.id + '-' + (t.scouts || 0) + '-' + E.facLvl(t, 'can') + (prem === 'p' ? '-p' : ''), p = E.player(id); const patch = { squad: [...t.squad, id], scouts: (t.scouts || 0) + 1, lastScout: today(), ledger: ledgerAdd(t, -SCOUT_COST, 'Ojeador: ' + p.name) }; if (prem === 'p') { if (!(await spendTok(3, 'Ojeador premium', patch))) return; } else await saveTeam(t.id, patch); S.modal = { type: 'player', id }; render(); },
  tacopt: () => frOk() ? tacOptStart() : toast('No disponible'),
  tacapply: a => { const [ment, press, est] = a.split('|'); saveTeam(D.my.id, { tac: { ...(D.my.tac || {}), ment, press, est } }).then(() => { S.modal = null; toast('Táctica puesta: ' + tacName({ ment, press, est })); render(); }); },
  appupd: () => appUpdate(S.newVer), reload: () => location.reload(), ledall: () => { S.ledAll = !S.ledAll; render(); }, golall: () => { S.gAll = !S.gAll; render(); }, libmore: () => { S.libN = (S.libN || 60) + 60; render(); },
  csub: v => { S.csub = v; render(); }, cupsel: v => { S.cupSel = v; render(); }, afil: v => { S.afil = v; render(); }, help: () => { S.modal = { type: 'help' }; render(); },
  bid: id => bid(id).catch(e => console.warn(e)),
  auction: pid => { S.modal = { type: 'auction', id: pid }; render(); },
  auctiongo: pid => { const m = +($('#auc-dur')?.value || 30); try { localStorage.setItem('auc-dur', m); } catch (e) {} auctionMine(pid, m); },
  c2match: a => openC2Match(a),
  cupmatch: a => { const [r, k] = a.split('-').map(Number), id = 's' + D.Sx + '-r' + r, doc = S.cup[id]; if (!doc) return; const m = doc.m[k]; openViewer({ match: m, H: teamByIdx(m.h), A: teamByIdx(m.a), ...liveOpts('cup', id, doc, k), speed: 4, manage: manageFor('cup', doc, k), summary: endSummary('cup', doc, { pens: doc.pens && doc.pens[k] }) }); },
  gcomp: k => { S.gComp = k; render(); },
  gby: k => { S.gBy = k; render(); },
  clmatch: a => { const [r, k] = a.split('-').map(Number), id = 's' + D.Sx + '-r' + r, doc = S.cl[id]; if (!doc) return; const m = doc.m[k]; openViewer({ match: m, H: teamByIdx(m.h), A: teamByIdx(m.a), ...liveOpts('cl', id, doc, k), speed: 4, manage: manageFor('cl', doc, k), summary: endSummary('cl', doc, { pens: r === 3 ? doc.pens && doc.pens[k] : null, final: r === 4 }) }); },
  muro: async () => { const el = $('#muro-txt'), txt = (el && el.value || '').trim().slice(0, 180); if (!txt || !D.my) return; const ref = S.db.collection('muro').doc(); await write('muro/' + ref.id, () => ref.set({ id: ref.id, by: S.me, team: D.my.id, txt, t: Date.now() })); el.value = ''; },
  sponsor: id => { const t = D.my, o = E.sponsorOffers(t, D.Sx, D.fans(D.myIdx)).find(x => x.id === id); ask('Firmar con ' + o.name, `${money(o.pm)} por partido${o.pw ? ' y ' + money(o.pw) + ' extra por cada victoria' : ''}, toda la temporada ${D.Sx}.`, 'Firmar', () => saveTeam(t.id, { spon: { ...o, s: D.Sx } })); },
  build: k => { const t = D.my, l = (t.fac || {})[k] || 0, F = E.FAC[k], cost = F.cost[l]; ask(F.n + ' nivel ' + (l + 1), `Cuesta ${money(cost)} y tarda ${12 * (l + 1)} horas. ${F.d}`, 'Construir', () => saveTeam(t.id, { fac: { ...(t.fac || {}), [k]: l + 1 }, build: { k, lvl: l + 1, done: Date.now() + (l + 1) * 43200000 }, ledger: ledgerAdd(t, -cost, 'Obras: ' + F.n + ' ' + (l + 1)) })); },
  finishbuild: () => { const t = D.my, b = t.build; if (!b) return; const n = Math.ceil((b.done - Date.now()) / 43200000) * 2; spendTok(n, 'Terminar obras', { build: { ...b, done: Date.now() - 1 } }); },
  daily: () => { const t = D.my, d = t.daily || {}; if (d.d === today()) return; const streak = d.d === yesterday() ? (d.streak || 0) + 1 : 1, n = dailyTok(streak), big = streak % 7 === 0, pk = t.packs || {}; saveTeam(t.id, { daily: { d: today(), streak }, tok: tokAdd(t, n, 'Premio diario'), ...(big ? { packs: { ...pk, vale: { ...(pk.vale || {}), oro: ((pk.vale || {}).oro || 0) + 1 } } } : {}) }).then(() => toast('+' + n + ' tokens' + (big ? ' y un Sobre Oro gratis' : ''))); },
  boost: id => (D.my.items?.forma > 0 ? saveTeam(D.my.id, { boost: { ...(D.my.boost || {}), [id]: D.Sx + ':' + D.nextMd }, items: { ...D.my.items, forma: D.my.items.forma - 1 } }) : spendTok(2, 'Forma: ' + E.player(id).name, { boost: { ...(D.my.boost || {}), [id]: D.Sx + ':' + D.nextMd } })).then(x => x !== null && toast(E.player(id).name + ' llegará al 100% al próximo partido')),
  botiq: () => { const t = D.my; if (t.botiq === today()) return; const it = { ...(t.items || {}) }; it.forma = Math.min(KIT_MAX.forma, (it.forma || 0) + KIT_DAY.forma); it.cura = Math.min(KIT_MAX.cura, (it.cura || 0) + KIT_DAY.cura); saveTeam(t.id, { botiq: today(), items: it }).then(() => toast('🎁 +' + KIT_DAY.forma + ' ⚡ y +' + KIT_DAY.cura + ' ✚')); },
  preset: i => { const p = (D.my.presets || [])[+i]; if (!p) return; if (p.form !== S.lin.form) changeForm(p.form); saveTeam(D.my.id, { tac: { ...(D.my.tac || {}), ...p.tac } }).then(() => { toast('Táctica ' + PRESET_N[+i] + ' puesta'); render(); }); },
  presetsave: i => { const L = S.lin, tac = D.my.tac || { ment: 'equ', press: 'med', est: 'mix' }, ps = [...(D.my.presets || [])]; while (ps.length < +i) ps.push(null); ps[+i] = { form: L.form, tac: { ment: tac.ment, press: tac.press, est: tac.est } }; saveTeam(D.my.id, { presets: ps }).then(() => { toast('💾 Guardada como táctica ' + PRESET_N[+i]); render(); }); },
  boostall: () => { const t = D.my, ctx = D.ctx(t), lin = E.resolveLineup(t, ctx), key = D.Sx + ':' + D.nextMd, it = { ...(t.items || {}) }, b = { ...(t.boost || {}) };
    const ids = lin.xi.filter(id => id && cond(id) < 80 && b[id] !== key).sort((x, y) => cond(x) - cond(y)).slice(0, it.forma || 0); if (!ids.length) return;
    ids.forEach(id => { b[id] = key; }); it.forma -= ids.length; saveTeam(t.id, { boost: b, items: it }).then(() => toast('⚡ ' + ids.length + ' jugadores al 100 %')); },
  heal: id => (D.my.items?.cura > 0 ? saveTeam(D.my.id, { heal: { ...(D.my.heal || {}), [id]: D.Sx + ':' + D.nextMd }, items: { ...D.my.items, cura: D.my.items.cura - 1 } }) : spendTok(4, 'Curación: ' + E.player(id).name, { heal: { ...(D.my.heal || {}), [id]: D.Sx + ':' + D.nextMd } })).then(x => x !== null && toast(E.player(id).name + ' estará disponible')),
  train2: () => { if (D.my.lastTrain2 === today()) return; if (D.my.items?.entreno > 0) return saveTeam(D.my.id, { lastTrain2: today(), lastTrain: '', items: { ...D.my.items, entreno: D.my.items.entreno - 1 } }); spendTok(2, 'Entrenamiento extra', { lastTrain2: today(), lastTrain: '' }); },
  color: i => { S.pickColor = +i; document.querySelectorAll('.colors button').forEach((b, k) => b.setAttribute('aria-pressed', k === +i)); },
  saveclub: async () => { const t = D.my, name = $('#c-name').value.trim().slice(0, 24) || t.name, short = ($('#c-short').value.trim().slice(0, 3) || t.short).toUpperCase(); const colors = S.pickColor != null ? COLORS[S.pickColor] : t.colors, ci = S.pickCrest !== undefined ? (S.pickCrest || null) : (t.crestImg || null); if (ci && D.teams.some(x => x.id !== t.id && x.crestImg === ci)) return toast('Ese escudo ya lo tiene otro equipo'); await saveTeam(t.id, { name, short, colors, crestImg: ci }); S.pickCrest = undefined; toast('Club guardado'); },
  crestpick: c => { S.pickCrest = c || ''; document.querySelectorAll('.crests button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.arg || '') === (c || ''))); },
  leave: () => ask('Dejar el equipo', 'La IA pasará a llevarlo. Podrás coger otro equipo libre.', 'Dejar', () => saveTeam(D.my.id, { owner: null, lineup: null }), true),
  ctrl: id => { if (!S.owner) return; S.modal = { type: 'ctrl', id }; render(); loadMembers(true); },
  ctrlset: a => {
    if (!S.owner) return; const [id, uid] = a.split(':'), t = S.teams[id], cur = t.owner || '', old = uid && D.teams.find(x => x.owner === uid && x.id !== id), nm = uid === S.me ? 'Tú' : (S.mem || []).find(m => m.id === uid)?.name || mgrName(uid);
    const tx = [uid ? `${uid === S.me ? 'Pasas a llevar' : nm + ' pasa a llevar'} ${t.name}, con su plantilla, su dinero y su puesto en la tabla.` : `La IA pasa a llevar ${t.name}: alineación, táctica y fichajes.`, cur ? `${ctrlName(t)} ${cur === S.me ? 'dejas' : 'deja'} de llevarlo.` : '', old ? `${old.name}, el equipo que ${uid === S.me ? 'llevas' : 'lleva'} ahora, pasa a la IA.` : '', 'Puedes volver a cambiarlo cuando quieras; la alineación guardada se pierde.'].filter(Boolean).join(' ');
    ask(uid ? 'Dar el equipo' : 'Pasar a la IA', tx, uid ? 'Dar el equipo' : 'Pasar a la IA', () => ctrlGo(id, uid, cur), !!cur);
  },
  force: mode => ask('Jugar la jornada ' + D.nextMd + ' ya', 'Afecta a todos: se juega ahora en vez de a su hora (' + fmtKick(kickAt(D.nextMd)) + ') y no se puede deshacer.', 'Jugar ya', () => ACT.forcego(mode), true),
  forcego: mode => { const md = D.nextMd, at = mode === 'now' ? Date.now() - LIVE - 1000 : Date.now(); write('liga/config', () => S.db.doc('liga/config').update({ forcedAt: { ...(S.cfg.forcedAt || {}), [md]: at } })).then(() => setTimeout(tick, 300)); },
  newseason: () => ask('Nueva temporada', `Empieza la temporada ${D.Sx + 1} mañana a las ${S.cfg.hour}.`, 'Empezar', async () => { const d = new Date(Date.now() + DAY), ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); const fk = new Date(ds + 'T' + S.cfg.hour).getTime(); await write('liga/config', () => S.db.doc('liga/config').update({ season: D.Sx + 1, firstKick: fk, forcedAt: {} })); S.mdSel = null; toast('¡Arranca la temporada ' + (D.Sx + 1) + '!'); }),
  askwipe: () => ask('Borrar la liga', 'Se borran equipos, resultados y ofertas de todos. No se puede deshacer.', 'Borrar todo', async () => { const w = prompt('Para borrarla, escribe el nombre de la liga: ' + S.cfg.name); if ((w || '').trim().toLowerCase() !== String(S.cfg.name).trim().toLowerCase()) return toast('No se ha borrado nada'); await wipe(); await S.db.doc('liga/config').delete(); S.cfg = null; S.lin = null; D = null; render(); }, true)
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const fn = ACT[b.dataset.act]; if (fn) { if (b.dataset.act !== 'ovclose') e.stopPropagation(); fn(b.dataset.arg, b, e); } });
document.addEventListener('submit', e => { if (e.target.id === 'newleague') createLeague(e); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (LIBRE) libreClose(); else if (DU) { const t = document.querySelector('.tacov'); if (t) t.remove(); else closeDuelo(); } else if (VW) closeViewer(); else if (S.modal) ACT.close(); });
document.addEventListener('change', e => {
  const k = e.target.dataset.chg; if (!k) return; const v = e.target.value;
  if (k === 'form') return changeForm(v);
  if (k.startsWith('t-')) { const tac = { ...(D.my.tac || { ment: 'equ', press: 'med', est: 'mix' }), [k.slice(2)]: v }; saveTeam(D.my.id, { tac }); return; }
  if (k === 'price') { clearTimeout(ACT.pt); ACT.pt = setTimeout(() => saveTeam(D.my.id, { price: +v }), 300); return; }
  if (k === 'trot') { saveTeam(D.my.id, { rot: e.target.checked }); return; }
  if (k === 'tauto') { saveTeam(D.my.id, { tac: { ...(D.my.tac || {}), auto: e.target.checked } }); return; }
  if (k === 'duehora') return duCambiaHora(v);
  if (k === 'fpos') S.fpos = v; if (k === 'sort') S.sort = v; if (k === 'mteam') S.otherTeam = v;
  render();
});
document.addEventListener('input', e => { if (e.target.id === 'c-price') { const b = e.target.nextElementSibling; if (b) b.textContent = e.target.value + ' €'; } if (e.target.dataset.inp === 'q') { S.q = e.target.value; clearTimeout(ACT.qt); ACT.qt = setTimeout(render, 200); } });

/* ---------- datos en vivo ---------- */
let rerenderT = null;
// si el servidor deja de mandar datos (permisos, cuota, red) se avisa arriba en vez de quedarse con datos viejos sin decir nada
const dataErr = e => { console.warn(e); const c = e?.code || 'error'; if (S.snapErr === c) return; S.snapErr = c; render(); };
function changed() { clearTimeout(rerenderT); rerenderT = setTimeout(() => { derive(); maybeTuto(); loadNames(); render(); refreshViewer(); tick(); }, 60); }
function refreshViewer() {
  if (!VW || !VW.key || !D) return; const { col, id, k } = VW.key;
  const doc = col === 'jor' ? D.all.find(d => 's' + d.season + '-m' + d.md === id) : col === 'cup' ? S.cup[id] : S.cl[id]; if (!doc || !doc.m[k]) return;
  const m = doc.m[k], sig = m.ev.length + ':' + m.hg + m.ag + ':' + (m.part ?? 'f') + ':' + E.hash(JSON.stringify(m.ev));
  if (sig !== VW.sig) { VW.sig = sig; VW.update(m); VW.curM = m; if (PALCO && PALCO.ready) try { PALCO.el.querySelector('iframe').contentWindow.postMessage({ type: 'palco-update', m }, location.origin); } catch (e) { } }
}
async function loadNames() {
  if (!S.user || !D) return;
  const ids = D.teams.map(t => t.owner).filter(id => id && !(id in S.names)); if (!ids.length) return;
  ids.forEach(id => S.names[id] = S.names[id] || '');
  try { const ps = await S.user.profiles(ids); ids.forEach(id => S.names[id] = ps?.[id]?.name || ''); render(); } catch (e) {}
}
function liveSig() {
  if (!D) return '';
  const now = Date.now();
  const st = [...D.cur, ...Object.values(S.cupRaw), ...Object.values(S.clRaw)].map(d => now < d.at ? 0 : now < d.at + LIVE ? 1 : 2).join('');
  const mins = D.live.map(liveMinute).join(',') + (S.rp ? 'r' + Math.floor((now - S.rp.t0) / 400) : '');
  const due = !D.done && D.nextMd <= D.total && kickAt(D.nextMd) <= now ? 'd' : '';
  const fin = needFin(now) ? 'f' : ''; // en cuanto se puede cerrar un partido, se cierra (sin esperar al repaso de 20 s)
  const du = duList().filter(d => now - (d.fin || d.t) < 3 * DAY).map(d => { const e = duEst(d, now); return e + (e === 'vivo' && now < d.ini ? '-' : ''); }).join();
  const dm = duVivos(true).map(d => { const x = duEst(d, now) === 'vivo' && duDoc(d.id); return x ? liveMinute(x) : ''; }).join();
  return [st + du, mins + '|' + dm, due + fin];
}
setInterval(() => {
  document.querySelectorAll('[data-cd]').forEach(el => el.textContent = cdText(+el.dataset.cd));
  document.querySelectorAll('[data-cs]').forEach(el => { const t = duSeg(+el.dataset.cs); if (el.textContent !== t) el.textContent = t; });
  try { duSync(); duPop(); } catch (e) { console.warn('duelo', e); }
  try { pkCheck(); } catch (e) { console.warn('pk', e); }
  const [st, mins, due] = liveSig();
  if (st + due !== S.sig) { S.sig = st + due; derive(); render(); tick(); return; }
  if (mins !== S.sigM) { S.sigM = mins; if (DU) return; if (S.view === 'inicio' || S.view === 'due' || S.modal?.type === 'match' || (S.view === 'liga' && S.lsub === 'jornadas')) render(); }
}, 1000);
setInterval(tick, 20000);

(async function boot() {
  render();
  if (window.claudeReady) await window.claudeReady;
  const use = window.claude?.use;
  if (!use) { S.loadErr = 'No se ha podido iniciar el juego. Vuelve a abrir la página e inicia sesión.'; return render(); }
  const [db, user] = await Promise.all([use('db'), use('user')]);
  if (!db) { S.loadErr = 'No hay acceso a los datos de la liga. Inicia sesión otra vez o pide el código al creador.'; return render(); }
  S.db = db; S.user = user;
  if (user) { try { S.me = await user.id(); S.owner = !!(await user.isOwner()); const cw = await user.can('data.write'); S.canWrite = cw !== false; } catch (e) {} }
  const lt = setTimeout(() => { if (!S.cfgOk) { S.loadErr = 'La liga tarda en cargar. Revisa tu conexión y vuelve a abrir la página.'; render(); } }, 10000);
  db.doc('liga/config').onSnapshot(s => { clearTimeout(lt); S.loadErr = ''; S.cfgOk = true; S.cfg = s.exists ? s.data() : null; changed(); }, e => { clearTimeout(lt); S.loadErr = 'Error al cargar la liga (' + e.code + ').'; render(); });
  db.collection('equipos').onSnapshot(q => { S.teams = {}; q.docs.forEach(d => { if (d.exists) S.teams[d.id] = d.data(); }); if (!S.linDirty) S.lin = null; changed(); }, dataErr);
  db.collection('jornadas').onSnapshot(q => { const j = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.m) j[d.id] = x; }); S.jor = j; changed(); }, dataErr);
  db.collection('ordenes').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.list) o[d.id] = x; }); S.orders = o; changed(); }, dataErr);
  db.collection('subastas').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.pid) o[d.id] = x; }); S.auctions = o; changed(); }, dataErr);
  db.collection('noticias').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.t) o[d.id] = x; }); S.noticias = o; changed(); }, dataErr);
  db.collection('muro').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.txt) o[d.id] = x; }); S.muro = o; changed(); }, dataErr);
  db.collection('champions').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.m) o[d.id] = x; }); S.clRaw = o; changed(); }, dataErr);
  // interruptor de funciones nuevas: ligas/<código>/ajustes/flags → { palco: false } lo apaga al momento
  try { db.doc('ajustes/flags').onSnapshot(x => { S.flags = (x && x.exists && x.data && x.data()) || {}; }, e => console.warn(e)); } catch (e) { console.warn(e); }
  db.collection('sorteos').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && (x.groups || x.first)) o[d.id] = x; }); S.sorteos = o; if (D) { D._cls = D._clst = null; c2Reset(); } changed(); }, dataErr);
  db.collection('copa').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.m) o[d.id] = x; }); S.cupRaw = o; changed(); }, dataErr);
  db.collection('duelos').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.t && x.ap) o[d.id] = { ...x, id: d.id }; }); duLlega(o); changed(); }, e => console.warn('duelos', e)); // si fallan, el resto del juego sigue
  db.collection('vivo').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.sl) o[d.id] = x; }); S.vivo = o; changed(); }, dataErr);
  db.collection('presencia').onSnapshot(q => { const o = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.t) o[d.id] = x; }); S.pres = o; }, e => console.warn(e));
  db.collection('ofertas').onSnapshot(q => { S.offers = {}; q.docs.forEach(d => { const x = d.data(); if (x && x.pid) S.offers[d.id] = x; }); changed(); }, dataErr);
})();
}
