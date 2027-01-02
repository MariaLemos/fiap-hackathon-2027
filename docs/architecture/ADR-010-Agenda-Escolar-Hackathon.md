# ADR-010 — Agenda escolar, grade de horários e sugestões de tarefas

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** manter agenda escolar, grade semanal e tarefas como conceitos distintos, integrados na rotina; sugerir tarefas conforme o tipo de compromisso escolar e permitir que a criança cadastre seus próprios eventos.
- **Decisões relacionadas:** ADR-007 (identidade e permissões), ADR-008 (tarefas e rotina), ADR-009 (gamificação).
- **Complemento ao ADR-007:** as permissões escolares detalhadas neste documento ampliam a autonomia da criança na agenda, mantendo os controles sobre tarefas e pontuação.

## Revisão de coerência — 26/12/2026

A matriz do ADR-007 e o modelo relacional complementam esta decisão. Aceitação direta e aceitação de pedido correspondente devem impedir duplicidade involuntária, mesmo por responsáveis distintos, sem bloquear tarefas manuais intencionais.

## Contexto

O Hackathon prevê provas, entregas e eventos escolares na mesma linha do tempo da rotina infantil. A grade de horários semanais foi aprovada como funcionalidade complementar para fortalecer a integração entre escola e família.

Também foi aprovada a proposta de sugerir tarefas preparatórias conforme o tipo de evento escolar, como estudo e revisão antes de uma prova. Crianças e adolescentes devem poder participar da organização da própria agenda, sem obter autorização administrativa ou conceder pontos a si mesmos.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Representar compromissos e horários escolares como tarefas | Reutilização direta do modelo de execução e agenda. | Mistura eventos informativos com atividades executáveis e pode induzir pontuação ou estados de aprovação indevidos. |
| Agenda escolar isolada da rotina | Separação clara dos dados escolares. | Exige que a criança consulte calendários distintos, contrariando a integração pretendida pelo enunciado. |
| Modelos escolares próprios, integrados à mesma linha do tempo | Distingue horários recorrentes, eventos pontuais e tarefas, mantendo uma visão conjunta da rotina. | Requer integrar diferentes fontes de dados na apresentação. **Escolhida.** |

Para as sugestões de atividades, serão utilizadas regras determinísticas por tipo de evento. Não será exigida integração com IA nem sistemas externos.

## Decisão

### Agenda escolar

Eventos escolares serão registros pontuais vinculados a uma ou mais crianças da família, com título, tipo, descrição opcional, data, horário opcional e disciplina associada quando pertinente.

Tipos inicialmente previstos: prova, entrega de trabalho, apresentação, passeio escolar e outros eventos escolares. Os tipos e demais campos poderão ser refinados ao detalhar o modelo físico.

Eventos serão apresentados na linha do tempo infantil e no painel semanal dos responsáveis. Não concederão pontos automaticamente, pois não são, por si só, ocorrências de tarefas.

### Grade escolar

- Permitir cadastro de disciplinas e grade semanal por criança.
- Cada período escolar terá dia da semana, horários de início e término e disciplina ou identificação aplicável.
- A grade poderá possuir período de vigência, facilitando alterações de semestre ou ano letivo sem perder o contexto anterior.
- A grade será visualizável semanalmente e seus horários deverão integrar a rotina diária.
- Provas, entregas e outros eventos poderão ser associados a disciplinas.
- Não serão atribuídos pontos pela mera existência de horário de aula.

A estratégia de representação de intervalos, sobreposição de horários, alterações extraordinárias e calendário letivo será refinada posteriormente, mantendo o escopo inicial simples.

### Sugestões de tarefas relacionadas

Ao cadastrar ou visualizar um evento escolar elegível, o sistema deverá disponibilizar sugestões de atividades preparatórias, calculadas a partir do tipo e da data do evento.

| Tipo de evento | Exemplos de sugestões |
| --- | --- |
| Prova | Estudar conteúdo, resolver exercícios, revisar matéria. |
| Entrega de trabalho | Pesquisar, desenvolver, revisar e preparar a entrega. |
| Apresentação | Preparar material, ensaiar e revisar. |
| Passeio escolar | Separar materiais, organizar mochila e conferir autorização. |
| Evento escolar | Preparar materiais ou vestimenta, conforme o compromisso. |

- Sugestões não serão automaticamente tarefas obrigatórias.
- O responsável poderá aceitar sugestões individualmente ou em conjunto e editar título, data, horário, duração, pontos e confirmação.
- A criança poderá solicitar a inclusão das atividades sugeridas na rotina.
- A criação das tarefas deverá passar por confirmação do responsável; a criança não poderá atribuir pontos a si mesma.
- As tarefas efetivamente criadas manterão vínculo opcional com o evento de origem e serão processadas pelo módulo de tarefas já definido no ADR-008.
- As datas sugeridas deverão evitar períodos retroativos e considerar os horários disponíveis. As regras exatas de antecedência e tratamento de conflitos serão definidas durante a implementação.
- Alterações ou remoção de um compromisso não deverão destruir silenciosamente o histórico de tarefas realizadas. O tratamento de tarefas futuras vinculadas será definido posteriormente.

### Permissões

| Ação | Responsável | Criança |
| --- | --- | --- |
| Cadastrar evento escolar | Sim, para filhos da família | Sim, exclusivamente para si mesma |
| Editar ou excluir eventos | Eventos dos filhos | Eventos cadastrados pela própria criança |
| Configurar disciplinas e grade escolar | Sim | Não |
| Visualizar eventos e horários | Filhos da família | Próprios |
| Solicitar tarefas sugeridas | Sim | Sim, para si mesma |
| Confirmar criação de tarefas pontuadas | Sim | Não |

