// origin: a partner's screen, taken over as code and set on the box. What somebody typed about a thing, as paragraphs, headings and lists.
export type Block = { kind: "p"; text: string } | { kind: "h"; text: string } | { kind: "ul"; items: string[] };
const LIST = /^(?:[•*–]|-(?!-))\s+(.*)$/;
const HEAD = /^#{1,6}\s+(.*?)\s*#*$/;
const RULE = /^(?:#{2,}|\*{3,}|-{3,}|_{3,})$/;
export function paragraphs(s: string): Block[] {
  const out: Block[] = [];
  for (const raw of s.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || RULE.test(line)) continue;
    const item = LIST.exec(line)?.[1]?.trim();
    if (item) {
      const last = out.at(-1);
      if (last?.kind === "ul") last.items.push(item);
      else out.push({ kind: "ul", items: [item] });
      continue;
    }
    const head = HEAD.exec(line)?.[1]?.trim();
    out.push(head ? { kind: "h", text: head } : { kind: "p", text: line });
  }
  return out;
}
export const plainText = (s: string): string => paragraphs(s).flatMap((b) => (b.kind === "ul" ? b.items : [b.text])).join("\n");
