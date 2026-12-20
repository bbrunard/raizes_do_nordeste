# Raízes do Nordeste — workspace Angular

Workspace Angular com duas aplicações e duas bibliotecas locais compartilhadas. Customer reúne cardápio, personalização, carrinho, seleção de unidade, retirada/entrega, checkout e acompanhamento demonstrativos. Admin reúne conferência de pedidos, fila da cozinha, substituições, cancelamentos/estornos e auditoria local.

## Aplicações e bibliotecas

- `customer`: experiência do cliente baseada nos frames do PDF.
- `admin`: estrutura administrativa e navegação operacional.
- `ui` (`@raizes/ui`): tokens Sass, `rnd-button`, `rnd-status-badge`, `rnd-alert`, `rnd-product-card` e `rnd-quantity-stepper`.
- `data` (`@raizes/data`): modelos de domínio, serviços locais de catálogo/carrinho/unidades/pedido/operação administrativa e dados marcados como demonstração.

## Configuração de desenvolvimento

As configurações de build e deploy ficam em `angular.json`, `package.json` e `vercel.json`. O arquivo `.vscode/mcp.json` é uma configuração opcional do VS Code para iniciar o servidor MCP do Angular CLI; não é necessário para executar ou publicar as aplicações.

## Fluxos disponíveis

- Customer: `/` → `/unidades` (seleção demonstrativa) → `/cardapio` → `/produtos/:id` (personalização quando há opções) → `/carrinho` → `/checkout`.
- O checkout coleta dados fictícios para a demonstração, salva pedidos no IndexedDB do navegador e simula pagamento aprovado, recusado ou inconclusivo. Nenhuma cobrança real é iniciada.
- Admin: `/` → `/pedidos` (conferência de pagamento aprovado) → `/cozinha` (somente pedidos confirmados); `/financeiro/estornos`, `/substituicoes` e `/auditoria` exercitam estados simulados.
- Os pedidos Customer aparecem no Admin quando ambas as aplicações são abertas na mesma origem do navegador. A atualização entre abas usa IndexedDB e BroadcastChannel; nenhum dado é enviado a serviços externos.

## Preparar e iniciar

Use Node.js compatível com Angular 22 (a versão documentada para este workspace requer Node.js `^24.15.0` ou `^22.22.3`). Na primeira execução, instale as dependências:

```bash
npm install
npm run start:customer
```

Para desenvolver cada aplicação isoladamente, o Admin pode ser iniciado em outro terminal:

```bash
npm run start:admin
```

As aplicações Angular em portas diferentes têm origens diferentes e, por segurança do navegador, não compartilham IndexedDB. Para testar o fluxo completo de criação no Customer e conferência no Admin, use o servidor local combinado:

```bash
npm run start:site
```

Esse comando compila os dois apps e os serve na mesma origem: `http://127.0.0.1:4173/customer/` e `http://127.0.0.1:4173/admin/`. Para alterações com hot reload, será necessário recompilar antes de atualizar o preview.

Os comandos `build:customer`, `build:admin`, `build:ui` e `build:data` compilam cada projeto separadamente. `npm run build:site` compila Customer e Admin para publicação no Vercel.

Execute a suíte de testes com `npm test`. Para servir manualmente os arquivos compilados de Customer e Admin na mesma origem, execute `npm run build:site` e depois `npm run preview:dist`.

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

Os modelos de domínio e serviços compartilhados devem permanecer em `@raizes/data`, enquanto os tokens visuais e componentes genéricos devem ser mantidos em `@raizes/ui`. As regras operacionais e de autorização devem ser implementadas nas respectivas camadas de serviço e funcionalidades, evitando concentrar essas responsabilidades nos componentes visuais.
A versão atual utiliza serviços locais e dados demonstrativos, com persistência de pedidos e notificações administrativas por meio do IndexedDB. A comunicação entre Customer e Admin utiliza BroadcastChannel para notificar alterações entre instâncias abertas na mesma origem, permitindo a atualização dos dados compartilhados no navegador.
Ainda não existe integração efetiva com backend ou banco de dados remoto, autenticação real ou gateway de pagamento. Dessa forma, os mecanismos implementados representam uma arquitetura demonstrativa local, não uma infraestrutura de produção.

## Conteúdo demonstrativo

MockCatalogService, MockLocationService e outros serviços locais fornecem os dados utilizados nos fluxos demonstrativos da aplicação. Preços, disponibilidade, unidades, horários, taxas, prazos, cancelamentos, substituições e reembolsos representam cenários fictícios, e as imagens de produtos ainda utilizam placeholders vetoriais.

Os pedidos e as notificações administrativas são armazenados localmente no navegador por meio do IndexedDB. Quando Customer e Admin são executados na mesma origem, as alterações podem ser comunicadas entre as aplicações utilizando BroadcastChannel. Esse compartilhamento não representa sincronização por servidor e não permite comunicação automática entre dispositivos diferentes.

Existe uma migração inicial de schema e políticas de segurança RLS em supabase/, mas ela ainda não foi aplicada a um projeto Supabase e não está integrada às aplicações Angular.

Os resultados de pagamento são simulados para representar diferentes cenários de processamento, sem comunicação com instituições financeiras ou realização de cobranças reais. Nenhuma das funcionalidades demonstrativas deve ser interpretada como uma operação comercial em produção.

## Referência de produto

Consulte [`../design-system-raizes-do-nordeste-v2.md`](../design-system-raizes-do-nordeste-v2.md) para tokens, princípios, breakpoints, estados, acessibilidade, inventário planejado e decisões pendentes. O arquivo `design-system-wireframes-v1.md` descreve um escopo informativo anterior e foi preservado sem alterações.
