export const SCHEMA: "agency-os.storefront-seo-isolation-guard/1";

export const DEFAULT_HYDRATION_LIMITS: Readonly<{
  maxHydrationDelayMs: 500;
  maxTotalHydrationMs: 2500;
}>;

export const DEFAULT_ERGONOMICS_FLOOR: Readonly<{
  minContrastRatio: 4.5;
  minTapTargetPx: 44;
  minTextPx: 12;
  minInputFontPx: 16;
  maxHorizontalOverflowPx: 0;
  maxViewportWidthPx: 390;
}>;

export type AuditSubsystem =
  | "manifest"
  | "robots"
  | "sitemap"
  | "html"
  | "feed-parity"
  | "hydration-ergonomics"
  | "dist";

export interface AuditFinding {
  code: string;
  subsystem: AuditSubsystem;
  target: string;
  reason: string;
  detail?: Record<string, unknown>;
}

export class StorefrontSeoIsolationError extends Error {
  readonly code: string;
  constructor(code: string, message: string);
}

export interface BrandManifest {
  origin: string;
  publicUrl?: string;
  brandName: string;
  slug: string;
  orderingEnabled: boolean;
  locales: readonly string[];
}

export interface NormalizedBrandManifest {
  origin: string;
  publicUrl: string;
  brandName: string;
  slug: string;
  orderingEnabled: boolean;
  locales: string[];
}

export interface ManifestValidationResult {
  ok: boolean;
  mode: "commerce" | "showcase" | null;
  manifest: NormalizedBrandManifest | null;
  findings: AuditFinding[];
}

export interface RobotsAuditResult {
  ok: boolean;
  sitemaps: string[];
  findings: AuditFinding[];
}

export interface SitemapAuditResult {
  ok: boolean;
  urls: string[];
  missingUrls: string[];
  findings: AuditFinding[];
}

export interface AuditHtmlPageOptions {
  brandOrigin?: string;
  primaryOrigin?: string;
  primaryBrandName?: string;
  forbiddenTerms?: readonly string[];
  requireProductJsonLd?: boolean;
  orderingEnabled?: boolean;
  filePath?: string;
}

export interface HtmlPageAuditResult {
  ok: boolean;
  title: string | null;
  description: string | null;
  canonical: string | null;
  jsonLdBlocks: unknown[];
  products: Array<Record<string, unknown>>;
  findings: AuditFinding[];
}

export interface MerchantFeedItem {
  id?: string;
  sku?: string;
  price: number | string;
  currency?: string;
  priceCurrency?: string;
  availability: string;
  gtin?: string | null;
  mpn?: string | null;
  brand: string | { name: string };
  url?: string;
  link?: string;
  image?: string;
  image_link?: string;
  imageLink?: string;
}

export interface FeedParityResult {
  ok: boolean;
  checkedCount: number;
  matchedCount: number;
  findings: AuditFinding[];
}

export interface IslandHydrationMetric {
  name?: string;
  hydrationDelayMs?: number;
  firstPaintMs?: number;
  hydratedAtMs?: number;
  totalHydrationMs?: number;
}

export interface HydrationAndErgonomicsMetrics {
  hydrationDelayMs?: number;
  firstPaintMs?: number;
  hydratedAtMs?: number;
  totalHydrationMs?: number;
  islands?: readonly IslandHydrationMetric[];
  hydration?: {
    hydrationDelayMs?: number;
    firstPaintMs?: number;
    hydratedAtMs?: number;
    totalHydrationMs?: number;
    islands?: readonly IslandHydrationMetric[];
  };
  contrastRatio?: number;
  minContrastRatio?: number;
  tapTargetPx?: number;
  minTapTargetPx?: number;
  minTextPx?: number;
  textSizePx?: number;
  inputFontPx?: number;
  minInputFontPx?: number;
  horizontalOverflowPx?: number;
  zoom200HorizontalOverflowPx?: number;
  horizontalOverflowZoom200Px?: number;
  viewportWidthPx?: number;
  zoom200?: {
    horizontalOverflowPx?: number;
  };
  ergonomics?: {
    contrastRatio?: number;
    minContrastRatio?: number;
    tapTargetPx?: number;
    minTapTargetPx?: number;
    minTextPx?: number;
    textSizePx?: number;
    inputFontPx?: number;
    minInputFontPx?: number;
    horizontalOverflowPx?: number;
    zoom200HorizontalOverflowPx?: number;
    horizontalOverflowZoom200Px?: number;
    viewportWidthPx?: number;
    zoom200?: {
      horizontalOverflowPx?: number;
    };
  };
}

