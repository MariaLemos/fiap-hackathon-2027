# ADR-020 — CI/CD e controle de qualidade

- **Status:** Aceito
- **Data:** 27/12/2026 (America/Sao_Paulo)
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** GitHub Actions como orquestrador único de CI e entrega automatizada após autorização explícita de release; gate documental e testes obrigatórios. EAS Build é opcional e não exigir distribuição pública Mobile; provedores de hospedagem e ambientes ainda pendentes.
- **Decisões relacionadas:** ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-007, ADR-011, ADR-013 a ADR-019; diretriz de avaliação e controle de consistência. Ambientes e provedores de deploy permanecem em avaliação.
- **Requisitos:** TC-03 e TC-04; preservar TC-01/02 e todos os aceites CR/PA/AC.
- **Escopo:** pipeline do monorepo; não selecionar/instalar versões de dependências, criar credenciais, publicar ou alterar o produto sem aprovação.

## Contexto

O enunciado exige testes, CI/CD, boas práticas e repositório público. A estratégia aceita no ADR-019 usa Jest, Cypress CT e E2E Web, pgTAP/integração Supabase, React Native Testing Library e Maestro Android; axe complementa testes e checagens manuais. Workspaces pnpm + Turborepo, Next, Expo e UI universal são decisões vigentes. A documentação possui gate próprio já validado, que também deve ser executado no pipeline. O desenvolvimento é individual com apoio de IA, e prazo 29/01/2027.

## Critérios antes da comparação

1. Eliminatórios: executar testes da stack, banco Supabase local isolado, builds e gate documental; separar secrets de workflows não confiáveis; evidência verificável do CI/CD.
2. Preferenciais: esforço de configuração/manutenção, integração com GitHub (entrega obrigatória), custo previsível sem contratação, Android real/emulador, diagnóstico de falha, tempo de execução e portabilidade.
3. Não é requisito publicar iOS em loja, contratar nuvem de testes, rodar toda a suíte nativa a cada commit, nem impor cobertura percentual arbitrária.
4. A avaliação é documental e estimativa de engenharia, não benchmark nem build executado.

## Alternativas consideradas

| Critério | GitHub Actions | CircleCI | GitHub Actions + Expo Workflows para testes nativos |
|---|---|---|---|
| Integração GitHub / PR | Nativa, checks e proteção de branch | Integração por VCS/App e checks | GitHub central com segundo pipeline e correlação de SHA |
| Banco local / pgTAP | GitHub runner Linux + Docker; exemplo oficial Supabase | Runner/machine com Docker; configuração própria; CLI portável | GitHub para banco/testes; Expo Workflows é especializado em mobile |
| Cypress e Jest | Cypress possui integração documentada; scripts pnpm portáveis | Suporta execução de scripts/container; setup próprio | GitHub para Web e TS |
| Android/Maestro | GitHub-hosted Linux suporta aceleração Android oficialmente; instalar e configurar SDK + CLI conforme versões | Ambiente Linux/machine e configuração do SDK/emulador; suporte concreto da combinação ainda não testado | Expo tem job de build e Maestro documentado; integração e quota adicionais; API de teste isolada precisa ser acessível ao emulador remoto |
| Custo | Runners padrão hospedados gratuitos em repositórios públicos; storage/limites separados | Créditos gratuitos limitados; consumo por classe de runner | Quota Expo de 60 min Workflows no plano Free consultado, além de builds e fila; GitHub continua necessário |
| Segurança | Permissões mínimas, PRs sem credenciais de deploy, ambiente release confiável | App, contextos/segredos e regras de acesso próprios | Credenciais e configuração em 2 serviços; mais superfícies |
| Manutenção | Um orquestrador e scripts portáveis; manter toolchains | Novo serviço, configuração de contexto e quotas | Menos setup específico do Android, mas dois fluxos a reconciliar |
| Trabalho inicial estimado, excluindo escrever os testes do produto e deploy | 4–7 h engenharia + 3–6 h integração Android | 5–9 h + 3–6 h Android | 5–8 h + 2–4 h Android e integração ambiente de teste remoto |

As faixas são ordens de grandeza; equivalem a configuração, integração e correções usuais, não tempo de dedicação de Maria e não garantia. Vantagens do CircleCI (classes de recursos, paralelismo, ecossistema) e do Expo Workflows (jobs nativos prontos) são legítimas. Nenhuma incompatibilidade geral foi demonstrada. GitHub é preferido pela integração com repositório obrigatório e porque o caso de Android pode ser executado em runner padrão, mantendo isolamento do banco e apenas um orquestrador. A diferença de esforço do Android pode variar; se a execução normal revelar limitações significativas, reconsiderar só o job nativo, sem trocar Cypress ou arquitetura.

## Decisão

