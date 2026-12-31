// Keep the last two name words; labels such as (demo), [CS sỉ] and {ca chiều} are not part of a person's name.
export const initials = (name: string) => name.replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ').split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]!.toUpperCase()).join('') || '?'
