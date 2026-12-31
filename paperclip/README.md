# paperclip: people's agents, budgets and approvals (Tác tử AI)

[Paperclip](https://github.com/paperclipai/paperclip) (MIT) runs agents for people: tasks, budgets, approvals, a
cost ledger. This block takes it **by wrap**: the untouched image, pinned by digest (`compose.yaml`), plus four small
parts of ours. Upstream improves; a host takes it by changing one digest. No fork, no patch.

| Part | Where | What it does |
|---|---|---|
| The gate | `block.caddy` + the `sso` block's gate app `paperclip` | every request passes `/sso/paperclip/gate` first; someone the host removes is refused at their next request. Sign-up is refused at the door. `GET /paperclip/enter` is the one click in: the gate names the person and their Paperclip session is made for them |
| People sync | `src/people.ts`, `POST /api/b/paperclip/sync` (CEO) | the host's people become members of one company with mapped roles (`PAPERCLIP_ROLE_MAP`, default CEO owner, BOT none, everyone else operator) and one agent each (http adapter to the bridge, heartbeat off, `PAPERCLIP_AGENT_BUDGET_CENTS`). Someone gone from the host is archived and their agent paused. `{"dry": true}` shows the plan |
| T3 bridge | `src/bridge.ts`, `POST /paperclip/bridge/run` (by the agent's own key) | a run with no task does nothing. A task becomes one `t3 thread start --wait --json` in the bridge's T3 project; the reply is posted and the task closed. Each run's list price goes on Paperclip's ledger (biller `t3-bridge`) so budgets bite |
| Cost feed | `src/costs.ts`, `POST /api/b/paperclip/costs/import` (CEO) | Paperclip's costs become the `spend` block's usage days, source `paperclip`, `billed: false` for plan runs. The bridge's runs are left out: token-ledger already counts them from the seat's transcripts |

Nothing runs on a timer: the sync and the feed run when asked, an agent runs when it is given a task.

## Turn it on

1. `COMPOSE_PROFILES=...,paperclip`, `PAPERCLIP_BETTER_AUTH_SECRET`, `PAPERCLIP_SYNC_SECRET` (32+ characters),
   `PAPERCLIP_PUBLIC_URL` and the same origin as `SSO_PAPERCLIP_PUBLIC_URL`, `PAPERCLIP_ALLOWED_HOSTNAMES`.
2. Import `paperclip/block.caddy` in the host's Caddyfile (VPS: `PAPERCLIP_SITE=paperclip.<domain>`).
3. The bridge's T3 side: `PAPERCLIP_BRIDGE_T3` (the CLI as argv), `PAPERCLIP_BRIDGE_PROJECT` (absolute),
   `PAPERCLIP_BRIDGE_PROVIDER` + `PAPERCLIP_BRIDGE_MODEL`, and `PAPERCLIP_BRIDGE_TRANSCRIPTS` to price runs.
4. As the CEO: `POST /api/b/paperclip/sync` once, then whenever people change.

Every setting is in `block.json` (`env`). SISO's own box runs it with `ops/siso-blocks-box/compose.paperclip.yaml`.

## Known gaps

- Paperclip keeps its own sign-in behind the gate; `/paperclip/enter` makes it one click. Upstream OIDC would replace
  that route.
- Paperclip's own sign-up stays allowed inside it: `PAPERCLIP_AUTH_DISABLE_SIGN_UP` would also stop the sync making an
  invitee's account, and its API has no other way. Sign-up is refused at the only door instead (block.caddy, 403), and
  Paperclip's port is never published past the host.
- The bridge holds Paperclip's http call open for the whole run, so a run is capped at 280 seconds
  (`PAPERCLIP_BRIDGE_TIMEOUT_S`).
- The image is big: 3.13 GB of arm64 layers to pull, about 9.6 GB of disk on a Docker with the containerd image store
  (the layers stay beside the unpacked copy). It bakes in five agent CLIs (Claude Code, Codex, opencode, Gemini, Kimi)
  and has no slim target. A host needs that much free disk on top of its own floor.

Run `npx vitest run paperclip/test` from the package root to check the integration.
