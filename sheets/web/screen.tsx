// The sheets block's built screen (bin/screens.mjs -> sheets/dist, served by a host at /b/sheets): the host's JSON
// (@siso-blocks/host/web/screen) around SheetsBlockApp, which draws with its own stylesheet on the kit's tokens.
import type { BlockScreen } from "@siso-blocks/host/web/screen";
import SheetsBlockApp from "./index.tsx";
import { makeT } from "@siso-blocks/ui";
import { messages } from "./i18n.ts";

export const sheetsScreen: BlockScreen = {
  id: "sheets",
  name: { vi: makeT(messages, "vi")("sheets"), en: makeT(messages, "en")("sheets") },
  render: (host) => <SheetsBlockApp apiBase="/api/b/sheets" signInPath={host.signInPath} />,
};

export default sheetsScreen;
