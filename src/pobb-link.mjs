export function pobbId(value) {
  const match = /^(?:https?:\/\/)?pobb\.in\/([a-z0-9_-]{1,100})(?:\/raw)?\/?(?:[?#][^\s]*)?$/i.exec(value.trim());
  return match?.[1] ?? null;
}

export async function fetchBuildCode(id) {
  const res = await fetch("/api/pobb/" + id, { cache: "no-store", headers: { "X-Planner": "pobb" } });
  if (!res.ok) {
    if (res.status === 404) throw Error("PoBB build not found · ตรวจลิงก์หรือสิทธิ์แชร์บิลด์");
    if (res.status === 429) throw Error("PoBB rate limit · กรุณาลองใหม่ภายหลัง");
    throw Error("Cannot load pobb.in · โหลดลิงก์ไม่ได้ (" + res.status + ")");
  }
  return (await res.text()).trim();
}
