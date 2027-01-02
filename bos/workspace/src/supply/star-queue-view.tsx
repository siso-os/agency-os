// origin: siso build. Bilingual EN / VI star-flag (⭐) review queue and learned supplier-rule ledger.
import { useState } from 'react'
import { RotateCcw, Sparkles } from 'lucide-react'
import {
  Badge,
  Button,
  Input,
  SearchInput,
  SearchSelect,
  SegmentedControl,
  Select,
  StateNotice,
  StatusBadge,
  Switch,
  formatNumber,
  useToast,
} from '@siso-blocks/bos/ui'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import type { StarDecision, StarReason, StarRule } from './kinds.ts'
import { Amount } from './parts.tsx'
import { fill, momentOf } from './say.ts'
import {
  STAR_COLOUR_CHOICES,
  STAR_UNIT_CHOICES,
  formatBps,
  type StarFlag,
  type StarQueueItem,
} from './star-queue.ts'
import { useStarQueue, type StarTabView } from './use-star-queue.ts'

const useStarT = words(
  {
    title: 'Needs review',
    queueTab: 'Needs review',
    rulesTab: 'Learned rules',
    search: 'Search flagged lines',
    searchHint: 'Code, product name, token',
    allSuppliers: 'All suppliers',
    supplier: 'Supplier',
    allReasons: 'All reasons',
    reasonFilter: 'Filter by reason',
    clear: 'Clear filters',
    remember: 'Remember for this supplier',
    rememberWhy: 'Future imports from this supplier clear this flag automatically.',
    noItems: 'No flagged lines',
    noItemsWhy: 'Every supplier line is clearly classified.',
    noMatch: 'No matching flagged lines',
    noRules: 'No learned rules yet',
    noRulesWhy: 'Resolve a flagged line with Remember turned on to teach a supplier rule.',
    readOnly: 'Only owners and deputies with cost access can save or revoke classification rules.',
    rColour: 'Unreadable colour',
    rBundle: 'Ambiguous bundle',
    rUnit: 'Unit mismatch',
    rPrice: 'Price outlier',
    rMissing: 'Missing code or name',
    pickColour: 'Mapped colour',
    confirmColour: 'Confirm colour',
    singleSku: 'Single product',
    bundleKit: 'Bundle or kit',
    piecesLabel: 'Items in bundle',
    pickUnit: 'Canonical unit',
    packLabel: 'Units per pack',
    confirmUnit: 'Confirm unit',
    confirmPrice: 'Confirm price',
    priceLabel: 'Confirmed buying price',
    codeLabel: 'Supplier code',
    nameLabel: 'Product name',
    mapIdentity: 'Save mapping',
    ignoreRow: 'Not a product',
    revoke: 'Revoke rule',
    active: 'Active',
    revoked: 'Revoked',
    rowAt: 'Row {n}',
    priorPrice: 'Prior',
    newPrice: 'Incoming',
    savedRule: 'Resolved and remembered for this supplier',
    savedOnce: 'Resolved for this list',
    revokedToast: 'Rule revoked — flagged lines returned to review',
    forbiddenToast: 'You do not have permission to change classification rules',
    invalidToast: 'Check the required fields before saving',
    byAt: 'By {who} · {at}',
    revokedByAt: 'Revoked by {who} · {at}',
    autoCleared: '{n} lines auto-cleared by learned rules',
    decisionColour: 'Colour → {v}',
    decisionSingle: 'Single product',
    decisionBundle: 'Bundle ({n} items)',
    decisionUnit: 'Unit {u} × {n}',
    decisionPrice: 'Price confirmed',
    decisionIdentity: 'Mapped to {c} · {n}',
    decisionIgnore: 'Ignored (not a product)',
    unnamed: 'Unnamed row',
    nocode: 'Missing code',
    patternLabel: 'Pattern',
  },
  {
    title: 'Cần rà soát',
    queueTab: 'Cần rà soát',
    rulesTab: 'Quy tắc đã học',
    search: 'Tìm dòng cần rà soát',
    searchHint: 'Mã hàng, tên sản phẩm, từ khoá',
    allSuppliers: 'Tất cả nhà cung cấp',
    supplier: 'Nhà cung cấp',
    allReasons: 'Mọi lý do',
    reasonFilter: 'Lọc theo lý do',
    clear: 'Xoá lọc',
    remember: 'Nhớ cho nhà cung cấp này',
    rememberWhy: 'Các lần nhập sau của nhà cung cấp này sẽ tự áp dụng và bỏ dấu sao.',
    noItems: 'Không có dòng nào cần rà soát',
    noItemsWhy: 'Mọi dòng hàng của nhà cung cấp đều đã phân loại rõ.',
    noMatch: 'Không có dòng nào khớp bộ lọc',
    noRules: 'Chưa có quy tắc nào được học',
    noRulesWhy: 'Xử lý một dòng gắn sao kèm bật ghi nhớ để lưu quy tắc cho nhà cung cấp.',
    readOnly: 'Chỉ chủ cửa hàng hoặc người phó được xem giá nhập mới được lưu hoặc thu hồi quy tắc.',
    rColour: 'Màu chưa đọc được',
    rBundle: 'Nghi là bộ hoặc nhiều mẫu',
    rUnit: 'Lệch đơn vị tính',
    rPrice: 'Giá lệch bất thường',
    rMissing: 'Thiếu mã hoặc tên',
    pickColour: 'Chọn màu chuẩn',
    confirmColour: 'Xác nhận màu',
    singleSku: 'Là một sản phẩm riêng',
    bundleKit: 'Là bộ sản phẩm',
    piecesLabel: 'Số món trong bộ',
    pickUnit: 'Đơn vị chuẩn',
    packLabel: 'Quy cách mỗi đơn vị',
    confirmUnit: 'Xác nhận đơn vị',
    confirmPrice: 'Xác nhận giá nhập',
    priceLabel: 'Giá nhập xác nhận',
    codeLabel: 'Mã nhà cung cấp',
    nameLabel: 'Tên sản phẩm',
    mapIdentity: 'Lưu mã và tên',
    ignoreRow: 'Không phải sản phẩm',
    revoke: 'Thu hồi quy tắc',
    active: 'Đang áp dụng',
    revoked: 'Đã thu hồi',
    rowAt: 'Dòng {n}',
    priorPrice: 'Trước',
    newPrice: 'Mới',
    savedRule: 'Đã xử lý và nhớ cho nhà cung cấp này',
    savedOnce: 'Đã xử lý cho danh sách này',
    revokedToast: 'Đã thu hồi quy tắc — các dòng liên quan đã quay lại danh sách cần rà soát',
    forbiddenToast: 'Bạn không có quyền thay đổi quy tắc phân loại',
    invalidToast: 'Hãy điền đủ thông tin hợp lệ trước khi lưu',
    byAt: 'Bởi {who} · {at}',
    revokedByAt: 'Thu hồi bởi {who} · {at}',
    autoCleared: '{n} dòng đã tự động bỏ sao nhờ quy tắc đã học',
    decisionColour: 'Màu → {v}',
    decisionSingle: 'Một sản phẩm riêng',
    decisionBundle: 'Bộ sản phẩm ({n} món)',
    decisionUnit: 'Đơn vị {u} × {n}',
    decisionPrice: 'Đã xác nhận giá nhập',
    decisionIdentity: 'Gán thành {c} · {n}',
    decisionIgnore: 'Bỏ qua (không phải sản phẩm)',
    unnamed: 'Dòng chưa có tên',
    nocode: 'Thiếu mã',
    patternLabel: 'Mẫu nhận diện',
  },
)

