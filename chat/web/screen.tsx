// The chat block's built screen (bin/screens.mjs -> chat/dist, served by a host at /b/chat): the host's JSON
// (@siso-blocks/host/web/screen) and the kit's parts around ChatBlockPage.
import type { BlockScreen } from "@siso-blocks/host/web/screen";
import { Button, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Skeleton, Textarea } from "@siso-blocks/ui";
import ChatBlockPage, { type ChatKit } from "./index.tsx";
import { messages } from "./i18n.ts";

const kit = { Button, Textarea, Skeleton, Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } as unknown as ChatKit;

export const chatScreen: BlockScreen = {
  id: "chat",
  name: { vi: messages.vi.chat, en: messages.en.chat as string },
  render: (host) => <ChatBlockPage kit={kit} signInPath={host.signInPath} />,
};

export default chatScreen;
