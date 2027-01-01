# Brain Atlas Studio

Brain Atlas Studio is a browser app that documents the brain the way an architect documents a building: as a set of drawings. Its sections show human and mouse brain cells side by side, drawn like a plate in an atlas: every cell a dot of stipple, the canonical D1 and D2 spiny neurons of the striatum marked in red, and region lines and labels. Its 3D drawings show the mouse basal ganglia as an exploded axonometric, a plan with elevations, a see-through view and a key plan, built in your browser from the Allen mouse brain atlas and drawn as technical line drawings with pastel local colour. Its 21 drawings run from the whole brain to single neurons, compare human, macaque, marmoset and mouse at one scale, and follow the striatum through Parkinson's, Alzheimer's, old age and development, with a gene lens for the dopamine receptors. Two experiments hide the tissue: find the striatum by ear, or draw it from memory and let the atlas answer. It is made for medical illustrators first, and for students and scientists. The data comes live from the Allen Brain Cell Atlas, and every drawing and every export names each dataset with its license and credit. Export an A3 drawing sheet as a real-size SVG for Illustrator, with one named layer per element, or as a 150 dpi PNG.

**Use it online:** https://gil336699.github.io/brain-atlas-studio/

The app stores no cell data. A small index file (about 60 KB) tells it which bytes of the atlas's tables hold each section, and the browser keeps what it downloads, so a section you have seen opens again in a tenth of a second.

## Run

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173/. The app needs an internet connection: it reads the cells from the Allen Brain Cell Atlas.

## Publish

Every push to `main` is checked (lint and tests), built and published to GitHub Pages by `.github/workflows/pages.yml`. If a check fails, the live site stays as it was. To host it anywhere else, run `npm run build` and serve the `dist` folder; asset paths are relative, so any folder or domain works.

## Layout

