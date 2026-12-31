"use client";
import { CodeBlock } from "../arc/code-block/code-block";

export function CodeBlockExample() {
  return (
    <CodeBlock code={"export function total(lines) {\n  return lines.reduce((sum, line) => sum + line.price * line.count, 0);\n}"} filename="total.ts" language="ts" maxLines={12} />
  );
}