type StarT = ReturnType<typeof useStarT>

const REASON_TONE: Record<StarReason, 'warn' | 'crit' | 'info'> = {
  unreadable_colour: 'warn',
  ambiguous_bundle: 'info',
  unit_mismatch: 'warn',
  price_outlier: 'crit',
  missing_code_or_name: 'crit',
}

function reasonLabel(t: StarT, reason: StarReason): string {
  return {
    unreadable_colour: t.rColour,
    ambiguous_bundle: t.rBundle,
    unit_mismatch: t.rUnit,
    price_outlier: t.rPrice,
    missing_code_or_name: t.rMissing,
  }[reason]
}

function describeDecision(t: StarT, decision: StarDecision): string {
  switch (decision.kind) {
    case 'map_colour':
      return fill(t.decisionColour, { v: decision.colour ?? '' })
    case 'single_sku':
      return t.decisionSingle
    case 'bundle_kit':
      return fill(t.decisionBundle, { n: formatNumber(decision.pack ?? 2) })
    case 'unit_factor':
      return fill(t.decisionUnit, { u: decision.unit ?? '', n: formatNumber(decision.pack ?? 1) })
    case 'accept_price':
      return t.decisionPrice
    case 'map_identity':
      return fill(t.decisionIdentity, { c: decision.code ?? '', n: decision.name ?? '' })
    case 'ignore_non_product':
      return t.decisionIgnore
  }
}

