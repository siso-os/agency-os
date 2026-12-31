# My Day

Open My Day and type a task with a date, for example “Call Sam Friday”. If “Sunday” belongs in the title, tap the underlined word or choose **Keep as text**. Other dates, people and priorities still work. On a phone the agenda sits above Today. Longer days show the next three times and a button for the rest. Open Requests to see the questions behind the count.

The layout follows [Things Today](https://culturedcode.com/things/support/articles/2803579/). Task capture follows [Todoist Quick Add](https://www.todoist.com/help/todoist/features/use-task-quick-add-in-todoist-va4Lhpzz). The day shortcut follows [Sunsama](https://help.sunsama.com/docs/usage-guides/keyboard-driven-actions/keyboard-shortcuts). These are product references. SISO owns the implementation.

Tap the sun or press S on a focused My Day task to add it to Today. The deadline and calendar stay as they were. On a phone, swipe a task left to open the date menu and remove it from your private plan. On desktop, press the sun again. Unfinished picks stay overnight. Completing a task or handing it over clears the pick.

Tick a task to complete it. Undo beside the row restores the previous status. Expand the done count to find tasks finished today. If nothing is planned or finished, press the sun beside a suggestion to start.

A line added on My day is for today unless it names another day, as in Things and Todoist.

From the package root, run `node_modules/.bin/vitest run --project blocks bos/test/workspace-my-day.test.ts` and `node bos/checks/my-day.mjs <built-showroom> <film-folder>`.
