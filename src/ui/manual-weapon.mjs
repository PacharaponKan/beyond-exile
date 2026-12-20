import { parseWeapon } from "../compare-tools.mjs";

const types = ["Physical","Fire","Cold","Lightning","Elemental","Chaos"];

export function manualWeapon(id, input, node, tr) {
  const panel = node("details","","cmp-manual");
  const form = node("form");
  const grid = node("div","","cmp-grid");
  grid.append(...["Damage","Min","Max"].map(s => node("small",s)));
  function field(name, max = 1e9) {
    const el = node("input");
    Object.assign(el, {type:"number", min:"0", max:String(max), step:"any", name, placeholder:"0"});
    el.setAttribute("aria-label", id + " " + name);
    grid.append(el);
    return el;
  }
  const rows = types.map(type => {
    grid.append(node("span",type === "Elemental" ? tr("Other ele.","ธาตุอื่น") : type));
    return [field(type+" min"),field(type+" max")];
  });
  grid.append(node("span","APS"));
  const aps = field("APS",1e6);
  aps.required = true;
  aps.min = "0.000001";
  const error = node("div","","loss");
  form.append(grid,node("button",tr("Apply numbers","ใช้ตัวเลขนี้"),"btn-iron primary"),error);
  panel.append(node("summary",tr("Enter manually","กรอกตัวเลขเอง")),form);
  function sync() {
    form.reset();
    error.textContent = "";
    const w = parseWeapon(input.value);
    if (!w?.ranges) return;
    aps.value = w.aps;
    types.forEach((t,i) => {
      const pairs = w.ranges[t.toLowerCase()];
      if (pairs.length) rows[i].forEach((el,j) => el.value = pairs.reduce((s,p) => s+p[j],0));
    });
  }
  sync();
  input.addEventListener("input",sync);
  form.onsubmit = e => {
    e.preventDefault();
    const lines = [], elements = [];
    for (const [i,[lo,hi]] of rows.entries()) {
      if (!lo.value && !hi.value) continue;
      if (!lo.value || !hi.value || +lo.value > +hi.value) {
        error.textContent = types[i] + tr(" · Enter both values, Min ≤ Max"," · กรอกให้ครบทั้งสองช่อง โดย Min ≤ Max");
        return;
      }
      const range = Number(lo.value) + "-" + Number(hi.value);
      if (i === 0 || i === 5) lines.push(types[i]+" Damage: "+range);
      else elements.push(range + (i === 4 ? "" : " ("+types[i]+")"));
    }
    if (elements.length) lines.push("Elemental Damage: "+elements.join(", "));
    if (!lines.length) {
      error.textContent = tr("Enter at least one damage range.","กรอกช่วงดาเมจอย่างน้อยหนึ่งประเภท");
      return;
    }
    const raw = ["Rarity: Normal","Manual "+id,"--------",...lines,"Attacks per Second: "+Number(aps.value)].join("\n");
    if (!parseWeapon(raw)?.ranges) {
      error.textContent = tr("Check decimal precision.","ตรวจสอบจำนวนตำแหน่งทศนิยม");
      return;
    }
    input.value = raw;
    input.dispatchEvent(new Event("input"));
  };
  return panel;
}
