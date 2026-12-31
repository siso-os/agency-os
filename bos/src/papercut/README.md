# Paper

Paper with a lamp behind it. Three parts from `@siso-blocks/bos/papercut`; nothing is loaded but one small grain tile.

```tsx
<PaperSheet cut="parcel" need={3} have={1}><b>Pack three orders</b><small>1 of 3</small></PaperSheet>
<Lanterns><Lantern n={0} lit shade={<Coffee size={44} />}><b>Coffee for a week</b><small>90 points</small></Lantern></Lanterns>
<PaperGuest id="late" mood="glad" beat={2} hears={typing} />
```

- **PaperSheet** has one hole for each time something has to happen. Light falls through those that are done. Past 24 (12 when `small`) it is one hole the light rises in. `CutMark` is a small one for a list, `CutPick` lets somebody choose the shape.
- **Lantern** burns when it can be had. `shade` is a line drawing; it falls as a shadow on the paper.
- **PaperGuest** turns their face with `mood`: `first`, `heard`, `doubt`, `glad`, `gone`. `beat` goes up with each word of theirs and moves the mouth; `hears` makes them look up while somebody writes.

A new shape: one path in a box of 100 and one paper colour in `cuts.ts`, and its name in both languages in the workspace's `quests/pick.tsx`. A new guest: a tree of pieces with pins in `puppets.ts`; give it the pieces `cp-head`, `cp-brow`, `cp-lid`, `cp-ear` and three mouths, and `puppet.css` moves it.

They stand still where less motion was asked for. See them all under Art in the showroom; in use in Quests and Coach.
