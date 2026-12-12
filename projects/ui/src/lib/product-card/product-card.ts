import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RndButton } from '../button/button';
import { RndStatusBadge, StatusTone } from '../status-badge/status-badge';

@Component({
  selector: 'rnd-product-card',
  imports: [RouterLink, RndButton, RndStatusBadge],
  template: `
    <article class="product-card">
      <div class="product-card__image">
        @if (imageUrl) {
          <img
            class="product-card__photo"
            [src]="imageUrl"
            [alt]="imageAlt || title"
            loading="lazy"
          />
        } @else {
          <span class="product-card__mark" aria-hidden="true">RN</span>
        }

        <span class="product-card__category">{{ category }}</span>
      </div>
      <div class="product-card__body">
        <div class="product-card__heading">
          <h2>{{ title }}</h2>
          <rnd-status-badge [tone]="availabilityTone">{{ availabilityLabel }}</rnd-status-badge>
        </div>
        <p>{{ description }}</p>
        <div class="product-card__footer">
          <span class="product-card__price">{{ priceLabel }}</span>
          <div class="product-card__actions">
            @if (detailsHref) {
              <a class="product-card__details" [routerLink]="detailsHref">{{ actionLabel }}</a>
            } @else {
              <rnd-button size="compact" [disabled]="!canAdd" (click)="add.emit()">{{
                actionLabel
              }}</rnd-button>
            }
          </div>
        </div>
      </div>
    </article>
  `,
  styleUrl: './product-card.scss',
})
export class RndProductCard {
  @Input({ required: true }) title = '';
  @Input() category = '';
  @Input() description = '';
  @Input() priceLabel = '';
  @Input() availabilityLabel = 'Disponibilidade não informada';
  @Input() availabilityTone: StatusTone = 'neutral';
  @Input() imageAlt = '';
  @Input() imageUrl = '';
  @Input() detailsHref = '';
  @Input() actionLabel = 'Adicionar';
  @Input() canAdd = true;
  @Output() readonly add = new EventEmitter<void>();
}
