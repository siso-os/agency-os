// The sheets contract (block-neutral ids for people and roles, the erpRecord type). Where it came from: PROVENANCE.md.
import { z } from "zod";

/**
 * Sheets: user-made tables stored in the host's Postgres, in the block's own schema, and drawn
 * by the block's own page.
 *
 * These schemas are the contract between the browser and the block's API. The API is the only thing
 * that owns the database; nothing here carries a workspace id or a
 * system field.
 */

/**
 * Every field type, after Airtable's. The first nine are the originals (and the native record
 * table's own types); the names stay so stored columns keep working. `text` is "Single line
 * text", `boolean` "Checkbox", `select`/`multiSelect` "Single/Multiple select", `links` "URL".
 */
export const sheetColumnTypes = [
  "text", "number", "currency", "date", "dateTime", "boolean", "select", "multiSelect", "links",
  "longText", "email", "phone", "barcode", "percent", "duration", "rating", "attachment", "user",
  "recordLink", "lookup", "rollup", "count", "formula", "createdTime", "lastModifiedTime",
  "createdBy", "lastModifiedBy", "autonumber", "button",
  // SISO block: a row linked to a record of the host's ERP (a product SKU), read through host.lookup.
  "erpRecord",
] as const;
export const sheetColumnTypeSchema = z.enum(sheetColumnTypes);
export type SheetColumnType = z.infer<typeof sheetColumnTypeSchema>;

/** Types whose value the API works out when it reads a row. A row never stores them. */
export const sheetComputedColumnTypes = [
  "lookup", "rollup", "count", "formula", "createdTime", "lastModifiedTime", "createdBy", "lastModifiedBy", "autonumber", "button",
] as const satisfies readonly SheetColumnType[];
export function isComputedSheetColumnType(type: SheetColumnType): boolean {
  return (sheetComputedColumnTypes as readonly string[]).includes(type);
}

/** Sheet and column ids are UUIDs; field names are lowerCamelCase identifiers. */
const metadataId = z.string().trim().min(1).max(64);
const fieldName = z.string().trim().min(1).max(64);
const label = z.string().trim().min(1).max(120);
const description = z.string().trim().max(2000);
/** A host's person ids and role names are strings (any host's key type fits). */
const personId = z.string().regex(/^[A-Za-z0-9_.:@-]{1,64}$/);
const roleName = z.string().trim().min(1).max(120);
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const sheetRollupFunctions = ["sum", "average", "min", "max", "count", "countAll", "concat", "unique", "and", "or"] as const;
export type SheetRollupFunction = (typeof sheetRollupFunctions)[number];

/**
 * A field's own settings. Only the keys its type uses are kept; the API refuses a config that
 * points at a field or table that is not there.
 */
export const sheetColumnConfigSchema = z.object({
  /** number, percent, currency, rollup: decimal places shown. */
  numberFormat: z.enum(["number", "vnd", "percent"]).optional(),
  decimals: z.number().int().min(0).max(8).optional(),
  /** currency: the default code for a new value. */
  currencyCode: z.string().regex(/^[A-Z]{3}$/).optional(),
  /** rating: the number of stars. */
  max: z.number().int().min(1).max(10).optional(),
  /** duration: how it is shown and typed. Stored in seconds. */
  durationFormat: z.enum(["h:mm", "h:mm:ss"]).optional(),
  /** formula: the expression (see sheet-formula.ts). */
  expression: z.string().max(4000).optional(),
  /** recordLink: the table this field links to. */
  linkedTableId: uuid.optional(),
  /** lookup, rollup, count: which link field of this table to follow. */
  linkFieldKey: fieldName.optional(),
  /** lookup, rollup: which field of the linked table to read. */
  targetFieldKey: fieldName.optional(),
  rollup: z.enum(sheetRollupFunctions).optional(),
  /** button: its label and the URL it opens; `{Field}` in the URL is replaced by that field's value. */
  buttonLabel: z.string().trim().min(1).max(60).optional(),
  url: z.string().trim().max(2000).optional(),
  /** date/dateTime: show the time too. */
  includeTime: z.boolean().optional(),
  /** erpRecord: which kind of host record it names (the lookupKind setting by default, "product" = a product SKU). */
  erpKind: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/).optional(),
}).strict();
export type SheetColumnConfig = z.infer<typeof sheetColumnConfigSchema>;

export const sheetColumnOptionSchema = z.object({
  value: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  color: z.string().trim().min(1).max(32).optional(),
}).strict();
export type SheetColumnOption = z.infer<typeof sheetColumnOptionSchema>;

