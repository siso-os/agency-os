// uihub: siso:bos-edit-profile
// Edit your own profile with a live side-by-side preview (toggleable on phone): photo (opens PhotoEditor in a Dialog),
// cover Scene picker or custom URL, name as you want it said, optional free-text pronouns, about, contact, working hours
// (with live DaylightStrip), and links. Shows exactly which fields are not saved yet via SaveBar.
import { useMemo, useRef, useState } from 'react'
import { useFileUrls, useFollowing } from '../hooks/page.ts'
import { Camera, Link2, Plus, Trash2 } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Field, Input, SaveBar, SegmentedControl, Textarea } from '@siso-blocks/ui'
import { Face, Scene, type SceneName } from '../art/index.ts'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { clockText, clocks, type ProfileLink, type ProfilePerson, type WorkingHours } from './model.ts'
import { DaylightStrip, PresenceLabel } from './profile-page.tsx'
import { PhotoEditor } from './photo-editor.tsx'
import './profile.css'

export interface EditProfileDraft {
  name: string
  spokenName: string
  pronouns: string
  about: string
  email: string
  phone: string
  handle: string
  place: string
  timeZone: string
  hours: WorkingHours
  coverScene: SceneName
  coverUrl: string
  avatarUrl: string
  avatarBlob: Blob | null
  links: ProfileLink[]
}

/** One line of the page a host can keep. */
export type EditProfileField = 'photo' | 'cover' | 'name' | 'spokenName' | 'pronouns' | 'handle' | 'about' | 'email' | 'phone' | 'place' | 'timeZone' | 'hours' | 'links'

export interface EditProfileProps extends BosCommon {
  person: ProfilePerson
  /** Fixed reference time for the live DaylightStrip preview. */
  now?: Date
  /** Available time zone choices. */
  timeZones?: string[]
  /** Save callback with the updated draft (including avatarBlob if changed). */
  onSave?: (draft: EditProfileDraft) => void
  onCancel?: () => void
  saving?: boolean
  saveError?: string
  /** What the host keeps; a line it would drop is not asked for. Left out: all of them. */
  keeps?: readonly EditProfileField[]
}

const DEFAULT_ZONES = [
  'Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Tokyo', 'Asia/Singapore',
  'Europe/London', 'Europe/Berlin', 'Europe/Paris',
  'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney',
]

const COVER_SCENES: SceneName[] = ['calm', 'team', 'plan', 'welcome']

function toDraft(person: Partial<ProfilePerson> | null | undefined): EditProfileDraft {
  const p = person ?? {}
  return {
    name: typeof p.name === 'string' ? p.name : '',
    spokenName: typeof p.spokenName === 'string' ? p.spokenName : '',
    pronouns: typeof p.pronouns === 'string' ? p.pronouns : '',
    about: typeof p.about === 'string' ? p.about : '',
    email: typeof p.email === 'string' ? p.email : '',
    phone: typeof p.phone === 'string' ? p.phone : '',
    handle: typeof p.handle === 'string' ? p.handle : '',
    place: typeof p.place === 'string' ? p.place : '',
    timeZone: typeof p.timeZone === 'string' && p.timeZone ? p.timeZone : 'UTC',
    hours: p.hours ? { ...p.hours } : { start: 9, end: 18 },
    coverScene: p.coverScene ?? 'calm',
    coverUrl: typeof p.cover === 'string' ? p.cover : '',
    avatarUrl: typeof p.avatar === 'string' ? p.avatar : '',
    avatarBlob: null,
    links: Array.isArray(p.links) ? p.links.map((l) => ({ ...l })) : [],
  }
}

