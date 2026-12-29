# Plano de execução e backlog priorizado — Hackathon FIAP

**Data de referência:** 26/12/2026 (BRT). **Atualização:** 27/12/2026 — branding explicitamente incluído a pedido de Maria; CresceDia definido para o uso acadêmico, logo dos três brilhos e tipografia Manrope aprovados por Maria às 14h48 BRT; pacote de marca B00 validado às 14h51. ADR-020 aceita; pipeline integral ainda pendente. **Restrição de orçamento confirmada:** R$ 0 para serviços, infraestrutura e assinaturas; considerar no máximo um domínio próprio opcional após o branding e aprovação do preço, sem compra autorizada. **Subdecisão de e-mail aprovada:** Brevo Free, SMTP no Supabase Auth + API REST HTTPS das Edge Functions para e-mails do domínio; configuração não iniciada. **Subdecisão Mobile aprovada:** executar e validar em emulador/aparelho físico, demonstrar em vídeo, manter Maestro e GitHub Actions; distribuição pública, lojas e cadastro de distribuição fora do escopo; EAS Build/APK de distribuição opcionais. **Web/ambientes aprovados (reafirmação em 27/12/2026):** Vercel Hobby acadêmico e Supabase local dev/CI + único remoto Free exclusivo de demo se houver vaga; R$0, sem domínio pago, upgrade ou auto-deploy; provisionamento e gates pendentes. Agendamento permanece proposta. **Prazo:** 29/01/2027. **Meta interna sugerida:** release candidate em 24/01 e entrega até 27/01. **Status:** plano de trabalho e estimativas preliminares; condicionado à aprovação das propostas técnicas em aberto e à capacidade real de execução. Não altera ADRs aceitas, não é promessa de prazo, não representa progresso de código já feito.

## 1. Direção e ordem das entregas

Desenvolver por fluxo vertical, não por aplicação inteira: cada caso de uso começa com contrato/teste, implementação de dados e domínio, interface universal Tamagui, adaptadores de entrada Next/Expo, teste e demonstração nas duas plataformas. Não desenvolver Web completa para depois duplicar Mobile. Ajustes por plataforma restritos à infraestrutura/entrada, navegação, storage e comportamento nativo necessário. Sem spike separado; risco de compatibilidade será resolvido na fundação real com exact versions, lockfile, build e testes iniciais.

**Base acadêmica:** enunciado de fase 5, pp. 3–6; os 29 códigos são os IDs de rastreabilidade do índice vigente. **Diferenciais já aprovados** são sinalizados como D1 auxílio adulto, D2 grade/sugestões, D3 temas lúdicos, D4 bônus de habilidade. Nenhum deles foi excluído. Todos os requisitos oficiais são P0; D1 a D4 são P1 com escopo preservado e execução integrada ao módulo correspondente, não descartáveis sem revisão da usuária. Branding B00 é demanda de produto expressa em 27/12, classificada P1 com execução antecipada para orientar B03; não constitui quinto diferencial funcional nem novo requisito acadêmico. P2 é somente eventual polimento não obrigatório (não estimado).

## 2. Backlog — dependências, estimativa e aceite verificável

Horas de engenharia efetiva (faixa otimista/conservadora, não benchmarks e não tempo exclusivamente humano). Cada item inclui testes básicos e revisão em ambas as plataformas quando aplicável. As validações cruzadas de release não duplicam o desenvolvimento de testes; são execução, correções e evidências.

