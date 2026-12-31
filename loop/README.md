# `@siso-blocks/loop`: the loop an agent works in

Plain TypeScript over `fetch`, with no packages and nothing of the workspace in it, so it runs the same in Node and on Cloudflare Workers.

- `model.ts`: two ways to ask a model (Anthropic Messages, OpenAI Chat Completions), with tools, what was used, retries, prompt caching,
  a check of a key, and the price of each model with the page it was read from. `callModel`, `tryModelKey`, `priceOf`, `usageMicros`.
- `loop.ts`: one step at a time over one JSON value. `startLoop`, `stepLoop`, `runLoop`, `resumeLoop`. Every tool call has its own number
  (`once`) before it runs, and each step is saved, so a server that stops halfway goes on where it stood and does nothing twice.
  When a model refuses a chat as too long, the same step is tried again in four smaller sizes (`0.85, 0.7, 0.5, 0.35`): old tool answers
  go first, a call never loses its answer, and nothing a person wrote is dropped.
  Long chats also prepare a summary of older turns beside the running chat while the provider's prompt cache is warm—only once the chat nears
  `maxContextChars` and expected savings beat the summary + cache-rebuild cost over likely remaining steps—swapping it in only when room
  is needed (discarding outdated ones and isolating in-memory work per run/scope).

What the host brings: the tools and what running one does, where the state is kept (`onSave`), when to stop (`shouldStop`, `signal`), and how
much it may cost (`budgetMicros`, in millionths of a US dollar). The loop ends as `done`, `waiting` (a person has to answer), `stopped`, `budget`,
`steps` or `failed`, and says why.

The workspace uses it in `bos/workspace/src/server/at-work.ts`: agents that take their own jobs, the helper, and drafts for customers.
A new price or model is one line in `PROVIDERS`, with the date it was read (`PRICES_DATE`).
