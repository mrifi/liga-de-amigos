// Bot de Telegram de Liga de Amigos: avisa antes de los partidos y publica resultados, clasificación, ofertas y el muro.
// Lee la liga como un miembro más (cuenta propia de Firebase) y solo escribe su ficha de miembro.
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';
import { initializeApp } from 'firebase/app';
import { createNews, render as renderNews, setKey as setAIKey, testKey } from './news/news.mjs';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, getDocs, collection, onSnapshot, runTransaction } from 'firebase/firestore';
import { makeCierre } from './cierre.mjs';

const TOKEN = process.env.BOT_TOKEN, SITE = process.env.SITE_URL || 'https://169-58-150-135.sslip.io';
const STATE_F = process.env.STATE_F || '/data/state.json', TZ = 'Europe/Madrid';
if (!TOKEN) { console.error('Falta BOT_TOKEN'); process.exit(1); }

/* ---------- motor del juego (mismo código que la web) ---------- */
const ctx = { console, Math, Date, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync('./game/' + f, 'utf8'), ctx, { filename: f });
const E = ctx.ENG, DAY = E.DAY, LIVE = E.LIVE_MS;
const CIERRE = makeCierre(E);
const cfgSrc = fs.readFileSync('./game/firebase-config.js', 'utf8').replace('export const FIREBASE_CONFIG =', 'FC =');
const fcCtx = {}; vm.createContext(fcCtx); vm.runInContext(cfgSrc, fcCtx);

/* ---------- estado persistente ---------- */
let ST = { leagues: {}, sent: {}, offset: 0 };
try { ST = { ...ST, ...JSON.parse(fs.readFileSync(STATE_F, 'utf8')) }; } catch (e) {}
const save = () => { try { fs.writeFileSync(STATE_F, JSON.stringify(ST)); } catch (e) { console.warn('save', e.message); } };
const once = (k, fn) => { if (ST.sent[k]) return; ST.sent[k] = Date.now(); save(); fn(); };
// limpieza: avisos de hace más de 40 días
for (const [k, t] of Object.entries(ST.sent)) if (Date.now() - t > 40 * DAY) delete ST.sent[k];

/* ---------- Telegram ---------- */
const tg = async (method, body) => {
  try {
    const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body, (k, v) => k === '__retry' || k === '__net' ? undefined : v) });
    const j = await r.json();
    if (!j.ok && j.parameters?.retry_after && !body.__retry) { await sleep((j.parameters.retry_after + 1) * 1000); return tg(method, { ...body, __retry: 1 }); }
    if (!j.ok) console.warn('tg', method, j.description); return j;
  } catch (e) {
    console.warn('tg', method, e.message);
    // fallo de red (no llegó a Telegram): reintentar 2 veces (5 s y 20 s); getUpdates ya reintenta en su bucle
    const n = body.__net || 0; if (method !== 'getUpdates' && n < 2) { await sleep(n ? 20000 : 5000); return tg(method, { ...body, __net: n + 1 }); }
    return {};
  }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
async function sendPhoto(chat, buf, caption) {
  try {
    const fd = new FormData(); fd.append('chat_id', String(chat)); fd.append('photo', new Blob([buf], { type: 'image/jpeg' }), 'noticia.jpg');
    if (caption) { fd.append('caption', caption); fd.append('parse_mode', 'HTML'); }
    let r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: 'POST', body: fd }), j = await r.json();
    if (!j.ok && j.parameters?.retry_after) { await new Promise(z => setTimeout(z, (j.parameters.retry_after + 1) * 1000)); r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: 'POST', body: fd }); j = await r.json(); }
    if (!j.ok) console.warn('sendPhoto', j.description); return j;
  } catch (e) { console.warn('sendPhoto', e.message); return {}; }
}
const NEWS_DIR = process.env.NEWS_DIR || '/news-out';
const codeOfChat = chat => Object.keys(ST.leagues).find(k => ST.leagues[k].chat === chat);
async function storeNews(code, n, buf, text) {
  if (!code) return;
  try {
    const id = Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
    let img = null;
    if (buf) { fs.mkdirSync(NEWS_DIR, { recursive: true }); fs.writeFileSync(path.join(NEWS_DIR, id + '.jpg'), buf); img = '/noticias/' + id + '.jpg'; }
    const data = { t: Date.now(), kind: n.kind, caption: n.caption || '', img, text: text || null };
    await setDoc(doc(db, 'ligas/' + code + '/noticias/' + id), Object.fromEntries(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)])));
  } catch (e) { console.warn('storeNews', e.message); }
}
async function publishNews(chat, n) { const buf = await renderNews(n.kind, n.data); await sendPhoto(chat, buf, esc(n.caption)); storeNews(codeOfChat(chat), n, buf); }
const nq = {}; // cola de noticias por chat: una imagen cada ~50 s como mínimo
function queueNews(chat, maker, delay = 0) {
  const prev = nq[chat] || Promise.resolve();
  nq[chat] = prev.then(async () => {
    if (delay) await new Promise(z => setTimeout(z, delay));
    try { const n = await maker(); if (!n) return; await publishNews(chat, n); }
    catch (e) { console.warn('noticia', e.message); }
    await new Promise(z => setTimeout(z, 50000));
  });
}
const send = (chat, html) => tg('sendMessage', { chat_id: chat, text: html, parse_mode: 'HTML', disable_web_page_preview: true });
const hhmm = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dayName = t => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short', timeZone: TZ });

/* ---------- Firebase: el bot entra con su propia cuenta ---------- */
const app = initializeApp(fcCtx.FC), auth = getAuth(app), db = getFirestore(app);
async function login() {
  if (!ST.cred) { ST.cred = { email: `bot-${crypto.randomBytes(5).toString('hex')}@example.com`, pass: crypto.randomBytes(18).toString('base64url') }; save(); }
  for (let i = 0; ; i++) {
    try { await signInWithEmailAndPassword(auth, ST.cred.email, ST.cred.pass); break; }
    catch (e) {
      if (/invalid-credential|user-not-found|invalid-login/.test(e.code || '')) { try { await createUserWithEmailAndPassword(auth, ST.cred.email, ST.cred.pass); break; } catch (e2) { console.warn('alta', e2.code); } }
      else console.warn('login', e.code || e.message);
      await new Promise(r => setTimeout(r, Math.min(60000, 5000 * (i + 1))));
    }
  }
  console.log('Firebase OK como', auth.currentUser.uid);
}
const dec = d => { if (!d) return d; const o = {}; for (const k in d) { const v = d[k]; if (typeof v === 'string') { try { o[k] = JSON.parse(v); } catch (e) { o[k] = v; } } else o[k] = v; } return o; };

