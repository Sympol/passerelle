export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'glass';
export type ButtonSize = 'sm' | 'md' | 'lg';

type Action = {
  /** Accessible name, for buttons that show only an icon. */
  readonly label?: string;
  readonly disabled: boolean;
  readonly loading: boolean;
};

/** An action: a button, or a link when it leads somewhere. Its words come from the slot. */
export type ButtonUiModel = (Action & { readonly kind: 'button' }) | (Action & { readonly kind: 'link'; readonly href: string; readonly target?: string });
