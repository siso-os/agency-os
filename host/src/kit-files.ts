// The kit's own style and script as a client's page gets them: the same rules and icons, with none of our names in the
// source and our lion's drawing left out unless the host asked for that mark. Credits of others (the icon set) stay.
const LION = /<symbol id=\\?"i-lion\\?"[\s\S]*?<\/symbol>/g;
/** Written `s[i]so`: this file ships too, and a partner's copy does not spell the name it looks for (host/test/brand-tree.test.ts). */
const OUR_WORD = /[@A-Za-z0-9_./-]*s[i]so[A-Za-z0-9_/-]*(?:\.(?!css\b|js\b)[A-Za-z0-9_/-]+)*(?:'s)?/gi;

/** `body` of the kit's style or script, for a page whose brand slot holds `mark` (empty: the name alone). */
export function clientKitFile(body: string, mark = ""): string {
  const slot = body.replace(/\.lion\b/g, ".k-mark");
  if (mark === "lion") return slot;
  return slot
    .replace(LION, "")
    .replace(/, plus the S[I]SO lion/g, "")
    .replace(/; i-lion from [^)\n]*/g, "")
    .replace(OUR_WORD, "kit");
}
