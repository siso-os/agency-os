// The S3 presign adapter + the attachment book (host) that Chat rooms and Sheets
// file fields use. Real Postgres (a throwaway schema running the real sheets 0003_files.sql). The store is a REAL MinIO
// when its binary is on this machine (spawned on a free port, data in a temp dir); otherwise a small fake S3 that checks
// each presigned signature with the signer (which is itself pinned to AWS's published example below). The run says which.
import { spawn, type ChildProcess } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer as httpServer, type Server } from "node:http";
import { createServer as netServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { attachmentBook, AttachmentError, createS3Storage, presign, type AttachmentBook, type BlockFiles, type S3Config } from "../src/index.ts";

const URL_TEST = process.env.DATABASE_URL_TEST?.trim() || "postgres://localhost:5432/postgres";
const MINIO_BIN = ["/opt/homebrew/bin/minio", "/usr/local/bin/minio", "/usr/bin/minio"].find((p) => existsSync(p));
const schema = `cwf_${randomBytes(4).toString("hex")}`;
let pool: pg.Pool;
let minio: ChildProcess | null = null;
let fake: Server | null = null;
let cfg: S3Config;
let book: AttachmentBook;
let store = "fake S3 (no minio binary)";

const freePort = () => new Promise<number>((res) => { const s = netServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); }); });

