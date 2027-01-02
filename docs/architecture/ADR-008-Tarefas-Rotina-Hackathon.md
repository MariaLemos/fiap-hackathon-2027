# ADR-008 — Modelo de tarefas, rotina e confirmação

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** separar tarefas cadastradas de suas ocorrências individuais por criança, com recorrência, execução guiada, escolhas e confirmação configurável.
- **Decisões relacionadas:** ADR-001 (backend), ADR-006 (arquitetura), ADR-007 (identidade e permissões).

## Revisão de coerência — 26/12/2026

ADR-013 definiu geração; ADR-014 definiu carteira/histórico. ADR-011/012/016 complementam UI e foco. Os critérios explicitam requisitos do PDF sem alterar ciclo de estados.

## Contexto

O enunciado exige uma linha do tempo diária organizada por períodos, tarefa guiada em etapas, temporizador visual, modo foco, escolha da ordem das tarefas ou de uma entre três opções, pedidos de ajuda, acompanhamento semanal, confirmação individual ou em lote e CRUD de tarefas com categoria, ícone, etapas, recorrência, horário, confirmação e pontos.

As tarefas podem ser recorrentes e atribuídas a mais de uma criança. O sistema deverá conservar as realizações históricas, registrar os responsáveis pelas ações e manter a consistência da pontuação quando diferentes dispositivos executarem operações concorrentes.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Cadastro de tarefa com estado único | Modelo inicial simples. | Sobrescreve ou dificulta a preservação das realizações anteriores; não representa adequadamente recorrência, histórico por criança ou aprovações independentes. |
| Cadastro de tarefa e ocorrência individual por criança/data | Distingue a definição da atividade de sua realização, permitindo histórico, recorrência, confirmações e pontuação independentes. | Exige modelar o ciclo de vida das ocorrências e definir como elas são materializadas sem duplicações. **Escolhida.** |

## Decisão

### Tarefas cadastradas

A definição de tarefa conterá, conforme aplicável:

- título, categoria e representação visual por ícone ou imagem; valores predefinidos válidos quando não houver escolha explícita;
- crianças atribuídas (uma ou mais, dentro da família);
- etapas opcionais para execução guiada;
- duração estimada para o temporizador;
- horário ou período do dia;
- configuração de recorrência;
- pontuação;
- nível de confirmação exigido.

Uma alteração no cadastro não deverá sobrescrever o histórico das ocorrências já realizadas. ADR-013 e o modelo relacional descrevem identificadores, snapshots e reconciliação de ocorrências futuras elegíveis; contratos físicos serão validados nas migrations.

### Ocorrências

Cada ocorrência representará uma oportunidade de execução de uma tarefa por uma criança em uma data/período. Ocorrências de diferentes filhos serão independentes, mesmo quando derivadas da mesma tarefa.

O modelo deverá permitir identificar o status, início e conclusão quando aplicáveis, etapas realizadas, autor da ação, dados necessários para confirmação e a pontuação prevista ou concedida.

### Recorrência

A versão inicial deverá contemplar:

- tarefa única;
- recorrência diária;
- recorrência semanal com seleção de dias da semana;
- horário específico ou período do dia (manhã, tarde, noite).

A estratégia de materialização e data local consta do ADR-013 (janela antecipada, geração idempotente e fuso da família); agendamento S1-04 aprovado em 31/12/2026 no ADR-013 (Cron horário, horizonte de 30 dias inclusivos); ativação e prova operacional separadas. O backend deverá garantir unicidade da ocorrência correspondente e evitar duplicações.

### Fluxo de execução e confirmação

O ciclo conceitual inclui pendência, execução, realização e conclusão confirmada. Quando for necessária confirmação de responsável, a realização permanece aguardando confirmação até ser aprovada ou devolvida para uma nova tentativa.

| Nível | Comportamento |
| --- | --- |
| Autoconfirmação | A criança registra a realização; a conclusão é confirmada e os pontos são creditados em operação autoritativa. |
| Confirmação do responsável | A criança registra a realização; a ocorrência aguarda confirmação. Os pontos são creditados somente após aprovação. |

Um responsável poderá marcar a tarefa como realizada e confirmá-la em nome da criança no mesmo fluxo, conforme o ADR-007. A aprovação individual ou em lote deverá preservar a rastreabilidade de cada ocorrência.

Não será exigida comprovação por foto ou vídeo na versão inicial.

A conclusão e o crédito de pontos deverão ser transacionais e idempotentes, impedindo duplicidade mesmo em caso de concorrência, repetição de requisições ou aprovação simultânea.

### Escolhas da criança — Eu escolho

Serão contempladas as duas modalidades previstas no enunciado:

- **Escolher a ordem:** a criança poderá decidir a sequência das atividades que o responsável disponibilizar como flexíveis.
- **Escolher uma entre três opções:** o responsável define três alternativas, e a criança seleciona uma para executar naquela oportunidade; as alternativas não selecionadas não constituem obrigações pendentes nem concedem pontos.

A representação física, regras de edição e limites de cada escolha serão detalhados posteriormente. A seleção deverá ser persistida e validada pelo backend.

### Tarefas guiadas, modo foco e auxílio

Etapas guiadas, duração e temporizador são recursos da execução. Linha do tempo agrupa manhã/tarde/noite, mostra uma atividade em destaque por vez, com ícones e fotos grandes; catálogo/fallback asseguram categoria e referência visual para cada tarefa, sem obrigar upload.

