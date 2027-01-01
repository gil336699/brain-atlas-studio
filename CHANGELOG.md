# Changelog

## 1.2.0 2027-01-01

**A new experiment: X-02, draw it before you see it.** At the end of the drawing picker. Draw round the striatum from memory on a blank section, and the atlas draws its own line in answer, from where you started. Then the tissue appears, with how much of the striatum your line takes in. Draw again to compare, and export both lines as an A3 sheet. The 21 drawings are as before.

Fixed:
- The welcome and Help opened scrolled to their last line. They now open at the Quick start, and every dialog's buttons stay in sight.
- On phones, Credits cut off every dataset's credit and citation. They now stand under the dataset's name.
- On phones, the taxonomy schedule (V-14) cut off the shares, and on small ones the counts too. Both are now on the sheet.
- After you moved a slider or turned a 3D drawing, the keys E, C, ?, 1 to 3, [ and ] did nothing. They work again.
- In V-05 and V-07, the orientation mark's "Front" and "Midline" printed over each other in a level view, and "Up: toward you" was cut off from above on some windows, on screen and on the sheet.
- The sheet of X-01 did not say which section it shows. It does now.
- After a tap on a phone, a keyboard hint stayed on the screen. Hints now come only with a mouse over a control or with the Tab key.

## 1.1.0 2026-12-29

**New: find the striatum by ear (an experiment)**

- Open X-01, the last entry in the drawing picker. The tissue of a mouse section is hidden. Hold a button to lower a needle, and every cell it passes makes a sound; stop when you hear many D1 and D2 notes. The tissue then appears with a track log at the same scale, which you can export as a sheet. "Show marks" lets you do it without sound. The sounds stand for cell types and are not recordings.

**Fixed**

- Four species (V-21) and the gene lens (V-22) are large enough to see on a phone. Before, the sections could shrink to specks beside a scale bar of "10 µm".
- Notes, keys and scale bars no longer run over each other or over the edge in V-03, V-05, V-06, V-07, V-09, V-10, V-12, V-13 and V-15, from phones to desktops. Names sit in the middle of their boxes (V-11, V-12) and rows (V-15).
- On exported sheets of V-03, V-21 and others, the "Scale 10 : 1" line no longer prints over a note.
- Back closes an open dialog and keeps the drawing. Before, it changed the drawing behind the dialog.
- On a touch screen, a swipe up or down on V-03, V-05 and V-07 scrolls the page. Drag sideways to turn the model.
- Buttons, menus and sliders are at least 44 px tall on touch screens, and no drawing is wider than a 320 px screen.
- The app no longer goes blank when its window shrinks to nothing while a 3D drawing opens.
- Sections without striatum say so in the taxonomy schedule, and the cell mix no longer gives them a share of 0.0 %. The scale ladder and key plan no longer describe a section line that is not there.
- When the connection is lost, the app says so in plain words and asks you to try again.

## 1.0.2 2026-12-27

- **Every credit is whole on the sheet.** The longest data credits ran out of the title block and off the paper on the Parkinson's lens (V-12) and the Alzheimer's lens (V-18), in the SVG and the PNG, so part of the credit their licenses ask for was missing in print. A credit too long for one readable line now takes two, and the rows after it move down. V-12's method line ran over in the PNG too, and is whole now.
- The long credits on V-19 and V-20 fitted, but in the smallest type. They take two lines as well now, in larger type. The other sheets are the same as before.
- Checked on all 20 sheets in Chrome, and with the four changed ones in WebKit, the engine Safari uses, and in Illustrator. There are 176 tests, 40 of them new.

## 1.0.1 2026-12-27

- **PNG sheets open at their real size.** The file now says it has 150 pixels to the inch, so the A3 sheet opens at 420 × 297 mm in Illustrator and other programs. Before, the file gave no size, and Illustrator opened the sheet about twice too big, at 875 × 619 mm. This goes for every drawing. The picture itself is the same, pixel for pixel, and SVG sheets were already the right size.
- Checked with sheets exported from Chrome and from WebKit, the engine Safari uses. There are 136 tests, 6 of them new.

## 1.0.0 2026-11-20

The whole drawing set as planned: 21 drawings from whole brain to single neurons, across four species, through disease, ageing and development. This release adds the disease lens, four species, the brain over a lifetime and a gene lens, and polishes the line art.

