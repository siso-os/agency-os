// origin: siso build. A business that was put back from a copy has the lines of messages of back then, and some of those went out already.
// Whoever puts it back lays a file at the top of where the app is installed (`holdOf` in keep.ts). While it is there nothing leaves, and
// what waits goes on waiting.

/** The file that holds everything back, or nothing. */
export type Holds = (() => string | null) & { review?(): string | null; release?(id: string): boolean }
/** For the lines that carry things out: they stop with this, so an owner hears that nothing leaves, and why. */
export function mustGo(holds: Holds | undefined): void {
  const file = holds?.()
  if (file) throw new Error(`Nothing goes out: this business was put back from a copy. Hold: ${file}. Review pending deliveries in Settings before resuming. Đang tạm dừng gửi sau khi khôi phục. Hãy kiểm tra các mục chờ gửi trong Cài đặt.`)
}
