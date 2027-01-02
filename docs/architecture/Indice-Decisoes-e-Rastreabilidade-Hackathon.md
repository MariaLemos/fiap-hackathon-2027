# Índice vigente e rastreabilidade — Hackathon FIAP

**Revisão documental:** 30/12/2026 (America/Sao_Paulo). **Entrega:** 29/01/2027. **Escopo:** ADR-001 a ADR-020, modelo e diretriz; aprovações parciais da proposta ADR-021 registradas abaixo. Não há build/migrations/suítes integrais do produto validados por este índice.

O PDF oficial (POSTECH - FRNT - Hackathon - Fase 5.pdf, pp. 3–6) é a fonte dos requisitos acadêmicos. ADRs aceitos são autoridade das escolhas. O modelo é especificação proposta, não uma garantia executada. Este índice aponta para a decisão vigente, não cria novas escolhas.

**Restrição transversal de orçamento — confirmada por Maria em 27/12/2026:** não contratar serviços, assinaturas, planos pagos, excedentes ou publicação paga. Usar opções gratuitas. A única despesa que pode ser considerada é até um domínio próprio opcional, após definição do branding e aprovação de nome/preço. Não constitui autorização de compra. Brevo Free, Vercel Hobby acadêmico e Supabase local dev/CI + um projeto remoto Free exclusivo de demo estão aprovados; escolha de Web/ambientes reafirmada por Maria em 27/12/2026 às 14h39 BRT. Confirmar elegibilidade/vaga e gates; não alterar outros projetos nem ativar plano pago/trial/cartão/auto-deploy. Agendamento permanece proposta.

## Decisões vigentes

