import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MockCartService } from '@raizes/data';

@Component({
  selector: 'rnd-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly cart = inject(MockCartService);
  protected readonly navigation = [
    { label: 'Início', path: '/', ready: true },
    { label: 'Cardápio', path: '/cardapio', ready: true },
    { label: 'Unidades', path: '/unidades', ready: true },
    { label: 'Carrinho', path: '/carrinho', ready: true },
  ];
}
