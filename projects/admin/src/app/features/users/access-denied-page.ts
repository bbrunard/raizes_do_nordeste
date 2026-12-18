import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MockAdminSessionService } from '@raizes/data';
import { RndAlert, RndButton } from '@raizes/ui';

@Component({
  selector: 'rnd-access-denied-page',
  imports: [RouterLink, RndAlert, RndButton],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">CONTROLE DE PERMISSÕES · DEMO</p>
        <h1>Acesso incompatível com o papel ativo</h1>
        <p class="lead">
          O perfil ativo no momento (<strong>{{ session.currentProfile().label }}</strong
          >) não possui permissão para acessar esta área.
        </p>
      </div>
    </div>

    <rnd-alert tone="warning">
      <strong>Simulação de front-end.</strong> Este bloqueio demonstra a separação de papéis exigida
      pelo estudo de caso. Em produção, a autorização deve ser validada também no servidor.
    </rnd-alert>

    <div class="denied-actions">
      <a class="back-btn" routerLink="/">Voltar à visão geral</a>
      <rnd-button variant="secondary" routerLink="/usuarios">Ver matriz de permissões</rnd-button>
    </div>
  `,
  styles: `
    .denied-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-top: 1.5rem;
    }
    .back-btn {
      min-height: 2.75rem;
      display: inline-flex;
      align-items: center;
      padding-inline: 1rem;
      border-radius: var(--radius-control);
      background: var(--color-primary);
      color: #fff;
      font-weight: 700;
      text-decoration: none;
    }
  `,
})
export class AccessDeniedPage {
  protected readonly session = inject(MockAdminSessionService);
}
