/**
 * Calls `tick` repeatedly, `ms` apart (a number, or a function asked again before every wait so the pace can follow the state).
 * Nothing is requested while the tab is hidden; when it comes back, one reading happens at once. Returns the stop function.
 */
export function startPolling(tick: () => void, ms: number | (() => number)): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const wait = () => { timer = setTimeout(run, typeof ms === 'function' ? ms() : ms); };
  function run() {
    if (stopped) return;
    if (document.visibilityState !== 'hidden') tick();
    wait();
  }
  const visible = () => {
    if (document.visibilityState !== 'visible' || stopped) return;
    clearTimeout(timer);
    run();
  };
  document.addEventListener('visibilitychange', visible);
  wait();
  return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
}