Eventos escolares cadastrados pela criança não exigirão aprovação prévia do responsável. Evento de autoria infantil permanece limitado à própria criança inclusive em edição por responsável; evento para vários filhos deve ter autoria do responsável. Autoria original imutável. As permissões deverão ser aplicadas no backend à identidade real e ao perfil relacionado, preservando o isolamento entre famílias.

### Contrato físico incremental B14 (PA-08)

A primeira entrega da agenda contém `school_events` e `school_event_participants`. A associação opcional a disciplina, grade, solicitações e sugestões fica para B15; as regras conceituais acima continuam vigentes. Eventos não alteram ocorrências, carteiras ou histórico de pontos.

- As tabelas são protegidas por RLS, sem acesso direto para anon/authenticated; operações de leitura e escrita utilizam RPCs `list_school_events`, `save_school_event` e `cancel_school_event`. A sessão e o vínculo vigente determinam o escopo, sem confiar em autoria fornecida pelo cliente.
- Criação com UUID explícito e repetição idempotente apenas pelo autor original, versão inicial e mesmos dados normalizados; edição/cancelamento verifica versão esperada. A autoria e data de criação são imutáveis. Cancelamento é lógico, sem ressurreição. Lock familiar seguido do evento e nova verificação de acesso protege concorrência com revogação.
- Participantes válidos da família são validados atomicamente. O DTO infantil revela somente o próprio participante; a visão responsável projeta participantes ativos sem duplicar um evento compartilhado; registros ocultos por arquivamento de todos os participantes não podem ser modificados pela RPC.
- Data e hora são locais, hora opcional (sem converter ausência de hora em meia-noite). Listagem limitada a intervalo inclusivo de até 31 dias, paginação por data e UUID, sem truncamento silencioso. A apresentação combina eventos e tarefas como tipos distintos sem computar o evento em status, contagens ou pontos.

Aceite B14 exige PostgreSQL real, testes de autorização e concorrência, CT/RNTL, E2E Web e Maestro Android, capturas efetivas, e publicação somente após CI e compatibilidade de schema. Código local não comprova este aceite.

## Entidades conceituais

| Entidade | Responsabilidade |
| --- | --- |
| `Subject` | Disciplina escolar. |
| `SchoolTimetable` | Grade semanal de horários vinculada a uma criança, com vigência quando aplicável. |
| `ClassPeriod` | Período integrante da grade escolar. |
| `SchoolEvent` | Compromisso escolar pontual. |

O mecanismo de sugestões poderá utilizar regras e objetos de entrada/saída do caso de uso sem necessariamente gerar uma tabela por sugestão. O modelo relacional define solicitações infantis persistidas, estados e vínculo com tarefas. Criação direta pelo responsável não exige pedido fictício; aceitação direta e aceitação de solicitação correspondente compartilham proteção transacional contra duplicidade involuntária por evento, criança e sugestão estável. Repetição retorna a tarefa existente após autorização. Chave/constraint física e nova criação intencional após arquivamento ficam abertas antes da migration. A nomenclatura final deverá preservar conceitos de negócio expressivos.

## Justificativa

1. Separar tarefas de eventos e horários evita atribuir estados de execução e pontos a compromissos meramente informativos.
2. A grade semanal reforça a visão integrada da rotina escolar, com reutilização da composição da linha do tempo.
3. Sugestões de tarefas transformam eventos em oportunidades de planejamento da rotina, sem exigir IA ou integrações externas.
4. O cadastro de eventos pela própria criança apoia autonomia, preservando o controle parental sobre tarefas pontuadas.
5. As funcionalidades complementares foram definidas de forma compatível com as regras de segurança, histórico e gamificação existentes.

## Consequências

### Positivas

- Rotina diária com compromissos escolares e familiares reunidos.
- Grade semanal acessível para responsáveis e crianças.
- Capacidade de planejar atividades antes de provas e entregas.
- Maior autonomia infantil na organização da agenda.
- Reutilização do módulo de tarefas e seus mecanismos de pontuação após confirmação.

### Negativas e mitigação

- **Complexidade temporal:** definir regras de vigência, datas e horários coerentes com a rotina e evitar modelar um calendário escolar abrangente desnecessariamente.
- **Duplicidade de sugestões:** distinguir sugestões de tarefas confirmadas e preservar a referência ao evento de origem.
- **Permissões adicionais:** limitar cadastro/edição infantil ao próprio perfil e preservar autoria; nenhuma operação deverá permitir criar pontos arbitrariamente.
- **Conflitos de agenda:** apresentar datas/horários sugeridos e permitir ajuste antes da criação.
- **Modificação de eventos:** preservar históricos e definir o tratamento das tarefas futuras vinculadas.
- **Escopo:** não implementar integração escolar externa, importação automática, frequência, boletins, notas ou calendários letivos complexos inicialmente.

## Verificação da decisão

- Um responsável deverá cadastrar disciplinas, grade semanal e eventos de seus filhos.
- A criança deverá cadastrar eventos próprios sem depender de aprovação prévia e não deverá modificar a agenda de outros perfis.
- Eventos e horários escolares deverão aparecer integrados à linha do tempo; a grade deverá ser consultável semanalmente.
- Uma prova deverá gerar sugestões preparatórias com datas anteriores ao evento, quando possível.
- A criança poderá solicitar tarefas sugeridas, mas a criação e a pontuação deverão depender da confirmação de um responsável.
- A seleção de sugestões deverá originar tarefas vinculadas ao evento, sem gerar pontos automaticamente.
- Web e Mobile deverão acessar a mesma agenda e os mesmos controles de autorização.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 2–5 (rotina familiar, autonomia, escola e agenda).
- ADR-007, ADR-008 e ADR-009.
