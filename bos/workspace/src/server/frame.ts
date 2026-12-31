// origin: siso build. The one line of ours in a page of an app that runs behind this workspace (running.ts), first in its head: in the frame
// it tells the workspace that a page has come, before anything of the page's own runs, and what stands round it is done from there
// (../own/hold.ts). Opened by itself it goes and stands in the frame. A window that a page of its opened, to print or to choose, is left as it is.
export const FRAME = '/app/frame.js'
export const frameScript = (own: string) => `(() => {
  const { why, bare } = document.currentScript.dataset, { pathname, search, hash } = location
  if (top === window) { if (!opener && bare === undefined) location.replace('/#/${own}' + (pathname === '/' ? '' : pathname) + (search || (hash ? '?' : '')) + hash); return }
  try { parent.dispatchEvent(new CustomEvent('own-page', { detail: { win: window, why, go: (to) => location.replace(to) } })) } catch { /* somebody else's frame */ }
})()
`
