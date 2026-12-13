import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RndButton, RndStatusBadge } from '@raizes/ui';

@Component({
  selector: 'rnd-home-page',
  imports: [RouterLink, RndButton, RndStatusBadge],
  template: `
    <section class="intro" aria-labelledby="page-title">
      <div class="intro__copy">
        <rnd-status-badge tone="info">Customer App · experiência demonstrativa</rnd-status-badge>
        <h1 id="page-title">Sabores e histórias<br />que aproximam.</h1>
        <p class="intro__lead">
          Uma experiência acolhedora para conhecer o cardápio, montar seu pedido e acompanhar cada
          etapa.
        </p>
        <div class="intro__actions">
          <rnd-button size="large" (click)="openMenu()">Explorar cardápio</rnd-button>
          <rnd-button variant="secondary" size="large" (click)="openLocations()"
            >Encontrar uma unidade</rnd-button
          >
        </div>
        <p class="intro__note">Produtos e valores são demonstrativos, sem confirmação da rede.</p>
      </div>
      <div class="intro__art" aria-hidden="true">
        <span class="art-leaf art-leaf--one"></span><span class="art-leaf art-leaf--two"></span>
        <div class="art-card">
          <span class="art-card__overline">RAÍZES DO NORDESTE</span
          ><span class="art-card__title">Da nossa terra<br />para a sua mesa.</span
          ><span class="art-card__line"></span>
        </div>
        <span class="art-sun"></span>
      </div>
    </section>
    <section class="foundation" aria-labelledby="foundation-title">
      <div>
        <span class="eyebrow">COMO PEDIR</span>
        <h2 id="foundation-title">Da escolha ao acompanhamento</h2>
      </div>
      <p>
        Explore o cardápio, personalize os itens, selecione uma unidade e escolha retirada ou
        entrega antes de acompanhar o pedido.
      </p>
      <a class="text-link" routerLink="/cardapio">Explorar cardápio →</a>
    </section>
  `,
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly router = inject(Router);

  protected openMenu(): void {
    void this.router.navigate(['/cardapio']);
  }

  protected openLocations(): void {
    void this.router.navigate(['/unidades']);
  }
}
