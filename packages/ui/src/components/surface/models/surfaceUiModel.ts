export const SURFACE_TAGS = ['div', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'main'] as const;
export type SurfaceTag = (typeof SURFACE_TAGS)[number];

export type SurfaceVariant = 'plain' | 'raised' | 'sunken' | 'inverse' | 'glass' | 'success' | 'pending' | 'danger' | 'info';
/** Steps of the Fibonacci space scale. */
export type SurfacePadding = '0' | '4' | '5' | '6' | '7' | '8';
export type SurfaceRadius = 'none' | 'input' | 'button' | 'card' | 'sheet';

/** A block of the interface. Its content comes from the slot. */
export type SurfaceUiModel = {
  readonly kind: 'block';
  readonly tag: SurfaceTag;
};
