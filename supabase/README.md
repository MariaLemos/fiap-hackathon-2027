# Supabase — ambiente local B02

CLI fixada em **3.8.0** (mesma versão do CI), PostgreSQL 17 e Docker. A configuração versionada é exclusiva do desenvolvimento e CI: não possui remotes, credenciais, SMTP externo ou cron. O adaptador Web/Mobile utilizará o mesmo backend; a integração dos clientes será validada separadamente.

## Começar na raiz do monorepo

1. Instale CLI 3.8.0 e Docker pelo caminho suportado para o sistema operacional. Confirme `supabase --version`.
2. Execute `supabase start` (API local 54321; banco 54322; Studio 54323; Mailpit 54324). Não execute `supabase link` ou `db reset --linked` neste projeto de trabalho.
3. `supabase db reset --local` aplica migrations e seed; `supabase test db --local` executa pgTAP. Reset é destrutivo **apenas para o banco local descartável**. Repita para confirmar reprodutibilidade.
4. `python3 supabase/check-family-access.py` cobre, na primeira identidade de teste, o smoke B02 completo (signup, bloqueio pré-confirmação, Mailpit, confirmação e login) e prossegue com RLS/isolamento/concorrência B04. O CI não repete o mesmo signup em `check-local.py`; o script isolado continua disponível como diagnóstico manual rápido. Usa apenas e-mails sintéticos locais, sem SMTP remoto ou credenciais nos logs.
5. O CI também executa `python3 supabase/check-task-completion-upgrade.py` exclusivamente no runner descartável, antes dos dois resets limpos. Aplica o schema anterior a B10.2, cria dados históricos sintéticos via RPC legado, migra localmente sem reset e verifica que submissões, etapas, autoria, decisões e pontos foram preservados. O teste falha fora do runner CI; não executar no banco de desenvolvimento de trabalho.
6. `python3 supabase/check-demo-auth.py` seleciona automaticamente a verificação local pelo histórico exato e testa catálogo e Auth para a linhagem suportada. O CI testa separadamente o catálogo B09 no prefixo explícito (`--stage catalog-b09-prefix`) e depois catálogo/Auth completos do candidato B14 (`--stage auth-b14`), incluindo detecção de drift e recuperação após rollback. Os históricos B10, B05, Cron e B11 têm seus estágios explícitos preservados. O modo padrão não reseta o banco, não aceita histórico parcial/desconhecido e não autoriza deploy remoto.
7. `supabase stop --no-backup` apaga a pilha **local descartável** quando não precisar preservar dados. Para preservar dados do desenvolvimento use `supabase stop`.

O schema `private` não está exposto pela Data API; o seed cria uma tabela de fixtures exclusivamente local, sem dados pessoais, e o teste valida seus grants e os valores restaurados. O probe B01 de duas identidades e anon continua no pgTAP. Não são tabelas nem testes de família B04. A autenticação anônima é habilitada apenas nesta configuração local para futura verificação do pareamento; não habilitar em demo antes dos controles de abuso e RLS aprovados e testados.

## Variáveis públicas e privadas

- Web: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Mobile: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Obtenha apenas URL e public/publishable (ou chave anon legada) do `supabase status` local. Web/emulador iOS: http://127.0.0.1:54321; emulador Android: http://10.0.2.2:54321. Chaves públicas não concedem acesso ao domínio sem autorização. Nunca exponha service role, senha do DB, tokens, segredos Brevo ou HMAC.
- Ambiente demo: exclusivamente Free, URL HTTPS e origem controlada após gates; não confundir com local nem CI. SMTP Brevo no Auth via domínio/remetente validado, TLS e segredo servidor. API REST Brevo para convites pertence a B05. Não usar `db push --include-seed`, `db reset` remoto ou copiar os fixtures locais ao demo. A ativação do Cron exige autorização separada; não provisionar sem aprovação.

B02 não estará integralmente concluído até os clientes, autorização e elegibilidade de demo, release mínimo, smoke real e validação SMTP conforme plano. Nenhuma infraestrutura paga ou remota foi provisionada.

## S1-04: geração prospectiva da rotina (Cron)

