/** Run layout updates outside ResizeObserver delivery, at most once per frame. */
const activeSources = new Map<string, number>();
let lastDelivery: { source: string; at: number } | undefined;

/** Component labels only: never DOM text, selectors, or element attributes. */
export function resizeObserverDiagnostics() {
  return {
    resize_observer_sources: [...activeSources.keys()].slice(0, 20),
    resize_observer_last_source: lastDelivery?.source ?? null,
    resize_observer_last_delivery_age_ms: lastDelivery ? Date.now() - lastDelivery.at : null,
  };
}

export function observeResize(elements: readonly Element[], update: () => void, source = "unlabeled") {
  activeSources.set(source, (activeSources.get(source) ?? 0) + 1);
  let frame: number | null = null;
  let stopped = false;
  const observer = new ResizeObserver(() => {
    lastDelivery = { source, at: Date.now() };
    if (stopped || frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (!stopped) update();
    });
  });
  for (const element of elements) observer.observe(element);
  return () => {
    if (stopped) return;
    const remaining = (activeSources.get(source) ?? 1) - 1;
    if (remaining) activeSources.set(source, remaining);
    else activeSources.delete(source);
    stopped = true;
    observer.disconnect();
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };
}

/** Repeated measurements should not invalidate the same layout again. */
export function setStylePropertyIfChanged(
  element: HTMLElement,
  property: string,
  value: string,
) {
  if (element.style.getPropertyValue(property) !== value) {
    element.style.setProperty(property, value);
  }
}
