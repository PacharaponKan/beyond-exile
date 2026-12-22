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

// Bundle decoder and Wasmoon runtime together so that the browser can fetch
// both WebAssembly modules in parallel with the engine data on a cold visit.
import {readFileSync, writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
const root = "public/engine/";
const worker = readFileSync(root + "pob-worker.js", "utf8");
const wasm = 'new URL("./glue.wasm", location.href).href';
if (!worker.includes(wasm)) throw Error("Check Wasmoon asset path");
await build({...options, stdin:{
  contents:'import glue from "./glue.wasm";\n' +
    worker.replace(wasm, 'URL.createObjectURL(new Blob([glue], {type:"application/wasm"}))'),
  resolveDir:root
},loader:{".wasm":"binary"},external:["module"],format:"iife",outfile:root+"boot.js"});
const data = ["classes","gems","asset-registry","class-portraits","passive-tree"]
  .map(name => JSON.parse(readFileSync("data/" + name + ".json")));
const weapon = readFileSync("data/samples/rune-barb.txt","utf8").replaceAll("\r\n","\n");
writeFileSync("public/catalog.bin", gzipSync(JSON.stringify({data,weapon}),{level:9}));
