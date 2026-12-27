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

## Infraestrutura B01 ampliada (em validação)

- ESLint 9.39.5 e typescript-eslint 8.77.0; Jest 30.5.2 (versão esperada pelo Expo SDK 58, constatada pelo gate) com os casos positivos/negativos de direção de dependências. Jest-expo 58.0.18/RNTL 14.1.1 montam UI real com provider e testam interação; não confundem renderização de teste com dispositivo nativo.
- Cypress 15.21.2, CT sobre a tela compartilhada e mudança de tema, E2E sobre servidor Next construído, axe sobre a página real. Não há Cypress Cloud.
- Supabase CLI 3.8.0 somente local e efêmero; teste pgTAP transacional com duas identidades sintéticas e anon, sem tabela de produto/migrations reais. B02 adicionará schema, seeds, autorização e concorrência do produto.
- Android: ID interno com.hackathon2027.app, prebuild e assemble APK para execução no emulador do runner com Maestro 2.14.0 (checksum da distribuição verificado). O APK de teste não é distribuição pública. Nenhum serviço de cloud EAS contratado.
- Gate agregado ci-required avalia docs, workspace, native-unit e database com todos os resultados; falha em dependência ausente, cancelada, falha, skip ou estado inesperado. O workflow Android separado constitui evidência adicional obrigatória para fechar B01; o ADR-020 mantém execução Android por release/mudanças relevantes depois da fundação.
- Não declarar aprovação destes gates até conferir os runs do SHA correspondente. Proteção main deve exigir ci-required e PR; não exigir reviewer externo. A API de leitura de branch protection respondeu 403 pela integração, logo configuração efetiva ainda não confirmada.

- Checkpoint nativo: SHA fed3f2f chegou ao build CMake mas `expo-modules-core` encontrou Worklets 0.15.0 auto-resolvido e exigiu `WORKLETS_STABLE_API_TARGET`. O `bundledNativeModules.json` da versão Expo 58.1.5 prescreve Worklets 0.13.3, Reanimated 4.7.1 e Gesture Handler ~3.3.0. Os três já estavam transitivamente presentes; pinamos os módulos nativos compatíveis explicitamente (0.13.3/4.7.1/3.3.0) e aplicamos overrides uniformes para o grafo de workspaces. Não definimos macro de C++ artificial nem removemos testes; validar Expo check, build real e Maestro.

## Evidência de CI e execução nativa (27/12/2026)

- SHA `9bdf5a07c7150538f756271120b62ac285ce9814`: [ci-required](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52163412681) verde, com documentação, instalação congelada, Expo SDK, lint/typecheck, Jest 30/30 (limites e estados negativos do gate), RNTL 1/1, pgTAP local 4/4, build/smoke HTTP Web, export Android JS e Cypress CT/E2E (1 cenário cada; axe no E2E). Uma versão intermediária demonstrou também falha real do gate agregado quando o job workspace falhou por incompatibilidade Jest/Expo ([run](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52161942718)).
- No mesmo SHA, [Android](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52163412682) compilou o APK release com bundle integrado, iniciou emulador API 36 (x86_64) e instalou o APK com sucesso, mas não completou o fluxo. O artefato de diagnóstico registra `launchApp` falhando durante a limpeza de estado com `Command failed (host:transport:emulator-5554): device offline`; o logcat contém encerramento e reinício de conexão adbd imediatamente antes do erro. Nenhuma asserção da UI chegou a executar. Isso não valida o app Android.
- Para eliminar a corrida de inicialização/limpeza de estado, o script CI faz pré-verificação de ADB e gerenciador de pacotes por seis amostras consecutivas, instala o APK, limpa o app recém-instalado com `pm clear` e exige saída Success, confirma novamente a conexão estável antes do Maestro, preservando as quatro verificações de UI e sem retry de asserções. Sem produto, distribuição ou mudança de versão. O próximo run deve validar essa hipótese; main continua pendente de verificação de proteção.
