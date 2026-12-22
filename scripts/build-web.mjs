import {build} from "esbuild";


const options = {bundle:true, minify:true, target:"es2022", logLevel:"info"};
await build({...options, entryPoints:["src/main.mjs"], format:"esm", outfile:"public/planner.js"});
const styles = ["design-system","layout","components","items","skills","config","tree","calc","tooltip","compare","cathedral"];
await build({...options, stdin:{
  contents:styles.map(name => '@import "./'+name+'.css";').join("\n"),
  resolveDir:"src/styles", loader:"css"
},loader:{".svg":"dataurl"},outfile:"public/planner.css"});
