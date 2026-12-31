# Here now

Open the faces in the header, then choose High five beside a colleague. They can tap the visiting animal or focus it and press Enter. An unanswered invitation disappears after 20 seconds. Calls and the bell’s quiet hours take precedence.

Only the two participants see the invitation and shared meeting time. The server holds one pair per person and a one-minute cooldown per sender and recipient in memory. Reconnecting does not resend a gesture. There is no chat message, notification or activity count.

The [Yjs Awareness protocol](https://github.com/yjs/y-protocols/blob/v1.0.6/awareness.js) (MIT) informed the expiry design. The workspace uses its own live presence channel.

Run `npx vitest run --project blocks bos/workspace/src/server/fives.test.ts bos/test/workspace-air.test.ts` from the package root.

## In the sample business

Open `/workspace?common&me=ines`, then the faces on Home. A sample teammate answers High five after 1.4 seconds. A real second tab at `/workspace?common&me=hana` takes Hana’s place and must answer in person. Keep both tabs in the same browser profile. The pair uses the same in-memory rules as the server. Calls and quiet hours prevent invitations between visitors. An occasional invitation from a sample colleague is skipped while typing. Gallery frames stay separate.

Run `npx vitest run --project blocks bos/workspace/src/live/sample-fives.test.ts bos/workspace/src/server/fives.test.ts` to check the sample and server together.
