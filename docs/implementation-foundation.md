# B01 — Fundação (checkpoint inicial)

27/12/2026 — branch `chore/monorepo-foundation`.

## Decisões de implementação

- Escopo npm interno neutro `@hackathon/*`, sem oficializar nome comercial.
- Apresentação compartilhada no pacote `packages/presentation` conforme espaço de decisão física previsto pelo ADR-006.
- Organização documental plana em `docs/architecture` para preservar o verificador existente e referências relativas.
- Toolchain inicial: Node 22.24.0 LTS, pnpm 10.34.10, Turbo 2.11.17; versões pinadas candidatas à validação real. Instalação isolada. Sem versões de frameworks consolidadas até validar a combinação em CI.
- CI inicial: gate documental independente com checkout fixado. O lockfile foi gerado no runner por workflow temporário somente leitura, sem commit automático; esse workflow é substituído pelo check permanente de instalação congelada. Ainda não há check agregado ci-required; não proteger main com check inexistente.

## Evidências de aceite

- Repositório público inicializado: confirmado.
- Documentos registrados: 24 hashes conferidos antes da importação; propostas mantidas como propostas.
- Workspace e pacotes: estrutura física inicial; lockfile gerado em runner e validado no job de bootstrap. A instalação congelada no commit seguinte será verificada no CI.
- Next/Expo/Tamagui, testes de produto, regras de imports e proteção main: pendentes. B01 não concluído.

## Referências de versões
- https://nodejs.org/en/blog/release/v22.24.0
- https://github.com/pnpm/pnpm/releases/tag/v10.34.10
- https://github.com/vercel/turborepo/releases/tag/v2.11.17
- https://github.com/actions/checkout/releases/tag/v7.0.1
- https://github.com/actions/setup-node/releases/tag/v7.1.0

## Evidência do primeiro commit
- SHA: 7da0ba39adedba1546d1cc8d6fd478429a686e92.
- [Verificador documental](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52127792753): sucesso, incluindo 20 ADRs, 29 requisitos, 34 tabelas propostas, 14 regras sentinela, 24 hashes e 18 autotestes negativos.
- [Bootstrap pnpm](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52127792660): sucesso; lockfile produzido pelo gerenciador de pacotes, não escrito à mão. O arquivo completo foi extraído do log entre LOCKFILE_BEGIN e LOCKFILE_END e será versionado em commit subsequente.

## Checkpoint dos shells Web e Mobile

- Next.js 16.5.2 (App Router), Expo 58.1.5, Expo Router 58.1.2, React 19.3.0, RN 0.88.2, Tamagui 3.3.3 / config v6, TypeScript 6.0.3. Versões exatas escolhidas no setup com base na matriz SDK e nos resultados de CI, sem alterar ADRs arquiteturais. React/RN alinhados em todas as dependências; Metro alinhado à versão RN. Runtime Tamagui sem o compiler/plugin opcional; Next usa webpack e alias React Native Web. Tela de fundação neutra, não identidade final.
- [Primeira verificação SDK](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52129485181): instalação passou; Expo recomendou atualizar quatro versões. [Segunda verificação SDK](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52147854284): instalação congelada e `expo install --check` passaram; typecheck acusou sintaxe de tokens v3. Correção sem relaxar tipagem. Lockfile gerado pelo pnpm no segundo run, SHA-256 confirmado `7f3882b10201fc513419d692f61a31a296b4993ab9045589dafbecb7372f4dca`.
- ADR-003, ADR-020, índice e registro sincronizados com as revisões mais recentes da Library; ADR-021 parcial, plano e pendências importados da fonte, sem promoção de propostas. Hashes registrados preservados (3 arquivos registrados mudaram na fonte).
- Gates permanentes: instalação congelada, Expo SDK, typecheck, build Web/export bundle Android e smoke HTTP. A exportação JS não prova execução de app Android; ainda falta executar em emulador/aparelho, estruturar os testes, lint/regras de import e gate agregado com main protegida. B01 permanece em execução.
- Referências: https://docs.expo.dev/versions/v58.0.0/ ; https://docs.expo.dev/router/installation/ ; https://tamagui.dev/docs/core/config-v6 ; https://tamagui.dev/docs/core/config-v6-colors ; https://nextjs.org/blog/december-2026-security-release

## Incremento de verificação estrutural (B01)

- `pnpm check:boundaries`: verifica a direção de dependências prevista no ADR-006 em manifests de runtime e fontes TS/JS pela AST TypeScript (incluindo import/export de tipo, reexport, import dinâmico literal e require). Não é uma prova de ausência de dependências transitivas: adicionar revisão de dependências e limites internos ao expandir os módulos.
- `pnpm test:boundaries`: testes positivos/negativos do gate estrutural em Node, inclusive fontes e manifests atuais; não substitui a suíte Jest/RNTL/Cypress prevista no ADR-019. Ambos executam no workflow foundation sem acrescentar dependência ao lockfile.
