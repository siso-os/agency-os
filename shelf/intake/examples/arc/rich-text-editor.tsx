"use client";
import { RichTextEditor } from "../arc/rich-text-editor/rich-text-editor";

export function RichTextEditorExample() {
  return (
    <RichTextEditor aria-label="News for customers" placeholder="Write something" defaultMarkdown={"# New this week\n\n- Olive and thyme loaf\n- **Early** opening on Friday"} onChange={() => {}} />
  );
}