/* ---------- una liga vigilada ---------- */
const L = {}; // code -> { cfg, teams, jor, cup, cl, chat, unsub[] , ready }
function watch(code) {
  if (L[code]) return;
  const lg = L[code] = { code, cfg: null, teams: {}, jor: {}, cup: {}, cl: {}, mem: {}, sorteos: {}, auc: {}, aucPrev: {}, unsub: [], boot: Date.now() };
  const P = 'ligas/' + code + '/';
  const col = (name, fn) => lg.unsub.push(onSnapshot(collection(db, P + name), q => fn(q), e => console.warn(code, name, e.code)));
  lg.unsub.push(onSnapshot(doc(db, P + 'liga/config'), s => { lg.cfg = s.exists() ? dec(s.data()) : null; }, e => console.warn(code, 'cfg', e.code)));
  col('equipos', q => { q.docs.forEach(d => { lg.teams[d.id] = dec(d.data()); }); ledgerNews(lg); });
  col('sorteos', q => q.docs.forEach(d => { lg.sorteos[d.id] = dec(d.data()); }));
  col('subastas', q => { q.docs.forEach(d => { lg.auc[d.id] = dec(d.data()); }); q.docChanges().forEach(ch => aucNews(lg, ch.type, ch.doc.id, dec(ch.doc.data()))); });
  col('sobres', q => q.docChanges().forEach(ch => { if (ch.type === 'added') packNews(lg, ch.doc.id, dec(ch.doc.data())); }));
  col('ruleta', q => q.docChanges().forEach(ch => { if (ch.type === 'added') rulNews(lg, ch.doc.id, dec(ch.doc.data())); }));
  let memInit = false;
  col('miembros', q => { q.docs.forEach(d => { lg.mem[d.id] = d.data(); });
    if (memInit) q.docChanges().forEach(ch => { if (ch.type !== 'added') return; const m = dec(ch.doc.data()) || {}, n = String(m.name || 'Un nuevo míster').split(/[\s@]/)[0]; once(code + ':newmem:' + ch.doc.id, () => send(chatOf(code), `🆕 <b>${esc(n)}</b> se acaba de unir a la liga. ¡Bienvenido, míster! Elige un equipo libre y a competir.\n📘 Guía rápida: /tutorial`)); });
    memInit = true; });
  // anuncios: texto (HTML de Telegram) y hasta 10 fotos por URL pública → álbum con el texto en la primera foto
  col('anuncios', q => q.docChanges().forEach(ch => {
    if (ch.type !== 'added') return; const p = dec(ch.doc.data()); if (!p || !p.t || p.t < lg.boot - 60000 || !p.txt) return;
    if (p.tutorial) return once(code + ':ann:' + ch.doc.id, () => sendTutorial(lg, chatOf(code), { pin: true }));
    if (p.resumen) return once(code + ':ann:' + ch.doc.id, async () => {
      const im = Array.isArray(p.imgs) ? p.imgs.filter(u => /^https:\/\//.test(String(u))).slice(0, 10) : [], txt = String(p.txt).slice(0, im.length ? 1000 : 4000);
      if (im.length) { const r = await tg('sendMediaGroup', { chat_id: chatOf(code), media: im.map((u, i) => ({ type: 'photo', media: u, ...(i === 0 ? { caption: txt, parse_mode: 'HTML' } : {}) })) }); if (!r || !r.ok) await send(chatOf(code), txt); await sleep(3000); return sendResumen(lg, chatOf(code), null); }
      return sendResumen(lg, chatOf(code), txt);
    });
    const imgs = Array.isArray(p.imgs) ? p.imgs.filter(u => /^https:\/\//.test(String(u))).slice(0, 10) : [];
    once(code + ':ann:' + ch.doc.id, async () => {
      if (!imgs.length) return send(chatOf(code), String(p.txt).slice(0, 4000));
      const cap = String(p.txt).slice(0, 1000);
      const r = await tg('sendMediaGroup', { chat_id: chatOf(code), media: imgs.map((u, i) => ({ type: 'photo', media: u, ...(i === 0 ? { caption: cap, parse_mode: 'HTML' } : {}) })) });
      if (!r || !r.ok) send(chatOf(code), cap);
    });
  }));
  // encuestas: un doc nuevo en encuestas/ se publica como encuesta de Telegram (pregunta + 2-10 opciones)
  col('encuestas', q => q.docChanges().forEach(ch => {
    if (ch.type !== 'added') return; const p = dec(ch.doc.data()); if (!p || !p.t || p.t < lg.boot - 60000 || !p.q || !Array.isArray(p.ops)) return;
    const ops = p.ops.map(o => String(o).slice(0, 100)).filter(Boolean).slice(0, 10); if (ops.length < 2) return;
    once(code + ':poll:' + ch.doc.id, () => tg('sendPoll', { chat_id: chatOf(code), question: String(p.q).slice(0, 300), options: ops.map(text => ({ text })), is_anonymous: p.anon === true, allows_multiple_answers: false }));
  }));
  // encuestas desde el repo (bot/encuestas.json): se mandan una sola vez al arrancar (el estado vive en /data)
  try {
    const list = JSON.parse(fs.readFileSync('./encuestas.json', 'utf8'));
    for (const e of list) {
      if (!e || !e.id || (e.code && e.code !== code) || !chatOf(code)) continue;
      // álbum de imágenes con texto (sin encuesta)
      if (Array.isArray(e.imgs) && e.imgs.length && !e.q) {
        const im = e.imgs.filter(u => /^https:\/\//.test(String(u))).slice(0, 10), cap = String(e.txt || '').slice(0, 1000);
        once(code + ':pollfile:' + e.id, async () => { const r = await tg('sendMediaGroup', { chat_id: chatOf(code), media: im.map((u, i) => ({ type: 'photo', media: u, ...(i === 0 && cap ? { caption: cap, parse_mode: 'HTML' } : {}) })) }); if ((!r || !r.ok) && cap) await send(chatOf(code), cap); });
        continue;
      }
      if (!e.q || !Array.isArray(e.ops) || e.ops.length < 2) continue;
      once(code + ':pollfile:' + e.id, async () => {
        if (e.intro) { await send(chatOf(code), String(e.intro).slice(0, 4000)); await sleep(2000); }
        await tg('sendPoll', { chat_id: chatOf(code), question: String(e.q).slice(0, 300), options: e.ops.slice(0, 10).map(o => ({ text: String(o).slice(0, 100) })), is_anonymous: e.anon === true, allows_multiple_answers: false });
      });
    }
  } catch (err) { if (err.code !== 'ENOENT') console.warn('encuestas.json', err.message); }
  // duelos entre amigos: reto, respuesta y resultado (las fichas son las de dev/liga/app.js → «Duelos»)
  lg.due = {};
  col('duelos', q => q.docChanges().forEach(ch => { if (ch.type === 'removed') { delete lg.due[ch.doc.id]; return; } const d = dec(ch.doc.data()); if (!d || !d.t || !d.ap) return; lg.due[ch.doc.id] = d; dueloNews(lg, ch.doc.id, d); }));
  const store = (k, name) => col(name, q => {
    q.docs.forEach(d => { lg[k][d.id] = dec(d.data()); });
    q.docChanges().forEach(ch => { const d = lg[k][ch.doc.id]; if (d && d.fin) onFinal(lg, k, ch.doc.id, d); });
  });
  store('jor', 'jornadas'); store('cup', 'copa'); store('cl', 'champions');
  col('muro', q => q.docChanges().forEach(ch => {
    if (ch.type !== 'added') return; const p = dec(ch.doc.data()); if (!p || !p.t || p.t < lg.boot - 60000) return;
    once(code + ':muro:' + ch.doc.id, () => send(chatOf(code), `💬 <b>${esc(teamName(lg, p.team) || 'Míster')}</b>: ${esc(String(p.txt || '').slice(0, 300))}`));
  }));
  col('ofertas', q => q.docChanges().forEach(ch => {
    if (ch.type === 'modified') {
      const o = dec(ch.doc.data()); if (!o || o.status !== 'no' || o.ai) return;
      const fi = lg.teams[o.from]?.idx, ti = lg.teams[o.to]?.idx; if (fi == null || ti == null || !isHuman(lg, fi) || !isHuman(lg, ti)) return;
      return once(code + ':ofno:' + ch.doc.id, () => { send(chatOf(code), fill(pick(T.REJECT), { t: who(lg, ti), f: who(lg, fi), p: esc(E.player(o.pid).name), x: fmtM(o.price) })); if (Math.random() < .6) queueNews(chatOf(code), () => NEWS.ultimaHora(lg, { facts: { tipo: 'oferta rechazada', rechaza: who2(lg, ti), ofertante: who2(lg, fi), jugador: E.player(o.pid).name, cifra: fmtM(o.price) }, fb: { titular: `${idxName(lg, ti)} rechaza ${fmtM(o.price)} por ${E.player(o.pid).name}`, sub: `«No está en venta», responde el club. ${idxName(lg, fi)} no se rinde.`, ticker: 'Tensión máxima en el mercado de la Liga de Amigos' } })); });
    }
    if (ch.type !== 'added') return; const o = dec(ch.doc.data()); if (!o || o.status !== 'pend' || !o.t || o.t < lg.boot - 60000) return;
    const to = lg.teams[o.to]; if (!to || !to.owner) return;
    const from = lg.teams[o.from], pl = E.player(o.pid);
    if (!o.ai && from && from.owner && Math.random() < .7) once(code + ':ofimg:' + ch.doc.id, () => queueNews(chatOf(code), () => NEWS.bombazo(lg, { tipo: 'oferta', from: from.idx, to: to.idx, pid: o.pid, price: o.price }), 3000));
    once(code + ':of:' + ch.doc.id, () => send(chatOf(code), `💰 <b>${esc(from?.name || 'Un club')}</b>${o.ai ? ' (IA)' : ''} ofrece <b>${fmtM(o.price)}</b> por ${esc(pl.name)} del <b>${esc(to.name)}</b>. ${o.exp ? 'Caduca a las ' + hhmm(o.exp) + '.' : ''}`));
  }));
}
const chatOf = code => ST.leagues[code]?.chat;
const tksN = n => n + (n === 1 ? ' token' : ' tokens'), DUE_ESPERA = 60 * 60000;
// foto (o álbum) con texto; si algo falla al dibujar o al enviar, sale el texto solo. En fila por grupo, para que el resultado no llegue antes que el reto
const dueFila = {};
function dueloMsg(chat, txt, fotos) {
  dueFila[chat] = (dueFila[chat] || Promise.resolve()).then(async () => {
    if (fotos) try {
      const bufs = []; for (const [k, d] of fotos()) bufs.push(await renderNews(k, d)); let r;
      if (bufs.length === 1) r = await sendPhoto(chat, bufs[0], txt);
      else { const fd = new FormData(); fd.append('chat_id', String(chat)); fd.append('media', JSON.stringify(bufs.map((_, i) => ({ type: 'photo', media: 'attach://f' + i, ...(i ? {} : { caption: txt, parse_mode: 'HTML' }) })))); bufs.forEach((b, i) => fd.append('f' + i, new Blob([b], { type: 'image/jpeg' }), `duelo${i}.jpg`)); r = await (await fetch(`https://api.telegram.org/bot${TOKEN}/sendMediaGroup`, { method: 'POST', body: fd })).json(); }
      if (r && r.ok) return; console.warn('duelo foto', r && r.description);
    } catch (e) { console.warn('duelo foto', e.message); }
    await send(chat, txt);
  }).catch(e => console.warn('duelo', e.message));
}
// la misma cuenta que «Quién manda en el ring» (duTabla en dev/liga/app.js)
function dueloTabla(lg) {
  const f = Object.values(lg.due || {}).filter(d => d.st === 'ok' && d.res).sort((a, b) => a.fin - b.fin);
  return humansIdx(lg).map(i => { const r = { i, t: teamsArr(lg)[i], v: 0, e: 0, d: 0, net: 0, rac: 0 };
    for (const d of f) { if (d.de !== i && d.a !== i) continue; const k = d.de === i ? 0 : 1, x = Math.sign(d.res[k] - d.res[1 - k]); r.net += x * d.ap; if (x > 0) { r.v++; r.rac = Math.max(0, r.rac) + 1; } else if (x < 0) { r.d++; r.rac = Math.min(0, r.rac) - 1; } else { r.e++; r.rac = 0; } }
    return r; }).sort((a, b) => b.v - a.v || a.d - b.d || b.net - a.net || a.i - b.i);
}
function dueloNews(lg, id, d) {
  const now = Date.now(), chat = chatOf(lg.code), k = lg.code + ':due:' + id + ':', A = who(lg, d.de), B = who(lg, d.a), tA = () => teamsArr(lg)[d.de], tB = () => teamsArr(lg)[d.a], rec = t => t && t > lg.boot - 60000 && now - t < 30 * 60000;
  const cuando = t => { const h = madrid(now)[0], e = madrid(t)[0]; return (h === e ? 'hoy' : 'mañana') + ' a las ' + hhmm(t); };
  if (d.st === 'pend' && rec(d.t) && now < (d.hora || d.t + DUE_ESPERA)) once(k + 'reto', () => dueloMsg(chat, `🥊 ${A} reta a ${B} a un <b>duelo</b> ${d.hora ? cuando(d.hora) : 'ahora mismo'}.\nSe juegan <b>${tksN(d.ap)}</b> cada uno y el que gane se lleva los ${d.ap * 2}.\n${nick(lg, d.a)}, ¿aceptas o te escondes? ${SITE}`, () => [['dueloReto', { A: tA(), B: tB(), ap: d.ap, cuando: d.hora ? cuando(d.hora) : 'ahora mismo' }]]));
  if (d.st === 'no' && rec(d.ta)) once(k + 'no', () => dueloMsg(chat, `🐔 ${B} no acepta el duelo de ${A}.`));
  if (d.st === 'ok' && !d.res && rec(d.ta)) once(k + 'ok', () => dueloMsg(chat, `🔔 ¡Hay duelo! ${B} acepta el reto de ${A}.\n${d.hora ? 'Suben al ring ' + cuando(d.at) : 'Suben al ring <b>ahora mismo</b>'}. Podéis verlo todos en directo: ${SITE}`));
  if (d.res && rec(d.fin)) once(k + 'fin', () => setTimeout(() => {
    const [x, y] = d.res, g = x > y ? A : B, p = x > y ? B : A, F = dueloTabla(lg), rey = F[0] && F[0].v ? F[0] : null, txt = x === y ? `🥊 <b>¡Doble K.O.!</b> ${A} ${x}-${y} ${B}. Cada uno recupera sus tokens.` : `🥊 <b>¡K.O.!</b> ${A} ${x}-${y} ${B}.\n${g} se lleva <b>${tksN(d.ap)}</b> de ${p}, que sigue en la lona.`;
    const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), tabla = `\n\n🏆 <b>Quién manda en el ring</b>\n${F.filter(r => r.v + r.e + r.d).map((r, i) => `${i + 1}. ${esc(r.t.name)}: ${pl(r.v, 'ganado')}, ${pl(r.e, 'empate')}, ${pl(r.d, 'perdido')} (${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${Math.abs(r.net)} 💎)`).join('\n')}`;
    dueloMsg(chat, txt + tabla, () => [['dueloFin', { A: tA(), B: tB(), res: d.res, ap: d.ap }], ['dueloTabla', { filas: F, rey: rey && rey.t.name, racha: rey ? rey.rac : 0 }]]);
  }, 1500)); // espera a tener todas las fichas cargadas
}
const dueloTick = (lg, now) => { for (const id in lg.due || {}) { const d = lg.due[id]; if (d.st !== 'ok' || d.ini || d.res || !d.hora) continue; const dt = d.at - now; if (dt <= 5 * 60000 && dt > 60000) once(lg.code + ':due:' + id + ':5m', () => send(chatOf(lg.code), `🥊 En ${Math.round(dt / 60000)} min, duelo: ${who(lg, d.de)} contra ${who(lg, d.a)}, por ${tksN(d.ap)} cada uno. ${SITE}`)); } };
const fmtM = v => (v >= 1 ? (Math.round(v * 10) / 10).toString().replace('.', ',') + ' M€' : Math.round(v * 1000) + ' mil €');
const teamsArr = lg => { const n = lg.cfg?.n || 0; return [...Array(n)].map((_, i) => lg.teams['t' + i]); };
const teamName = (lg, id) => (typeof id === 'number' ? teamsArr(lg)[id]?.name : lg.teams[id]?.name);
function idxName(lg, i, doc) {
  const n = lg.cfg.n; if (i < n) return teamsArr(lg)[i]?.name || 'Equipo ' + (i + 1);
  if (C2on(lg)) return c2lg(lg)?.all[i]?.name || 'Club europeo';
  const r0 = lg.cl['s' + lg.cfg.season + '-r0'] || lg.sorteos['s' + lg.cfg.season + '-cl'] || doc; if (!r0 || !r0.qual) return 'Club europeo';
  return E.euroClubs(lg.cfg.seed, lg.cfg.season, 8 - r0.qual.length, r0.lvl)[i - n]?.name || 'Club europeo';
}
const isHuman = (lg, i) => i < lg.cfg.n && !!teamsArr(lg)[i]?.owner;

/* ---------- calendario (igual que la web) ---------- */
const total = lg => 2 * (lg.cfg.n - 1);
const kickAt = (lg, md) => lg.cfg.forcedAt?.[md] ?? (lg.cfg.firstKick + (md - 1) * DAY);
const cupOff = lg => lg.cfg.cupOff != null ? lg.cfg.cupOff : ((parseInt(lg.cfg.hour || '21', 10) >= 15 ? -7 : 6) * 3600000);
const dayAt = (lg, d) => lg.cfg.firstKick + (d - 1) * DAY + cupOff(lg);
/* desde la T2: Copa, Champions, Europa League y Supercopa a ida y vuelta (mismo planificador que la web: E.comp2) */
const C2on = lg => !!(lg.cfg && E.C2_ON(lg.cfg.season, total(lg)));
function c2lg(lg) {
  if (!C2on(lg)) return null;
  const now = Date.now(); if (lg._c2 && now - lg._c2.t < 4000) return lg._c2.v;
  const c = lg.cfg, Sx = c.season, n = c.n, prev = Object.values(lg.jor).filter(d => d && d.season === Sx - 1 && Array.isArray(d.m));
  const prevRank = prev.length ? E.table(E.nOfDocs(prev, n), prev).map(r => r.t) : [];
  const v = E.comp2({ cfg: c, S: Sx, n, T: total(lg), teams: teamsArr(lg), prevRank, docs: { copa: lg.cup, champions: lg.cl }, sorteos: lg.sorteos, rev: d => !!(d && d.fin && d.m && now >= d.at + LIVE), dayAt: d => dayAt(lg, d), kicks: drawKicks(lg) });
  lg._c2 = { t: now, v }; return v;
}
const LBL2 = { cup: '🏆', cl: '⭐', el: '🟠', sc: '🏅' };
function upcoming(lg) {
  const c = lg.cfg, T = total(lg), out = [];
  if (C2on(lg)) {
    for (let md = 1; md <= T; md++) out.push({ k: 'jor', id: 's' + c.season + '-m' + md, at: kickAt(lg, md), name: 'Jornada ' + md, md });
    const st = c2lg(lg); if (st) for (const R of st.rounds) out.push({ k: R.col === 'copa' ? 'cup' : 'cl', id: R.id, at: R.at, name: R.comp === 'sc' ? R.cname : R.cname + ' · ' + R.name, comp: R.comp, R });
    return out.sort((a, b) => a.at - b.at);
  }
  for (let md = 1; md <= T; md++) out.push({ k: 'jor', id: 's' + c.season + '-m' + md, at: kickAt(lg, md), name: 'Jornada ' + md, md });
  const R = E.cupBracket(c.n, c.seed + ':' + c.season).rounds, step = 4 * R <= T - 3 ? 4 : 2;
  for (let r = 0; r < R; r++) out.push({ k: 'cup', id: 's' + c.season + '-r' + r, at: dayAt(lg, Math.min(T, 4 + step * r)), name: 'Copa · ' + E.cupRoundName(r, R) });
  if (T >= 9) for (let r = 0; r < 5; r++) out.push({ k: 'cl', id: 's' + c.season + '-r' + r, at: dayAt(lg, 3 + 2 * r), name: r < 3 ? 'Champions · jornada ' + (r + 1) : r === 3 ? 'Semifinales de la Champions' : 'Final de la Champions' });
  return out.sort((a, b) => a.at - b.at);
}
const label = { jor: '⚽', cup: '🏆', cl: '⭐' };
// aviso de cansancio antes de la jornada de liga: titulares por debajo del 80 % (después de la rotación automática)
function tiredLines(lg, ev) {
  if (ev.k !== 'jor') return [];
  try {
    const S = lg.cfg.season, docs = Object.values(lg.jor || {}).filter(d => d && d.fin && +d.season === +S && +d.md < ev.md && Array.isArray(d.m)).sort((a, b) => a.md - b.md);
    const teams = teamsArr(lg), inj = [], now = Date.now();
    // lesiones de las copas: también cuentan para la liga (igual que derive() en la web)
    if (C2on(lg)) for (const store of [lg.cup, lg.cl]) for (const id in store) { const d = store[id]; if (!d || !d.fin || !Array.isArray(d.m) || +d.season !== +S || !d.day || now < d.at + LIVE) continue; d.m.forEach(m => (m.ev || []).forEach(e => { if (e.t === 'les' && (e.s ? m.a : m.h) < lg.cfg.n) inj.push({ day: d.day, p: e.p, n: e.n }); })); }
    const state = E.deriveState(docs, E.adjOf(teams), inj), fx = E.fixtures(lg.cfg.n, lg.cfg.seed + ':' + S)[ev.md - 1] || [];
    const out = [];
    fx.flat().filter(i => isHuman(lg, i)).forEach(i => {
      const t = teams[i]; if (!t) return;
      const ctx = E.makeCtx(t, S, state, ev.md), lin = E.resolveLineup(t, ctx), tired = lin.xi.filter(id => id && ctx.cond(id) < 80).length, rot = (lin.rot || []).length;
      if (tired || rot) out.push(`⚡ <b>${esc(t.name)}</b>: ${tired ? `${tired} titular${tired > 1 ? 'es' : ''} por debajo del 80 %` : 'once descansado'}${rot ? ` (la rotación automática hace ${rot} cambio${rot > 1 ? 's' : ''})` : ''}`);
    });
    return out;
  } catch (e) { console.error('tiredLines', e.message); return []; }
}
// Cruces de una ronda aunque su documento aún no exista (los clientes lo crean al empezar el partido, así que
// 10 minutos antes no está): Copa = ganadores de la ronda anterior; Champions = grupos y luego 1.º A-2.º B / 1.º B-2.º A.
function cupRoundPairs(lg, rT) {
  const S = lg.cfg.season, b = E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + S), now = Date.now(); let entrants = null;
  for (let r = 0; r <= rT && r < b.rounds; r++) {
    const calc = r === 0 ? b.first : []; if (r > 0) for (let i = 0; i < entrants.length; i += 2) calc.push([entrants[i], entrants[i + 1]]);
    const doc = lg.cup['s' + S + '-r' + r], done = doc && doc.fin && now >= doc.at + LIVE, pairs = E.cupDocPairs(calc, doc);
    if (r === rT) return pairs;
    entrants = pairs.map(([h, a]) => { if (h == null && a == null) return null; if (h == null) return a; if (a == null) return h; if (!done || h === undefined || a === undefined) return undefined; const k = (doc.pairs || []).findIndex(p => p[0] === h && p[1] === a); return k >= 0 ? E.cupWinner(doc, k) : undefined; });
  }
  return [];
}
function clRoundPairs(lg, r) {
  const S = lg.cfg.season, r0 = lg.cl['s' + S + '-r0'], sd = lg.sorteos['s' + S + '-cl'], src = r0 && r0.groups ? r0 : sd; if (!src || !src.groups) return [];
  if (r < 3) return src.groups.flatMap(g => E.CL_RR[r].map(([a, b]) => [g[a], g[b]]));
  const now = Date.now(), rev = d => !!(d && d.fin && d.m && now >= d.at + LIVE);
  if (r === 3) { const docs = [0, 1, 2].map(k => lg.cl['s' + S + '-r' + k]); if (!docs.every(rev)) return []; const t = src.groups.map(g => E.groupTable(g, docs)); return [[t[0][0].t, t[1][1].t], [t[1][0].t, t[0][1].t]]; }
  const sf = lg.cl['s' + S + '-r3']; return rev(sf) ? [[E.cupWinner(sf, 0), E.cupWinner(sf, 1)]] : [];
}
function humanPairs(lg, ev) {
  let fx = [];
  if (ev.R) { const d = lg[ev.k][ev.id]; fx = d?.pairs || ev.R.pairs; }
  else if (ev.k === 'jor') fx = E.fixtures(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season)[ev.md - 1] || [];
  else if (ev.k === 'cup') { const d = lg.cup[ev.id]; fx = d?.pairs || cupRoundPairs(lg, +ev.id.split('-r')[1]); }
  else if (ev.k === 'cl') { const d = lg.cl[ev.id]; fx = d?.pairs || clRoundPairs(lg, +ev.id.split('-r')[1]); }
  fx = fx.filter(p => p && p[0] != null && p[1] != null);
  return fx.filter(([h, a]) => isHuman(lg, h) || isHuman(lg, a)).map(([h, a]) => {
    const derby = isHuman(lg, h) && isHuman(lg, a);
    return `${derby ? '🔥 ' : ''}<b>${esc(idxName(lg, h))}</b> vs <b>${esc(idxName(lg, a))}</b>${derby ? ' · DERBI' : ''}`;
  });
}

/* ---------- limpieza diaria: que la base de datos y el disco no crezcan sin fin ---------- */
const DAYMS = 86400000, KEEP = { noticias: 30, subastas: 7, sobres: 14, ruleta: 14 };
async function delMany(refs) { let n = 0; for (let i = 0; i < refs.length; i += 20) { const r = await Promise.allSettled(refs.slice(i, i + 20).map(x => deleteDoc(x))); n += r.filter(x => x.status === 'fulfilled').length; } return n; }
async function prune(lg) {
  const now = Date.now(), P = 'ligas/' + lg.code + '/', out = {};
  try {
    const oldAuc = Object.entries(lg.auc).filter(([, a]) => a && a.status !== 'open' && (a.ends || a.t || 0) < now - KEEP.subastas * DAYMS).map(([id]) => id);
    out.subastas = await delMany(oldAuc.map(id => doc(db, P + 'subastas/' + id))); oldAuc.forEach(id => { delete lg.auc[id]; });
    for (const name of ['sobres', 'ruleta', 'noticias']) {
      const q = await getDocs(collection(db, P + name)), old = q.docs.filter(d => { const t = Number(dec(d.data()).t) || 0; return t < now - KEEP[name] * DAYMS; });
      if (name === 'noticias') old.forEach(d => { const img = dec(d.data()).img; if (typeof img === 'string' && /^\/noticias\/[\w-]+\.jpg$/.test(img)) fs.rm(path.join(NEWS_DIR, path.basename(img)), { force: true }, () => {}); });
      out[name] = await delMany(old.map(d => d.ref));
    }
    console.log('limpieza', lg.code, JSON.stringify(out));
  } catch (e) { console.warn('limpieza', lg.code, e.message); }
}
function pruneFiles() { // imágenes huérfanas (por si falló guardar el documento)
  fs.readdir(NEWS_DIR, (e, files) => { if (e) return; const lim = Date.now() - (KEEP.noticias + 5) * DAYMS;
    files.forEach(f => { const fp = path.join(NEWS_DIR, f); fs.stat(fp, (e2, st) => { if (!e2 && st.isFile() && st.mtimeMs < lim) fs.rm(fp, { force: true }, () => {}); }); }); });
}

/* ---------- avisos por tiempo ---------- */
// la hora va en la clave: si se cambia el horario (cupOff, forcedAt) después de avisar, se vuelve a avisar con la hora buena
/* ---------- cierre de partidos ----------
   El resultado lo cierra el primer navegador abierto tras el final (at + LIVE). Si nadie lo ha hecho 1 min después,
   lo cierra el bot con la misma cuenta que la web (cierre.mjs, penaltis incluidos) y la misma reserva (_leases). */
const CIERRE_ON = true, CIERRE_MARGEN = 60000, closing = new Set();
function closeTick(lg, now) {
  if (!CIERRE_ON) return;
  for (const [cc, col, store] of [['jor', 'jornadas', lg.jor], ['cup', 'copa', lg.cup], ['cl', 'champions', lg.cl]])
    for (const [id, d] of Object.entries(store)) {
      if (!d || !d.pre || d.fin || !(now > d.at + LIVE + CIERRE_MARGEN)) continue;
      const key = lg.code + '/' + col + '/' + id; if (closing.has(key)) continue; closing.add(key);
      closeOne(lg, col, cc, id).catch(e => console.warn('cierre', col, id, e.code || e.message)).finally(() => closing.delete(key));
    }
}
async function closeOne(lg, col, cc, id) {
  const P = 'ligas/' + lg.code + '/', ref = doc(db, P + col + '/' + id), lref = doc(db, P + '_leases/' + (col + '/' + id).replace(/\//g, '__'));
  const got = await runTransaction(db, async tx => { const s = await tx.get(lref), now = Date.now(), L0 = s.exists() ? s.data() : null; if (L0 && L0.exp > now && L0.h !== 'bot') return false; tx.set(lref, { h: 'bot', exp: now + 15000 }); return true; });
  if (!got) return;
  const fresh = dec((await getDoc(ref)).data()); if (!fresh || fresh.fin || !fresh.pre) return;
  const vivo = dec((await getDoc(doc(db, P + 'vivo/' + col + '_' + id))).data()) || null, orders = {};
  (await getDocs(collection(db, P + 'ordenes'))).docs.forEach(x => { const o = dec(x.data()); if (o && o.list) orders[x.id] = o; });
  const upd = CIERRE.closeUpd(fresh, cc, vivo, orders, lg.teams, Date.now());
  await setDoc(ref, Object.fromEntries(Object.entries(upd).filter(([, v]) => v !== undefined).map(([k, v]) => [k, JSON.stringify(v)])), { merge: true });
  console.log('cierre', col, id, 'cerrado por el bot');
}

function tick() {
  const now = Date.now();
  { const [dk0, hr0] = madrid(now); if (hr0 >= 4 && hr0 < 7) once('files:prune:' + dk0, pruneFiles); }
  for (const code in ST.leagues) {
    const lg = L[code], chat = chatOf(code); if (!lg || !lg.cfg || !lg.cfg.started || !chat) continue;
    try { dueloTick(lg, now); } catch (e) { console.warn('duelo', e.message); }
    for (const ev of upcoming(lg)) {
      const store = lg[ev.k]; if (store[ev.id]?.fin) continue;
      const dt = ev.at - now;
      if (dt <= 10 * 60000 && dt > 7 * 60000) once(code + ':pre:' + ev.k + ev.id + '@' + ev.at, () => {
        const ps = humanPairs(lg, ev), tl = tiredLines(lg, ev);
        send(chat, `${ev.comp ? LBL2[ev.comp] : label[ev.k]} <b>${esc(ev.name)}</b> a las ${hhmm(ev.at)} (en 10 min)\n${ps.join('\n')}${ps.length ? '\n' : ''}${tl.length ? '\n' + tl.join('\n') + '\nUsa los bonos ⚡ en Inicio → Prepara la jornada.\n' : ''}\nVedlo en directo: quien esté conectado rinde <b>+6%</b> y tiene <b>+12% de posesión</b>, y cada cambio de verdad da otro +6% durante 15 min. En la app se ve si tu rival está conectado.\n${SITE}`);
      });
      if (dt <= 60000 && dt > -90000) once(code + ':ko:' + ev.k + ev.id + '@' + ev.at, () => { const ps = humanPairs(lg, ev); send(chat, `🔴 <b>¡${dt > 15000 ? 'En 1 minuto empieza' : 'Empieza'} ${esc(ev.name)}!</b> Entrad ya para estar desde el minuto 1.${ps.length ? '\n' + ps.join('\n') : ''}\n${SITE}`); });
      if (ev.k === 'jor' && dt <= 3 * 3600000 && dt > 20 * 60000) { const pv = previa(lg, ev); if (pv) once(code + ':pv:' + ev.id, () => { send(chat, pv); derbyPairs(lg, ev).forEach(([h, a]) => queueNews(chat, () => NEWS.caraacara(lg, ev, h, a), 20000)); }); }
    }
    closeTick(lg, now);
    drawTick(lg, chat, now);
    const [dk, hr] = madrid(now); if (hr >= 10 && hr < 12) once(code + ':dig:' + dk, () => send(chat, digest(lg)));
    if (hr >= 4 && hr < 7) once(code + ':prune:' + dk, () => prune(lg));
    if (hr >= 13 && hr < 16 && (ST.newsDay?.[code] || 0) < now - 20 * 3600000) once(code + ':news:' + dk, () => { ST.newsDay = { ...(ST.newsDay || {}), [code]: now }; save(); queueNews(chat, () => dailyNews(lg), Math.floor(Math.random() * 40) * 60000); });
  }
}

/* ---------- resultados ---------- */
function onFinal(lg, k, id, d) {
  const code = lg.code, chat = chatOf(code); if (!chat || !lg.cfg) return;
  if (Date.now() - (d.at || 0) > 2 * DAY) return; // no repetir partidos antiguos al arrancar
  if (k !== 'jor' && C2on(lg)) { lg._c2 = null; const st = c2lg(lg), R = st && st.rounds.find(Q => Q.id === id && Q.col === (k === 'cup' ? 'copa' : 'champions')); if (R) return onFinal2(lg, k, id, d, R, st); }
  if (k === 'cup') once(code + ':cuadro:' + id, () => setTimeout(() => sendCuadro(lg, chat, '📋 <b>Así queda el cuadro de la Copa</b>'), 8000));
  if (k === 'cl' && +String(id).split('-r')[1] < 3) once(code + ':grupos:' + id, () => setTimeout(() => sendGrupos(lg, chat, '⭐ <b>Así van los grupos de la Champions</b>'), 8000));
  once(code + ':fin:' + k + id, () => {
    const title = k === 'jor' ? `⚽ Resultados · Jornada ${d.md}` : k === 'cup' ? `🏆 Copa · ${E.cupRoundName(+String(id).split('-r')[1], E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season).rounds)}` : `⭐ Champions · ${(r => r < 3 ? 'Jornada ' + (r + 1) + ' de grupos' : r === 3 ? 'Semifinales' : 'Final')(+String(id).split('-r')[1])}`;
    const lines = d.m.map((m, i) => {
      const hum = isHuman(lg, m.h) || isHuman(lg, m.a), derby = isHuman(lg, m.h) && isHuman(lg, m.a);
      const pn = d.pens && d.pens[i], pen = pn ? ` (pen. ${pn[0]}-${pn[1]})` : '';
      let s = `${derby ? '🔥 ' : ''}${hum ? '<b>' : ''}${esc(idxName(lg, m.h, d))} ${m.hg}-${m.ag} ${esc(idxName(lg, m.a, d))}${hum ? '</b>' : ''}${pen}`;
      if (hum) { const g = m.ev.filter(e => e.t === 'gol').map(e => `${esc(E.player(e.p).name.split(' ').slice(-1)[0])} ${e.m}'`); if (g.length) s += `\n   ⚽ ${g.join(', ')}`; }
      return s;
    });
    let txt = `${title}\n\n${lines.join('\n')}`;
    if (k === 'jor') {
      const tb = E.table(lg.cfg.n, seasonDocs(lg, d.md));
      txt += '\n\n<b>Clasificación</b>\n' + tb.map((r, i) => `${i + 1}. ${isHuman(lg, r.t) ? '<b>' : ''}${esc(idxName(lg, r.t))} · ${r.pts}${isHuman(lg, r.t) ? '</b>' : ''}`).filter((_, i, a) => i < 5 || isHuman(lg, tb[i].t)).join('\n');
    } else if (k === 'cl' && +String(id).split('-r')[1] < 3) { txt += clGroupsText(lg);
    }
    send(chat, txt);
    setTimeout(() => { const b = pique(lg, k, d); if (b.length) { send(chat, '🎙️ <b>El vestuario opina</b>\n\n' + b.join('\n\n')); storeNews(code, { kind: 'texto', caption: '🎙️ El vestuario opina · ' + (k === 'jor' ? 'Jornada ' + d.md : k === 'cup' ? 'Copa' : 'Champions') }, null, b.join('\n\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')); } }, 15000);
    newsAfter(lg, chat, k, id, d);
  });
}


function onFinal2(lg, k, id, d, R, st) {
  const code = lg.code, chat = chatOf(code);
  if (R.phase === 'g') once(code + ':grupos:' + id, () => setTimeout(() => sendGrupos2(lg, chat, R.comp, `${LBL2[R.comp]} <b>Así van los grupos de la ${R.cname}</b>`), 8000));
  if (R.comp === 'cup' && R.leg !== 1) once(code + ':cuadro:' + id, () => setTimeout(() => sendCuadro(lg, chat, '📋 <b>Así queda el cuadro de la Copa</b>'), 8000));
  once(code + ':fin:' + k + id, () => {
    const lines = d.m.map((m, i) => {
      const hum = isHuman(lg, m.h) || isHuman(lg, m.a), derby = isHuman(lg, m.h) && isHuman(lg, m.a), pn = d.pens && d.pens[i], g = d.agg && d.agg[i];
      let s = `${derby ? '🔥 ' : ''}${hum ? '<b>' : ''}${esc(idxName(lg, m.h, d))} ${m.hg}-${m.ag} ${esc(idxName(lg, m.a, d))}${hum ? '</b>' : ''}${g ? ` · global ${m.hg + g[0]}-${m.ag + g[1]}` : ''}${pn ? ` (pen. ${pn[0]}-${pn[1]})` : ''}`;
      if (R.leg !== 1 && R.phase !== 'g') { const w = E.matchWinner(d, i); if (w != null) s += `\n   ➡️ ${R.phase === 'f' ? '🏆 Campeón' : 'Pasa'}: <b>${esc(idxName(lg, w, d))}</b>`; }
      if (hum) { const gl = (m.ev || []).filter(e => e.t === 'gol').map(e => `${esc(E.player(e.p).name.split(' ').slice(-1)[0])} ${e.m}'`); if (gl.length) s += `\n   ⚽ ${gl.join(', ')}`; }
      return s;
    });
    let txt = `${LBL2[R.comp]} <b>${esc(R.comp === 'sc' ? R.cname : R.cname + ' · ' + R.name)}</b>\n\n${lines.join('\n')}`;
    if (R.phase === 'g') txt += groupsText2(lg, R.comp);
    if (R.leg === 1) txt += '\n\n<i>Partido de ida: todo se decide en la vuelta.</i>';
    send(chat, txt);
    setTimeout(() => { const b = pique(lg, k, d); if (b.length) { send(chat, '🎙️ <b>El vestuario opina</b>\n\n' + b.join('\n\n')); storeNews(code, { kind: 'texto', caption: '🎙️ El vestuario opina · ' + R.cname }, null, b.join('\n\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')); } }, 15000);
    if (humansIdx(lg).length && NEWS.mainStory(lg, d)) { const final = R.phase === 'f'; queueNews(chat, () => NEWS.portada(lg, d, { comp: final ? 'Final de la ' + R.cname : R.cname + ' · ' + R.name }), 60000); if (!final && Math.random() < .4) queueNews(chat, () => NEWS.radio(lg, { ...d, md: R.cname }), 4 * 60000); }
  });
}

/* ---------- piques y noticias ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const madrid = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(t).map(x => [x.type, x.value])); return [`${p.year}-${p.month}-${p.day}`, +p.hour % 24]; };
const mgr = (lg, i) => { const t = teamsArr(lg)[i], n = t && t.owner && lg.mem[t.owner]?.name; return n ? String(n).split(/[\s@]/)[0] : null; };
const who = (lg, i) => { const m = mgr(lg, i); return `<b>${esc(idxName(lg, i))}</b>${m ? ' (' + esc(m) + ')' : ''}`; };
const nick = (lg, i) => esc(mgr(lg, i) || idxName(lg, i));
const humansIdx = lg => teamsArr(lg).map((t, i) => i).filter(i => isHuman(lg, i));
const seasonDocs = (lg, maxMd = 1e9) => Object.values(lg.jor).filter(x => x.season === lg.cfg.season && x.fin && x.m && x.md <= maxMd).sort((a, b) => a.md - b.md);
const tableOf = (lg, docs) => { const tb = E.table(lg.cfg.n, docs), pos = {}; tb.forEach((r, k) => { pos[r.t] = k + 1; }); return { tb, pos, row: i => tb.find(r => r.t === i) }; };
const streak = (form, ch) => { let k = 0; for (let i = form.length - 1; i >= 0 && form[i] === ch; i--) k++; return k; };

const T = {
  DERBY_WIN: [
    '🔥 {w} se lleva el derbi {sc}. {lm}, el grupo es todo tuyo para las excusas.',
    '😎 Derbi para {w} ({sc}). {lm} ya está buscando al árbitro para echarle la culpa.',
    '🏆 {w} gana el derbi {sc}. Tranquilo {lm}, solo te lo vamos a recordar toda la semana.',
    '📢 ¡{w} {sc} {l}! Que alguien le pase un pañuelo a {lm}.',
    '🥊 {w} tumba a {l} ({sc}). {wm} ya puede ir sacando pecho en el grupo.'],
  DERBY_HUMIL: [
    '💀 {sc}. Eso no ha sido un derbi, ha sido un atraco. {lm}, ¿quieres que te expliquemos cómo va el juego?',
    '📉 {lm} ha recibido una clase magistral gratis. Los demás tomamos apuntes.',
    '🚑 Que alguien llame a una ambulancia para la defensa de {l}.'],
  DERBY_DRAW: [
    '🤝 Empate en el derbi entre {a} y {b} ({sc}). Ninguno presume… de momento.',
    '😐 {a} y {b} firman tablas ({sc}). Tanto hablar en el grupo para esto.',
    '🫱 {sc} entre {a} y {b}. Se reparten los puntos y las excusas.'],
  LOST_AI: [
    '🤖 {l} pierde {sc} contra la IA. Contra una máquina, {lm}. Contra una máquina.',
    '🙈 {l} cae ante {ai} ({sc}). La IA ni sabe que existes y aun así te ha ganado.',
    '🤖 {ai} le da un repaso a {l} ({sc}). Skynet empieza por aquí.',
    '🫠 {lm}, perder {sc} contra {ai}… ¿has puesto la alineación con los ojos cerrados?'],
  DRAW_AI: [
    '😴 {t} empata contra {ai} ({sc}). Ni frío ni calor, {tm}.'],
  BIG_WIN: [
    '🚀 {w} le endosa un {sc} a {ai}. {wm} está en modo Guardiola.',
    '💥 {w} pasa por encima de {ai} ({sc}). Avisados quedáis.',
    '🎯 {sc} de {w} a {ai}. Esto empieza a dar miedo, chavales.'],
  HAT: ['🎩 Hat-trick de {p} con {t}. Que se lleve el balón a casa.', '🎩 {p} mete tres con {t}. Alguien que le haga un contrato de por vida.'],
  RED: ['🟥 Roja para {p}, de {t}. Disciplina de patio de colegio.', '🟥 {p} se va a la calle antes de tiempo. {tm}, las duchas le esperaban.'],
  NEW_KING: ['👑 {w} es el nuevo rey del grupo. Arrodillaos.', '👑 Cambio de trono: {w} ya manda entre los amigos. {pm}, se te acabó el chollo.'],
  LEADER: ['👑 {w} sigue mandando entre los amigos; {s} a {g} pts. Se huele el miedo.', '📊 {w} lidera el grupo y {s} persigue a {g} puntos… con la lengua fuera.'],
  TIED: ['⚖️ {a} y {b} empatados a puntos. Esto se pone caliente.'],
  OVERTAKE: ['⬆️ {a} adelanta a {b} en la tabla. {bm}, eso escuece.', '🏎️ Adelantamiento: {a} pasa a {b}. Se oye llorar desde aquí.'],
  LAST: ['🏮 {l} es el farolillo rojo de la liga. Por algo se empieza…', '🏮 Último de la tabla: {l}. {lm}, que alguien te mire el Wi-Fi porque el equipo no conecta.'],
  LOSE_STREAK: ['📉 {t} lleva {k} derrotas seguidas. ¿Se puede despedir al mánager? Ah, que eres tú, {tm}.', '😬 {k} derrotas seguidas para {t}. Huele a crisis en el vestuario.'],
  WIN_STREAK: ['🔥 {t} encadena {k} victorias seguidas. ¿Alguien piensa pararle?', '📈 {k} de {k} para {t}. {tm} ya se cree Ancelotti.'],
  PREV: ['🍻 El que pierda paga las cañas. Lo dice el bot y no se discute.', '📣 Se aceptan apuestas en el grupo. Quien calle, otorga.', '🧤 Mucho audio de WhatsApp, pero esto se decide en el campo.', '👀 Conectaos al directo: el que lo vea rinde +6% y tiene +12% de posesión. El que no, que no llore luego.'],
  REJECT: ['❌ {t} rechaza los {x} de {f} por {p}. ¿Tacaño o visionario?', '🙅 {f} ofrece {x} por {p} y {t} dice que nanai.'],
  BUY: ['📰 <b>FICHAJE</b> · {t} se hace con {p} por {x}.'],
  BUY_BIG: [' Talonario sin fondo.', ' ¿Seguro que eso no es un error de un cero?', ' El mercado tiembla.'],
  AUC: ['🔨 {t} gana la subasta de {p} por {x}.'],
  SELL: ['💼 {t} vende a {p} por {x}.'],
  REL: ['🗑️ {t} libera a {p}. Gracias por los servicios prestados (pocos).'],
  BUILD: ['🏗️ {t} empieza obras: {x}. Ladrillo y ambición.'],
  CLOSE: ['{lm}, ¿todo bien en casa?', 'Recordad: el que va último invita.', '{wm} está insoportable. Alguien tiene que pararle.', 'Hoy se puede cambiar todo. O no.']
};

function scoreOf(m, pens) { const sc = `${m.hg}-${m.ag}`; return pens ? `${sc} (pen. ${pens[0]}-${pens[1]})` : sc; }
function winnerOf(m, pens) { if (m.hg !== m.ag) return m.hg > m.ag ? 0 : 1; if (pens) return pens[0] > pens[1] ? 0 : 1; return -1; }

function pique(lg, k, d) {
  const out = [], hum = new Set(humansIdx(lg)); if (!hum.size) return out;
  d.m.forEach((m, i) => {
    const pens = d.pens && d.pens[i], hH = hum.has(m.h), hA = hum.has(m.a), sc = scoreOf(m, pens), w = winnerOf(m, pens), diff = Math.abs(m.hg - m.ag);
    if (hH && hA) {
      if (w < 0) out.push(fill(pick(T.DERBY_DRAW), { a: who(lg, m.h), b: who(lg, m.a), sc }));
      else { const W = w ? m.a : m.h, Lo = w ? m.h : m.a, o = { w: who(lg, W), l: who(lg, Lo), wm: nick(lg, W), lm: nick(lg, Lo), sc };
        out.push(fill(pick(T.DERBY_WIN), o)); if (diff >= 3) out.push(fill(pick(T.DERBY_HUMIL), o)); }
    } else if (hH || hA) {
      const me = hH ? m.h : m.a, ai = hH ? m.a : m.h, mine = hH ? 0 : 1;
      if (w >= 0 && w !== mine) out.push(fill(pick(T.LOST_AI), { l: who(lg, me), lm: nick(lg, me), ai: esc(idxName(lg, ai, d)), sc }));
      else if (w === mine && diff >= 3) out.push(fill(pick(T.BIG_WIN), { w: who(lg, me), wm: nick(lg, me), ai: esc(idxName(lg, ai, d)), sc }));
      else if (w < 0 && Math.random() < .4) out.push(fill(pick(T.DRAW_AI), { t: who(lg, me), tm: nick(lg, me), ai: esc(idxName(lg, ai, d)), sc }));
    }
    const g = {};
    for (const e of m.ev || []) {
      const ti = e.s ? m.a : m.h; if (!hum.has(ti)) continue;
      if (e.t === 'gol') { g[e.p] = (g[e.p] || 0) + 1; if (g[e.p] === 3) out.push(fill(pick(T.HAT), { p: esc(E.player(e.p).name), t: who(lg, ti) })); }
      if (e.t === 'roja') out.push(fill(pick(T.RED), { p: esc(E.player(e.p).name), t: who(lg, ti), tm: nick(lg, ti) }));
    }
  });
  if (k === 'jor') {
    const before = tableOf(lg, seasonDocs(lg, d.md - 1)), after = tableOf(lg, seasonDocs(lg, d.md)), H = [...hum];
    if (H.length >= 2) {
      const rank = P => [...H].sort((a, b) => P.pos[a] - P.pos[b]);
      const ra = rank(after), rb = rank(before), lead = ra[0], sec = ra[1], g = after.row(lead).pts - after.row(sec).pts;
      if (d.md > 1 && rb[0] !== lead) out.push(fill(pick(T.NEW_KING), { w: who(lg, lead), pm: nick(lg, rb[0]) }));
      else if (g === 0) out.push(fill(pick(T.TIED), { a: who(lg, lead), b: who(lg, sec) }));
      else out.push(fill(pick(T.LEADER), { w: who(lg, lead), s: who(lg, sec), g }));
      if (d.md > 1) for (const a of H) for (const b of H) if (a !== b && before.pos[a] > before.pos[b] && after.pos[a] < after.pos[b] && !(a === lead && rb[0] === b)) out.push(fill(pick(T.OVERTAKE), { a: who(lg, a), b: who(lg, b), bm: nick(lg, b) }));
    }
    const last = after.tb[after.tb.length - 1]; if (last && hum.has(last.t) && d.md > 1) out.push(fill(pick(T.LAST), { l: who(lg, last.t), lm: nick(lg, last.t) }));
    for (const i of H) { const f = after.row(i).form, ls = streak(f, 'P'), ws = streak(f, 'G');
      if (ls >= 3) out.push(fill(pick(T.LOSE_STREAK), { t: who(lg, i), tm: nick(lg, i), k: ls }));
      else if (ws >= 3) out.push(fill(pick(T.WIN_STREAK), { t: who(lg, i), tm: nick(lg, i), k: ws })); }
  }
  return out.slice(0, 7);
}

function h2h(lg, a, b) {
  let wa = 0, wb = 0, dr = 0;
  for (const d of Object.values(lg.jor)) if (d.fin && d.m) for (const m of d.m) {
    if (!((m.h === a && m.a === b) || (m.h === b && m.a === a))) continue;
    if (m.hg === m.ag) dr++; else if ((m.hg > m.ag) === (m.h === a)) wa++; else wb++;
  }
  return { wa, wb, dr };
}
function previa(lg, ev) {
  const fx = E.fixtures(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season)[ev.md - 1] || [], ders = fx.filter(([h, a]) => isHuman(lg, h) && isHuman(lg, a));
  if (!ders.length) return null;
  const P = tableOf(lg, seasonDocs(lg));
  const parts = ders.map(([h, a]) => {
    const r = h2h(lg, h, a), ph = P.row(h), pa = P.row(a);
    let s = `${who(lg, h)} 🆚 ${who(lg, a)}\n   ${P.pos[h]}º (${ph.pts} pts) contra ${P.pos[a]}º (${pa.pts} pts)`;
    s += r.wa + r.wb + r.dr ? `\n   Cara a cara: ${nick(lg, h)} ${r.wa} · empates ${r.dr} · ${nick(lg, a)} ${r.wb}` : '\n   Primer derbi entre ellos. Alguien va a estrenar el orgullo.';
    return s;
  });
  return `🔥 <b>PREVIA DEL DERBI</b> · Jornada ${ev.md}, a las ${hhmm(ev.at)}\n\n${parts.join('\n\n')}\n\n${pick(T.PREV)}\n${SITE}`;
}

function scorers(lg) {
  const g = {}, team = {};
  for (const d of seasonDocs(lg)) for (const m of d.m) for (const e of m.ev || []) if (e.t === 'gol') { g[e.p] = (g[e.p] || 0) + 1; team[e.p] = e.s ? m.a : m.h; }
  return Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, n]) => ({ p, n, t: team[p] }));
}
function digest(lg) {
  const H = humansIdx(lg), docs = seasonDocs(lg), P = tableOf(lg, docs), now = Date.now(), L1 = [`📰 <b>NOTICIAS DE LA LIGA</b> · ${dayName(now)}`];
  if (!docs.length) L1.push('Aún no se ha jugado ninguna jornada. Todos invictos… por poco tiempo.');
  if (H.length) {
    const r = [...H].sort((a, b) => P.pos[a] - P.pos[b]);
    L1.push('<b>📊 Entre amigos</b>\n' + r.map((i, k) => `${['🥇', '🥈', '🥉'][k] || '▫️'} ${who(lg, i)} · ${P.pos[i]}º, ${P.row(i).pts} pts${P.row(i).form.length ? ' · ' + P.row(i).form.slice(-5).join('') : ''}`).join('\n'));
  }
  const sc = scorers(lg);
  if (sc.length) L1.push('<b>⚽ Pichichi</b>\n' + sc.map(x => `${esc(E.player(x.p).name)} (${esc(idxName(lg, x.t))}) · ${x.n}`).join('\n'));
  const wk = H.map(i => { const t = teamsArr(lg)[i]; return { i, spent: (t.ledger || []).filter(e => e.d > now - 7 * DAY && e.amt < 0 && /^(Fichaje|Subasta)/.test(e.why)).reduce((a, e) => a - e.amt, 0) }; }).filter(x => x.spent > 0).sort((a, b) => b.spent - a.spent);
  if (wk.length) L1.push(`<b>💸 Mercado</b>\n${who(lg, wk[0].i)} es el que más ha gastado esta semana: ${fmtM(wk[0].spent)}.`);
  const st = H.map(i => ({ i, l: teamsArr(lg)[i].stadium || 0 })).sort((a, b) => b.l - a.l);
  if (st.length >= 2 && st[0].l > st[st.length - 1].l) L1.push(`<b>🏟️ Estadios</b>\nEl más grande del grupo es el de ${who(lg, st[0].i)}: ${esc(E.STADIUM[st[0].l].n)} (${E.STADIUM[st[0].l].cap.toLocaleString('es-ES')} plazas). ${nick(lg, st[st.length - 1].i)} sigue en ${esc(E.STADIUM[st[st.length - 1].l].n.toLowerCase())}.`);
  const [today] = madrid(now), hoy = upcoming(lg).filter(e => madrid(e.at)[0] === today && e.at > now && !lg[e.k][e.id]?.fin);
  if (hoy.length) L1.push('<b>📅 Hoy</b>\n' + hoy.map(e => `${label[e.k]} ${esc(e.name)} a las ${hhmm(e.at)}${humanPairs(lg, e).some(x => x.includes('DERBI')) ? ' · 🔥 hay derbi' : ''}`).join('\n'));
  if (H.length >= 2 && docs.length) { const r = [...H].sort((a, b) => P.pos[a] - P.pos[b]); L1.push('🎙️ ' + fill(pick(T.CLOSE), { lm: nick(lg, r[r.length - 1]), wm: nick(lg, r[0]) })); }
  return L1.join('\n\n');
}
function piqueNow(lg) {
  const H = humansIdx(lg), docs = seasonDocs(lg);
  if (H.length < 2) return '🤷 Aquí solo hay un mánager. Invita a tus amigos, que picarse solo no tiene gracia.';
  if (!docs.length) return '🥱 Aún no se ha jugado nada y ya estáis nerviosos. Buena señal.';
  const P = tableOf(lg, docs), r = [...H].sort((a, b) => P.pos[a] - P.pos[b]), top = r[0], bot = r[r.length - 1], g = P.row(top).pts - P.row(bot).pts;
  return pick([
    `👑 ${who(lg, top)} va por delante de ${who(lg, bot)} por ${g} puntos. ${nick(lg, bot)}, ¿piensas hacer algo o solo miras?`,
    `📊 ${nick(lg, bot)} está ${P.pos[bot]}º. ${nick(lg, top)} está ${P.pos[top]}º. No digo nada, solo lo dejo aquí.`,
    `🍻 A día de hoy, las cañas las paga ${nick(lg, bot)}.`,
    `🧠 ${nick(lg, top)} entrena, ficha y gana. ${nick(lg, bot)} manda audios. Saquen sus conclusiones.`]);
}
function ledgerNews(lg) {
  const chat = chatOf(lg.code); if (!lg.cfg) return;
  ST.seen = ST.seen || {};
  for (const i of humansIdx(lg)) {
    const t = teamsArr(lg)[i], key = lg.code + ':' + t.id, led = t.ledger || [], max = led.reduce((a, e) => Math.max(a, e.d || 0), 0);
    if (ST.seen[key] == null) { ST.seen[key] = max; save(); continue; }
    const fresh = led.filter(e => e.d > ST.seen[key] && e.d > Date.now() - 6 * 3600000);
    if (max > ST.seen[key]) { ST.seen[key] = max; save(); }
    if (!chat) continue;
    for (const e of fresh) {
      const [kind, ...rest] = String(e.why || '').split(': '), o = { t: who(lg, i), p: esc(rest.join(': ')), x: fmtM(Math.abs(e.amt)) };
      if (kind === 'Fichaje' || kind === 'Subasta') {
        if (Math.abs(e.amt) >= 3) queueNews(chat, () => NEWS.fichaje(lg, i, rest.join(': '), e.amt, kind === 'Subasta' ? 'Subasta ganada' : 'Traspaso'), 5000);
        else send(chat, fill(pick(kind === 'Fichaje' ? T.BUY : T.AUC), o));
      }
      else if (kind === 'Venta') { send(chat, fill(pick(T.SELL), o)); if (Math.abs(e.amt) >= 8) queueNews(chat, () => NEWS.ultimaHora(lg, { facts: { tipo: 'venta', vendedor: who2(lg, i), jugador: rest.join(': '), precio: fmtM(Math.abs(e.amt)) }, fb: { titular: `${t.name} vende a ${rest.join(': ')}`, sub: `Operación cerrada por ${fmtM(Math.abs(e.amt))}. La afición, dividida.`, ticker: 'El mercado se mueve en la Liga de Amigos' } })); }
      else if (kind === 'Liberado') send(chat, fill(pick(T.REL), o));
      else if (kind === 'Obras') send(chat, fill(pick(T.BUILD), { ...o, x: esc(rest.join(': ')) }));
    }
  }
}


/* ---------- sorteos en directo ---------- */
const drawKicks = lg => [...Array(total(lg))].map((_, i) => kickAt(lg, i + 1));
const clOn = lg => total(lg) >= 9;
const clDrawAt = lg => E.drawTime(dayAt(lg, 3), drawKicks(lg));
const cupRounds = lg => E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season).rounds;
const cupDrawAt = lg => E.drawTime(dayAt(lg, Math.min(total(lg), 4)), drawKicks(lg));
const tAvg = (lg, t) => (t.squad || []).reduce((a, id) => a + E.ovr(id, lg.cfg.season, t.xp?.[id] || 0), 0) / Math.max(1, (t.squad || []).length);
function clCompute(lg) {
  const c = lg.cfg, Sx = c.season, n = c.n, q = Math.min(4, Math.floor(n / 2)), T = teamsArr(lg);
  const prev = Object.values(lg.jor).filter(d => d.season === Sx - 1 && d.m);
  let qual;
  if (Sx > 1 && prev.length) qual = E.table(n, prev).slice(0, q).map(r => r.t);
  else qual = T.map((t, i) => ({ i, h: t?.owner ? 1 : 0, a: t ? tAvg(lg, t) : 0 })).sort((x, y) => y.h - x.h || y.a - x.a).slice(0, q).map(x => x.i);
  const lvl = Math.round(qual.reduce((a, i) => a + tAvg(lg, T[i]), 0) / qual.length);
  const eu = E.euroClubs(c.seed, Sx, 8 - qual.length, lvl).map((t, k) => ({ ...t, idx: n + k }));
  const { groups, seq } = E.clDraw(c.seed, Sx, qual, eu.map(t => t.idx));
  return { qual, lvl, groups, seq, eu };
}
const nameAny = (lg, i, eu) => i < lg.cfg.n ? idxName(lg, i) : (eu.find(t => t.idx === i)?.name || 'Club europeo');
const whoAny = (lg, i, eu) => isHuman(lg, i) ? who(lg, i) : `<b>${esc(nameAny(lg, i, eu))}</b>${i >= lg.cfg.n ? '' : ' <i>(IA)</i>'}`;
async function ball(chat, teaser, reveal) {
  const m = await send(chat, teaser); await sleep(3500);
  if (m?.result?.message_id) await tg('editMessageText', { chat_id: chat, message_id: m.result.message_id, text: reveal, parse_mode: 'HTML', disable_web_page_preview: true });
  else await send(chat, reveal);
  await sleep(3500);
}
const BALL = ['🥁 Se mueve el bombo…', '🥁 Sale una bola…', '🥁 La mano inocente busca…', '🥁 Bola en la mano… se abre…', '🥁 Silencio en la sala…'];
async function clCeremony(lg, chat) {
  const Sx = lg.cfg.season, key = 's' + Sx + '-cl', ref = doc(db, 'ligas/' + lg.code + '/sorteos/' + key);
  let saved = (await getDoc(ref).catch(() => null))?.data(); saved = saved ? dec(saved) : null;
  const d = clCompute(lg);
  if (saved && saved.groups) { d.qual = saved.qual; d.lvl = saved.lvl; d.groups = saved.groups; d.eu = E.euroClubs(lg.cfg.seed, Sx, 8 - d.qual.length, d.lvl).map((t, k) => ({ ...t, idx: lg.cfg.n + k })); d.seq = [...d.qual, ...d.eu.map(t => t.idx)].map(t => ({ t, pot: t < lg.cfg.n ? 1 : 2, g: d.groups[0].includes(t) ? 0 : 1 })); }
  else await setDoc(ref, Object.fromEntries(Object.entries({ qual: d.qual, lvl: d.lvl, groups: d.groups, at: clDrawAt(lg), by: 'bot' }).map(([k, v]) => [k, JSON.stringify(v)])));
  const G = 'AB';
  await send(chat, `⭐ <b>SORTEO DE LA CHAMPIONS · EN DIRECTO</b>\n\n<b>Bombo 1 · vuestra liga</b>\n${d.qual.map(i => '• ' + whoAny(lg, i, d.eu)).join('\n')}\n\n<b>Bombo 2 · Europa</b>\n${d.eu.map(t => '• ' + esc(t.name)).join('\n')}\n\nDos grupos de 4. Los ganadores de grupo juegan la final. Empezamos 👇`);
  await sleep(6000);
  const placed = [[], []];
  for (const [k, x] of d.seq.entries()) {
    placed[x.g].push(x.t);
    let line = `${x.pot === 1 ? '🟡' : '🔵'} ${whoAny(lg, x.t, d.eu)} → <b>Grupo ${G[x.g]}</b>`;
    if (isHuman(lg, x.t)) { const mates = placed[x.g].filter(t => t !== x.t && isHuman(lg, t)); if (mates.length) line += `\n💥 ¡DERBI EN EL GRUPO ${G[x.g]}! ${mates.map(t => nick(lg, t)).join(' y ')} contra ${nick(lg, x.t)}. Esto se pone feo.`; else if (x.t < lg.cfg.n) line += `\n${pick(['😬 A ver qué le toca…', '🙏 Que no le caiga un gigante…', '👀 Atentos a sus rivales…'])}`; }
    await ball(chat, `${pick(BALL)}\n<i>Bola ${k + 1} de ${d.seq.length} · bombo ${x.pot}</i>`, line);
  }
  const H = d.qual.filter(i => isHuman(lg, i)), same = [0, 1].map(g => H.filter(i => d.groups[g].includes(i)));
  let tail = same.filter(a => a.length >= 2).map(a => `🔥 ${a.map(i => nick(lg, i)).join(' vs ')}: derbi europeo asegurado.`);
  if (!tail.length && H.length >= 2) tail.push(`🤝 ${H.map(i => nick(lg, i)).join(' y ')} en grupos distintos: solo os podéis ver en semis o en la final. Si llegáis.`);
  await send(chat, `📋 <b>ASÍ QUEDAN LOS GRUPOS</b>\n\n${d.groups.map((g, gi) => `<b>Grupo ${G[gi]}</b>\n${g.map(i => '• ' + whoAny(lg, i, d.eu)).join('\n')}`).join('\n\n')}\n\n${tail.join('\n')}${tail.length ? '\n' : ''}⭐ Primera jornada: ${dayName(dayAt(lg, 3))} a las ${hhmm(dayAt(lg, 3))}.\n${SITE}`);
}
async function cupCeremony(lg, chat) {
  const b = E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season), R = b.rounds, eu = [];
  await send(chat, `🏆 <b>SORTEO DE LA COPA · EN DIRECTO</b>\n\n${lg.cfg.n} equipos, eliminatoria a partido único. Si hay empate, penaltis.\nPrimera ronda: <b>${esc(E.cupRoundName(0, R))}</b>. Empezamos 👇`);
  await sleep(6000);
  for (const [k, [h, a]] of b.first.entries()) {
    if (h == null && a == null) continue;
    let line;
    if (h == null || a == null) line = `🎟️ ${whoAny(lg, h ?? a, eu)} pasa directo a la siguiente ronda. Qué suerte tienen algunos.`;
    else { line = `⚔️ ${whoAny(lg, h, eu)} 🆚 ${whoAny(lg, a, eu)}`;
      if (isHuman(lg, h) && isHuman(lg, a)) line += `\n💥 ¡DERBI A LA PRIMERA! ${nick(lg, h)} y ${nick(lg, a)}: uno se va a casa ya.`;
      else if (isHuman(lg, h) || isHuman(lg, a)) line += `\n${pick(['😏 Cruce asequible… o no.', '👀 Ojo, que la IA también muerde.', '🍀 Suerte, la va a necesitar.'])}`; }
    await ball(chat, `${pick(BALL)}\n<i>Cruce ${k + 1} de ${b.first.length}</i>`, line);
  }
  const H = []; b.first.forEach((p, k) => p.forEach(t => { if (t != null && isHuman(lg, t)) H.push({ t, k }); }));
  const meets = [];
  for (let x = 0; x < H.length; x++) for (let y = x + 1; y < H.length; y++) { const r = E.cupMeetRound(H[x].k, H[y].k); if (r > 0) meets.push(`🔮 ${nick(lg, H[x].t)} y ${nick(lg, H[y].t)} se cruzarían en <b>${esc(E.cupRoundName(r, R))}</b>.`); }
  await send(chat, `📋 <b>CUADRO DE LA COPA</b>\n\n${b.first.map(([h, a]) => h == null || a == null ? (h ?? a) == null ? '' : `• ${whoAny(lg, h ?? a, eu)} (pasa)` : `• ${whoAny(lg, h, eu)} 🆚 ${whoAny(lg, a, eu)}`).filter(Boolean).join('\n')}\n\n${meets.slice(0, 6).join('\n')}${meets.length ? '\n' : ''}🏆 ${esc(E.cupRoundName(0, R))}: ${dayName(cupAtR(lg, 0))} a las ${hhmm(cupAtR(lg, 0))}.\n${SITE}`);
  await sendCuadro(lg, chat, '📋 <b>El cuadro de la Copa</b>');
}
// imagen del cuadro de la copa (con los ganadores de las rondas ya jugadas)
function cuadroData2(lg) {
  const st = c2lg(lg), X = st.cup, S = lg.cfg.season;
  const tm = (i, win) => { if (i == null) return null; const t = teamsArr(lg)[i] || {}, h = isHuman(lg, i); return { name: t.name || 'Equipo', colors: t.colors, human: h, nick: h ? (mgr(lg, i) || '') : '', win }; };
  const fecha = (a, b) => new Date(a).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: TZ }) + (b ? ' y ' + new Date(b).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: TZ }) : '');
  const two = (ties, tw, R) => ({ date: fecha(R.r1.at, R.r2.at), matches: ties.map(([x, y], k) => [x === undefined ? null : tm(x, tw[k] === undefined ? undefined : tw[k] === x), y === undefined ? null : tm(y, tw[k] === undefined ? undefined : tw[k] === y)]) });
  const r16 = X.first.map(([x, y], s) => [tm(x, X.slotW[s] === undefined ? undefined : X.slotW[s] === x), y == null ? { name: 'Pasa directo', nick: '1.º/2.º la temporada pasada', colors: ['#1f2937', '#64748b'], human: false } : tm(y, X.slotW[s] === undefined ? undefined : X.slotW[s] === y)]);
  const qfT = [[X.slotW[0], X.slotW[1]], [X.slotW[2], X.slotW[3]], [X.slotW[4], X.slotW[5]], [X.slotW[6], X.slotW[7]]], qw = X.ties.qf.winners, sw = X.ties.sf.winners;
  const sfT = [[qw[0], qw[1]], [qw[2], qw[3]]], F = X.rounds[6], fp = F.pairs[0];
  return { titulo: 'CUADRO DE LA COPA', sub: (lg.cfg.name || 'LIGA DE AMIGOS').toUpperCase() + ' · TEMPORADA ' + S,
    rounds: [{ name: 'Octavos', date: fecha(X.rounds[0].at, X.rounds[1].at), matches: r16 }, { name: 'Cuartos', ...two(qfT, qw, X.ties.qf) }, { name: 'Semifinales', ...two(sfT, sw, X.ties.sf) }, { name: 'Final', date: fecha(F.at), matches: [[fp[0] == null ? null : tm(fp[0], X.champ == null ? undefined : X.champ === fp[0]), fp[1] == null ? null : tm(fp[1], X.champ == null ? undefined : X.champ === fp[1])]] }],
    pie: X.champ != null ? 'Campeón: ' + idxName(lg, X.champ) : 'Ida y vuelta · si el global empata, penaltis en la vuelta · final a partido único' };
}
function cuadroData(lg) {
  if (C2on(lg)) return cuadroData2(lg);
  const S = lg.cfg.season, b = E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + S), now = Date.now(), rounds = [];
  const tm = (i, win) => { if (i == null) return null; const t = teamsArr(lg)[i] || {}, h = isHuman(lg, i); return { name: t.name || 'Equipo', colors: t.colors, human: h, nick: h ? (mgr(lg, i) || '') : '', win }; };
  const fecha = t => new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }) + ' · ' + hhmm(t);
  let entrants = null, champ = null;
  for (let r = 0; r < b.rounds; r++) {
    const calc = r === 0 ? b.first : []; if (r > 0) for (let i = 0; i < entrants.length; i += 2) calc.push([entrants[i], entrants[i + 1]]);
    const doc = lg.cup['s' + S + '-r' + r], done = doc && doc.fin && now >= doc.at + LIVE, pairs = E.cupDocPairs(calc, doc);
    const winners = pairs.map(([h, a]) => { if (h == null && a == null) return null; if (h == null) return a; if (a == null) return h; if (!done || h === undefined || a === undefined) return undefined; const k = (doc.pairs || []).findIndex(p => p[0] === h && p[1] === a); return k >= 0 ? E.cupWinner(doc, k) : undefined; });
    rounds.push({ name: E.cupRoundName(r, b.rounds), date: fecha(doc ? doc.at : cupAtR(lg, r)), matches: pairs.map(([h, a], k) => [h === undefined ? null : tm(h, winners[k] === undefined ? undefined : winners[k] === h), a === undefined ? null : tm(a, winners[k] === undefined ? undefined : winners[k] === a)]) });
    entrants = winners; if (r === b.rounds - 1 && winners[0] != null && winners[0] !== undefined) champ = winners[0];
  }
  return { titulo: 'CUADRO DE LA COPA', sub: (lg.cfg.name || 'LIGA DE AMIGOS').toUpperCase() + ' · TEMPORADA ' + S, rounds, pie: champ != null ? 'Campeón: ' + (teamsArr(lg)[champ]?.name || '') : 'Eliminatorias a partido único · empate = penaltis' };
}
// clasificación de los grupos de la Champions (texto + imagen)
function groupsData2(lg, comp) {
  const st = c2lg(lg); if (!st) return null; const X = st[comp], n = lg.cfg.n;
  const tm = i => { if (i < n) { const t = teamsArr(lg)[i] || {}, h = isHuman(lg, i); return { name: t.name || 'Equipo', colors: t.colors, human: h, nick: h ? (mgr(lg, i) || '') : 'IA' }; } const e = st.all[i] || {}; return { name: e.name || 'Club europeo', colors: e.colors, human: false, nick: 'Europa' }; };
  return { jornada: X.rounds.filter(R => R.phase === 'g' && R.revealed).length, groups: X.tables.map(rows => rows.map(r => ({ ...tm(r.t), ...r }))) };
}
function groupsText2(lg, comp) {
  const g = groupsData2(lg, comp); if (!g) return '';
  return `\n\n<b>Grupos</b> (pasan los 2 primeros)\n` + g.groups.map((rows, gi) => `<i>Grupo ${'ABCD'[gi]}</i>\n` + rows.map((r, i) => `${i + 1}. ${r.human ? '<b>' : ''}${esc(r.name)} · ${r.pts} pts${r.human ? '</b>' : ''}`).join('\n')).join('\n');
}
async function sendGrupos2(lg, chat, comp, caption) { try { const g = groupsData2(lg, comp); if (!g) return; const buf = await renderNews('grupos', { titulo: comp === 'cl' ? 'GRUPOS CHAMPIONS' : 'GRUPOS EUROPA LEAGUE', sub: (lg.cfg.name || 'LIGA DE AMIGOS').toUpperCase() + ' · JORNADA ' + g.jornada + ' DE 6', groups: g.groups, pie: comp === 'cl' ? 'Pasan los 2 primeros a cuartos' : 'Pasan los 2 primeros a semis' }); await sendPhoto(chat, buf, caption); } catch (e) { console.warn('grupos', e.message); } }
function clGroupsData(lg) {
  const S = lg.cfg.season, n = lg.cfg.n, r0 = lg.cl['s' + S + '-r0'], sd = lg.sorteos['s' + S + '-cl'], src = r0 && r0.groups ? r0 : sd; if (!src || !src.groups) return null;
  const eu = src.qual ? E.euroClubs(lg.cfg.seed, S, 8 - src.qual.length, src.lvl) : [];
  const docs = [0, 1, 2].map(r => lg.cl['s' + S + '-r' + r]).filter(x => x && x.fin && x.m);
  const tm = i => { if (i < n) { const t = teamsArr(lg)[i] || {}, h = isHuman(lg, i); return { name: t.name || 'Equipo', colors: t.colors, human: h, nick: h ? (mgr(lg, i) || '') : 'IA' }; } const e = eu[i - n] || {}; return { name: e.name || 'Club europeo', colors: e.colors, human: false, nick: 'Europa' }; };
  return { jornada: docs.length, groups: src.groups.map(g => E.groupTable(g, docs).map(r => ({ ...tm(r.t), ...r }))) };
}
function clGroupsText(lg) {
  const g = clGroupsData(lg); if (!g) return '';
  return '\n\n<b>Grupos</b> (los 2 primeros pasan a semis: 1.º contra 2.º del otro grupo)\n' + g.groups.map((rows, gi) => `<i>Grupo ${'AB'[gi]}</i>\n` + rows.map((r, i) => `${i + 1}. ${r.human ? '<b>' : ''}${esc(r.name)} · ${r.pts} pts${r.human ? '</b>' : ''}`).join('\n')).join('\n');
}
async function sendGrupos(lg, chat, caption) { try { const g = clGroupsData(lg); if (!g) return; const buf = await renderNews('grupos', { titulo: 'GRUPOS CHAMPIONS', sub: (lg.cfg.name || 'LIGA DE AMIGOS').toUpperCase() + ' · JORNADA ' + g.jornada + ' DE 3', groups: g.groups, pie: g.jornada >= 3 ? 'Semis: 1.º A vs 2.º B · 1.º B vs 2.º A' : 'Los 2 primeros de cada grupo pasan a semis' }); await sendPhoto(chat, buf, caption); } catch (e) { console.warn('grupos', e.message); } }
// resumen completo: formato, liga, copa, champions y calendario de la temporada (texto + imágenes)
function calendarItems(lg) {
  const now = Date.now(), S = lg.cfg.season;
  return upcoming(lg).map(ev => {
    const d = lg[ev.k][ev.id], done = !!(d && d.fin && d.m), live = !done && now >= ev.at && now < ev.at + LIVE;
    let fx = [];
    if (ev.k === 'jor') fx = E.fixtures(lg.cfg.n, lg.cfg.seed + ':' + S)[ev.md - 1] || [];
    else if (d && d.pairs) fx = d.pairs;
    else if (ev.R) fx = ev.R.pairs;
    else if (ev.k === 'cup' && ev.id.endsWith('-r0')) fx = E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + S).first;
    else if (ev.k === 'cl') { const sd = lg.sorteos['s' + S + '-cl'] || lg.cl['s' + S + '-r0'], r = +ev.id.split('-r')[1]; if (sd && sd.groups && r < 3) fx = sd.groups.flatMap(g => E.CL_RR[r].map(([a, b]) => [g[a], g[b]])); }
    fx = fx.filter(p => p && p[0] != null && p[1] != null);
    const nm = i => i < lg.cfg.n ? idxName(lg, i) : idxName(lg, i, d);
    let lines = fx.filter(([h, a]) => isHuman(lg, h) || isHuman(lg, a)).map(([h, a]) => {
      let res = ''; if (done) { const k = d.m.findIndex(m => m.h === h && m.a === a); if (k >= 0) { const m = d.m[k], pn = m.hg === m.ag && d.pens && E.pensOf(d, k); res = `${m.hg}-${m.ag}${pn ? ` (p ${pn[0]}-${pn[1]})` : ''}`; } }
      if (done && d.agg) { const k = d.m.findIndex(m => m.h === h && m.a === a), g = k >= 0 && d.agg[k]; if (g) res += ` · gl ${d.m[k].hg + g[0]}-${d.m[k].ag + g[1]}`; }
      return { txt: `${nm(h)} vs ${nm(a)}`, hum: true, derby: isHuman(lg, h) && isHuman(lg, a), res };
    });
    if (!lines.length && ev.R) lines = [{ txt: ev.R.ready ? 'Sin equipos de amigos' : 'Por decidir (según la ronda anterior)', hum: false }];
    if (!lines.length) lines = [{ txt: ev.k === 'cl' && /-r[34]$/.test(ev.id) ? (ev.id.endsWith('-r3') ? '1.º A vs 2.º B · 1.º B vs 2.º A' : 'Ganadores de las semis') : ev.k === 'cup' ? 'Por decidir (según la ronda anterior)' : 'Sin equipos de amigos', hum: false }];
    const mine = lines.some(l => l.hum);
    return { at: ev.at, dia: new Date(ev.at).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }), hora: hhmm(ev.at), ico: ev.comp ? LBL2[ev.comp] : label[ev.k], name: ev.name, done, live, mine, lines };
  });
}
async function sendResumen(lg, chat, intro) {
  try {
    if (intro) await send(chat, intro);
    const md = seasonDocs(lg).length, sub = (lg.cfg.name || 'LIGA DE AMIGOS').toUpperCase() + ' · TEMPORADA ' + lg.cfg.season;
    if (md) { const n = NEWS.clasificacion(lg, md); if (n) { await publishNews(chat, n); await sleep(2500); } }
    await sendCuadro(lg, chat, '🏆 <b>Copa</b> · así está el cuadro'); await sleep(2500);
    if (C2on(lg)) { for (const comp of ['cl', 'el']) { const X = c2lg(lg)[comp]; if (X.drawn) { await sendGrupos2(lg, chat, comp, `${LBL2[comp]} <b>${comp === 'cl' ? 'Champions' : 'Europa League'}</b> · grupos (pasan los 2 primeros)`); await sleep(2500); } } }
    else if (clGroupsData(lg)) { await sendGrupos(lg, chat, '⭐ <b>Champions</b> · grupos (pasan los 2 primeros a semis)'); await sleep(2500); }
    // calendario troceado en imágenes que quepan (alto aproximado por tarjeta)
    const items = calendarItems(lg), pages = []; let cur = [], h = 0;
    for (const it of items) { const ih = 92 + 33 * it.lines.length; if (h + ih > 1090 && cur.length) { pages.push(cur); cur = []; h = 0; } cur.push(it); h += ih; }
    if (cur.length) pages.push(cur);
    for (let i = 0; i < pages.length; i++) {
      const buf = await renderNews('calendario', { titulo: 'CALENDARIO', sub: sub + (pages.length > 1 ? ` · ${i + 1}/${pages.length}` : ''), items: pages[i] });
      await sendPhoto(chat, buf, i === 0 ? '🗓️ <b>Calendario de la temporada</b> · liga, Copa y Champions (resultados de los amigos incluidos)' : ''); await sleep(2500);
    }
  } catch (e) { console.warn('resumen', e.message); }
}
/* ---------- tutorial (fijado) y bienvenida ---------- */
function tutorialText(lg) {
  const c = lg.cfg, liga = esc(c.name || 'la liga'), hL = esc(c.hour || '21:00'), hC = hhmm(dayAt(lg, 1)), code = esc(lg.code);
  return `📘 <b>CÓMO SE JUEGA · ${liga.toUpperCase()}</b>

🎯 <b>El objetivo</b>
Eres el míster de un club de fútbol. Gana la <b>liga</b> a tus amigos, levanta la <b>Copa</b> y la <b>Champions</b>, y convierte tu campo de regional en un estadio de primera.

🚀 <b>Cómo entrar (2 minutos)</b>
1. Abre ${SITE} en <b>Safari o Chrome</b> (no dentro de Telegram) y entra con tu cuenta de Google.
2. Únete con el código <code>${code}</code> y elige un equipo libre (los que pone «IA»). Ese club pasa a ser tuyo.
3. En el móvil: Compartir → <b>«Añadir a pantalla de inicio»</b> y lo tienes como una app.

📅 <b>Calendario</b>
• ⚽ <b>Liga:</b> un partido cada día a las <b>${hL}</b>.
• 🏆 <b>Copa</b>, ⭐ <b>Champions</b> y 🟠 <b>Europa League</b> a las <b>${hC}</b>, a ida y vuelta (si el global empata, penaltis en la vuelta); las finales, a partido único. Al final, 🏅 <b>Supercopa</b>.
• Si no te conectas, tu equipo juega igual con tu última alineación.

🔴 <b>Partidos en directo</b>
• Duran unos <b>9 minutos</b> y todos veis lo mismo a la vez: el resultado se decide mientras se juega.
• Si lo ves en directo tu equipo rinde <b>+6 %</b> y tiene <b>+12 % de posesión</b>; cada cambio de verdad (sustitución, puesto, táctica o formación) le da otro <b>+6 %</b> durante 15 min. Con el botón <b>CAMBIOS</b> haces sustituciones (máx. 5), intercambias puestos y cambias la táctica. Verás si tu rival está conectado.
• <b>No hay empates:</b> se decide en penaltis. Si estás conectado los tiras y paras tú (8 segundos para elegir; si no eliges, sale un tiro malo).
• Ganar = <b>3 puntos</b>, perder = 0.

👕 <b>Tu equipo</b>
• <b>Equipo → Alineación:</b> once, formación, mentalidad, presión y estilo.
• Cada jugador tiene su posición y algunas <b>secundarias</b> (en gris). En ellas rinde al 100 %; fuera de sitio, menos.
• Cada partido cansa (≈25 %) y se recupera ≈18 % al día: <b>rota</b> o llegarán fundidos.
• Entrena cada día para subir la media.

💰 <b>Mercado y club</b>
• Subastas diarias (1 💎 por puja), jugadores libres, sobres y ofertas de la IA por tus estrellas.
• <b>Héroe</b> cada 3 días y <b>Leyenda</b> los domingos a las 20:00.
• Ruleta diaria gratis.
• En <b>Club</b> amplías el estadio, pones precio a la entrada y construyes tienda, bares, centro médico…
• Los 💎 tokens curan lesiones y recuperan forma.

🔥 <b>Entre amigos</b>
• Ganar un <b>derbi</b> a un amigo da prima doble y el doble de tokens.
• <b>Champions:</b> 8 de vuestra liga y 8 europeos en 4 grupos de 4; pasan los 2 primeros a cuartos. <b>Europa League:</b> el resto, en 2 grupos; pasan los 2 primeros a semis. Los campeones juegan la <b>Supercopa</b>.
• Las lesiones cuentan en todas las competiciones; las tarjetas, solo en la suya.

🤖 <b>Comandos del bot</b>
/proximos próximos partidos · /tabla clasificación · /resumen todo en imágenes · /noticias · /pique · /tutorial esta guía

¿Dudas? Preguntad en el grupo. ¡Suerte, míster! ⚽`;
}
async function sendTutorial(lg, chat, { pin = false } = {}) {
  try {
    const buf = await renderNews('aviso', { kicker: 'BIENVENIDO, MÍSTER', titulo: 'Cómo se juega', color: '#14532d', lines: ['Gana la liga, la Copa y la Champions a tus amigos', 'Un partido de liga cada día a las ' + (lg.cfg.hour || '21:00'), 'Míralo en directo: +6 % de rendimiento y tiras tú los penaltis', 'Ficha, entrena y haz crecer tu estadio'], steps: ['Abre el enlace en Safari o Chrome y entra con Google', 'Únete con el código ' + lg.code + ' y elige un equipo libre', 'Pon tu alineación y mira el partido en directo'], pie: '📘 Toda la guía, justo debajo · /tutorial' });
    await sendPhoto(chat, buf, '');
  } catch (e) { console.warn('tutorial img', e.message); }
  const r = await send(chat, tutorialText(lg));
  const id = r && r.ok && r.result && r.result.message_id;
  if (id && pin) {
    const pr = await tg('pinChatMessage', { chat_id: chat, message_id: id, disable_notification: true });
    if (pr && pr.ok) { ST.leagues[lg.code].tuto = id; save(); } else await send(chat, '⚠️ No he podido fijar el tutorial: hacedme <b>administrador</b> del grupo con permiso para <b>fijar mensajes</b> y escribid /tutorial otra vez.');
  }
  return id;
}
async function welcome(lg, chat, users) {
  const names = users.filter(u => !u.is_bot).map(u => esc(u.first_name || u.username || 'míster')); if (!names.length) return;
  const tid = ST.leagues[lg.code]?.tuto;
  const txt = `👋 ¡Bienvenido${names.length > 1 ? 's' : ''}, <b>${names.join(', ')}</b>, a <b>${esc(lg.cfg.name || 'la liga')}</b>!\n\nAquí jugamos una liga de fútbol entre amigos: cada uno lleva su club. Para empezar:\n1. Abre ${SITE} en Safari o Chrome y entra con Google.\n2. Únete con el código <code>${esc(lg.code)}</code> y elige un equipo libre.\n\n📘 ${tid ? 'Tienes la guía completa en el mensaje fijado (o escribe /tutorial).' : 'Te dejo la guía completa justo aquí 👇'}`;
  const r = await tg('sendMessage', { chat_id: chat, text: txt, parse_mode: 'HTML', disable_web_page_preview: true, ...(tid ? { reply_to_message_id: tid, allow_sending_without_reply: true } : {}) });
  if (!tid) await sendTutorial(lg, chat, { pin: true });
  return r;
}
async function sendCuadro(lg, chat, caption) { try { const buf = await renderNews('cuadro', cuadroData(lg)); await sendPhoto(chat, buf, caption); } catch (e) { console.warn('cuadro', e.message); } }
const cupAtR = (lg, r) => { const R = cupRounds(lg), T = total(lg), step = 4 * R <= T - 3 ? 4 : 2; return dayAt(lg, Math.min(T, 4 + step * r)); };
const running = {};
function drawTick(lg, chat, now) {
  if (C2on(lg)) return drawTick2(lg, chat, now);
  const S = lg.cfg.season, list = [{ k: 'cup', at: cupDrawAt(lg), name: 'la Copa', ico: '🏆', run: cupCeremony, done: !!lg.cup['s' + S + '-r0'] }];
  if (clOn(lg)) list.push({ k: 'cl', at: clDrawAt(lg), name: 'la Champions', ico: '⭐', run: clCeremony, done: !!lg.cl['s' + S + '-r0'] || !!lg.sorteos['s' + S + '-cl'] });
  for (const x of list) {
    if (x.done && !running[lg.code + x.k]) continue;
    const dt = x.at - now, id = lg.code + ':draw:' + x.k + ':s' + S;
    if (dt <= 8 * 3600000 && dt > 15 * 60000) once(id + ':ann', () => send(chat, `${x.ico}🎱 <b>Hoy a las ${hhmm(x.at)}: sorteo de ${x.name} EN DIRECTO</b> aquí en el grupo.\nNo vale mirar en el juego: los cruces se desvelan cuando acabe. Traed palomitas 🍿`));
    if (dt <= 10 * 60000 && dt > 60000) once(id + ':10', () => send(chat, `⏳ En 10 minutos, sorteo de ${x.name}. Id preparando las excusas.`));
    if (dt <= 0 && dt > -10 * 60000 && !x.done) once(id + ':run', () => { running[lg.code + x.k] = 1; x.run(lg, chat).catch(e => console.warn('sorteo', e.message)).finally(() => { delete running[lg.code + x.k]; }); });
  }
}


