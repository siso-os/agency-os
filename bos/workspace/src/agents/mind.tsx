// origin: siso build. Who does the thinking for an agent: pick a connected model service and model so it works here by itself,
// or see in one line what is missing. Prices per million tokens stand beside the model and may be corrected by an owner.
import { useState } from 'react'
import { Select, Switch } from '@siso-blocks/bos/ui'
import { priceOf, PRICES_DATE, providerById } from '@siso-blocks/loop'
import { useBox, useHouse, useMe } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { to, words } from '../base/words.ts'
import { AI_SERVICE_IDS, SERVICES } from '../keys/services.ts'
import { useServices } from '../keys/keys.tsx'
import { useOpenRouterModels } from './use-models.ts'

const useT = words(
  {
    title: 'Who does the thinking',
    missing: 'Runs through an outside app right now. Connect a model service in Settings to let {name} work here by itself.',
    connect: 'Connect a model',
    here: 'Run this workspace on a server to connect a model service.',
    on: 'Work here by itself',
    off: 'Outside app only',
    service: 'Model service',
    model: 'Model',
    modelHint: 'Model name',
    loadingModels: 'Loading live OpenRouter models…',
    goesTo: 'Words go to {provider}, with personal details hidden first.',
    price: '${in} in / ${out} out per 1M tokens ({date})',
    priceFree: 'Free ($0 / 1M tokens)',
    priceLive: '${in} in / ${out} out per 1M tokens (live from OpenRouter)',
    priceUnknown: 'Price not listed yet',
    source: 'Price list',
    editPrice: 'Adjust price',
    inRate: 'Input ($ / 1M)',
    outRate: 'Output ($ / 1M)',
    resetPrice: 'Use listed price',
  },
  {
    title: 'Ai suy nghĩ cho trợ lý này',
    missing: 'Hiện chạy qua ứng dụng bên ngoài. Hãy kết nối dịch vụ mô hình trong Cài đặt để {name} tự làm việc tại đây.',
    connect: 'Kết nối mô hình',
    here: 'Chạy không gian làm việc trên máy chủ để kết nối dịch vụ mô hình.',
    on: 'Tự làm việc tại đây',
    off: 'Chỉ qua ứng dụng ngoài',
    service: 'Dịch vụ mô hình',
    model: 'Mô hình',
    modelHint: 'Tên mô hình',
    loadingModels: 'Đang tải danh sách mô hình OpenRouter…',
    goesTo: 'Nội dung gửi tới {provider}, đã che thông tin cá nhân trước.',
    price: '${in} vào / ${out} ra mỗi 1 triệu token ({date})',
    priceFree: 'Miễn phí ($0 / 1 triệu token)',
    priceLive: '${in} vào / ${out} ra mỗi 1 triệu token (giá trực tiếp từ OpenRouter)',
    priceUnknown: 'Chưa có bảng giá',
    source: 'Bảng giá gốc',
    editPrice: 'Sửa giá',
    inRate: 'Đầu vào ($ / 1M)',
    outRate: 'Đầu ra ($ / 1M)',
    resetPrice: 'Dùng giá mặc định',
  },
)

const PROVIDER_OF: Record<string, string> = {
  'ai-anthropic': 'anthropic',
  'ai-openai': 'openai',
  'ai-openrouter': 'openrouter',
  'ai-google': 'google',
  'ai-custom': 'custom',
}

