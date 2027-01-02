# Modelo relacional e dicionário de dados — Hackathon

**Projeto:** FIAP Pós Tech Front-end Engineering — Fase 5  
**Data:** 26/12/2026 | **Entrega:** 29/01/2027  
**Status:** especificação proposta de implementação; não são migrations executadas.

## Escopo e convenções

Consolidação dos ADRs 001–014 e complementos de estado/UI/formulários/navegação/testes dos ADR-015 a ADR-019 para PostgreSQL/Supabase, compartilhado por Next.js e React Native/Expo. Preserva as decisões aprovadas; campos, tipos, nomes físicos, índices e assinaturas RPC são propostas refináveis na implementação.

| Módulo | Tabelas |
|---|---:|
| Identidade e família | 6 |
| Tarefas e rotina | 10 |
| Gamificação | 8 |
| Agenda escolar | 6 |
| Preferências | 2 |
| Comunicação | 2 |
| **Total** | **34** |

Não inclui auth.users, gerenciada pelo Supabase. IDs UUID gerados pelo servidor; PK = chave primária, FK = chave estrangeira, UQ = unicidade; ? = nullable, demais campos obrigatórios. Timestamps técnicos: timestamptz; horários civis: time, datas locais: date; fuso IANA por família (proposta inicial configurável). Valores enumerados podem ser implementados como enum ou CHECK. Pontos inteiros; saldo bigint. Não apagar históricos por cascata; preferir arquivamento e snapshots. As FKs de autoria referenciam profiles e não o usuário beneficiado. Todas as relações entre entidades de famílias devem ser validadas no servidor; uma FK isolada não basta para assegurar a mesma família.

## 1. Identidade e família — ADR-007

```mermaid
erDiagram
  families ||--o{ family_memberships : has
  profiles ||--o{ family_memberships : guardian
  families o|--o{ profiles : child_family
  profiles ||--o{ profile_access : devices
  AUTH_USERS ||--o| profile_access : identity
  families ||--o{ family_invitations : invites
  profiles ||--o{ child_pairing_codes : child
```

### `families`
Family — contexto de autorização e calendário.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| name | text | não vazio |
| timezone | text | IANA, validado no servidor |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | inativação |

### `profiles`
Profile — pessoa do domínio, independente da identidade autenticada.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| kind | enum | guardian, child |
| display_name | text | não vazio |
| avatar_key | text? | token visual |
| child_family_id | uuid? | FK families; obrigatório child, nulo guardian |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | inativação |

Criança não precisa de e-mail ou data de nascimento. Um responsável pode ter vínculos com famílias; criança pertence a uma família.

### `family_memberships`
FamilyMembership — vínculo de responsável.
 
| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| guardian_profile_id | uuid | FK profiles guardian |
| created_at | timestamptz | servidor |
| revoked_at | timestamptz? | revogação |

UQ (family_id, guardian_profile_id). Responsáveis ativos têm as mesmas permissões; impedir revogação do último sem processo de transferência ou encerramento. Reativação somente por operação autorizada.

### `profile_access`
ProfileAccess — mapeamento protegido Auth → perfil.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| auth_user_id | uuid | FK auth.users, UQ |
| profile_id | uuid | FK profiles |
| access_kind | enum | guardian_account, child_device |
| device_label | text? | identificação amigável |
| created_at | timestamptz | servidor |
| revoked_at | timestamptz? | revogação |

Uma identidade ativa mapeia um perfil. UQ parcial por perfil para guardian_account ativo; crianças podem ter múltiplos dispositivos anônimos pareados. Sessão anônima sem vínculo não acessa domínio. Excluir auth.users pode remover mapeamento, nunca perfil/histórico. Revogação deve bloquear próximas consultas mesmo com JWT válido.

### `family_invitations`
FamilyInvitation — convite privado de responsável.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| invited_by | uuid | FK profiles guardian |
| email_normalized | text | destinatário |
| token_verifier | text | verificador; não guardar token em claro |
| created_at | timestamptz | servidor |
| expires_at | timestamptz | > created_at |
| accepted_at | timestamptz? | uso único |
| accepted_by | uuid? | FK profiles guardian |
| revoked_at | timestamptz? | revogação |

Aceitação exige e-mail verificado correspondente, convite não expirado/consumido/revogado. Criar/reativar vínculo e consumir atomicamente. Consultas privadas; UI recebe projeção segura.

### `child_pairing_codes`
ChildPairingCode — credencial temporária.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| child_profile_id | uuid | FK profiles child |
| created_by | uuid | FK profiles guardian |
| code_verifier | text | verificador protegido, não código em claro |
| created_at | timestamptz | servidor |
| expires_at | timestamptz | expiração curta |
| consumed_at | timestamptz? | utilização única |
| consumed_by_auth_user_id | uuid? | identidade consumidora, retenção limitada |
| revoked_at | timestamptz? | invalidado |

Código criptograficamente seguro, limitação de tentativas, sem consulta direta. Consumir e vincular sessão Auth anônima em transação única. TTL/formato/retenção a definir.

## 2. Tarefas e rotina — ADR-008, ADR-013

```mermaid
erDiagram
  families ||--o{ tasks : owns
  tasks ||--o{ task_assignments : assigned
  profiles ||--o{ task_assignments : child
  tasks ||--o{ task_steps : defines
  tasks ||--o{ task_occurrences : snapshot
  task_assignments o|--o{ task_occurrences : individual
  profiles ||--o{ task_occurrences : executes
  task_occurrences ||--o{ task_occurrence_steps : steps
  task_steps o|--o{ task_occurrence_steps : origin
  task_occurrences ||--o{ task_approvals : decisions
  families ||--o{ task_groups : owns
  task_groups ||--o{ task_group_items : contains
  tasks ||--o{ task_group_items : template
  task_groups ||--o{ task_group_assignments : assigned
  profiles ||--o{ task_group_assignments : child
  task_group_assignments ||--o{ task_group_occurrences : generates
  task_group_occurrences o|--o{ task_occurrences : grouped
  task_group_items o|--o{ task_occurrences : item
```

