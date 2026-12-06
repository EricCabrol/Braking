// Lighten the Mercedes W14 glb: drop the sponsor logos, rename the wheels, simplify the meshes.
// Made assets/models/mercedes_w14.glb from the Sketchfab download (see assets/models/CREDITS.md).
// Needs Node and, in a scratch folder (not in the repo):
//   npm install @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer
// usage: node lighten_w14.mjs <in.glb> <out.glb> [ratio]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [, , src, dst, ratioArg] = process.argv;
const RATIO = Number(ratioArg || 0.3);
const LOGOS = /^(pirelli|amg logo|iwc_sponsor|ineos|amd_png|petronas|teamviewer|44_lewis|sndg_bw|akkodis|mercedes-logo|stynium|crowdstrike)/i;
const WHEELS = { FL: 'wheel_fl', FR: 'wheel_fr', 'rear left': 'wheel_rl', 'rear right': 'wheel_rr' };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();

const tris = () => {
  let n = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const idx = p.getIndices();
    n += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3;
  }
  return n;
};
const report = label => console.log(label, {
  triangles: tris(), meshes: root.listMeshes().length, materials: root.listMaterials().length,
  textures: root.listTextures().length, primitives: root.listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0),
});
report('before');

let removed = 0;
for (const node of root.listNodes()) {
  if (LOGOS.test(node.getName())) { node.dispose(); removed++; }
}
for (const node of root.listNodes()) {
  const k = WHEELS[node.getName()];
  if (k) node.setName(k);
}
console.log('logo nodes removed:', removed);
// every image in this file is a sponsor logo: drop them all (one is still bound to a body material)
for (const t of root.listTextures()) t.dispose();

await MeshoptSimplifier.ready;
await doc.transform(
  prune(), dedup(), weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: 0.0008 }),
  prune(),
  quantize(),
);
report('after');
for (const t of root.listTextures()) console.log('texture left:', t.getName(), t.getURI(), t.getMimeType());
await io.write(dst, doc);
