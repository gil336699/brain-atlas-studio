# Brain Atlas Studio

Brain Atlas Studio is a browser app that shows human and mouse brain cells side by side, drawn like a plate in an atlas: every cell a dot of stipple, the canonical D1 and D2 spiny neurons of the striatum marked in red, and region lines and labels from the published outlines and the Allen mouse brain atlas. It is made for medical illustrators first, and for students and scientists. The data comes live from the Allen Brain Cell Atlas: the app reads only the rows of the section you look at, and every view and every export names each dataset with its license and credit. Export an A3 drawing sheet as a real-size SVG for Illustrator, with one named layer per element, or as a 150 dpi PNG.

**Use it online:** https://gil336699.github.io/brain-atlas-studio/

The app stores no cell data. A small index file (35 KB) tells it which bytes of the atlas's tables hold each section, and the browser keeps what it downloads, so a section you have seen opens again in a tenth of a second.

## Run

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173/. The app needs an internet connection: it reads the cells from the Allen Brain Cell Atlas.

## Publish

Every push to `main` is built and published to GitHub Pages by `.github/workflows/pages.yml`. To host it anywhere else, run `npm run build` and serve the `dist` folder; asset paths are relative, so any folder or domain works.

## Layout

- **Top bar.** The view (side by side, one scale, confidence), the mouse section slider with its previous and next buttons, the human plane, and Export, Credits and **?** for help.
- **Stage.** Two white panes on one sheet: human on the left, mouse on the right. Each pane has a heading (what the section is, where it sits, how many cells), a license badge for its data, labels with leader lines, and a graphic scale bar. The key sits at the bottom right.
- **Title block.** Along the bottom, as on a drawing set: the drawing number and name, the scale, and every dataset with its license badge and credit.

On a window under about 640 px wide the panes stack, human above mouse, and the key gets its own row. Below 520 px per pane the labels are left off, so the drawing keeps its size.

## Help in the app

Every control describes itself, with its shortcut, when you hover over it or Tab to it. A three-step quick start greets first visits, and **?** lists every shortcut and explains how to read the drawing: the stipple, the canonical groups, the mouse position and the scores. **Credits** lists each dataset with its license, release, credit, citation and source page, says what the data is, and can clear the downloaded sections from the browser.

## Workflow

1. **Pick a view.** Side by side fits each section to its pane. One scale draws both at the same scale, so you see that the human striatum is many times larger. Confidence shades every cell by how well its cell type is supported.
2. **Move through the mouse brain.** Drag the slider, or press ← and →, from the front of the brain to the back. The heading gives the section's atlas position (CCF AP) and an approximate bregma position.
3. **Pick a human plane.** Each plane is one level within a 4 mm slab of one donor's right hemisphere. The list shows each plane's cells and download size.
4. **Export a sheet.** Press **E**, pick SVG or PNG, and download. The sheet carries the view, the key, the scale bars at a standard magnification, and a title block with every license and credit.

### Working with Illustrator

The SVG is an A3 landscape sheet at real millimetres. Each element is a named group: `human-cells-d1`, `human-cells-d2`, one group per other cell group, `human-region-lines`, `human-labels`, `human-scale-bar`, the same for the mouse, `key` and `title-block`. Line weights follow the ISO 128 pen ladder (0.13, 0.18, 0.25, 0.35, 0.5 and 0.7 mm). Text is live, set in Helvetica.

## Feature reference

### Views

| View | Drawing number | What it shows |
| --- | --- | --- |
| Side by side | V-01 | Each section fitted to its pane, canonical D1 spiny neurons as red dots and D2 as red rings, all other cells as small grey stipple |
| One scale | V-02 | Both sections at the same scale |
| Confidence | V-04 | Every cell shaded by its cell-type score in four grey steps, darker for higher scores; cells scoring below 0.70 get a red dot |

### Data

| Pane | Dataset | License |
| --- | --- | --- |
| Human cells and outlines | HMBA basal ganglia MERSCOPE (BICAN), releases 2026-11-01 and 2025-06-30 | CC BY-NC 4.0 |
| Human cell-type names | Basal ganglia cross-species taxonomy, 2026-10-31 | CC BY-NC 4.0 |
| Mouse cells | Zhuang-ABCA-1 whole mouse brain MERFISH, 2024-11-15 | CC BY 4.0 |
| Mouse cell regions | Zhuang-ABCA-1 registration to the Allen CCF, 2023-08-30 | CC BY 4.0 |
| Mouse cell-type names | Whole mouse brain taxonomy, 2023-12-15 | CC BY-NC 4.0 |
| Mouse region names | Allen Mouse Brain Common Coordinate Framework, 2023-06-30 | Allen Institute terms of use (non-commercial, with citation) |

Each license was checked against the dataset's own page in the Allen Brain Cell Atlas documentation. The two non-commercial licenses carry a "!" mark on their badges.

