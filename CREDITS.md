# Credits

Third-party work keeps its own terms. Keep the notices with the files you distribute.
[Source records](shelf/credits/README.md) describe the file list and how to check it.
When the workspace is included, its additional credits travel in `bos/credits/README.md`.

## Copied, or rewritten from

| What | Whose | Licence | Where the licence is |
|---|---|---|---|
| SwipeRow, pointer projection and reveal adapted from [SwipeAction](https://github.com/ant-design/ant-design-mobile/blob/master/src/components/swipe-action/swipe-action.tsx) | Ant Design Mobile | MIT | `bos/src/forms/LICENSE-swipe.txt` |
| RecordPreview, divider adapted from [SplitBar](https://github.com/ant-design/ant-design/blob/master/components/splitter/SplitBar.tsx) | Ant Design | MIT | `bos/src/forms/LICENSE-split.txt` |
| PictureCompare, adapted from [CompareSlider](https://github.com/mantinedev/mantine/blob/master/packages/%40mantine/core/src/components/CompareSlider/CompareSlider.tsx) | Mantine | MIT | `bos/src/forms/LICENSE-compare.txt` |
| Charts, metric cards and progress in `ui/src/library`, parts of `ui/src` marked `uihub: arc:…` | Arc UI, its free parts | MIT | `shelf/vendor/arc/licences/arc.txt` |
| `shelf/`: charts and parts of 40 open libraries | their makers, one by one in `shelf/catalogue.json` | mostly MIT | `shelf/vendor/<library>/licences/` |
| Chart components in `ui/src/library/charts` | Evil Charts | MIT | `shelf/vendor/evilcharts/licences/evilcharts.txt` |
| Free symbols in `ui-kit/siso.js` (excluding the lion) | Hugeicons 4.5.1 | MIT | `shelf/credits/hugeicons.txt` |

The steps of an agent's run and an assistant's answer in `ui/src` follow the design of Easy UI (MIT).

## External packages and services

| What | For | Licence |
|---|---|---|
| BlockNote (`@blocknote/*`) | writing in pages | MPL-2.0 |
| Excalidraw | drawing on whiteboards | MIT |
| `@glideapps/glide-data-grid` | the grid in Sheets | MIT |
| Univer (`@univerjs/*`) | the formulas in Sheets | Apache-2.0 |
| SheetJS CE (`xlsx`) | reading an Excel file in | Apache-2.0 |
| Buzz (`block/buzz`), the official image | the relay under Chat | Apache-2.0 |
| Valkey 8 (`valkey/valkey:8-alpine`) | beside that relay and Docs (Redis-wire-compatible) | BSD-3-Clause |
| `lucide-react` | icons | ISC |
| `@cantoo/pdf-lib`, `fontkit` | making PDF files | MIT |
| `@jsquash/*` | making pictures small | Apache-2.0 |
| `@zxing/browser` | reading a barcode with the camera | MIT |
| The letters (`@fontsource*`) | Be Vietnam Pro and the display letters | OFL-1.1 |

Every other package a block uses is named in its own `package.json`, with its licence inside the package.