- Parkinson's lens (V-12): the basal ganglia loop as the classic model predicts it when the nigra's dopamine cells are lost, beside real substantia nigra samples from the ASAP collection, each sample's dopamine neurons as a share of its neurons, by diagnosis. The samples hold few dopamine neurons, so the groups overlap, and the drawing says so and names the study that shows the loss clearly.
- Alzheimer's lens (V-18): six cell types in the head of the caudate, one dot per donor of SEA-AD's 41, against the disease pseudo-progression score. Shares are within neurons or within the other cells, because the nuclei were sorted to about 70 % neurons.
- Matching cell types across species (V-15): the 61 groups of the basal ganglia cross-species taxonomy as a schedule, with each group's share of the cells sampled in human, macaque and marmoset, read live.
- Four species at one scale (V-21): each primate's plane with the most striatum (human, macaque, marmoset) beside the mouse section on show, drawn to one scale like four buildings' plans. The striatum is at least 23 mm across in the human plane, 13 in macaque and 5.6 in marmoset (each plane is a block whose edges cut it), and 2.4 mm in one mouse hemisphere.
- Gene lens (V-22): where the dopamine receptor genes DRD1 and DRD2 are switched on in one macaque plane, side by side at one scale, counting cells with about five or more transcripts.
- Macaque and marmoset planes are now in the data index (28 and 46 planes), read live like the human ones, with their example-gene rows.
- The striatum in old age (V-19): six cell types of the mouse striatum at about 2 and about 18 months, ventral and dorsal samples apart. Immature neurons, born in the lining of the lateral ventricle beside the striatum on their way to the olfactory bulb, are about a third as common in old mice.
- The cortex from embryo to adult (V-20): the developing mouse cortex's cell classes as one stacked bar per mouse, from embryonic day 11.5 to adult, with birth marked and each dissection bracketed (whole brain, then cerebrum and brainstem, then visual cortex).
- These drawings count cells in tables too large for a browser. Scripts count them once into two small files (about 60 KB in all, counts only, no cells) that ship with the app and record every source file. Everything else is still read live.
- Five new datasets in the credits, each license checked on its own page: ASAP (CC BY 4.0), the whole human brain taxonomy, SEA-AD caudate, the aging mouse and the developing mouse visual cortex (all CC BY-NC 4.0).
- The learning path adds five steps for the new drawings.
- Line art is cleaner: contours of small parts are smoothed, stray hooks at line ends are trimmed, and a line no longer breaks where the depth test flickers along a silhouette.
- On phones the circuit diagrams list their path labels under the drawing instead of crowding the boxes.
- Checked by an independent code review before release (8 findings, all fixed): the gene lens survives an index rebuild; switching drawings no longer restarts a download or leaves an old error on screen; text no longer runs off phones, and drawings no longer stretch on tablets; the four-species sheet exports only when all four sections are in; the build scripts refuse a resume that starts in the wrong place; and the sampled permutation test uses a sound random generator. The tests now catch 12 of 12 deliberate breaks of these fixes.
- Checked by a neuroscience fact-check before release: immune cells are no longer counted among the nigra's neurons; the Parkinson's verdict now follows a permutation test and gives the real reason the groups overlap (how much of the dopamine-rich compact part each dissection took in); the comparison group is called "No PD diagnosis" and the drawing says how many of those donors carry Lewy pathology; V-15 says that a dash means no cells were sampled, not that a species lacks the type.

## 0.2.0 2026-11-20

The basal ganglia in 3D, at the scale of single neurons, and as diagrams.

- Four new drawings, built in your browser from the Allen mouse brain atlas: a key plan with section marks (V-03; drag along the brain to pick a section), an exploded axonometric with numbered parts and each part's volume (V-05), a plan and elevations in third-angle projection with the hidden striatum dashed (V-06), and a see-through view (V-07).
- Two styles for the 3D drawings: shaded, in pastel local colour with soft shade only where one part sits in front of another, or line art, with hidden lines removed, like a pen plotter.
- Drag V-05 and V-07 to turn them; Reset view returns to the starting angle.
- A drawing picker lists every drawing by set, and [ and ] step through them. The address holds the drawing (#V-05), so a link opens it.
- 3D drawings export as A3 sheets, SVG with vector lines on named layers or PNG, at a standard magnification, with the title block.
- The first 3D drawing downloads about 14 MB of the atlas once (7 to 8 s); after that they open in under a second.
- Neurons at one scale (V-08): a human and a mouse upper-layer pyramidal neuron from the Allen Cell Types Database, set upright on one ground line, with dimension lines.
- Detail callout (V-09): the same 0.3 mm window in the human and mouse striatum, with cells drawn as 10 µm discs.
- Scale ladder (V-10): from the whole mouse brain to one neuron in four framed steps, each labelled with its magnification.
- The basal ganglia loop (V-11): the direct, indirect and hyperdirect paths as the classic rate model draws them.
- Cell mix by species (V-13): the striatum's cell types in human and mouse as unit charts, each square 1 %, readable in grey.
- Taxonomy schedule (V-14): every cell type in the striatum with its group, count and share, as tables.
- Learning path (V-17): a guided route through the drawings, with a question at each step.
- Every exported title block now cites each dataset's paper with its DOI, as the Allen citation policy asks. Long credits shrink a little to stay inside the block.
- Checked by a neuroscience fact-check and a code review before release (22 findings, all fixed):
  - The circuit credits the hyperdirect path to Nambu, Tokuno and Takada (2002), and in Parkinson's mode says the classic model makes no prediction for it.
  - The cell mix says that eccentric spiny neurons (about 2 % of striatal cells) are counted with other neurons, and that the two species' shares compare in direction, not exact percentages. A section with no striatum now says so instead of "Neurons 0 %".
  - The scale ladder's frame 4 is "A cortical neuron, for scale", with its specimen and size, and each arrow's magnification belongs to its own two frames even when a frame is empty.
  - The V-09 export draws the detail frame at the sheet's magnification (it was about 35 % too large), and exports name the section, plane and specimens they show.
  - The two neurons load on their own, so one that fails no longer blocks the other; "Try again" retries what failed; the taxonomy schedule shows load errors.
  - Each drawing has a full text alternative for screen readers, text stays readable on phones, and SVG exports give every layer its own name.

## 0.1.0 2026-11-20

The first release.

- Human and mouse brain cells side by side, drawn as an atlas plate: stipple cells, canonical D1 spiny neurons as red dots and D2 as red rings, region lines and labels.
- Three views: side by side (V-01), both at one scale (V-02) and cell-type confidence (V-04).
- Live data from the Allen Brain Cell Atlas: only the rows of the section you view are downloaded, and kept in the browser so a section opens again at once.
- 147 mouse sections from front to back, with each section's atlas position and an approximate bregma position; 19 human planes through the basal ganglia.
- Every dataset's license and credit on screen and on every export, checked against each dataset's own page.
- Export an A3 drawing sheet as a real-size SVG with named layers, or a 150 dpi PNG, with a key, scale bars at standard magnifications and a title block.
- Works on desktop, tablet and phone, in light and dark, by mouse, touch and keyboard.
