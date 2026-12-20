import { importPoB2Xml } from "../core/pob2-io.mjs";
import { validateBuild } from "../core/schema.mjs";
import { parseItemText } from "./item-parser.mjs";
import { pobbId, fetchBuildCode } from "./pobb-link.mjs";

export async function decodeBuild(input) {
  let text = input.trim();
  if (!text || text.length > 7_000_000) throw Error("Empty or oversized PoB2 input");
  if (text.startsWith("<")) return text;
  const id = pobbId(text);
  if (id) text = await fetchBuildCode(id);
  else if (/^(https?:|pobb\.in)/i.test(text)) throw Error("ใช้ลิงก์ https://pobb.in/… หรือ Build Code ของ PoB2");
  const code = text.replace(/\s/g,"").replaceAll("-","+").replaceAll("_","/");
  const bytes = Uint8Array.from(atob(code), c => c.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const decoder = new TextDecoder("utf-8",{fatal:true});
  let xml = "", size = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) return xml + decoder.decode();
      size += value.length;
      if (size > 5_000_000) throw Error("PoB2 XML exceeds 5 MB");
      xml += decoder.decode(value,{stream:true});
    }
  } finally { await reader.cancel().catch(() => {}); }
}

export async function readBuild(input, classes) {
  const result = importPoB2Xml(await decodeBuild(input));
  if (!result.ok) throw Error(result.error);
  const {build,report} = result;
  if (!classes.some(c => c.name === build.character.className)) throw Error("Unknown PoE2 class");
  build.character.name = build.meta.name;
  for (const item of [...Object.values(build.equipment.slots), ...build.equipment.stash]) {
    if (!item) continue;
    item.label = parseItemText(item.raw)?.name || item.id;
  }
  const check = validateBuild(build);
  if (!check.valid) throw Error(check.errors.join(" · "));
  return {build,report};
}
