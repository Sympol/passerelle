import { svg } from 'lit';

/**
 * Les deux rives, the Passerelle symbol, on a 100 x 61.8 grid (a golden rectangle).
 * Two quarter discs stand on the same ground line: the customer's bank, radius 1/φ (61.8),
 * and the merchant's bank, radius 1/φ² (38.2). They touch at one point only, the golden
 * point (61.8, 61.8): the instant of the payment.
 *
 * The same asymmetry runs through the whole interface: every surface has three major corners
 * and one minor corner (`--pas-shape-*` tokens), never four equal ones.
 */
export const RIVES_VIEWBOX = '0 0 100 61.8';
/** The customer's bank: quarter disc of radius 61.8, centred on (0, 61.8). */
export const RIVE_MAJOR = 'M0 61.8 V0 A61.8 61.8 0 0 1 61.8 61.8 Z';
/** The merchant's bank: quarter disc of radius 38.2, centred on (100, 61.8). */
export const RIVE_MINOR = 'M100 61.8 V23.6 A38.2 38.2 0 0 0 61.8 61.8 Z';
/** The golden point where both banks meet. */
export const GOLDEN_POINT = { x: 61.8, y: 61.8 } as const;

export const rivesGlyph = (fill: string) => svg`<path d=${RIVE_MAJOR} fill=${fill} /><path d=${RIVE_MINOR} fill=${fill} />`;