export const sheetColumnSchema = z.object({
  /** The handle for renaming and deleting the column. */
  id: metadataId,
  /** The record key this column reads and writes. */
  key: fieldName,
  label,
  type: sheetColumnTypeSchema,
  /** The sheet's label identifier — its primary column. Never deletable. */
  isLabel: z.boolean(),
  /** Reserved for the primary column's clarity; columns people make are not system fields. */
  isSystem: z.boolean(),
  /** False when a column is read-only, or when the viewer may only read the table. */
  editable: z.boolean(),
  options: z.array(sheetColumnOptionSchema),
  description: description.nullable().default(null),
  config: sheetColumnConfigSchema.default({}),
}).strict();
export type SheetColumn = z.infer<typeof sheetColumnSchema>;

export const sheetTableSchema = z.object({
  id: metadataId,
  nameSingular: fieldName,
  namePlural: fieldName,
  labelSingular: label,
  labelPlural: label,
  icon: z.string().trim().min(1).max(64),
  /** A source sheet may have no columns yet. */
  columns: z.array(sheetColumnSchema),
  /** The base it belongs to. */
  baseId: uuid.nullable().default(null),
  description: description.nullable().default(null),
  position: z.number().int().nonnegative().default(0),
  /** True when the table is limited to some roles. */
  restricted: z.boolean().default(false),
}).strict();
export type SheetTable = z.infer<typeof sheetTableSchema>;
export const sheetTableListSchema = z.array(sheetTableSchema);

export const sheetTableCreateSchema = z.object({ labelSingular: label, labelPlural: label, baseId: uuid.optional() }).strict();
export const sheetTableUpdateSchema = z
  .object({ labelSingular: label.optional(), labelPlural: label.optional(), description: description.nullable().optional() })
  .strict()
  .refine((value) => value.labelSingular !== undefined || value.labelPlural !== undefined || value.description !== undefined, { message: "A change needs a label or a description" });
export type SheetTableCreate = z.infer<typeof sheetTableCreateSchema>;
export type SheetTableUpdate = z.infer<typeof sheetTableUpdateSchema>;