export function Mind({ agent }: { agent: Person }) {
  const box = useBox(), house = useHouse(), me = useMe(), t = useT(), owner = isOwner(me)
  const { all } = useServices(), [editingPrice, setEditingPrice] = useState(false)
  const lang = house.lang === 'vi' ? 1 : 0
  const connected = (all ?? []).filter((one) => (AI_SERVICE_IDS as readonly string[]).includes(one.id) && one.on)
  const chosenService = connected.some((one) => one.id === agent.mind?.service) ? agent.mind!.service : (connected[0]?.id ?? '')
  const isOpenRouter = chosenService === 'ai-openrouter'
  const liveOR = useOpenRouterModels(Boolean(box.source.services && isOpenRouter))

  if (!box.source.services) {
    return <section className="ws-agent-mind"><h2>{t.title}</h2><p>{t.here}</p></section>
  }
  if (!connected.length) {
    return (
      <section className="ws-agent-mind">
        <h2>{t.title}</h2>
        <p>{t.missing.replace('{name}', agent.name)}{owner ? <> <a href={to('settings', 'apps')}>{t.connect}</a></> : null}</p>
      </section>
    )
  }

  const spec = providerById(PROVIDER_OF[chosenService] ?? 'custom')
  const serviceMeta = SERVICES.find((one) => one.id === chosenService)
  const serviceName = serviceMeta?.kind?.[lang] ?? serviceMeta?.name ?? spec?.name ?? chosenService
  const models = isOpenRouter ? liveOR.models : (spec?.models ?? [])
  const chosenModel = agent.mind?.model || models[0]?.id || ''
  const isOn = Boolean(agent.mind?.on && connected.some((one) => one.id === agent.mind?.service))
  const liveMatch = isOpenRouter ? liveOR.models.find((one) => one.id === chosenModel) : undefined
  const override = chosenModel ? house.ai?.prices?.[chosenModel] : undefined
  const price = override ?? (liveMatch ? { input: liveMatch.input, output: liveMatch.output } : chosenModel ? priceOf(chosenModel) : null)
  const hasOverride = Boolean(override)
  const priceText = !price
    ? t.priceUnknown
    : price.input === 0 && price.output === 0
      ? t.priceFree
      : (isOpenRouter && liveMatch && !hasOverride ? t.priceLive : t.price)
        .replace('{in}', String(price.input))
        .replace('{out}', String(price.output))
        .replace('{date}', PRICES_DATE)

  const patchMind = (part: Partial<NonNullable<Person['mind']>>) => {
    const nextService = part.service ?? chosenService
    const nextSpec = providerById(PROVIDER_OF[nextService] ?? 'custom')
    const nextModel = part.model ?? (part.service && part.service !== chosenService ? nextSpec?.models[0]?.id ?? '' : chosenModel)
    const nextOn = part.on ?? isOn
    box.patch('person', agent.id, { mind: { service: nextService, model: nextModel, on: nextOn } })
  }

  const setPrice = (field: 'input' | 'output', raw: string) => {
    if (!chosenModel) return
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) return
    const cur = price ?? { input: 0, output: 0 }
    box.patch('house', 'house', { ai: { ...house.ai, prices: { ...house.ai?.prices, [chosenModel]: { ...cur, [field]: n } } } })
  }

  const clearOverride = () => {
    if (!chosenModel || !house.ai?.prices) return
    const rest = Object.fromEntries(Object.entries(house.ai.prices).filter(([key]) => key !== chosenModel))
    box.patch('house', 'house', { ai: { ...house.ai, prices: Object.keys(rest).length ? rest : undefined } })
    setEditingPrice(false)
  }

  return (
    <section className="ws-agent-mind">
      <h2>{t.title}</h2>
      <div className="ws-agent-mind-row">
        <span>{isOn ? t.on : t.off}</span>
        <Switch checked={isOn} disabled={!owner} label={t.on} hideLabel onCheckedChange={(on: boolean) => patchMind({ on })} />
      </div>
      <label>
        <span>{t.service}</span>
        <Select className="ws-box" disabled={!owner} value={chosenService} onChange={(event) => patchMind({ service: event.target.value })}>
          {connected.map((one) => {
            const meta = SERVICES.find((s) => s.id === one.id)
            return <option key={one.id} value={one.id}>{meta?.kind?.[lang] ?? meta?.name ?? one.id}</option>
          })}
        </Select>
      </label>
      <label>
        <span>{t.model}</span>
        {models.length ? (
          <Select className="ws-box" disabled={!owner} value={models.some((m) => m.id === chosenModel) ? chosenModel : '__custom'} onChange={(event) => { if (event.target.value !== '__custom') patchMind({ model: event.target.value }) }}>
            {models.map((one) => {
              const p = house.ai?.prices?.[one.id] ?? { input: one.input, output: one.output }
              return <option key={one.id} value={one.id}>{one.name}{p ? ` ($${p.input}/$${p.output})` : ''}</option>
            })}
            {!models.some((m) => m.id === chosenModel) && chosenModel ? <option value="__custom">{chosenModel}</option> : null}
          </Select>
        ) : (
          <input className="ws-box" disabled={!owner} value={chosenModel} placeholder={isOpenRouter && liveOR.loading ? t.loadingModels : t.modelHint} onChange={(event) => patchMind({ model: event.target.value })} />
        )}
      </label>
      <p className="ws-agent-mind-meta">
        <span>{priceText}{spec?.from ? <> · <a href={spec.from} target="_blank" rel="noopener noreferrer">{t.source}</a></> : null}</span>
        {owner && chosenModel ? <button type="button" className="ws-quiet" onClick={() => setEditingPrice(!editingPrice)}>{t.editPrice}</button> : null}
      </p>
      {owner && editingPrice && chosenModel ? (
        <div className="ws-agent-mind-price">
          <label><span>{t.inRate}</span><input className="ws-box" type="number" min={0} step="any" defaultValue={price?.input ?? ''} onBlur={(event) => setPrice('input', event.target.value)} /></label>
          <label><span>{t.outRate}</span><input className="ws-box" type="number" min={0} step="any" defaultValue={price?.output ?? ''} onBlur={(event) => setPrice('output', event.target.value)} /></label>
          {hasOverride ? <button type="button" className="ws-quiet" onClick={clearOverride}>{t.resetPrice}</button> : null}
        </div>
      ) : null}
      <small>{t.goesTo.replace('{provider}', serviceName)}</small>
    </section>
  )
}
