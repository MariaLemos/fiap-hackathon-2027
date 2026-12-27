# Hackathon FIAP 2027

Projeto acadêmico CresceDia, Pós Tech Front-end Engineering — Fase 5. Nome técnico do repositório preservado; a tela da fundação ainda não estabelece a identidade visual final (pacote B00 aprovado, integração em B03).

## Estado da fundação

B01 em validação. Shells Next.js e Expo Router consomem o mesmo componente Tamagui e a mesma tela React. Gate agregado `ci-required` exige documentação, frozen lockfile, boundaries, lint, tipos, Jest, RNTL, pgTAP local, build/execução Web e Cypress CT/E2E + axe. O workflow Android compila e instala no emulador para execução Maestro (não equivale à mera exportação JS). Conferir os resultados do SHA a integrar e a proteção PR+check obrigatório da main antes de concluir. Não há deploy ou release.

## Estrutura

- `apps/web`: entradas da aplicação Next.js (App Router).
- `apps/mobile`: entradas React Native/Expo Router.
- `packages/core`: domínio e aplicação independentes.
- `packages/infrastructure`: adaptadores externos (Supabase).
- `packages/ui`: design system universal Tamagui.
- `packages/presentation`: apresentação compartilhada e contrato de navegação.
- `supabase`: migrations, funções e testes do banco local.
- `docs/architecture`: decisões técnicas, propostas, rastreabilidade e verificador.

## Documentação

[Índice de decisões e rastreabilidade](docs/architecture/Indice-Decisoes-e-Rastreabilidade-Hackathon.md) · [Plano de execução](docs/architecture/Plano-Execucao-Hackathon-2027.md).

```sh
python3 docs/architecture/verificar_documentacao_hackathon.py --root docs/architecture --self-test
```

O verificador é obrigatório e não pode ser substituído por regeneração automática de hashes. Para instalar a estrutura atual, use Node 22.24.0 e pnpm 10.34.10: `pnpm install --frozen-lockfile`. O lockfile é único e versionado. Não usar dados reais ou credenciais; nenhum serviço pago está autorizado.

## Desenvolvimento

```sh
pnpm install --frozen-lockfile
pnpm dev:web       # Next.js
pnpm dev:mobile    # Expo (Android/iOS)
pnpm typecheck
pnpm build        # Next.js e export Android JS; não gera APK
pnpm --filter @hackathon/mobile check:expo
pnpm lint
pnpm test:boundaries # Jest: limites e gate negativo
pnpm --filter @hackathon/mobile test:unit # Jest-expo + RNTL
pnpm --filter @hackathon/web exec cypress install
pnpm --filter @hackathon/web test:ct
```

A tela técnica usa `packages/presentation` e `packages/ui`; estilos runtime, sem plugin/compiler Tamagui. Expo Android pode ser iniciado com `pnpm --filter @hackathon/mobile android` quando o emulador estiver disponível. Não há conta EAS nem distribuição pública necessária.

### Validação executável / CI

- Cypress E2E: após `pnpm --filter @hackathon/web build`, inicie `pnpm --filter @hackathon/web start --hostname 127.0.0.1 --port 3000` e execute `pnpm --filter @hackathon/web test:e2e` em outro terminal, com servidor pronto. O CI executa esse fluxo e CT com provider Tamagui real; não exige Cypress Cloud.
- Banco: Supabase CLI 3.8.0 e Docker. Somente stack local descartável, sem credenciais/URL remota. Inicie com `supabase init` se não houver configuração, `supabase start` e `supabase test db --local`. O pgTAP de fundação usa identidades fictícias, transação e rollback; schema e testes do produto vêm em B02+.
- Android: o [workflow](.github/workflows/android-foundation.yml) usa JDK 17, Expo prebuild, Gradle assembleRelease com bundle integrado, emulador API 36 x86_64, instalação, limpeza confirmada do estado e prontidão ADB antes do fluxo Maestro 2.14.0. Para reproduzir a validação, use o mesmo script `scripts/android-foundation-smoke.sh` após gerar o APK, com emulador ativo, CLI Maestro instalado e RUNNER_TEMP apontando para diretório temporário. O APK é exclusivamente artefato interno de teste (não é release de distribuição). Em dispositivo de desenvolvimento, usar Expo conforme comandos acima. Não há necessidade de EAS nem loja.
- [Evidências da fundação](docs/implementation-foundation.md), [PR #1](https://github.com/MariaLemos/fiap-hackathon-2027/pull/1) e [Actions](https://github.com/MariaLemos/fiap-hackathon-2027/actions). O gate de PR não comprova todos os requisitos de domínio, e validação física e acessibilidade manual permanecem previstas no ciclo de implementação/entrega.
