// Boxeadores del duelo: malla + esqueleto + animaciones (pasadas de un esqueleto a otro por giros en el mundo) en un .glb ligero por personaje.
// Uso: node pack.mjs <carpeta con los glb de Meshy> <carpeta de salida>
import fs from 'node:fs'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, dedup, meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import * as T from 'three';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const [, , IN, OUT] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const Q = a => new T.Quaternion(...a), CL = { guardia: ['a87', 4.6, 6.6], directos: ['a200', .2, 1.9], gancho: ['a198', .3, 2.1], cara: ['a174', .35, 2.7], cae: ['a187', 0, 2.5], baile: ['a593', 0, 6.0], brazos: ['a_cheer', 0, 99], quieto: ['a_idle', 0, 5] };
function esq(d) { const n = {}, par = {}, ord = []; const rec = (x, p) => { n[x.getName()] = x; par[x.getName()] = p; ord.push(x.getName()); x.listChildren().forEach(c => rec(c, x.getName())); }; d.getRoot().listScenes()[0].listChildren().forEach(x => rec(x, null));
  const rl = {}, rw = {}; ord.forEach(k => { rl[k] = Q(n[k].getRotation()); rw[k] = (par[k] ? rw[par[k]].clone() : new T.Quaternion()).multiply(rl[k]); }); return { n, par, ord, rl, rw }; }
for (const nom of ['cresta', 'bigote', 'mister']) {
  const d = await io.read(`${IN}/${nom}.glb`), D = esq(d), buf = d.getRoot().listBuffers()[0], H = 'mixamorig:Hips', acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf); d.getRoot().listAnimations().forEach(a => a.dispose());
  for (const [cn, [f, t0, t1]] of Object.entries(CL)) {
    if (nom === 'mister' && !['quieto', 'brazos'].includes(cn)) continue;
    const s = await io.read(`${IN}/${f}.glb`), S = esq(s), a = s.getRoot().listAnimations()[0], ch = {}; let dur = 0;
    for (const c of a.listChannels()) { const k = c.getTargetNode().getName(), p = c.getTargetPath(); if (p === 'scale') continue; const ti = c.getSampler().getInput().getArray(), v = c.getSampler().getOutput().getArray(); dur = Math.max(dur, ti[ti.length - 1]); (ch[k] ||= {})[p] = { ti, v }; }
    const fin = Math.min(t1, dur), N = Math.round((fin - t0) * 30) + 1, tt = new Float32Array(N).map((_, i) => i / 30), rot = {}, pos = new Float32Array(N * 3), esc = D.n[H].getTranslation()[1] / S.n[H].getTranslation()[1];
    const en = (c, t, m) => { let i = 0; while (i < c.ti.length - 2 && c.ti[i + 1] <= t) i++; const u = Math.min(1, Math.max(0, (t - c.ti[i]) / (c.ti[i + 1] - c.ti[i] || 1))), g = k => Array.from(c.v.slice(k * m, k * m + m)); if (m === 4) return Q(g(i)).slerp(Q(g(i + 1)), u); return new T.Vector3(...g(i)).lerp(new T.Vector3(...g(i + 1)), u); };
    let p0 = null; for (let i = 0; i < N; i++) {
      const t = t0 + i / 30, ws = {}, wd = {};
      for (const k of S.ord) { const l = ch[k] && ch[k].rotation ? en(ch[k].rotation, t, 4) : S.rl[k].clone(); ws[k] = (S.par[k] ? ws[S.par[k]].clone() : new T.Quaternion()).multiply(l); }
      for (const k of D.ord) { const P = D.par[k] ? wd[D.par[k]] : new T.Quaternion(); if (!/^mixamorig/.test(k) || !S.rw[k]) { wd[k] = P.clone().multiply(D.rl[k]); continue; } wd[k] = ws[k].clone().multiply(S.rw[k].clone().invert()).multiply(D.rw[k]); const l = P.clone().invert().multiply(wd[k]), r = (rot[k] ||= new Float32Array(N * 4)); if (i && l.x * r[i * 4 - 4] + l.y * r[i * 4 - 3] + l.z * r[i * 4 - 2] + l.w * r[i * 4 - 1] < 0) l.set(-l.x, -l.y, -l.z, -l.w); r.set([l.x, l.y, l.z, l.w], i * 4); }
      const p = en(ch[H].translation, t, 3); p0 ||= p.clone(); const q = cn === 'baile' ? .12 : 1; pos.set([(p.x - p0.x) * esc * q, p.y * esc, (p.z - p0.z) * esc * q], i * 3); // empieza en el origen; el baile, casi sin moverse del sitio
    }
    const A = d.createAnimation(cn), put = (k, path, t, arr) => { const sm = d.createAnimationSampler().setInput(acc('SCALAR', tt)).setOutput(acc(t, arr)).setInterpolation('LINEAR'); A.addSampler(sm).addChannel(d.createAnimationChannel().setTargetNode(D.n[k]).setTargetPath(path).setSampler(sm)); };
    for (const k in rot) if (!/(_End|HandMiddle4)$/.test(k)) put(k, 'rotation', 'VEC4', rot[k]); put(H, 'translation', 'VEC3', pos);
  }
  d.getRoot().listMeshes()[0].listPrimitives().forEach(p => p.setAttribute('TANGENT', null)); d.getRoot().listMaterials().forEach(m => m.setNormalTexture(null).setBaseColorTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null));
  await d.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup(), resample({ tolerance: 3e-4 }), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeWeight: 8 }));
  await io.write(`${OUT}/${nom}.glb`, d); console.log(nom, fs.statSync(`${OUT}/${nom}.glb`).size >> 10, 'KB');
}