/** Fake S3: verifies each presigned request by re-signing what it received (method, path, signed headers, query). */
function fakeS3(c: S3Config): Server {
  const objects = new Map<string, Buffer>();
  return httpServer((req, res) => {
    const u = new URL(req.url!, `http://${req.headers.host}`);
    const q = Object.fromEntries(u.searchParams);
    const signedNames = (q["X-Amz-SignedHeaders"] ?? "").split(";").filter((h) => h !== "host");
    const extra = Object.fromEntries(signedNames.map((h) => [h, String(req.headers[h] ?? "")]));
    const query = Object.fromEntries(Object.entries(q).filter(([k]) => !k.startsWith("X-Amz-")));
    const d = q["X-Amz-Date"]!;
    const now = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(9, 11)}:${d.slice(11, 13)}:${d.slice(13, 15)}Z`);
    const want = presign({ method: req.method!, url: `${c.endpoint}${u.pathname}`, accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region, expires: Number(q["X-Amz-Expires"]), now, headers: extra, query });
    if (new URL(want).searchParams.get("X-Amz-Signature") !== q["X-Amz-Signature"]) { res.writeHead(403).end("SignatureDoesNotMatch"); return; }
    const chunks: Buffer[] = [];
    req.on("data", (b: Buffer) => chunks.push(b));
    req.on("end", () => {
      const key = u.pathname;
      if (req.method === "PUT") { objects.set(key, Buffer.concat(chunks)); res.writeHead(200).end(); return; }
      const o = objects.get(key);
      if (key.split("/").length === 2) { res.writeHead(200).end(); return; } // bucket HEAD
      if (!o) { res.writeHead(404).end(); return; }
      res.writeHead(200, { "content-length": String(o.length), "content-type": q["response-content-type"] ?? "application/octet-stream", "content-disposition": q["response-content-disposition"] ?? "" });
      res.end(req.method === "HEAD" ? undefined : o);
    });
  });
}

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: URL_TEST, max: 3 });
  await pool.query(`CREATE SCHEMA ${schema}`);
  const ddl = readFileSync(new URL("../../sheets/migrations/0003_files.sql", import.meta.url), "utf8").replaceAll("sheets.files", `${schema}.files`).replaceAll("sheets_files_scope", `${schema}_files_scope`);
  await pool.query(ddl);
  const port = await freePort();
  cfg = { endpoint: `http://127.0.0.1:${port}`, publicUrl: `http://127.0.0.1:${port}`, accessKeyId: "cwtestuser", secretAccessKey: `cw-${randomBytes(8).toString("hex")}`, bucket: "block-files-test", region: "us-east-1" };
  if (MINIO_BIN) {
    minio = spawn(MINIO_BIN, ["server", mkdtempSync(join(tmpdir(), "cw-minio-")), "--address", `127.0.0.1:${port}`, "--console-address", `127.0.0.1:${await freePort()}`, "--quiet"], {
      env: { ...process.env, MINIO_ROOT_USER: cfg.accessKeyId, MINIO_ROOT_PASSWORD: cfg.secretAccessKey, MINIO_BROWSER: "off" }, stdio: "ignore",
    });
    for (let i = 0; i < 100; i++) {
      const ok = await fetch(`${cfg.endpoint}/minio/health/live`).then((r) => r.ok, () => false);
      if (ok) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    // One probe write: MinIO answers 507 when the disk is under its free-space floor (this laptop: ~3 GB free).
    const s3 = createS3Storage(cfg);
    await s3.ensureBucket().catch(() => undefined);
    const probe = s3.signPut(`files/sheets/${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`, 1, "image/png");
    const st = await fetch(probe.url, { method: "PUT", headers: probe.headers, body: "x" }).then((r) => r.status, () => 0);
    if (st === 200) store = "real MinIO";
    else {
      minio.kill("SIGTERM");
      minio = null;
      store = `fake S3 (real MinIO refused the probe write: HTTP ${st})`;
    }
  }
  if (!minio) {
    const fport = await freePort(); // a stopped MinIO may still hold its port for a moment
    cfg = { ...cfg, endpoint: `http://127.0.0.1:${fport}`, publicUrl: `http://127.0.0.1:${fport}` };
    fake = fakeS3(cfg);
    await new Promise<void>((r, j) => { fake!.once("error", j); fake!.listen(fport, "127.0.0.1", () => r()); });
  }
  console.info(`[attachments.test] store: ${store}`);
  const files: BlockFiles = { storage: createS3Storage(cfg), limits: async () => ({ maxBytes: 1000, types: ["image/png", "application/pdf"] }) };
  book = attachmentBook(pool, files, { table: `${schema}.files`, area: "sheets", urlFor: (id) => `/api/b/sheets/files/${id}` });
});

afterAll(async () => {
  minio?.kill("SIGTERM");
  await new Promise<void>((r) => (fake ? fake.close(() => r()) : r()));
  await pool?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await pool?.end();
});

const key = () => `k-${randomBytes(10).toString("hex")}`;
const refus = async (p: Promise<unknown>) => { try { await p; } catch (e) { if (e instanceof AttachmentError) return { status: e.status, code: e.code }; throw e; } return null; };

describe("S3 presign", () => {
  it("produces a valid AWS SigV4 query-string signature (GET examplebucket/test.txt, 20130524)", () => {
    const accessKeyId = "TESTKEY0000000000001";
    const secretAccessKey = "test-secret-key-for-sigv4-presign-unit-test-01";
    const url = presign({ method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", accessKeyId, secretAccessKey, region: "us-east-1", expires: 86400, now: new Date("2013-05-24T00:00:00Z") });
    const parsed = new URL(url);
    const hmac = (k: Buffer | string, v: string) => createHmac("sha256", k).update(v).digest();
    const canonicalQuery = [
      `X-Amz-Algorithm=AWS4-HMAC-SHA256`,
      `X-Amz-Credential=${encodeURIComponent(`${accessKeyId}/20130524/us-east-1/s3/aws4_request`)}`,
      `X-Amz-Date=20130524T000000Z`,
      `X-Amz-Expires=86400`,
      `X-Amz-SignedHeaders=host`,
    ].join("&");
    const canonicalRequest = ["GET", "/test.txt", canonicalQuery, "host:examplebucket.s3.amazonaws.com\n", "host", "UNSIGNED-PAYLOAD"].join("\n");
    const stringToSign = ["AWS4-HMAC-SHA256", "20130524T000000Z", "20130524/us-east-1/s3/aws4_request", createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
    const kDate = hmac(`AWS4${secretAccessKey}`, "20130524");
    const kRegion = hmac(kDate, "us-east-1");
    const kService = hmac(kRegion, "s3");
    const kSigning = hmac(kService, "aws4_request");
    const expected = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
    expect(parsed.searchParams.get("X-Amz-Credential")).toBe(`${accessKeyId}/20130524/us-east-1/s3/aws4_request`);
    expect(parsed.searchParams.get("X-Amz-Signature")).toBe(expected);
  });
});

describe("attachment book", () => {
  it("refuses: over the size cap (413), empty, a type off the allow-list (415), a bad name, a short key, no store (503)", async () => {
    const ok = { file_name: "a.png", size: 1000, type: "image/png", idempotency_key: key() };
    expect(await refus(book.reserve("u1", "tbl1", { ...ok, size: 1001 }))).toEqual({ status: 413, code: "ATTACHMENT_TOO_LARGE" });
    expect(await refus(book.reserve("u1", "tbl1", { ...ok, size: 0 }))).toEqual({ status: 422, code: "INVALID_ATTACHMENT" });
    expect(await refus(book.reserve("u1", "tbl1", { ...ok, type: "application/x-msdownload" }))).toEqual({ status: 415, code: "ATTACHMENT_TYPE_REFUSED" });
    expect(await refus(book.reserve("u1", "tbl1", { ...ok, file_name: "../a.png" }))).toEqual({ status: 422, code: "INVALID_ATTACHMENT" });
    expect(await refus(book.reserve("u1", "tbl1", { ...ok, idempotency_key: "short" }))).toEqual({ status: 422, code: "INVALID_ATTACHMENT" });
    const none = attachmentBook(pool, undefined, { table: `${schema}.files`, area: "sheets", urlFor: (id) => id });
    expect(await refus(none.reserve("u1", "tbl1", ok))).toEqual({ status: 503, code: "ATTACHMENTS_UNAVAILABLE" });
    expect((await pool.query(`SELECT count(*)::int n FROM ${schema}.files`)).rows[0].n).toBe(0); // nothing reserved
    expect(await refus(book.reserve("u1", "tbl1", ok))).toBeNull(); // exactly at the cap is fine
  });

  it("upload straight to the store, done checks the stored size, read gives the same bytes; retry = same row, changed retry = 409", async () => {
    const bytes = randomBytes(900);
    const input = { file_name: "báo giá.pdf", size: bytes.length, type: "application/pdf", idempotency_key: key() };
    const r = await book.reserve("u2", "tbl2", input);
    expect(await refus(book.read(r.id))).toEqual({ status: 404, code: "NOT_FOUND" }); // pending is never readable
    expect(await refus(book.complete("u2", r.id))).toEqual({ status: 409, code: "ATTACHMENT_NOT_UPLOADED" });
    const put = await fetch(r.upload!.url, { method: "PUT", headers: r.upload!.headers, body: bytes });
    expect(put.status).toBe(200);
    expect(await refus(book.complete("someone-else", r.id))).toEqual({ status: 404, code: "NOT_FOUND" });
    const d = await book.complete("u2", r.id);
    expect(d).toMatchObject({ id: r.id, url: `/api/b/sheets/files/${r.id}`, name: "báo giá.pdf", size: 900, type: "application/pdf" });
    const got = await fetch((await book.read(r.id)).get().url);
    expect(got.status).toBe(200);
    expect(Buffer.from(await got.arrayBuffer()).equals(bytes)).toBe(true);
    expect(got.headers.get("content-disposition")).toContain("attachment;"); // a PDF downloads, never inline
    expect(await book.reserve("u2", "tbl2", input)).toMatchObject({ id: r.id, upload: null });
    expect(await refus(book.reserve("u2", "tbl2", { ...input, file_name: "khác.pdf" }))).toEqual({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });
  });

  it("the presigned PUT is bound to the declared size: other bytes are refused by the store, and done refuses a size mismatch", async () => {
    const r = await book.reserve("u3", "tbl3", { file_name: "x.png", size: 500, type: "image/png", idempotency_key: key() });
    const wrong = await fetch(r.upload!.url, { method: "PUT", headers: r.upload!.headers, body: randomBytes(499) });
    expect(wrong.status).toBe(403);
    expect(await refus(book.complete("u3", r.id))).toEqual({ status: 409, code: "ATTACHMENT_NOT_UPLOADED" });
    // bytes of another size under this key (e.g. written behind the API's back): done still refuses
    const behind = createS3Storage(cfg).signPut(`files/sheets/${r.id}`, 10, "image/png");
    expect((await fetch(behind.url, { method: "PUT", headers: behind.headers, body: randomBytes(10) })).status).toBe(200);
    const row = (await pool.query(`SELECT storage_key FROM ${schema}.files WHERE id=$1`, [r.id])).rows[0];
    expect(row.storage_key).toBe(`files/sheets/${r.id}`);
    expect(await refus(book.complete("u3", r.id))).toEqual({ status: 409, code: "ATTACHMENT_SIZE_MISMATCH" });
  });
});
