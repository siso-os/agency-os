// origin: siso build. Over everything, also over a dialog the page has open: the browser's own top layer. Without it (an old browser) the z-index stands.
export const rise = (node: HTMLElement | null): void => { if (node && 'showPopover' in node && node.isConnected && !node.matches(':popover-open')) try { node.showPopover() } catch { /* it is being taken away */ } }
