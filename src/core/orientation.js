import { rotate_grid } from "./module_sampler.js";

/** Picks the quarter turn that best matches the fixed finder and timing pattern. */
export function detect_quarter_turns(dark_fractions, side, fixed_pattern) {
  let best_turns = 0;
  let best_score = -1;
  for (let turns = 0; turns < 4; turns++) {
    const rotated = rotate_grid(dark_fractions, side, turns);
    let agreeing = 0;
    for (let offset = 0; offset < rotated.length; offset++) {
      if (fixed_pattern.is_fixed[offset] === 1 && (rotated[offset] > 0.5 ? 1 : 0) === fixed_pattern.expected_dark[offset]) {
        agreeing++;
      }
    }
    if (agreeing > best_score) {
      best_score = agreeing;
      best_turns = turns;
    }
  }
  return { quarter_turns: best_turns, fixed_pattern_agreement: best_score };
}
