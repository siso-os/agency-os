"use client";
import { useState } from "react";
import { ThemeSwitch } from "../arc/theme-switch/theme-switch";

export function ThemeSwitchRiseExample() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  return <ThemeSwitch theme={theme} variant="rise" onThemeChange={setTheme} />;
}
