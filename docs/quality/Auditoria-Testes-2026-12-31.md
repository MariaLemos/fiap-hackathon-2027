# Auditoria de testes — backend, contratos e otimização do CI

Data: 31/12/2026. Escopo auditado inicialmente em modo somente leitura: main `ba7753c`, B09 PR25, B10 PR26 até `522436a`, PR31 homologação, e candidato de melhorias posteriormente autorizado por Maria. Esta nota registra evidência técnica, não altera a estratégia aprovada no ADR-019/020 nem confirma publicação. Dados de ensaio são fictícios; não há serviços pagos.

## Cobertura e responsabilidade

| Etapa/requisito | Suíte | Cobertura que deve permanecer |
|---|---|---|
| B01/B02, TC/ADR-001/006/019/020 | `foundation_test.sql`, `backend_readiness_test.sql`, `local_backend_test.sql`, Auth/Mailpit | RLS sintético do motor, readiness não privilegiado, seed exato após reset, signup/bloqueio/confirm/login reais |
| B04/ADR-007 | `family_access_test.sql`, `demo_auth_registration_test.sql` (main), `check-family-access.py`, `check-demo-auth.py` (main), Jest family-access | Grants/RLS, HMAC/expiração/rate limit; dois atores HTTP reais, bootstrap, isolamento, pareamento/revogação concorrente, origem anônima/privacidade, troca de identidade e resposta tardia |
| B05/ADR-007/021 | `guardian_invites_test.sql`, `check-guardian-invites.py` | Acesso servidor-only, convite/reenviar/expirar/aceitar via Edge/Mailpit, replay concorrente e revogação sob lock |
| B06/ADR-008/013/017 | `task_definition_test.sql`, `task_reconciliation_test.sql`, `child_avatar_test.sql`, Jest task-definition | Validação, RLS, recorrência/horizonte, snapshots congelados, cancelamento/restauração sem duplicar; contratos UI/DTO |
| B07/ADR-008/013 | `my_day_week_test.sql`, Jest routine-read | Data civil/fuso e semana, família/criança autorizadas, leitura sem mutação, DTO e ordenação |
| B08/ADR-008/011/012 | `guided_task_test.sql`, `check-guided-task.py`, Jest guided-task | Etapas ordenadas, autoria imutável, nenhuma conclusão inventada, corrida real e revogação, temporizador/state em testes de UI |
| B09/ADR-008/013 | `task_choices_test.sql`, `task_overlap_test.sql`, `check-task-groups.py`, novo Jest task-group | Escolha única/ordem, cancelamento histórico/posições, preferência global por responsável e corridas; defesa de wire malformado, identidade do grupo/família, UUIDs duplicados |
| B10/ADR-008/014 | `task_completion_points_test.sql`, `check-task-completion.py`, Jest task-completion, novo check de upgrade | Crédito atômico/idempotente, autorização, autoria, paginação, zero pontos, devolução/retomada, tentativas, lote com transações independentes, preservação de dados preexistentes ao migrar |

O PostgreSQL real e os testes HTTP GoTrue/PostgREST não são redundantes: o primeiro verifica regras/grants/constraints em SQL; o segundo valida autenticação, RPC e lock concorrente com sessões independentes. Jest testa limites do decoder/adapter que SQL e mocks de tela não cobrem. Componentes e E2E Web/Mobile verificam semântica e interação de plataforma; não devem repetir indiscriminadamente todas as combinações de domínio.

Contagens observadas (planos pgTAP, não promessas de cobertura percentual): main 192; B09 acrescenta 74; B10 atualizado acrescenta 87. Ao reconciliar as três árvores, 353 assertions distintas por reset completo; duas execuções não representam 706 casos distintos.

## Tempos observados

