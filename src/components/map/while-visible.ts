/**
 * Runs `task` every `ms` while the page is on screen. A hidden tab asks the site for nothing; when it
 * is shown again after a missed run, the task runs at once. Returns the function that stops it.
 */
export function whileVisible(ms: number, task: () => void): () => void {
  let last = Date.now();
  const run = () => {
    if (document.hidden) return;
    last = Date.now();
    task();
  };
  const shown = () => {
    if (Date.now() - last >= ms) run();
  };
  const timer = setInterval(run, ms);
  document.addEventListener("visibilitychange", shown);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", shown);
  };
}
