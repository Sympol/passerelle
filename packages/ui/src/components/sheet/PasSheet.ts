import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { SheetSide, SheetUiModel } from './models/sheetUiModel.js';
import { sheetLayout } from './primitives/sheetPrimitive.js';
import { sheetStyles } from './variants/sheet.styles.js';
import { sheetPanel } from './variants/sheetVariants.js';

/**
 * A glass panel over the page, built on the native `<dialog>`: focus trapping, Escape, the
 * top layer and the inert background come from the browser. Glass is justified here because
 * the content behind stays visible and keeps moving.
 *
 * @slot - content; opened from the keyboard, the focus goes to an element in it marked `autofocus`
 *   (a choice, a field), else to the close button
 * @slot heading - replaces the default heading (the `label`)
 * @fires pas-close - when it closes (Escape, scrim, close button or `close()`)
 */
export class PasSheet extends LitElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    side: { reflect: true },
    wide: { type: Boolean, reflect: true },
    label: {},
    closeLabel: { attribute: 'close-label' },
  };
  static override styles = [base, sheetLayout, sheetStyles];
  declare open: boolean;
  declare side: SheetSide;
  /**
   * Makes room for what the panel shows (code, a table): it widens to the left, with a small
   * spring, to 911px or the width of the screen. What it held keeps its width as the minor side of
   * a golden split (309px); the major side (500px) is the new room.
   */
  declare wide: boolean;
  /** Heading of the panel, also its accessible name. */
  declare label: string;
  declare closeLabel: string;

  constructor() {
    super();
    this.open = false;
    this.side = 'right';
    this.wide = false;
    this.label = '';
    this.closeLabel = 'Close';
  }

  private get model(): SheetUiModel {
    return { kind: 'panel', heading: this.label, closeLabel: this.closeLabel };
  }

  private get dialog() {
    return this.renderRoot.querySelector('dialog');
  }

  override updated(changed: Map<string, unknown>) {
    if (!changed.has('open')) return;
    const d = this.dialog;
    if (!d) return;
    if (this.open && !d.open) {
      // Opened from the keyboard, the focus goes where the keys act next. Opened by a tap or a click, the panel itself
      // takes it, and no ring lights up: Safari rings whatever a script focuses, the close button first.
      let opener = document.activeElement;
      while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
      const keyboard = opener?.matches(':focus-visible');
      d.showModal();
      (keyboard ? (this.querySelector<HTMLElement>('[autofocus]') ?? this.renderRoot.querySelector<HTMLElement>('.close')) : d)?.focus();
    } else if (!this.open && d.open) d.close();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new CustomEvent('pas-close', { bubbles: true, composed: true }));
  }

  private onCancel(e: Event) {
    e.preventDefault();
    this.close();
  }

  /** A click on the dialog box itself, outside its content, is a click on the scrim. */
  private onClick(e: MouseEvent) {
    const d = this.dialog;
    if (!d || e.target !== d) return;
    const r = d.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) this.close();
  }

  override render() {
    return sheetPanel(this.model, {
      onCancel: (e) => this.onCancel(e),
      onClose: () => this.open && this.close(),
      onClick: (e) => this.onClick(e),
      onCloseClick: () => this.close(),
    });
  }
}

defineOnce('pas-sheet', PasSheet);
