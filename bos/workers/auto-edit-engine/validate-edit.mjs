// Validate an auto-edit JSON file against the Studio editor contract (no external dependencies).
// Usage: node workers/auto-edit-engine/validate-edit.mjs path/to/edit.json
// Exit 0 = valid, 1 = invalid, 2 = could not read.
import { readFileSync } from "node:fs";

const TRACKS = new Set(["text", "fx", "look", "video", "audio"]);
const KINDS = new Set(["clip", "caption", "question", "zoom", "pulse", "emoji", "graphic", "filter", "music", "sfx"]);
const SOURCES = new Set(["ref", "auto", "you"]);
const RATIOS = new Set(["9:16", "4:5", "1:1", "16:9"]);
const STRENGTHS = new Set(["off", "minimal", "more", "bold"]);

const file = process.argv[2];
if (!file) {
  console.error("usage: validate-edit.mjs edit.json");
  process.exit(2);
}

let data;
try {
  data = JSON.parse(readFileSync(file, "utf8"));
} catch (err) {
  console.error(`could not read ${file}: ${err.message}`);
  process.exit(2);
}

const issues = [];
const req = (ok, msg) => { if (!ok) issues.push(msg); };

req(data && typeof data === "object", "root must be an object");
if (data && typeof data === "object") {
  req(typeof data.file === "string" && data.file.length > 0, "file must be a non-empty string");
  req(typeof data.duration === "number" && Number.isFinite(data.duration) && data.duration > 0, "duration must be > 0");
  req(RATIOS.has(data.ratio), `ratio must be one of ${[...RATIOS].join(", ")}`);
  req(STRENGTHS.has(data.strength), `strength must be one of ${[...STRENGTHS].join(", ")}`);
  req(Array.isArray(data.cuts), "cuts must be an array");
  req(Array.isArray(data.items), "items must be an array");
  if (Array.isArray(data.items)) {
    const seen = new Set();
    data.items.forEach((it, i) => {
      req(typeof it?.id === "string" && it.id.length > 0, `items[${i}].id required`);
      req(!seen.has(it?.id), `items[${i}].id duplicate: ${it?.id}`);
      seen.add(it?.id);
      req(TRACKS.has(it?.track), `items[${i}].track invalid: ${it?.track}`);
      req(KINDS.has(it?.kind), `items[${i}].kind invalid: ${it?.kind}`);
      req(SOURCES.has(it?.source), `items[${i}].source invalid: ${it?.source}`);
      req(typeof it?.start === "number" && it.start >= 0, `items[${i}].start must be >= 0`);
      req(typeof it?.duration === "number" && it.duration > 0, `items[${i}].duration must be > 0`);
      req(typeof it?.enabled === "boolean", `items[${i}].enabled must be boolean`);
    });
  }
}

if (issues.length) {
  console.log(JSON.stringify(issues.slice(0, 20), null, 2));
  process.exit(1);
}
console.log(`valid: ${data.items.length} items, ${data.cuts.length} cuts, ${data.duration} s`);
