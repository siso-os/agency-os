// The docs block's built screen (bin/screens.mjs -> docs/dist, served by a host at /b/docs and /b/docs/*): the
// launcher, and at /b/docs/dang-nhap the one sign-in step AFFiNE's OIDC sends the browser through.
import { screenCall, type BlockScreen, type ScreenHostResolved } from "@siso-blocks/host/web/screen";
import { Button, Empty, EmptyDescription, EmptyHeader, EmptyTitle, getLocale, Input, makeT, Skeleton, StatusBadge } from "@siso-blocks/ui";
import DocsPage, { type DocsKit } from "./DocsPage.tsx";
import SignInBridge from "./SignInBridge.tsx";
import { docsWords } from "./words.ts";

const kit: DocsKit = {
  call: (path, init) => screenCall(path, init, getLocale()),
  Button, Input, Skeleton, StatusBadge, Empty, EmptyHeader, EmptyTitle, EmptyDescription,
};

function DocsScreen({ host }: { host: ScreenHostResolved }) {
  if (window.location.pathname.replace(/\/+$/, "") === "/b/docs/dang-nhap") {
    const req = new URLSearchParams(window.location.search).get("req");
    const signIn = () => window.location.assign(`${host.signInPath}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    return <SignInBridge kit={kit} req={req} hostName={host.hostName} onSignedOut={signIn} />;
  }
  return <DocsPage kit={kit} hostName={host.hostName} />;
}

export const docsScreen: BlockScreen = {
  id: "docs",
  name: { vi: makeT(docsWords, "vi")("docs"), en: makeT(docsWords, "en")("docs") },
  render: (host) => <DocsScreen host={host} />,
};

export default docsScreen;