function drawTick2(lg, chat, now) {
  const S = lg.cfg.season, st = c2lg(lg); if (!st) return;
  const list = [
    { k: 'cl', at: st.cl.drawAt, name: 'la Champions', ico: '⭐', run: (l, c) => groupCeremony(l, c, 'cl'), done: !!st.cl.rounds[0].doc || !!lg.sorteos['s' + S + '-cl'] },
    { k: 'el', at: st.el.drawAt, name: 'la Europa League', ico: '🟠', run: (l, c) => groupCeremony(l, c, 'el'), done: !!st.el.rounds[0].doc || !!lg.sorteos['s' + S + '-el'] },
    { k: 'cup', at: st.cup.drawAt, name: 'la Copa', ico: '🏆', run: cupCeremony2, done: !!st.cup.rounds[0].doc || !!lg.sorteos['s' + S + '-copa'] }];
  for (const x of list) {
    if (x.done && !running[lg.code + x.k]) continue;
    const dt = x.at - now, id = lg.code + ':draw:' + x.k + ':s' + S;
    if (dt <= 8 * 3600000 && dt > 15 * 60000) once(id + ':ann', () => send(chat, `${x.ico}🎱 <b>Hoy a las ${hhmm(x.at)}: sorteo de ${x.name} EN DIRECTO</b> aquí en el grupo.\nNo vale mirar en el juego: los cruces se desvelan cuando acabe. Traed palomitas 🍿`));
    if (dt <= 10 * 60000 && dt > 60000) once(id + ':10', () => send(chat, `⏳ En 10 minutos, sorteo de ${x.name}. Id preparando las excusas.`));
    if (dt <= 0 && dt > -10 * 60000 && !x.done) once(id + ':run', () => { running[lg.code + x.k] = 1; x.run(lg, chat).catch(e => console.warn('sorteo', e.message)).finally(() => { delete running[lg.code + x.k]; }); });
  }
}
const encDoc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));
async function saveDraw(lg, key, data) {
  const ref = doc(db, 'ligas/' + lg.code + '/sorteos/' + key);
  let saved = (await getDoc(ref).catch(() => null))?.data(); saved = saved ? dec(saved) : null;
  if (!saved) { await setDoc(ref, encDoc({ ...data, by: 'bot' })); lg.sorteos[key] = { ...data }; }
  else lg.sorteos[key] = saved;
  lg._c2 = null; return c2lg(lg);
}
// Champions (4 grupos) y Europa League (2 grupos): un bombo por puesto del grupo
async function groupCeremony(lg, chat, comp) {
  const Sx = lg.cfg.season; let st = c2lg(lg), X = st[comp];
  st = await saveDraw(lg, 's' + Sx + '-' + comp, { qual: X.qual, lvl: X.lvl, groups: X.groups, at: X.drawAt }); X = st[comp];
  const eu = st.euro, G = 'ABCD', nm = comp === 'cl' ? 'CHAMPIONS' : 'EUROPA LEAGUE', ico = comp === 'cl' ? '⭐' : '🟠', NG = X.groups.length;
  const seq = []; for (let p = 0; p < 4; p++) for (let g = 0; g < NG; g++) seq.push({ t: X.groups[g][p], pot: p + 1, g });
  const pots = [0, 1, 2, 3].map(p => X.groups.map(g => g[p]));
  await send(chat, `${ico} <b>SORTEO DE LA ${nm} · EN DIRECTO</b>\n\n${pots.map((pt, i) => `<b>Bombo ${i + 1}</b>\n${pt.map(t => '• ' + whoAny(lg, t, eu)).join('\n')}`).join('\n\n')}\n\n${NG} grupos de 4 a ida y vuelta. Pasan los 2 primeros a ${comp === 'cl' ? 'cuartos' : 'semis'} (eliminatorias a ida y vuelta) y la final es a partido único. Empezamos 👇`);
  await sleep(6000);
  const placed = X.groups.map(() => []);
  for (const [k, x] of seq.entries()) {
    placed[x.g].push(x.t);
    let line = `${['🟡', '🔵', '🟢', '🟣'][x.pot - 1]} ${whoAny(lg, x.t, eu)} → <b>Grupo ${G[x.g]}</b>`;
    if (isHuman(lg, x.t)) { const mates = placed[x.g].filter(t => t !== x.t && isHuman(lg, t)); if (mates.length) line += `\n💥 ¡DERBI EN EL GRUPO ${G[x.g]}! ${mates.map(t => nick(lg, t)).join(' y ')} contra ${nick(lg, x.t)}, ida y vuelta.`; else line += `\n${pick(['😬 A ver qué le toca…', '🙏 Que no le caiga un gigante…', '👀 Atentos a sus rivales…'])}`; }
    await ball(chat, `${pick(BALL)}\n<i>Bola ${k + 1} de ${seq.length} · bombo ${x.pot}</i>`, line);
  }
  const first = X.rounds[0];
  await send(chat, `📋 <b>ASÍ QUEDAN LOS GRUPOS DE LA ${nm}</b>\n\n${X.groups.map((g, gi) => `<b>Grupo ${G[gi]}</b>\n${g.map(i => '• ' + whoAny(lg, i, eu)).join('\n')}`).join('\n\n')}\n\n${ico} Primera jornada: ${dayName(first.at)} a las ${hhmm(first.at)}.\n${SITE}`);
}
async function cupCeremony2(lg, chat) {
  const Sx = lg.cfg.season; let st = c2lg(lg), X = st.cup;
  st = await saveDraw(lg, 's' + Sx + '-copa', { byes: X.byes, first: X.first, at: X.drawAt }); X = st.cup;
  const eu = [];
  await send(chat, `🏆 <b>SORTEO DE LA COPA · EN DIRECTO</b>\n\n${lg.cfg.n} equipos. ${X.byes.map(t => whoAny(lg, t, eu)).join(' y ')} pasan directos a cuartos por ser los 2 primeros de la temporada pasada.\nOctavos, cuartos y semis a ida y vuelta (si el global empata, penaltis en la vuelta); la final, a partido único. Empezamos 👇`);
  await sleep(6000);
  const ties = X.first.map((p, s) => ({ p, s })).filter(x => x.p[0] != null && x.p[1] != null);
  for (const [k, { p: [x, y] }] of ties.entries()) {
    let line = `⚔️ ${whoAny(lg, x, eu)} 🆚 ${whoAny(lg, y, eu)}\n<i>Ida en casa de ${esc(idxName(lg, y))}, vuelta en casa de ${esc(idxName(lg, x))}</i>`;
    if (isHuman(lg, x) && isHuman(lg, y)) line += `\n💥 ¡DERBI EN OCTAVOS! ${nick(lg, x)} y ${nick(lg, y)}: uno se va a casa ya.`;
    else if (isHuman(lg, x) || isHuman(lg, y)) line += `\n${pick(['😏 Cruce asequible… o no.', '👀 Ojo, que la IA también muerde.', '🍀 Suerte, la va a necesitar.'])}`;
    await ball(chat, `${pick(BALL)}\n<i>Eliminatoria ${k + 1} de ${ties.length}</i>`, line);
  }
  const H = []; X.first.forEach((p, s) => p.forEach(t => { if (t != null && isHuman(lg, t)) H.push({ t, s }); }));
  const meets = [], RN = ['Octavos', 'Cuartos', 'Semifinales', 'Final'];
  for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) { const r = E.cupMeetRound(H[a].s * 2, H[b].s * 2); if (r > 1) meets.push(`🔮 ${nick(lg, H[a].t)} y ${nick(lg, H[b].t)} se cruzarían en <b>${RN[r - 1]}</b>.`); }
  const r0 = X.rounds[0];
  await send(chat, `📋 <b>CUADRO DE LA COPA</b>\n\n${X.first.map(([x, y]) => y == null ? `• ${whoAny(lg, x, eu)} (a cuartos)` : `• ${whoAny(lg, x, eu)} 🆚 ${whoAny(lg, y, eu)}`).join('\n')}\n\n${meets.slice(0, 6).join('\n')}${meets.length ? '\n' : ''}🏆 Octavos (ida): ${dayName(r0.at)} a las ${hhmm(r0.at)}.\n${SITE}`);
  await sendCuadro(lg, chat, '📋 <b>El cuadro de la Copa</b>');
}

