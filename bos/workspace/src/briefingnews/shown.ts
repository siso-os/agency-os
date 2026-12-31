// origin: own build. What the page of News shows now: the subjects picked, the stories under the one that is open, and whether an asked fetch still runs.
import { OWN_SUBJECT, subjectName, SUBJECTS } from './list.ts'
import type { useNews } from './use-news.ts'

/** An asked fetch counts as running for two minutes; after that nobody is kept waiting for it. */
const ASKED = 120_000

export function shownOf({ pick, stories, read, on, went, sample }: Pick<ReturnType<typeof useNews>, 'pick' | 'stories' | 'read' | 'on' | 'went' | 'sample'>, { at, left, lang, now }: { at: string | undefined; left: boolean; lang: string; now: number }) {
  const subjects = [...SUBJECTS.map((one) => one.id), OWN_SUBJECT].filter((id) => pick?.picks.includes(id) || (id === OWN_SUBJECT && !!pick?.own.length)), only = at && subjects.includes(at) ? at : undefined
  const here = stories.filter((one) => !only || one.subject === only), fresh = here.filter((one) => !read.has(one.id))
  const asked = !!pick?.ask && !sample && on.some((one) => (went?.[one.id]?.at ?? 0) < pick.ask!) && now - pick.ask < ASKED
  /** The same subject stands in both lists: then its language is said with it. */
  const name = (id: string) => { const said = subjectName(id, lang); return subjects.some((other) => other !== id && subjectName(other, lang) === said) ? `${said} (${id.slice(0, 2).toUpperCase()})` : said }
  return { subjects, only, some: left ? fresh : here, fresh, asked, name }
}
