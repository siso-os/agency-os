'use client';

/** Text fields, widgets with type-ahead, and frames, whose contents can't be seen from here. */
const takesKeys =
  'input, textarea, select, iframe, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="listbox"], [role="menu"], [role="menuitem"], [role="tree"], [role="grid"], [role="application"]';

/** True when the keyboard is in use somewhere, so moving focus would redirect what the person is typing. */
export function isTyping(): boolean {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return !!el?.closest(takesKeys);
}