/* ---------- noticias en imagen ---------- */
const who2 = (lg, i) => `${idxName(lg, i)}${mgr(lg, i) ? ' (' + mgr(lg, i) + ')' : ''}`;
const NEWS = createNews({ E, teamsArr, idxName, isHuman, nick, mgr, seasonDocs, tableOf, streak, h2h, scorers, humansIdx });
function derbyPairs(lg, ev) { const fx = E.fixtures(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season)[ev.md - 1] || []; return fx.filter(([h, a]) => isHuman(lg, h) && isHuman(lg, a)); }
function newsAfter(lg, chat, k, id, d) {
  if (!humansIdx(lg).length || !NEWS.mainStory(lg, d)) return;
  if (k === 'jor') {
    queueNews(chat, () => NEWS.portada(lg, d), 60000);
    const md = d.md, opts = [];
    const late = d.m.some(m => (isHuman(lg, m.h) || isHuman(lg, m.a)) && (m.ev || []).some(e => e.t === 'gol' && e.m >= 80 && [m.hg, m.ag][e.s] >= [m.hg, m.ag][1 - e.s]));
    if (late) opts.push({ p: 9, f: () => NEWS.radio(lg, d) });
    opts.push({ p: 5 + Math.random() * 4, f: () => NEWS.notas(lg, d) });
    opts.push({ p: 4 + Math.random() * 4, f: () => NEWS.chat(lg, d) });
    opts.push({ p: 6 + Math.random() * 3, f: () => NEWS.comunicado(lg, d) });
    if (md >= 3) opts.push({ p: 3 + Math.random() * 5, f: () => NEWS.expectativa(lg, d) });
    opts.push({ p: 2 + Math.random() * 5, f: () => NEWS.onceIdeal(lg, d) });
    if (md % 3 === 0) opts.push({ p: 7, f: () => NEWS.clasificacion(lg, md) });
    if (md % 4 === 2) opts.push({ p: 6, f: () => NEWS.tierlist(lg, md) });
    // se prueban por prioridad; salen como mucho 2 extra (los que no aplican devuelven null)
    const order = opts.sort((a, b) => b.p - a.p);
    let sent = 0;
    queueNews(chat, async () => { for (const o of order) { if (sent >= 2) break; const n = await o.f(); if (n) { sent++; await publishNews(chat, n); if (sent < 2) await sleep(60000); } } return null; }, 30000);
  } else {
    const R = k === 'cup' ? E.cupBracket(lg.cfg.n, lg.cfg.seed + ':' + lg.cfg.season).rounds : 5, r = +String(id).split('-r')[1], final = r === R - 1;
    const comp = k === 'cup' ? (final ? 'Final de Copa' : 'Copa') : (final ? 'Final de la Champions' : 'Champions');
    const rn = k === 'cup' ? E.cupRoundName(r, R) : r < 3 ? 'jornada ' + (r + 1) : r === 3 ? 'semifinales' : 'final';
    queueNews(chat, () => NEWS.portada(lg, d, { comp: final ? comp : comp + ' · ' + rn }), 60000);
    if (!final && Math.random() < .5) queueNews(chat, () => NEWS.radio(lg, { ...d, md: comp }), 4 * 60000);
  }
}
async function dailyNews(lg) {
  const md = seasonDocs(lg).length, H = humansIdx(lg); if (!H.length) return null;
  const opts = [() => NEWS.encuesta(lg)];
  // rumor: un equipo de amigos se interesa por una estrella de otro equipo
  opts.push(() => { const from = pick(H), pool = []; teamsArr(lg).forEach((t, i) => { if (i === from || !t) return; (t.squad || []).forEach(pid => { const o = E.ovr(pid, lg.cfg.season, t.xp?.[pid] || 0); if (o >= 80) pool.push({ pid, i, o, v: E.pval(pid, lg.cfg.season, t.xp?.[pid] || 0) }); }); });
    if (!pool.length) return null; const x = pick(pool.sort((a, b) => b.o - a.o).slice(0, 12)); return NEWS.bombazo(lg, { tipo: 'rumor', from, to: x.i, pid: x.pid, price: Math.round(x.v * (1 + Math.random() * .5) * 10) / 10 }); });
  if (md >= 2) opts.push(() => NEWS.tierlist(lg, md), () => NEWS.clasificacion(lg, md));
  for (let tries = 0; tries < 4; tries++) { const n = await pick(opts)(); if (n) return n; }
  return null;
}
async function setGroqKey(msg, raw) {
  const chat = msg.chat.id, from = msg.from?.id;
  if (msg.chat.type !== 'private') { tg('deleteMessage', { chat_id: chat, message_id: msg.message_id }); return send(chat, '🔐 La clave se manda por privado al bot, no en el grupo. He intentado borrar tu mensaje; por si acaso, crea una clave nueva en Groq.'); }
  tg('deleteMessage', { chat_id: chat, message_id: msg.message_id });
  if (ST.groqOwner && ST.groqOwner !== from) return send(chat, 'Solo quien configuró la clave la puede cambiar.');
  if (raw === 'borrar') { ST.groq = null; save(); setAIKey(null); return send(chat, 'Clave borrada. Las noticias usarán textos de reserva.'); }
  if (!raw || !/^gsk_[A-Za-z0-9]{20,}$/.test(raw)) return send(chat, 'Mándamela así: <code>/clave gsk_...</code> (la clave de console.groq.com).');
  const ok = await testKey(raw);
  if (ok === false) return send(chat, '❌ Groq dice que esa clave no es válida. Revisa que la has copiado entera.');
  ST.groq = raw; ST.groqOwner = from; save(); setAIKey(raw);
  send(chat, `✅ Clave guardada${ok ? ' y comprobada' : ''}. He borrado tu mensaje. Ya escribo las noticias con IA.\nPrueba <code>/noticia</code> en el grupo.`);
}


