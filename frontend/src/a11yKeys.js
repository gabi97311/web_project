/**
 * WAI-ARIA keyboard navigation for horizontal role="tablist" controls.
 * Supports ArrowRight, ArrowLeft, Home, and End with automatic focus transfer.
 */
export function onTabListKeyDown(e, keys, current, onChange) {
  const idx = keys.indexOf(current);
  if (idx === -1) return;

  let nextIdx = null;
  if (e.key === 'ArrowRight') nextIdx = (idx + 1) % keys.length;
  else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + keys.length) % keys.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = keys.length - 1;
  else return;

  e.preventDefault();
  onChange(keys[nextIdx]);

  const tablist = e.currentTarget.closest('[role="tablist"]');
  if (tablist) {
    const tabs = tablist.querySelectorAll('[role="tab"]');
    tabs[nextIdx]?.focus();
  }
}
