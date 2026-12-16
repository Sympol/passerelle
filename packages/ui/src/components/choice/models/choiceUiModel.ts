export interface ChoiceOption {
  readonly value: string;
  readonly label: string;
}

type Choice = {
  /** Accessible name of the group: what is being chosen. */
  readonly label: string;
  readonly options: readonly ChoiceOption[];
  /** The value of the chosen option. */
  readonly value: string;
  /** Side of the minor corner, so two groups that face each other mirror. */
  readonly corner: 'start' | 'end';
};

/**
 * One choice among a few, always in view. Each option's icon comes from the slot named after its
 * value. `named` shows the icon and the name. `icons` keeps only the icon, for when the names no
 * longer fit: the page must then say the chosen name itself.
 */
export type ChoiceUiModel = (Choice & { readonly kind: 'named' }) | (Choice & { readonly kind: 'icons' });
