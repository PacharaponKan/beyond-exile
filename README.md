# Beyond Exile

[Open the planner](https://pacharaponkan.github.io/beyond-exile/)

English and Thai Path of Exile 2 build planner with equipment comparison, manual weapon DPS, passive tree and a local build library. Builds stay in the browser and are separate for each origin.

On GitHub Pages, import a PoB2 export code or XML file. Pasting a pobb.in URL provides a link to its raw code. Direct URL imports require the local Node server.

Run locally with Node.js 20.11 or later using `npm start`, then open http://127.0.0.1:4173/. Run `npm run check:core` for the core smoke test.

This is an unofficial fan project. Path of Exile 2 and artwork belong to Grinding Gear Games. The bundled Path of Building Community PoE2 engine has [upstream attribution](public/engine/POB2-UPSTREAM-LICENSE.md) and [third-party notices](public/engine/pob-licenses.txt). Calculations can differ from the original build, especially with unsupported modifiers and configuration.

### Updating the published app

GitHub Pages serves the committed public/planner.js and public/planner.css bundles. Run npm ci once, then npm run build after editing the UI or its imported modules. Commit the updated bundles alongside the sources. To refresh the headless engine from public/engine/pob.bin, run node scripts/check-engine-cache.mjs --build, then node scripts/check-engine-cache.mjs to verify the generated files.
Run npm run build after updating the engine or data catalogs as well. Commit public/catalog.bin, public/engine/boot.js and public/engine/decode.js with the other generated assets. The bundled Brotli decoder is distributed under its [MIT license](public/engine/brotli-dec-wasm-LICENSE.txt).
