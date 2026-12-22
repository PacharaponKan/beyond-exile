// Start only the main engine while the planner imports modules and catalogs.
let earlyWorker;
try {
  earlyWorker = new Worker(new URL("../public/engine/pob-worker.js", import.meta.url));
  earlyWorker.onerror = () => {
    earlyWorker.terminate();
    earlyWorker = null;
  };
} catch {
  // The client can retry on demand and report the error through the UI.
}

export function takeEngineWorker() {
  const worker = earlyWorker;
  earlyWorker = null;
  return worker;
}
