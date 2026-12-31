// AFFiNE 0.27.4's /oauth/login calls oauthPreflight before its async server config has a version on a cold load.
// Use its supported preflight endpoint directly, then its UNMODIFIED callback and editor. The nonce storage key
// and JSON encoding are from the pinned upstream AuthStore/LocalStorageGlobalState (static/js/index.b2a3c2ab.js).
/** `lang`: the page's language, "vi" (the default) or "en" (the docs screen passes ?lang=en when its host asks for English). */
export function browserEntry(path: string, authorizeUrl: string, scriptNonce: string, hostName = "Agency OS", lang: "vi" | "en" = "vi"): string {
  const literal = (value: string) => JSON.stringify(value).replace(/</g, '\\u003c');
  const html = (value: string) => value.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
  const name = html(hostName);
  const en = lang === "en";
  const failed = literal(en ? `Could not open Docs. Go back to ${hostName} and try again.` : `Chưa mở được Tài liệu. Quay lại ${hostName} và thử lại.`);
  return `<!doctype html><html lang="${en ? "en" : "vi"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${en ? "Docs" : "Tài liệu"} · ${name}</title>
<body><p role="status">${en ? `Opening the ${name} workspace…` : `Đang mở không gian ${name}…`}</p><script nonce="${scriptNonce}">
(async () => {
  try {
    const nonce = crypto.randomUUID();
    localStorage.setItem('global-state:auth-client-nonce', JSON.stringify(nonce));
    // Docs opens inside the host app: without a stored choice AFFiNE covers the page with its "Open in app" card
    // (its own key and JSON encoding, open-in-app service: unset or 'always-ask' shows it). A choice already made stays.
    if (localStorage.getItem('global-state:open-link-mode') === null) localStorage.setItem('global-state:open-link-mode', JSON.stringify('open-in-web'));
    // Inside the host app AFFiNE's own sidebar starts folded: the host already has a side menu, and the sidebar's
    // "Download App" button has no place in a frame. AFFiNE's own key (app-sidebar state, a JSON boolean; read on the
    // live frame 11 Nov 2026: folding it writes exactly this). A choice the person already made stays.
    if (localStorage.getItem('global-state:app-sidebar-state:open') === null) localStorage.setItem('global-state:app-sidebar-state:open', JSON.stringify(false));
    const response = await fetch('/api/oauth/preflight', { method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'OIDC', client: 'web', redirect_uri: ${literal(path)}, client_nonce: nonce }) });
    if (!response.ok) throw new Error('preflight');
    const result = await response.json();
    const target = new URL(result.url);
    const allowed = new URL(${literal(authorizeUrl)});
    if (target.origin !== allowed.origin || target.pathname !== allowed.pathname) throw new Error('issuer');
    // Match AFFiNE's redirect flow helper; an omitted flow makes its callback try to close a popup.
    const state = JSON.parse(target.searchParams.get('state'));
    target.searchParams.set('state', JSON.stringify({ ...state, flow: 'redirect' }));
    location.replace(target.href);
  } catch {
    document.querySelector('[role=status]').textContent = ${failed};
  }
})();
</script></body></html>`;
}
