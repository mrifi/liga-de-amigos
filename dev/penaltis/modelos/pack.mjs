// Une modelo, cuerpo corregido (cuerpo.py) y animaciones en un solo .glb ligero
import fs from 'node:fs'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, dedup, meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const J = { kicker: { run: '../run.glb', kick: '../a_kick.glb', cheer: '../a_cheer.glb', idle: '../a_idle.glb', sad: '../a_sad.glb' }, keeper: { ready: '../g_ready.glb', high: '../g_high.glb', low: '../g_low.glb', pump: '../g_pump.glb' } };
for (const [n, clips] of Object.entries(J)) {
  const d = await io.read(`../${n}.glb`), root = d.getRoot(), buf = root.listBuffers()[0], by = {}; root.listNodes().forEach(x => by[x.getName()] = x);
  const C = JSON.parse(fs.readFileSync(`../${n}_cuerpo.json`)), prim = root.listMeshes()[0].listPrimitives()[0], sk = root.listSkins()[0], PX = 'mixamorig:', acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf);
  prim.setAttribute('POSITION', acc('VEC3', new Float32Array(C.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(C.nor))).setAttribute('JOINTS_0', acc('VEC4', new Uint16Array(C.j))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(C.w))).setAttribute('TANGENT', null).setAttribute('_TELA', acc('SCALAR', new Float32Array(C.tela))).setAttribute('_SUBE', acc('VEC3', new Float32Array(C.sube))).setAttribute('_BAJA', acc('VEC3', new Float32Array(C.baja))).setAttribute('_ADE', acc('VEC3', new Float32Array(C.ade))).setAttribute('_NADE', acc('VEC3', new Float32Array(C.nade))).setAttribute('_NSUBE', acc('VEC3', new Float32Array(C.nsube))).setAttribute('_NBAJA', acc('VEC3', new Float32Array(C.nbaja))).setIndices(acc('SCALAR', new Uint32Array(C.idx)));
  for (const h of C.help) { const b = d.createNode('ay_' + h.n).setTranslation(h.t).setRotation(h.q).setExtras({ ay: { k: h.k, c: h.c, f: h.f, a: h.a, r: h.r } }); by[PX + h.p].addChild(b); sk.addJoint(b); }
  sk.setInverseBindMatrices(acc('MAT4', new Float32Array(C.ib)));
  for (const [cn, f] of Object.entries(clips)) {
    const s = await io.read(f), a = s.getRoot().listAnimations()[0], out = d.createAnimation(cn);
    for (const c of a.listChannels()) {
      const nm = c.getTargetNode().getName(), p = c.getTargetPath(); if (p === 'scale' || (p === 'translation' && !/Hips$/.test(nm)) || !by[nm]) continue;
      let ti = c.getSampler().getInput().getArray().slice(), v = c.getSampler().getOutput().getArray().slice(); const sz = p === 'rotation' ? 4 : 3;
      if (cn === 'idle') { let k = 0; while (k < ti.length && ti[k] <= 5) k++; ti = ti.slice(0, k); v = v.slice(0, k * sz); }
      const S = d.createAnimationSampler().setInput(acc('SCALAR', ti)).setOutput(acc(p === 'rotation' ? 'VEC4' : 'VEC3', v)).setInterpolation('LINEAR'); out.addSampler(S).addChannel(d.createAnimationChannel().setTargetNode(by[nm]).setTargetPath(p).setSampler(S));
    }
  }
  root.listMaterials().forEach(m => m.setNormalTexture(null).setBaseColorTexture(null).setMetallicRoughnessTexture(null));
  await d.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup(), resample({ tolerance: 2e-4 }), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeWeight: 8 }));
  await io.write(`../${n}_out.glb`, d); console.log(n, prim.getIndices().getCount() / 3, sk.listJoints().length, 'huesos', fs.statSync(`../${n}_out.glb`).size >> 10, 'KB');
}