| ID | Prioridade | Entrega | Dependências | Requisitos/diferenciais | Horas | Critério mínimo de aceite |
|---|---|---|---|---|---:|---|
| B00 | P1 | Branding e identidade visual base | — | Produto (não requisito adicional do PDF) | 3–5 | briefing, nome acadêmico CresceDia definido e checagem preliminar de conflitos já realizada (não equivale a registro de marca), logo original e Manrope aprovados, variantes ícone/app/favicon e pacote B00 validado, direção visual vibrante; tokens e contraste viáveis, público 6–18 e responsáveis; manter temas lúdicos separados da identidade base |
| B01 | P0 | Fundação monorepo e CI | — | TC-01, TC-02, TC-03, TC-04 | 8–14 | pnpm/Turbo, scripts, docs gate, core independente, build Web e execução Android, infraestrutura Cypress CT/Jest/RNTL/pgTAP, gate PR real no GitHub |
| B02 | P0 | Backend local e ambiente de demo, release mínimo | B01 | TC-04, TC-01 | 5–9 | migrations/seeds locais, HTTPS demo Vercel Hobby + Supabase Free exclusivo se houver vaga, após elegibilidade e gates; execução Mobile do mesmo SHA em emulador/aparelho físico, sem requerer distribuição pública, variáveis segregadas, SMTP Brevo Free configurado/validado e cron provisionado quando aprovado; nenhum plano pago/cobrança automática; sem segredos; smoke |
| B03 | P0 | UI e navegação universais | B00, B01 | TC-01, TC-02, AC-06 | 6–10 | layouts adulto/criança, tokens, controles compartilhados, adaptador Next/Expo, navegação teclado/touch, estado vazio/erro/loading, CT e RNTL |
| B04 | P0 | Conta adulto, família e crianças | B01, B02, B03 | PA-01, PA-07, CR-01 | 7–11 | cadastro/login, criação familiar, múltiplos perfis, pareamento por autorização de adulto com deny-by-default, RLS, revogação e E2E básico |
| B05 | P0 | Convidar/coordenar responsáveis | B04 | PA-06 | 4–7 | convite via API REST Brevo por Edge Function, aceite por e-mail verificado, duas sessões equivalentes, histórico por ator, revogação, fluxo real de e-mail |
| B06 | P0 | Definição, etapas, atribuição e recorrência | B04 | PA-04 | 7–12 | CRUD de todos os campos exigidos, regras Zod/SQL, snapshots, geração antecipada e recuperação, filtros por criança; materialização nunca dá pontos |
| B07 | P0 | Meu dia e painel semanal | B06 | CR-02, PA-02 | 5–8 | períodos, uma tarefa em destaque, ícone/foto, painel local por filho e estados corretos; dados isolados e vazios legíveis |
| B08 | P0 | Execução guiada, foco, relógio | B07 | CR-03, CR-05 | 5–9 | etapas e relógio visual, política TIMER-01 aprovada em 29/12 (persistência local, pausa manual/retomada, recarga, seleção de duração quando ausente, zero sem efeitos de domínio); foco sem alertas e com ajuda; backend de ajuda/alertas B16; implementação/validação pendentes |
| B09 | P0 | Escolhas e ordem flexível | B06, B07 | CR-04 | 5–9 | adultos definem grupo de três e ordem; criança escolhe exatamente uma ou ordena flexíveis; concorrência e alternativas não pendentes |
| B10 | P0 | Confirmação, carteira e histórico | B06, B08 | PA-03, CR-06, PA-06, D1 | 8–13 | confirmar individual/lote, retorno e autoria, adulto auxilia na própria sessão, saldo/histórico iguais, uma transação e testes de concorrência |
| B11 | P0 | Recompensas e resgate | B10 | CR-07, PA-05, D1 | 5–8 | CRUD de experiências, resgate adulto/infantil, débito atômico, saldo insuficiente, histórico, estado de entrega |
| B12 | P0 | Habilidades e conquistas | B10, B11 | CR-06 | 5–8 | avaliação por responsável, progresso independente dos pontos, conquistas testadas e exibidas, não punitivas |
| B13 | P1 | Bônus por habilidade | B12 | D4 | 3–5 | experiência gratuita associada a marco; elegibilidade, idempotência, loja comum inalterada |
| B14 | P0 | Agenda escolar | B07, B04 | PA-08 | 5–8 | prova, entrega, evento na timeline; criança e adulto adicionam segundo permissão, autor e participantes preservados |
| B15 | P1 | Grade escolar e sugestões | B14, B06 | D2 | 6–10 | grade por vigência/dia, sugestão determinística por tipo; criança solicita, adulto insere diretamente, deduplicação persistida e concorrente |
| B16 | P0 | Ajuda, alertas e sincronização | B08, B10, B14 | CR-08, PA-09, CR-05 | 6–10 | ajuda sem punição, resumo por responsável, leitura própria, Realtime com reconexão e RLS da origem; foco sem notificações exibidas |
| B17 | P0 | Preferências de acessibilidade individuais | B03, B07, B08 | AC-01, AC-02, AC-03, AC-04, AC-05, AC-06 | 8–13 | quatro níveis + escala, alto contraste e tema claro/escuro independentes, fonte acessível/dislexia, modo simples, movimento/som, feedback; ajustes persistidos nas duas plataformas |
| B18 | P1 | Temas e personalização lúdica | B17 | D3 | 3–5 | dinossauros/princesas e opções de cores; criança escolhe aparência, adulto configura; acessibilidade preservada, sem duplicação de componentes |
| B19 | P0 | Regressão e aceite de release | B00, B05–B18 | TC-01, TC-02, TC-03, TC-04, AC-01, AC-02, AC-03, AC-04, AC-05, AC-06 | 10–17 | todos os testes e logs do mesmo SHA, Cypress E2E e CT, RNTL, pgTAP, concorrência, Android Maestro, axe e revisão manual leitor de tela/teclado/escala; smoke Web/Mobile executável/backend; evidências, sem exigir APK de distribuição |
| B20 | P0 | Documentação, vídeo e submissão | B19 | ET-01, ET-02 | 5–8 | README arquitetura, comandos, decisões, walkthrough; GitHub público sem .env/segredos, links acessíveis, vídeo <=15min, arquivo .txt/.docx ou .zip conforme edital, confirmação FIAP da usuária |