**GitHub Actions como orquestrador único para CI e entrega controlada, aprovado por Maria em 27/12/2026.** Complemento aprovado em 27/12/2026: EAS Build é opcional, fora do caminho crítico; não exigir distribuição pública Mobile ou APK de distribuição. Manter a execução e os testes Android com Maestro no CI, além da validação de demonstração em emulador/aparelho físico e evidência em vídeo. Integração futura de EAS Build como executor especializado, se necessária, permanece condicionada à revisão de escopo; não é aprovação do provedor. Não utilizar CircleCI ou Maestro Cloud como dependência inicial. Expo Workflows pode substituir o job nativo se houver evidência concreta de menor esforço/risco, após avaliar isolamento e quota. Não executar spike separado.

### Fluxo

| Evento | Pipeline | Gate |
|---|---|---|
| Pull request | Check docs, lockfile, lint, typecheck, Jest/RNTL, pgTAP/API, build Web, Cypress CT/E2E Web + axe | Obrigatório; resultado agregado estável `ci-required` |
| Push para main | Revalidação de todos os gates de PR no commit final | Obrigatório; não publica sozinho |
| Workflow dispatch em main, release | Reexecutar gates do mesmo SHA (ou depender de execução verificada inequívoca do mesmo SHA); Android/Maestro; preparar release | Bloqueia a promoção se falha; sem checkout de código de fork ou branches arbitrárias |
| Promoção controlada | Pipeline release autorizado por Maria, com migrations, Web, execução/testes Mobile e smoke de demo | Só depois de sucesso dos gates; sem publicação em loja como requisito |

A decisão usa continuous integration + continuous delivery: a etapa de entrega é automatizada depois de um disparo explícito. Assim não publica mudanças incompletas ou deploy/migrations em paralelo. Se optar por deploy contínuo automático no futuro, avaliar necessidade.

### Jobs e comandos de contrato

Comandos são contratos planejados (scripts serão implementados no monorepo); nomes físicos finais podem ser refinados sem mudar responsabilidade.

1. **Documentação:** executar `python3 verificar_documentacao_hackathon.py --root docs/architecture --self-test` (ou local equivalente contendo os documentos e registros). O gate falha se ADR/índice/hash/sentinela inconsistente. Manter arquivo de verificação e JSON no Git junto aos ADRs, com atualização revisada no mesmo PR; não regenerar registro para mascarar falhas.
2. **Instalação e estáticos:** checkout e Node/pnpm fixados, `pnpm install --frozen-lockfile`, lint, typecheck e regra de imports (core não importa apresentação/infra). pnpm store e binários de frameworks podem ser cacheados. Testar resolução em ambos.
3. **Jest e RNTL:** executar domínio, aplicação, hooks/integração TS e comportamentos nativos; sem duplicar regras do core em toda superfície.
4. **PostgreSQL e integração:** Supabase CLI fixado e local efêmero em Docker, apply/reset migrations + seeds fictícios, pgTAP, integração autenticada/concorrrente. Não ligar CLI a produção; validar host/ref antes do reset. TypeScript types gerados e diff verificável. Testes de autorização executam como perfis normais, nunca só service role.
5. **Web:** build real com env do banco local; Cypress CT com provider Tamagui e montagem adequada; Cypress E2E em app executável + API local, axe seletivo, cenários de autenticação, aprovação, pontos e eventos. Não esconder erros em mocks. Iniciar app e aguardar readiness HTTP, sem sleeps arbitrários. Cypress npm pacote e binário pinados.
6. **Android:** runner Linux, SDK/JDK/Gradle e Maestro pinados; gerar artefato testável com JS bundle incluído (ou Metro controlado no runner para development build), emulator com aceleração, instalar e executar fluxos de maior risco em banco local isolado. Emulador usa endpoint do host (ex.: 10.0.2.2), com configuração HTTP restrita somente ao teste; release HTTPS. Submissão, logs/relatórios e falhas assumidas como reais; não considerar teste EAS remoto equivalente sem validar conectividade/isolamento. Executar por release e sob demanda nas mudanças nativas relevantes; RNTL obrigatório em PR. A configuração será validada durante fundação normal.
7. **Gate agregado:** publicar status único estável, sempre avaliar dependências — falha, cancelled ou skipped inesperado deve falhar. Evitar workflow-level paths-ignore que deixe check obrigatório sem resultado; inicialmente não filtrar jobs, revisar depois de medir. Nome do job protegido não se confunde com outro workflow.
8. **Entrega:** workflow separado, somente main/SHA revisado; versionar artefatos/URL e notas, executar migração aditiva e publicar Web conforme a futura decisão de hospedagem/ambientes, validar execução Mobile e documentar evidências do SHA; APK de distribuição é opcional, nunca gate de entrega. Smoke do backend/fluxos críticos, sem dados reais.

### Cache, segurança e operação

