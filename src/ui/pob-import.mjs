import { readBuild } from "../pob-import.mjs";
import { pobbId } from "../pobb-link.mjs";

export function importPanel(ctx,tr,node,activate) {
  const panel = node("details","","cmp-import");
  const {build,classesData,listBuilds} = ctx;
  panel.append(node("summary",tr("Import PoB2","นำเข้า PoB2") + "  ·  " + build.meta.name));
  const raw = node("textarea");
  raw.placeholder = tr("Paste a pobb.in link, PoB2 build code or XML","วางลิงก์ https://pobb.in/… หรือ Build Code หรือ XML จาก PoB2");
  raw.spellcheck = false;
  const file = node("input");
  file.type = "file";
  file.accept = ".xml,.txt";
  const apply = node("button",tr("Import as new build","นำเข้าเป็นบิลด์ใหม่"),"btn-iron primary");
  const status = node("div");
  status.setAttribute("role","status");
  const pages = location.hostname.endsWith(".github.io");
  const help = node("p", tr("On GitHub Pages, paste the PoB2 export code or upload XML. For a pobb.in link, copy the code from the link below.", "บน GitHub Pages ให้วาง Build Code หรือเลือกไฟล์ XML ถ้ามีลิงก์ pobb.in ให้วางลิงก์แล้วเปิดดูโค้ดด้านล่าง"));
  help.hidden = !pages;
  const link = node("a",tr("Open build code ↗","เปิดหน้า Build Code ↗"));
  link.style.color = "var(--txt-gold-hi)";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.hidden = true;
  function syncLink() {
    const id = pages && pobbId(raw.value);
    link.hidden = !id;
    if (id) link.href = "https://pobb.in/" + id + "/raw";
    status.textContent = "";
  }
  raw.oninput = syncLink;
  const saved = node("select");
  saved.add(new Option(tr("Open saved build","เปิดบิลด์ที่บันทึกไว้"),""));
  for (const b of listBuilds()) {
    if (b.meta.id !== build.meta.id) saved.add(new Option(b.meta.name + " · Lv." + b.character.level,b.meta.id));
  }
  saved.hidden = saved.length < 2;
  saved.onchange = () => {
    if (!saved.value) return;
    const selected = listBuilds().find(b => b.meta.id === saved.value);
    if (selected) status.textContent = activate(selected) || "";
  };
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    raw.value = "";
    try {
      if (f.size > 7_000_000) throw Error("File exceeds 7 MB");
      raw.value = await f.text();
      syncLink();
      status.textContent = "";
    } catch (e) { status.textContent = e.message; }
  };
  apply.onclick = async () => {
    if (pages && pobbId(raw.value)) {
      syncLink();
      status.textContent = tr("Copy the code into the box in place of the link.", "คัดลอกโค้ดจากหน้าที่เปิด แล้ววางแทนลิงก์ในช่องนี้");
      link.focus();
      return;
    }
    apply.disabled = raw.disabled = file.disabled = saved.disabled = true;
    status.textContent = tr("Loading build…","กำลังโหลดบิลด์…");
    try {
      const {build: imported,report} = await readBuild(raw.value,classesData.classes);
      if (!panel.isConnected) return;
      const error = activate(imported,report);
      if (error) throw Error(error);
    } catch(e) {
      status.textContent = tr("Import failed · ","นำเข้าไม่ได้ · ") + e.message;
    } finally { apply.disabled = raw.disabled = file.disabled = saved.disabled = false; }
  };
  const bar = node("div","","cmp-bar");
  bar.append(file,apply,saved);
  panel.append(help,raw,link,bar,status);
  return panel;
}
