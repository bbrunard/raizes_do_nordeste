import { Component, Input } from '@angular/core';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

@Component({
  selector: 'rnd-status-badge',
  standalone: true,
  template: `<span [class]="'badge badge--' + tone"><ng-content /></span>`,
  styleUrl: './status-badge.scss',
})
export class RndStatusBadge {
  @Input() tone: StatusTone = 'neutral';
}
