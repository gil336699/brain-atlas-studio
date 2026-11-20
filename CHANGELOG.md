# Changelog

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
- Every exported title block now cites each dataset's paper with its DOI, as the Allen citation policy asks.

## 0.1.0 2026-11-20

The first release.

- Human and mouse brain cells side by side, drawn as an atlas plate: stipple cells, canonical D1 spiny neurons as red dots and D2 as red rings, region lines and labels.
- Three views: side by side (V-01), both at one scale (V-02) and cell-type confidence (V-04).
- Live data from the Allen Brain Cell Atlas: only the rows of the section you view are downloaded, and kept in the browser so a section opens again at once.
- 147 mouse sections from front to back, with each section's atlas position and an approximate bregma position; 19 human planes through the basal ganglia.
- Every dataset's license and credit on screen and on every export, checked against each dataset's own page.
- Export an A3 drawing sheet as a real-size SVG with named layers, or a 150 dpi PNG, with a key, scale bars at standard magnifications and a title block.
- Works on desktop, tablet and phone, in light and dark, by mouse, touch and keyboard.
