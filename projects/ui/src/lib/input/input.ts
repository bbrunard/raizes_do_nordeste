import { Component, forwardRef, input, model } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'rnd-input',
  template: `
    <input
      class="input"
      [id]="inputId() || null"
      [name]="name() || null"
      [type]="type()"
      [placeholder]="placeholder()"
      [autocomplete]="autocomplete()"
      [required]="required()"
      [readOnly]="readOnly()"
      [disabled]="disabled()"
      [attr.aria-label]="ariaLabel() || null"
      [attr.aria-describedby]="ariaDescribedby() || null"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [value]="value()"
      (input)="handleInput($event)"
      (blur)="onTouched()"
    />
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
  readonly inputId = input('');
  readonly name = input('');
  readonly type = input('text');
  readonly placeholder = input('');
  readonly autocomplete = input('off');
  readonly ariaLabel = input('');
  readonly ariaDescribedby = input('');
  readonly required = input(false);
  readonly readOnly = input(false);
  readonly invalid = input(false);
  readonly disabled = model(false);
  readonly value = model('');

  onChange: (value: string) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  handleInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.value.set(event.target.value);
      this.onChange(this.value());
    }
  }
}