export interface HydrationAndErgonomicsOverrides {
  maxHydrationDelayMs?: number;
  maxTotalHydrationMs?: number;
  minContrastRatio?: number;
  minTapTargetPx?: number;
  minTextPx?: number;
  minInputFontPx?: number;
  maxHorizontalOverflowPx?: number;
  maxViewportWidthPx?: number;
}

export interface HydrationAndErgonomicsResult {
  ok: boolean;
  limits: {
    maxHydrationDelayMs: number;
    maxTotalHydrationMs: number;
    minContrastRatio: number;
    minTapTargetPx: number;
    minTextPx: number;
    minInputFontPx: number;
    maxHorizontalOverflowPx: number;
    maxViewportWidthPx: number;
  };
  findings: AuditFinding[];
}

export interface StaticStorefrontConfig {
  brandOrigin: string;
  primaryOrigin: string;
  primaryBrandName: string;
  brandManifest?: BrandManifest | Record<string, unknown>;
  primaryManifest?: BrandManifest | Record<string, unknown>;
  forbiddenTerms?: readonly string[];
  expectedUrls?: readonly string[];
  productUrlPattern?: RegExp | string;
  requireProductJsonLdForAll?: boolean;
  feedPath?: string;
  feedItems?: readonly MerchantFeedItem[];
  metricsPath?: string;
  metrics?: HydrationAndErgonomicsMetrics;
  orderingEnabled?: boolean;
  trailingSlash?: "never" | "always";
}

export interface StaticStorefrontDistResult {
  schema: typeof SCHEMA;
  ok: boolean;
  stats: {
    htmlPagesScanned: number;
    productPagesVerified: number;
    sitemapUrlsCount: number;
    feedItemsChecked: number;
    manifestChecked: boolean;
    metricsChecked: boolean;
    findingsCount: number;
    byCode: Record<string, number>;
  };
  findings: AuditFinding[];
}

export interface ParsedCliArgs {
  dist?: string;
  brandOrigin?: string;
  primaryOrigin?: string;
  primaryBrand?: string;
  feed?: string;
  manifest?: string;
  primaryManifest?: string;
  metrics?: string;
  expectedUrls: string[];
  forbiddenTerms: string[];
  trailingSlash: "never" | "always";
  json: boolean;
  help: boolean;
}

export interface CliIo {
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

export function normalizeForMatch(text: string): string;
export function normalizeOrigin(
  raw: unknown,
): { ok: true; origin: string; hostname: string } | { ok: false; reason: string };
export function normalizeAvailability(raw: unknown): string | null;

export function validateBrandManifest(
  manifest: unknown,
  primaryManifest?: unknown,
): ManifestValidationResult;

export function auditRobotsTxt(
  robotsText: string,
  brandOrigin: string,
  primaryOrigin?: string,
): RobotsAuditResult;

export function auditSitemapXml(
  sitemapXml: string,
  brandOrigin: string,
  primaryOrigin?: string,
  expectedUrls?: readonly string[],
): SitemapAuditResult;

export function auditHtmlPage(
  html: string,
  pageUrl: string,
  options?: AuditHtmlPageOptions,
): HtmlPageAuditResult;

export function auditFeedHtmlParity(
  feedItems:
    | readonly MerchantFeedItem[]
    | { items?: readonly MerchantFeedItem[]; products?: readonly MerchantFeedItem[] },
  pageJsonLdMap: Map<string, unknown> | Record<string, unknown>,
): FeedParityResult;

export function auditHydrationAndErgonomics(
  metrics: unknown,
  overrides?: HydrationAndErgonomicsOverrides,
): HydrationAndErgonomicsResult;

export function auditStaticStorefrontDist(
  distDir: string,
  config: StaticStorefrontConfig,
): StaticStorefrontDistResult;

export function parseCliArgs(argv: readonly string[]): ParsedCliArgs;
export function runCli(argv: readonly string[], io?: CliIo): number;