| ID | Documento | Status | Decisão | Pré-requisitos | Revisado/complementado por ou em conjunto com |
|---|---|---|---|---|---|
| ADR-001 | [ADR-001-Estrategia-Backend-Hackathon.md](ADR-001-Estrategia-Backend-Hackathon.md) | Aceito | Supabase/PostgreSQL, RLS/RPC/Auth | — | ADR-002, ADR-003, ADR-007, ADR-012, ADR-013, ADR-014, ADR-015 |
| ADR-002 | [ADR-002-Framework-Web-Hackathon.md](ADR-002-Framework-Web-Hackathon.md) | Aceito | Next.js App Router; renderização seletiva | ADR-001 | ADR-003, ADR-007, ADR-015, ADR-016, ADR-017, ADR-018 |
| ADR-003 | [ADR-003-Framework-Mobile-Hackathon.md](ADR-003-Framework-Mobile-Hackathon.md) | Aceito | React Native + Expo + TypeScript | ADR-001, ADR-002 | ADR-004, ADR-005, ADR-007, ADR-012, ADR-015, ADR-016, ADR-018 |
| ADR-004 | [ADR-004-Monorepo-Hackathon.md](ADR-004-Monorepo-Hackathon.md) | Aceito | Workspaces + Turborepo | ADR-001, ADR-002, ADR-003 | ADR-005, ADR-006, ADR-019, ADR-020 |
| ADR-005 | [ADR-005-Gerenciador-De-Pacotes-Hackathon.md](ADR-005-Gerenciador-De-Pacotes-Hackathon.md) | Aceito | pnpm; instalação isolada e fallback justificado | ADR-002, ADR-003, ADR-004 | — |
| ADR-006 | [ADR-006-Arquitetura-Interna-Hackathon.md](ADR-006-Arquitetura-Interna-Hackathon.md) | Aceito | Clean Architecture modular; núcleo independente, apresentação universal | ADR-001, ADR-002, ADR-003, ADR-004, ADR-005 | ADR-007, ADR-008, ADR-009, ADR-010, ADR-011, ADR-012, ADR-013, ADR-014, ADR-015, ADR-016, ADR-017, ADR-018, ADR-019 |
| ADR-007 | [ADR-007-Identidade-Acesso-Familiar-Hackathon.md](ADR-007-Identidade-Acesso-Familiar-Hackathon.md) | Aceito | Identidade dos responsáveis, perfis infantis e pareamento | ADR-001, ADR-006 | ADR-008, ADR-009, ADR-010, ADR-011, ADR-012, ADR-014, ADR-015 |
| ADR-008 | [ADR-008-Tarefas-Rotina-Hackathon.md](ADR-008-Tarefas-Rotina-Hackathon.md) | Aceito | Tarefa/ocorrência, escolhas, execução, aprovação; TIMER-01 aprovado | ADR-001, ADR-006, ADR-007 | ADR-011, ADR-012, ADR-013, ADR-014, ADR-016, ADR-019 |
| ADR-009 | [ADR-009-Gamificacao-Hackathon.md](ADR-009-Gamificacao-Hackathon.md) | Aceito | Pontos, habilidades e conquistas distintos | ADR-001, ADR-007, ADR-008 | ADR-014 |
| ADR-010 | [ADR-010-Agenda-Escolar-Hackathon.md](ADR-010-Agenda-Escolar-Hackathon.md) | Aceito | Agenda/grade, eventos de criança e responsável, sugestões | ADR-007, ADR-008, ADR-009 | ADR-007, ADR-019 |
| ADR-011 | [ADR-011-Acessibilidade-Personalizacao-Hackathon.md](ADR-011-Acessibilidade-Personalizacao-Hackathon.md) | Aceito | Acessibilidade e aparência individuais, independentes | ADR-002, ADR-003, ADR-006, ADR-007 | ADR-016, ADR-019 |
| ADR-012 | [ADR-012-Alertas-Notificacoes-Hackathon.md](ADR-012-Alertas-Notificacoes-Hackathon.md) | Aceito | Central persistida e Realtime seletivo; ajuda sem punição | ADR-001, ADR-007, ADR-008, ADR-010, ADR-011 | ADR-007, ADR-015, ADR-019 |
| ADR-013 | [ADR-013-Geracao-Ocorrencias-Hackathon.md](ADR-013-Geracao-Ocorrencias-Hackathon.md) | Aceito | Ocorrências antecipadas, janela móvel e snapshots; S1-04 Cron horário/30 dias aprovado | ADR-001, ADR-007, ADR-008, ADR-009 | ADR-008, ADR-014 |
| ADR-014 | [ADR-014-Carteira-Historico-Pontos-Hackathon.md](ADR-014-Carteira-Historico-Pontos-Hackathon.md) | Aceito | Carteira e histórico atualizados atomicamente | ADR-001, ADR-007, ADR-008, ADR-009 | ADR-009, ADR-019 |
| ADR-015 | [ADR-015-Gerenciamento-Estado-Hackathon.md](ADR-015-Gerenciamento-Estado-Hackathon.md) | Aceito | TanStack Query, Zustand e estado local | ADR-001, ADR-002, ADR-003, ADR-004, ADR-006, ADR-007, ADR-008, ADR-011, ADR-012, ADR-014 | ADR-017, ADR-007, ADR-012 |
| ADR-016 | [ADR-016-Design-System-Hackathon.md](ADR-016-Design-System-Hackathon.md) | Aceito | Tamagui; UI universal sem compilador opcional inicial | ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-011, ADR-015 | — |
| ADR-017 | [ADR-017-Formularios-Validacao-Hackathon.md](ADR-017-Formularios-Validacao-Hackathon.md) | Aceito | React Hook Form + Zod | ADR-001, ADR-006, ADR-007, ADR-008, ADR-010, ADR-011, ADR-015, ADR-016 | — |
| ADR-018 | [ADR-018-Navegacao-Universal-Hackathon.md](ADR-018-Navegacao-Universal-Hackathon.md) | Aceito | Adaptador próprio mínimo, Next/Expo Router, sem Solito | ADR-002, ADR-003, ADR-004, ADR-006, ADR-007, ADR-011, ADR-016 | — |
| ADR-019 | [ADR-019-Estrategia-Testes-Hackathon.md](ADR-019-Estrategia-Testes-Hackathon.md) | Aceito | Cypress CT/E2E Web, Jest, pgTAP, RNTL, Maestro, axe | ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-007, ADR-008, ADR-009, ADR-010, ADR-011, ADR-012, ADR-013, ADR-014, ADR-015, ADR-016, ADR-017, ADR-018 | ADR-007, ADR-008, ADR-010, ADR-011, ADR-012, ADR-015, ADR-020 |
| ADR-020 | [ADR-020-CI-CD-Hackathon.md](ADR-020-CI-CD-Hackathon.md) | Aceito | GitHub Actions, gate documental + testes e release após autorização explícita | ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-019 | ADR-004, ADR-019 |

## Relações que não podem divergir

