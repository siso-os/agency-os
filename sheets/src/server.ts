// The sheets block's routes, all under /api/b/sheets/ on any host through @siso-blocks/host: capabilities via host.can,
// an Idempotency-Key honoured when sent and made up when not (so an agent can call a route bare), batch row writes,
// undo, SSE live updates, CSV/XLSX export, the ERP record picker, the ERP base and the demo base.
// Where it came from: PROVENANCE.md.
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { withBlockDatabase, attachmentBook, AttachmentError, type BlockHost, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { ZodError } from "zod";
import { sheetImportAirtableSchema, sheetImportGoogleSchema } from "./contracts/sheet-import.ts";
import { sheetRecordVersionSchema } from "./contracts/sheets.ts";
import { seedDemo } from "./demo.ts";
import { demoBaseNameFor } from "./names.ts";
import { syncErpBase } from "./erp.ts";
import { SheetsEventBus } from "./events.ts";
import { exportCsv, exportFileName, exportXlsx } from "./export.ts";
import { createSheetsImportSource, SheetsImportError } from "./import-source.ts";
import { sheetsSettings, type SheetsSettings, type SheetsSettingsInput } from "./settings.ts";
import {
  createSheetsService, PostgresSheetsStore, SHEETS_ALL, SHEETS_MANAGE, SHEETS_READ, SHEETS_WRITE, SheetsError,
  type RequestActor, type SheetsCommand, type SheetsService,
} from "./store.ts";

export const BLOCK_ID = "sheets";
export const PREFIX = "/api/b/sheets";

/** Who may call each route. */
export const SHEETS_ROUTES = {
  importBase: SHEETS_MANAGE, importSource: SHEETS_MANAGE,
  listBases: SHEETS_READ, createBase: SHEETS_MANAGE, updateBase: SHEETS_MANAGE, deleteBase: SHEETS_MANAGE,
  duplicateBase: SHEETS_MANAGE, basePerson: SHEETS_READ, demo: SHEETS_MANAGE,
  list: SHEETS_READ, createTable: SHEETS_MANAGE, renameTable: SHEETS_MANAGE, deleteTable: SHEETS_MANAGE,
  createColumn: SHEETS_MANAGE, updateColumn: SHEETS_MANAGE, deleteColumn: SHEETS_MANAGE, conversion: SHEETS_MANAGE,
  listRecords: SHEETS_READ, createRecord: SHEETS_WRITE, updateRecord: SHEETS_WRITE, deleteRecord: SHEETS_WRITE, undo: SHEETS_WRITE,
  // A view is the caller's own: reading needs no more than reading the table, and keeping one writes only their row.
  viewState: SHEETS_READ,
  // Saved views are shared, so changing one is a write to the table, as editing a row is.
  listViews: SHEETS_READ, createView: SHEETS_WRITE, updateView: SHEETS_WRITE, deleteView: SHEETS_WRITE,
  access: SHEETS_MANAGE, people: SHEETS_READ, events: SHEETS_READ, export: SHEETS_READ, erp: SHEETS_READ, me: SHEETS_READ,
  // The ERP base (0.2.0): make or refresh the copy of the host's stock, prices and suppliers.
  erpSync: SHEETS_MANAGE,
} as const;

/** The header the screen names its language in (x-lang), and the one older screens sent; Vietnamese when neither says "en". */
const LANG_HEADER = "x-lang";
const LEGACY_LANG_HEADER = "x-siso-lang";
/** The screen's language, as it asks (its x-lang header, or `?lang=en`); Vietnamese otherwise, as before. */
const langOf = (c: { req: { query(name: string): string | undefined; header(name: string): string | undefined } }): "vi" | "en" =>
  (c.req.header(LANG_HEADER) === "en" || c.req.header(LEGACY_LANG_HEADER) === "en" || c.req.query("lang") === "en" ? "en" : "vi");
const NOT_FOUND_CODES = new Set(["SHEETS_TABLE_NOT_FOUND", "SHEETS_COLUMN_NOT_FOUND", "SHEETS_RECORD_NOT_FOUND", "SHEETS_BASE_NOT_FOUND", "SHEETS_VIEW_NOT_FOUND"]);
const CONFLICT_CODES = new Set(["SHEETS_IDEMPOTENCY_KEY_REUSED", "SHEETS_IDEMPOTENCY_IN_PROGRESS", "SHEETS_VERSION_CONFLICT", "SHEETS_NOTHING_TO_UNDO"]);

class RouteError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** One place where a store refusal or a bad body becomes the block's answer: { error: { code, message }, detail }. */
export function sheetsErrorResponse(error: unknown): { status: number; code: string; message: string } {
  if (error instanceof RouteError) return { status: error.status, code: error.code, message: error.message };
  if (error instanceof AttachmentError) return { status: error.status, code: error.code, message: error.message };
  if (error instanceof SheetsImportError) return { status: 422, code: "SHEETS_IMPORT_FAILED", message: error.message };
  if (error instanceof ZodError) return { status: 422, code: "INVALID_REQUEST", message: error.issues[0]?.message ?? "The request is invalid" };
  if (error instanceof SheetsError) {
    const { code, message } = error;
    if (code.startsWith("SHEETS_INVALID:")) return { status: 422, code: "INVALID_REQUEST", message: code.slice("SHEETS_INVALID:".length) };
    if (NOT_FOUND_CODES.has(code)) return { status: 404, code: "NOT_FOUND", message };
    if (CONFLICT_CODES.has(code)) return { status: 409, code, message };
    return { status: 503, code: "SHEETS_UNAVAILABLE", message: "The sheets store could not answer" };
  }
  // Postgres refusing a value the checks above let through (e.g. a CHECK constraint): the request, not the server.
  const pgCode = (error as { code?: unknown })?.code;
  if (typeof pgCode === "string" && /^(22|23)/.test(pgCode)) return { status: 422, code: "INVALID_REQUEST", message: "The request is invalid" };
  throw error;
}

export type SheetsBlockOptions = SheetsSettingsInput & {
  /** The workspace (tenant) a user's sheets live in. Default: one workspace, "default". */
  workspaceOf?: (user: BlockUser) => string;
  /** Google and Airtable fetches (tests pass a fake). */
  importSource?: ReturnType<typeof createSheetsImportSource>;
  /** Where the environment settings are read from (default process.env). */
  env?: Record<string, string | undefined>;
  /** Whether the demo base may be made here (default: yes). A host that holds real data answers no: /me then names no
   *  demo base (the page offers none) and POST /demo is refused with 409. */
  demoAllowed?: () => boolean | Promise<boolean>;
};

export type SheetsBlock = ServerBlock & {
  /** Set once mounted: the service the routes call (tests and the demo seed use it too). */
  service: SheetsService | null;
  store: PostgresSheetsStore | null;
  events: SheetsEventBus | null;
  /** Set once mounted: the settings in force (options, then the environment, then the defaults). */
  settings: SheetsSettings | null;
  close(): Promise<void>;
};

export function createSheetsBlock(options: SheetsBlockOptions = {}): SheetsBlock {
  const workspaceOf = options.workspaceOf ?? (() => "default");
  const block: SheetsBlock = {
    id: BLOCK_ID,
    migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
    service: null,
    store: null,
    events: null,
    settings: null,
    async close() {
      await block.events?.close();
    },
    // biome-ignore lint: the host's Hono app type
    mount(app: any, host: BlockHost) {
      // Read at mount, not at import: a bad setting stops the host starting, with the setting's name.
      const settings = sheetsSettings(options, options.env ?? process.env);
      const store = new PostgresSheetsStore(host.pool, host.lookup, { lookupKind: settings.lookupKind, currency: settings.erp.currency });
      const service = createSheetsService(host.pool, store);
      const events = new SheetsEventBus(host.pool);
      const sources = options.importSource ?? createSheetsImportSource();
      block.service = service;
      block.store = store;
      block.events = events;
      block.settings = settings;
      const seen = new Map<string, number>();

      type C = {
        req: { param(name: string): string | undefined; header(name: string): string | undefined; query(name: string): string | undefined; json(): Promise<unknown>; raw: Request; method: string };
        json(body: unknown, status?: number): Response;
        body(data: Uint8Array | ReadableStream | null, status?: number, headers?: Record<string, string>): Response;
      };

      const actorOf = async (c: C): Promise<RequestActor> => {
        const user = host.user(c);
        if (!user) throw new RouteError(401, "UNAUTHENTICATED", "Chưa đăng nhập");
        const capabilities = [SHEETS_READ, SHEETS_WRITE, SHEETS_MANAGE].filter((cap) => host.can(user, cap));
        // Whoever manages sheets sees every table, whatever roles it is limited to (sheets.all).
        if (capabilities.includes(SHEETS_MANAGE)) capabilities.push(SHEETS_ALL);
        const actor: RequestActor = { profileId: user.id, workspaceId: workspaceOf(user), name: user.name || user.username, roles: user.roles, capabilities, lang: langOf(c) };
        const key = actor.workspaceId + "|" + actor.profileId + "|" + actor.name + "|" + actor.roles.join(",");
        if ((seen.get(key) ?? 0) < Date.now() - 60_000) {
          await store.seePerson(actor);
          seen.set(key, Date.now());
        }
        return actor;
      };
      const need = (actor: RequestActor, capability: string) => {
        if (!actor.capabilities.includes(capability)) throw new RouteError(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
      };
      const commandOf = (c: C, actor: RequestActor): SheetsCommand => {
        const key = c.req.header("Idempotency-Key")?.trim();
        if (key !== undefined && (key.length < 1 || key.length > 200)) throw new RouteError(422, "INVALID_REQUEST", "The Idempotency-Key is invalid");
        return { actor, idempotencyKey: key || randomUUID(), requestId: c.req.header("x-request-id")?.slice(0, 100) || randomUUID() };
      };
      const expectedVersion = (c: C): number => {
        const value = c.req.header("If-Match");
        const match = value?.match(/^(?:"([1-9][0-9]*)"|([1-9][0-9]*))$/);
        if (!match) throw new RouteError(422, "INVALID_REQUEST", "The row version is invalid");
        const parsed = sheetRecordVersionSchema.safeParse(Number(match[1] ?? match[2]));
        if (!parsed.success) throw new RouteError(422, "INVALID_REQUEST", "The row version is invalid");
        return parsed.data;
      };
      // A row delete checks the version when the page sends one; a tab on the older page sends none.
      const optionalExpectedVersion = (c: C): number | undefined => (c.req.header("If-Match") === undefined ? undefined : expectedVersion(c));
      const json = async (c: C): Promise<unknown> => {
        try {
          return await c.req.json();
        } catch {
          throw new RouteError(422, "INVALID_REQUEST", "The request is invalid");
        }
      };
      const page = (c: C) => {
        const limit = c.req.query("limit");
        const cursor = c.req.query("cursor");
        if (limit !== undefined && !/^\d{1,4}$/.test(limit)) throw new RouteError(422, "INVALID_REQUEST", "The page size is invalid");
        return { ...(limit === undefined ? {} : { limit: Number(limit) }), ...(cursor ? { cursor } : {}) };
      };
      const p = (c: C, name: string) => c.req.param(name) ?? "";
      const ok = (c: C, data: unknown, nextCursor?: string) => c.json({ data, meta: { ...(nextCursor ? { nextCursor } : {}) } });
      const route = (capability: string, handler: (c: C, actor: RequestActor) => Promise<Response>) => async (c: C) => {
        try {
          const actor = await actorOf(c);
          need(actor, capability);
          return await handler(c, actor);
        } catch (error) {
          const mapped = sheetsErrorResponse(error);
          return c.json({ error: { code: mapped.code, message: mapped.message }, detail: mapped.message }, mapped.status);
        }
      };
      const R = SHEETS_ROUTES;
      const get = (path: string, cap: string, h: (c: C, a: RequestActor) => Promise<Response>) => app.get(PREFIX + path, route(cap, h));
      const post = (path: string, cap: string, h: (c: C, a: RequestActor) => Promise<Response>) => app.post(PREFIX + path, route(cap, h));
      const patch = (path: string, cap: string, h: (c: C, a: RequestActor) => Promise<Response>) => app.patch(PREFIX + path, route(cap, h));
      const put = (path: string, cap: string, h: (c: C, a: RequestActor) => Promise<Response>) => app.put(PREFIX + path, route(cap, h));
      const del = (path: string, cap: string, h: (c: C, a: RequestActor) => Promise<Response>) => app.delete(PREFIX + path, route(cap, h));

      // File fields (the host's attachment book, the flow the chat block uses): reserve in a table the person can open -> browser PUTs to the
      // store -> done -> the cell stores { url: /api/b/sheets/files/<id>, name }. Reads re-check the table every time.
      const files = attachmentBook(host.pool, host.files, { table: "sheets.files", area: "sheets", urlFor: (id) => `${PREFIX}/files/${id}` });
      post("/tables/:tableId/files", SHEETS_WRITE, async (c, a) => {
        await store.tableById(a, p(c, "tableId"));
        return c.json({ data: await files.reserve(a.profileId, p(c, "tableId"), (await json(c)) as Record<string, unknown>), meta: {} }, 201);
      });
      post("/files/:fileId/done", SHEETS_WRITE, async (c, a) => {
        const d = await files.complete(a.profileId, p(c, "fileId"));
        await store.tableById(a, (await files.read(d.id)).row.scope);
        return ok(c, d);
      });
      get("/files/:fileId", SHEETS_READ, async (c, a) => {
        const r = await files.read(p(c, "fileId"));
        await store.tableById(a, r.row.scope);
        const g = r.get(c.req.query("tai") !== "1");
        if (c.req.query("mo") === "1") return c.body(null, 302, { location: g.url, "cache-control": "private, no-store" });
        return ok(c, { ...g, name: r.row.file_name, size: Number(r.row.byte_size), type: r.row.content_type });
      });

      get("/me", R.me, async (c, a) => ok(c, {
        id: a.profileId, name: a.name, roles: a.roles, workspaceId: a.workspaceId,
        can: { read: a.capabilities.includes(SHEETS_READ), write: a.capabilities.includes(SHEETS_WRITE), manage: a.capabilities.includes(SHEETS_MANAGE) },
        erp: Boolean(host.lookup),
        erpBase: Boolean(host.datasets),
        lookupKind: settings.lookupKind,
        erpBaseName: settings.erp.baseName,
        currency: settings.erp.currency,
        demoBaseName: (await (options.demoAllowed?.() ?? true)) ? demoBaseNameFor(settings.demoBaseName, langOf(c)) : null,
      }));

      post("/import", R.importBase, async (c, a) => ok(c, await service.importBase(commandOf(c, a), await json(c))));
      // Source previews are read-only: credentials never reach the store or a receipt.
      post("/import/google", R.importSource, async (c) => ok(c, await sources.google(sheetImportGoogleSchema.parse(await json(c)).url)));
      post("/import/airtable", R.importSource, async (c) => {
        const input = sheetImportAirtableSchema.parse(await json(c));
        return ok(c, input.baseId ? await sources.airtable(input.token, input.baseId, input.dollarCurrency) : await sources.bases(input.token));
      });

      get("/bases", R.listBases, async (c, a) => ok(c, await service.listBases(a)));
      post("/bases", R.createBase, async (c, a) => ok(c, await service.createBase(commandOf(c, a), await json(c))));
      post("/demo", R.demo, async (c, a) => !(await (options.demoAllowed?.() ?? true))
        ? c.json({ error: { code: "DEMO_OFF", message: "This server holds real data: no demo base here" }, detail: "This server holds real data: no demo base here" }, 409)
        : ok(c, await seedDemo(store, a, demoBaseNameFor(settings.demoBaseName, langOf(c)), langOf(c))));
      patch("/bases/:baseId", R.updateBase, async (c, a) => ok(c, await service.updateBase(commandOf(c, a), p(c, "baseId"), await json(c))));
      post("/bases/:baseId/duplicate", R.duplicateBase, async (c, a) => ok(c, await service.duplicateBase(commandOf(c, a), p(c, "baseId"), await json(c))));
      del("/bases/:baseId", R.deleteBase, async (c, a) => ok(c, await service.deleteBase(commandOf(c, a), p(c, "baseId"))));
      put("/bases/:baseId/me", R.basePerson, async (c, a) => ok(c, await service.updateBasePerson(commandOf(c, a), p(c, "baseId"), await json(c))));

      get("/people", R.people, async (c, a) => ok(c, await service.listPeople(a)));
      post("/erp/sync", R.erpSync, async (c, a) => ok(c, await syncErpBase(store, a, host, settings.erp)));
      get("/erp/:kind", R.erp, async (c, a) => ok(c, await service.erpSearch(a, p(c, "kind"), c.req.query("q") ?? "")));

      get("/tables", R.list, async (c, a) => ok(c, await service.listTables(a, c.req.query("baseId") || undefined)));
      post("/tables", R.createTable, async (c, a) => ok(c, await service.createTable(commandOf(c, a), await json(c))));
      get("/tables/:tableId", R.list, async (c, a) => ok(c, await service.tableById(a, p(c, "tableId"))));
      patch("/tables/:tableId", R.renameTable, async (c, a) => ok(c, await service.renameTable(commandOf(c, a), p(c, "tableId"), await json(c))));
      del("/tables/:tableId", R.deleteTable, async (c, a) => ok(c, await service.deleteTable(commandOf(c, a), p(c, "tableId"))));

      post("/tables/:tableId/columns", R.createColumn, async (c, a) => ok(c, await service.createColumn(commandOf(c, a), p(c, "tableId"), await json(c))));
      patch("/tables/:tableId/columns/:columnId", R.updateColumn, async (c, a) => ok(c, await service.updateColumn(commandOf(c, a), p(c, "tableId"), p(c, "columnId"), await json(c))));
      del("/tables/:tableId/columns/:columnId", R.deleteColumn, async (c, a) => ok(c, await service.deleteColumn(commandOf(c, a), p(c, "tableId"), p(c, "columnId"))));
      get("/tables/:tableId/columns/:columnId/conversion", R.conversion, async (c, a) => ok(c, await service.previewConversion(a, p(c, "tableId"), p(c, "columnId"), c.req.query("type") ?? "")));

      get("/tables/:tableId/views", R.listViews, async (c, a) => ok(c, await service.listViews(a, p(c, "tableId"))));
      post("/tables/:tableId/views", R.createView, async (c, a) => ok(c, await service.createView(commandOf(c, a), p(c, "tableId"), await json(c))));
      patch("/tables/:tableId/views/:viewId", R.updateView, async (c, a) => ok(c, await service.updateView(commandOf(c, a), p(c, "tableId"), p(c, "viewId"), await json(c))));
      del("/tables/:tableId/views/:viewId", R.deleteView, async (c, a) => ok(c, await service.deleteView(commandOf(c, a), p(c, "tableId"), p(c, "viewId"))));
      get("/tables/:tableId/view", R.viewState, async (c, a) => ok(c, await service.getViewState(commandOf(c, a), p(c, "tableId"))));
      put("/tables/:tableId/view", R.viewState, async (c, a) => ok(c, await service.putViewState(commandOf(c, a), p(c, "tableId"), await json(c))));

      get("/tables/:tableId/access", R.access, async (c, a) => ok(c, await service.getAccess(a, p(c, "tableId"))));
      put("/tables/:tableId/access", R.access, async (c, a) => {
        const access = await service.putAccess(commandOf(c, a), p(c, "tableId"), await json(c));
        return ok(c, access);
      });

      get("/tables/:tableId/records", R.listRecords, async (c, a) => {
        const result = await service.listRecords(a, p(c, "tableId"), page(c));
        return ok(c, { records: result.records, totalCount: result.totalCount }, result.nextCursor);
      });
      post("/tables/:tableId/records", R.createRecord, async (c, a) => ok(c, await service.createRecord(commandOf(c, a), p(c, "tableId"), await json(c))));
      // Batches: a paste of many rows is one request, one transaction and one undo.
      post("/tables/:tableId/records/batch", R.createRecord, async (c, a) => ok(c, await service.createRecords(commandOf(c, a), p(c, "tableId"), await json(c))));
      patch("/tables/:tableId/records", R.updateRecord, async (c, a) => ok(c, await service.updateRecords(commandOf(c, a), p(c, "tableId"), await json(c))));
      post("/tables/:tableId/records/delete", R.deleteRecord, async (c, a) => ok(c, await service.deleteRecords(commandOf(c, a), p(c, "tableId"), await json(c))));
      get("/tables/:tableId/records/:recordId", R.listRecords, async (c, a) => ok(c, await service.getRecord(a, p(c, "tableId"), p(c, "recordId"))));
      patch("/tables/:tableId/records/:recordId", R.updateRecord, async (c, a) =>
        ok(c, await service.updateRecord(commandOf(c, a), p(c, "tableId"), p(c, "recordId"), expectedVersion(c), await json(c))));
      del("/tables/:tableId/records/:recordId", R.deleteRecord, async (c, a) =>
        ok(c, await service.deleteRecord(commandOf(c, a), p(c, "tableId"), p(c, "recordId"), optionalExpectedVersion(c))));
      post("/tables/:tableId/undo", R.undo, async (c, a) => ok(c, await service.undo(commandOf(c, a), p(c, "tableId"))));

      get("/tables/:tableId/export", R.export, async (c, a) => {
        const format = c.req.query("format") ?? "csv";
        if (format !== "csv" && format !== "xlsx") throw new RouteError(422, "INVALID_REQUEST", "Choose csv or xlsx");
        const fields = (c.req.query("fields") ?? "").split(",").map((key) => key.trim()).filter(Boolean);
        const tableId = p(c, "tableId");
        await service.tableById(a, tableId); // 404 before any bytes
        const file = format === "csv" ? await exportCsv(store.allRecords(a, tableId), fields) : await exportXlsx(store.allRecords(a, tableId), fields);
        const filename = exportFileName(file.name, format);
        return c.body(file.body, 200, {
          "content-type": format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="${filename.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
          "cache-control": "no-store",
        });
      });

      // Live updates: Server-Sent Events of which rows changed; the page re-reads them with its own rights.
      get("/tables/:tableId/events", R.events, async (c, a) => {
        const tableId = p(c, "tableId");
        const table = await service.tableById(a, tableId); // a table this person cannot see is a 404, never a stream
        const siblings = c.req.query("workbook") === "1" && table.baseId
          ? (await service.listTables(a, table.baseId)).filter(t => t.id !== tableId) : [];
        await events.ready();
        const encoder = new TextEncoder();
        let cleanup = () => {};
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const send = (event: string, data: unknown) => {
              try {
                controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
              } catch {
                cleanup();
              }
            };
            send("ready", { tableId });
            const unsubscribe = events.subscribe(a.workspaceId, tableId, (event) => {
              if (event.kind === "reload") send("reload", {});
              else send("change", { kind: event.kind, by: event.by, mine: event.by === a.profileId, records: event.records ?? [], more: event.more === true });
            });
            // One browser connection per workbook; sibling changes carry no row ids or values.
            const unwatchSiblings = siblings.map(t => events.subscribe(a.workspaceId, t.id, () => send("reload", {})));
            const ping = setInterval(() => {
              try {
                controller.enqueue(encoder.encode(": ping\n\n"));
              } catch {
                cleanup();
              }
            }, 25_000);
            cleanup = () => {
              clearInterval(ping);
              unsubscribe();
              unwatchSiblings.forEach(unwatch => unwatch());
            };
            c.req.raw.signal?.addEventListener("abort", () => {
              cleanup();
              try {
                controller.close();
              } catch {
                /* already closed */
              }
            });
          },
          cancel() {
            cleanup();
          },
        });
        return c.body(stream, 200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" });
      });
    },
  };
  return withBlockDatabase(block);
}

/** The block as a one-workspace host mounts it, with its settings from the environment. */
export const sheetsBlock = createSheetsBlock();