PR26 `a9d29d` [run 52992469234](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52992469234): DB 115s (startup 68s, dois resets/pgTAP 27s, HTTP concorrência e Auth ~8s), Jest backend/boundaries 3s, RNTL 35s; Web/workspace 529s (Cypress CT 60s, E2E 318s); Android 1731s (Gradle 557s, Maestro 1047s). Main `ba7753c` [run 53011205837](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/53011205837): DB 106s, resets 22s, RNTL 29s, workspace 464s, CT 63s, E2E 231s. São observações de execuções específicas, sem garantia de duração futura.

PR31 `c0057f4abe2f6df10e873ef730cad0889993ca6c` [run 53007053627](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/53007053627): 82 testes Jest raiz, 71 RNTL, 26 Cypress CT, 17 Cypress E2E e 8 jornadas Maestro. PR26 `a9d29d74952509778818baa01eeb975fe03c9c09`: 87 Jest raiz, 74 RNTL, 31 CT, 18 E2E e 9 jornadas Maestro. Estas contagens descrevem diagnósticos das versões auditadas, não uma medida de cobertura; pgTAP é contado separadamente. Na PR31 a duração de ponta a ponta foi 39m45, Web 10m37, Android 25m51 (Gradle 9m26, emulador/Maestro 14m41). Com paralelismo seguro, expectativa ~29min em runner público R$0; medir resultados reais.

### Interface, acessibilidade e pipeline

A sobreposição entre CT Web/RNTL e E2E é intencional quando cada camada comprova risco distinto: semântica de controles, foco/teclado e roles, área de toque DS de 48, integração de navegação e fluxo real no aparelho/emulador. A suíte de interface não substitui as regras de autorização e integridade do banco. Testes de docs, preflight, scanner e agregado comprovam consistência/configuração/controle de entrega, não comportamento funcional do aplicativo. Cypress com axe não equivale a avaliação TalkBack/leitora de tela física.

Lacunas que continuam explicitamente abertas conforme o estágio: Auth B04 na instância de demo remota e SMTP de produção ainda exigem evidência operacional; Samsung Galaxy S24 físico/TalkBack pendentes; escola, recompensas e ajuda/realtime seguem requisitos futuros, sem inferência de cobertura a partir de suite verde. ADB offline transitório durante boot não constitui automaticamente falha da jornada; desconexão real no meio de fluxo exige investigação. Diagnóstico por categoria fixa sem logs sensíveis, reexecutar apenas job falhado uma vez se houver prova concreta de infraestrutura e sem afrouxar parâmetros. Esperas fixas Web de ~5s são candidatas potenciais, mas não foram demonstradas redundantes nem removidas nesta auditoria.

## Melhorias e aceite

| Prioridade | Mudança | Critério de aceite/estado |
|---|---|---|
| P0 | Paralelizar Android e Web após gates necessários, mantendo `ci-required` agregado | Mesmos gates, nenhum skip indevido, checkout e backend Linux efêmeros independentes; ganho esperado ~8–9min na trilha crítica, medir CI real |
| P0 | B09 decoder/adapter com testes table-driven | Aceitar gaps/colisões históricas válidas, negar DTO/identidade incorretos, duplicação de UUID por caixa; testes locais aprovados, CI após integração |
| P0 | B10.2 falhas independentes, concorrência return/approve e dois retornos | RPC real com idempotência, saldo/ledger reconciliado e feedback/autoria preservados; CI real deve aprovar |
| P0 | Upgrade de B10.2 com schema anterior populado | Runner isolado: reset versão 20261228211000, criar dados via RPC legado, migration up, preservar todos valores antigos, backfill correto e retry sem crédito extra. Manter dois resets limpos + pgTAP. Fixture e SQL validados em PostgreSQL embarcado, inclusive com migração de Auth demo e seed local da main; CLI/Docker e PostgREST reais ainda gate obrigatório |
| P1 | Consolidar B02 Auth/Mailpit no primeiro guardian de B04 | Mesmo signup, bloqueio pré-confirmação, link local, confirmação/login e marcador explícito; script avulso mantido como diagnóstico; CI sem signup duplicado |
| P1 | DTO B07/B08 comparar conjunto exato de chaves, não apenas contagem | Rejeitar campo inesperado/faltante; sem oscilação em timezone/estado; pgTAP local aprovado |
| P2 | Renomear script test:boundaries para test:core com alias e evitar scanner real repetido entre lint/script/Jest | Preservar negativos Jest e ESLint, consolidar três scans reais em um único scan de repositório; ganho pequeno, não bloqueia B10 |
| P2 | Separar assert determinismo reset/seed da segunda suíte completa | Somente após comprovar equivalência; hoje dois resets custam poucos segundos e ficam preservados |
| P2 | Manter probe fundacional RLS separado das métricas de teste de produto | Não confundir motor/infra com autorização real; sem remover testes críticos |

