import { Component, forwardRef, Input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'rnd-input',
  standalone: true,
  template: `
    <input
      class="input"
      [id]="id || null"
      [name]="name || null"
      [type]="type"
      [placeholder]="placeholder"
      [autocomplete]="autocomplete"
      [required]="required"
      [readOnly]="readOnly"
      [disabled]="disabled"
      [attr.aria-label]="ariaLabel || null"
      [attr.aria-describedby]="ariaDescribedby || null"
      [attr.aria-invalid]="invalid ? 'true' : null"
      [value]="value"
      (input)="handleInput($event)"
      (blur)="onTouched()" />
  `,
  styleUrl: './input.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RndInput),
      multi: true,
    },
  ],
})
export class RndInput implements ControlValueAccessor {
  @Input() id = '';
  @Input() name = '';
  @Input() type = 'text';
  @Input() placeholder = '';
  @Input() autocomplete = 'off';
  @Input() ariaLabel = '';
  @Input() ariaDescribedby = '';
  @Input() required = false;
  @Input() readOnly = false;
  @Input() invalid = false;
  @Input() disabled = false;

  value = '';

  onChange: (value: string) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    this.value = value ?? '';
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  handleInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.value = event.target.value;
      this.onChange(this.value);
    }
  }
}
