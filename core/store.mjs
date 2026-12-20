import { LIMITS } from "./constants.mjs";
import { cloneState, createEmptyBuild, validateBuild } from "./schema.mjs";
import { applyCommand } from "./commands.mjs";

export function createBuildStore(initialState, options = {}) {
  const maxHistory = Number.isInteger(options.maxHistory) && options.maxHistory > 0 ? options.maxHistory : LIMITS.maxHistory;
  const listeners = new Set();
  const calcListeners = new Set();

  let state = initialState ? cloneState(initialState) : createEmptyBuild();
  let undoStack = [];
  let redoStack = [];

  // Derived calculation state — STRICTLY SEPARATED from authoritative build state.
  let calcSeq = 0;
  let calc = {
    status: "idle", // idle | pending | ready | error
    seq: 0,
    requestKey: null,
    requestId: null,
    result: null,
    error: null
  };

  function emit() {
    for (const fn of listeners) fn(state);
  }

  function emitCalc() {
    for (const fn of calcListeners) fn(calc);
  }

  function dispatch(command, context = {}) {
    const res = applyCommand(state, command, context);
    if (!res.changed) return res;
    if (options.validateOnDispatch !== false) {
      const check = validateBuild(res.nextState);
      if (!check.valid) {
        return { nextState: state, changed: false, error: check.errors.join("; ") };
      }
    }
    const prevSnapshot = cloneState(state);
    undoStack.push({ type: command.type, snapshot: prevSnapshot, timestamp: context.now || new Date().toISOString() });
    if (undoStack.length > maxHistory) undoStack.shift();
    redoStack = [];
    state = res.nextState;

    // Any authoritative mutation invalidates the current in-flight calc result as stale.
    if (calc.status === "pending" || calc.status === "ready") {
      calcSeq++;
      calc = {
        ...calc,
        status: "idle",
        seq: calcSeq,
        requestKey: null,
        requestId: null
      };
      emitCalc();
    }

    emit();
    return res;
  }

  function undo() {
    if (!undoStack.length) return { changed: false };
    const entry = undoStack.pop();
    redoStack.push({ type: entry.type, snapshot: cloneState(state), timestamp: new Date().toISOString() });
    state = entry.snapshot;
    calcSeq++;
    calc = { ...calc, status: "idle", seq: calcSeq, requestKey: null, requestId: null };
    emitCalc();
    emit();
    return { changed: true, type: entry.type };
  }

  function redo() {
    if (!redoStack.length) return { changed: false };
    const entry = redoStack.pop();
    undoStack.push({ type: entry.type, snapshot: cloneState(state), timestamp: new Date().toISOString() });
    state = entry.snapshot;
    calcSeq++;
    calc = { ...calc, status: "idle", seq: calcSeq, requestKey: null, requestId: null };
    emitCalc();
    emit();
    return { changed: true, type: entry.type };
  }

  function replaceState(nextState, opts = {}) {
    const check = validateBuild(nextState);
    if (!check.valid) throw new Error(`Invalid build state: ${check.errors.join("; ")}`);
    state = cloneState(nextState);
    if (opts.clearHistory !== false) {
      undoStack = [];
      redoStack = [];
    }
    calcSeq++;
    calc = { status: "idle", seq: calcSeq, requestKey: null, requestId: null, result: null, error: null };
    emitCalc();
    emit();
  }

  function beginCalculation(requestKey, requestId = null) {
    calcSeq++;
    calc = {
      status: "pending",
      seq: calcSeq,
      requestKey,
      requestId,
      result: calc.result,
      error: null
    };
    emitCalc();
    return { seq: calcSeq, requestKey, requestId };
  }

  // Latest-request-wins & stale-result protection.
  function commitCalculation({ seq, requestKey, requestId = null, result = null, error = null }) {
    if (seq !== calcSeq || requestKey !== calc.requestKey) {
      return { committed: false, reason: "stale" };
    }
    if (error) {
      calc = {
        status: "error",
        seq,
        requestKey,
        requestId,
        result: null,
        error: String(error)
      };
    } else {
      calc = {
        status: "ready",
        seq,
        requestKey,
        requestId,
        result,
        error: null
      };
    }
    emitCalc();
    return { committed: true };
  }

  return {
    getState: () => state,
    getCalcState: () => calc,
    select: selector => selector(state, calc),
    dispatch,
    undo,
    redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    getHistory: () => ({
      undoCount: undoStack.length,
      redoCount: redoStack.length,
      undoTypes: undoStack.map(e => e.type),
      redoTypes: redoStack.map(e => e.type)
    }),
    replaceState,
    beginCalculation,
    commitCalculation,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    subscribeCalc(listener) {
      calcListeners.add(listener);
      return () => calcListeners.delete(listener);
    }
  };
}
