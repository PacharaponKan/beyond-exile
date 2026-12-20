export async function loadPobb(id, request = fetch) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return { status: 400 };
  const upstream = await request("https://pobb.in/" + id + "/raw", {
    redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return { status: [404, 429].includes(upstream.status) ? upstream.status : 502 };
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of upstream.body) {
    size += chunk.length;
    if (size > 7_000_000) return { status: 413 };
    chunks.push(chunk);
  }
  const code = Buffer.concat(chunks).toString("utf8").trim();
  return /^[A-Za-z0-9_+/-]+=*$/.test(code) ? { status: 200, code } : { status: 502 };
}

