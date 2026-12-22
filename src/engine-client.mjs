// Clean PoB2 WASM Worker client with FIFO queue, latest-request-wins stale protection,
// and direct integration with audited headless `buildCalculationRequest` (`core/calc-adapter.mjs`).

import { buildCalculationRequest } from "../core/calc-adapter.mjs";

export function createPoB2EngineClient({ workerUrl = "./public/engine/pob-worker.js", workerFactory = () => new Worker(workerUrl), onStatus } = {}) {
  let worker = null;
  let seq = 0;
  let activeJob = null;
  let pending = null;
  let latestWantedToken = 0;
  let lastCalcMs = null;

  function ensureWorker() {
    if (worker) return worker;
    onStatus?.("loading");
    worker = workerFactory();
    worker.onmessage = ({ data }) => {
      const job = activeJob;
      activeJob = null;
      if (job) {
        if (data?.error) job.reject(new Error(data.error));
        else {
          try {
            const parsed = typeof data?.result === "string" ? JSON.parse(data.result) : data?.result;
            lastCalcMs = typeof performance !== "undefined" ? Number((performance.now() - job.startMs).toFixed(1)) : null;
            job.resolve({ parsed, stale: job.token !== latestWantedToken, calcMs: lastCalcMs, requestId: job.requestId });
          } catch (err) {
            job.reject(err);
          }
        }
      }
      pump();
    };
    worker.onerror = (err) => {
      const job = activeJob;
      activeJob = null;
      worker.terminate();
      worker = null;
      onStatus?.("error", err.message || "Worker error");
      if (job) job.reject(new Error(err.message || "Worker error"));
      pump();
    };
    return worker;
  }

  function pump() {
    if (activeJob || !pending) return;
    activeJob = pending;
    pending = null;
    activeJob.startMs = typeof performance !== "undefined" ? performance.now() : 0;
    onStatus?.("calculating");
    ensureWorker().postMessage(activeJob.payload);
  }

  function calculate(payload, requestId = null) {
    const token = ++seq;
    latestWantedToken = token;
    return new Promise((resolve, reject) => {
      if (pending) pending.resolve({ parsed: null, stale: true, calcMs: null, requestId: pending.requestId });
      pending = { token, payload, requestId, resolve, reject, startMs: 0 };
      pump();
    });
  }

  function terminate() {
    if (worker) { worker.terminate(); worker = null; }
    activeJob = null;
    pending = null;
  }

  return { calculate, terminate, getLastCalcMs: () => lastCalcMs };
}

export function buildWorkerPayloadFromBuild(build, options = {}) {
  const req = buildCalculationRequest(build, options);
  return req;
}
