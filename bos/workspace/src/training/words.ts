// origin: siso build. The workspace language controls the interface. Authors supply lesson text.
import { words } from '../base/words.ts'

export const useTrainingWords = words({
  library: 'Staff training', lessons: 'Lessons', teamProgress: 'Team progress', noLessons: 'No lessons assigned yet.',
  newTrack: 'New track', newLesson: 'New lesson', edit: 'Edit lesson', add: 'Create track', publish: 'Publish',
  title: 'Title', summary: 'Summary', code: 'Code', role: 'Role', team: 'Team', steps: 'Steps',
  lines: 'Steps, one per line', audience: 'Choose a role, a team or both. Both must match when set.',
  required: 'Required', optional: 'Optional', requireAck: 'Require acknowledgment', cancel: 'Cancel',
  confirm: 'I understand this version of the lesson.', finish: 'Complete lesson', saved: 'Completed',
  new: 'Not started', started: 'In progress', refresh: 'Refresh needed', complete: 'Complete',
  previous: 'Last completed', preview: 'Lesson preview', unassigned: 'Not assigned', staff: 'Staff',
  duplicate: 'This code is already in use.', invalid: 'Fill in the lesson details and choose a role or team.',
  stale: 'This lesson changed. Reopen it before continuing.', denied: 'You do not have permission to do that.',
  incomplete: 'Complete all steps and any required acknowledgment.', empty: 'Create a track to add lessons.',
}, {
  library: 'Đào tạo nhân viên', lessons: 'Bài học', teamProgress: 'Tiến độ của nhóm', noLessons: 'Chưa có bài học nào được giao.',
  newTrack: 'Lộ trình mới', newLesson: 'Bài học mới', edit: 'Sửa bài học', add: 'Tạo lộ trình', publish: 'Xuất bản',
  title: 'Tiêu đề', summary: 'Tóm tắt', code: 'Mã', role: 'Vai trò', team: 'Nhóm', steps: 'Các bước',
  lines: 'Các bước, mỗi dòng một bước', audience: 'Chọn vai trò, nhóm hoặc cả hai. Nếu chọn cả hai thì phải khớp cả hai.',
  required: 'Bắt buộc', optional: 'Tự chọn', requireAck: 'Yêu cầu xác nhận', cancel: 'Huỷ',
  confirm: 'Tôi đã hiểu phiên bản này của bài học.', finish: 'Hoàn thành bài học', saved: 'Đã hoàn thành',
  new: 'Chưa bắt đầu', started: 'Đang học', refresh: 'Cần học lại', complete: 'Hoàn thành',
  previous: 'Lần hoàn thành gần nhất', preview: 'Xem trước bài học', unassigned: 'Không được giao', staff: 'Nhân viên',
  duplicate: 'Mã này đã được dùng.', invalid: 'Điền thông tin bài học và chọn vai trò hoặc nhóm.',
  stale: 'Bài học đã thay đổi. Hãy mở lại để tiếp tục.', denied: 'Bạn không có quyền thực hiện thao tác này.',
  incomplete: 'Hoàn tất các bước và xác nhận nếu được yêu cầu.', empty: 'Tạo lộ trình để thêm bài học.',
})