D1 está incorporado nos fluxos B10/B11 (aprovado, não opcional). Autoria infantil de eventos integra B14. Outros itens transversais entram desde o início: acessibilidade, segurança/RLS, evidências de testes e docs; B17/B19 concentram completação e verificação, não início tardio. Testes de CI rodando desde B01; o gate documental existente será integrado, não substituído.

### Capacidade e estimativa

- P0: **104–174 horas**; P1 separadamente identificado: **15–25 horas** (inclui B00). Total **119–199 horas** de engenharia estimada; adicionar 15% de margem para integração/correções: **137–229 horas** (ainda não garantidas).
- A faixa combina implementação assistida, revisão, teste e depuração. O assistente pode adiantar código, testes, scripts, documentação, dados sintéticos e diagnóstico em repositório acessível durante sessões autorizadas. Tempo de espera dos builds/serviços e retrabalho não medido podem prolongar calendário. Não pressupõe que o ChatGPT executa continuamente sem sessão ativa.
- Participação humana indispensável sugerida inicialmente em 12–20h, **estimativa a revisar**: decisões e provisionamento/autorização (2–4h), revisões semanais/fluxos e testes em dispositivo (6–10h), gravação/conferência/submissão (4–6h). Não soma à engenharia como se fossem horas duplicadas; parte já está na estimativa. Se desejar escrever mais código pessoalmente, reservar adicional. Não inferi disponibilidade em dias úteis/férias.
- Cenário de disponibilidade moderada da usuária: 1h em 5 dias úteis + 2h no fim de semana = 7h/semana (4 semanas ~28h), distribuível entre revisão e contribuição. Disponibilidade menor: decisões e verificações críticas primeiro; negociar execução/lotes e polimento, não eliminar requisitos ou diferenciais aceitos. Medir velocidade real B01–B04 e recalibrar em 03/01.

## 3. Cronograma de marcos

| Período | Prioridade prática | Marco de saída e checkpoint |
|---|---|---|
| 27/12–03/01 | B00–B04; fronts de B05 | Nome e identidade base aprovados (em paralelo à fundação técnica); repositório, ferramentas compatíveis, gate documental real, ambos apps executando UI compartilhada; Auth/RLS/pareamento e primeiro caminho Web/Mobile executável; e-mail/ambiente provisionados cedo. Confirmação de capacidade após fundação. |
| 04–10/01 | B05–B10; início B17 | Conta/convidados, tarefas do responsável, rotina/etapas/relógio e escolhas da criança; aprovações e carteira testadas. Usar fluxo vertical completo antes de ampliar. |
| 11–17/01 | B11–B16 | Loja, progresso, conquistas e bônus; agenda, grade, sugestões e alertas. Testar duas sessões, dois filhos e duas plataformas com dados fictícios. |
| 18–24/01 | Completar B17–B18, B19 | Ajustes de acessibilidade e temas, integração, regressão, release candidate Web + Android até 24/01. Iniciar README, roteiro e evidências antes. |
| 25–27/01 | B20 e correções de release | Congelar escopo, validar links e visibilidade, gravar vídeo <=15min, entrega antecipada se tudo estiver aprovado. |
| 28–29/01 | Reserva final | Contingência de upload/build/acesso ou correção bloqueante. Não planejar features para esses dois dias. |

