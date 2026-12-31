export interface Block { is: 'p' | 'ul' | 'ol' | 'quote' | 'code'; lines: string[]; /** The first number of a numbered list. */ from?: number }

/** What a message is made of: what stands between two ``` is code, "- " and "1. " are lists, "> " is a quote. */
export function blocksOf(text: string): Block[] {
  const blocks: Block[] = []
  for (const [n, part] of text.split(/```\w*\n?/).entries()) {
    if (n % 2) { blocks.push({ is: 'code', lines: [part.replace(/\n$/, '')] }); continue }
    for (const line of part.replace(/^\n|\n$/g, '').split('\n')) {
      const [is, said]: [Block['is'], string] = /^\s*[-•] \S/.test(line) ? ['ul', line.replace(/^\s*[-•] /, '')] : /^\s*\d{1,2}[.)] \S/.test(line) ? ['ol', line.replace(/^\s*\d{1,2}[.)] /, '')] : /^> ?\S/.test(line) ? ['quote', line.replace(/^> ?/, '')] : ['p', line], last = blocks.at(-1)
      if (last?.is === is) last.lines.push(said)
      else if (said) blocks.push({ is, lines: [said], ...(is === 'ol' ? { from: parseInt(line.trim(), 10) } : {}) })
    }
  }
  for (const block of blocks) if (block.is === 'p') while (block.lines.length > 1 && !block.lines.at(-1)) block.lines.pop()
  return blocks
}
