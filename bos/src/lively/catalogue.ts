// origin: siso build. The lively parts' entries in the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

const files = (id: string) => [`bos/src/lively/${id}.tsx`, 'bos/src/lively/lively.css'], seen = 'the shape of a hand-picked part (idea only, written from its picture)'
export const LIVELY_ENTRIES: BankEntry[] = [
  { id: 'orb', name: 'Orb', job: 'ai', summary: 'The helper\'s own presence: a soft ball of the look\'s colours that breathes, listens, thinks and speaks.',
    use_when: ['The button that opens the helper.', 'A voice call with it: give it `level`.'], avoid_when: ['A line of what it is doing: AssistantState.', 'Waiting for a page: a skeleton.'], origin: seen, files: files('orb') },
  { id: 'day-switch', name: 'DaySwitch', job: 'account', summary: 'Light or dark as a small sky: the sun crosses it, the clouds sink, the stars come out.',
    use_when: ['The account menu, the settings page, a sign-in page\'s corner.'], avoid_when: ['Light, dark or like my device: Appearance has all three.'], origin: seen, files: files('day-switch') },
  { id: 'arrival', name: 'Arrival', job: 'operations', summary: 'When something gets there: the time in large, how long that is, and it moving past its stops. Late, it says by how much.',
    use_when: ['A customer\'s order page, the front desk, a visit from a technician.'], avoid_when: ['A driver\'s own list: RouteStops.', 'How far a job is: JobStatus.'], origin: seen, files: files('arrival') },
  { id: 'folder-card', name: 'FolderCard', job: 'documents', summary: 'A folder you can see into: its papers or pictures stand up out of it and rise when pointed at.',
    use_when: ['Papers by customer, by month, by kind: six to thirty folders on a page.'], avoid_when: ['Folders inside folders: TreeView.', 'One list of files: Files.'], origin: seen, files: files('folder-card') },
  { id: 'showcase', name: 'Showcase', job: 'pages', summary: 'People, products or places one at a time, the one in the middle large and its neighbours at its sides.',
    use_when: ['The team on a public page, new products, rooms to rent.'], avoid_when: ['Finding one among many: Directory or a list.'], origin: seen, files: files('showcase') },
  { id: 'stories', name: 'Stories', job: 'together', summary: 'Small things worth a look as a row of round faces; pressed, their pictures play full height one after another.',
    use_when: ['What each shop did today, new stock, a thank-you with a picture.', 'A customer\'s app.'], avoid_when: ['Something that must be read: NewsCard or a notice.'], origin: seen, files: files('stories') },
  { id: 'light-sheet', name: 'LightSheet', job: 'forms', summary: 'Every button, field, checkbox, switch, segment and tab in the light it stands in, on one sheet: up, held, off, wrong, chosen, and a grey button that says what it waits for.',
    use_when: ['Choosing a look or a client\'s colour: one glance judges it by day and at night.', 'Finding the control a form needs.'], avoid_when: ['A real form: take Button, Field, Input and Checkbox themselves.'], origin: 'kit build, drawn by us', files: files('light-sheet') },
]
