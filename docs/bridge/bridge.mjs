// The Docs block's converter: runs INSIDE the pinned upstream AFFiNE image and calls AFFiNE's own native functions
// (@affine/server-native, the same calls packages/backend/server/src/core/doc/writer.ts makes for its MCP
// create_document/update_document tools), so a doc written by an agent is byte-for-byte what AFFiNE itself would write.
// Stateless: no database, no session, no secret. Bytes in, bytes out (base64). Listens on the compose network only.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const native = require(`/app/dist/server-native.${process.arch}.node`);
const MAX = 8 * 1024 * 1024;

const b64 = (s) => Buffer.from(String(s ?? ''), 'base64');
const out = (u) => Buffer.from(u).toString('base64');

const routes = {
  // A new doc from markdown: the doc's first update.
  '/create': ({ title, markdown, docId }) => ({ update: out(native.createDocWithMarkdown(String(title), String(markdown), String(docId))) }),
  // Replace a doc's body: a structural diff against its current state (keeps history, merges with live edits).
  '/update': ({ doc, markdown, docId }) => ({ update: out(native.updateDocWithMarkdown(b64(doc), String(markdown), String(docId))) }),
  // Register a doc in the workspace's root doc (meta.pages): the sidebar and "All docs" read it.
  '/root-add': ({ root, docId, title }) => ({ update: out(native.addDocToRootDoc(b64(root), String(docId), String(title))) }),
  // Rename: the doc's own title and its root-doc entry.
  '/title': ({ doc, root, docId, title }) => ({
    doc: out(native.updateDocTitle(b64(doc), String(title), String(docId))),
    root: out(native.updateRootDocMetaTitle(b64(root), String(docId), String(title))),
  }),
  // Read: a doc as markdown (AFFiNE's own reader).
  '/markdown': ({ doc, docId, workspaceId }) => {
    const r = native.parseDocToMarkdown(b64(doc), String(docId), false, workspaceId ? `/workspace/${workspaceId}` : undefined);
    return { title: r.title, markdown: r.markdown, unknownBlocks: r.unknownBlocks ?? [] };
  },
};

createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, arch: process.arch });
  const route = req.method === 'POST' ? routes[req.url ?? ''] : undefined;
  if (!route) return send(404, { error: 'not_found' });
  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX) req.destroy();
    else chunks.push(c);
  });
  req.on('end', () => {
    try {
      send(200, route(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
    } catch (e) {
      send(400, { error: 'convert_failed', message: String(e?.message ?? e).slice(0, 300) });
    }
  });
}).listen(Number(process.env.PORT ?? 3011), '0.0.0.0');
