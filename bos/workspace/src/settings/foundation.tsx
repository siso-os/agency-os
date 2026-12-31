// origin: Workspace Settings, using the same house and server as Data.
import { CircleAlert, CircleCheck, ShieldCheck } from 'lucide-react'
import { useBox, useHouse } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { words } from '../base/words.ts'
import { descriptions } from '../server/foundation.ts'
import { useGround } from './use-ground.ts'
import './foundation.css'

const useT = words(
  { intro: 'These protections are built in. Activity appears here when it happens in this workspace.', waiting: 'Reading this workspace…', lost: 'Activity is unavailable. These are the protections included in the app.', off: 'Could not read this protection.', checks: 'Checks passed', copy: 'Backup restored and checked', failed: 'Backup restore failed', person: 'Team member', build: 'Version running now', kit: 'Kit {kit}', commit: 'code {commit}', partial: 'An update stopped halfway', changed: 'with changes not saved in Git', noBuild: 'This server does not say which version it runs.' },
  { intro: 'Ứng dụng có sẵn các biện pháp bảo vệ này. Hoạt động trong không gian làm việc sẽ hiện ở đây.', waiting: 'Đang đọc dữ liệu…', lost: 'Chưa xem được hoạt động. Đây là các biện pháp bảo vệ có sẵn trong ứng dụng.', off: 'Không đọc được trạng thái bảo vệ này.', checks: 'Đã qua kiểm tra', copy: 'Đã khôi phục và kiểm tra bản sao lưu', failed: 'Khôi phục bản sao lưu không thành công', person: 'Thành viên', build: 'Phiên bản đang chạy', kit: 'Bộ ứng dụng {kit}', commit: 'mã nguồn {commit}', partial: 'Một lần cập nhật dừng giữa chừng', changed: 'có thay đổi chưa lưu vào Git', noBuild: 'Máy chủ này không cho biết đang chạy phiên bản nào.' },
)
export default function Foundation() {
  const box = useBox(), { lang } = useHouse(), t = useT(), ground = useGround()
  const report = ground?.foundation, rows = report?.rows ?? descriptions(), tried = ground?.tried, build = ground?.build
  const runs = build ? [build.partial ? t.partial : build.kit && t.kit.replace('{kit}', build.kit), build.commit && t.commit.replace('{commit}', build.commit), build.changed && t.changed].filter(Boolean).join(' · ') : t.noBuild
  const date = (at: number) => new Date(at).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })
  return <div className="ws-foundation" data-verify="foundation">
    <p role="status">{!box.source.ground || report ? t.intro : ground === undefined ? t.waiting : t.lost}</p>
    {ground ? <p data-verify="build" role={build?.partial ? 'alert' : undefined}><strong>{t.build}</strong> {runs}</p> : null}
    <ul>{rows.map(({ id, does, evidence, unavailable }) => <li key={id}>
      {unavailable ? <CircleAlert aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
      <div><strong>{does[lang]}</strong>
        {unavailable && <small role="alert">{t.off}</small>}
        {evidence.map((line, i) => <small key={i} role={line.alert ? 'alert' : undefined}>
          {line.actor && <b>{nameOf(box)('person', line.actor) || t.person} · </b>}{line[lang]}{line.at !== undefined && <time> · {date(line.at)}</time>}
        </small>)}
      </div>
    </li>)}</ul>
    {tried && <p role={tried.ok ? undefined : 'alert'}>{tried.ok ? t.copy : t.failed} · {date(tried.at)}</p>}
    {report && report.passed.length > 0 && <details><summary><CircleCheck aria-hidden="true" />{t.checks} · {report.passed.length}</summary>
      <time>{date(report.at)}</time>
      {rows.filter(row => report.passed.includes(row.id)).map(row => <small key={row.id}>{row.does[lang]}</small>)}
    </details>}
  </div>
}
