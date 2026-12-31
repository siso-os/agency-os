"use client";
import { useState } from "react";
import { TagInput } from "../arc/tag-input/tag-input";

export function TagInputExample() {
  const [tags, setTags] = useState(["trade", "early"]);
  return <TagInput label="Tags" value={tags} onValueChange={setTags} description="Press Enter or a comma to add one." />;
}
