/** Safari on iPhone has no vibrate(), so this quietly does nothing there. */
export function vibrate(ms: number): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(ms);
}