### `tasks`
Task — definição editável.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| title | text | não vazio |
| description | text? | instrução |
| icon_key, image_key | text? | referências visuais; ao menos uma válida, fallback predefinido |
| category | text | categoria validada não vazia, fallback permitido |
| duration_minutes | integer? | > 0 |
| points | integer | >= 0 |
| confirmation_mode | enum | self, guardian |
| recurrence | enum | once, daily, weekly |
| starts_on, ends_on | date, date? | fim >= início |
| weekdays | smallint[]? | ISO 1–7 distintos, obrigatório weekly |
| scheduled_time | time? | hora local |
| day_period | enum? | morning, afternoon, evening |
| skill_id | uuid? | FK skills |
| subject_id | uuid? | FK subjects |
| school_event_id | uuid? | FK school_events |
| created_by | uuid | FK profiles guardian |
| created_at, updated_at | timestamptz | servidor |
| archived_at | timestamptz? | sem novas gerações |

Categoria e ao menos uma referência visual são obrigatórias no cadastro e materialização; backend valida catálogo/fallback. UI oferece ícones/fotos predefinidos sem obrigar upload. Horário ou período, exclusivos; once somente starts_on; weekdays nulo para once/daily. Vínculos pertencem à família. Tarefas escolares não geram pontos na criação.

### `task_assignments`
TaskAssignment — atribuição individual.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| task_id | uuid | FK tasks |
| child_profile_id | uuid | FK profiles child |
| starts_on, ends_on | date, date? | vigência |
| created_by | uuid | FK profiles guardian |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | inativa |

UQ ativa (task_id, child_profile_id). Vigência efetiva intersecta definição. Arquivar preserva realizações.

### `task_steps`
TaskStep — etapa da definição.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| task_id | uuid | FK tasks |
| position | integer | >= 1; UQ ativa (task_id, position) |
| instruction | text | não vazia |
| duration_minutes | integer? | > 0 |
| archived_at | timestamptz? | preserva referência |

### `task_occurrences`
TaskOccurrence — oportunidade de execução e snapshot histórico.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| task_id | uuid | FK tasks |
| child_profile_id | uuid | FK profiles child |
| assignment_id | uuid? | FK task_assignments |
| group_occurrence_id | uuid? | FK task_group_occurrences |
| group_item_id | uuid? | FK task_group_items |
| position | integer? | ordem no grupo |
| scheduled_date | date | data local |
| scheduled_time, day_period | time?, enum? | snapshot exclusivo |
| title, description | text, text? | snapshot |
| icon_key, image_key | text?, text? | snapshot; ao menos uma referência válida |
| category | text | snapshot obrigatório |
| duration_minutes | integer? | snapshot |
| points | integer | snapshot >= 0 |
| confirmation_mode | enum | snapshot |
| skill_id | uuid? | FK skills; contexto da geração |
| status | enum | pending, in_progress, awaiting_approval, completed, returned, cancelled |
| started_at, submitted_at, confirmed_at | timestamptz? | eventos de execução |
| started_by, submitted_by, confirmed_by | uuid? | FK profiles, ator real |
| created_at, updated_at | timestamptz | servidor |

CHECK origem: assignment_id preenchido e campos de grupo nulos, OU ambos os campos de grupo preenchidos e assignment_id nulo. UQ parcial (assignment_id, scheduled_date), UQ parcial (group_occurrence_id, group_item_id). Validar correspondência de tarefa, criança, origem e data. Atraso é derivado; não há perda de pontos por tarefa não feita. Cancelamento preserva histórico.

### `task_occurrence_steps`
TaskOccurrenceStep — etapa materializada.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| occurrence_id | uuid | FK task_occurrences |
| source_task_step_id | uuid? | FK task_steps |
| position | integer | >= 1, UQ (occurrence_id, position) |
| instruction | text | snapshot |
| duration_minutes | integer? | snapshot |
| done_at | timestamptz? | conclusão |
| done_by | uuid? | FK profiles, ator real |

done_at e done_by preenchidos juntos ou ambos nulos. Temporizador e modo foco não introduzem estado da tarefa nem autorizam pontuação. TIMER-01 aprovado em 29/12/2026, conforme ADR-008/015: estado de relógio persistido localmente por identidade, ocorrência e etapa opcional, sem tabela, sincronização entre dispositivos ou escrita no banco por tick. Pausa manual; execução continua em segundo plano e recarga do mesmo dispositivo recupera o estado. Duração nullable não elimina o recurso: usar duração da etapa ou da tarefa sem etapas conforme aplicável, senão seleção explícita e editável com sugestão inicial de 10 minutos. A implementação e os testes continuam pendentes.

### `task_approvals`
TaskApproval — histórico append-only de decisões.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| occurrence_id | uuid | FK task_occurrences |
| guardian_profile_id | uuid | FK profiles guardian |
| decision | enum | approve, return |
| feedback | text? | orientação construtiva ao devolver |
| created_at | timestamptz | servidor |

Responsável pode confirmar diretamente pelo filho; registrar sua identidade real. Confirmação self automática não cria aprovação fictícia. Bloquear confirmação repetida por transição protegida e unicidade do crédito.

### `task_groups`
TaskGroup — grupo de autonomia.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| title | text | não vazio |
| mode | enum | reorder, choose_one |
| recurrence | enum | once, daily, weekly |
| starts_on, ends_on | date, date? | vigência |
| weekdays | smallint[]? | mesma regra de tasks |
| scheduled_time, day_period | time?, enum? | programação coletiva |
| created_by | uuid | FK profiles guardian |
| created_at, updated_at | timestamptz | servidor |
| archived_at | timestamptz? | inativo |

