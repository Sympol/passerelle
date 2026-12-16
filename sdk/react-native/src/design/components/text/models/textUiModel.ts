/** The type styles of the system. */
export type PasTextStyle = 'caption' | 'label' | 'body' | 'field' | 'lead' | 'leadStrong' | 'title' | 'button' | 'mono' | 'monoSmall';

/** What a text means, resolved to a colour by the theme. */
export type PasTextTone = 'normal' | 'muted' | 'danger' | 'pending';

/** A line or paragraph of text. */
export type TextUiModel = {
  readonly kind: 'plain';
  readonly text: string;
  /** `body` by default. */
  readonly style?: PasTextStyle;
  readonly tone?: PasTextTone;
  readonly align?: 'start' | 'center';
  /** Read as a heading by screen readers. */
  readonly heading?: boolean;
  /** Read aloud by screen readers when it changes. */
  readonly announce?: boolean;
  /** One step bolder than the style, e.g. an error under a field. */
  readonly emphasis?: boolean;
};
