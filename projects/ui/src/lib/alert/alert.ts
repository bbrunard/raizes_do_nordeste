import { Component, Input } from '@angular/core';

export type AlertTone = 'success' | 'warning' | 'danger' | 'info';

@Component({
  selector: 'rnd-alert',
  standalone: true,
  template: `
    <div
      class="alert"
      [class]="'alert alert--' + tone"
      [attr.role]="tone === 'danger' ? 'alert' : 'status'"
    >
      <span class="alert__marker" aria-hidden="true"></span>
      <div class="alert__content"><ng-content /></div>
    </div>
  `,
  styleUrl: './alert.scss',
})
export class RndAlert {
  @Input() tone: AlertTone = 'info';
}
