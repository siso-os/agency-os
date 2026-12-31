# Button
When an act cannot be done yet, give its place to the act that makes it possible.
Use `<Button act={save} back={restore}>Save</Button>` for reversible work.
Return true after success, false on failure, or a short reason to show in place.
During work the button says Saving and ignores a second press.
A rejected action shows Offline without a connection, otherwise Try again.
Undo keeps the original reversal callback for eight seconds.
Use `hold="Send this reply?"` with act for irreversible work.
Hold 650 ms or release early to cancel. Keyboard activation asks the question.
Do not also send an Undo toast. Existing toast callers need no changes.
Try both on the showroom Touch page. See ui/test/act.test.tsx.
