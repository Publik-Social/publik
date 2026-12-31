/**
 * Which part of an event's photo shows where it's cut: 0 to 100 from the left
 * and from the top, as CSS's object-position counts. The page, the lists and
 * the picture in emails and previews all cut at the same spot.
 */
export type Spot = { x: number; y: number };

/** Until she drags it: a little above the middle, where faces are. */
export const SPOT: Spot = { x: 50, y: 30 };

export const placed = (spot: Spot) => ({ objectPosition: `${spot.x}% ${spot.y}%` });