Não usar percentuais arbitrários nem reduzir pgTAP/HTTP por volume; medir por risco, tempo real, e rastrear cenário positivo/negativo, concorrência, autoridade de backend, camada adequada, resultado e versão do código. Melhorias estimadas em 0,5–1,5h por grupo de correções isoladas, sem compra de serviço nem execução extra de CI sem necessidade.

## Checkpoint de entrega B10 — main `f94e34d9a8f5d98f2792e666762169a5fbd44290`

Evidência: [Foundation 53059103935](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/53059103935), 7/7; 381 pgTAP em cada reset (381 distintos), 97 Jest core/fronteiras, 83 RNTL, 52 Cypress CT, 18 Cypress E2E e jornada Maestro B10 aprovada. O log real comprova upgrade com registros, compatibilidade legada, 12 denegações por drift de catálogo/rollback e concorrência HTTP (aprovação/devolução, crédito único, revogação, fronteira entre irmãos, lote independente e retomada de dias anteriores). Não equivale a homologação de dispositivo físico nem à verificação de uma release posterior.

| Requisitos/etapa | Aceite técnico observado | Pendência de operação/escopo |
|---|---|---|
| B05 / PA-06 | Testes SQL e HTTP Edge/Mailpit; convite, aceite, revogação, ator | API REST do Brevo/Edge no ambiente remoto, envio real autorizado |
| B06 / PA-04 | Cadastro/edição/arquivamento, categoria/ícone, dificuldade e valor legado, recorrência e snapshots; UI Web/Android testada | Agendador remoto de geração/recuperação (Cron), homologação física |
| B07 / CR-02, PA-02 | Meu dia, períodos/destaque, calendário, contagens e escopo do filho/família | Homologação operacional da release |
| B08 / CR-03 e parte de CR-05 | Etapas, relógio local (TIMER-01), pausa/retomada/recarga, foco e orientação de ajuda | Pedido de ajuda persistido, alertas e supressão integral dependem de B16 |
| B09 / CR-04 | Uma de três, ordem flexível, preferências, persistência e testes concorrentes | Homologação da release |
| B10 / PA-03, parte de PA-06 e D1 | Aprovação individual/em lote com falhas independentes, autoria, devolução/retomada, carteira e histórico de créditos | Migrations remotas 15/15 verificadas no checkpoint; publicação do SHA final e validação em dispositivo físico ainda independentes. Débito e resgates B11, habilidades/conquistas CR-06/B12 permanecem futuros. |

Mantenha os 29 requisitos do índice (8 CR, 9 PA, 6 AC, 4 TC, 2 ET), mais D1–D4 complementares. AC-01–06 exigem B17/B19 e avaliação manual, não apenas axe; ET-01/02 são gates reais da entrega. B11 deve validar custo/resgate e débito atômico pelo ADR-014 sem alterar o crédito já homologado em B10. A auditoria de componentes encontrou duplicação de receitas de Card, Choice e aparência de links; a correção incremental deve manter as quatro variantes de Button, seleção e divulgação como controles próprios, navegação semântica e a geometria aprovada, com testes Web/Android no SHA candidato.
