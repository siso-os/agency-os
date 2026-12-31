// origin: siso build. Every edge case of the backdrops parts, on made-up people and businesses.
import { useState, type ReactElement } from 'react'
import { Button } from '@siso-blocks/ui'
import { LONG_NAME, LONG_PERSON, RTL_NAME, many } from '../core/fixtures.ts'
import { useBosT } from './say.ts'
import { defineDemo, w } from '../core/types.ts'
import { GROUNDS, type KitPicture } from '../pictures/index.ts'
import { autoBackdrop } from './auto-backdrop.ts'
import { BackdropPicker, type BackdropPickerProps } from './backdrop-picker.tsx'
import { Backdrop, type BackdropProps } from './backdrop.tsx'
import { EmptyGround, type EmptyGroundProps } from './empty-ground.tsx'
import { GreetingBanner, type GreetingBannerProps } from './greeting-banner.tsx'
import { DRAWN_GROUNDS, BACKDROP_TONES, type BackdropValue } from './types.ts'

function GroundWall({ base }: { base: BackdropProps }): ReactElement {
  const t = useBosT()
  if (base.status && base.status !== 'ready') return <Backdrop {...base} />
  return (
    <div className="bos bos-bd-wall">
      {DRAWN_GROUNDS.map((name, i) => (
        <Backdrop key={name} value={{ kind: 'drawn', name, tone: BACKDROP_TONES[(i + 1) % 3], moving: true }} preview className="bos-bd-tile">
          <div className="bos-bd-tile-body">
            <span className="bos-bd-tile-name">{t(`ground.${name}`)}</span>
            <span className="bos-bd-tile-meta">{name}</span>
          </div>
        </Backdrop>
      ))}
      <Backdrop value={{ kind: 'plain' }} preview className="bos-bd-tile">
        <div className="bos-bd-tile-body">
          <span className="bos-bd-tile-name">{t('picker.plain')}</span>
          <span className="bos-bd-tile-meta">plain</span>
        </div>
      </Backdrop>
    </div>
  )
}

const backdrop = defineDemo<BackdropProps>({
  id: 'backdrop',
  Component: Backdrop,
  Live: GroundWall,
  cases: () => {
    const ready: BackdropProps = {
      value: { kind: 'drawn', name: 'contour', dim: 0.08, moving: true },
      children: (
        <div style={{ padding: 24, display: 'grid', gap: 6 }}>
          <strong style={{ fontSize: 22, fontFamily: 'var(--sys-font-display)' }}>{w('Đường đồng mức', 'Contour lines')}</strong>
          <span style={{ color: 'var(--bd-muted)' }}>{w('Hiển thị rõ trên mọi bảng màu sáng và tối.', 'Readable across every light and dark look.')}</span>
        </div>
      ),
    }
    return {
      ready,
      loading: { ...ready, status: 'loading' },
      empty: { ...ready, status: 'empty', why: w('Chưa chọn nền nào.', 'No backdrop chosen yet.') },
      error: { ...ready, status: 'error', onRetry: () => {} },
      stale: { ...ready, status: 'stale', why: w('Nền đã lưu từ tuần trước.', 'Backdrop cached from last week.') },
      offline: { ...ready, status: 'offline', onRetry: () => {} },
      forbidden: { ...ready, status: 'forbidden' },
      readOnly: { ...ready, readOnly: true },
      longText: { ...ready, children: <div style={{ padding: 24 }}><strong>{LONG_NAME}</strong></div> },
      huge: { ...ready, value: { kind: 'drawn', name: 'mesh', dim: 0.14, blur: 18 } },
      negative: { ...ready, value: { kind: 'drawn', name: 'stars', dim: -0.5, blur: -4 } },
      zero: { ...ready, value: { kind: 'plain', dim: 0, blur: 0 } },
      manyItems: { ...ready, value: { kind: 'drawn', name: 'terrazzo', dim: 0.1 } },
      rtl: { ...ready, children: <div style={{ padding: 24 }}><strong>{RTL_NAME}</strong></div> },
      narrow: { ...ready, value: { kind: 'drawn', name: 'dusk-city', dim: 0.12 } },
    }
  },
})

function LivePicker({ base }: { base: BackdropPickerProps }): ReactElement {
  const [value, setValue] = useState<BackdropValue | null>(base.value)
  return (
    <BackdropPicker
      {...base}
      value={value}
      onChange={(next) => setValue(next)}
      onAuto={() => setValue(null)}
    />
  )
}

const sampleCustom = (): KitPicture[] => GROUNDS.slice(0, 4)

