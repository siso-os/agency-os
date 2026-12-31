# Find and reply in a conversation

Choose the magnifier beside the room name. Combine a word, author, day and Photos, Files or Links. Use the arrow keys and Enter to open a result. Up and Down move between hits, Results goes back to the list, and Close restores where you were reading.

Swipe a message right or press its Reply arrow, then write and send. Escape cancels the quote without deleting your words. Press a quote to return to the original. The Answer action still opens a thread.

From the package root run `node bos/bin/chat-find-reply.mjs` for the phone check and `npx vitest run --project blocks bos/workspace/src/talk/find-room.test.ts` for the filters.

# Chat photos

Use the paperclip, paste, or drop photos anywhere in the conversation. Type while they upload. Retry or remove a failed photo, then send the group. Tap a photo to open it and swipe or use the arrow keys. Unsent files stay in this browser with the draft when local storage is available.

In our own checkout, run `node bos/bin/chat-photos.mjs` from the package root for the phone test against a temporary shop.

# Catch up

From Chat or Home’s Needs you (two or more unread conversations), open Catch up. Swipe right or press E to mark read, left to skip. J/K or up/down browse, left skips, right marks read, Enter or R replies, Z or U undoes the last read or skip for eight seconds, Escape exits. Undo leaves sent replies in place. A room and its notified threads are separate.

From the package root run `npx vitest run --project blocks bos/workspace/src/talk/catch-rules.test.ts bos/test/workspace-catch-server.test.ts`. In our own checkout, `node bos/bin/catch-up.mjs` starts a temporary shop and exercises two demo accounts.

# Folded notes

Choose Fold it from +, or write a message, hold Send (or focus it and press ↑), then choose Fold it. Name a teammate with @ or send in a direct chat to put their name on the paper. Anyone in the room can unfold it with a tap or Enter. This browser remembers opened notes separately for each reader. Search, print and export use the original text.

Run `npx vitest run --project blocks bos/workspace/src/talk/note.test.ts` from the package root.