export const sheetColumnCreateSchema = z
  .object({
    label,
    type: sheetColumnTypeSchema,
    options: z.array(sheetColumnOptionSchema).min(1).max(200).optional(),
    description: description.optional(),
    config: sheetColumnConfigSchema.optional(),
    /** Where it goes, counted from 0 at the left; omitted, it goes last. */
    position: z.number().int().min(0).max(10_000).optional(),
    /** Copy this field's settings (and, with copyValues, every row's value) into the new one. */
    duplicateOf: metadataId.optional(),
    copyValues: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.type === "select" || value.type === "multiSelect" || value.options === undefined, { message: "Only a select column takes options" });
/**
 * A change to a field. A new `type` converts every stored value it can; values it cannot are
 * dropped, which is why the page asks first (see the conversion preview).
 */
export const sheetColumnUpdateSchema = z
  .object({
    label: label.optional(),
    options: z.array(sheetColumnOptionSchema).min(1).max(200).optional(),
    type: sheetColumnTypeSchema.optional(),
    description: description.nullable().optional(),
    config: sheetColumnConfigSchema.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), { message: "A change needs at least one setting" });

/** What changing a field's type would do to the values already in it. */
export const sheetColumnConversionSchema = z.object({
  total: z.number().int().nonnegative(),
  converted: z.number().int().nonnegative(),
  lost: z.number().int().nonnegative(),
  /** A few values that would be lost, as text. */
  lostExamples: z.array(z.string().max(120)).max(5),
}).strict();
export type SheetColumnConversion = z.infer<typeof sheetColumnConversionSchema>;
export type SheetColumnCreate = z.infer<typeof sheetColumnCreateSchema>;
export type SheetColumnUpdate = z.infer<typeof sheetColumnUpdateSchema>;

/**
 * A row's optimistic version: what an edit or a delete sends as `If-Match` to say which row it saw.
 * It is a Postgres integer, so it stops at 2^31 - 1.
 */
export const sheetRecordVersionSchema = z.number().int().positive().max(2_147_483_647);
export type SheetRecordVersion = z.infer<typeof sheetRecordVersionSchema>;

/**
 * A record as the browser sees it: its id, optimistic version, and values of the table's columns.
 * Currency cells keep `{ amountMicros, currencyCode }`; money stays in integer micros.
 */
export const sheetRecordSchema = z.looseObject({ id: z.string().min(1), version: sheetRecordVersionSchema });
export type SheetRecord = z.infer<typeof sheetRecordSchema>;

export const sheetRecordListSchema = z.object({
  records: z.array(sheetRecordSchema),
  totalCount: z.number().int().nonnegative(),
}).strict();
export type SheetRecordList = z.infer<typeof sheetRecordListSchema>;

/** One cell edit, or a whole new row: column key to value, never the id or a system field. */
export const sheetRecordValuesSchema = z.record(z.string().trim().min(1).max(64), z.unknown());
export const sheetRecordCreateSchema = z.object({ values: sheetRecordValuesSchema }).strict();
export const sheetRecordUpdateSchema = z.object({ values: sheetRecordValuesSchema }).strict();
export type SheetRecordWrite = z.infer<typeof sheetRecordCreateSchema>;

/**
 * A delete answers `{ deleted: true }`. A row delete may send the row's version as `If-Match`,
 * as an edit does: given and stale, the row is kept and the answer is 409 SHEETS_VERSION_CONFLICT,
 * so a stale tab cannot delete a row someone has just changed. Without it the row is deleted
 * as before (tabs still on the older page send none).
 */
export const sheetDeleteResultSchema = z.object({ deleted: z.literal(true) }).strict();
export type SheetDeleteResult = z.infer<typeof sheetDeleteResultSchema>;

/**
 * One person's view of one table: how they have it sorted and which columns they have hidden.
 * A view is personal — the same table can be sorted two ways for two people — so this is stored
 * per person and never changes the table, another person's view, or the rows themselves.
 */
export const sheetSortSchema = z.object({ fieldKey: fieldName, direction: z.enum(["asc", "desc"]) }).strict();
export type SheetSort = z.infer<typeof sheetSortSchema>;

export const sheetViewStateSchema = z
  .object({ sorts: z.array(sheetSortSchema).max(8), hiddenFields: z.array(fieldName).max(200) })
  .strict();
export type SheetViewState = z.infer<typeof sheetViewStateSchema>;

export const SHEET_VIEW_STATE_EMPTY: SheetViewState = { sorts: [], hiddenFields: [] };

/* ------------------------------------------------------------------------------------------- */
/* Saved views: several named views per table, shared by everyone who can open the table.      */
/* ------------------------------------------------------------------------------------------- */

export const sheetFilterOperators = ["contains", "notContains", "is", "isNot", "isEmpty", "isNotEmpty", "gt", "lt"] as const;
export type SheetFilterOperator = (typeof sheetFilterOperators)[number];
export const sheetFilterSchema = z.object({
  fieldKey: fieldName,
  operator: z.enum(sheetFilterOperators),
  value: z.string().max(500).default(""),
}).strict();
export type SheetFilter = z.infer<typeof sheetFilterSchema>;

/**
 * How a saved view lays its rows out (Airtable's view kinds).
 * grid = the table; kanban = a column per choice of `stackBy` (a single-select field), cards drag between them;
 * gallery = cards, the first image of `coverField` (an attachment field) on top; calendar = a month, rows on their
 * `dateField` (a date or date-time field); form = a page to add one row at a time. Filters, sorts and search apply to
 * every kind. Views saved before this change read back as grid.
 */
export const sheetViewLayouts = ["grid", "kanban", "gallery", "calendar", "form"] as const;
export type SheetViewLayout = (typeof sheetViewLayouts)[number];

export const sheetSavedViewStateSchema = z.object({
  sorts: z.array(sheetSortSchema).max(8).default([]),
  hiddenFields: z.array(fieldName).max(200).default([]),
  filters: z.array(sheetFilterSchema).max(20).default([]),
  groupBy: fieldName.nullable().default(null),
  layout: z.enum(sheetViewLayouts).default("grid"),
  stackBy: fieldName.nullable().default(null),
  dateField: fieldName.nullable().default(null),
  coverField: fieldName.nullable().default(null),
}).strict();
export type SheetSavedViewState = z.infer<typeof sheetSavedViewStateSchema>;
/** What a caller may send: the layout settings may be left out (they default to the grid). */
export type SheetSavedViewStateInput = z.input<typeof sheetSavedViewStateSchema>;

export const sheetViewSchema = z.object({
  id: uuid,
  name: label,
  position: z.number().int().nonnegative(),
  state: sheetSavedViewStateSchema,
}).strict();
export type SheetView = z.infer<typeof sheetViewSchema>;
export const sheetViewListSchema = z.array(sheetViewSchema);
export const sheetViewCreateSchema = z.object({ name: label, state: sheetSavedViewStateSchema.optional(), duplicateOf: uuid.optional() }).strict();
export const sheetViewUpdateSchema = z
  .object({ name: label.optional(), state: sheetSavedViewStateSchema.optional() })
  .strict()
  .refine((value) => value.name !== undefined || value.state !== undefined, { message: "A change needs a name or a view" });
export type SheetViewCreate = z.infer<typeof sheetViewCreateSchema>;
export type SheetViewUpdate = z.infer<typeof sheetViewUpdateSchema>;

/* ------------------------------------------------------------------------------------------- */
/* Bases: the Sheets home lists them; a base holds tables. Star and last-opened are per person. */
/* ------------------------------------------------------------------------------------------- */

export const sheetBaseColors = ["pink", "purple", "blue", "sky", "teal", "green", "yellow", "orange", "red", "gray", "rose", "blush", "berry"] as const;
export const sheetBaseSchema = z.object({
  id: uuid,
  name: label,
  color: z.enum(sheetBaseColors),
  initials: z.string().trim().max(3).default(""),
  tableCount: z.number().int().nonnegative(),
  starred: z.boolean(),
  lastOpenedAt: z.string().nullable(),
  createdAt: z.string(),
}).strict();
export type SheetBase = z.infer<typeof sheetBaseSchema>;
export const sheetBaseListSchema = z.array(sheetBaseSchema);
export const sheetBaseCreateSchema = z.object({ name: label, color: z.enum(sheetBaseColors).optional(), initials: z.string().trim().max(3).optional() }).strict();
export const sheetBaseUpdateSchema = z
  .object({ name: label.optional(), color: z.enum(sheetBaseColors).optional(), initials: z.string().trim().max(3).optional() })
  .strict()
  .refine((value) => value.name !== undefined || value.color !== undefined || value.initials !== undefined, { message: "A change needs a name or appearance" });
export const sheetBaseDuplicateSchema = z.object({}).strict();

/** The caller's own star and "opened now"; never changes the base for anyone else. */
export const sheetBasePersonUpdateSchema = z
  .object({ starred: z.boolean().optional(), opened: z.literal(true).optional() })
  .strict()
  .refine((value) => value.starred !== undefined || value.opened !== undefined, { message: "A change needs a star or an open" });
export type SheetBaseCreate = z.infer<typeof sheetBaseCreateSchema>;
export type SheetBaseUpdate = z.infer<typeof sheetBaseUpdateSchema>;
export type SheetBasePersonUpdate = z.infer<typeof sheetBasePersonUpdateSchema>;

/* ------------------------------------------------------------------------------------------- */
/* Who can see a table, and the people a User field can name.                                   */
/* ------------------------------------------------------------------------------------------- */

export const sheetAccessSchema = z.object({
  /** Every role of the workspace, and whether it may see this table. */
  roles: z.array(z.object({ id: roleName, name: roleName, allowed: z.boolean() }).strict()),
  /** False: no limit, every role with sheets.read sees it. */
  restricted: z.boolean(),
}).strict();
export type SheetAccess = z.infer<typeof sheetAccessSchema>;
/** An empty list lifts the limit. */
export const sheetAccessUpdateSchema = z.object({ roleIds: z.array(roleName).max(100) }).strict();
export type SheetAccessUpdate = z.infer<typeof sheetAccessUpdateSchema>;

export const sheetPersonSchema = z.object({ id: personId, name: z.string().min(1).max(200), avatarUrl: z.string().nullable() }).strict();
export type SheetPerson = z.infer<typeof sheetPersonSchema>;
export const sheetPersonListSchema = z.array(sheetPersonSchema);

/** A stored attachment value: a link (https://…) and the name shown for it. The block stores no files itself. */
export const sheetAttachmentSchema = z.object({
  url: z.string().trim().max(2000).refine((url) => /^https?:\/\/\S+$/i.test(url), "needs a link starting http:// or https://"),
  name: z.string().trim().min(1).max(200),
}).strict();
export type SheetAttachment = z.infer<typeof sheetAttachmentSchema>;
/** A linked row as a read shows it. A write sends only the ids. */
export const sheetLinkedRecordSchema = z.object({ id: uuid, label: z.string().max(500) }).strict();
export type SheetLinkedRecord = z.infer<typeof sheetLinkedRecordSchema>;
