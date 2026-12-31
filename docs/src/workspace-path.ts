/** The same document-path boundary in the browser and the OIDC entry. No escapes, query, hash or extra segments. */
export function safeWorkspacePath(value: string | null | undefined, workspace?: string): string | null {
  if (!value || !/^\/workspace\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(value)) return null;
  return !workspace || value.startsWith(`/workspace/${workspace}/`) ? value : null;
}

/** Only installation config grants framing; request Host/Origin/Forwarded headers never do. */
export function hostFrameAncestor(hostUrl: string): string {
  try {
    const url = new URL(hostUrl);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.origin : "'none'";
  } catch {
    return "'none'";
  }
}
