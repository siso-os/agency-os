"use client";
import { useState, type ComponentProps } from "react";
import { ColorPicker } from "../arc/color-picker/color-picker";

export function ColorPickerExample() {
  const [colour, setColour] = useState("#2F6BFF"), [kept, setKept] = useState<NonNullable<ComponentProps<typeof ColorPicker>["swatches"]>>([{ id: "ink", color: "#17171A" }, { id: "sky", color: "#3A8DFF" }]);
  return (
    <ColorPicker label="Your colour" value={colour} onValueChange={setColour} background="#FFFFFF" swatches={kept} onSwatchesChange={setKept} />
  );
}