### Cell groups

| Group | Mouse (whole mouse brain taxonomy) | Human (basal ganglia taxonomy) |
| --- | --- | --- |
| Canonical D1 spiny neurons | Subclass 061 STR D1 Gaba | Subclass STR D1 SPN |
| Canonical D2 spiny neurons | Subclass 062 STR D2 Gaba | Subclass STR D2 SPN |
| Other neurons | Every other neuron, including eccentric spiny neurons (063 STR D1 Sema5a Gaba) | Every other neuron, including STR Eccentric SPN |
| Dopamine neurons | Clusters whose neurotransmitter is dopamine | Class M Dopa (midbrain) |
| Astrocytes, oligodendrocytes and OPCs, vessels and immune cells | By class | By class |

## Controls

| Control | What it does |
| --- | --- |
| Side by side, One scale, Confidence | Switch the view |
| Mouse section slider, ‹ and › | Move front to back through 147 mouse sections; the section loads when you let go, or after a short pause |
| Human plane | Pick one of 19 human planes; each shows its cells and download size |
| Export | Open the export dialog: SVG (vector) or PNG (150 dpi) |
| Credits | Datasets, licenses, credits, citations and sources; clear the downloaded data |
| License badges | Each opens the credits |

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| 1, 2, 3 | Side by side, one scale, confidence |
| ← → | Previous or next mouse section |
| E | Export sheet |
| C | Data and credits |
| ? | Help |
| Esc | Close a dialog |

## How it works

`scripts/build-index.mjs` streams the atlas's large cell tables once and records, for each mouse section and human plane, the byte range of its rows, plus each file's size and ETag. That index ships with the app. When you open a section, a Web Worker fetches just those ranges with HTTP range requests, checks the ETag (if the source file has changed, the app says so rather than read the wrong rows), parses the CSV rows straight from bytes into typed arrays, and caches the bytes in IndexedDB.

Mouse region lines are traced from the cells themselves: each cell's atlas region is splatted onto a 25 µm grid, the gaps between cells are filled, speckle is smoothed, and the boundaries between regions are traced and simplified. Human outlines are the published region outlines. Labels sit at the point deepest inside each region, so a curved region such as the tail of the caudoputamen is labelled on itself. When a view has more cells than room, every group is thinned by the same share, so relative density stays true.

The limits of this approach, honestly: the mouse region lines are as good as the registration of each cell to the atlas, so they are approximate boundaries, not the atlas's own drawn lines. The two species' confidence scores come from different methods and cannot be compared, and the mouse release already left out cells scoring under 0.80.

## Known limits

| | Measured |
| --- | --- |
| First load, both default sections | 33 MB, 8 to 15 s on a home connection |
| Next mouse section | 5.7 MB, about 1.4 s |
| A section seen before | No download, about 0.1 s |
| Human planes | 10 to 222 MB each; CX.21.Plane.05 (11 MB) 3.7 s, CX.20.Plane.01 (46 MB) 7.8 s on first load |
| SVG export | 1.4 to 3.1 MB, under 0.2 s |
| PNG export (150 dpi) | 1.2 to 1.5 MB, about 1.1 s |

- One donor and one animal. The human planes are the right hemisphere of one donor; the mouse sections are one animal (Zhuang-ABCA-1).
- 18 mouse sections at the front and back (001–009 and 142–150) have no atlas registration, so they show the tissue outline only, with no regions or position.
- No zoom or pan yet; labels are left off on narrow panes.
- Two labels' leader lines can run close to each other or past another label's anchor. Line quality is being polished.
- Not yet checked: Safari and Firefox, real touch devices, a screen reader in person, and opening the SVG in Illustrator.

## Development

```bash
npm run dev       # development server
npm run lint      # ESLint, zero warnings allowed
npm test          # Vitest unit tests
npm run build     # type-check and build to dist/
npm run index     # rebuild public/data-index.json from the atlas (about 7 minutes)
```

| Folder | What is in it |
| --- | --- |
| `src/data/` | The data index, range reads and cache (`net.ts`), the CSV reader, the mouse and human loaders, licenses, cell groups, titles and the GeoJSON reader |
| `src/geom/` | Grids from cells, region tracing, label anchors |
| `src/draw/` | Drawing tokens, the section drawing, the key and the stage layout |
| `src/export/` | The A3 sheet as SVG and PNG |
| `src/worker/` | The data worker and its messages |
| `src/components/` | The stage, dialogs, badges and tooltips |
| `src/lib/` | Small helpers |
| `scripts/` | The index builder and `check-live.sh` |
| `public/` | The data index |
| `test-fixtures/` | Small real rows from each table |

## License

The code is under the MIT License; see [LICENSE](LICENSE). The data is not part of this repository: it is read from the Allen Brain Cell Atlas under each dataset's own license, listed above and in the app.
