// origin: siso build. One place for an owner to decide what agents may do alone, what asks first, and what is never allowed.
// Business-wide defaults apply on the server to every agent unless overridden on that agent; rights and self-limits stay server-locked.
import { CircleSlash, KeyRound, RotateCcw, UsersRound, Zap } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Leash, Person, Reach } from '../base/model.ts'
import { Bar } from '../base/page-bar.tsx'
import { to, words } from '../base/words.ts'
import { LEASHES, REACHES, USUAL, leashOf } from '../hands/may.ts'
import { Tile } from '../rules/say.tsx'
import { REACH_ICON } from './deed.tsx'
import { AgentFace } from './face.tsx'
import { clearAgentStep, resetHouseSteps, setHouseStep } from './trust.ts'

const useT = words(
  {
    back: 'All agents',
    title: 'Agent rules',
    lead: 'Choose for every kind of action whether an agent does it alone, asks first, or never. Money out, messages to customers, deletes and rights ask first by default. The server holds to this, and a person’s yes counts once.',
    defaults: 'Business defaults',
    reset: 'Reset to safe defaults',
    resetDone: 'Agent rules reset to safe defaults',
    saved: 'Saved',
    only: 'Only an owner can change this',
    alone: 'Does it alone',
    asks: 'Asks first',
    owner: 'Owner only',
    never: 'Never',
    m_alone: 'Agents do this on their own. You can take it back.',
    m_alone_customers: 'Agents send this at once. What is sent cannot be taken back.',
    m_asks: 'Agents ask first. Whoever leads it says yes once per action.',
    m_owner: 'Agents ask first. Only an owner says yes, once per action.',
    m_never: 'Agents may not do this at all.',
    rightsNote: 'Permissions, roles and spending limits can never be changed by an agent.',
    rows: 'Rows in tables',
    pages: 'Pages and notes',
    talk: 'Messages and jobs',
    customers: 'Messages to customers',
    days: 'The calendar',
    money: 'Money out, invoices and bills',
    setup: 'Tables and setup',
    people: 'People and rights',
    delete: 'Deleting records',
    team: 'Individual agents',
    teamLead: 'Every agent follows the defaults above unless overridden on its own page.',
    follows: 'Follows defaults',
    followDefaults: 'Follow defaults',
    none: 'No agents yet.',
    customTag: '{what}: {step}',
  },
  {
    back: 'Tất cả trợ lý',
    title: 'Quyền trợ lý',
    lead: 'Chọn cho từng loại việc: trợ lý tự làm, hỏi trước hay không bao giờ. Chi tiền, nhắn khách, xoá dữ liệu và quyền hạn mặc định luôn hỏi trước. Máy chủ quyết định và mỗi lượt đồng ý chỉ tính một lần.',
    defaults: 'Quy tắc chung',
    reset: 'Về mặc định an toàn',
    resetDone: 'Đã đưa quyền trợ lý về mặc định an toàn',
    saved: 'Đã lưu',
    only: 'Chỉ chủ mới đổi được mục này',
    alone: 'Tự làm',
    asks: 'Hỏi trước',
    owner: 'Chỉ chủ duyệt',
    never: 'Không bao giờ',
    m_alone: 'Trợ lý tự làm ngay. Bạn có thể rút lại.',
    m_alone_customers: 'Trợ lý tự gửi ngay. Đã gửi thì không rút lại được.',
    m_asks: 'Trợ lý hỏi trước. Người phụ trách duyệt từng lần.',
    m_owner: 'Trợ lý hỏi trước. Chỉ chủ duyệt từng lần.',
    m_never: 'Trợ lý không được làm việc này.',
    rightsNote: 'Trợ lý không bao giờ được tự đổi quyền, vai trò hay mức chi.',
    rows: 'Dòng trong bảng',
    pages: 'Trang và ghi chú',
    talk: 'Tin nhắn và giao việc',
    customers: 'Nhắn cho khách hàng',
    days: 'Lịch làm việc',
    money: 'Chi tiền, hoá đơn và thanh toán',
    setup: 'Bảng và thiết lập',
    people: 'Con người và quyền hạn',
    delete: 'Xoá dữ liệu',
    team: 'Từng trợ lý',
    teamLead: 'Mọi trợ lý theo quy tắc chung ở trên, trừ khi được đặt riêng trên trang của trợ lý đó.',
    follows: 'Theo quy tắc chung',
    followDefaults: 'Theo quy tắc chung',
    none: 'Chưa có trợ lý nào.',
    customTag: '{what}: {step}',
  },
)