- A migration `20261228214000_task_generation_cron.sql` instala apenas o agendador privado e seu estado de execução. Não registra trabalhos nem habilita extensões no ambiente remoto.
- A política aprovada executa uma vez por data local de cada família, a cada hora (IANA): hoje até hoje + 29 dias, sem inventar ocorrências, pontos ou aprovações passadas. A fila limita 20 famílias por execução, em ordem de antiguidade de tentativa, com `FOR NO KEY UPDATE SKIP LOCKED`. Famílias ocupadas permanecem elegíveis; falhas registradas são tentadas novamente após 55 minutos. Autorizações B09 são consultadas, nunca criadas/retiradas pelo agendador.
- A CI descartável PostgreSQL 17 deve provar a concorrência com uma edição real de responsável, o trabalhador pg_cron e o contrato do trabalho horário. O teste verifica apenas o alvo local e não aceita credenciais/links remotos. Se a extensão/worker estiver indisponível, a prova falha, não simula sucesso.
- Depois da validação e de autorização **separada** para ativar no ambiente alvo, a operação revisada está em `supabase/ops/activate-task-generation-cron.sql`: proprietário e banco `postgres`, horário `0 * * * *`, comando `select private.run_task_generation();`. Divergências existentes são erro, nunca sobrescritas. A ativação não faz parte de `supabase db push`.
- Monitoramento privado: agregue `private.task_generation_schedule.last_result` (`success`, `overlap_conflict`, `busy`, `failed`) e idade de `last_attempt_at`/data local bem-sucedida; confira `cron.job_run_details`. Um trabalho que executou com sucesso pode ter isolado famílias com falhas, por isso o estado privado é necessário. Não publique IDs nem mensagens SQL cruas. Pausar apenas o trabalho nomeado por operador autorizado; uma recuperação volta da data local atual, nunca preenche a lacuna passada.


## B11: recompensas e movimentações assinadas (candidato)

- Depende da linhagem Cron exata em 17 migrations. A candidata `20261228215000_rewards_redemptions.sql` será a 18ª somente após confirmação dessa base. Não aplicar no remoto por este documento.
- O schema usa RLS e RPCs autenticados para catálogo, resgates e entrega. Crédito B10 (ocorrência positiva) e débito B11 (resgate negativo) têm origem única e exclusiva. O histórico e a carteira são transacionais; oferta editada/arquivada não altera snapshots. Não há bônus/estorno neste bloco.
- No runner descartável PostgreSQL 17: preservar o upgrade populado B10 sem reset, verificar os créditos legados e executar um resgate sobre o saldo histórico; rodar resets/pgTAP duas vezes; `python3 supabase/check-reward-redemptions.py` para operações e concorrência real HTTP; `python3 supabase/check-demo-auth.py --stage auth-b11` para catálogo, drift e Auth completos. Sem substituição dos testes anteriores. Os scripts de CI rejeitam ambiente remoto.
- Publicação exige revisão e CI 7/7, migration exata separadamente autorizada após dry-run, verificação do inventário e catálogo 18/18 e readiness; Web/Android e regressões visuais/fluxos reais têm aceite próprio. Não resetar/seed remoto, não expor chaves administrativas nem usar dados reais nos fixtures.


## B14: agenda escolar (candidato)

- Migração provisória `20261228220000_school_events.sql`, somente após a linhagem exata de 18 migrations B11/Cron; confirmar ordem e hashes antes do PR. Agenda de compromissos, sem tarefas, sugestões, grade, pontuação ou movimentação de carteira; a etapa B15 é independente.
- Duas tabelas RPC-only, RLS sem leitura/escrita direta de anon/authenticated; RPCs autenticadas com vínculo familiar, autoria imutável, data local/hora opcional, lock da família, idempotência de criação, versão otimista e cancelamento lógico. Listagem paginada em até 31 dias, redigindo participantes alheios para a criança.
- O catálogo B14 exige 19/19 e sete novos grupos de invariantes (tabelas/grants, chaves, functions/restrições, triggers, índices, colunas, checks com agrupamento preservado), além dos contratos históricos. Validar em PG17 descartável, testes de drift e upgrade populado, HTTP local, pgTAP e CI completo; os self-tests offline não provam deparse, grants ou comportamento real.
- Publicação requer migration exata autorizada após CI verde e dry-run 18→19; verificar catálogo, histórico e readiness antes do deploy. Não executar reset/seed remoto nem ativar Cron por essa etapa. Web/Android e homologação visual têm gates separados.
