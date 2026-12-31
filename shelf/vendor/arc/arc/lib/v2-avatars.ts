/** The picture of someone who gave none: their initials, on a colour that stays theirs. */
export function v2Avatar(seed: string | number, size: 96 | 192 = 96): string {
  const words = String(seed).split(/[\s-]+/).filter(Boolean), letters = words.slice(0, 2).map((word) => word[0]!.toUpperCase()).join("");
  let hue = 0;
  for (const letter of String(seed).toLowerCase().replace(/\s+/g, "-")) hue = (hue * 31 + letter.charCodeAt(0)) % 360;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48"><rect width="48" height="48" fill="hsl(${hue} 42% 42%)"/><text x="24" y="25" fill="#fff" font-family="system-ui,sans-serif" font-size="18" font-weight="600" text-anchor="middle" dominant-baseline="middle">${letters}</text></svg>`)}`;
}
export const v2Avatars = ["Emma Collins", "Marcus Johnson", "Jasmine Brooks", "Olivia Bennett", "Sofia Ramirez", "Ryan Sullivan"].map((name) => v2Avatar(name));
