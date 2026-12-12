# Raízes do Nordeste — workspace Angular

Workspace Angular com duas aplicações que podem ser servidas e compiladas separadamente e duas bibliotecas locais compartilhadas. A primeira etapa navegável cobre o cardápio, personalização, carrinho, unidade, retirada/entrega, checkout e acompanhamento demonstrativos no Customer App; conferência, fila da cozinha, substituições, cancelamentos/estornos e auditoria local no Admin.

## Aplicações e bibliotecas

- `customer`: experiência do cliente baseada nos frames do PDF.
- `admin`: estrutura administrativa e navegação operacional.
- `ui` (`@raizes/ui`): tokens Sass, `rnd-button`, `rnd-status-badge`, `rnd-alert`, `rnd-product-card` e `rnd-quantity-stepper`.
- `data` (`@raizes/data`): modelos de domínio, serviços locais de catálogo/carrinho/unidades/pedido/operação administrativa e dados marcados como demonstração.

## Fluxos disponíveis

- Customer: `/` → `/unidades` (seleção demonstrativa) → `/cardapio` → `/produtos/:id` (personalização quando há opções) → `/carrinho` → `/checkout`.
- O checkout mostra o resumo do carrinho, mas não coleta dados pessoais, não cria pedidos e não processa pagamentos até a integração Supabase e a escolha de um provedor. A antiga rota de resultado de pagamento redireciona para o checkout indisponível.
- Admin: `/` → `/pedidos` (conferência de pagamento aprovado) → `/cozinha` (somente pedidos confirmados); `/financeiro/estornos`, `/substituicoes` e `/auditoria` exercitam estados simulados.
- O checkout não envia dados nem inicia cobrança. Unidades, horários, preços de entrega e prazos são cenários fictícios. O Admin usa uma fila de demonstração independente: não recebe os pedidos criados no Customer porque ainda não existe backend.

## Preparar e iniciar

Use Node.js compatível com Angular 22 (a versão documentada para este workspace requer Node.js `^24.15.0` ou `^22.22.3`). Na primeira execução, instale as dependências:

```bash
npm install
npm run start:customer
```

Para iniciar o painel administrativo em outro terminal:

```bash
npm run start:admin
```

Os comandos `build:customer`, `build:admin`, `build:ui` e `build:data` compilam cada projeto separadamente.

## Organização sugerida para as próximas features

```text
projects/customer/src/app/features/<fluxo>/
  pages/      # rotas e composição de tela
  components/ # componentes específicos do fluxo
  data-access/# facades/serviços Angular
  models/     # tipos exclusivos da feature

projects/admin/src/app/features/<área>/
  pages/
  components/
  data-access/
  models/
```

Manter modelos realmente compartilhados em `@raizes/data`; manter tokens e controles genéricos em `@raizes/ui`. Regra operacional e autorização pertencem ao serviço/feature, nunca ao botão ou ao badge. Ainda não há backend, autenticação, gateway de pagamento ou persistência; preferências, sessão e filas locais reiniciam ao recarregar.

## Conteúdo demonstrativo

`MockCatalogService`, `MockLocationService`, as filas administrativas e os textos de interface são provisórios. Preços, disponibilidade, unidades, horários, taxas, prazos, cancelamentos, substituições e reembolsos são cenários fictícios; imagens de produto ainda são placeholders vetoriais. Existe uma migração inicial de schema e RLS em [`supabase/`](./supabase/), mas ela ainda não foi aplicada a um projeto e a aplicação Angular continua usando serviços locais. O checkout permanece indisponível até integrar um projeto Supabase e escolher um provedor de pagamento. Não apresentar nenhuma tela como operação real.

## Referência de produto

Consulte [`../design-system-raizes-do-nordeste-v2.md`](../design-system-raizes-do-nordeste-v2.md) para tokens, princípios, breakpoints, estados, acessibilidade, inventário planejado e decisões pendentes. O arquivo `design-system-wireframes-v1.md` descreve um escopo informativo anterior e foi preservado sem alterações.