/* ---------- subastas ---------- */
const AUC_TAG = { estrella: '⭐ Crack', titular: 'Titular', joven: '🌱 Promesa', veterano: 'Veterano', ganga: '💸 Ganga', ia: '🤖 Vende la IA' };
const durTxt = m => m >= 60 ? (m / 60) + ' h' : m + ' min';
function pInfo(lg, a) {
  const p = E.player(a.pid), t = a.seller ? lg.teams[a.seller] : null;
  return { p, ovr: E.ovr(a.pid, lg.cfg.season, t?.xp?.[a.pid] || 0), age: E.age(p, lg.cfg.season) };
}

/* ---------- leyendas y héroes ---------- */
const ESP_TXT = { ley: 'Leyenda', her: 'Héroe' };
const espCardData = pid => { const p = E.player(pid); return { name: p.name, pos: p.pos, o: p.base, nat: p.nat, fig: p.fig, esp: p.esp, flag: ctx.FLAGS && ctx.FLAGS[p.nat] ? `<svg viewBox="0 0 30 20">${ctx.FLAGS[p.nat]}</svg>` : '' }; };
function espAucNews(lg, chat, id, a, x) {
  const k = E.espOf(a.pid); if (!k) return false;
  once(lg.code + ':espauc:' + id, () => {
    send(chat, k === 'ley'
      ? `🏆✨ <b>¡SUBASTA DE LEYENDA!</b>\n\n<b>${esc(x.p.name)}</b> (${x.p.pos}, <b>${x.p.base}</b> de media) sale a subasta hasta mañana a las <b>${hhmm(a.ends)}</b>.\nSalida: <b>${fmtM(a.min)}</b> · cada puja cuesta <b>2 tokens</b> · la IA no puja: solo vosotros.\nEl que va último entre los amigos paga un 10% menos si gana.\nMáximo 2 leyendas por plantilla. ${SITE}`
      : `⭐ <b>SUBASTA DE HÉROE</b>: <b>${esc(x.p.name)}</b> (${x.p.pos}, ${x.p.base} de media) hasta mañana a las ${hhmm(a.ends)}. Salida ${fmtM(a.min)}. La IA no puja. ${SITE}`);
    queueNews(chat, async () => ({ kind: 'carta', caption: (k === 'ley' ? '🏆 Subasta de leyenda: ' : '⭐ Subasta de héroe: ') + x.p.name, data: { k, tag: k === 'ley' ? 'SUBASTA DE LEYENDA' : 'SUBASTA DE HÉROE', title: `${esc(x.p.name.split(' ').slice(-1)[0])} <em>sale a subasta</em>`, sub: `Salida ${fmtM(a.min)} · hasta mañana a las ${hhmm(a.ends)}`, cards: [espCardData(a.pid)], foot: k === 'ley' ? 'Puja en <b>Mercado → Subastas</b> · 2 tokens por puja' : 'Puja en <b>Mercado → Subastas</b>' } }), 4000);
  });
  return true;
}
function announceEsp(code) {
  const chat = chatOf(code); if (!chat) return;
  once(code + ':ann:esp', () => {
    send(chat, `🏆 <b>NOVEDAD: LLEGAN LAS LEYENDAS Y LOS HÉROES</b>\n\nCartas especiales con los mejores de la historia: Pelé, Maradona, Ronaldo, Zidane, Ronaldinho, Maldini, Puyol, Ribéry… (Leyendas, 88-96 de media) y Hazard, Tévez, Yaya Touré, Robben, Villa… (Héroes, 84-89).\n\n🏆 <b>Subasta de leyenda</b>: cada domingo a las 20:00, durante 24 h. Salida 60 M€, 2 tokens por puja. El último de los amigos en la liga paga un 10% menos.\n⭐ <b>Subasta de héroe</b>: cada 3 días a las 12:00. Salida 30 M€.\n🥇 <b>Sobre de oro</b>: 3% de héroe y 0,5% de leyenda.\n👑 <b>Campeón de liga</b>: elige una leyenda entre 3. <b>Campeón de Champions</b>: un héroe.\n\nNormas: la IA no puja por ellas, no se pueden liberar ni vender a la IA, no bajan de media con la edad y máximo 2 leyendas y 3 héroes por plantilla. ${SITE}`);
    queueNews(chat, async () => ({ kind: 'carta', caption: '🏆 Novedad: Leyendas y Héroes', data: { k: 'ley', tag: 'NOVEDAD', title: 'Leyendas <em>y Héroes</em>', sub: 'Los mejores de la historia llegan a la liga', cards: ['her-3', 'ley-1', 'ley-33'].map(espCardData), foot: 'Leyenda cada <b>domingo a las 20:00</b> · Héroe cada <b>3 días</b>' } }), 5000);
  });
}
function aucNews(lg, type, id, a) {
  const chat = chatOf(lg.code); if (!chat || !a || !a.pid || !lg.cfg) return;
  const prev = lg.aucPrev[id]; lg.aucPrev[id] = a;
  const seller = a.seller ? lg.teams[a.seller] : null, sHum = !!seller?.owner, x = pInfo(lg, a);
  const fresh = (a.t || 0) > lg.boot - 60000;
  if (type === 'added' && a.status === 'open' && fresh) {
    if (/^esp-/.test(id) && espAucNews(lg, chat, id, a, x)) return;
    if (sHum) once(lg.code + ':auc:' + id, () => send(chat, `🔨 <b>SUBASTA</b> · ${who(lg, seller.idx)} subasta a <b>${esc(x.p.name)}</b> (${x.p.pos}, ${x.ovr} de media, ${x.age} años)\nPrecio de salida: <b>${fmtM(a.min)}</b> · termina a las <b>${hhmm(a.ends)}</b>${a.mins ? ' (' + durTxt(a.mins) + ')' : ''}\n¡A pujar! ${SITE}`));
    if (/^auto-.*-0$/.test(id)) once(lg.code + ':mkt:' + id, () => setTimeout(() => {
      const day = id.replace(/-0$/, '-'), list = Object.entries(lg.auc).filter(([k, v]) => k.startsWith(day) && v.status === 'open').map(([, v]) => v);
      if (!list.length) return;
      const lines = list.sort((u, v) => pInfo(lg, v).ovr - pInfo(lg, u).ovr).slice(0, 8).map(v => { const y = pInfo(lg, v); return `• ${AUC_TAG[v.kind] || 'Libre'} · <b>${esc(y.p.name)}</b> ${y.p.pos} ${y.ovr} (${y.age} años) · desde ${fmtM(v.min)}`; });
      send(chat, `🛒 <b>MERCADO DEL DÍA</b> · ${list.length} subastas hasta las ${hhmm(list[0].ends)}\n\n${lines.join('\n')}\n\nCada puja cuesta 1 token. ${SITE}`);
    }, 8000));
  }
  if (type === 'modified' && prev && a.status === 'open') {
    const top = b => (b || []).reduce((m, z) => (!m || z.amt > m.amt ? z : m), null), t1 = top(a.bids), t0 = top(prev.bids);
    if (t1 && t0 && t1.team !== t0.team && lg.teams[t1.team]?.owner && lg.teams[t0.team]?.owner)
      once(lg.code + ':outbid:' + id + ':' + (a.bids || []).length, () => send(chat, `⚔️ ${who(lg, lg.teams[t1.team].idx)} supera la puja de ${who(lg, lg.teams[t0.team].idx)} por <b>${esc(x.p.name)}</b>: ${fmtM(t1.amt)}. Termina a las ${hhmm(a.ends)}.`));
  }
  if (type === 'modified' && prev && prev.status === 'open' && a.status !== 'open' && /^esp-/.test(id)) {
    const w = a.winner ? lg.teams[a.winner] : null, k = E.espOf(a.pid);
    once(lg.code + ':espend:' + id, () => send(chat, w ? `${k === 'ley' ? '🏆✨' : '⭐'} <b>¡${esc(x.p.name)} ya tiene dueño!</b> ${who(lg, w.idx)} se lo lleva por <b>${fmtM(a.price)}</b>. El resto, a llorar al muro 😏` : `🤷 Nadie se ha llevado a <b>${esc(x.p.name)}</b>. Volverá a salir otra vez.`));
    return;
  }
  if (type === 'modified' && prev && prev.status === 'open' && a.status !== 'open' && sHum) {
    const w = a.winner ? lg.teams[a.winner] : null;
    once(lg.code + ':aucend:' + id, () => send(chat, w ? `✅ <b>${esc(x.p.name)}</b> se va de ${who(lg, seller.idx)} a ${w.owner ? who(lg, w.idx) : '<b>' + esc(w.name) + '</b> (IA)'} por <b>${fmtM(a.price)}</b>.` : `🤷 Nadie ha pujado por <b>${esc(x.p.name)}</b>. Se queda en ${who(lg, seller.idx)}.`));
  }
}


