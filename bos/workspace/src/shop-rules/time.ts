import { ensure } from "./money.ts"

export function day(text: string) {
  ensure(/^\d{4}-\d\d-\d\d$/.test(text) && !text.startsWith("0000") &&
    Number.isFinite(Date.parse(text)) && new Date(text).toISOString().slice(0, 10) === text, "invalid calendar day")
  return text
}

export function instant(text: string) {
  ensure(typeof text === "string" &&
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(text)
    && Number.isFinite(Date.parse(text)), "expected zoned instant")
  day(text.slice(0, 10))
  return Date.parse(text)
}

export function saleDay(at: string, timeZone: string) {
  ensure(timeZone?.trim(), "missing business zone")
  return new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" }).format(instant(at))
}
