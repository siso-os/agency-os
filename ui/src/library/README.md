# SISO UI library

Screens use the public components from `@siso-blocks/ui`. The dashboard exports
`Leaderboard` and `ProgressRing` from our own implementations in `platform/`.
Pass rows in rank order and supply `onOpen` for interactive rows. A table column can
render `<ProgressRing value={row.percent} label={row.name} />`. Use `null` for an
unknown percentage and `loading` on either component while waiting for data.

The other folders came from the SISO component library. Each source header records
the original revision and path. Maintain these files here under the kit's strict
type check. Their styles use the kit's `--sys` roles and `@layer kit`.

| Folder | Source | Components |
|---|---|---|
| `charts/` | SISO charts | Recharts and Arc charts, heatmaps, gauges and trend cards |
| `blocks/` | SISO blocks | Metric card, animated counter and progress bar |
| `widgets/` | SISO widgets | Board layout, sizing, moving and hiding widgets |
| `platform/` | Written here by SISO on 2026-12-30 | Standings and CompletionMark replace the two vendored parts |
