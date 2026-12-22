import { loadPobb } from "./core/pobb-fetch.mjs";
// Zero-dependency local static server for Wraeclast Native Planner.
// Serves D:\Poe2 cleanly with proper ES module & WASM MIME types.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);

const MIME = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".bin": "application/octet-stream",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
});

const server = http.createServer(async (req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent((req.url || "/").split("?")[0]); }
  catch { return res.writeHead(400).end(); }
  if (urlPath.startsWith("/api/pobb/")) {
    if (req.method !== "GET" || req.headers["x-planner"] !== "pobb") return res.writeHead(403).end();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    try {
      const { status, code } = await loadPobb(urlPath.slice("/api/pobb/".length));
      return res.writeHead(status).end(code);
    } catch (err) {
      return res.writeHead(err.name === "TimeoutError" ? 504 : 502).end();
    }
  }
  if (urlPath === "/favicon.ico") {
    res.writeHead(204);
    return res.end();
  }
  const rel = urlPath === "/" ? "/index.html" : urlPath;
  const full = path.resolve(ROOT, "." + rel);
  if (!full.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found: " + rel);
    }
    const ext = path.extname(full).toLowerCase();
    if (ext === ".bin" || ext === ".wasm") {
      const etag = 'W/"' + st.size + '-' + st.mtimeMs + '"';
      res.setHeader("ETag", etag);
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, { "Cache-Control": "no-cache" });
        return res.end();
      }
    }
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(full).pipe(res);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Beyond Exile listening on http://127.0.0.1:${PORT}/`);
});
