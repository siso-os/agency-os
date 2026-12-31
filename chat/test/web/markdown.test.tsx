// A message's bold and lists are drawn as bold and as a list (an agent's answer reads clean), and nothing in a
// message's text ever becomes markup on the page: server-rendered, no database, no relay.
import { createElement as h, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blocks, MessageBody } from "../../web/markdown.tsx";

const plain = (t: string, k: string) => h(Fragment, { key: k }, t);
const draw = (text: string) => renderToStaticMarkup(h(MessageBody, { text, inline: plain }));

describe("message body", () => {
  it("draws **bold** as bold and '- ' lines as a bulleted list", () => {
    const html = draw("Gợi ý cho **Tết**:\n\n- Bộ quà **cao cấp**\n- Combo gia đình\n\nCần thêm gì không?");
    expect(html).toContain("<strong");
    expect(html).toContain(">Tết</strong>");
    expect(html).toMatch(/<ul[^>]*><li[^>]*>Bộ quà <strong[^>]*>cao cấp<\/strong><\/li><li[^>]*>Combo gia đình<\/li><\/ul>/);
    expect(html).not.toContain("**");
    expect(html).not.toMatch(/>- /);
  });

  it("puts an agent reply's leading @mention on its own line when its first line is a list item", () => {
    const html = draw("@demo-mkt - **Nồi A** (SKU1) – ý một\n- **Nồi B** (SKU2) – ý hai\n- **Hộp C** (SKU3) – ý ba");
    expect(html).toMatch(/<p[^>]*>@demo-mkt<\/p><ul[^>]*>(<li[^>]*>.*?<\/li>){3}<\/ul>/);
    expect(blocks("@a hỏi - không phải danh sách")).toEqual([{ kind: "text", lines: ["@a hỏi - không phải danh sách"] }]);
  });

  it("draws numbered lines as a numbered list and a heading as a bold line", () => {
    const html = draw("## Kế hoạch\n1. Chụp ảnh\n2. Đăng bài");
    expect(html).toMatch(/<p[^>]*font-semibold[^>]*>Kế hoạch<\/p>/);
    expect(html).toMatch(/<ol start="1"[^>]*><li[^>]*>Chụp ảnh<\/li><li[^>]*>Đăng bài<\/li><\/ol>/);
    expect(html).not.toContain("#");
  });

  it("never turns a message's text into markup", () => {
    const html = draw('<img src=x onerror="alert(1)"> **<script>alert(2)</script>**\n- <b>x</b>');
    expect(html).not.toMatch(/<img|<script|<b>/);
    expect(html).toContain("&lt;img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("keeps plain text as written, line breaks and lone stars included", () => {
    expect(blocks("2 * 3 = 6\nhai dòng")).toEqual([{ kind: "text", lines: ["2 * 3 = 6", "hai dòng"] }]);
    expect(draw("a*b*c")).toContain("a*b*c");
  });
});