Grupo tem recorrência própria; itens reutilizam definições, não programação individual.

### `task_group_items`
TaskGroupItem — item de grupo.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| group_id | uuid | FK task_groups |
| task_id | uuid | FK tasks |
| position | integer | >= 1; UQ ativa (group_id, position) |
| archived_at | timestamptz? | preserva histórico |

UQ ativa (group_id, task_id); choose_one requer exatamente três itens, reorder ao menos dois; validar na transação de ativação/edição.

### `task_group_assignments`
TaskGroupAssignment — atribuição coletiva.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| group_id | uuid | FK task_groups |
| child_profile_id | uuid | FK profiles child |
| starts_on, ends_on | date, date? | vigência |
| created_by | uuid | FK profiles guardian |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | inativa |

UQ ativa (group_id, child_profile_id); interseção de vigências.

### `task_group_occurrences`
TaskGroupOccurrence — sessão concreta do grupo.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| group_assignment_id | uuid | FK task_group_assignments |
| scheduled_date | date | UQ (group_assignment_id, scheduled_date) |
| scheduled_time, day_period | time?, enum? | snapshot |
| title, mode | text, enum | snapshot |
| items_snapshot | jsonb | opções e dados/etapas congelados, validados |
| selected_item_id | uuid? | FK task_group_items, só choose_one |
| selected_at | timestamptz? | seleção |
| selected_by | uuid? | FK profiles |
| cancelled_at | timestamptz? | cancelamento |
| created_at, updated_at | timestamptz | servidor |

Reorder: gerar todas, permitir reordenar pendentes. Choose_one: sessão e opções antecipadas; só a selecionada vira ocorrência obrigatória. Mudança antes do início cancela a anterior sem pontos e cria/reativa a escolhida; depois de iniciar, preservar seleção. Progresso derivado de ocorrências não canceladas. JSONB interno, não editável pelo cliente.

### Fluxo de execução

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> in_progress: iniciar
  in_progress --> awaiting_approval: submeter
  in_progress --> completed: self
  awaiting_approval --> completed: confirmar
  awaiting_approval --> returned: orientar
  returned --> in_progress: retomar
  pending --> completed: responsável confirma
  in_progress --> completed: responsável confirma
  returned --> completed: responsável confirma
  pending --> cancelled: cancelamento elegível