/* ---------- sobres ---------- */
const PACK_N = { bronce: 'Sobre Bronce', plata: 'Sobre Plata', oro: 'Sobre Oro', icono: 'Sobre Icono' };
function packNews(lg, id, x) {
  const chat = chatOf(lg.code); if (!chat || !x || !x.t || x.t < lg.boot - 60000 || !lg.cfg) return;
  const t = lg.teams[x.team]; if (!t) return;
  const ps = (x.premios || []).filter(p => p.k === 'jugador'), best = ps.sort((a, b) => b.o - a.o)[0];
  if (!(x.tipo === 'oro' || x.tipo === 'icono' || (best && best.o >= 84))) return;
  once(lg.code + ':pack:' + id, () => {
    const desc = (x.premios || []).map(p => p.k === 'jugador' ? `${p.tag === 'crack' ? '💎' : '⭐'} <b>${esc(E.player(p.pid).name)}</b> (${p.o})` : p.k === 'dinero' ? `💰 ${fmtM(p.v)}` : p.k === 'tokens' ? `💎 ${p.v} tokens` : '🎟️ bono').join(' · ');
    const crack = ps.find(p => p.tag === 'crack'), espP = (x.premios || []).find(p => p.k === 'jugador' && E.espOf(p.pid));
    if (espP) { const k = E.espOf(espP.pid); send(chat, `${k === 'ley' ? '🚨🏆 ¡¡UNA LEYENDA EN UN SOBRE!!' : '🚨⭐ ¡HÉROE EN UN SOBRE!'} ${who(lg, t.idx)} abre un ${x.tipo === 'icono' ? 'Sobre Icono' : 'sobre de oro'} y le sale <b>${esc(E.player(espP.pid).name)}</b> (${E.player(espP.pid).base}).`); queueNews(chat, async () => ({ kind: 'carta', caption: '🎁 ' + E.player(espP.pid).name + ' sale en un sobre', data: { k, tag: x.tipo === 'icono' ? 'SOBRE ICONO' : 'SOBRE DE ORO', title: `¡<em>${esc(E.player(espP.pid).name.split(' ').slice(-1)[0])}</em> en un sobre!`, sub: 'Para ' + teamsArr(lg)[t.idx].name, cards: [espCardData(espP.pid)] } }), 15000); return; }
    send(chat, `${crack ? '🚨💎 ¡¡CRACK EN UN SOBRE!!' : '🎁'} ${who(lg, t.idx)} abre un <b>${PACK_N[x.tipo] || 'sobre'}</b>: ${desc}`);
    if (crack && !crack.sold) queueNews(chat, () => NEWS.fichaje(lg, t.idx, E.player(crack.pid).name, E.pval(crack.pid, lg.cfg.season, 0), 'Sobre de oro'), 20000);
  });
}
const RUL_N = ['0,5 M€', '1 token', 'un bono de forma', '1 M€', 'un bono de curación', '3 tokens', 'un entreno extra', '3 M€', 'un sobre de plata', 'un SOBRE DE ORO'];
function rulNews(lg, id, x) { // solo los premios gordos, para no llenar el grupo
  const chat = chatOf(lg.code); if (!chat || !x || !x.t || x.t < lg.boot - 60000 || !lg.cfg) return;
  const t = lg.teams[x.team], k = Number(x.premio); if (!t || !(k in RUL_N) || ![5, 7, 8, 9].includes(k)) return;
  once(lg.code + ':rul:' + id, () => send(chat, k === 9 ? `🎰🚨 <b>¡¡PREMIO GORDO EN LA RULETA!!</b> A ${who(lg, t.idx)} le ha tocado <b>${RUL_N[k]}</b>. Alguien que le vigile 👀` : `🎰 ${who(lg, t.idx)} gira la ruleta y se lleva <b>${RUL_N[k]}</b>${x.paid ? ' (pagando tokens, que se nota que le sobran)' : ''}.`));
}
function announceRuleta(code) {
  const chat = chatOf(code); if (!chat) return;
  once(code + ':ann:ruleta', () => {
    send(chat, `🎰 <b>NOVEDAD: LLEGA LA RULETA DIARIA</b>\n\nEn el juego, en <b>Inicio → Ruleta diaria</b>.\n\n🆓 <b>1 tirada GRATIS cada día</b>\n💎 Hasta 3 tiradas más por <b>2 tokens</b> cada una\n\nPremios:\n💰 0,5 M€, 1 M€ o 3 M€\n💎 1 o 3 tokens\n🎟️ Bonos: forma al 100%, curar una lesión o entreno extra\n🥈 Sobre de plata\n🥇 <b>Sobre de oro</b> (el premio gordo, 1%)\n\nLas probabilidades están en la propia ruleta. Se paga con tokens del juego, nunca con dinero real. Y si a alguien le toca el gordo, lo cuento aquí 😏\n${SITE}`);
    queueNews(chat, async () => ({ kind: 'ruleta', caption: '🎰 Novedad: llega la ruleta diaria', data: {} }), 5000);
  });
}
function announcePacks(code) {
  const chat = chatOf(code); if (!chat) return;
  once(code + ':ann:sobres', () => {
    send(chat, `🎁 <b>NOVEDAD: LLEGAN LOS SOBRES</b>\n\nYa podéis abrir sobres en el juego: <b>Mercado → Sobres</b>.\n\n🥉 <b>Bronce</b> · GRATIS cada día · 1 premio\n🥈 <b>Plata</b> · 3 tokens · 2 premios\n🥇 <b>Oro</b> · 8 tokens o 15 M€ · 3 premios (máx. 2 por semana)\n\nPueden salir:\n• Jugadores, desde suplentes hasta <b>cracks de 86+</b> (5% en el de oro, uno por temporada)\n• Promesas jóvenes\n• Dinero y tokens\n• Bonos: forma al 100%, curar una lesión o entreno extra, gratis\n\nSolo salen agentes libres, nunca jugadores de otro equipo, y las probabilidades están en el juego. Se pagan con tokens o dinero del juego, nunca con dinero real.\n\nY ojo: si alguien saca algo gordo, me entero y lo cuento aquí 😏\n${SITE}`);
    queueNews(chat, async () => ({ kind: 'sobres', caption: '🎁 Novedad: llegan los sobres', data: {} }), 5000);
  });
}

