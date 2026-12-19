# Fiscure

Repairs damaged 48x48 ECC200 Data Matrix codes from North Macedonian fiscal receipts, from a photo. Everything runs in the browser: no backend, no build step, no dependencies.

The interface has two modes. **Simple** is for non-technical users: add a photo, the code is found and repaired automatically, and the generated code is shown ready to scan, with a PNG download. **Advanced** is a node graph (Input, Perspective, Processing, Matrix, Output). On desktop the nodes are compact cards with live thumbnails; opening one expands it to fill the workspace, and Esc or the close button returns to the graph. On phones the nodes stack and a node must be opened before its image captures touches, so the page still scrolls normally. It is Macedonian by default with an English switch, and follows the system light or dark theme until you toggle it. The only export is a PNG of the code; if the code is not verified, a warning is shown first and unknown modules are drawn gray.

## Run

Browsers block ES modules on `file://`, so serve the folder:

```
npm run serve        # or: python3 -m http.server 8080
npm test             # core tests, Node 20+
```

## Deploy to GitHub Pages

Push the folder to a repository, then Settings > Pages > Deploy from a branch > `main` / root. All paths are relative, so it works under `https://user.github.io/repository/`.

## Architecture

```
src/core   Pure engine. No DOM, no browser APIs, no dependencies. Typed arrays and plain objects only.
src/app    State store, undo/redo history, orchestration (RepairController). No DOM.
src/ui     The only layer that touches the browser: canvas, file input, downloads, translations, theme.
tests      Node tests for core, with a synthetic symbol encoder (tests/helpers).
```

Data crossing layer boundaries:

- Image: `{ width, height, data: Uint8Array }`, one grayscale byte per pixel.
- Module grid: `Uint8Array(48 * 48)`, row-major, values `ModuleState.WHITE = 0`, `BLACK = 1`, `UNKNOWN = 2`.
- Corners: four `{ x, y }` points, order top-left, top-right, bottom-right, bottom-left.

Core entry points: `align_symbol` (finds the code in a photo by texture, falling back to the dark-region bounding box, then fits the corners), `refine_corners` (fits the corners to the finder and timing pattern), `warp_to_square` (perspective), `repair_symbol` (sampling sweep, confidence, decode), `decode_module_states` (Reed-Solomon with erasures), `build_report` and `render_matrix_image`. Warnings and failure reasons from the core are language-neutral codes; `src/ui/translations.js` turns them into text.

## How a repair is verified

1. The corrected image is sampled into a 48x48 grid with many threshold and window settings.
2. Finder and timing modules are reset to the values the standard fixes. Data modules always come from the image.
3. Each grid is decoded with Reed-Solomon over GF(256) (polynomial 0x12D, 68 parity codewords, one block, up to 34 wrong codewords).
4. If no setting decodes, unstable modules become erasures and decoding is retried.
5. A decode counts only if all syndromes are zero, the payload is non-empty, and the estimated chance that a random block would pass is below 2^-40. Decodes that consume all parity as erasures are rejected because they prove nothing.

"Verified" means the error-correction check of the whole symbol passed. It does not validate a receipt's fiscal signature.

## Porting to Dart, Kotlin, Swift, Rust, ...

Port `src/core` file by file; each file has one job and imports only its siblings. Suggested order: `galois_field`, `polynomial`, `reed_solomon`, `codeword_layout`, `symbol_codec`, `matrix_decoder`, then imaging. `tests/core.test.js` doubles as a behavior specification, and `tests/helpers/synthetic_symbol.js` is a small ECC200 encoder for generating fixtures. `src/app` maps onto a view-model or BLoC, and `src/ui` is the only part to rewrite per platform.

## Known limits

- Only the 48x48 layout is defined (`symbol_specification.js`). Other ECC200 sizes need their capacity entry and tests.
- Payload text decoding covers ASCII and Base256. C40, Text, X12 and EDIFACT are detected and reported, not decoded; the raw codewords are still available.
- The code is located by looking for the densest square-ish textured region, then the corners are fitted against the finder and timing pattern (accuracy is roughly a quarter of a module). It was checked on two real photos and a synthetic scene; if it picks the wrong region, drag the corners by hand in Advanced mode (arrow keys nudge the selected corner).
- Lens distortion and curved paper are not modeled: only four corners are fitted.
- CLAHE, sharpening and noise reduction are not implemented. Brightness, contrast, gamma, histogram equalization, global, Otsu-relative and adaptive thresholds are.
- Orientation handles rotation, not mirroring.
- Synthetic tests check the pipeline, not recovery of real receipts. Real-photo behavior was checked once against one damaged receipt photo.

## Code style

snake_case for functions, variables, properties, file names and DOM ids; PascalCase for classes and enum-like objects; UPPER_SNAKE_CASE for constants. Browser, Node and JavaScript API names keep their own spelling.
