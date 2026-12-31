// origin: siso build. The one line for a new task, from wherever somebody is.
export const quickAdd = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '.', ctrlKey: true }))
