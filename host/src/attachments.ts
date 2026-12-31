// The attachment book: one for any block table (chat.attachments, sheets.files). Presigned upload straight to the store
// instead of bytes through the API, so no thumbnails; the size cap and type allow-list come from the host (its own
// settings); the block authorizes the scope (room, sheet) before every call. The rules: a file-name check, empty and
// oversize refusals, an immutable reservation keyed by (uploader, idempotency key) whose retry with other
// bytes/name/scope is a 409, `ready` only after the stored object is checked, reads only of ready rows. PROVENANCE.md
// names the source it was adapted from.
import { randomUUID } from "node:crypto";
import type pg from "pg";
import type { BlockFiles } from "./files.ts";

export class AttachmentError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const invalid = (m: string) => new AttachmentError(422, "INVALID_ATTACHMENT", m);
export const unavailable = () => new AttachmentError(503, "ATTACHMENTS_UNAVAILABLE", "Chưa bật lưu tệp (MinIO) — thử lại sau");
const NAME_OK = (v: string) => v.length >= 1 && v.length <= 255 && !/[\x00-\x1f\x7f/\\]/.test(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type AttachmentRow = {
  id: string; scope: string; file_name: string; content_type: string; byte_size: number; storage_key: string;
  storage_origin: string; storage_bucket: string; status: "pending" | "ready"; created_by: string; idempotency_key: string; created_at: Date;
};
export type AttachmentDescriptor = { id: string; url: string; name: string; size: number; type: string };

export type AttachmentBook = {
  /** Validates and reserves one upload in `scope`; returns the presigned PUT. Same key + same file => same reservation. */
  reserve(userId: string, scope: string, input: { file_name?: unknown; size?: unknown; type?: unknown; idempotency_key?: unknown }): Promise<{ id: string; upload: { url: string; headers: Record<string, string>; expires_at: string } | null; file: AttachmentDescriptor }>;
  /** The uploader says the bytes are up: the store must hold exactly byte_size bytes, then the row is ready. */
  complete(userId: string, id: string): Promise<AttachmentDescriptor>;
  /** A ready row (the caller then authorizes row.scope) and its presigned GET. */
  read(id: string): Promise<{ row: AttachmentRow; get: (inline?: boolean) => { url: string } }>;
};

export function attachmentBook(pool: pg.Pool, files: BlockFiles | undefined, o: { table: string; area: string; urlFor: (id: string) => string }): AttachmentBook {
  if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(o.table)) throw new Error("attachment table must be schema.table");
  const descriptor = (r: AttachmentRow): AttachmentDescriptor => ({ id: r.id, url: o.urlFor(r.id), name: r.file_name, size: Number(r.byte_size), type: r.content_type });
  let bucketReady: Promise<void> | null = null;
  return {
    async reserve(userId, scope, input) {
      if (!files) throw unavailable();
      const name = typeof input.file_name === "string" ? input.file_name.trim() : "";
      if (!NAME_OK(name)) throw invalid("Tên tệp không hợp lệ (1-255 ký tự, không có / \\ hay ký tự điều khiển)");
      const size = input.size;
      if (typeof size !== "number" || !Number.isInteger(size) || size < 0) throw invalid("Kích thước tệp không hợp lệ");
      if (size === 0) throw invalid("Tệp rỗng");
      const limits = await files.limits();
      if (size > limits.maxBytes) throw new AttachmentError(413, "ATTACHMENT_TOO_LARGE", `Tệp quá ${Math.floor(limits.maxBytes / 1048576)} MB, chọn tệp nhỏ hơn`);
      const type = typeof input.type === "string" ? input.type.trim().toLowerCase() : "";
      if (!limits.types.includes(type)) throw new AttachmentError(415, "ATTACHMENT_TYPE_REFUSED", `Không nhận loại tệp ${type || "(trống)"}; chỉ: ${limits.types.join(", ")}`);
      const key = input.idempotency_key;
      if (typeof key !== "string" || key.length < 16 || key.length > 200) throw invalid("idempotency_key phải 16-200 ký tự");
      const id = randomUUID();
      const storageKey = files.storage.keyFor(o.area, id);
      await pool.query(
        `INSERT INTO ${o.table} (id, scope, file_name, content_type, byte_size, storage_key, storage_origin, storage_bucket, created_by, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (created_by, idempotency_key) DO NOTHING`,
        [id, scope, name, type, size, storageKey, files.storage.identity.origin, files.storage.identity.bucket, userId, key],
      );
      const row = (await pool.query<AttachmentRow>(`SELECT * FROM ${o.table} WHERE created_by=$1 AND idempotency_key=$2`, [userId, key])).rows[0];
      if (!row) throw unavailable();
      if (row.scope !== scope || row.file_name !== name || Number(row.byte_size) !== size || row.content_type !== type) {
        throw new AttachmentError(409, "IDEMPOTENCY_KEY_REUSED", "Tệp tải lên đã đổi — chọn lại tệp");
      }
      if (row.status === "ready") return { id: row.id, upload: null, file: descriptor(row) };
      bucketReady ??= files.storage.ensureBucket().catch((e) => { bucketReady = null; throw e; });
      await bucketReady;
      return { id: row.id, upload: files.storage.signPut(row.storage_key, size, type), file: descriptor(row) };
    },
    async complete(userId, id) {
      if (!files) throw unavailable();
      if (!UUID.test(id)) throw new AttachmentError(404, "NOT_FOUND", "Không tìm thấy tệp");
      const row = (await pool.query<AttachmentRow>(`SELECT * FROM ${o.table} WHERE id=$1 AND created_by=$2`, [id, userId])).rows[0];
      if (!row) throw new AttachmentError(404, "NOT_FOUND", "Không tìm thấy tệp");
      if (row.status === "ready") return descriptor(row);
      if (row.storage_origin !== files.storage.identity.origin || row.storage_bucket !== files.storage.identity.bucket) throw unavailable();
      const stored = await files.storage.size(row.storage_key);
      if (stored === null) throw new AttachmentError(409, "ATTACHMENT_NOT_UPLOADED", "Tệp chưa tải lên xong");
      if (stored !== Number(row.byte_size)) throw new AttachmentError(409, "ATTACHMENT_SIZE_MISMATCH", "Tệp trên kho khác kích thước đã khai");
      await pool.query(`UPDATE ${o.table} SET status='ready' WHERE id=$1`, [id]);
      return descriptor({ ...row, status: "ready" });
    },
    async read(id) {
      if (!UUID.test(id)) throw new AttachmentError(404, "NOT_FOUND", "Không tìm thấy tệp");
      const row = (await pool.query<AttachmentRow>(`SELECT * FROM ${o.table} WHERE id=$1 AND status='ready'`, [id])).rows[0];
      if (!row) throw new AttachmentError(404, "NOT_FOUND", "Không tìm thấy tệp");
      if (!files || row.storage_origin !== files.storage.identity.origin || row.storage_bucket !== files.storage.identity.bucket) throw unavailable();
      const raster = /^image\/(png|jpeg|webp|gif)$/.test(row.content_type);
      return { row, get: (inline = true) => files.storage.signGet(row.storage_key, row.content_type, row.file_name, { inline: inline && raster }) };
    },
  };
}

