// origin: siso build. What an owner sets once for the fleet: which papers a trip asks for, whether it stops without them or only warns, and how far one trip can be.
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips } from '@siso-blocks/bos/desk'
import { useHouse } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { NEEDED, useRulesForm } from './fleet-forms.ts'
import { paperSays } from './fleet-no.ts'
import { useF } from './fleet-say.ts'

export function SetRules({ onDone }: { onDone: () => void }) {
  const { lang } = useHouse(), t = useF(), { is, set, pick, may, step, save, wrong } = useRulesForm(onDone)
  if (!may) return <NotHere bare why="locked" title={t.ownerOnly} onBack={onDone} backLabel={t.back} />
  return (
    <form className="ws-dlv-form" onSubmit={save} noValidate>
      <fieldset><legend>{t.need}</legend><Chips multi label={t.need} value={is.need} onValueChange={set('need')} options={NEEDED.map((one) => ({ value: one, label: paperSays(lang, one) }))} /><small>{t.needHelp}</small></fieldset>
      <fieldset><legend>{t.block}</legend><Chips label={t.block} value={is.mode} onValueChange={pick('mode')} options={[{ value: 'block', label: t.blockYes }, { value: 'warn', label: t.blockNo }]} /></fieldset>
      <div className="ws-dlv-pair">
        <Field label={t.warnDays} error={wrong.days}>{(props) => <Input {...props} inputMode="numeric" value={is.warn} onChange={(event) => set('warn')(event.target.value)} />}</Field>
        <Field label={t.maxKm} help={t.maxHelp} error={wrong.km}>{(props) => <Input {...props} inputMode="numeric" value={is.most} onChange={(event) => set('most')(event.target.value)} />}</Field>
      </div>
      <ActionFoot stick {...(step.stop ? { note: step.stop.says } : {})}><Button type="submit" disabled={step.busy}>{step.busy ? t.busy : t.save}</Button></ActionFoot>
    </form>
  )
}