Modo foco, temporizador e pedido de ajuda são independentes de conclusão e pontuação. Foco suprime apresentação de alertas internos, preserva pedido de ajuda e mostra relógio visual de quanto falta (ADR-011/012). Política do temporizador aprovada por Maria em 29/12/2026 às 12h00 BRT (TIMER-01, detalhamento §2 de Pendencias-Tecnicas-Hackathon-Propostas.md); implementação/validação pendentes. A tarefa guiada oferece relógio visual: duração da etapa quando configurada ou da tarefa sem etapas; na ausência de duração, selecionar explicitamente um valor editável, sugerido inicialmente em 10 minutos. Relógio de apresentação local por identidade, ocorrência e etapa opcional, persistido somente no dispositivo, sem sincronização do relógio entre dispositivos. Usar deadline absoluto em UTC enquanto em execução, restante na pausa manual; segundo plano não pausa automaticamente e a recarga no mesmo dispositivo recupera o estado. Chegada a zero apenas informa gentilmente: nunca conclui, penaliza, autoriza ou altera pontos. Troca de identidade limpa/desvincula o estado; conclusão ou cancelamento remoto encerra relógio e foco com feedback. Ajuda continua acessível; integração de ajuda/alertas persistidos depende de B16. Sem promessa de alerta do sistema operacional em segundo plano; mudança manual de relógio afeta apenas a apresentação.

### Princípios de motivação

- Tarefas não realizadas não resultarão em desconto de pontos.
- Pedidos de ajuda não gerarão penalidade.
- Um responsável poderá devolver uma tarefa para nova tentativa com feedback construtivo.
- A criança poderá retomar a atividade sem perder pontos conquistados anteriormente.
- A confirmação, o feedback e o progresso deverão apoiar a autonomia infantil, sem adotar punições como mecanismo de motivação.

## Justificativa

A separação entre definição e ocorrência permite atender à recorrência, linha do tempo, histórico semanal, múltiplas crianças e aprovações sem sobrescrever dados anteriores. Os dois níveis iniciais de confirmação atendem ao requisito de configuração sem introduzir comprovação por mídia ou outros fluxos não exigidos.

A escolha de ordem e de alternativas oferece participação da criança no planejamento da rotina. A execução guiada, o modo foco e os pedidos de ajuda devem favorecer autonomia e acessibilidade sem tornar as regras de estado mais complexas do que o necessário.

## Consequências

### Positivas

- Histórico preservado por criança e realização.
- Pontuação e confirmação independentes para cada ocorrência.
- Suporte a rotinas recorrentes e escolhas configuráveis.
- Base consistente para painel semanal, gamificação e auditoria.
- Fluxo de execução compartilhável entre Web e Mobile.

### Negativas e mitigação

- **Recorrência e histórico:** definir materialização, fuso horário, unicidade e comportamento após alterações de cadastro.
- **Aprovações concorrentes:** implementar transações e idempotência no backend, com testes de concorrência.
- **Escolhas e ordenação:** impedir que alternativas descartadas apareçam como tarefas obrigatórias e registrar a escolha de forma consistente.
- **Temporizadores:** validar pausa, retomada e diferenças entre plataformas; o temporizador não deverá ser a autoridade para concessão de pontos.
- **Devolução para nova tentativa:** manter feedback e histórico sem criar penalidade ou duplicação de pontuação.
- **Gamificação:** pontos, habilidades, conquistas e recompensas seguem ADR-009/014; critérios de marcos e catálogo ainda serão detalhados.

## Verificação da decisão

- Uma tarefa recorrente deverá aparecer nas datas previstas e manter a realização anterior.
- Uma tarefa atribuída a duas crianças deverá produzir ocorrências e históricos independentes.
- A realização com autoconfirmação deverá conceder pontos uma única vez.
- A realização com confirmação de responsável deverá aguardar aprovação; um responsável poderá concluir e confirmar em nome da criança.
- Aprovação individual e em lote deverão preservar autoria e integridade dos pontos.
- As duas modalidades de escolha funcionam sem gerar obrigações indevidas; em escolha concorrente, somente uma alternativa fica ativa.
- Linha do tempo inclui períodos, destaque, ícones/fotos grandes e categoria e referência visual para tarefa/ocorrência.
- Pausa, retomada e retorno do temporizador são previsíveis; foco não apresenta alertas internos nem impede pedir ajuda.
- Pedidos de ajuda, modo foco e retomada não deverão causar penalização.
- Web e Mobile deverão operar sobre as mesmas ocorrências e estados persistidos.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 2–5 (rotina, autonomia, tarefas guiadas, confirmação e gamificação).
- ADR-001, ADR-006 e ADR-007.

### Política B10.2 aprovada
- Aprovar individualmente ou em lote; erro de uma ocorrência não compromete as demais (decisão explícita de Maria).
- Lote de até 50 ocorrências da seleção autorizada, cada uma por RPC individual transacional, com resultado próprio, reconsulta de resultados indeterminados e nova tentativa apenas de itens não confirmados, sem repetir créditos. A autorização, o estado e a identidade da tentativa são revalidados a cada transação.
- Devolução requer feedback construtivo; retomada explícita preserva as etapas já feitas, autoria e datas, cria nova identidade, mantém a submissão anterior e a decisão de devolução no histórico. Sem penalidade ou crédito antes da aprovação; clientes legados só podem enviar/aprovar/concluir a primeira tentativa.
