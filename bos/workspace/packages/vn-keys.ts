// A folded Vietnamese syllable entered with Telex or VNI disabled. The caller checks its vocabulary.
export function vietnameseKeys(word: string): string | undefined {
  if (/^[a-z]{2,}[1-9]$|^[a-z]+[1-9][a-z]+[1-9]?$/.test(word)) return word.replace(/[1-9]/g, '')
  if (!/^[a-z]+$/.test(word)) return
  const plain = word.replace(/([daeo])\1/g, '$1').replace(/([auo])w/g, '$1').replace(/[sfrxjw]$/, '')
  if (word !== plain) return plain
}