B00 ocorre em paralelo ao setup técnico: CresceDia foi definido para a entrega acadêmica; não reabrir nome salvo futura intenção comercial. Logo dos três brilhos e Manrope foram aprovados por Maria em 27/12 às 14h48 BRT. Pacote B00 validado e entregue na Library: https://chatgpt.com/library?file_id=libfile_dca0fc4b5f208191acc689299546c06d&account_id=personal (32 ativos, 57 pares de contraste); pronto para integração B03 após B01. Testes de UI/acessibilidade permanecem nos gates de implementação; refinamento dos temas ocorre em B18. A estimativa de branding é preliminar. Não comprar registro de marca nem serviço pago; considerar um único domínio opcional somente depois de aprovar nome/preço, aproveitando-o para Web e subdomínio de e-mails. Não bloquear B01/B02 aguardando domínio.

Não há compromisso rígido de horas por semana sem medir a capacidade; os checkpoints são metas, não a alegação de que todas as tarefas cabem automaticamente. Caso B01–B04 derrapem, ajustar sequência e estimativa logo, não deixar Android/A11y ou vídeo para o último dia. A P1 não significa remover diferenciais aprovados; simplificar visual/acabamento preservando comportamento.

## 4. Controle de riscos e decisões

| Risco | Prevenção | Gatilho / ação |
|---|---|---|
| Tamagui/Next/Expo/pnpm/Cypress | build e CT no primeiro ciclo de fundação; versões fixadas e documentadas | falha reproduzível: diagnosticar causa, checar docs/issues e opções; não trocar stack sem ADR |
| Web funcional, execução Mobile atrasada | validar app em emulador/aparelho físico cedo, manter build de teste e Maestro no CI; sem depender de EAS, APK público ou registro de distribuição | app não executa → corrigir integração antes de expandir telas |
| Auth e SMTP | fluxos reais com dois adultos sintéticos já em B04/05; segredos isolados | ativação Brevo/remetente/quota indisponível → documentar evidência e pedir revisão de opção gratuita a Maria, não simular convite como pronto |
| RLS, operações concorrentes e carteira | schema e testes negativos antes de mutações, chaves/locks transacionais | vazamento, duplicidade ou saldo divergente → bloquear merge/release |
| Cron Supabase/ambiente pausado | janela antecipada, recuperação idempotente, smoke e monitoramento | falhas/lacunas → registrar e reconciliar, sem inventar histórico |
| Acessibilidade prejudicada por temas | tokens semânticos + controles compartilhados; revisão manual nas duas superfícies | qualquer modo ilegível/ação inacessível → corrigir antes de adicionar tema |
| CI lento/quotas | jobs paralelos, cache seguro e Android em release; observar medições | rever frequências ou alternativa gratuita, sem retirar gates críticos ou ocultar falhas |
| Custo | planos Free sem excedentes, verificar elegibilidade/quotas; domínio opcional único só após aprovação de nome/preço | fornecedor exige pagamento → substituir por opção gratuita; não contratar, não remover requisitos |
| Aprovações e documentação divergentes | aprovação, mapa de impacto, diff, JSON e gate no mesmo PR; rechecagem persistida | status inconsistente → não fechar decisão nem publicar |
| Marca e público 6–18 | preservar CresceDia no projeto acadêmico, logo e Manrope aprovados; pacote de ativos e contrastes validado | problemas de legibilidade/escala/contraste no app → corrigir nos gates B03/B17/B19 sem alterar marca sem necessidade; revisão de nome somente se houver intenção comercial |
| Prazo | prioridade oficial, entrega antecipada e monitoramento diário | risco no marco semanal → negociar capacidade e acabamento, nunca corte tácito de obrigação ou diferencial |