export function EditProfile({ person, now: nowProp, timeZones = DEFAULT_ZONES, onSave, onCancel, saving, saveError, keeps, status, why, onRetry, readOnly, className }: EditProfileProps) {
  const t = useBosT()
  const has = (field: EditProfileField) => !keeps || keeps.includes(field)
  const now = useMemo(() => nowProp ?? new Date(), [nowProp])
  const initial = useMemo(() => toDraft(person), [person])
  const [draft, setDraft] = useFollowing<EditProfileDraft>(initial)
  const [pane, setPane] = useState<'edit' | 'preview'>('edit')
  const [photoOpen, setPhotoOpen] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const files = useFileUrls(), photo = useRef<string | null>(null)

  const dirtyFields = useMemo(() => {
    const list: string[] = []
    if (draft.avatarBlob || draft.avatarUrl !== initial.avatarUrl) list.push(t('edit.fieldPhoto'))
    if (draft.coverScene !== initial.coverScene || draft.coverUrl !== initial.coverUrl) list.push(t('edit.fieldCover'))
    if (draft.name !== initial.name) list.push(t('edit.fieldName'))
    if (draft.spokenName !== initial.spokenName) list.push(t('edit.fieldSpoken'))
    if (draft.pronouns !== initial.pronouns) list.push(t('edit.fieldPronouns'))
    if (draft.about !== initial.about) list.push(t('edit.fieldAbout'))
    if (draft.email !== initial.email || draft.phone !== initial.phone || draft.handle !== initial.handle || draft.place !== initial.place) list.push(t('edit.fieldContact'))
    if (draft.timeZone !== initial.timeZone || draft.hours.start !== initial.hours.start || draft.hours.end !== initial.hours.end) list.push(t('edit.fieldHours'))
    if (JSON.stringify(draft.links) !== JSON.stringify(initial.links)) list.push(t('edit.fieldLinks'))
    return list
  }, [draft, initial, t])

  const dirty = dirtyFields.length > 0
  const update = <K extends keyof EditProfileDraft>(key: K, value: EditProfileDraft[K]) => {
    setJustSaved(false)
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  const zones = timeZones.includes(draft.timeZone) ? timeZones : [draft.timeZone, ...timeZones]

  const handlePhotoSave = (blob: Blob) => {
    files.close(photo.current)
    const url = photo.current = files.open(blob)
    setJustSaved(false)
    setDraft((prev) => ({ ...prev, avatarUrl: url, avatarBlob: blob }))
    setPhotoOpen(false)
  }

  const handleReset = () => {
    setDraft(initial)
    setJustSaved(false)
  }

  const handleSave = () => {
    if (!draft.name.trim()) return
    onSave?.(draft)
    setJustSaved(true)
  }

  const addLink = () => {
    update('links', [...draft.links, { id: `l-${Date.now()}`, label: '', href: '' }])
  }

  const preview = (
    <aside className="bos-edit-preview" aria-label={t('edit.preview')}>
      <div className="bos-edit-preview-label">{t('edit.preview')}</div>
      <div className="bos-edit-card">
        <div className="bos-edit-cover" data-custom={draft.coverUrl.trim() ? '' : undefined}>
          {draft.coverUrl.trim() ? (
            <img src={draft.coverUrl.trim()} alt="" className="bos-prof-cover-img" />
          ) : person.cover && typeof person.cover !== 'string' ? person.cover : (
            <>
              <div className="bos-prof-cover-mesh" aria-hidden="true" />
              <div className="bos-prof-cover-lines" aria-hidden="true" />
              <div className="bos-prof-cover-art" aria-hidden="true">
                <Scene name={draft.coverScene} width={168} />
              </div>
            </>
          )}
        </div>
        <div className="bos-edit-card-body">
          <span className="bos-edit-avatar-ring">
            <Face name={draft.name || person?.name || ''} src={draft.avatarUrl || undefined} size={64} />
          </span>
          <div className="bos-edit-card-name-row">
            <b dir="auto">{draft.name.trim() || person?.name || ''}</b>
            {draft.pronouns.trim() ? <span dir="auto">({draft.pronouns.trim()})</span> : null}
          </div>
          {draft.spokenName.trim() ? <p className="bos-edit-card-spoken" dir="auto">{t('prof.spoken', { name: draft.spokenName.trim() })}</p> : null}
          <p className="bos-edit-card-meta" dir="auto">
            {[person?.role, person?.team, draft.place.trim()].filter(Boolean).join(' · ')}
          </p>
          {person?.presence ? <PresenceLabel presence={person.presence} /> : null}
          <div className="bos-edit-card-clock">
            <DaylightStrip timeZone={draft.timeZone} hours={draft.hours} now={now} />
          </div>
          {draft.about.trim() ? <p className="bos-edit-card-about" dir="auto">{draft.about.trim()}</p> : null}
          {draft.links.some((l) => l.label.trim()) ? (
            <ul className="bos-edit-card-links">
              {draft.links.filter((l) => l.label.trim()).map((l) => (
                <li key={l.id}><Link2 size={12} aria-hidden="true" /><span dir="auto">{l.label}</span></li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </aside>
  )

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('edit.label')} height={520}>
      {() => (
        <section className={['bos bos-edit', className].filter(Boolean).join(' ')} aria-label={t('edit.title')}>
          <header className="bos-edit-head">
            <div>
              <h1 className="bos-edit-title">{t('edit.title')}</h1>
              {dirty ? <p className="bos-edit-unsaved">{t('edit.unsavedList', { fields: dirtyFields.join(', ') })}</p> : null}
            </div>
            <div className="bos-edit-head-right">
              <div className="bos-edit-pane-toggle">
                <SegmentedControl
                  label={t('edit.mode')}
                  value={pane}
                  onValueChange={(v) => setPane(v as 'edit' | 'preview')}
                  options={[
                    { value: 'edit', label: t('edit.tabEdit') },
                    { value: 'preview', label: t('edit.tabPreview') },
                  ]}
                />
              </div>
              {onCancel ? <Button size="sm" variant="ghost" onClick={onCancel}>{t('photo.cancel')}</Button> : null}
            </div>
          </header>

          <div className="bos-edit-grid" data-pane={pane}>
            <div className="bos-edit-form">
              <div className="bos-edit-media-row">
                <div className="bos-edit-photo-pick">
                  <Face name={draft.name || person?.name || ''} src={draft.avatarUrl || undefined} size={64} />
                  {!readOnly && has('photo') ? (
                    <Button size="sm" variant="outline" onClick={() => setPhotoOpen(true)}>
                      <Camera aria-hidden="true" />{t('edit.changePhoto')}
                    </Button>
                  ) : null}
                </div>

                {has('cover') ? <div className="bos-edit-cover-pick">
                  <span className="bos-edit-sub-label">{t('edit.fieldCover')}</span>
                  <div className="bos-edit-scenes" role="group" aria-label={t('edit.fieldCover')}>
                    {COVER_SCENES.map((scene) => (
                      <button
                        key={scene}
                        type="button"
                        className="bos-edit-scene-btn"
                        aria-pressed={draft.coverScene === scene && !draft.coverUrl.trim()}
                        disabled={readOnly}
                        onClick={() => { update('coverScene', scene); update('coverUrl', '') }}
                      >
                        <Scene name={scene} width={64} />
                      </button>
                    ))}
                  </div>
                </div> : null}
              </div>

              <div className="bos-edit-fields-2">
                {has('name') ? <Field label={t('edit.fieldName')} required>
                  {(ctrl) => <Input {...ctrl} value={draft.name} disabled={readOnly} onChange={(e) => update('name', e.target.value)} />}
                </Field> : null}
                {has('spokenName') ? <Field label={t('edit.fieldSpoken')} optional>
                  {(ctrl) => <Input {...ctrl} value={draft.spokenName} disabled={readOnly} placeholder={t('edit.spokenPlaceholder')} onChange={(e) => update('spokenName', e.target.value)} />}
                </Field> : null}
                {has('pronouns') ? <Field label={t('edit.fieldPronouns')} optional>
                  {(ctrl) => <Input {...ctrl} value={draft.pronouns} disabled={readOnly} placeholder={t('edit.pronounsPlaceholder')} onChange={(e) => update('pronouns', e.target.value)} />}
                </Field> : null}
                {has('handle') ? <Field label={t('edit.fieldHandle')} optional>
                  {(ctrl) => <Input {...ctrl} value={draft.handle} disabled={readOnly} placeholder="hanale" onChange={(e) => update('handle', e.target.value)} />}
                </Field> : null}
              </div>

              {has('about') ? <Field label={t('edit.fieldAbout')} optional>
                {(ctrl) => <Textarea {...ctrl} rows={3} value={draft.about} disabled={readOnly} onChange={(e) => update('about', e.target.value)} />}
              </Field> : null}

              <div className="bos-edit-fields-2">
                {has('email') ? <Field label={t('prof.email')} optional>
                  {(ctrl) => <Input {...ctrl} type="email" value={draft.email} disabled={readOnly} onChange={(e) => update('email', e.target.value)} />}
                </Field> : null}
                {has('phone') ? <Field label={t('edit.fieldPhone')} optional>
                  {(ctrl) => <Input {...ctrl} type="tel" value={draft.phone} disabled={readOnly} onChange={(e) => update('phone', e.target.value)} />}
                </Field> : null}
                {has('place') ? <Field label={t('dir.colPlace')} optional>
                  {(ctrl) => <Input {...ctrl} value={draft.place} disabled={readOnly} onChange={(e) => update('place', e.target.value)} />}
                </Field> : null}
                {has('timeZone') ? <Field label={t('edit.fieldZone')}>
                  {(ctrl) => (
                    <select {...ctrl} className="bos-edit-select" value={draft.timeZone} disabled={readOnly} onChange={(e) => update('timeZone', e.target.value)}>
                      {zones.map((z) => <option key={z} value={z}>{z}</option>)}
                    </select>
                  )}
                </Field> : null}
              </div>

              {has('hours') ? <div className="bos-edit-fields-2">
                <Field label={t('edit.hoursStart')}>
                  {(ctrl) => (
                    <select {...ctrl} className="bos-edit-select" value={draft.hours.start} disabled={readOnly} onChange={(e) => update('hours', { ...draft.hours, start: Number(e.target.value) })}>
                      {clocks(0, 23.5, draft.hours.start).map((h) => <option key={h} value={h}>{clockText(h)}</option>)}
                    </select>
                  )}
                </Field>
                <Field label={t('edit.hoursEnd')}>
                  {(ctrl) => (
                    <select {...ctrl} className="bos-edit-select" value={draft.hours.end} disabled={readOnly} onChange={(e) => update('hours', { ...draft.hours, end: Number(e.target.value) })}>
                      {clocks(0.5, 24, draft.hours.end).map((h) => <option key={h} value={h}>{clockText(h)}</option>)}
                    </select>
                  )}
                </Field>
              </div> : null}

              {has('links') ? <div className="bos-edit-links">
                <div className="bos-prof-sec-head">
                  <span className="bos-edit-sub-label">{t('edit.fieldLinks')}</span>
                  {!readOnly ? (
                    <Button size="sm" variant="ghost" onClick={addLink}>
                      <Plus size={14} aria-hidden="true" />{t('edit.addLink')}
                    </Button>
                  ) : null}
                </div>
                {draft.links.map((link, idx) => (
                  <div key={link.id} className="bos-edit-link-row">
                    <Input aria-label={t('edit.linkLabel')} placeholder={t('edit.linkLabel')} value={link.label} disabled={readOnly} onChange={(e) => {
                      const next = [...draft.links]; next[idx] = { ...link, label: e.target.value }; update('links', next)
                    }} />
                    <Input aria-label={t('edit.linkUrl')} placeholder="https://…" value={link.href} disabled={readOnly} onChange={(e) => {
                      const next = [...draft.links]; next[idx] = { ...link, href: e.target.value }; update('links', next)
                    }} />
                    {!readOnly ? (
                      <Button size="sm" variant="ghost" aria-label={t('edit.removeLink')} onClick={() => update('links', draft.links.filter((_, i) => i !== idx))}>
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div> : null}

              {!readOnly ? (
                <SaveBar
                  placement="inline"
                  dirty={dirty}
                  state={saving ? 'saving' : saveError ? 'error' : justSaved && !dirty ? 'saved' : 'idle'}
                  error={saveError}
                  message={dirty ? t('edit.unsavedList', { fields: dirtyFields.join(', ') }) : undefined}
                  onSave={handleSave}
                  onReset={handleReset}
                />
              ) : null}
            </div>

            {preview}
          </div>

          <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('photo.title')}</DialogTitle>
              </DialogHeader>
              <PhotoEditor src={draft.avatarUrl || undefined} onSave={handlePhotoSave} onCancel={() => setPhotoOpen(false)} />
            </DialogContent>
          </Dialog>
        </section>
      )}
    </BosFrame>
  )
}
