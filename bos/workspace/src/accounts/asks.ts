// origin: siso build. A keeper must see the account and exact operation before saying yes.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Ask } from '../modules.tsx'
import { keeps } from '../logins/logins.ts'

export function asksOf(box: Box, lang: Lang): Ask[] {
  return box.all('accounts').flatMap(row => {
    const login = box.one('login', row.id), req = row.request
    if (!login || !keeps(login, box.one('person', box.me)) || req?.state !== 'waiting' || req.until <= Date.now()) return []
    const agent = box.one('person', req.agent)?.name ?? req.agent
    return [{ id: 'accounts ' + req.id, at: req.at, until: req.until, by: req.agent, href: to('accounts', row.id),
      title: lang === 'vi' ? agent + ' xin đếm thư chưa đọc' : agent + ' asks to count unread mail', line: login.name }]
  })
}
