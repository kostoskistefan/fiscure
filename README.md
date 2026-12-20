<div align="center">

<img src="icons/icon-192.png" alt="Fiscure logo" width="96" height="96">

# Fiscure

**Fix the damaged code on your fiscal receipt.**

Faded, smudged or striped receipt code? Take a photo and Fiscure rebuilds it into a clean code you can scan straight from your screen.

</div>

---

## Why Fiscure

Thermal printers wear out. The code on a fiscal receipt ends up with white stripes, faded patches or smudged cells, and the scanner at the other end refuses to read it. Fiscure looks at your photo, repairs the code, and shows you a clean one.

- **Private.** Your photo is processed on your own device and is never uploaded anywhere.
- **Nothing to sign up for.** Open it, drop a photo, get your code.
- **Honest.** A code is marked **Verified** only when its built-in error correction confirms it. Otherwise Fiscure tells you it could not be verified, and you decide what to do with it.
- **Made for North Macedonia.** It reads the 48 × 48 Data Matrix code printed on Macedonian fiscal receipts, and the interface is available in Macedonian and English.
- **Installable.** Add it to your phone or computer and use it like an app, even offline once it has loaded.
- **Light and dark.** It follows your system theme, and you can switch at any time.

## How it works for you

1. **Add a photo** of the receipt. Drag it in, or pick one from your gallery or camera.
2. **Wait a moment.** Fiscure finds the code in the photo and repairs it.
3. **Scan or save.** The repaired code appears on screen, ready to scan. You can also download it as a PNG.

## Two modes

### Simple

For everyone who just wants a working code.

Add a photo and get the result. There are no settings and no steps in between. If the code cannot be repaired, Fiscure says so and offers to switch to Advanced mode.

Use it when you have a receipt with a damaged code and want it fixed quickly.

### Advanced

For tricky photos, and for people who like to see what is going on.

Your photo moves through a chain of steps, each shown as a card with a live preview. Open any card to work on it:

| Step | What you can do |
| --- | --- |
| **Input** | Load a photo and adjust the four corners of the code if the automatic detection missed. |
| **Perspective** | See the straightened code with its grid, and check that the grid lines up with the cells. |
| **Processing** | Adjust brightness, contrast and gamma, or turn on histogram equalization, until the code stands out. |
| **Matrix** | Inspect every cell and see how confident Fiscure is about it. Switch to edit mode to correct cells by hand, with undo and redo. |
| **Output** | See the final code, its verification status, and the decoded contents, then download it. |

Use it when Simple mode could not repair the code, when the photo is blurry or taken at an angle, or when you want to check the result yourself.

## Good to know

- **Verified** means the code passed its own error-correction check. It does not confirm that the receipt itself is genuine.
- Fiscure works with the 48 × 48 Data Matrix code used on fiscal receipts in North Macedonia. Other kinds of codes are not supported.
- A sharp, well-lit photo taken straight on gives the best results. Very badly damaged codes cannot always be repaired.
- If a code cannot be verified, you can still download it. Fiscure warns you first, and cells it is unsure about are drawn in gray.

## Tips for a good photo

- Hold the phone steady and fill the frame with the code.
- Use even light and avoid glare or shadows across the receipt.
- Flatten the paper as much as you can.
- If the first attempt fails, try another photo before reaching for Advanced mode.

---

<div align="center">

**Fiscure** keeps your receipts scannable.

</div>

---

# For developers

## Run

There is no build step and there are no dependencies. Browsers block ES modules on `file://`, so serve the folder:

```
npm run serve     # http://localhost:8080
```

## Project layout

```
index.html, styles.css      the page
manifest.webmanifest,
service_worker.js, icons/   installable, offline-capable app (PWA)
src/core/                   the engine: image processing, grid sampling, decoding, error correction
src/app/                    application state, undo/redo history and the controller that runs the engine
src/ui/                     everything that touches the browser: canvases, node chain, translations, theme, downloads
```

The three layers only depend downwards: `ui` uses `app`, `app` uses `core`, and `core` knows nothing about the browser. Images enter the engine as plain `{ width, height, data }` grayscale objects and module grids are plain `Uint8Array`s (`0` white, `1` black, `2` unknown), so the engine can be reused in another environment.

Other things to remember:

- **Languages** live in `src/ui/translations.js`. The engine reports warnings as codes, and the UI turns them into text.
- **Supported symbol:** only the 48 x 48 layout is defined, in `src/core/symbol_specification.js`. Another size needs its own entry.
- **Payload text** is decoded for ASCII and Base256 encodation. Other encodations are detected and reported, but not decoded.
- **After changing files**, add new files to `PRECACHE_URLS` in `service_worker.js` and bump `CACHE_VERSION`, otherwise returning visitors keep the old version.

## How a cell's value is found

1. The photo is straightened so the code becomes a square, and divided into a 48 x 48 grid.
2. For each cell, the pixels around its center are checked against a brightness threshold, giving the share of dark pixels in the cell. Looking at the center only keeps the cell edges, where smudges and blur are worst, out of the decision.
3. Many settings are tried: different thresholds (relative to the image's own Otsu threshold), local adaptive thresholds, and several sampling window sizes. Each setting produces one candidate grid.
4. Cells that the standard fixes in advance (the solid left and bottom edges and the alternating top and right edges of each region) are set to their known values rather than measured.
5. The settings are compared per cell. A cell that is dark in almost every setting is black, one that is light in almost every setting is white, and a cell that flips between settings is marked **unknown** and shown on the confidence map. All settings look at the same pixels, so their agreement shows how sensitive a cell is, not how many independent witnesses it has.

## Error correction

The code is an ECC200 Data Matrix. Its 48 x 48 modules hold 242 codewords of 8 modules each: 174 carry data and 68 carry Reed-Solomon parity (over GF(256), polynomial 0x12D), all in a single block.

- Each candidate grid is read into codewords and checked. Reed-Solomon can fix up to 34 wrong codewords, or up to 68 codewords whose positions are already known (erasures).
- The first candidate that decodes cleanly wins. If none does, the **unknown** cells are turned into erasures, which is why uncertain cells are better flagged than guessed. At most 48 erasures are used, so enough parity remains to check the result.
- A result counts as verified only if every check passes, the payload is not empty, and the chance of a random block passing by accident is below 2^-40. A decode that uses all the parity as erasures proves nothing, so it is rejected.
- The clean output image is not the photo cleaned up. It is rebuilt from the corrected codewords, so every module comes from the error-corrected data.