- ADR-006/011/016/018: componentes e telas universais, tokens e adaptação de plataforma; core isolado.
- ADR-007/010/011/012/015: permissões, eventos de autoria infantil, aparência, revogação de escopo e cache.
- ADR-008/013/014: ocorrência materializada, escolha de uma opção, confirmação/crédito atômico e histórico.
- ADR-009/014: histórico autoritativo com carteira materializada; habilidades/conquistas não são saldo.
- ADR-012/019: conteúdo protegido de notificações, sincronização Realtime observável além de troca de sessão.
- ADR-015/017: Query remoto, Zustand transitório, RHF formulário, React local; sem duplicação de dados.
- ADR-004/019/020: testes E2E/externos e gate documental sem cache; PR/main verificados por GitHub Actions e release somente após autorização explícita; workflow de validação PR/main implementado e validado; release/deploy controlado ainda pendente; provedores Web/ambientes já escolhidos. Evidências e limites do aceite por etapa: `docs/implementation-quality-process.md`, seção Rastreabilidade do aceite — auditoria B00–B08.

## Requisitos obrigatórios — rastreabilidade

Cada status descreve planejamento, não implementação concluída. A coluna de critério indica o que deverá ser validado.

| ID | PDF (p.) | Requisito | ADRs | Critério de aceitação | Estado |
|---|---|---|---|---|---|
| CR-01 | 3 | Acesso inicial mediado pelo responsável | ADR-007, ADR-001 | Cadastro pelo adulto, pareamento restrito, sem acesso a dados de irmãos ou família antes do vínculo. | contemplado no planejamento |
| CR-02 | 3–4 | Meu dia: manhã/tarde/noite, uma atividade destacada e ícones/fotos grandes | ADR-008, ADR-011, ADR-016 | Linha do tempo com três períodos e uma atividade destacada; toda tarefa tem representação visual. | contemplado no planejamento |
| CR-03 | 4 | Tarefa guiada e relógio visual | ADR-008, ADR-015, ADR-019 | Executar etapas em ordem; pausa/retomada e retorno previsíveis, sem usar tempo para autorizar pontos. | contemplado no planejamento |
| CR-04 | 4 | Eu escolho: ordem flexível e uma entre três | ADR-008, ADR-013, ADR-019 | Reordenar tarefas flexíveis; escolher exatamente uma das três sem obrigação pelas demais. | contemplado no planejamento |
| CR-05 | 4 | Modo foco | ADR-008, ADR-011, ADR-012, ADR-015 | Durante atividade, relógio visual, sem alertas internos nem distrações; ajuda permanece disponível. | contemplado no planejamento |
| CR-06 | 4 | Progresso, habilidades e conquistas | ADR-009, ADR-014 | Mostrar progresso de habilidade observado e conquistas sem reduzi-los ao saldo. | contemplado no planejamento |
| CR-07 | 4 | Troca de pontos por experiências | ADR-009, ADR-014, ADR-007 | Resgatar experiência com histórico e débito atômico; insuficiência não gera saldo negativo. | contemplado no planejamento |
| CR-08 | 4 | Preciso de ajuda, sem punição | ADR-008, ADR-012, ADR-019 | Solicitar ajuda, alertar responsável conectado, receber retorno; sem alteração punitiva de pontos/status. | contemplado no planejamento |
| PA-01 | 4 | Responsável entra com e-mail e senha | ADR-001, ADR-007 | Responsável autenticado acessa somente famílias com vínculo ativo. | contemplado no planejamento |
| PA-02 | 4 | Painel semanal por filho | ADR-008, ADR-013 | Mostrar concluídas, pendentes e aguardando confirmação em semana local. | contemplado no planejamento |
| PA-03 | 4 | Fila: aprovação individual e em lote | ADR-007, ADR-008, ADR-014 | Confirmar ações autorizadas individualmente ou em lote; registrar ator e creditar uma vez. | contemplado no planejamento |
| PA-04 | 4 | CRUD de tarefas e campos exigidos | ADR-008, ADR-013, ADR-017 | Título, ícone/categoria, etapas opcionais, recorrência, horário/período, confirmação e pontos persistidos/validados. | contemplado no planejamento |
| PA-05 | 4 | Cadastro de recompensas e experiências | ADR-009, ADR-014 | Responsável cria/edita oferta e custo; criança/responsável resgata com autoria real. | contemplado no planejamento |
| PA-06 | 4 | Múltiplos responsáveis, iguais permissões e histórico | ADR-007, ADR-008, ADR-014 | Convite aceito pelo destinatário; direitos equivalentes na família e autoria auditável. | contemplado no planejamento |
| PA-07 | 4 | Gestão de múltiplos filhos | ADR-007 | Cadastrar múltiplos filhos; impedir acesso indevido a outros perfis. | contemplado no planejamento |
| PA-08 | 4 | Agenda escolar no mesmo dia | ADR-010, ADR-008 | Prova, entrega e evento aparecem na linha do tempo; permissões respeitam autoria e criança. | contemplado no planejamento; B14: contrato físico incremental; aceite por pgTAP, HTTP, Web e Android, sem antecipar B15 |
| PA-09 | 4 | Alertas resumidos | ADR-012, ADR-015, ADR-019 | Resumo por responsável, leitura individual, persistência e recuperação após desconexão. | contemplado no planejamento |
| AC-01 | 5 | Até quatro níveis de fonte e escala do sistema | ADR-011, ADR-016, ADR-019 | Quatro níveis reais, respeitando escala do sistema e evitando truncamento/ações inacessíveis. | contemplado no planejamento |
| AC-02 | 5 | Claro/escuro, contraste padrão/alto | ADR-011, ADR-016, ADR-019 | Ambos os ajustes funcionam independentemente da estética. | contemplado no planejamento |
| AC-03 | 5 | Fonte de leitura facilitada/dislexia | ADR-011, ADR-016 | Selecionar tipografia; aplicada ao perfil nas duas interfaces. | contemplado no planejamento |
| AC-04 | 5 | Modo simples (uma coisa por tela) ou padrão | ADR-008, ADR-011, ADR-016, ADR-019 | Uma ação/atividade principal por tela no simples; distinguir de destaque e foco. | contemplado no planejamento |
| AC-05 | 5–6 | Movimento reduzido, sons independentes, animações controláveis | ADR-011, ADR-012, ADR-016, ADR-019 | Respeitar preferências; reduzir movimento e controlar sons de forma independente. | contemplado no planejamento |
| AC-06 | 5–6 | Legibilidade, áreas clicáveis, feedback e complexidade | ADR-011, ADR-016, ADR-019 | Testar contraste/espaçamento, alvos ampliados, teclado/leitor de tela e feedback claro; reduzir complexidade real. | contemplado no planejamento |
| TC-01 | 3,5 | Web e Mobile com frameworks permitidos e coerência visual/cognitiva | ADR-002, ADR-003, ADR-016, ADR-018 | Next.js/Expo compilam; tela compartilhada e fluxo coerente em ambos. | contemplado no planejamento |
| TC-02 | 3,5 | Componentização, módulos e Clean Architecture | ADR-004, ADR-006, ADR-016, ADR-018 | Core independente de SDK/framework/UI, portas/adaptadores, módulos e UI compartilhada; microapps só se usados. | contemplado no planejamento |
| TC-03 | 3 | Testes e boas práticas | ADR-019, ADR-006 | Rodar testes por camada, isolamento, concorrência, integração e acessibilidade; não usar dados reais. | contemplado no planejamento |
| TC-04 | 3 | CI/CD | ADR-019, ADR-020 | Executar GitHub Actions com checks obrigatórios em PR/main e entrega automatizada após autorização explícita de release; bloquear falhas e validar o SHA. | contemplado no planejamento |
| ET-01 | 6 | Projetos no GitHub público | ADR-004 | Verificar repositório visível publicamente e sem segredos. | execução pendente |
| ET-02 | 6 | Vídeo de até 15 minutos e entrega FIAP | Enunciado (entrega) | Vídeo explica decisões e funcionalidades, links válidos em .docx/.txt ou .zip aceito; não subir .env/README diretamente. | execução pendente |

