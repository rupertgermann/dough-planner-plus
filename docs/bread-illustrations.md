# Bread illustrations

[The bakery illustration sheet](../public/art/breads.webp) came from one image generated with the built-in image generator. [BreadArt](../src/components/BreadArt.tsx) uses the sheet for automatic covers and the nine manual choices in **Change image**. The automatic choice follows the recipe name and tags. A photo from the bake log becomes a separate crop when selected as a cover.

The prompt below belongs to the bundled sheet. Individual AI covers use a [recipe-specific prompt](../src/lib/image-generation.ts). Each saved AI cover includes its exact prompt, visible under **Change image → Adjust current image → Generation prompt**.

## Full generation prompt

```text
Create one transparent bakery illustration sprite sheet for a beautifully typeset artisan bread cookbook app. Landscape 4:3 canvas, ideally 2048 × 1536. A rigorous invisible grid of 3 equal columns and 3 equal rows, nine completely separate spot illustrations. Each drawing is horizontally and vertically centered within its own cell, occupies about 76% of its cell width and no more than 74% cell height, generous TRANSPARENT gutters. Each subject entirely visible from a consistent low three-quarter viewpoint, appetizing and tactile. No overlap, no dividers, no labels, absolutely no text or lettering, no background.
Style is a professional illustrator's warm, detailed vintage European bakery field guide. Fine, confident dark sepia pen contours, intricate etched hatching and stippled crumb textures over rich loose watercolor and gouache washes, very believable hand-painted detail, ochre, caramel, honey, golden highlights, toasted deep umber crust and ivory flour. A few tiny loose bread crumbs and delicate short horizontal ink hatch marks as a contact shadow directly underneath each bread. No plates or boards, no props, no white sticker outlines, no big cast shadows. Substantial horizontal silhouettes. Each cell has the same visual weight.
Top row, left to right: (1) round rustic sourdough boule with dramatic curled score ear, golden crackle crust, flour-dusted wheat leaf scoring; (2) plump burnished French braided brioche loaf, shiny amber lacquered three-strand twists, horizontally oriented; (3) two thick rectangular squares of airy golden focaccia stacked slightly askew, deep dimples, salt crystals and green rosemary sprigs on top, open crumb visible along front.
Middle row, left to right: (4) rectangular dark seeded rye loaf with two thin slices showing dense crumb; (5) two slim baguettes with diagonal scoring lying together at a modest angle; (6) three golden dinner rolls clustered together.
Bottom row, left to right: (7) two sesame bagels together with clear holes; (8) two flaky crescent croissants; (9) three soft blistered round flatbreads in a low stack.
Maintain perfect row alignment, transparent space all around. Illustration only, not a photograph or a 3D rendering.
```
