import { build } from 'esbuild'

await build({
  entryPoints: { index: 'src/server/index.ts', 'engine-worker': 'src/server/engine-worker.ts', 'fair-engine': 'src/server/fair-engine.ts' },
  outdir: 'dist/server', bundle: true, platform: 'node', format: 'esm', target: 'node22', packages: 'external', sourcemap: true,
})
