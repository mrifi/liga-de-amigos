import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { resample, prune, dedup, quantize, reorder, simplify, weld, meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const J = { kicker: { run: '../run.glb', kick: '../a_kick.glb', cheer: '../a_cheer.glb', idle: '../a_idle.glb', sad: '../a_sad.glb' }, keeper: { ready: '../g_ready.glb', high: '../g_high.glb', low: '../g_low.glb', pump: '../g_pump.glb' } };
for (const [n, clips] of Object.entries(J)) {
  const d = await io.read(`../${n}.glb`), root = d.getRoot(), buf = root.listBuffers()[0], by = {}; root.listNodes().forEach(x => by[x.getName()] = x);
  for (const [cn, f] of Object.entries(clips)) {
    const s = await io.read(f), a = s.getRoot().listAnimations()[0], out = d.createAnimation(cn);
    for (const c of a.listChannels()) {
      const nm = c.getTargetNode().getName(), p = c.getTargetPath(); if (p === 'scale' || (p === 'translation' && !/Hips$/.test(nm)) || !by[nm]) continue;
      let ti = c.getSampler().getInput().getArray().slice(), v = c.getSampler().getOutput().getArray().slice(); const sz = p === 'rotation' ? 4 : 3;
      if (cn === 'idle') { let k = 0; while (k < ti.length && ti[k] <= 5) k++; ti = ti.slice(0, k); v = v.slice(0, k * sz); }
      const S = d.createAnimationSampler().setInput(d.createAccessor().setType('SCALAR').setArray(ti).setBuffer(buf)).setOutput(d.createAccessor().setType(p === 'rotation' ? 'VEC4' : 'VEC3').setArray(v).setBuffer(buf)).setInterpolation('LINEAR');
      out.addSampler(S).addChannel(d.createAnimationChannel().setTargetNode(by[nm]).setTargetPath(p).setSampler(S));
    }
    console.log(n, cn, out.listChannels().length);
  }
  root.listMaterials().forEach(m => { m.setNormalTexture(null).setBaseColorTexture(null).setMetallicRoughnessTexture(null); });
  root.listMeshes().forEach(m => m.listPrimitives().forEach(p => p.setAttribute('TANGENT', null)));
  await d.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup(), resample({ tolerance: 2e-4 }), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: .72, error: .0015 }));
  await d.transform(prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`../${n}_out.glb`, d); console.log(n, root.listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3);
}
