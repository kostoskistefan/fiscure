import { build_global_dark_mask, compute_otsu_threshold } from "./thresholding.js";
import { detect_symbol_corners } from "./homography.js";
import { locate_symbol } from "./symbol_locator.js";
import { refine_corners_from_several_starts } from "./corner_refinement.js";

const ACCEPTABLE_SCORE_FRACTION = 0.55;

/**
 * Finds the symbol in a photo and fits its four corners. Texture-based
 * location is tried first (works on receipt photos with text around the code);
 * the dark-region bounding box is the fallback for tight crops. The candidate
 * that agrees best with the known finder and timing pattern wins.
 */
export function align_symbol(image) {
  const candidates = [
    { method: "texture", find: () => locate_symbol(image) },
    { method: "bounding box", find: () => detect_symbol_corners(image, build_global_dark_mask(image, compute_otsu_threshold(image))) },
  ];
  let best = null;
  for (const candidate of candidates) {
    const start_corners = candidate.find();
    if (start_corners === null) {
      continue;
    }
    const refined = refine_corners_from_several_starts(image, start_corners);
    if (best === null || refined.score > best.score) {
      best = { ...refined, method: candidate.method };
    }
    if (best.score_fraction >= ACCEPTABLE_SCORE_FRACTION) {
      break;
    }
  }
  return best;
}