## 5. Definição de pronto e responsabilidades

**Para cada fluxo:** contrato e autorização, dados/migrations testados, componentes compartilhados Web/Mobile, caso feliz e negativo, acessibilidade pertinente, estado de carregamento/erro/sem dados, teste automatizado aplicável, integração e evidência, revisão de impacto documental. Nenhuma tarefa marcada concluída apenas por gerar código. **Para cada ADR:** critérios simétricos, alternativas, decisão confirmada, impacto cruzado, atualizações no índice/modelo/registro, gate com autotestes negativos, confirmação da versão persistida. Para a entrega: verificar ambiente real, artefatos/URLs de acesso público corretos e vídeo.

| Pode ser adiantado pelo assistente | Precisa de Maria quando necessário |
|---|---|
| Esqueleto após aprovação, implementação e testes, documentação, diff e revisão, migrations e seed sintético, YAML e scripts, análise de falhas, roteiro do vídeo, checklist de entrega | Aprovação de novas decisões materiais, acesso/autorização de GitHub/Supabase/Vercel/Expo/SMTP, decisão opcional de um domínio (nome/preço; única despesa possível), teste manual em aparelho real e vídeo/submissão na FIAP |
| Definir detalhes de implementação dentro das ADRs, propor solução se houver conflito, testar antes de reportar | Decidir alteração de escopo, compromisso de prazo e identidade/visual final |

### Revisão da manhã (ordem sugerida)

1. ADR-020 — APROVADA: GitHub Actions para CI/entrega controlada e gate documental em todo PR/main. EAS Build é opcional, fora do caminho crítico conforme subdecisão Mobile aprovada.
2. ADR-021 — APROVAÇÃO PARCIAL: estratégia Mobile sem distribuição pública (execução e testes em emulador/aparelho físico, vídeo; APK de distribuição e EAS opcionais) e e-mail transacional Brevo Free (SMTP no Supabase Auth e REST HTTPS no backend) APROVADOS. Vercel Hobby Web + Supabase local dev/CI e remoto Free exclusivo de demo também aprovados (reafirmados em 27/12/2026, condicionados a vaga/contas elegíveis e gates, sem publicação automática). Supabase Cron e parâmetros de agendamento ainda propostos, aguardam aprovação. Nenhum plano pago ou custo de uso; domínio próprio opcional e somente após aprovação.
3. Validar políticas de idempotência escolar, lote, fuso/geração e parâmetros de segurança; temporizador TIMER-01 aprovado em 29/12 às 12h00 BRT, executar/testar B08 (documento Pendencias-Tecnicas-Hackathon-Propostas.md).
4. Branding (B00) concluído como pacote de ativos: CresceDia, logo dos três brilhos e tipografia Manrope aprovados, direção visual vibrante; integrar pacote em B03 após B01. Não reabrir aprovação da marca. Tokens técnicos e acessibilidade do app exigem validação na implementação.
5. Confirmar capacidade da semana. B01 já iniciado no repositório existente, PR #1, sem duplicar branch ou trabalho; B02 depende de B01 validado, sem novo spike.
6. Próximos detalhes incrementais durante fundação: versões compatíveis, contratos físicos, nomes de módulos e tokens. Não reabrir ADRs aceitas sem evidência de necessidade.

## 6. Rastreabilidade e estado

Fonte de verdade do requisito: PDF e Indice-Decisoes-e-Rastreabilidade-Hackathon.md. ADR-020 está aceita e registrada no índice; a proposta ADR-021 (aprovação parcial de e-mail, Mobile, Vercel Hobby e Supabase local/CI + demo Free; agendamento pendente) e Pendencias-Tecnicas-Hackathon-Propostas.md permanecem separadas até aprovação das partes pendentes. Este backlog usa os 29 códigos; a cobertura por ID é validada mecanicamente. Isso demonstra planejamento, não que os 29 requisitos foram implementados. As estimativas foram elaboradas nesta sessão e precisam de recalibração após o primeiro slice funcional.
