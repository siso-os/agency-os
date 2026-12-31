# Inbox

On a phone the top row shows the channel, assignee, **Later**, **Done** and **More actions**. Open More actions for customer details, orders, cases and the demo phone when available. On a desktop, Tab to a tool to see its name and shortcut.

Open a conversation, optionally after searching. **Done** (E), **Later** (H) and sending a reply continue through that section of the filtered list. J/K or the arrows set the direction. At the edge the queue stops. Swipe left on a waiting conversation to reveal Done, or pull farther to finish it in one motion.

When somebody writes for the first time, a line above the answer says so. Answering is a yes. **Not for us** (!) puts a cold seller or a wrong number away for everybody, with every other conversation of theirs on that channel. What they write later is kept and tells nobody. They wait under **Not for us** at the end of the list, where **Let them back** returns them with their unanswered messages. A customer we have a page of cannot be put away.

One action appears below the conversation. **Undo** reverses Done or Later while the conversation is unchanged. Sending uses the shared six-second grace period. Undo during that period prevents the reply from leaving. The next queue action commits the preceding reply. A message handed to the delivery service cannot be recalled.

A failed reply appears in **Needs you**. Follow it to the message, check the reason, then **Try again**, **Change it** or **Leave it**. An uncertain delivery requires confirmation before another copy goes out. Changing a reply uses a separate draft. Leaving it keeps the failed attempt in the conversation.

From the package directory run `node_modules/.bin/vitest run --project blocks --maxWorkers=2 bos/test/workspace-inbox*.test.ts`.

**Later** offers **For me** and **For everybody**. A private reminder stays in your bell under Later and leaves the shared conversation where it is. A team pause shows who put it aside and when it returns. Choose a preset or pick a time in the business’s time zone. An incoming customer message brings the conversation back early and cancels follow-ups for that conversation.

With a reply ready, **Send and remind me in 2 days** follows up at the same local time two days later if the customer has not replied. Use the arrow beside it to choose a different time or a team pause. Undo before handoff cancels both the reply and its follow-up.
