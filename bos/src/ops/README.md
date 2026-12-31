# Planning work

Open **Tables → Projects → Timeline**. Drag the middle of a bar to move it or either end to resize it. On touch screens hold first. With the keyboard, focus the middle or an end and press Left or Right. Undo restores the previous dates.

Pull the link handle from the earlier work onto the row that waits for it. You can also press the two handles in order, or open the dependent row and choose **Waits for**. Remove a link on that page. Dates are inclusive. A warning offers the smallest move that clears every predecessor, and only moves the selected row when pressed.

For another product, render `PlanTimeline` and `PlanLinks` from `@siso-blocks/bos` with the same `items`, `onDates` and `onLink`. Supply all visible-to-user items, even those outside the current view, and pass ordered `groups` for the view. Use `spanOf` for ISO dates and `dayNumber` for today. Set `locked` per row or `readOnly` for the whole view. Recheck access and cycles at write time.

Interaction reference [Kibo UI Gantt](https://www.kibo-ui.com/components/gantt) (MIT). The implementation shares the SISO calendar hold gesture.

## Scheduling

Press a diamond to open the project's milestones. The number on a diamond tells you how many dates are close together at this scale. Add or edit a checkpoint in the sheet or the row page. Moving the whole bar carries its milestones along. Resizing the bar leaves their dates alone.

Open **Without a date**, then drag a handle onto the calendar or pick a date and press **Plan**. Switch between **Weeks**, **Months** and **Quarters** with the buttons or Ctrl/Command and the scroll wheel. The day under the pointer stays put. **Today** appears when today's line is off screen.

Pass ISO-dated `milestones` and `onMilestones` to the kit. When committing dates use `moveMilestones(points, travel(oldSpan, newSpan))` to keep the dates together in storage and Undo.

## Interaction references

These product guides informed the behaviour. The code is original.

- [Linear milestones](https://linear.app/docs/project-milestones) keep dated checkpoints inside their own project. Its [timeline](https://linear.app/docs/timeline) separates projects from individual issues and offers weekly, monthly and quarterly planning.
- [Notion timelines](https://www.notion.com/help/timelines) keep a project list beside the date plot, support separate date fields, and put Today next to the scale switch.
- [Airtable records](https://support.airtable.com/articles/9479809154-working-with-records-in-the-timeline-view) use milestone diamonds and a record drawer with a Without dates filter. Its [timeline settings](https://support.airtable.com/docs/timeline-view-overview) use inclusive date-only ends and calendar quarters.

The numbered clusters, explicit Plan button and pointer anchoring are implemented here.