- Conforme ADR-004, não reaproveitar resultados de pgTAP, API/concorrência, Cypress E2E ou Maestro; declarar entradas de lint/typecheck/build e cache do pnpm sem segredos. Testes unitários determinísticos podem ter cache corretamente chaveado, preferir executar de novo inicialmente. Nenhum cache deve permitir pular docs gate, conter tokens ou exportar dados.
- Usar GitHub-hosted padrão, toolchain estável fixada no lockfile/manifest; actions de terceiros em SHA completo revisado, permisos de GITHUB_TOKEN nível mínimo (contents: read por padrão). Atualização deliberada de versões. Não armazenar credenciais no repositório, nos logs ou artifacts, nem usar `pull_request_target` com código não confiável.
- Checkout de PR não usa secrets de produção nem executa deploy; integração local recebe chaves descartáveis/conhecidas do ambiente efêmero, jamais as do demo. Secret scanning/grep de padrões e revisão de arquivos ignorados; não colocar dados de crianças, capturas reais ou tokens nos relatórios. Usar seeds fictícios.
- Main protegida por status obrigatório e PR (sem exigir reviewer externo, pois o time é de uma pessoa; impedir push direto/bypass normal). Separar credenciais por ambiente, restringir branch de release, concorrência serializada de deploy. Workflow release não consome artifacts de execução de PR não confiável. Permissões requeridas de tokens de providers serão mínimas e verificadas na configuração.
- Configurar timeouts por job, artifacts de diagnóstico apenas com dados de teste; retenção curta (proposta 7 dias; evidências da entrega preservadas no repo/README e vídeo; APK de distribuição não obrigatório). Android logcat e screenshots apenas em falha sintética. Métricas de tempo e avisos de quota. Cancelar PR obsoleto, não cancelar release em meio a migration.
- Não é proposto percentual de cobertura artificial; exigir invariantes críticos de autorização/concurrency e E2E mínimos. Acessibilidade manual Web/Mobile continua aceitação, não apenas axe.

## Justificativa

GitHub é exigido na entrega; Actions reduz ferramentas, tem suporte oficial para integração Cypress/Supabase e runner Linux acelerado para Android. EAS Build separa distribuição binária de testes, mas não será exigido pela estratégia Mobile aprovada. A alternativa híbrida Expo Workflows é válida, sobretudo se trabalho de emulador se mostrar problemático, mas adiciona quotas e configuração de comunicação com API isolada. O requisito de controle das revisões e o prazo favorecem um pipeline centralizado e simples.

## Consequências

- Positivas: documentação obrigatoriamente checada, checks reproduzíveis, revisão antes de deploy, logs correlacionados ao SHA, proteção de credenciais.
- Negativas: tempo de CI e toolchain Android; jobs separados e paralelos onde independente, execução seletiva nativa, cache seguro medido. Limite: não foram implementados YAML, scripts, branch protections, builds, testes de aplicação nem secrets. A execução será testada na fundação; o verificador documental existente já foi executado e aprovado, mas ainda não está ligado ao Git.

## Verificação da decisão

- PR propositalmente quebra ADR, teste unitário, pgTAP e E2E em ações representativas: check obrigatório falha, main não é atualizada e release não roda.
- Instalação limpa no runner e dois apps consumindo packages; doc gate funciona a partir de raiz indicada; Cypress monta Tamagui e executa sessão em navegador.
- Banco de CI realmente local, autorização de dois perfis testada; tentativa de credencial/host de demo em job de reset é bloqueada.
- Android inicia no runner, Maestro executa dispositivo virtual e apresenta resultado, sem depender de computador pessoal.
- Workflow release valida SHA de main, gates do mesmo SHA, migrations e smoke; fork/branch não confiável não acessa segredos.
- Registrar endpoints, commits e evidências (não tokens). Verificação de acessibilidade manual em ambas plataformas antes da entrega.

## Registro da aprovação e impacto documental

Aprovação dada por Maria em 27/12/2026, em resposta à confirmação explícita do GitHub Actions como orquestrador com publicação automatizada mediante autorização de release. A proposta de 26/12 foi promovida sem alterar as alternativas e critérios de avaliação. ADR-004, ADR-019, diretriz, índice e registro são complementados nesta mesma revisão. O CI ainda não foi configurado ou executado. Na aprovação original nenhum provedor de deploy, SMTP, domínio ou serviço pago foi aprovado. Posteriormente, em 27/12/2026, e-mail e estratégia Mobile receberam aprovações parciais separadas; hospedagem Web, ambientes e agendamento permanecem pendentes. Não houve mudança no modelo relacional, nos frameworks, design system, produto ou testes aprovados.

## Referências consultadas em 26/12/2026

- GitHub Actions billing: https://docs.github.com/en/actions/concepts/billing-and-usage
- GitHub runners (aceleração Android): https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- Branch protection: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
- GitHub secure use: https://docs.github.com/en/actions/reference/security/secure-use
- Cypress CI: https://docs.cypress.io/app/continuous-integration/github-actions
- Supabase CI e testes: https://supabase.com/docs/guides/deployment/ci/testing ; https://supabase.com/docs/guides/local-development/testing/overview
- CircleCI planos e créditos: https://circleci.com/docs/guides/plans-pricing/plan-overview/ ; https://circleci.com/pricing/
- Expo Workflows e Maestro: https://docs.expo.dev/eas/workflows/introduction/ ; https://docs.expo.dev/eas/workflows/examples/e2e-tests/ ; https://expo.dev/pricing ; https://docs.maestro.dev/maestro-cli
