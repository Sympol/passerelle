import { css, html, type TemplateResult } from 'lit';

export const sheetLayout = css`
  :host { display: contents; }
  dialog { position: fixed; margin: 0; max-width: none; max-height: none; border: 0; overflow: auto; overscroll-behavior: contain; }
  /* The panel takes the focus when a tap opens it: it is no control, so no ring. */
  dialog:focus { outline: none; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; }
`;

export interface SheetSignals {
  onCancel: (e: Event) => void;
  onClose: () => void;
  onClick: (e: MouseEvent) => void;
}

/** The native dialog: focus trapping, Escape, the top layer and the inert page come with it. */
export const sheetPrimitive = ({ heading, close, onCancel, onClose, onClick }: { heading: string; close: TemplateResult } & SheetSignals) =>
  html`<dialog part="panel" tabindex="-1" aria-labelledby="heading" @cancel=${onCancel} @close=${onClose} @click=${onClick}>
      <header>
        <h2 id="heading"><slot name="heading">${heading}</slot></h2>
        ${close}
      </header>
      <slot></slot>
    </dialog>`;
