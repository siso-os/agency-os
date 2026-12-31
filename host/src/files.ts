// Private file storage for blocks: any S3 API store (MinIO on the box; R2 or AWS work the same), path-style, with
// presigned PUT/GET so file bytes go browser <-> store and never through the API. keyFor, signPut bound to size + type,
// signGet with a download/inline disposition, size by HEAD (PROVENANCE.md names the source), with a ~60-line SigV4 query
// signer (node:crypto) in place of an AWS SDK so the host adds no dependency. Env: MINIO_ENDPOINT (server -> store),
// MINIO_PUBLIC_URL (browser -> store; defaults to the endpoint), MINIO_ACCESS_KEY_ID, MINIO_SECRET_ACCESS_KEY,
// MINIO_BUCKET (default "block-files"), MINIO_REGION (default us-east-1). Never logged.
import { createHash, createHmac } from "node:crypto";

export type S3Config = { endpoint: string; publicUrl: string; accessKeyId: string; secretAccessKey: string; bucket: string; region: string };
export type Signed = { url: string; headers: Record<string, string>; expires_at: string };

export type FileStorage = {
  identity: { origin: string; bucket: string };
  keyFor(area: string, id: string): string;
  /** Browser PUT for one key, bound to its exact size and type (signed headers: the store refuses other bytes). */
  signPut(key: string, byteSize: number, contentType: string, ttlSeconds?: number): Signed;
  /** Browser GET, served as a download (or inline for an image). */
  signGet(key: string, contentType: string, fileName: string, options?: { inline?: boolean; ttlSeconds?: number }): Signed;
  /** Size of the stored object, or null when it is not there. */
  size(key: string): Promise<number | null>;
  /** Creates the bucket if missing (idempotent). */
  ensureBucket(): Promise<void>;
};

/** Limits the host sets (from its own settings: the largest file, the allowed types). */
export type FileLimits = { maxBytes: number; types: string[] };
export type BlockFiles = { storage: FileStorage; limits(): Promise<FileLimits> };

export function s3ConfigFromEnv(env: Record<string, string | undefined>): S3Config | null {
  const endpoint = env.MINIO_ENDPOINT?.trim();
  const accessKeyId = env.MINIO_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.MINIO_SECRET_ACCESS_KEY?.trim();
  if (!endpoint || !accessKeyId || !secretAccessKey) return null;
  return { endpoint, publicUrl: env.MINIO_PUBLIC_URL?.trim() || endpoint, accessKeyId, secretAccessKey, bucket: env.MINIO_BUCKET?.trim() || "block-files", region: env.MINIO_REGION?.trim() || "us-east-1" };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const hmac = (k: Buffer | string, s: string) => createHmac("sha256", k).update(s).digest();
// RFC 3986 encoding as SigV4 wants it ('/' kept in paths).
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * SigV4 query-string presign (AWS "Authenticating Requests: Using Query Parameters"). `url` is the object URL; `headers`
 * are extra signed headers (lower-case names) the client must send exactly. Tested against AWS's published example.
 */
export function presign(o: { method: string; url: string; accessKeyId: string; secretAccessKey: string; region: string; expires: number; now: Date; headers?: Record<string, string>; query?: Record<string, string> }): string {
  const u = new URL(o.url);
  const amzDate = o.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${o.region}/s3/aws4_request`;
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries({ host: u.host, ...(o.headers ?? {}) })) headers[k.toLowerCase()] = String(v).trim();
  const names = Object.keys(headers).sort();
  const q: Record<string, string> = {
    ...(o.query ?? {}),
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${o.accessKeyId}/${scope}`, "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(o.expires), "X-Amz-SignedHeaders": names.join(";"),
  };
  const canonQuery = Object.keys(q).sort().map((k) => `${enc(k)}=${enc(q[k]!)}`).join("&");
  const canonHeaders = names.map((n) => `${n}:${headers[n]}\n`).join("");
  const canonPath = u.pathname.split("/").map((p) => enc(decodeURIComponent(p))).join("/");
  const creq = [o.method, canonPath, canonQuery, canonHeaders, names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(creq)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${o.secretAccessKey}`, day), o.region), "s3"), "aws4_request");
  const sig = createHmac("sha256", kSigning).update(sts).digest("hex");
  return `${u.origin}${canonPath}?${canonQuery}&X-Amz-Signature=${sig}`;
}

const KEY = /^files\/[a-z][a-z0-9-]{0,31}\/[0-9a-f-]{36}$/;

export function createS3Storage(cfg: S3Config, fetchImpl: typeof fetch = fetch): FileStorage {
  const objUrl = (base: string, key: string) => `${base.replace(/\/$/, "")}/${cfg.bucket}/${key}`;
  const assertKey = (key: string) => { if (!KEY.test(key)) throw new Error("Invalid file key"); };
  const sign = (method: string, base: string, key: string, ttl: number, extra: { headers?: Record<string, string>; query?: Record<string, string> } = {}) =>
    presign({ method, url: key ? objUrl(base, key) : `${base.replace(/\/$/, "")}/${cfg.bucket}`, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, expires: ttl, now: new Date(), ...extra });
  const exp = (ttl: number) => new Date(Date.now() + ttl * 1000).toISOString();
  return {
    identity: { origin: new URL(cfg.endpoint).origin, bucket: cfg.bucket },
    keyFor: (area, id) => `files/${area}/${id}`,
    signPut(key, byteSize, contentType, ttlSeconds = 900) {
      assertKey(key);
      if (!Number.isInteger(byteSize) || byteSize <= 0) throw new Error("Invalid file size");
      const headers = { "content-length": String(byteSize), "content-type": contentType };
      return { url: sign("PUT", cfg.publicUrl, key, ttlSeconds, { headers }), headers: { "content-type": contentType }, expires_at: exp(ttlSeconds) };
    },
    signGet(key, contentType, fileName, options) {
      assertKey(key);
      const ttl = Math.min(3600, Math.max(60, options?.ttlSeconds ?? 900));
      const query = { "response-content-type": contentType, "response-content-disposition": `${options?.inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(fileName)}` };
      return { url: sign("GET", cfg.publicUrl, key, ttl, { query }), headers: {}, expires_at: exp(ttl) };
    },
    async size(key) {
      assertKey(key);
      const r = await fetchImpl(sign("HEAD", cfg.endpoint, key, 60), { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(15_000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`file store HEAD ${r.status}`);
      const n = Number(r.headers.get("content-length"));
      return Number.isFinite(n) ? n : null;
    },
    async ensureBucket() {
      const head = await fetchImpl(sign("HEAD", cfg.endpoint, "", 60), { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(15_000) });
      if (head.ok) return;
      const put = await fetchImpl(sign("PUT", cfg.endpoint, "", 60), { method: "PUT", redirect: "error", signal: AbortSignal.timeout(15_000) });
      if (!put.ok && put.status !== 409) throw new Error(`file store bucket ${put.status}`);
    },
  };
}
