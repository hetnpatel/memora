/** True when a study shortcut should be ignored: a dialog is open, or the person is typing somewhere. */
export function keysBlocked(e: KeyboardEvent): boolean {
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true
  const t = e.target as HTMLElement | null
  if (!t) return false
  if (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return true
  return t.tagName === 'INPUT' && !t.hasAttribute('data-answer')
}
