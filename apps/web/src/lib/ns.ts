// Colour helpers for "Night Shift" inline styles. The design leans on layered
// red glows and soft shadows whose strength differs between light and dark;
// these scale an alpha by the theme multipliers defined in globals.css.

/** Brand red at `alpha`, scaled down in light mode. */
export const glow = (alpha: number) => `rgb(232 8 25 / calc(${alpha} * var(--ns-glow)))`;

/** Drop-shadow colour at `alpha` (black in dark mode, warm brown in light). */
export const shade = (alpha: number) => `rgb(var(--ns-shadow) / calc(${alpha} * var(--ns-shadow-k)))`;

/** Modal and drawer backdrop at `alpha`, lightened in light mode. */
export const scrim = (alpha: number) => `rgb(var(--ns-scrim) / calc(${alpha} * var(--ns-scrim-k)))`;

/** Translucent ink for hairlines and fills: white in dark mode, warm black in light. */
export const line = (alpha: number) => `rgb(var(--ns-line) / ${alpha})`;

export const RED_GRADIENT = "linear-gradient(180deg,#E80819,#C40414)";

/**
 * Any semantic token as an inline-style colour, e.g. `token('ok')` or
 * `token('brand', 0.12)`. For charts, heat maps and gradients, where a class
 * cannot reach — everything else should use the Tailwind token classes.
 */
export const token = (name: string, alpha = 1) =>
  alpha === 1 ? `rgb(var(--ns-${name}))` : `rgb(var(--ns-${name}) / ${alpha})`;
