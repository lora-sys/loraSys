/**
 * Geometry is measured on the final artwork, not estimated from a layout.
 * Re-measure these normalised rectangles whenever the hero image changes.
 */
export const HERO_ART = {
  heroImage: { width: 690, height: 1124 },
  /** Outer lid, including its bezel, inside the hero cutout. */
  heroLaptop: { x: 0.0145, y: 0.4075, w: 0.4464, h: 0.2198 }
} as const

/** The inline laptop shell and its screen share one coordinate system. */
export const CASE_LAPTOP = {
  width: 1600,
  height: 1120,
  screen: { x: 0.06, y: 36 / 1120, w: 0.88, h: 880 / 1120 }
} as const

/** Shared by the hero image and its head preload so they never diverge. */
export const HERO_IMAGE_WIDTHS = [480, 640, 720] as const
export const HERO_IMAGE_SIZES = '(max-width: 820px) 100vw, 62vw'
