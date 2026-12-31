// The images compose.yaml pins (kept in step by test/config.test.ts).
export const RELAY_IMAGE = "ghcr.io/block/buzz@sha256:1fbf5d6c1269b43f28bf7167ced24be5316e037a7ccf1ea7c618e197c7cf18a1";
export const VALKEY_IMAGE = "valkey/valkey:8-alpine@sha256:082126f460d612af52b7266ca1b20e870a2f03487c680fabd1d6c053f6d2d6b1";
// Wire-compatible alias for callers still importing REDIS_IMAGE.
export const REDIS_IMAGE = VALKEY_IMAGE;