/* ---------- comandos ---------- */
async function link(chat, raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (code.length !== 6) return send(chat, 'Escribe /vincular seguido del código de 6 letras de tu liga. Lo tienes en el juego: Club → Mi club → Código de la liga.');
  const s = await getDoc(doc(db, 'ligas/' + code)).catch(() => null);
  if (!s || !s.exists()) return send(chat, `No encuentro ninguna liga con el código ${esc(code)}.`);
  await setDoc(doc(db, 'ligas/' + code + '/miembros/' + auth.currentUser.uid), { name: 'Bot de Telegram', bot: true }, { merge: true });
  ST.leagues[code] = { chat }; save(); watch(code);
  send(chat, `✅ Vinculado a <b>${esc(s.data().name || 'Liga de Amigos')}</b> (${code}).\nAvisaré 10 minutos antes de cada partido, al empezar, con los resultados y la clasificación, las ofertas por vuestros jugadores y lo que escribáis en el muro.\n\nY como buen vestuario: piques tras cada jornada, previa de los derbis y noticias cada mañana.\n\nComandos: /proximos /tabla /pique /noticias /noticia /desvincular`);
}
async function cmd(msg) {
  const chat = msg.chat.id, t = (msg.text || '').trim(), [c0, ...rest] = t.split(/\s+/), c = c0.split('@')[0].toLowerCase();
  const code = Object.keys(ST.leagues).find(k => ST.leagues[k].chat === chat), lg = code && L[code];
  if (c === '/start' || c === '/ayuda' || c === '/help') return send(chat, `👋 Soy el bot de <b>Liga de Amigos</b>.\nMeted el bot en vuestro grupo y escribid <code>/vincular CODIGO</code> con el código de 6 letras de la liga (Club → Mi club).\n\n${SITE}`);
  if (c === '/vincular') return link(chat, rest[0]);
  if (c === '/clave') return setGroqKey(msg, rest[0]);
  if (c === '/desvincular') { if (code) { delete ST.leagues[code]; save(); } return send(chat, 'Hecho, ya no enviaré avisos aquí.'); }
  if (!lg || !lg.cfg) return c.startsWith('/') ? send(chat, 'Este chat no está vinculado a ninguna liga. Usa /vincular CODIGO.') : null;
  if (c === '/proximos') {
    const now = Date.now(), up = upcoming(lg).filter(e => e.at + LIVE > now && !lg[e.k][e.id]?.fin).slice(0, 5);
    return send(chat, up.length ? '<b>Próximos partidos</b>\n' + up.map(e => `${label[e.k]} ${esc(e.name)} · ${dayName(e.at)} ${hhmm(e.at)}${e.at <= now ? ' 🔴 en juego' : ''}${humanPairs(lg, e).length ? '\n   ' + humanPairs(lg, e).join('\n   ') : ''}`).join('\n') : 'No hay partidos pendientes esta temporada.');
  }
  if (c === '/tutorial') { const now = Date.now(); if (lg.lastTuto && now - lg.lastTuto < 2 * 60000) return; lg.lastTuto = now; return sendTutorial(lg, chat, { pin: true }); }
  if (c === '/resumen') { const now = Date.now(); if (lg.lastRes && now - lg.lastRes < 10 * 60000) return send(chat, '⏳ El resumen se puede pedir cada 10 minutos.'); lg.lastRes = now; return sendResumen(lg, chat, '📦 Marchando resumen: liga, Copa, Champions y calendario…'); }
  if (c === '/noticias') return send(chat, digest(lg));
  if (c === '/pique') return send(chat, piqueNow(lg));
  if (c === '/noticia') { const now = Date.now(); if (lg.lastAsk && now - lg.lastAsk < 5 * 60000) return send(chat, '⏳ La redacción está escribiendo… espera unos minutos entre noticias.'); lg.lastAsk = now; send(chat, '🗞️ Marchando una noticia…'); return queueNews(chat, () => dailyNews(lg)); }
  if (c === '/tabla') {
    const docs = Object.values(lg.jor).filter(x => x.season === lg.cfg.season && x.fin), tb = E.table(lg.cfg.n, docs);
    return send(chat, '<b>Clasificación</b>\n' + tb.map((r, i) => `${i + 1}. ${isHuman(lg, r.t) ? '<b>' : ''}${esc(idxName(lg, r.t))} · ${r.pts} pts${isHuman(lg, r.t) ? '</b>' : ''}`).join('\n'));
  }
}
async function poll() {
  for (;;) {
    const j = await tg('getUpdates', { offset: ST.offset, timeout: 50, allowed_updates: ['message'] });
    for (const u of j.result || []) { ST.offset = u.update_id + 1; save(); if (u.message?.text) cmd(u.message).catch(e => console.warn('cmd', e.message)); else if (u.message?.new_chat_members) { const ch = u.message.chat.id, code = Object.keys(ST.leagues).find(k => ST.leagues[k].chat === ch), lg = code && L[code]; if (lg && lg.cfg) welcome(lg, ch, u.message.new_chat_members).catch(e => console.warn('welcome', e.message)); } }
    if (!j.ok) await new Promise(r => setTimeout(r, 5000));
  }
}

await login();
if (ST.groq) setAIKey(ST.groq);
await tg('setMyCommands', { commands: [{ command: 'vincular', description: 'Vincular este chat a una liga (código de 6 letras)' }, { command: 'proximos', description: 'Próximos partidos' }, { command: 'resumen', description: 'Resumen con imágenes: liga, Copa, Champions y calendario' }, { command: 'tutorial', description: 'Cómo se juega (guía para nuevos)' }, { command: 'tabla', description: 'Clasificación' }, { command: 'pique', description: 'Que el bot pique al grupo' }, { command: 'noticias', description: 'Noticias de la liga' }, { command: 'noticia', description: 'Una noticia en imagen de la prensa de la liga' }, { command: 'desvincular', description: 'Dejar de recibir avisos aquí' }] });
for (const code in ST.leagues) watch(code);
setTimeout(() => { for (const code in ST.leagues) announcePacks(code); }, 30000);
setTimeout(() => { for (const code in ST.leagues) announceRuleta(code); }, 150000);
setTimeout(() => { for (const code in ST.leagues) announceEsp(code); }, 300000);
setInterval(tick, 30000); setTimeout(tick, 5000);
poll();
console.log('Bot en marcha');
