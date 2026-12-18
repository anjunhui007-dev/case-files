import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
const root=path.dirname(fileURLToPath(import.meta.url));
await build({entryPoints:[path.join(root,'src/case/main.js')],bundle:true,format:'iife',platform:'browser',target:['safari16','chrome100'],alias:{yagui:path.join(root,'node_modules/yagui/src/yagui.js')},nodePaths:[path.join(root,'node_modules/yagui/src'),path.join(root,'src'),path.join(root,'lib'),path.join(root,'node_modules')],loader:{'.glsl':'text'},outfile:path.join(root,'case-engine-v6.js'),minify:true,plugins:[{name:'csp-compatible-yagui',setup(b){b.onLoad({filter:/yagui\/src\/containers\/Topbar\.js$/},async args=>({contents:(await fs.readFile(args.path,'utf8')).replace("li.setAttribute('onclick', 'void(0)');","li.addEventListener('click',()=>{});"),loader:'js',resolveDir:path.dirname(args.path)}));}}],legalComments:'inline',banner:{js:'/*! Case Sculpt uses SculptGL (c) 2019 Stéphane GINIER, MIT; see engine/LICENSE and engine/licenses/ */'}});
