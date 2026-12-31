// origin: siso build. Owner settings drawer for brand voice & pre-publish check rules (`house.copyRules` + `house.posts.second`).
import { useState } from 'react'
import { Button, Field, Input, Switch, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../../base/box.ts'
import { works } from '../../base/line.ts'
import { maySayPitch } from '../may.ts'
import { mergeCopyRules, type CopyRules } from './check.ts'
import { useCopyWords } from './said.ts'

const splitCsv = (s: string) => s.split(',').map((one) => one.trim()).filter(Boolean)
const splitLines = (s: string) => s.split(/\r?\n/).map((one) => one.trim()).filter(Boolean)

export function PolicyForm({ onDone }: { onDone: () => void }) {
  const t = useCopyWords(), box = useBox(), house = useHouse(), me = useMe(), people = useAll('person'), { toast } = useToast()
  const cur = mergeCopyRules(house.copyRules)
  const others = people.filter((one) => one.id !== me.id && works(one) && maySayPitch(box, one, me.id)).length
  const [storeName, setStoreName] = useState(cur.storeName)
  const [hotline, setHotline] = useState(cur.hotline)
  const [domains, setDomains] = useState(cur.allowedDomains.join('\n'))
  const [banned, setBanned] = useState(cur.bannedWords.join(', '))
  const [exempt, setExempt] = useState(cur.exemptPhrases.join(', '))
  const [guarantee, setGuarantee] = useState(cur.guaranteePct ? String(cur.guaranteePct) : '')
  const [second, setSecond] = useState(Boolean(house.posts?.second))

  const save = (event: React.FormEvent) => {
    event.preventDefault()
    const pct = guarantee.trim() ? Number(guarantee.trim()) : undefined
    const next: CopyRules = {
      ...house.copyRules,
      storeName: storeName.trim(),
      hotline: hotline.trim(),
      allowedDomains: splitLines(domains),
      bannedWords: splitCsv(banned),
      exemptPhrases: splitCsv(exempt),
      ...(pct && Number.isFinite(pct) && pct > 0 && pct <= 1000 ? { guaranteePct: pct } : { guaranteePct: undefined }),
    }
    const typed = house.posts?.typed
    const posts = second || typed ? { ...(second ? { second: true as const } : {}), ...(typed ? { typed } : {}) } : undefined
    box.patch('house', 'house', { copyRules: next, posts })
    toast({ type: 'success', title: t.policySaved, action: { label: t.undo, onClick: () => { box.undo() } } })
    onDone()
  }

  return (
    <form className="ws-mk-fields" onSubmit={save}>
      <Field label={t.pStore}>{(p) => <Input {...p} value={storeName} onChange={(e) => setStoreName(e.target.value)} maxLength={120} />}</Field>
      <Field label={t.pHotline}>{(p) => <Input {...p} value={hotline} onChange={(e) => setHotline(e.target.value)} maxLength={40} />}</Field>
      <Field label={t.pDomains}>{(p) => <Textarea {...p} rows={3} value={domains} onChange={(e) => setDomains(e.target.value)} />}</Field>
      <Field label={t.pBanned}>{(p) => <Textarea {...p} rows={2} value={banned} onChange={(e) => setBanned(e.target.value)} />}</Field>
      <Field label={t.pExempt}>{(p) => <Textarea {...p} rows={2} value={exempt} onChange={(e) => setExempt(e.target.value)} />}</Field>
      <Field label={t.pGuarantee}>{(p) => <Input {...p} type="number" min={1} max={1000} value={guarantee} onChange={(e) => setGuarantee(e.target.value)} />}</Field>
      <div className="ws-mk-toggle">
        <span><b>{t.pSecond}</b><small>{others || second ? t.pSecondLine : t.pSecondAlone}</small></span>
        <Switch label={t.pSecond} hideLabel checked={second} disabled={!others && !second} onCheckedChange={setSecond} />
      </div>
      <div className="ws-mk-says1"><Button type="submit">{t.pSave}</Button><Button type="button" variant="outline" onClick={onDone}>{t.cancel}</Button></div>
    </form>
  )
}
