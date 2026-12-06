// Browser measurement only. Server independently checks delivery, elapsed time,
// campaign revision/status, account and transactional billing.
type Attempt = { id: string; cancelled: boolean; timer?: ReturnType<typeof setTimeout> };
type Callbacks = {
  start: (id: string) => Promise<unknown>;
  cancel: (id: string) => Promise<unknown>;
  impression: (id: string, fraction: number) => Promise<unknown>;
};

export function observeAd(element: HTMLElement, callbacks: Callbacks) {
  let fraction = 0;
  let attempt: Attempt | null = null;
  let disposed = false;
  let counted = false;
  const eligible = () => !disposed && fraction >= .5 && document.visibilityState === "visible";
  function cancel() {
    if (!attempt) return;
    attempt.cancelled = true;
    clearTimeout(attempt.timer);
    const previous = attempt;
    attempt = null;
    void callbacks.cancel(previous.id).catch(() => {});
  }
  function update() {
    if (!eligible()) { cancel(); return; }
    if (attempt || counted) return;
    const current: Attempt = { id: crypto.randomUUID(), cancelled: false };
    attempt = current;
    void callbacks.start(current.id).then(() => {
      // A delayed start response must never resurrect a cancelled measurement.
      if (current.cancelled || !eligible()) { void callbacks.cancel(current.id).catch(() => {}); return; }
      current.timer = setTimeout(() => {
        if (current.cancelled || !eligible()) return;
        void callbacks.impression(current.id, fraction).then(() => { counted = true; }).catch(() => {
          // A transient network error may be retried with the SAME delivery;
          // the server deduplicates it. Retry only after another visible interval.
          cancel();
        });
      }, 1050);
    }).catch(() => { if (attempt === current) attempt = null; });
  }
  const observer = new IntersectionObserver(entries => {
    // Process every crossing, including an out/in pair in the same batch.
    for (const entry of entries) { fraction = entry.isIntersecting ? entry.intersectionRatio : 0; update(); }
  }, { threshold: [0, .5, 1] });
  observer.observe(element);
  document.addEventListener("visibilitychange", update);
  return () => { disposed = true; cancel(); observer.disconnect(); document.removeEventListener("visibilitychange", update); };
}
