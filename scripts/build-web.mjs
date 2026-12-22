import {build} from "esbuild";


const options = {bundle:true, minify:true, target:"es2022", logLevel:"info"};
await build({...options, entryPoints:["src/main.mjs"], format:"esm", outfile:"public/planner.js"});
const styles = ["design-system","layout","components","items","skills","config","tree","calc","tooltip","compare","cathedral"];
await build({...options, stdin:{
  contents:styles.map(name => '@import "./'+name+'.css";').join("\n"),
  resolveDir:"src/styles", loader:"css"
},loader:{".svg":"dataurl"},outfile:"public/planner.css"});
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
const hash = createHash("sha256");
for (const file of ["pob-worker.js","glue.wasm","pob-core.bin"]) {
  const raw = readFileSync("public/engine/"+file);
  hash.update(file.endsWith(".js") ? raw.toString().replaceAll("\r\n","\n") : raw);
}
if (JSON.parse(readFileSync("src/starter-result.json")).engine !== hash.digest("hex")) {
  throw Error("Refresh the starter result with node scripts/capture-starter.mjs");
}
