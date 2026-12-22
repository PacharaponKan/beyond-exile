import {build} from "esbuild";


const options = {bundle:true, minify:true, target:"es2022", logLevel:"info"};
await build({...options, entryPoints:["src/main.mjs"], format:"esm", outfile:"public/planner.js"});
const styles = ["design-system","layout","components","items","skills","config","tree","calc","tooltip","compare","cathedral"];
await build({...options, stdin:{
  contents:styles.map(name => '@import "./'+name+'.css";').join("\n"),
  resolveDir:"src/styles", loader:"css"
},loader:{".svg":"dataurl"},outfile:"public/planner.css"});
import {copyFileSync} from "node:fs";
await build({...options, stdin:{
  contents:`import {initSync, decompress} from "brotli-dec-wasm/web";
import bytes from "brotli-dec-wasm/web/bg.wasm";
initSync({module:bytes});
export {decompress};`, resolveDir:process.cwd()
},format:"esm",loader:{".wasm":"binary"},outfile:"public/engine/decode.js"});
copyFileSync("node_modules/brotli-dec-wasm/LICENSE-MIT.txt","public/engine/brotli-dec-wasm-LICENSE.txt");
