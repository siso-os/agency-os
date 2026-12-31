import { Markdown } from "../ui/markdown"

const reply = `### Two ways to fix the slow query

The orders page reads **every** row, then sorts them. Pick one:

1. Add an index on \`created_at\`, which takes a minute
2. Keep a small table of totals, updated each night

| Fix | Before | After |
| --- | --- | --- |
| Index | 1.8 s | 40 ms |
| Totals | 1.8 s | 6 ms |

\`\`\`sql
create index orders_by_day on orders (created_at desc);
\`\`\`

I would start with the index. [Read the plan](#plan) first.`

export default () => (
  <div className="w-full max-w-xl p-4 text-sm leading-6 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-medium [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-3 [&_table]:my-3 [&_table]:w-full [&_td]:border-t [&_td]:py-1.5 [&_th]:py-1.5 [&_th]:text-left [&_a]:underline">
    <Markdown>{reply}</Markdown>
  </div>
)