## Diferenciais aprovados (não substituir requisitos obrigatórios)

| Diferencial | ADR | Critério |
|---|---|---|
| Responsável auxilia execução e resgate | ADR-007, ADR-008, ADR-014 | Ator real adulto, criança beneficiária. |
| Grade escolar e sugestões | ADR-010 | Agendamento integrado; criança cria evento e solicita tarefa; responsável cria tarefa sugerida diretamente sem duplicidade. |
| Temas lúdicos | ADR-011, ADR-016 | Estética independente de acessibilidade; componentes/telas não duplicados. |
| Bônus por habilidade | ADR-009, ADR-014 | Experiência gratuita por conquista, loja comum continua acessível. |

## Pendências explícitas

- **Agendamento S1-04 aprovado em 31/12/2026 às 20h59 BRT:** Supabase Cron horário, data local IANA da família, hoje + 29 dias (30 inclusivos), sem inventar ocorrências ou pontos passados; validação e ativação remota separadas, política de mudança de fuso ainda pendente. **Subdecisões aprovadas em 27/12/2026:** (1) Brevo Free, SMTP no Supabase Auth e API REST HTTPS via Edge Functions para convites/e-mails próprios, atrás de adaptador; configuração, ativação transacional e entrega real pendentes; sem domínio obrigatório. (2) Estratégia Mobile: executar/validar em emulador e aparelho físico, manter testes Maestro/GitHub Actions, comprovar execução no vídeo e entregar código público; distribuição pública, publicação em lojas e registro de distribuição fora do escopo; EAS Build e APK de distribuição opcionais. (3) Vercel Hobby acadêmico não comercial para HTTPS Web, CLI externa e sem auto-deploy; (4) Supabase local dev/CI isolado e um único projeto remoto Free exclusivo de demo se houver vaga, sem alterar outros projetos. Web e ambientes reafirmados às 14h39 BRT por Maria como decisões já tomadas. Confirmar elegibilidade gratuita e gates; sem plano pago/trial/cartão ou domínio pago obrigatório. CI/CD aprovado no ADR-020; pipeline integral ainda pendente. Nenhuma atividade de provisionamento ou implementação é considerada concluída pelo registro.
- **PREVIEW-01 — exceção restrita aprovada por Maria em 30/12/2026 às 23h15 BRT:** Preview Web automático por PR confiável do próprio repositório com URL HTTPS distinta do deploy de entrega no mesmo Vercel Hobby e uso do único Supabase Free de demo já existente, exclusivamente para validação com contas/dados sintéticos autorizados sob Auth/RLS. URL por PR não significa banco isolado. Preservar CI local isolado, main protegida, SHA exato revisado e CI verde, lineage de migrations compatível e readiness remota; PR que altera schema sem validação fica pendente. Sem forks, credenciais administrativas no cliente/build, bypass de RLS, promoção/alteração de aliases de entrega, migrations/seed/reset/Edge/config/Cron automáticos, outro projeto ou gasto. Publicação automática exige credencial do ambiente protegido capaz de provar Hobby vivo e escolha/ativação de escopo autorizada: o token temporário repo-level anteriormente aprovado foi para workflows manuais protegidos; não se estende automaticamente à automação. Uso manual continua restrito à autorização vigente e ao corte de 05/01/2027 00h BRT (03h UTC). Testes offline não provam permissões, build ou isolamento live; aceitar somente após evidência real. Agendamento e demais decisões continuavam como antes nesta exceção de 30/12; S1-04 foi aprovado separadamente em 31/12.
- **Detalhamento de implementação:** fixar versões compatíveis durante a fundação normal; validar Tamagui, Next/Expo, Cypress e pnpm, sem spike separado. Definir organização física final de apresentação; portas e contratos RPC; TTL/limites de pareamento e configuração de e-mail.
- **Modelo:** mecanismo físico de idempotência de sugestão direta/pedido correspondente; horizonte (30 dias inicial sugerido), frequência, recuperação, mudança de fuso; constraints/indexes, catálogo visual, marcos e bônus, vigência escolar e política de nova criação após arquivamento. Não presumir implementação nem retirar diferencial aprovado.
- **B10.2 — política aprovada por Maria em 31/12/2026:** aprovação individual ou em lote, com falhas independentes por ocorrência; cada confirmação é transacional e não duplica créditos. Devolução com feedback construtivo e retomada explícita em nova tentativa preservam etapas concluídas, autoria, datas e histórico. Detalhamento no ADR-008. Implementação em PR de desenvolvimento; integração, validação operacional e aceite ainda pendentes. Esta decisão não aprova outras políticas ou release.
- **Entrega:** backlog priorizado com aceite e esforço já disponível, incluindo branding (B00, CresceDia, logo dos três brilhos e Manrope aprovados; pacote B00 validado e disponível na Library, integração B03 condicionada a B01). Deploy, validação real em ambas plataformas, repositório público e vídeo/links permanecem pendentes. Prazo condicionado à capacidade e validação de implementação.

