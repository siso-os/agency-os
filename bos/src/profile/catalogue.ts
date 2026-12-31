// origin: siso build. The profile parts' entries in the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/profile'
export const PROFILE_ENTRIES: BankEntry[] = [
  {
    id: 'profile-page', name: 'ProfilePage', job: 'profile',
    summary: 'A person at work as a whole page: drawn Scene or custom cover, big overlapping Face, role/team/place, a live DaylightStrip beside local time, reach actions, current focus, numbers as bars, Emblem badges, skills, reporting line, and activity Timeline.',
    use_when: ['Viewing a colleague or your own profile inside an Agency OS', 'Linking a person from a directory, org chart, or approval row'],
    avoid_when: ['A small hover preview (use MemberCard)', 'Editing account security or billing'],
    origin: 'shape from 7ovr:profile-1 (MIT-0) and hyperblur:about-team-timezones (idea only), written again on --sys tokens.',
    files: [`${dir}/profile-page.tsx`, `${dir}/model.ts`, `${dir}/profile.css`],
  },
  {
    id: 'directory', name: 'Directory', job: 'profile',
    summary: 'Everyone in the business: a "Who is in today" Face-cluster strip that filters by presence, search across name/role/team/place, team and place filters, Faces grid or DataTable view, and useWindow for thousands of people.',
    use_when: ['Browsing or finding colleagues across teams and offices', 'Checking who is in right now'],
    avoid_when: ['Seeing reporting hierarchy lines (use OrgChart)', 'Managing roles or permissions'],
    origin: 'shape from cnippet:v-collapsible-14 and hyperblur:about-team-filter (ideas only), built on @siso-blocks/ui DataTable and SegmentedControl.',
    files: [`${dir}/directory.tsx`, `${dir}/model.ts`, `${dir}/profile.css`],
  },
  {
    id: 'org-chart', name: 'OrgChart', job: 'profile',
    summary: 'Who reports to whom with real SVG elbow lines: fold and unfold branches, zoom and pan by mouse, touch (drag/pinch) and keyboard, search to unfold and walk straight to a person, and an indented tree on a phone.',
    use_when: ['Showing reporting structure across teams and managers', 'Helping newcomers find who owns a team'],
    avoid_when: ['Flat searchable list with contact fields (use Directory)'],
    origin: 'shape from avara-ui:user-org-graph and arc:tree-view (ideas only), pure SVG layout on --sys tokens.',
    files: [`${dir}/org-chart.tsx`, `${dir}/profile.css`],
  },
  {
    id: 'member-card', name: 'MemberCard', job: 'profile',
    summary: 'The small card on hover or tap anywhere a name appears: Face, presence dot + word, role and team, compact local time, what they are working on now, and Message / Profile actions via HoverCard or standalone.',
    use_when: ['Wrapping a colleague name in a table, chat, or approval row', 'Previewing someone without leaving the screen'],
    avoid_when: ['Showing a person’s full history and badges (use ProfilePage)'],
    origin: 'shape from watermelon:profile-card (MIT, idea only), built on @siso-blocks/ui HoverCard.',
    files: [`${dir}/member-card.tsx`, `${dir}/profile.css`],
  },
  {
    id: 'edit-profile', name: 'EditProfile', job: 'profile',
    summary: 'Edit your own profile with a live preview beside the form: photo (via PhotoEditor dialog), cover Scene picker, spoken name, optional pronouns, about, contact, working hours with live DaylightStrip, links, and SaveBar listing unsaved fields.',
    use_when: ['Editing your own work profile in place or on a settings page'],
    avoid_when: ['Password, 2FA, or billing settings'],
    origin: 'shape from goodui:profile-settings and dresscode:dialog-edit-profile (MIT, ideas only), built on @siso-blocks/ui SaveBar and Field.',
    files: [`${dir}/edit-profile.tsx`, `${dir}/profile.css`],
  },
  {
    id: 'photo-editor', name: 'PhotoEditor', job: 'profile',
    summary: 'Pure-Canvas photo cropper with no library: drop, paste, pick, or take a photo; pan, zoom, and rotate inside a round or square mask with mouse, touch, and keyboard; exports a cropped Blob via onSave(blob).',
    use_when: ['Uploading or adjusting a profile photo or team emblem'],
    avoid_when: ['Full image retouching or multi-layer editing'],
    origin: 'shape from minidev:image-cropper (MIT, idea only), written with HTML5 Canvas on --sys tokens.',
    files: [`${dir}/photo-editor.tsx`, `${dir}/profile.css`],
  },
  {
    id: 'team-card', name: 'TeamCard', job: 'profile',
    summary: 'A team as a card: Emblem mark, overlapping Faces, what they own, per-person workload bars with tone and percentage (unknown as —), and open places as dashed seats ready to open.',
    use_when: ['Team overview grids, capacity check-ins, and hiring summaries'],
    avoid_when: ['Full reporting tree (use OrgChart) or individual history (use ProfilePage)'],
    origin: 'shape from watermelon:team-2 and 7ovr:team-3 (MIT, ideas only), composed with Emblem and Face.',
    files: [`${dir}/team-card.tsx`, `${dir}/profile.css`],
  },
]
