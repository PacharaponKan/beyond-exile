export function takeEngineWorker() {
  const worker = window.pobStartupWorker;
  delete window.pobStartupWorker;
  return worker;
}
