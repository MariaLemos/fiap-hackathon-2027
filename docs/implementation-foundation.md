# B01 — Fundação (checkpoint inicial)

27/12/2026 — branch `chore/monorepo-foundation`.

## Decisões de implementação

- Escopo npm interno neutro `@hackathon/*`, sem oficializar nome comercial.
- Apresentação compartilhada no pacote `packages/presentation` conforme espaço de decisão física previsto pelo ADR-006.
- Organização documental plana em `docs/architecture` para preservar o verificador existente e referências relativas.
- Toolchain inicial: Node 22.24.0 LTS, pnpm 10.34.10, Turbo 2.11.17; versões pinadas candidatas à validação real. Instalação isolada. Sem versões de frameworks consolidadas até validar a combinação em CI.
- CI inicial: gate documental independente com checkout fixado. A geração pontual de lockfile é feita por workflow somente leitura na branch, sem commit automático. Remover esse workflow ao substituir por gate congelado definitivo. Ainda não há check agregado ci-required; não proteger main com check inexistente.

## Evidências de aceite

- Repositório público inicializado: confirmado.
- Documentos registrados: 24 hashes conferidos antes da importação; propostas mantidas como propostas.
- Workspace e pacotes: estrutura física inicial; validação executável pendente.
- Lockfile, Next/Expo/Tamagui, testes de produto, regras de imports e proteção main: pendentes. B01 não concluído.

## Referências de versões
- https://nodejs.org/en/blog/release/v22.24.0
- https://github.com/pnpm/pnpm/releases/tag/v10.34.10
- https://github.com/vercel/turborepo/releases/tag/v2.11.17
- https://github.com/actions/checkout/releases/tag/v7.0.1
- https://github.com/actions/setup-node/releases/tag/v7.1.0