**TIMER-01:** Maria aprovou em 29/12/2026 às 12h00 BRT toda a política §2 do documento Pendencias-Tecnicas-Hackathon-Propostas.md. Preserva CR-03/CR-05, detalhada nos ADR-008/015/019 e modelo relacional. Persistência local por identidade/ocorrência/etapa, deadline UTC, pausa manual/retomada, recuperação no mesmo dispositivo; duração configurada ou seleção explícita editável (10 minutos sugeridos), zero sem efeitos de negócio, encerramento remoto, ajuda disponível e supressão de alertas. B08 integrado e validado localmente no PR #12 (`48435aa0`), com [Foundation 52573191001](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52573191001/attempts/2); aceite integral de CR-05 ainda requer integração backend de ajuda/alertas B16 e regressão/aceite B19. Não aprova cron, política de lote ou outras propostas.

**Rastreabilidade B11 (candidato local, não homologado):** CR-07 e PA-05 e auxílio do responsável são detalhados no contrato físico dos [ADR-009](ADR-009-Gamificacao-Hackathon.md) e [ADR-014](ADR-014-Carteira-Historico-Pontos-Hackathon.md). Prova do upgrade histórico, replay, concorrência, isolamento e saldo; validação Web/Mobile e release remoto separados. Habilidades/bônus B12/B13 e estorno não são concluídos por B11. A matriz acima permanece de planejamento e não constitui aceite.

