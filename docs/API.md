# Docs block: the API (people and agents)

Every action a person can do in Docs has a JSON route. Agents call the same routes with the same session rules: an
agent signs in as a staff account through the host's own login and sends the host's session cookie. A role the host
maps to no docs capability (a bot role) never reaches these routes (403); there is no other door.

Two ways in for an agent:

| Need | Use | Who grants it |
|---|---|---|
| list, read, create, update docs | the JSON routes below, with a staff session | an account the CEO creates for the agent |
| read and search docs from an MCP client | AFFiNE's own MCP server with a read-only token | the CEO, `POST /api/b/docs/agent-tokens` (or the "Mã cho agent" band) |

Errors are `{"detail": "<Vietnamese text>"}` with the HTTP status: 401 no or expired session, 403 not allowed,
404 no such doc (deleted, trashed or never existed), 413 body over 400,000 characters, 422 bad input,
503 AFFiNE not ready (retry in a minute).

The examples below were first run against a partner box (their host's login route and cookie name are shown as
`/api/login` and `session`; use your host's).

```sh
HOST=http://127.0.0.1:5280          # the host app (VPS: https://erp.<domain>)
JAR=$(mktemp)
curl -s -c "$JAR" -H 'content-type: application/json' \
  -d '{"username":"sales-agent","password":"…"}' "$HOST/api/login"
```

## Status: `GET /api/b/docs/status` (docs.read)

```sh
curl -s -b "$JAR" "$HOST/api/b/docs/status"
# {"configured":true,"affine":true,"version":"0.27.4","bridge":true,
#  "workspace":{"id":"bc4d…","name":"Acme","url":"http://127.0.0.1:5281/workspace/bc4d…"},
#  "openUrl":"http://127.0.0.1:5281/workspace/bc4d…","member":null,"canManage":false,"canWrite":true}
```

## Recent docs: `GET /api/b/docs/docs?limit=20` (docs.read)

Newest first; `limit` 1 to 100. Trashed docs are not listed.

```sh
curl -s -b "$JAR" "$HOST/api/b/docs/docs?limit=5"
# {"docs":[{"id":"MR17chXpakQ","title":"Welcome","updatedAt":"2026-11-06T22:58:03.120Z",
#           "createdAt":"2026-11-06T22:58:03.000Z","url":"http://127.0.0.1:5281/workspace/bc4d…/MR17chXpakQ"}]}
```

## Read a doc: `GET /api/b/docs/docs/:id` (docs.read)

Markdown, from AFFiNE's own reader (bullets come back as `* `).

```sh
curl -s -b "$JAR" "$HOST/api/b/docs/docs/MR17chXpakQ"
# {"id":"MR17chXpakQ","title":"Welcome","markdown":"This space is for the whole team.","url":"…"}
```

## Create a doc: `POST /api/b/docs/docs` (docs.write)

`{"title": "...", "markdown": "..."}`; title required (max 300), markdown optional (max 400,000 characters).
Answers 201 with the new id and its AFFiNE URL. The doc appears in AFFiNE at once (sidebar, All docs, search).

```sh
curl -s -b "$JAR" -H 'content-type: application/json' \
  -d '{"title":"Biên bản họp thứ Hai","markdown":"## Quyết định\n\n- Nhập thêm 20 thùng nước mắm\n- Kiểm kho thứ Bảy"}' \
  "$HOST/api/b/docs/docs"
# {"id":"q3Xc…","url":"http://127.0.0.1:5281/workspace/bc4d…/q3Xc…"}
```

### From an SOP template (0.2.0)

`{"template": "<id>", "title"?: "..."}`: the page gets the template's body with `{{date}}` (today, in the block's
locale and time zone: the host's `config.locale` / `config.timeZone`, else `DOCS_LOCALE` / `DOCS_TIME_ZONE`, else
en-GB, UTC) and `{{person}}` (your name) filled in; the title defaults to the template's. `markdown` beside `template` is 422, an unknown
template is 422.

## SOP templates: `GET /api/b/docs/templates`, `GET /api/b/docs/templates/:id` (docs.read)

`{templates:[{id, title, group, about, source, sections}]}` (no bodies); `/:id` adds `markdown` (filled for you), 404
unknown. Both answer even before AFFiNE is configured. Ids are the template
file names without their number prefix (files in the host's `config.templatesDir`, else `DOCS_TEMPLATES_DIR`: the
tenant pack's own; the release ships none).

```sh
curl -s -b "$JAR" -H 'content-type: application/json' -d '{"template":"kiem-kho","title":"Kiểm kho thứ Bảy 14/11"}' "$HOST/api/b/docs/docs"
```

## Update a doc: `PUT /api/b/docs/docs/:id` (docs.write)

`{"title"?: "...", "markdown"?: "..."}`. `markdown` replaces the body through AFFiNE's structural diff, so people
editing the same doc at the same moment keep their edits (CRDT merge). `title` renames it everywhere.

```sh
curl -s -b "$JAR" -X PUT -H 'content-type: application/json' \
  -d '{"title":"Biên bản họp thứ Hai (đã chốt)","markdown":"## Quyết định\n\n- Nhập thêm 25 thùng"}' \
  "$HOST/api/b/docs/docs/q3Xc…"
# {"id":"q3Xc…","url":"…"}
```

## Agent tokens (docs.manage: the CEO)

`POST /api/b/docs/agent-tokens` `{"name": "...", "days": 30 | 90 | 365}` mints a READ-ONLY credential on AFFiNE's MCP
server for the shared workspace. The token is in this answer only; it is never stored by the block.
`GET /api/b/docs/agent-tokens` lists them (no secrets). `DELETE /api/b/docs/agent-tokens/:id` revokes one.

```sh
curl -s -b "$CEO_JAR" -H 'content-type: application/json' -d '{"name":"Sales Agent","days":90}' \
  "$HOST/api/b/docs/agent-tokens"
# {"id":"0b6…","token":"<shown once>","expiresAt":"2027-02-04T…","mcpUrl":"http://127.0.0.1:5281/api/workspaces/bc4d…/mcp","access":"read_only"}
```

The agent then speaks MCP (JSON-RPC over HTTP) to AFFiNE directly. Tools: `read_document {docId}`,
`doc_search {query}` (search needs AFFiNE's indexer; off on a box by default, so prefer the recent list + read).

```sh
curl -s "$MCP_URL" -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"read_document","arguments":{"docId":"MR17chXpakQ"}}}'
# {"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"…This space is for the whole team.…"}]}}
```

AFFiNE 0.27.4 (stable) allows MCP write tools only on its canary builds; agents write through the JSON routes.

## Admin (docs.manage)

- `POST /api/b/docs/sync`: lock out now everyone the host deactivated (it also runs every 60 seconds). `{"locked":["12"]}`
- `POST /api/b/docs/seed`: create the sample pages once, from the host's `config.seedDir`, else `DOCS_SEED_DIR` (a partner's own pack; the block ships none). `{"created":[…]}`

## Sign-in (browser only)

`POST /api/b/docs/oidc/approve {"req": "..."}` (docs.read) is the one step of "sign in with the host" that needs the
person; the page `/b/docs/dang-nhap` calls it. The public OIDC endpoints AFFiNE itself uses are
`/oidc/docs/.well-known/openid-configuration`, `/oidc/docs/jwks`, `/oidc/docs/authorize`, `/oidc/docs/token`,
`/oidc/docs/userinfo`. They are for AFFiNE, not for agents.