```

Responsável ajuda e confirma em operação única; registrar ator dos passos e confirmação. Batch usa as mesmas regras individuais. Devolução permite retomada; pedido de ajuda não é estado nem penalidade. Não reabrir completed pelo fluxo normal.

### Geração antecipada

- Horizonte móvel inicial proposto de 30 dias; gerar na criação/atribuição, prolongar no servidor, recuperar lacunas conhecidas.
- Data local + recorrência + interseção de vigências; UQs impedem duplicação.
- Reconciliar apenas futuras, não iniciadas e elegíveis; preservar passadas, iniciadas, devolvidas e encerradas.
- Não recriar cancelamentos intencionais nem pontuar na geração.
- Para lacunas passadas cuja configuração histórica seja desconhecida, não reconstruir com regras atuais sem política explícita. Confirmar frequência, versionamento e recuperação na implementação. Detectar duplicação acidental de atribuição individual/grupo no mesmo horário (proposta).


## 3. Gamificação — ADR-009, ADR-014

```mermaid
erDiagram
  profiles ||--o| points_wallets : wallet
  points_wallets ||--o{ points_history_entries : ledger
  task_occurrences o|--o| points_history_entries : credit
  reward_redemptions o|--o| points_history_entries : debit
  families ||--o{ skills : configures
  profiles ||--o{ skill_progress : learns
  skills ||--o{ skill_progress : progress
  skills o|--o{ tasks : associated
  achievements ||--o{ earned_achievements : earned
  profiles ||--o{ earned_achievements : receives
  skills o|--o{ earned_achievements : context
  families ||--o{ rewards : offers
  achievements o|--o{ rewards : bonus
  rewards ||--o{ reward_redemptions : redemption
  profiles ||--o{ reward_redemptions : beneficiary
  earned_achievements o|--o{ reward_redemptions : milestone
```

### `points_wallets`
PointsWallet — projeção do saldo.

| Campo | Tipo | Restrição |
|---|---|---|
| child_profile_id | uuid | PK, FK profiles child |
| balance | bigint | >= 0, default 0 |
| updated_at | timestamptz | servidor |

Criar uma carteira por criança na transação de criação de perfil. Saldo é projeção do histórico; não editar diretamente.

### `points_history_entries`
PointsHistoryEntry — movimentação imutável.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| child_profile_id | uuid | FK points_wallets(child_profile_id) |
| amount | bigint | != 0; positivo crédito, negativo débito |
| task_occurrence_id | uuid? | FK task_occurrences, UQ |
| reward_redemption_id | uuid? | FK reward_redemptions, UQ |
| actor_profile_id | uuid | FK profiles, ator real |
| created_at | timestamptz | servidor |

CHECK exatamente uma origem; crédito de ocorrência completed com pontos > 0, valor igual ao snapshot, mesma criança; débito de resgate pago, valor negativo igual ao custo. Validação intertabelas na transação. Pontos zero e bônus gratuito não geram entrada. Saldo = soma de amount (zero quando não houver entradas).

### `skills`
Skill — habilidade de autonomia.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| name | text | não vazio |
| description | text? | descrição |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | preserva progresso |

Catálogo inicial por família (proposta: organização etc.), administrado pelo responsável. Associação a tarefa é opcional.

### `skill_progress`
SkillProgress — avaliação independente de pontos.

| Campo | Tipo | Restrição |
|---|---|---|
| child_profile_id | uuid | PK composta, FK profiles child |
| skill_id | uuid | PK composta, FK skills da família |
| level | enum | learning, practicing, autonomous |
| assessed_by | uuid | FK profiles guardian |
| assessed_at | timestamptz | servidor |

Ausência de avaliação pode ser exibida como learning (proposta). Nível depende de observação, não de quantidade de tarefas. Pedir ajuda não diminui nível.

### `achievements`
Achievement — catálogo de conquistas.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| key | text | UQ, estável |
| title, description | text | apresentação |
| icon_key | text | token |
| trigger_kind | enum | first_task, skill_diversity, skill_mastery |
| trigger_params | jsonb | parâmetros de condições predefinidas, validados |
| active | boolean | disponibilidade |

Somente leitura para clientes, condições determinísticas no backend. Limiares a definir; sem linguagem arbitrária de regras.

### `earned_achievements`
EarnedAchievement — conquista individual.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| child_profile_id | uuid | FK profiles child |
| achievement_id | uuid | FK achievements |
| skill_id | uuid? | FK skills, contexto quando por habilidade |
| source_occurrence_id | uuid? | FK task_occurrences |
| earned_at | timestamptz | servidor |

UQ parcial (child_profile_id, achievement_id) quando skill_id nulo, e (child_profile_id, achievement_id, skill_id) quando preenchido. Domínio skill_mastery exige skill_id da família. Conquista não altera pontos automaticamente.

### `rewards`
Reward — experiência configurada pela família.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| title | text | não vazio |
| description, icon_key | text? | apresentação |
| kind | enum | points, achievement_bonus |
| cost | bigint | >= 0 |
| achievement_id | uuid? | FK achievements |
| skill_id | uuid? | FK skills da família, condição opcional de bônus |
| created_by | uuid | FK profiles guardian |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | indisponível |

CHECK points: cost > 0, sem condição de habilidade/conquista; achievement_bonus: cost = 0 e achievement_id obrigatório. Bônus é adicional, não bloqueia a loja regular.

### `reward_redemptions`
RewardRedemption — resgate em nome da criança.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| reward_id | uuid | FK rewards |
| child_profile_id | uuid | FK profiles child |
| actor_profile_id | uuid | FK profiles, criança ou responsável |
| operation_key | uuid | UQ (child_profile_id, operation_key) |
| title | text | snapshot |
| cost | bigint | snapshot >= 0 |
| earned_achievement_id | uuid? | FK earned_achievements, bônus |
| redeemed_at | timestamptz | servidor |
| status | enum | redeemed, fulfilled (proposta) |
| fulfilled_at | timestamptz? | entrega da experiência |
| fulfilled_by | uuid? | FK profiles guardian |

UQ parcial (reward_id, earned_achievement_id) quando não nulo (proposta: uma experiência por recompensa e marco). Resgate regular pode repetir em operação nova. Beneficiário e conquista devem corresponder. Não implementar estorno sem decisão própria.

### Garantias transacionais

- Confirmação: bloquear ocorrência, verificar transição e autorização, registrar confirmação uma vez, crédito positivo único e atualizar carteira na mesma transação. Registrar efeitos secundários com transação/deduplicação firme. Zero pontos não cria lançamento.
- Resgate: verificar idempotência e autorização; bloquear carteira e validar recompensa vigente. UPDATE condicional com balance >= cost, registrar resgate e débito na mesma transação. Para bônus, validar marco e registrar sem débito.
- Repetição da chave da mesma operação retorna resultado original; chave com payload diferente é conflito. Ordem de bloqueio consistente, testes concorrentes e rollback.
- Reconciliação: verificar saldo contra soma do histórico, sem corrigir silenciosamente divergências.

## 4. Agenda escolar — ADR-010

```mermaid
erDiagram
  families ||--o{ subjects : defines
  profiles ||--o{ school_timetables : child
  school_timetables ||--o{ class_periods : periods
  subjects o|--o{ class_periods : discipline
  families ||--o{ school_events : owns
  subjects o|--o{ school_events : subject
  school_events ||--o{ school_event_participants : participants
  profiles ||--o{ school_event_participants : child
  school_events ||--o{ school_task_requests : requests
  profiles ||--o{ school_task_requests : child
  school_events o|--o{ tasks : related
  subjects o|--o{ tasks : subject
  school_task_requests o|--o| tasks : created_task
```

### `subjects`
Subject — disciplina.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| name | text | não vazio |
| color_key | text? | token visual |
| archived_at | timestamptz? | preserva referências |

UQ ativa (family_id, nome normalizado).

### `school_timetables`
SchoolTimetable — grade semanal com vigência.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| child_profile_id | uuid | FK profiles child |
| title | text | identificação |
| starts_on, ends_on | date, date? | fim >= início |
| created_by | uuid | FK profiles guardian |
| created_at | timestamptz | servidor |
| archived_at | timestamptz? | inativa |

Proposta: uma grade ativa por data e criança, versões por vigência. Sem integração externa no MVP.

### `class_periods`
ClassPeriod — aula ou intervalo semanal.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| timetable_id | uuid | FK school_timetables |
| weekday | smallint | ISO 1–7 |
| starts_at, ends_at | time | fim > início |
| kind | enum | class, break, other |
| subject_id | uuid? | FK subjects; obrigatório class |

Proposta: impedir sobreposição de períodos na mesma grade/dia por restrição ou validação transacional. Disciplina da família.

### `school_events`
SchoolEvent — evento pontual, distinto de tarefa.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| family_id | uuid | FK families |
| created_by | uuid | FK profiles; criança ou responsável |
| title | text | não vazio |
| event_type | enum | exam, assignment, presentation, trip, other |
| subject_id | uuid? | FK subjects |
| event_date | date | data local |
| event_time | time? | opcional |
| description | text? | notas |
| created_at, updated_at | timestamptz | servidor |
| cancelled_at | timestamptz? | remoção lógica |

Criança pode adicionar evento diretamente para si e editar/cancelar os que criou. Responsável pode criar para uma ou mais crianças e administrar eventos familiares. Autoria original preservada. Cancelar evento não apaga tarefas/realizações. Proposta: sinalizar tarefas futuras relacionadas para revisão, sem cancelar silenciosamente.

Implementação incremental B14: o modelo físico inicial omite `subject_id` até B15, acrescenta `creator_kind` vinculado ao perfil e `version` bigint positiva; a API representa a versão por string decimal exata. Título até 120 caracteres, descrição opcional de até 1000, hora com precisão de minuto. A PK é o UUID idempotente de criação; o índice ativo é (family_id, event_date, id) para paginação. O contrato físico de B14 não modifica a proposta de vínculo escolar de B15.

### `school_event_participants`
SchoolEventParticipant.

| Campo | Tipo | Restrição |
|---|---|---|
| school_event_id | uuid | PK composta, FK school_events |
| child_profile_id | uuid | PK composta, FK profiles child |

Ao menos um participante da mesma família. Evento criado por criança: única participante é ela própria, inclusive após edição pelo responsável; autoria original imutável. Evento para vários filhos deve ter autoria do responsável. Criar/editar evento e participantes atomicamente.

### `school_task_requests`
SchoolTaskRequest — pedido infantil a partir de sugestão.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| school_event_id | uuid | FK school_events |
| child_profile_id | uuid | FK profiles child participante |
| suggestion_key | text | chave estável |
| title | text | snapshot da sugestão |
| duration_minutes | integer? | proposta |
| proposed_date | date | data sugerida |
| proposed_time, day_period | time?, enum? | exclusivos |
| status | enum | pending, accepted, declined |
| created_at | timestamptz | servidor |
| processed_by | uuid? | FK profiles guardian |
| processed_at | timestamptz? | decisão |
| created_task_id | uuid? | FK tasks, UQ |

Solicitante é a própria criança, derivada da sessão. UQ de pedido pending/accepted (event, child, suggestion_key); política de novo pedido após recusa a confirmar. Accepted exige tarefa, responsável e decisão; declined exige decisão sem tarefa. Responsável define programação/pontos/confirmação e gera tarefa/atribuição/ocorrências, sem pontuação.

Sugestões determinísticas por tipo/date (ex.: estudar para prova) não precisam ser persistidas se nunca escolhidas. **Responsável cria tarefa sugerida diretamente, sem pedido nem aprovação redundante.** A ação direta e a aceitação do pedido correspondente compartilham unidade lógica de deduplicação (família/evento/criança/suggestion_key), autoria e vínculo com evento. Serializar e validar no backend: repetição involuntária retorna tarefa existente após autorização, sem duplicar atribuição/ocorrências; tarefa manual intencional não é bloqueada. Migration deve implementar mecanismo persistido de exclusão concorrente (restrição/registro ou bloqueio transacional) e definir reabertura após arquivamento; escolha física permanece pendente. Criança cria o evento sem aprovação, mas demanda aprovação de tarefa sugerida. Não há integração com calendário externo nem necessidade de IA.

## 5. Preferências — ADR-011

```mermaid
erDiagram
  profiles ||--o| accessibility_preferences : accessibility
  profiles ||--o| appearance_preferences : appearance
```

### `accessibility_preferences`
AccessibilityPreferences.

| Campo | Tipo | Restrição |
|---|---|---|
| profile_id | uuid | PK, FK profiles |
| text_scale | smallint | nível 1–4, respeita SO |
| color_mode | enum | light, dark |
| contrast | enum | standard, high |
| typography | enum | default, readable, dyslexia |
| layout_complexity | enum | standard, simple |
| reduce_motion | boolean | independente |
| sounds_enabled | boolean | independente |
| updated_at | timestamptz | servidor |

Responsável administra próprias e das crianças autorizadas; criança lê próprias. Defaults no perfil ou fallback. Escalas concretas no design system; respeitar escala/necessidades do SO.

### `appearance_preferences`
AppearancePreferences.

| Campo | Tipo | Restrição |
|---|---|---|
| profile_id | uuid | PK, FK profiles |
| theme_key | text | token do catálogo em código |
| palette_key | text | paleta válida para tema |
| updated_at | timestamptz | servidor |

Criança escolhe tema estético próprio (dinossauros, princesas, etc.); responsável administra próprios e de suas crianças. Temas não anulam configurações de acessibilidade. Sem tabela de arte/tema. Modo foco é estado temporário da UI.

## 6. Comunicação — ADR-012

```mermaid
erDiagram
  profiles ||--o{ notifications : receives
  task_occurrences ||--o{ help_requests : requested_for
  profiles ||--o{ help_requests : child
```

### `notifications`
Notification — uma por destinatário.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| recipient_profile_id | uuid | FK profiles |
| family_id | uuid | FK families; escopo familiar da fonte, validado na criação |
| type | enum | help_requested, help_resolved, approval_pending, task_approved, task_returned, school_event_created, school_task_requested, school_task_processed, reward_redeemed, achievement_earned |
| source_kind | text | referência navegável validada |
| source_id | uuid | referência à origem |
| payload | jsonb | dados mínimos, esquema por type |
| dedupe_key | text | UQ (recipient_profile_id, dedupe_key) |
| created_at | timestamptz | servidor |
| read_at | timestamptz? | leitura individual |

source_kind/id são navegação polimórfica, não FK nem autoridade. Backend cria e deduplica. Antes de expor linha/payload ou marcar leitura, checar destinatário, vínculo familiar vigente e autorização da fonte protegida (não só ao abrir link). Se acesso revogado, negar conteúdo protegido, revalidar Realtime e limpar/desvincular cache/inscrição (ADR-007/012/015). family_id é escopo, não substitui checagem da fonte. Resumos por agregação; realtime seletivo quando conectado. No MVP não prometer push com app fechado. Modo foco não descarta alertas.

### `help_requests`
HelpRequest — apoio independente do estado da tarefa.

| Campo | Tipo | Restrição |
|---|---|---|
| id | uuid | PK |
| occurrence_id | uuid | FK task_occurrences |
| child_profile_id | uuid | FK profiles child, igual beneficiário |
| requested_by | uuid | FK profiles, igual criança |
| created_at | timestamptz | servidor |
| status | enum | open, resolved |
| resolved_by | uuid? | FK profiles guardian autorizado |
| resolved_at | timestamptz? | encerramento |
| response | text? | orientação |

UQ parcial (occurrence_id) WHERE status = open. Após resolver, nova solicitação permitida. Notificar responsáveis ativos e dar retorno à criança. Não alterar saldo, habilidade ou status da tarefa.


## 7. Integrações, acesso, RLS e operações — ADR-001/007

| Origem → destino | Regra |
|---|---|
| Perfil infantil → carteira | criar com zero atomicamente |
| Tarefa/ocorrência → habilidade | associação opcional, avaliação humana |
| Confirmação → histórico/carteira | crédito único, após confirmação |
| Avaliação/realização → conquista | regras determinísticas e idempotentes |
| Recompensa → resgate/carteira | débito atômico ou bônus sem custo |
| Evento → tarefa | vínculo explícito; evento não pontua |
| Pedido escolar → tarefa | só na aceitação; responsável cria direto |
| Perfil → preferências | configurações independentes |
| Ajuda/aprovação/evento/resgate/conquista → alerta | destinatários autorizados, deduplicação |

### 7.1 Predicados de autorização

- active_profile(auth.uid()): mapeamento ativo, perfil não arquivado; sem pareamento/revogado = sem acesso.
- is_active_guardian(family_id): guardian com vínculo ativo em família ativa.
- can_access_child(child_id): própria criança ativa em família ativa, ou responsável ativo da família.
- can_access_occurrence(occurrence_id): resolve a criança e aplica predicado anterior.
- Criança não lista dados irrestritos de família. Definições, disciplinas e grupos visíveis apenas quando pertinentes às próprias atribuições/agenda; recompensas ofertadas da família são visíveis.
- RLS em todas as tabelas expostas, grants mínimos, WITH CHECK quando houver mutação direta restrita. Privar profile_access, family_invitations e child_pairing_codes da consulta direta; retornar projeções seguras por funções.
- Helpers de RLS sem recursão, funções privilegiadas com search_path seguro, objetos qualificados, autorização explícita do ator, EXECUTE restrito. Nunca expor service_role. Revogar acesso mesmo durante sessão existente; revalidar em operações críticas. Realtime respeita autorizações.
- FKs simples não garantem mesma família ou papel. Usar FKs compostas quando apropriado e validar operações transacionais/constraints/triggers. Impedir modificação genérica de kind, family e ator. Nenhum cliente escreve snapshots, saldo, ledger, autorias ou estados protegidos diretamente.

### 7.2 Matriz RLS inicial

L = leitura; O = operação autorizada, via RPC/Edge ou superfície estritamente validada; — = negado. Coluna responsável pressupõe vínculo ativo e mesma família; criança pressupõe perfil ativo. Sessão não pareada e responsável autenticado sem vínculo não leem domínio. Exceções apenas para operações delimitadas de bootstrap (7.3), sem acesso direto a tabelas privadas/listagens.

| Tabelas | Responsável | Criança | Escrita protegida |
|---|---|---|---|
| families | L/O própria | L projeção mínima segura | configuração autorizada; projeção explícita, não leitura irrestrita de colunas |
| profiles | L/O próprios e filhos | L próprio | criação/edição de perfil permitida |
| family_memberships | L/O família | — | convite/revogação |
| profile_access | L projeção dispositivos/O revogar | — | backend de autenticação |
| family_invitations, child_pairing_codes | O emitir/revogar | — para tabela privada | backend privado; destinatário verificado/sessão infantil apta consomem via bootstrap, sem consulta direta |
| tasks, task_steps | L/O família | L próprios atribuídos/opções | CRUD e sugestões autorizadas |
| task_assignments, task_groups, task_group_items, task_group_assignments | L/O família | L próprios atribuídos/opções | responsável configura |
| task_occurrences, task_occurrence_steps | L/O filhos | L/O próprias | execução, confirmação |
| task_group_occurrences | L/O filhos | L/O próprias | seleção/reordenação |
| task_approvals | L/O filhos | L próprias decisões | responsável confirma/devolve |
| points_wallets, points_history_entries | L filhos | L próprios | somente operação atômica |
| skills | L/O família | L pertinentes | catálogo responsável |
| skill_progress | L/O filhos | L próprio | avaliação responsável |
| achievements | L catálogo | L catálogo | somente seed/backend |
| earned_achievements | L filhos | L próprias | avaliação idempotente backend |
| rewards | L/O família | L ofertadas | CRUD responsável |
| reward_redemptions | L/O filhos | L/O próprias | resgate com ator real, entrega responsável |
| subjects, school_timetables, class_periods | L/O filhos/família | L próprios pertinentes | responsável configura |
| school_events, school_event_participants | L/O família | L próprios; O criar e editar/cancelar os que criou | evento+participantes, validar autoria |
| school_task_requests | L/O filhos | L/O próprias | criança pede, responsável decide |
| accessibility_preferences | L/O próprias e filhos | L próprias | responsável |
| appearance_preferences | L/O próprias e filhos | L/O próprias | temas/paletas válidos |
| notifications | L/O próprias com vínculo/fonte vigentes | L/O próprias com vínculo/fonte vigentes | backend cria; verificar autorização antes de entregar payload ou marcar leitura |
| help_requests | L/O filhos | L/O próprias | criança pede; responsável resolve |

No caso de vínculo ou fonte revogada, não entregar conteúdo protegido sequer na própria notificação; verificar autorização vigente no backend e inscrições, não apenas navegação. A matriz de produto vigente está no ADR-007. Criança não altera papéis, atribuições, pontos, avaliação de habilidades, confirmação exigida ou preferências de acessibilidade.

### 7.3 Contratos iniciais de operações (nomes propostos)

| Operação | Ator | Efeito/limite |
|---|---|---|
| create_family / create_child | responsável autenticado; create_child exige vínculo ativo | identidade, vínculo, carteira, defaults transacionais; create_family bootstrap sem leitura genérica do domínio |
| invite_guardian / accept_invitation / revoke_membership | responsável ativo em emitir/revogar; destinatário autenticado/verificado em aceitar | convite uso único, e-mail, autorização; aceitar é bootstrap restrito |
| generate_pairing_code / pair_child_device / revoke_profile_access | responsável ativo em emitir/revogar; sessão infantil apta em parear | credencial temporária, consumo atômico, revogação; parear é bootstrap restrito sem leitura anterior |
| save_task / assign_task / archive_task | responsável | configuração+etapas, geração/reconciliação |
| save_group / assign_group | responsável | quantidade de opções, atribuição, geração |
| extend_occurrence_window | processo servidor | recuperação conhecida e idempotente |
| select_group_task / reorder_group | criança própria/responsável | bloquear sessão, preservar início e ordem |
| start_task / mark_step / submit_task | criança própria/responsável | validar estado, registrar autoria |
| approve_task / approve_tasks_batch / return_task / complete_for_child | responsável | transição, autoria, crédito único |
| redeem_reward / fulfill_reward | ambos no resgate; responsável entrega | saldo, idempotência, bônus |
| assess_skill | responsável | avaliação e conquista elegível |
| save_school_event / cancel_school_event | ambos, limites de autoria e participantes | evento e participantes atômicos |
| request_school_task / decide_school_task / create_suggested_task | criança pede; responsável decide/cria | tarefa+atribuição, sem aprovação fictícia |
| save_school_timetable | responsável | grade e vigência, períodos |
| request_help / resolve_help | criança/responsável | uma aberta; não altera pontos |
| mark_notifications_read | destinatário atualmente autorizado | só próprias com vínculo/fonte vigentes |
| update_accessibility / update_appearance | conforme matriz | opções autorizadas |

Operações administrativas de Auth/e-mail podem usar Edge Functions; não substituir transação PostgreSQL por várias requisições independentes. Erros de contrato estáveis: unauthorized, not_found/forbidden sem vazamento, invalid_state, conflict, insufficient_points, validation_error. Proposta de aprovação em lote: transação única, já confirmadas idempotentes; registro inválido/não autorizado rejeita lote inteiro. Definir bloqueios e tratamento de concorrência antes da implementação.

## 8. Índices e restrições de consulta

PK/UQ já geram índices; evitar duplicá-los. Definir nomes de constraints, índices de FK/filtros e confirmar planos de execução, inclusive com RLS. Exemplos propostos:

| Tabela | Colunas / filtro | Uso |
|---|---|---|
| profiles | (child_family_id) WHERE archived_at IS NULL | crianças da família |
| family_memberships | (guardian_profile_id, family_id) WHERE revoked_at IS NULL | autorização |
| profile_access | (profile_id) WHERE revoked_at IS NULL | dispositivos |
| family_invitations | (family_id, email_normalized), (expires_at) | convites |
| child_pairing_codes | (child_profile_id, expires_at), lookup de verificador seguro | pareamento |
| tasks, task_groups | (family_id) WHERE archived_at IS NULL | administração |
| task_assignments, task_group_assignments | (child_profile_id, starts_on) | geração |
| task_occurrences | (child_profile_id, scheduled_date); parcial WHERE status = 'awaiting_approval' | timeline e painel/pendências |
| task_occurrences | (task_id, scheduled_date) | reconciliação |
| task_occurrence_steps | UQ (occurrence_id, position) | etapas |
| task_approvals | (occurrence_id, created_at DESC) | decisões |
| task_group_occurrences | UQ (group_assignment_id, scheduled_date) | sessões |
| points_history_entries | (child_profile_id, created_at DESC) | extrato |
| skill_progress | PK (child_profile_id, skill_id) | progresso |
| earned_achievements | (child_profile_id, earned_at DESC) | conquistas |
| rewards | (family_id) WHERE archived_at IS NULL | loja |
| reward_redemptions | (child_profile_id, redeemed_at DESC) | resgates |
| school_timetables | (child_profile_id, starts_on) | vigência |
| class_periods | (timetable_id, weekday, starts_at) | aulas |
| school_events | (family_id, event_date) WHERE cancelled_at IS NULL | agenda |
| school_event_participants | (child_profile_id, school_event_id) | agenda infantil |
| school_task_requests | (child_profile_id, created_at) WHERE status = 'pending' | pedidos |
| notifications | (recipient_profile_id, created_at DESC), parcial read_at IS NULL | alertas |
| help_requests | (child_profile_id, created_at) WHERE status = 'open' | ajuda |

Validações entre linhas (número de opções, participantes, saldo/histórico, grades sobrepostas) não são CHECKs de uma linha; implementar via operações transacionais protegidas e restrições adicionais quando viável. FKs não devem propagar exclusão de históricos. Inativação impede novos vínculos/lançamentos sem apagar o passado.

## 9. Critérios de aceitação do esquema

| Cenário | Resultado esperado |
|---|---|
| Dois responsáveis convidados | mesmos direitos na família, não em outras |
| Criança em dois dispositivos | mesmo perfil e dados; revogação individual |
| Sessão anônima não pareada ou acesso revogado | nenhuma leitura/escrita de domínio; somente bootstrap autorizado por sessão apta |
| Responsável autenticado ainda sem vínculo | cria família ou aceita convite destinado a ele; não lê domínio/tabelas privadas |
| Criança consulta carteira/tarefa de irmão ou altera pontos | bloqueado |
| Criança adiciona evento próprio | aparece diretamente na agenda |
| Criança cria evento de irmão ou edita de outra autoria | bloqueado |
| Responsável cria sugestão diretamente | tarefa e ocorrências, sem pedido fictício |
| Aceitações concorrentes da mesma sugestão direta/pedido correspondente | uma tarefa/atribuição, retorno consistente após autorização |
| Responsável aceita pedido infantil | tarefa ligada ao pedido uma vez |
| Reexecutar geração | nenhum duplicado nem crédito |
| Editar tarefa após concluir | snapshot histórico intacto |
| Grupo choose_one de três opções | só uma obrigatória, sem falta pelas outras |
| Tarefa/ocorrência sem categoria ou visual explícito | fallback válido ou erro; nunca sem representação/categoria |
| Seleções concorrentes | escolha consistente, imutável após início |
| Criança conclui self | confirma e credita uma vez, se pontos positivos |
| Tarefa guardian submetida | aguarda, sem crédito |
| Responsável conclui pelo filho | ator responsável, crédito infantil |
| Devolver e retomar tarefa | feedback e histórico, sem penalidade |
| Duas aprovações simultâneas | um crédito |
| Lote com item não autorizado | rollback (contrato proposto) |
| Resgates concurrentes acima do saldo | apenas possíveis; nunca saldo negativo |
| Falha intermediária de crédito/débito | rollback integral |
| Repetir chave de resgate | não debita novamente |
| Responsável resgata pelo filho | ator responsável, saldo infantil |
| Resgate de bônus | gratuito e elegível, não restringe loja |
| Avaliar habilidade | nível observado, independente dos pontos |
| Pedir ajuda e resolver | retorno, sem alterar progresso/status/saldo |
| Dois responsáveis recebem alerta | leitura individual |
| Perda de vínculo, consulta a notificação já emitida | nova leitura/payload e entrega Realtime bloqueadas; cache/escopo invalidado |
| Pedido de ajuda em sessão conectada e atendimento noutra | atualização observável nas duas sessões; recuperação após desconexão |
| Criança escolhe tema | aparência própria, acessibilidade preservada |
| Modo simples / foco | uma atividade/ação por tela no simples; foco mantém temporizador/ajuda sem apresentação de alertas internos |
| Ambiente do banco novo | migrations/seeds/RLS reproduzíveis e testes passam |

## 10. Estratégia de implementação e pendências

Ordem por dependência:
1. Identidade/acesso, criação de família/perfil e helpers RLS.
2. Tarefas, etapas, atribuições, ocorrências e confirmações.
3. Carteira/histórico e integração com confirmação; grupos e geração antecipada.
4. Habilidades, conquistas, recompensas/resgates.
5. Agenda escolar e sugestões.
6. Preferências, notificações e ajuda.
7. Seeds sintéticos, testes de integração/isolamento/concorrência, contratos Web/Mobile e documentação.

**34 tabelas não equivalem a 34 telas nem a 34 serviços.** Priorizar fluxos verticais completos e migrations versionadas; não ampliar infra gratuitamente para o prazo de 29/01/2027. A ordem pode ser ajustada ao cronograma após confirmar o essencial do MVP.

**Propostas de detalhes ainda não implementados/validados:** fuso e mudança de fuso, horizonte de 30 dias, frequência/mecanismo agendado e recuperação de lacunas/versionamento; schema dos snapshots, conflitos de programação e estados concretos; retenção/remoção e formato/TTL/limites de pareamento; catálogo/limiares de conquistas e temas; entrega de experiência e eventual estorno; vigência de grades, cancelamento/edição de evento e repetição de pedido recusado; mecanismo persistido de idempotência da sugestão direta/pedido correspondente; política de lote; schemas privados, grants, constraints/triggers, índices e assinaturas RPC finais.

Nenhuma migration, seed, função SQL, configuração Supabase ou política RLS foi executada. As garantias são critérios verificáveis para a implementação, não resultados já obtidos. Diagramas representam relações de domínio principais; referências adicionais de auditoria estão no dicionário.

## 11. Registro de revisão de coerência — 26/12/2026

Categoria/visual com fallback, bootstrap restrito, escopo e proteção de notificações revogadas, deduplicação de sugestões, autoria e critérios de teste são explicitados após auditoria dos 19 ADRs. Continuam 34 tabelas; family_id em notifications é proposta de esquema, não migration executada. Mecanismo físico de deduplicação permanece pendência declarada. Semântica/persistência local do temporizador aprovada em TIMER-01, implementação e validação pendentes. Nenhuma escolha de stack foi alterada.

## 12. Rastreabilidade

- FIAP — POSTECH - FRNT - Hackathon - Fase 5.pdf.
- ADR-001 Estratégia de backend; ADR-002 Framework Web; ADR-003 Framework Mobile; ADR-004 Monorepo; ADR-005 Gerenciador de pacotes; ADR-006 Arquitetura interna.
- ADR-007 Identidade e acesso familiar; ADR-008 Tarefas e rotina; ADR-009 Gamificação; ADR-010 Agenda escolar.
- ADR-011 Acessibilidade e personalização; ADR-012 Alertas e notificações; ADR-013 Geração de ocorrências; ADR-014 Carteira e histórico de pontos.
- ADR-015 a ADR-019 (estado, UI, formulários, navegação e testes).
- Indice-Decisoes-e-Rastreabilidade-Hackathon.md: mapa vigente.