## Controle de mudanças e regularização

- [Diretriz vigente](Diretriz-Avaliacao-Decisoes-Tecnicas.md): comparação simétrica, mapeamento de impacto, aprovação, revisão cruzada documental e fechamento condicionado à verificação.
- [Modelo relacional](Modelo-Relacional-Hackathon.md): 34 tabelas propostas; critérios e políticas explicitados.
- [Registro de consistência](Registro-Consistencia-Hackathon.json): inventário, dependências, requisitos, regras críticas e hashes da revisão.
- [Verificador](verificar_documentacao_hackathon.py): verificação mecânica e autotestes negativos; executar antes de fechar mudança.

**Histórico:** revisão autorizada em 26/12/2026 após auditoria. Foram complementados ADR-001, ADR-002, ADR-003, ADR-004, ADR-006, ADR-007, ADR-008, ADR-009, ADR-010, ADR-011, ADR-012, ADR-013, ADR-014, ADR-015, ADR-019; ADR-005, ADR-016, ADR-017 e ADR-018 foram revisados sem edição. Modelo e diretriz atualizados; escolhas aprovadas preservadas. A revisão registra o estado documental, não resultado dos testes do aplicativo.

**Revisão de 27/12/2026:** Maria aprovou ADR-020 (GitHub Actions e release controlado); complementados ADR-004, ADR-019 e diretriz; incluído requisito TC-04 no planejamento aceito e reforçado gate. Nenhuma alteração funcional/de modelo. Hospedagem Web, ambientes de backend e agendamento ainda pendentes. Em complemento, e-mail e estratégia Mobile receberam aprovação parcial na proposta ADR-021; EAS Build é opcional, distribuição pública fora do escopo.

**Atualização posterior da revisão de 27/12/2026 (14h39–14h51 BRT):** a frase histórica acima sobre hospedagem e ambientes pendentes reflete o estado daquela aprovação, e não o estado vigente. Maria reafirmou Vercel Hobby e Supabase local/CI + demo remoto Free exclusivo; cron continua proposta. CresceDia, logotipo dos três brilhos e Manrope aprovados; pacote B00 validado (32 ativos, 57 contrastes), integração em B03 após B01. ADR-003/020 v2 e suas decisões Mobile/CI são preservadas. Nenhum provisionamento e nenhum release automático foram autorizados; gates e autorização de release continuam exigidos.

**Atualização de 30/12/2026 (23h15 BRT):** PREVIEW-01 registra a exceção aprovada de Preview Web automático de PR confiável com backend de demo compartilhado; não é autorização de release automático de entrega nem de ampliação de credenciais. Demais gates mantidos.

**Procedimento:** revisar impacto e diff, atualizar documentos e registro juntos, rodar `python3 verificar_documentacao_hackathon.py --root . --self-test`, publicar as versões e confirmar o salvamento. Se houver falha ou dúvida, não fechar. O verificador detecta alterações não revisadas, mas não substitui a revisão semântica.
