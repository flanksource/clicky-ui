/** Grows a row toggle's hit area to about 44px for a finger without redrawing
 *  the row. TOUCH_ROW_GAP opens the gap that keeps neighbouring areas apart; what
 *  opens closer below needs `relative` to stay above the area. */
export const TOUCH_TARGET =
  "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-top-3 pointer-coarse:after:-bottom-3 pointer-coarse:after:content-['']";

/** For a toggle that sits directly on top of text or links it must not cover. */
export const TOUCH_TARGET_ABOVE =
  "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-top-5 pointer-coarse:after:-bottom-1 pointer-coarse:after:content-['']";

export const TOUCH_ROW_GAP = "pointer-coarse:pb-6";
