import {build} from 'esbuild';
import fs from 'node:fs';
fs.mkdirSync('build', {recursive:true});
const worker=await build({entryPoints:['src/v2/replay-worker.ts'],bundle:true,minify:true,format:'iife',target:['es2022'],write:false});
fs.writeFileSync('build/replay-worker.js',worker.outputFiles[0].text);
await build({entryPoints:['src/v2/app.tsx'],bundle:true,minify:true,preserveSymlinks:true,format:'iife',target:['es2022'],outfile:'build/app.js',define:{'process.env.NODE_ENV':'"production"',__STORY_WORKER_SOURCE__:JSON.stringify(worker.outputFiles[0].text)},legalComments:'linked',metafile:true}).then(r=>fs.writeFileSync('build/metafile.json',JSON.stringify(r.metafile,null,2)));
await build({entryPoints:['src/v2/engine.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/engine.cjs'});
await build({entryPoints:['src/v2/layout.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/layout.cjs'});
await build({entryPoints:['src/v2/context.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/context.cjs'});
console.log('已构建本地 IIFE，支持 file://。');

await build({entryPoints:['src/v2/global-engine.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/global-engine.cjs'});
await build({entryPoints:['src/v2/series.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/series.cjs'});

await build({entryPoints:['src/v2/management.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/management.cjs'});

for(const name of ['actions','reviews','retrieval','coverage','title-audit','subjects'])await build({entryPoints:['src/v2/'+name+'.ts'],bundle:true,platform:'node',format:'cjs',outfile:'build/'+name+'.cjs'});
