import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'rnd-quantity-stepper',
  template: `
    <div class="stepper" [attr.aria-label]="'Quantidade de ' + label">
      <button
        type="button"
        [disabled]="quantity <= min"
        [attr.aria-label]="'Reduzir quantidade de ' + label"
        (click)="change.emit(-1)"
      >
        −
      </button>
      <output aria-live="polite">{{ quantity }}</output>
      <button
        type="button"
        [disabled]="quantity >= max"
        [attr.aria-label]="'Aumentar quantidade de ' + label"
        (click)="change.emit(1)"
      >
        +
      </button>
    </div>
  `,
  styleUrl: './quantity-stepper.scss',
})
export class RndQuantityStepper {
  @Input() quantity = 1;
  @Input() min = 0;
  @Input() max = 99;
  @Input() label = 'item';
  @Output() readonly change = new EventEmitter<number>();
}
