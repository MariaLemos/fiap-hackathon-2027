# CresceDia — Hackathon FIAP 2027

Projeto acadêmico da Pós Tech Front-end Engineering — Fase 5. Monorepo Next.js/Expo com TypeScript, Tamagui e Supabase/PostgreSQL; Web e Mobile compartilham apresentação e regras de domínio. O nome acadêmico, logo e Manrope foram aprovados em B00.

## Estado da implementação

- B00/B01: identidade aprovada, fundação e CI integradas ([PR #1](https://github.com/MariaLemos/fiap-hackathon-2027/pull/1)).
- B02: fundação do Supabase local e RPC de conectividade Web/Android integrados ([PR #2](https://github.com/MariaLemos/fiap-hackathon-2027/pull/2), [PR #4](https://github.com/MariaLemos/fiap-hackathon-2027/pull/4)). Ambiente de demonstração HTTPS, configuração remota SMTP e validação em aparelho físico continuam pendentes; nenhum deploy realizado neste escopo.
- B03: interface/navegação compartilhada e ativos B00 integrados ([PR #3](https://github.com/MariaLemos/fiap-hackathon-2027/pull/3)).
- B04: família, autenticação e pareamento reais no ambiente local, isolamento e revogação de acesso ([PR #5](https://github.com/MariaLemos/fiap-hackathon-2027/pull/5), [PR #6](https://github.com/MariaLemos/fiap-hackathon-2027/pull/6), [PR #7](https://github.com/MariaLemos/fiap-hackathon-2027/pull/7)).
- B05/B06: convites de responsáveis por confirmação e-mail local/Mailpit e definição/atribuição/recorrência de tarefas integrados e validados localmente ([PR #9](https://github.com/MariaLemos/fiap-hackathon-2027/pull/9), [PR #8](https://github.com/MariaLemos/fiap-hackathon-2027/pull/8)); CI de integração em `9aac34df`, incluindo revisão Copilot e validação real local Web/Android/DB. Entrega real Brevo e ambiente demo não são simulados por Mailpit. B06 já materializa e reconcilia ocorrências elegíveis no horizonte local provisório de 30 dias, preservando snapshots iniciados; a ampliação manual pelo app está implementada. Extensão periódica automatizada (Cron ainda pendente de decisão), confirmação integral de tarefas e carteira são etapas posteriores.
- B07: Meu dia infantil e painel semanal por filho integrados ([PR #11](https://github.com/MariaLemos/fiap-hackathon-2027/pull/11)); leitura autoritativa de snapshots, datas locais, isolamento e estados. [Foundation pós-merge 52546729587](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52546729587), main `aa97d922`, 7/7 jobs.
- B08: execução guiada em ordem, modo foco e relógio visual local integrados ([PR #12](https://github.com/MariaLemos/fiap-hackathon-2027/pull/12)); [Foundation 52573191001](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52573191001/attempts/2), SHA de PR `48435aa0`, 7/7 jobs, Android Maestro 7/7 e pgTAP 136 assertivas por reset (dois resets). Main de integração `1922da19` tem a mesma árvore validada do PR. Etapa concluída não equivale a tarefa finalizada; confirmação e carteira B10, escolhas B09 e pedidos de ajuda/alertas persistidos B16 ainda pendentes. O foco contém orientação de ajuda local (não envia alerta). A política TIMER-01 aprovada está no índice de decisões.

Não confundir gate automatizado com aceitação integral, nem export JS com APK em execução. O emulador Android não é aparelho físico. Não há release distribuído, EAS/Play Store, conta paga ou publicação automática. A matriz de aceite e as pendências verificadas por requisito constam do [processo de qualidade](docs/implementation-quality-process.md#rastreabilidade-do-aceite--auditoria-b00b08). Confira [Actions](https://github.com/MariaLemos/fiap-hackathon-2027/actions), os PRs e o plano de execução para status de cada SHA.

## Estrutura

- `apps/web`: Next.js App Router; `apps/mobile`: Expo Router.
- `packages/core`: domínio/casos de uso independentes.
- `packages/infrastructure`: adaptadores externos Supabase.
- `packages/ui`: design system universal e ativos; `packages/presentation`: telas, providers, navegação e formulários compartilhados.
- `supabase`: migrations, Edge Functions, seeds sintéticos, pgTAP e verificações reais da API local.
- `docs/architecture`: ADRs oficiais, propostas, registro e verificador.

## Desenvolvimento local

Instale Node 22.24.0, pnpm 10.34.10, Docker e Supabase CLI 3.8.0. O projeto versiona um único lockfile, gerado pelo pnpm. Não usar credenciais remotas nem dados reais.

```sh
pnpm install --frozen-lockfile
pnpm check:docs
pnpm lint
pnpm test:boundaries
pnpm typecheck
pnpm --filter @hackathon/mobile check:expo
pnpm --filter @hackathon/mobile test:unit
pnpm --filter @hackathon/web exec cypress install
pnpm --filter @hackathon/web test:ct
```

Para exercitar o app com backend real, [inicie Supabase local](supabase/README.md). Para testes de convite use apenas transport local Mailpit, como o CI (`CRESCEDIA_INVITE_TRANSPORT=mailpit-local` no arquivo não versionado `supabase/functions/.env`). Configure exclusivamente URL/chave publicável local com `python3 supabase/export-local-client-env.py --platform web` ou `--platform android`, conforme plataforma. Não execute `supabase link`, reset remoto, deploy ou seed remoto.

```sh
pnpm dev:web
# outro terminal, emulador ativo:
pnpm dev:mobile
```

A rota `/foundation` e o deep link `fiap-hackathon-2027://foundation` exercitam a tela técnica e o RPC de conectividade. HTTP local é restrito ao loopback/alias 10.0.2.2 do emulador. O aparelho físico/demo exige HTTPS autorizado e configuração separada.

### Testes reproduzíveis

- Backend descartável: `supabase db reset --local` + `supabase test db --local` (repetir para validar migrations/seeds). Em seguida `python3 supabase/check-local.py`, `python3 supabase/check-family-access.py`, `python3 supabase/check-guardian-invites.py`. Esses scripts exercitam Auth, Mailpit, API e concorrência com fixtures locais.
- Web: `pnpm --filter @hackathon/web build` e `pnpm --filter @hackathon/web start --hostname 127.0.0.1 --port 3000`; em outro terminal, após readiness, `pnpm --filter @hackathon/web test:e2e`. O CT usa provider Tamagui real; o E2E usa servidor construído e backend local/axe. Sem Cypress Cloud.
- Android: JDK 17, Expo prebuild, `./gradlew --no-daemon :app:assembleRelease -PreactNativeArchitectures=x86_64` em `apps/mobile/android`; emulador API 36 x86_64 e Maestro 2.14.0. Com backend local configurado, APK gerado, emulador ativo e `RUNNER_TEMP` apontando para um diretório temporário, execute `bash scripts/android-foundation-smoke.sh`. O script instala o APK e percorre fluxos reais com fixtures sintéticos; não é distribuição.
- Para testar somente export de JavaScript Android e build Web: `pnpm build`. Isso não valida app nativo.

### CI e revisão

[Foundation validation](.github/workflows/foundation.yml) roda PR, push para main e disparo manual. Docs e preflight verificam SQL, YAML, contratos explícitos de fixtures/testIDs e fonte/histórico sem segredos; os testes reais Supabase, lint/typecheck, Jest/RNTL, Cypress CT/E2E, build e Android/Maestro vêm depois. O Android é um workflow reutilizável chamado apenas após gates prévios no mesmo SHA. O check obrigatório `ci-required` rejeita dependência falha, cancelada, ausente ou pulada inesperadamente. O disparo manual não realiza deploy. Leia [processo de revisão](docs/implementation-quality-process.md).

[Índice de decisões](docs/architecture/Indice-Decisoes-e-Rastreabilidade-Hackathon.md) · [Plano](docs/architecture/Plano-Execucao-Hackathon-2027.md) · [Fundação](docs/implementation-foundation.md) · [B02 clientes](docs/implementation-b02-client.md) · [B03](docs/implementation-b03.md) · [B04 backend](docs/implementation-b04-backend.md) · [B05 convites](docs/implementation-b05-guardian-invites.md). Acessibilidade manual, segurança e testes de domínio adicionais permanecem critérios do desenvolvimento e entrega.
