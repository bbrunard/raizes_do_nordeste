import { Component, Input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';
export type ButtonSize = 'compact' | 'regular' | 'large';

@Component({
  selector: 'rnd-button',
  standalone: true,
  template: `
    <button
      [class]="'button button--' + variant + ' button--' + size"
      [type]="type"
      [disabled]="disabled || loading"
      [attr.aria-busy]="loading ? 'true' : null"
      [class.button--wrap]="wrap"
    >
      @if (loading) {
        <span class="button__spinner" aria-hidden="true"></span>
      }
      <ng-content />
    </button>
  `,
  styleUrl: './button.scss',
})
export class RndButton {
  @Input() variant: ButtonVariant = 'primary';
  @Input() size: ButtonSize = 'regular';
  @Input() type: 'button' | 'submit' = 'button';
  @Input() disabled = false;
  @Input() loading = false;
  @Input() wrap = false;
}