- **Top bar.** The drawing picker (the set's sheet index, by group), the controls of the current drawing (the mouse section slider, the human plane, or for 3D drawings the style, the take-apart slider and Reset view), and Export, Credits and **?** for help.
- **Stage.** The drawing on white paper. Sections show two panes, human on the left and mouse on the right, each with a heading, a license badge, labels with leader lines and a graphic scale bar. 3D drawings fill the stage, with labels or numbered keynotes and a key.
- **Title block.** Along the bottom, as on a drawing set: the drawing number and name, the scale, and every dataset with its license badge and credit.

On a window under about 640 px wide the panes stack, human above mouse, and the key gets its own row. Below 520 px per pane the labels are left off, so the drawing keeps its size.

## Help in the app

The browser's Back closes an open dialog. Every control describes itself, with its shortcut, when you hover over it or Tab to it. A three-step quick start greets first visits, and **?** lists every shortcut and explains how to read the drawing: the stipple, the canonical groups, the mouse position and the scores. **Credits** lists each dataset with its license, release, credit, citation and source page, says what the data is, and can clear the downloaded sections from the browser.

## Workflow

1. **Pick a drawing** with the picker, or step through the set with **[** and **]**. Side by side (V-01) fits each section to its pane. One scale (V-02) draws both at the same scale, so you see that the human striatum is many times larger. Confidence (V-04) shades every cell by its cell-type score.
2. **Move through the mouse brain.** Drag the slider, or press ← and →, from the front of the brain to the back. The heading gives the section's atlas position (CCF AP) and an approximate bregma position.
3. **Pick a human plane.** Each plane is one level within a 4 mm slab of one donor's right hemisphere. The list shows each plane's cells and download size.
4. **See it in 3D.** The key plan (V-03) marks where the mouse section sits in the brain; drag along the brain to pick another section. The exploded axonometric (V-05) takes the basal ganglia apart, numbered, with each part's volume measured from the model; slide **Take apart** to put them back. The plan and elevations (V-06) show the brain and striatum in third-angle projection, with the striatum's hidden lines dashed. The see-through view (V-07) shows every part inside the brain. Drag V-05 and V-07 to turn them, and switch between **Shaded** and **Line art**.
5. **Export a sheet.** Press **E**, pick SVG or PNG, and download. The sheet carries the drawing, its key, scale bars at a standard magnification, and a title block with every license and credit.

### Experiment: find the striatum by ear

Open **X-01** in the drawing picker, under Experiments at the end. The **[** and **]** keys leave the experiments out. In deep brain stimulation surgery, many teams listen to an electrode to help find their target; this borrows the idea, with made-up sounds.

1. **Hear the four sounds.** A low note for canonical D1 spiny neurons, a higher one for D2, a knock for any other neuron and a faint tick for any other cell. On a phone, this tap also turns the sound on.
2. **Hold to lower the needle** (or hold Space with the button focused; one tap is 0.1 mm). Every cell within 20 µm of the path sounds as the tip passes it.
3. **Stop when you hear many D1 and D2 notes.** The tissue appears, with a track log beside it at the same scale: each cell passed, where the path runs through the striatum, and where you stopped. Export saves it as an A3 sheet.

Without sound, turn on **Show marks**. Drag across the section, or use the slider, to enter somewhere else. Escape or Back leaves. The sounds stand for cell types and are not recordings: in life the striatum is a rather quiet place for an electrode.

### Experiment: draw it before you see it

Open **X-02**, the last entry in the drawing picker. Every other drawing here is drawn for you. In this one you draw first.

1. **Draw round the striatum from memory,** in one line, on a blank mouse section. A finger, a pen or the mouse all work. Or tap corner by corner and come back to the ring. By keyboard, the arrow keys move the pencil (Shift for small steps), Space sets a corner, Enter closes the line and Backspace takes one corner back.
2. **The atlas draws its own line** in red, from where you started and the way you went. Then the cells appear, with what your line takes in: its share of the striatum's cells, how far off its middle and size are, and which regions it leaves out or adds.
3. **Draw again** to try once more. Your last line stays, dashed, to compare with. Export saves both lines over the cells as an A3 sheet.

Here the striatum means the caudoputamen and nucleus accumbens; the Allen atlas's own striatum group is wider. The atlas's line is traced from this one section's cells, after they were matched to the atlas, so it is approximate: a line that differs a little is not wrong. Nothing you draw leaves your browser, and a new section or a reload clears it. Escape or Back leaves.

### Working with Illustrator

The SVG is an A3 landscape sheet at real millimetres. Each element is a named group: `human-cells-d1`, `human-cells-d2`, one group per other cell group, `human-region-lines`, `human-labels`, `human-scale-bar`, the same for the mouse, `key` and `title-block`. Line weights follow the ISO 128 pen ladder (0.13, 0.18, 0.25, 0.35, 0.5 and 0.7 mm). Text is live, set in Helvetica.

## Feature reference

### Views

| View | Drawing number | What it shows |
| --- | --- | --- |
| Side by side | V-01 | Each section fitted to its pane, canonical D1 spiny neurons as red dots and D2 as red rings, all other cells as small grey stipple |
| One scale | V-02 | Both sections at the same scale |
| Confidence | V-04 | Every cell shaded by its cell-type score in four grey steps, darker for higher scores; cells scoring below 0.70 get a red dot |
| Key plan with section marks | V-03 | Side elevation of the mouse brain from the left with the current section marked A, and the section beside it |
| Exploded axonometric | V-05 | Caudoputamen and accumbens, external and internal pallidum, subthalamic nucleus and both parts of the nigra, taken apart along one direction, numbered, with a key giving each part's volume |
| Plan, elevations and hidden parts | V-06 | Plan from above over a side elevation from the left, with an end elevation from the nose, at one scale; the striatum hidden inside is dashed |
| See-through view | V-07 | The basal ganglia and thalamus inside a see-through brain, from the midline side |
| Neurons at one scale | V-08 | A human and a mouse upper-layer pyramidal neuron, upright on one ground line, with their heights |
| Detail callout | V-09 | The same 0.3 × 0.3 mm window in the human and mouse striatum, cells as 10 µm discs |
| Scale ladder | V-10 | Whole brain, section, neighbourhood and one neuron, each step labelled with its magnification |
| Circuit diagram | V-11 | The basal ganglia loop as the classic rate model draws it |
| Cell mix by species | V-13 | Unit charts of the striatum's cell types, each square 1 % |
| Taxonomy schedule | V-14 | Every cell type in the striatum, with counts and shares |
| Parkinson's lens | V-12 | The loop as the classic model predicts it in Parkinson's, beside real substantia nigra samples: each sample's dopamine neurons as a share of its neurons, by diagnosis |
| Alzheimer's lens | V-18 | Six cell types in the head of the caudate, one dot per donor, against SEA-AD's disease pseudo-progression score |
| The striatum in old age | V-19 | Six cell types of the mouse striatum at about 2 and about 18 months, each within its own group (neurons, or the other cells) |
| The cortex from embryo to adult | V-20 | The developing mouse cortex's cell classes as stacked bars, one per mouse from embryonic day 11.5 to postnatal day 68, with birth marked and each dissection bracketed |
| Four species at one scale | V-21 | Each primate's plane with the most striatum and the mouse section on show, side by side at one scale |
| Gene lens | V-22 | Where DRD1 and DRD2 are switched on (about five or more transcripts) in one macaque plane through the striatum, side by side at one scale |
| Matching cell types across species | V-15 | The 61 groups of the basal ganglia cross-species taxonomy as a schedule, with each group's share of the cells sampled in human, macaque and marmoset |
| Learning path | V-17 | A guided route through the drawings |
| Draw it before you see it (an experiment) | X-02 | A blank mouse section to draw the striatum on from memory; the atlas's line and the cells come in answer |
| Find the striatum by ear (an experiment) | X-01 | One mouse section with its tissue hidden: lower a needle, listen to the cells it passes, and get a track log at the section's scale |

### Data

| Pane | Dataset | License |
| --- | --- | --- |
| Human cells and outlines | HMBA basal ganglia MERSCOPE (BICAN), releases 2026-11-01 and 2025-06-30 | CC BY-NC 4.0 |
| Human cell-type names | Basal ganglia cross-species taxonomy, 2026-10-31 | CC BY-NC 4.0 |
| Mouse cells | Zhuang-ABCA-1 whole mouse brain MERFISH, 2024-11-15 | CC BY 4.0 |
| Mouse cell regions | Zhuang-ABCA-1 registration to the Allen CCF, 2023-08-30 | CC BY 4.0 |
| Mouse cell-type names | Whole mouse brain taxonomy, 2023-12-15 | CC BY-NC 4.0 |
| Mouse region names | Allen Mouse Brain Common Coordinate Framework, 2023-06-30 | Allen Institute terms of use (non-commercial, with citation) |
| Mouse atlas shapes (3D) | Allen CCF annotation volume, 10 µm, 2023-06-30 | Allen Institute terms of use (non-commercial, with citation) |
| Neuron shapes | Allen Cell Types Database, read live from its API | Allen Institute terms of use (non-commercial, with citation) |
| Parkinson's samples | ASAP human postmortem brain sequencing collection (ASAP CRN Cloud v2.0.0), 2025-03-31 | CC BY 4.0 |
| Cell-type names for the Parkinson's samples | Whole human brain taxonomy (Siletti et al. 2023), 2024-03-30 | CC BY-NC 4.0 |
| Alzheimer's donors | SEA-AD caudate nucleus, 2026-08-01 (cells) and 2026-07-11 (types) | CC BY-NC 4.0 |
| Aging mouse cells | Zeng aging mouse 10Xv3 (Jin et al. 2025), 2025-01-31, with its mapping to the whole mouse brain taxonomy, 2024-11-30 | CC BY-NC 4.0 |
| Developing mouse cells | Developing mouse visual cortex 10X, 2026-01-31, and its taxonomy, 2026-03-31 | CC BY-NC 4.0 |
| Macaque cells, outlines and genes | HMBA basal ganglia MERSCOPE macaque, 2026-11-01 (cells and genes) and 2025-06-30 (outlines) | CC BY-NC 4.0 |
| Marmoset cells, outlines and genes | HMBA basal ganglia Xenium marmoset, 2026-11-01 (cells and genes) and 2025-06-30 (outlines) | CC BY-NC 4.0 |

The Parkinson's and Alzheimer's drawings count cells in tables too large for a browser (the ASAP mapping file is 1.1 GB). `npm run disease` reads them once and writes `public/disease-summary.json`, about 40 KB of counts per sample or donor, with no cells, and the size and ETag of every source file it read. `npm run time` does the same for the aging and development drawings, into `public/time-summary.json` (about 20 KB). These two count files are the only data the app ships; everything else is read live.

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
| Drawing picker | Pick any drawing; the list is grouped like a sheet index |
| Mouse section slider, ‹ and › | Move front to back through 147 mouse sections; the section loads when you let go, or after a short pause |
| Human plane | Pick one of 19 human planes; each shows its cells and download size |
| Export | Open the export dialog: SVG (vector) or PNG (150 dpi); both open at real A3 size in other programs |
| Credits | Datasets, licenses, credits, citations and sources; clear the downloaded data |
| Shaded, Line art (V-05, V-07) | Pastel local colour with soft shade, or lines only with hidden lines removed |
| Take apart (V-05) | Slide to take the parts apart or put them back |
| Drag (V-05, V-07) | Turn the model; Reset view returns to the starting angle. On a touch screen, drag sideways to turn it; a swipe up or down scrolls the page |
| Drag along the brain (V-03) | Pick the mouse section at that position |
| License badges | Each opens the credits |
| Hold to lower, Stop, Entry point, Show marks (X-01) | Lower the needle, stop and see the tissue, choose where to enter, and draw a mark for every cell passed |
| Draw, Close the line, Take back, Draw again (X-02) | Draw round the striatum, join the ends and see the atlas's line, remove the last stroke or corner, and start a new line |

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| [ ] | Previous or next drawing |
| 1, 2, 3 | Side by side, one scale, confidence |
| ← → | Previous or next mouse section |
| E | Export sheet |
| C | Data and credits |
| ? | Help |
| Esc | Close a dialog, or leave the experiment |

## How it works

`scripts/build-index.mjs` streams the atlas's large cell tables once and records, for each mouse section and human plane, the byte range of its rows, plus each file's size and ETag. That index ships with the app. When you open a section, a Web Worker fetches just those ranges with HTTP range requests, checks the ETag (if the source file has changed, the app says so rather than read the wrong rows), parses the CSV rows straight from bytes into typed arrays, and caches the bytes in IndexedDB.

The 3D drawings start from the Allen mouse atlas's annotation volume, a 27.5 MB gzip file of 1.2 billion labelled voxels at 10 µm. The worker streams it, unpacks it on the fly, keeps every 4th voxel of one hemisphere (the first half of the file, so it stops reading there), and builds each structure's surface with surface nets on a field that keeps each structure's true volume, then smooths it without shrinking it (Taubin). The drawings use an orthographic camera and a software depth buffer: hidden-line removal as on a technical drawing, soft shade after David Goodsell's Illustrate (shade only where one part sits in front of another), and line art after Michael Fogleman's ln (lines are chopped finely and kept only where nothing hides them). The surfaces are kept in the browser.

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
| First 3D drawing | About 14 MB of the atlas volume, 7 to 8 s, once |
| 3D drawings after that | Under 1 s; line art about 0.7 s |
| 3D sheet export | SVG 0.2 to 1 MB, PNG 0.3 to 0.7 MB |

- One donor and one animal. The human planes are the right hemisphere of one donor; the mouse sections are one animal (Zhuang-ABCA-1).
- 18 mouse sections at the front and back (001–009 and 142–150) have no atlas registration, so they show the tissue outline only, with no regions or position.
- No zoom or pan in the sections yet; labels are left off on narrow panes.
- The neurons in V-08 and V-10 are cortical pyramidal cells: the Allen Cell Types Database has no reconstructed striatal neurons. V-10 says so.
- The 3D drawings are mouse only: the human 3D atlas is hosted without the browser access (CORS) the app needs. They show one hemisphere, sampled every 40 µm.
- Two labels' leader lines can run close to each other or past another label's anchor. Line quality is being polished.
- Long dataset credits are set a little smaller in the exported title block, and the longest take two lines, so they stay whole and inside it.
- The Parkinson's samples hold few dopamine neurons (1 to 49 each), so the groups overlap; V-12 says so. One team's 16 nigra samples hold almost no neurons and are left out, as are 3 samples with fewer than 100 neurons.
- The Alzheimer's nuclei were sorted to about 70 % neurons, so V-18 shows shares within neurons or within the other cells, never of the whole caudate.
- In the aging data, unsorted samples hold few neurons, most of all in the dorsal striatum, and dorsal samples take in deep cortex, so V-19 takes neuron types from neuron-sorted libraries, keeps ventral and dorsal samples apart, and never draws the share of neurons.
- V-20's bars are in age order, evenly spaced, not to a time scale; the youngest mice are whole brains (then cerebrum and brainstem), so their bars are about half meninges.
- V-21's human plane is about 111 MB, read once and kept in the browser; its first opening takes about 25 s.
- V-22 counts a cell as expressing a gene with about five or more transcripts; single transcripts are mostly assigned from neighbouring cells.
- V-15's three primates were each sampled from their own dissections, so its dots compare which types each has, not exact shares. Mouse is not in that taxonomy.
- X-01's edges of the striatum come from the cells' atlas regions in steps of 0.1 mm, so they are approximate. The 18 sections with no atlas registration have no striatum to find or to draw.
- Checked in Chrome, in Safari's engine and in Safari on a simulated iPhone. Not yet checked: Firefox, a real phone or tablet, and a screen reader in person.

## Development

```bash
npm run dev       # development server
npm run lint      # ESLint, zero warnings allowed
npm test          # Vitest unit tests
npm run build     # type-check and build to dist/
npm run index     # rebuild public/data-index.json from the atlas (about 7 minutes)
npm run disease   # rebuild public/disease-summary.json (streams about 1.7 GB, about 5 minutes)
npm run time      # rebuild public/time-summary.json (streams about 200 MB, 1 to 4 minutes)
```

| Folder | What is in it |
| --- | --- |
| `src/data/` | The data index, range reads and cache (`net.ts`), the CSV reader, the mouse and human loaders, licenses, cell groups, titles and the GeoJSON reader |
| `src/geom/` | Grids from cells, region tracing, label anchors, surfaces from the atlas volume |
| `src/draw3d/` | The 3D drawing engine: camera, depth buffer, hidden lines, soft shade, line art |
| `src/views3d/` | The 3D drawings as geometry, painted on screen or written to SVG |
| `src/views/` | The drawing index |
| `src/viewsDetail/` | Neurons, detail callouts and the scale ladder, built as geometry |
| `src/viewsDiagram/` | The circuit, the cell mix and the schedule, built as geometry |
| `src/viewsDisease/` | The Parkinson's and Alzheimer's lenses, built as geometry |
| `src/viewsSpecies/` | Matching cell types across species, built as geometry |
| `src/viewsTime/` | The striatum in old age and the cortex from embryo to adult, built as geometry |
| `src/draw/` | Drawing tokens, the section drawing, the key, the stage layout and small chart helpers |
| `src/probe/` | The experiment X-01: the needle's path, its sounds and its drawing (loaded only when opened) |
| `src/memory/` | The experiment X-02: your line, the atlas's line and how they compare (loaded only when opened) |
| `src/export/` | The A3 sheets as SVG and PNG, for sections and 3D drawings |
| `src/worker/` | The data worker and its messages |
| `src/components/` | The stage, dialogs, badges and tooltips |
| `src/lib/` | Small helpers |
| `scripts/` | The index builder, the disease and time summary builders, their shared reader for the atlas bucket, and `check-live.sh` |
| `public/` | The data index and the two count summaries |
| `test-fixtures/` | Small real rows from each table |

## License

The code is under the MIT License; see [LICENSE](LICENSE). The cell data is not part of this repository: it is read from the Allen Brain Cell Atlas under each dataset's own license, listed above and in the app. The two count files in `public/` (`disease-summary.json` and `time-summary.json`) hold counts derived from those datasets and keep their sources' licenses (CC BY 4.0 for the ASAP counts, CC BY-NC 4.0 for the rest), not the MIT License.