const picker = defineDemo<BackdropPickerProps>({
  id: 'backdrop-picker',
  Component: BackdropPicker,
  Live: LivePicker,
  cases: () => {
    const auto = { trade: 'studio', look: 'harbour', person: 'an.nguyen', now: '2026-12-23T09:00:00' }
    const ready: BackdropPickerProps = {
      value: autoBackdrop(auto),
      auto,
      pictures: GROUNDS,
      customPictures: sampleCustom(),
      previewTitle: w('Chào buổi sáng, An', 'Good morning, An'),
      previewNote: w('3 việc chờ duyệt · 2 đơn quá hạn', '3 items wait for your yes · 2 overdue'),
      onChange: () => {},
      onAuto: () => {},
    }
    return {
      ready,
      loading: { ...ready, status: 'loading' },
      empty: { ...ready, status: 'empty', why: w('Chưa có mẫu nền nào.', 'No backdrops available yet.') },
      error: { ...ready, status: 'error', onRetry: () => {} },
      stale: { ...ready, status: 'stale', why: w('Danh sách ảnh cập nhật sáng nay.', 'Picture list synced this morning.') },
      offline: { ...ready, status: 'offline', onRetry: () => {} },
      forbidden: { ...ready, status: 'forbidden' },
      readOnly: { ...ready, readOnly: true },
      longText: { ...ready, previewTitle: LONG_NAME, previewNote: LONG_PERSON },
      huge: { ...ready, value: { kind: 'drawn', name: 'waves', dim: 0.9, blur: 24 } },
      negative: { ...ready, value: { kind: 'drawn', name: 'ledger', dim: -0.2, blur: -10 } },
      zero: { ...ready, value: null, pictures: [], customPictures: [] },
      manyItems: { ...ready, value: { kind: 'drawn', name: 'terrazzo', dim: 0.1 }, pictures: GROUNDS, customPictures: many(12, (i) => ({ name: `Saved ${i + 1}`, url: `#saved-${i}`, side: 'dark' as const, about: { vi: `Mẫu ${i + 1}`, en: `Saved ${i + 1}` } })) },
      rtl: { ...ready, previewTitle: RTL_NAME, previewNote: RTL_NAME },
      narrow: ready,
    }
  },
})

const banner = defineDemo<GreetingBannerProps>({
  id: 'greeting-banner',
  Component: GreetingBanner,
  cases: () => {
    const ready: GreetingBannerProps = {
      line: w('Chào buổi sáng, Lê Minh An', 'Good morning, Minh An'),
      note: w('Thứ Tư, 23 tháng 12 · Studio Kiến trúc', 'Wednesday 23 December · Architecture Studio'),
      person: 'Lê Minh An',
      backdrop: autoBackdrop({ trade: 'studio', look: 'harbour', person: 'an', now: '2026-12-23T09:00:00' }),
      action: <Button size="sm">{w('Tạo việc mới', 'New job')}</Button>,
      onCustomize: () => {},
    }
    return {
      ready,
      loading: { ...ready, status: 'loading' },
      empty: { ...ready, status: 'empty', why: w('Chưa có hồ sơ.', 'No profile loaded.') },
      error: { ...ready, status: 'error', onRetry: () => {} },
      stale: { ...ready, status: 'stale', why: w('Cập nhật lúc 08:00.', 'Updated at 08:00.') },
      offline: { ...ready, status: 'offline', onRetry: () => {} },
      forbidden: { ...ready, status: 'forbidden' },
      readOnly: { ...ready, readOnly: true },
      longText: { ...ready, line: LONG_NAME, note: LONG_PERSON },
      huge: { ...ready, note: w('1.234.567 điểm · 987.654.321 ₫', '1,234,567 points · 987,654,321 ₫') },
      negative: { ...ready, backdrop: { kind: 'drawn', name: 'dusk-city', tone: 'deep' }, note: w('−2 ngày so với kế hoạch', '−2 days behind plan') },
      zero: { ...ready, person: undefined, note: undefined, action: undefined, onCustomize: undefined },
      manyItems: { ...ready, backdrop: { kind: 'drawn', name: 'terrazzo', tone: 'wash' } },
      rtl: { ...ready, line: RTL_NAME, note: RTL_NAME },
      narrow: { ...ready, backdrop: { kind: 'drawn', name: 'waves', tone: 'wash' } },
    }
  },
})

const emptyGround = defineDemo<EmptyGroundProps>({
  id: 'empty-ground',
  Component: EmptyGround,
  cases: () => {
    const ready: EmptyGroundProps = {
      title: w('Báo giá thiết kế quý 1', 'First-quarter proposal'),
      note: w('Chưa có hạng mục nào được thêm. Tạo mục đầu tiên hoặc in bìa này cho khách hàng.', 'No line items yet. Add the first item or print this cover for your client.'),
      ground: 'ledger',
      scene: 'plan',
      stamp: 'HS-2026-014 · 23/12/2026',
      cover: true,
      action: <Button>{w('Thêm hạng mục', 'Add first item')}</Button>,
    }
    return {
      ready,
      loading: { ...ready, status: 'loading' },
      empty: { ...ready, status: 'empty', why: w('Chưa có dữ liệu bìa.', 'No cover content yet.') },
      error: { ...ready, status: 'error', onRetry: () => {} },
      stale: { ...ready, status: 'stale', why: w('Bản nháp từ hôm qua.', 'Draft from yesterday.') },
      offline: { ...ready, status: 'offline', onRetry: () => {} },
      forbidden: { ...ready, status: 'forbidden' },
      readOnly: { ...ready, readOnly: true },
      longText: { ...ready, title: LONG_NAME, note: LONG_PERSON },
      huge: { ...ready, stamp: '2026-12-23 · 987.654.321.987 ₫' },
      negative: { ...ready, ground: 'contour', stamp: '−45.600.000 ₫' },
      zero: { ...ready, scene: undefined, note: undefined, action: undefined, stamp: undefined, cover: false },
      manyItems: { ...ready, ground: 'grid-dot' },
      rtl: { ...ready, title: RTL_NAME, note: RTL_NAME },
      narrow: { ...ready, ground: 'arch', cover: false },
    }
  },
})
export const BACKDROPS_DEMOS: import('../core/types.ts').BankDemo<any>[] = [backdrop, picker, banner, emptyGround]
