// The kit is neutral until a host sets its region (ui/src/region/region.ts: UTC, English). These suites were written for a
// host in Hà Nội, whose days turn over at UTC+7 and whose pages open in Vietnamese: they say so here, once, before each file.
import { configureRegion } from "../src/region/region.ts";

configureRegion({ timeZone: "Asia/Ho_Chi_Minh", locale: "vi" });
