import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'rnd-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly sections = [
    {
      heading: 'GESTÃO',
      items: [
        { label: 'Visão geral', path: '/', icon: 'overview', ready: true },
        { label: 'Produtos e categorias', path: '/catalogo', icon: 'catalog', ready: true },
        { label: 'Estoque', path: '/estoque', ready: false },
        { label: 'Unidades', path: '/unidades', ready: false },
      ],
    },
    {
      heading: 'OPERAÇÃO',
      items: [
        { label: 'Cozinha', path: '/cozinha', icon: 'kitchen', ready: true },
        { label: 'Pedidos', path: '/pedidos', icon: 'orders', ready: true },
        {
          label: 'Cancelamentos e estornos',
          path: '/financeiro/estornos',
          icon: 'refunds',
          ready: true,
        },
        { label: 'Substituições', path: '/substituicoes', icon: 'substitutions', ready: true },
      ],
    },
    {
      heading: 'ADMINISTRAÇÃO',
      items: [
        { label: 'Usuários e permissões', path: '/usuarios', icon: 'users', ready: true },
        { label: 'Auditoria', path: '/auditoria', icon: 'audit', ready: true },
        { label: 'Configurações', path: '/configuracoes', ready: false },
      ],
    },
  ];
}