function StarFlagActionBox({
  item,
  flag,
  lang,
  t,
  onSubmit,
}: {
  item: StarQueueItem
  flag: StarFlag
  lang: 'en' | 'vi'
  t: StarT
  onSubmit: (decision: StarDecision) => void
}) {
  const [colour, setColour] = useState<string>(() => (lang === 'vi' ? STAR_COLOUR_CHOICES[0]!.vi : STAR_COLOUR_CHOICES[0]!.en))
  const [unit, setUnit] = useState<string>(flag.detail?.detectedUnit ? STAR_UNIT_CHOICES.find((u) => u.value === flag.detail?.detectedUnit)?.value ?? 'carton' : 'carton')
  const [packCount, setPackCount] = useState<string>(String(flag.detail?.namePackHint ?? flag.detail?.detectedPack ?? 12))
  const [bundleCount, setBundleCount] = useState<string>('2')
  const [codeDraft, setCodeDraft] = useState<string>(item.code)
  const [nameDraft, setNameDraft] = useState<string>(item.name)
  const [moneyDraft, setMoneyDraft] = useState<string>(() => {
    const incoming = flag.detail?.incomingMinor ? Number(flag.detail.incomingMinor) : item.price
    return incoming !== undefined ? typedOf(incoming, item.currency) : ''
  })

  return (
    <div className="ws-sup-star-act">
      {flag.reason === 'unreadable_colour' ? (
        <>
          <Select aria-label={t.pickColour} value={colour} onChange={(e) => setColour(e.target.value)}>
            {STAR_COLOUR_CHOICES.map((opt) => (
              <option key={opt.value} value={lang === 'vi' ? opt.vi : opt.en}>
                {lang === 'vi' ? opt.vi : opt.en}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={() => onSubmit({ kind: 'map_colour', colour })}>{t.confirmColour}</Button>
        </>
      ) : null}

      {flag.reason === 'ambiguous_bundle' ? (
        <>
          <Button size="sm" onClick={() => onSubmit({ kind: 'single_sku' })}>{t.singleSku}</Button>
          <Input
            aria-label={t.piecesLabel}
            inputMode="numeric"
            value={bundleCount}
            onChange={(e) => setBundleCount(e.target.value.replace(/\D/g, ''))}
            className="w-20"
          />
          <Button size="sm" variant="outline" onClick={() => onSubmit({ kind: 'bundle_kit', pack: Math.max(2, Number(bundleCount) || 2) })}>
            {t.bundleKit}
          </Button>
        </>
      ) : null}

      {flag.reason === 'unit_mismatch' ? (
        <>
          <Select aria-label={t.pickUnit} value={unit} onChange={(e) => setUnit(e.target.value)}>
            {STAR_UNIT_CHOICES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'vi' ? opt.vi : opt.en}
              </option>
            ))}
          </Select>
          <Input
            aria-label={t.packLabel}
            inputMode="numeric"
            value={packCount}
            onChange={(e) => setPackCount(e.target.value.replace(/\D/g, ''))}
            className="w-24"
          />
          <Button size="sm" onClick={() => onSubmit({ kind: 'unit_factor', unit, pack: Number(packCount) })}>
            {t.confirmUnit}
          </Button>
        </>
      ) : null}

      {flag.reason === 'price_outlier' ? (
        <>
          <MoneyBox
            label={t.priceLabel}
            hideLabel
            value={moneyDraft}
            onValueChange={setMoneyDraft}
            currency={item.currency}
          />
          <Button
            size="sm"
            onClick={() => {
              const minorValue = typedCents(moneyDraft, item.currency)
              onSubmit({ kind: 'accept_price', acceptedPrice: minorValue, currency: item.currency })
            }}
          >
            {t.confirmPrice}
          </Button>
        </>
      ) : null}

      {flag.reason === 'missing_code_or_name' ? (
        <>
          <Input
            aria-label={t.codeLabel}
            placeholder={t.codeLabel}
            value={codeDraft}
            onChange={(e) => setCodeDraft(e.target.value)}
          />
          <Input
            aria-label={t.nameLabel}
            placeholder={t.nameLabel}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
          />
          <Button size="sm" onClick={() => onSubmit({ kind: 'map_identity', code: codeDraft.trim(), name: nameDraft.trim() })}>
            {t.mapIdentity}
          </Button>
        </>
      ) : null}

      <Button size="sm" variant="ghost" onClick={() => onSubmit({ kind: 'ignore_non_product' })}>
        {t.ignoreRow}
      </Button>
    </div>
  )
}

