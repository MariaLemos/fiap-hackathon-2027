# ADR-013 — Geração antecipada de ocorrências de tarefas

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** materializar antecipadamente as ocorrências de tarefas em uma janela móvel de planejamento.
- **Decisões relacionadas:** ADR-001 (backend), ADR-007 (identidade), ADR-008 (tarefas e rotina), ADR-009 (gamificação).

## Revisão de coerência — 26/12/2026

O modelo relacional detalha datas locais, timestamps e fuso IANA da família; o horizonte de 30 dias, mecanismo e frequência eram propostas iniciais; a decisão S1-04 de 31/12/2026 confirma esses parâmetros abaixo. Mudança de fuso permanece assunto separado. ADR-008/014 preservam escolhas, snapshots e crédito exclusivamente na confirmação.

## Contexto

Tarefas possuem configuração de recorrência, horário ou período, atribuição a crianças, etapas, pontuação e nível de confirmação. Cada realização deve possuir estado e histórico independentes, conforme o ADR-008.

A rotina diária e o painel semanal necessitam de ocorrências futuras e passadas consistentes. Alterações em uma definição não devem sobrescrever a realização histórica nem conceder pontos indevidos. Também é necessário evitar duplicação quando Web, Mobile e processos servidores acessarem a mesma rotina.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações |
| --- | --- | --- |
| Geração sob demanda ao consultar a rotina | Cria registros quando necessários e evita um processo periódico inicial. | Pode aumentar a carga das consultas, exige cuidado para reconstruir ocorrências históricas e pode introduzir diferenças quando alterações de configuração ocorrem antes da materialização. |
| Geração antecipada em janela móvel | Disponibiliza ocorrências para consultas da rotina e do painel semanal, favorece histórico consistente e permite controlar o horizonte de planejamento. | Exige manutenção da janela, reconciliação das alterações futuras e prevenção de registros duplicados. **Escolhida.** |
| Geração integral de todas as ocorrências futuras | Simplifica consultas para tarefas com fim bem definido. | Inviável para recorrência sem data final e pode gerar volume de registros sem utilidade imediata. |

## Decisão

Materializar ocorrências de forma antecipada no backend, utilizando uma janela móvel finita que será estendida periodicamente, inclusive para tarefas recorrentes sem data de término.

- A criação/atribuição de uma tarefa deverá disponibilizar suas ocorrências previstas no horizonte de planejamento.
- Um processo servidor deverá manter e estender a janela. Após interrupção, recuperar a janela a partir da data local atual, sem fabricar ocorrências, realizações ou pontos das datas passadas que não foram materializadas.
- **S1-04 aprovado por Maria em 31/12/2026 às 20h59 BRT:** Supabase Cron (pg_cron) a cada hora, janela de 30 dias inclusivos (hoje local + 29), fuso IANA da família; extensão prospectiva sem preencher lacunas passadas. Ativação remota, aplicação de migrations e validação operacional são gates separados.
- A geração respeitará recorrência, vigência, dias da semana, atribuições, data e horário/período aplicáveis. O modelo relacional propõe fuso IANA da família, data local e timestamps UTC; política de mudança de fuso/limites da janela será detalhada antes das migrations.
- O backend deverá garantir unicidade por oportunidade de execução e idempotência da geração. Para tarefas com uma ocorrência por atribuição e data, uma restrição equivalente à combinação assignment_id + scheduled_date é uma candidata inicial.
- As ocorrências deverão guardar os dados necessários para preservar o contexto histórico, como pontuação prevista, confirmação exigida e etapas. O mecanismo de snapshot/versionamento será detalhado no esquema.
- Alterações em definições poderão refletir nas ocorrências futuras ainda não iniciadas. Ocorrências passadas e ocorrências já iniciadas, realizadas, aprovadas ou encerradas deverão manter seu histórico.
- Cancelamentos ou remoções deverão preservar o histórico necessário, sem simplesmente excluir ocorrências realizadas.
- A geração de ocorrências não concederá pontos; os créditos continuarão restritos à conclusão confirmada e às operações transacionais do ADR-008 e ADR-009.

A implementação agendada deve respeitar a cobertura de sobreposição B09 já autorizada sem impersonar responsável, usar o lock de família antes dos demais registros e preservar escolhas e snapshots de execução. Processar lotes limitados, tratar família ocupada/falha como pendente de retomada e monitorar estado privado. A política de mudança de fuso continua pendente.

## Justificativa

1. A geração antecipada atende à necessidade de apresentar a programação diária e semanal.
2. A janela finita evita materializar indefinidamente tarefas recorrentes.
3. Ocorrências materializadas permitem representar pendências e históricos de forma independente da configuração atual da tarefa.
4. A centralização da geração no backend permite preservar consistência entre as plataformas.
5. A unicidade e a idempotência reduzem o risco de duplicação em execuções repetidas ou concorrentes.

## Consequências

### Positivas

- Consultas de rotina baseadas em registros previamente materializados.
- Histórico por criança, atribuição e data preservado.
- Suporte a planejamento semanal e tarefas recorrentes sem limite fixo.
- Controle do volume de registros futuros.

### Negativas e mitigação

- **Processo adicional de manutenção:** implementar extensão e recuperação prospectiva da janela; monitorar falhas sem depender exclusivamente do acesso de um usuário.
- **Alterações de tarefas:** reconciliar apenas ocorrências futuras elegíveis e preservar snapshots históricos.
- **Concorrência:** utilizar restrições de unicidade e operações idempotentes no banco.
- **Regras temporais:** definir data local, fuso horário, vigência e comportamento nos limites da janela.
- **Complexidade de escolhas:** não confundir as opções de um grupo de seleção com ocorrências obrigatórias independentes; modelar e validar esse fluxo separadamente.

## Verificação da decisão

- Uma tarefa semanal deverá gerar antecipadamente as ocorrências esperadas para cada criança atribuída.
- Executar novamente o processo não deverá duplicar ocorrências.
- A janela deverá ser estendida após uma falha e o retorno do serviço, sem inventar ocorrências anteriores à data local de retomada.
- Mudanças de pontuação, etapas ou recorrência não deverão modificar o histórico já encerrado.
- A geração não deverá conceder pontos nem substituir o fluxo de confirmação.
- Web e Mobile deverão consultar ocorrências consistentes.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–5 (linha do tempo, recorrência, confirmação e painel semanal).
- ADR-001, ADR-007, ADR-008 e ADR-009.
