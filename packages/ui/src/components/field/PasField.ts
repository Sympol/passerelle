import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { FieldUiModel } from './models/fieldUiModel.js';
import { controlPrimitive, fieldLayout, labelPrimitive, notePrimitive } from './primitives/fieldPrimitive.js';
import { affixPadding, fieldStyles } from './variants/field.styles.js';
import { fieldControl } from './variants/fieldVariants.js';

let uid = 0;

/**
 * Label, hint and error around a native control. Keeping the native input means autofill,
 * keyboards and form submission work everywhere, including on low-end phones.
 *
 * The label and the hint are created in the light DOM, next to the control, because ARIA
 * references (`for`, `aria-describedby`) cannot cross a shadow root.
 *
 * @example <pas-field label="Phone" hint="International format"><input type="tel" name="phone"></pas-field>
 */
export class PasField extends LitElement {
  static override properties = { label: {}, hint: {}, error: { reflect: true }, leading: {}, trailing: {} };
  static override styles = [base, fieldLayout, fieldStyles];
  declare label: string;
  declare hint: string | undefined;
  declare error: string | undefined;
  /** Shown inside the field before the value, e.g. "+237". */
  declare leading: string | undefined;
  /** Shown inside the field after the value, e.g. "FCFA". */
  declare trailing: string | undefined;
  private readonly uid = `pas-field-${++uid}`;
  private labelEl: HTMLLabelElement | null = null;
  private noteEl: HTMLSpanElement | null = null;
  private observer: ResizeObserver | undefined;

  constructor() {
    super();
    this.label = '';
  }

  private get model(): FieldUiModel {
    const { label, leading, trailing } = this;
    return { kind: 'control', label, leading, trailing, note: this.error ?? this.hint ?? '', invalid: !!this.error };
  }

  private get control() {
    return this.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(':scope > input, :scope > select, :scope > textarea');
  }

  override firstUpdated() {
    // The affixes change width when the web font arrives: keep the value one gap away from them.
    this.observer = new ResizeObserver(() => this.fitAffixes());
    for (const el of this.renderRoot.querySelectorAll('.affix')) this.observer.observe(el);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.observer?.disconnect();
  }

  private fitAffixes() {
    const { control } = this;
    if (!control) return;
    const pre = this.renderRoot.querySelector<HTMLElement>('.prefix');
    const suf = this.renderRoot.querySelector<HTMLElement>('.suffix');
    control.style.paddingLeft = this.leading && pre ? affixPadding(pre.offsetWidth) : '';
    control.style.paddingRight = this.trailing && suf ? affixPadding(suf.offsetWidth) : '';
  }

  override updated() {
    const { control, model } = this;
    if (!control) return;
    if (!control.id) control.id = this.uid;
    this.dataset.kind = control.localName;
    this.fitAffixes();

    if (!this.labelEl) {
      this.labelEl = document.createElement('label');
      this.labelEl.slot = 'label';
      this.prepend(this.labelEl);
    }
    labelPrimitive(this.labelEl, { controlId: control.id, text: model.label, affix: [model.leading, model.trailing].filter(Boolean).join(' ') });

    const noteId = `${this.uid}-desc`;
    if (model.note && !this.noteEl) {
      this.noteEl = document.createElement('span');
      this.noteEl.slot = 'description';
      this.noteEl.id = noteId;
      this.append(this.noteEl);
    }
    if (this.noteEl) notePrimitive(this.noteEl, { text: model.note, alert: model.invalid });
    controlPrimitive(control, { noteId: model.note ? noteId : null, invalid: model.invalid });
  }

  override render() {
    return fieldControl(this.model);
  }
}

defineOnce('pas-field', PasField);
