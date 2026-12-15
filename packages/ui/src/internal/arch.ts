import { svg } from 'lit';

/**
 * The Passerelle arch: its height is 0.382 of its span (1 / golden ratio squared).
 * It is the only decorative shape of the system: logo, operator marks,
 * progress. Coordinates are on a 100 x 50 grid.
 */
export const ARCH_PATH = 'M6 46 C 6 1.2, 94 1.2, 94 46';
export const archGlyph = (stroke: string, width = 9) =>
  svg`<path d=${ARCH_PATH} fill="none" stroke=${stroke} stroke-width=${width} stroke-linecap="round" />`;
