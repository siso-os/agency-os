// origin: siso build. The together parts' entries in the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

export const TOGETHER_ENTRIES: BankEntry[] = [
  {
    id: 'inbox',
    name: 'Inbox',
    job: 'together',
    summary: 'Everything that needs you in one triage list grouped by subject, with the item on the right, J/K/E/Enter keys, 8-second undo, and honest failed-source banners.',
    use_when: [
      'A manager or operator triages approvals, exceptions, questions, and orders in one place.',
      'Actions should complete in place with an eight-second undo instead of a confirmation modal.',
    ],
    avoid_when: [
      'Showing a simple flat notification popover in the header (use NotificationBell).',
      'Displaying a sortable ledger of all records (use WorkList).',
    ],
    origin: 'shape from hyperblur:app-chat-inbox and hyperblur:inbox-list, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/inbox.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
  {
    id: 'calendar-board',
    name: 'CalendarBoard',
    job: 'together',
    summary: 'Month, week, day and agenda calendar over people and assets (vans, rooms, staff) with drag/keyboard/touch move and resize, clash hatching, all-day band, today line, and time zones.',
    use_when: [
      'Scheduling deliveries, rooms, vehicles, or shifts across multiple resources.',
      'Clashes must stand out immediately and rescheduling needs keyboard and touch access.',
    ],
    avoid_when: [
      'Picking a single date in a form (use DateField).',
      'Showing a simple activity heatmap across a year (use CalendarHeat).',
    ],
    origin: 'shape from hyperblur:app-calendar-month, hyperblur:app-calendar-week and minidev:event-calendar, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/calendar-board.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
  {
    id: 'team-chat',
    name: 'TeamChat',
    job: 'together',
    summary: 'Rooms and people left, conversation right with replies, drawn-icon reactions, live record cards, unread divider, per-room drafts, seen-by faces, jump to newest, and agent colleagues with step logs, Approve/Change prompts, and undo.',
    use_when: [
      'Teams talk beside live business records and agent colleagues inside one workspace.',
    ],
    avoid_when: [
      'Embedding a single compact comment rail on one record (use TimelineFeed).',
    ],
    origin: 'shape from arc:chat-thread, hyperblur:app-chat-inbox and ai-elements:example-chatbot, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/team-chat.tsx', 'bos/src/together/composer.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
  {
    id: 'composer',
    name: 'Composer',
    job: 'together',
    summary: 'Shared auto-growing message box with @ mentions (people, agents, records), / commands, drag/paste file attachments, Enter-to-send with IME safety, and voice note callback.',
    use_when: [
      'Building replies, chat messages, or inline record comments.',
      'Writing multiline project updates with Ctrl/⌘+Enter and a controlled draft.',
    ],
    avoid_when: [
      'A plain single-line search input (use SearchInput).',
    ],
    origin: 'shape from ai-elements:prompt-input, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/composer.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
  {
    id: 'notifications',
    name: 'NotificationsPanel',
    job: 'together',
    summary: 'Grouped notification panel with per-kind delivery settings (now, daily, never), quiet hours, unread toggle, and honest failed-source banners.',
    use_when: [
      'A user wants grouped alerts plus delivery cadence and quiet-hours controls inside the bell panel.',
    ],
    avoid_when: [
      'Rendering only the header bell trigger button (use NotificationBell).',
    ],
    origin: 'shape from watermelon:notification-list, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/notifications.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
  {
    id: 'files',
    name: 'FilesManager',
    job: 'together',
    summary: 'Folders and files as a grid of real previews or a list, with drag-and-drop per-file upload progress, in-place large previewer, access list, and version history.',
    use_when: [
      'Managing contracts, site photos, invoices, or shared folders inside a business workspace.',
    ],
    avoid_when: [
      'Attaching a quick one-off file inside a message box (use Composer).',
    ],
    origin: 'shape from hyperblur:app-file-manager and arc:tree-view, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/files.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
  {
    id: 'timeline-feed',
    name: 'TimelineFeed',
    job: 'together',
    summary: 'Record history rail distinguishing people, agents and system events, showing before-and-after field changes, filter pills, and inline comments via Composer.',
    use_when: [
      'Inspecting the full audit and comment trail on one order, case, or customer record.',
      'Showing project updates with health and reasons in newest-first order.',
    ],
    avoid_when: [
      'Rendering a simple ordered step list without diffs or comments (use Timeline).',
      'Approving a pending AI change set field by field (use ChangeApproval).',
    ],
    origin: 'shape from arc:timeline, MIT, rewritten on --sys tokens',
    files: ['bos/src/together/timeline-feed.tsx', 'bos/src/together/composer.tsx', 'bos/src/together/shared.tsx', 'bos/src/together/together.css'],
  },
]
