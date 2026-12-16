import { css } from 'lit';

export const operatorStyles = css`
  :host { gap: var(--pas-space-4); font-weight: var(--pas-font-weight-semibold); font-size: var(--pas-font-size-body); }
  /* A light tile in both themes, like the operators' own tiles, so every brand colour reads on
     it. The hairline sits over the logo, so a white logo tile keeps its edge on a white page. */
  .mark { width: var(--pas-size-control-sm); height: var(--pas-size-control-sm); border-radius: var(--pas-shape-badge); background: var(--pas-color-operator-tile); }
  .mark::after { box-shadow: inset 0 0 0 1px var(--pas-color-operator-tile-edge); }
  /* As in the mobile SDKs: Orange's logo is a square by its brand rules, and Wave's icon
     carries its own rounded corners. Neither is reshaped, so no tile shows around them. */
  .mark.logo.own { border-radius: 0; background: none; }
  .mark.logo.own::after { display: none; }
`;
