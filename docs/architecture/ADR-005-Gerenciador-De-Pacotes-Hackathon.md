# ADR-005 — Gerenciador de pacotes

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** utilizar pnpm como gerenciador de pacotes do monorepo.
- **Decisões relacionadas:** ADR-002 — Framework Web; ADR-003 — Framework Mobile; ADR-004 — Organização do repositório e orquestração de tarefas.

## Contexto

O projeto utilizará um monorepo com Workspaces e Turborepo, contendo uma aplicação Next.js, uma aplicação React Native com Expo e pacotes TypeScript compartilhados. O gerenciador de pacotes deve oferecer suporte a Workspaces, instalações reproduzíveis, resolução de dependências compatível com as duas plataformas e mecanismos para identificar ou tratar conflitos.

O prazo de entrega é 29/01/2027, portanto devemos evitar troubleshooting desnecessário e escolher uma ferramenta que favoreça fronteiras explícitas entre os pacotes sem impedir ajustes de compatibilidade com bibliotecas nativas.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| npm | Workspaces integrados, ampla compatibilidade e instalação convencional com node_modules. | Conflitos de peer dependencies podem bloquear instalações; o hoisting pode mascarar dependências não declaradas. Alternativa viável. |
| Yarn Classic | Workspaces, experiência prévia no projeto anterior e resolução frequentemente tolerante a conflitos de peer dependencies, emitindo avisos. | Não instala automaticamente peers ausentes da mesma maneira que pnpm; hoisting pode mascarar dependências não declaradas. |
| Yarn moderno | Workspaces, diferentes estratégias de instalação e mecanismos de controle de dependências e compatibilidade. | Requer escolha e validação da estratégia de resolução, especialmente com Expo. A configuração adicional não oferece vantagem decisiva para este projeto. |
| pnpm | Workspaces, armazenamento eficiente, instalação isolada por padrão, resolução automática de peers quando compatíveis, ferramentas explícitas para diagnosticar/ajustar dependências e opção de hoisting. | A instalação isolada pode revelar problemas em bibliotecas com dependências não declaradas, especialmente no ecossistema nativo; exige validação da integração com Expo. **Escolhida.** |

## Decisão

Adotar **pnpm** como gerenciador de pacotes único do monorepo.

- Definir os Workspaces em `pnpm-workspace.yaml` e manter `pnpm-lock.yaml` versionado como lockfile único.
- Fixar a versão do pnpm utilizada pelo projeto, em momento posterior, de forma compatível com as versões de Node.js, Next.js, Expo e Turborepo adotadas.
- Priorizar a instalação isolada, utilizando uma versão do Expo que ofereça suporte a essa estratégia, e validar ambas as aplicações no início do desenvolvimento.
- Se uma biblioteca essencial ou ferramenta nativa apresentar incompatibilidade comprovada com a instalação isolada, configurar `nodeLinker: hoisted` no `pnpm-workspace.yaml` como alternativa, sem substituir pnpm.
- Declarar explicitamente as dependências e peer dependencies de cada pacote, em vez de depender de módulos disponíveis acidentalmente pela estrutura de instalação.
- Usar a resolução automática de peers compatíveis e analisar os avisos de conflitos; não presumir que uma instalação bem-sucedida garante compatibilidade em runtime.
- Utilizar ferramentas como `pnpm why`, `overrides`, `packageExtensions` e `peerDependencyRules` somente quando necessário, preferindo atualizar ou alinhar as dependências antes de criar exceções.
- Utilizar instalações reproduzíveis no CI/CD, com o lockfile versionado e sem atualizações implícitas (`pnpm install --frozen-lockfile`).

## Justificativa

1. **Organização de monorepo:** pnpm possui suporte nativo a Workspaces e vinculação de pacotes internos, alinhado ao ADR-004.
2. **Dependências explícitas:** a instalação isolada reduz o risco de um pacote utilizar dependências que outro pacote disponibilizou por hoisting, o que favorece a manutenção de limites claros. Essa característica complementa, mas não substitui, regras arquiteturais de imports.
3. **Resolução de dependências:** pnpm pode instalar peers obrigatórios ausentes quando existem versões compatíveis e possui mecanismos para diagnosticar conflitos e configurar exceções específicas. Conflitos de versões irreconciliáveis ainda podem exigir ajuste manual.
4. **Compatibilidade:** Expo documenta suporte a instalações isoladas a partir do SDK 54 e oferece a opção de instalação com hoisting para dependências nativas que não funcionem com isolamento. Next.js e Turborepo integram-se ao ecossistema de Workspaces.
5. **Previsibilidade:** o lockfile único e a versão fixada do gerenciador favorecem o desenvolvimento e a CI/CD reproduzíveis.
6. **Eficiência:** o armazenamento compartilhado de pacotes pode reduzir a duplicação no sistema de arquivos. Não se pressupõe um ganho de desempenho específico sem medições.

## Consequências

### Positivas

- Gerenciamento centralizado dos pacotes e dependências.
- Melhor visibilidade de dependências não declaradas quando utilizado o modo isolado.
- Resolução de peers com mecanismos configuráveis de diagnóstico e tratamento de exceções.
- Integração com o grafo de tarefas do Turborepo.
- Instalações reproduzíveis e potencial redução de uso de armazenamento.

### Negativas e mitigação

- **Compatibilidade de módulos nativos:** validar a aplicação Expo e os pacotes compartilhados em ambiente Mobile desde a fundação do projeto; usar hoisting caso seja tecnicamente necessário.
- **Versões incompatíveis de React ou React Native:** alinhar as versões às exigências dos frameworks; investigar instâncias duplicadas e testar as aplicações, evitando forçar versões sem verificar compatibilidade.
- **Avisos de peer dependencies:** investigar conflitos antes de suprimí-los; preferir exceções específicas, justificadas e testadas, em vez de desativar verificações globalmente.
- **Limites de isolamento:** se o hoisting se tornar necessário, reforçar a declaração de dependências e os limites de importação por configuração e testes.
- **Mudança de ferramenta:** documentar comandos de desenvolvimento, instalação e validação no README, evitando a coexistência de múltiplos lockfiles e gerenciadores.

## Verificação da decisão

- A instalação na raiz deverá resolver os Workspaces com um lockfile único.
- Web e Mobile deverão compilar ou executar com as versões de dependências escolhidas.
- Os pacotes compartilhados deverão ser consumidos apenas mediante dependências declaradas.
- Os comandos Turborepo deverão funcionar com o workspace pnpm.
- O ambiente Mobile deverá ser validado com a estratégia selecionada de resolução de dependências; caso seja necessário habilitar hoisting, a justificativa será registrada.
- A CI deverá reproduzir a instalação a partir do lockfile sem atualização implícita.

## Referências

- FIAP. *Princípios e Padrões de Arquitetura em Frontend — Aula 6: Comparativo de Arquiteturas Frontend*, pp. 8–9 (ADRs e registro de trade-offs).
- ADR-002, ADR-003 e ADR-004.
- [pnpm — Settings, versão 10.x](https://pnpm.io/10.x/settings)
- [npm — Workspaces](https://docs.npmjs.com/cli/using-npm/workspaces/)
- [npm — Config](https://docs.npmjs.com/using-npm/config/)
- [Yarn — Workspaces](https://yarnpkg.com/concepts/workspaces)
- [Yarn — Node.js linkers](https://yarnpkg.com/concepts/node-linkers)
- [Expo — Work with monorepos](https://docs.expo.dev/guides/monorepos/)
- [Expo — create-expo-app](https://docs.expo.dev/more/create-expo/)
