// origin: siso build. Plain HTML entity escaping shared by server pages and rendered docs.
const MARKS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const safe = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, (one) => MARKS[one]!)
