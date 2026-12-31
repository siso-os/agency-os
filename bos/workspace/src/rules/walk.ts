// origin: siso build. Walk-test fixtures for Automations (`rule`, `ran`). Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { Rule, rules } from './kinds.ts'

export const walk: WalkFor<typeof rules> = {
  rule: ({ base }) => {
    const make = (id: string): Rule => {
      const words = `It cost {Cost}, {Memo} ${id}`
      return {
        ...base,
        id,
        on: true,
        when: { is: 'becomes', table: 'goods', field: 'left' },
        tests: [],
        then: [
          { id: 'tell', do: 'tell', who: ['wes', 'gus'], words },
          { id: 'say', do: 'say', room: 'hall', words },
          { id: 'add', do: 'add', table: 'todo', words },
          { id: 'job', do: 'job', agent: 'scout', words },
          { id: 'page', do: 'page', words },
        ],
        since: 0,
      }
    }
    return [make('rule'), make('gone')]
  },
  ran: ({ mark }) => [{ id: 'ran', rule: 'rule', at: 1, did: [{ id: 'x', do: 'say', words: mark('ran') }] }],
}
