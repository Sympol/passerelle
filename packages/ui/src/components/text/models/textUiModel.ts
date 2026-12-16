export const TEXT_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'div', 'strong'] as const;
/** What the text is for assistive technology and SEO. */
export type TextTag = (typeof TEXT_TAGS)[number];

export type TextVariant =
  | 'display-xl'
  | 'display-l'
  | 'display-m'
  | 'display-s'
  | 'headline'
  | 'title'
  | 'lead'
  | 'body'
  | 'caption'
  | 'code';
export type TextTone = 'default' | 'muted' | 'inverse' | 'success' | 'pending' | 'danger' | 'info';
export type TextWeight = 'regular' | 'medium' | 'semibold' | 'bold' | 'black';

/** Text in the system's type scale. The words themselves come from the slot. */
export type TextUiModel = {
  readonly kind: 'plain';
  readonly tag: TextTag;
  readonly variant: TextVariant;
  /** Tabular figures. */
  readonly numeric: boolean;
};
