// Не меняем масштаб браузера, доступность ОС и прокрутку одним пальцем.
const key = 'forma-allow-pinch';
export function setupGestures(doc, storage) {
  const root = doc.documentElement;
  let allowed = false;
  try {
    allowed = storage.getItem(key) === 'yes';
  } catch {}
  const apply = () => {
    root.dataset.pinch = allowed ? 'allow' : 'lock';
  };
  apply();

  // Safari на iOS может игнорировать ограничения viewport.
  const view = doc.defaultView;
  const coarsePointer = view?.matchMedia?.('(any-pointer: coarse)');
  const guard = (event) => {
    if (allowed || !event.cancelable) return;
    if (event.touches) {
      if (event.touches.length < 2) return;
    } else if (!view?.navigator.maxTouchPoints && !coarsePointer?.matches) return;
    event.preventDefault();
  };
  for (const type of ['touchstart', 'gesturestart', 'gesturechange']) {
    doc.addEventListener(type, guard, { capture: true, passive: false });
  }
  return {
    get allowed() {
      return allowed;
    },
    setAllowed(value) {
      allowed = Boolean(value);
      apply();
      storage.setItem(key, allowed ? 'yes' : 'no');
    },
  };
}
