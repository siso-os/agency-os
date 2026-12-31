# Staff training library

Open **People → Staff training** (**Mọi người → Đào tạo nhân viên**) in the sidebar, or tap **More** (**Thêm**) first on a phone. The route is `#/training`. Small menus show it directly.

Open **Staff training** in the Agency OS menu. What is written and finished there is kept with the rest of the workspace and is there on any device.
To mount the library alone, give `TrainingLibrary` from `./index.ts` a `data` and an `onChange`.

Owners and managers can create tracks, publish lessons and see completion for the whole roster or their direct reports, respectively.
Select a role, a team or both. Both must match when selected together. A lesson code is unique across tracks.
Editing publishes the next version. The first step starts an attempt, and completion records the version and time.
Earlier receipts remain available when the new checklist opens.

Courses, lessons and each person's go are kept as `traintrack`, `trainlesson` and `trainattempt` (`kinds.ts`). The server runs `applyTraining` on its own
records and list of people (`server.ts`), so what a page sends cannot write for somebody else, skip a step or overwrite a newer version.
Receipts are sent to the person, whoever leads them and the owner, never to a colleague.

From `packages/siso-blocks`, run `npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-training-library.test.ts bos/test/workspace-training-kept.test.ts`.