function StarFlaggedEntry({
  item,
  lang,
  t,
  canManage,
  showCosts,
  onResolve,
}: {
  item: StarQueueItem
  lang: 'en' | 'vi'
  t: StarT
  canManage: boolean
  showCosts: boolean
  onResolve: (item: StarQueueItem, flag: StarFlag, decision: StarDecision) => void
}) {
  return (
    <article className="ws-sup-star-item" data-star-item={item.key}>
      <header className="ws-sup-star-head">
        <div className="min-w-0">
          <strong className="ws-sup-star-title">⭐ {item.name || t.unnamed}</strong>
          <p className="ws-sup-star-meta">
            {[
              item.code || t.nocode,
              item.supplierName,
              item.row !== undefined ? fill(t.rowAt, { n: formatNumber(item.row) }) : '',
              item.colour ?? '',
              item.unit ? `${item.unit}${item.pack ? ` × ${formatNumber(item.pack)}` : ''}` : '',
            ].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="ws-sup-star-pills">
          {item.flags.map((flag) => (
            <StatusBadge key={`${flag.reason}:${flag.patternKey}`} tone={REASON_TONE[flag.reason]}>
              {reasonLabel(t, flag.reason)}
            </StatusBadge>
          ))}
        </div>
      </header>

      <div className="ws-sup-star-flags">
        {item.flags.map((flag) => (
          <div key={`${flag.reason}:${flag.patternKey}`} className="ws-sup-star-flag">
            <div className="ws-sup-star-ev">
              <Badge variant="outline">{reasonLabel(t, flag.reason)}</Badge>
              {flag.reason === 'price_outlier' && showCosts && flag.detail?.priorMinor && flag.detail?.incomingMinor ? (
                <span className="tabular-nums text-sm">
                  {t.priorPrice}: <Amount cents={Number(flag.detail.priorMinor)} currency={item.currency} /> → {t.newPrice}:{' '}
                  <Amount cents={Number(flag.detail.incomingMinor)} currency={item.currency} />{' '}
                  ({flag.detail.deltaBps ? formatBps(flag.detail.deltaBps) : ''})
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">{flag.raw}</span>
              )}
            </div>
            {canManage ? (
              <StarFlagActionBox
                item={item}
                flag={flag}
                lang={lang}
                t={t}
                onSubmit={(decision) => onResolve(item, flag, decision)}
              />
            ) : null}
          </div>
        ))}
      </div>
    </article>
  )
}

function StarRulesLedger({
  rules,
  t,
  canManage,
  whoName,
  supplierName,
  onRevoke,
}: {
  rules: readonly StarRule[]
  t: StarT
  canManage: boolean
  whoName: (id: string) => string
  supplierName: (id: string) => string
  onRevoke: (rule: StarRule) => void
}) {
  if (!rules.length) return <Nothing under scene="all-done" title={t.noRules} line={t.noRulesWhy} />
  return (
    <div className="ws-sup-star-list">
      {rules.map((rule) => (
        <article key={rule.id} className="ws-sup-star-item" data-star-rule={rule.id}>
          <header className="ws-sup-star-head">
            <div className="min-w-0">
              <strong className="ws-sup-star-title">
                {supplierName(rule.supplier)} · {describeDecision(t, rule.decision)}
              </strong>
              <p className="ws-sup-star-meta">
                {t.patternLabel}: {rule.pattern.raw || rule.pattern.folded} ·{' '}
                {fill(t.byAt, { who: whoName(rule.who), at: momentOf(rule.at) })}
              </p>
              {rule.undo ? (
                <p className="ws-sup-star-meta">
                  {fill(t.revokedByAt, { who: whoName(rule.undo.by), at: momentOf(rule.undo.at) })}
                </p>
              ) : null}
            </div>
            <div className="ws-sup-star-pills">
              <Badge variant="outline">{reasonLabel(t, rule.pattern.reason)}</Badge>
              <StatusBadge tone={rule.undo ? 'quiet' : 'ok'}>
                {rule.undo ? t.revoked : t.active}
              </StatusBadge>
              {canManage && !rule.undo ? (
                <Button size="sm" variant="outline" onClick={() => onRevoke(rule)}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  {t.revoke}
                </Button>
              ) : null}
            </div>
          </header>
        </article>
      ))}
    </div>
  )
}

export function StarQueueView({ initialSeller = '' }: { initialSeller?: string }) {
  const t = useStarT()
  const { toast } = useToast()
  const ctrl = useStarQueue(initialSeller)
  const { queue, lang, view, setView, seller, setSeller, reason, setReason, query, setQuery, remember, setRemember } = ctrl
  const hasFilters = Boolean(seller || reason || query.trim())

  const handleResolve = (item: StarQueueItem, flag: StarFlag, decision: StarDecision) => {
    const res = ctrl.resolve(item, flag, decision)
    if (!res.ok) {
      toast({ type: 'error', title: res.error === 'forbidden' ? t.forbiddenToast : t.invalidToast })
      return
    }
    toast({ type: 'success', title: remember ? t.savedRule : t.savedOnce })
  }

  const handleRevoke = (rule: StarRule) => {
    const res = ctrl.revoke(rule)
    if (!res.ok) {
      toast({ type: 'error', title: t.forbiddenToast })
      return
    }
    toast({ type: 'success', title: t.revokedToast })
  }

  return (
    <section className="ws-sup-view" aria-label={t.title}>
      <div className="dk-tools ws-work-line" role="group" aria-label={t.title}>
        <SearchInput value={query} onValueChange={setQuery} label={t.search} placeholder={t.searchHint} />
        <span className="ws-work-slide">
          <SegmentedControl
            label={t.title}
            value={view}
            onValueChange={(next) => setView(next as StarTabView)}
            options={[
              {
                value: 'queue',
                label: queue.seesWholeCount ? `⭐ ${t.queueTab} ${formatNumber(queue.starred.length)}` : `⭐ ${t.queueTab}`,
              },
              {
                value: 'rules',
                label: queue.seesWholeCount ? `${t.rulesTab} ${formatNumber(queue.activeRules.length)}` : t.rulesTab,
              },
            ]}
          />
        </span>
        <SearchSelect
          label={t.supplier}
          hideLabel
          placeholder={t.allSuppliers}
          value={seller || null}
          onValueChange={(next) => setSeller(next ?? '')}
          options={queue.suppliers.map((one) => ({
            value: one.id,
            label: one.name,
            ...(queue.seesWholeCount ? { meta: formatNumber(one.starred) } : {}),
          }))}
        />
        <Select
          aria-label={t.reasonFilter}
          value={reason}
          onChange={(e) => setReason(e.target.value as StarReason | '')}
        >
          <option value="">{t.allReasons}</option>
          {ctrl.visibleReasons.map((code) => (
            <option key={code} value={code}>
              {reasonLabel(t, code)} ({formatNumber(queue.countsByReason[code])})
            </option>
          ))}
        </Select>
      </div>

      {queue.resolved.length > 0 ? (
        <p className="ws-sup-star-banner">
          <Sparkles className="size-4" aria-hidden="true" />
          <span>{fill(t.autoCleared, { n: formatNumber(queue.resolved.length) })}</span>
        </p>
      ) : null}

      {view === 'queue' && queue.canManage ? (
        <div className="ws-sup-star-remember">
          <Switch label={t.remember} checked={remember} onCheckedChange={setRemember} />
          <p className="m-0 text-sm text-muted-foreground">{t.rememberWhy}</p>
        </div>
      ) : null}

      {!queue.canManage ? <StateNotice kind="forbidden" title={t.readOnly} /> : null}

      {view === 'rules' ? (
        <StarRulesLedger
          rules={ctrl.visibleRules}
          t={t}
          canManage={queue.canManage}
          whoName={ctrl.whoName}
          supplierName={ctrl.supplierName}
          onRevoke={handleRevoke}
        />
      ) : ctrl.visibleItems.length > 0 ? (
        <div className="ws-sup-star-list">
          {ctrl.visibleItems.map((item) => (
            <StarFlaggedEntry
              key={item.key}
              item={item}
              lang={lang}
              t={t}
              canManage={queue.canManage}
              showCosts={queue.showCosts}
              onResolve={handleResolve}
            />
          ))}
        </div>
      ) : hasFilters ? (
        <StateNotice
          kind="no-results"
          title={t.noMatch}
          action={<Button variant="outline" size="sm" onClick={ctrl.clearFilters}>{t.clear}</Button>}
        />
      ) : (
        <Nothing under scene="all-done" title={t.noItems} line={t.noItemsWhy} />
      )}
    </section>
  )
}