const ICON: Record<Leash, typeof Zap> = { alone: Zap, asks: UsersRound, owner: KeyRound, never: CircleSlash }

function stepMeans(t: ReturnType<typeof useT>, reach: Reach, step: Leash): string {
  if (step === 'alone') return reach === 'customers' ? t.m_alone_customers : t.m_alone
  return t[`m_${step}`]
}

export function AgentRules() {
  const box = useBox(), house = useHouse(), owner = isOwner(useMe()), t = useT(), { toast } = useToast()
  const agents = useAll('person').filter((one) => one.agent && !one.left)
  const houseMay = house.agentMay
  const hasCustomDefault = Boolean(houseMay && Object.keys(houseMay).length > 0)

  const pick = (reach: Reach, step: Leash) => {
    setHouseStep(box, reach, step)
    toast({ title: `${t[reach]} · ${t[step]}` })
  }

  const resetAll = () => {
    resetHouseSteps(box)
    toast({ title: t.resetDone })
  }

  return (
    <div className="ws-sheet ws-agent-rules">
      <Bar title={t.title} say={t.title} back={{ at: ['agents'], label: t.back }}>
        {owner && hasCustomDefault ? (
          <Button size="sm" variant="outline" onClick={resetAll}>
            <RotateCcw aria-hidden="true" />
            {t.reset}
          </Button>
        ) : null}
      </Bar>

      <p className="ws-agent-rules-lead">{t.lead}</p>

      <section className="ws-trust">
        <h2>{t.defaults}</h2>
        <ul>
          {REACHES.map((reach) => {
            const now = houseMay?.[reach] ?? USUAL[reach]
            return (
              <li key={reach}>
                <Tile of={REACH_ICON[reach]} size={34} />
                <b>{t[reach]}</b>
                <fieldset disabled={!owner} className="ws-leash" title={owner ? undefined : t.only}>
                  <legend className="sr-only">{t[reach]}</legend>
                  {LEASHES.map((one) => {
                    const Icon = ICON[one]
                    return (
                      <label key={one} data-is={one} title={t[one]}>
                        <input
                          type="radio"
                          className="sr-only"
                          name={`house-${reach}`}
                          checked={now === one}
                          aria-label={t[one]}
                          onChange={() => pick(reach, one)}
                        />
                        <Icon aria-hidden="true" />
                      </label>
                    )
                  })}
                </fieldset>
                <p>
                  {stepMeans(t, reach, now)}
                  {reach === 'people' ? ` ${t.rightsNote}` : ''}
                </p>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="ws-agent-rules-team">
        <h2>{t.team}</h2>
        <p>{t.teamLead}</p>
        {agents.length ? (
          <ul>
            {agents.map((agent: Person) => {
              const overrides = REACHES.filter((reach) => agent.may?.[reach] !== undefined && leashOf(agent, reach, houseMay) !== (houseMay?.[reach] ?? USUAL[reach]))
              return (
                <li key={agent.id}>
                  <a href={to('agents', agent.id)}>
                    <AgentFace person={agent} size={36} />
                    <span>
                      <b>{agent.name}</b>
                      <small>
                        {overrides.length
                          ? overrides
                              .map((reach) => t.customTag.replace('{what}', t[reach]).replace('{step}', t[leashOf(agent, reach, houseMay)]))
                              .join(' · ')
                          : t.follows}
                      </small>
                    </span>
                  </a>
                  {owner && overrides.length ? (
                    <button type="button" className="ws-quiet" onClick={() => clearAgentStep(box, agent)}>
                      {t.followDefaults}
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="ws-none">{t.none}</p>
        )}
      </section>
    </div>
  )
}
