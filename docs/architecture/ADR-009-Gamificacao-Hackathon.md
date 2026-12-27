# ADR-009 — Modelo de gamificação e nomenclatura do domínio

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** separar pontos, desenvolvimento de habilidades e conquistas, conectando os sistemas mediante recompensas configuráveis e mantendo nomes de entidades expressivos.
- **Decisões relacionadas:** ADR-001 (backend), ADR-007 (permissões familiares), ADR-008 (tarefas e rotina).

## Revisão de coerência — 26/12/2026

ADR-014 complementa pontos com carteira materializada mais histórico. Histórico permanece autoritativo; carteira não é fonte independente. Habilidades e conquistas são distintas da moeda de troca.

## Contexto

O enunciado exige que a criança possa acompanhar o progresso, conquistas e habilidades, além de trocar pontos por experiências cadastradas pela família. Também critica modelos que recompensam somente a quantidade de tarefas, sem incentivar autonomia ou reconhecer o domínio de habilidades.

O sistema deve preservar a consistência dos créditos e débitos efetuados por crianças e responsáveis, impedir duplicações e resgates acima do saldo, e evitar punições associadas a tarefas não realizadas ou pedidos de ajuda.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Pontuação única como medida de progresso e moeda | Modelo simples e claro para cálculo de recompensas. | Confunde quantidade de realizações com desenvolvimento de habilidades; não atende adequadamente à direção de gamificação presente no enunciado. |
| Pontos, habilidades e conquistas como mecanismos distintos e complementares | Diferencia progresso qualitativo, reconhecimento e troca por experiências. | Requer modelar o histórico de pontos e os marcos de habilidades separadamente. **Escolhida.** |

## Decisão

### Pontos

- Cada tarefa possui pontuação configurada pelo responsável.
- A conclusão confirmada da ocorrência credita pontos à criança conforme o ADR-008.
- O resgate de recompensa por pontos debita o saldo da criança correspondente.
- O saldo será derivável do histórico autoritativo de movimentações, em vez de depender apenas de um valor mutável sem histórico.
- Créditos e resgates serão registrados de forma transacional, com identificação da criança, operação de origem e, quando aplicável, ator responsável.
- O backend deverá impedir créditos duplicados e resgates acima do saldo, inclusive sob concorrência.
- Tarefas não realizadas e pedidos de ajuda não causarão descontos de pontos.

A materialização foi definida no ADR-014: carteira como projeção atualizada atomicamente com histórico autoritativo, sem saldo negativo. Modelo relacional propõe restrições e contratos a validar na implementação.

### Habilidades e evolução

Uma tarefa poderá ser associada a uma habilidade. O progresso individual será acompanhado de maneira independente do saldo de pontos e não será determinado exclusivamente pela quantidade de tarefas realizadas.

Níveis iniciais propostos e aprovados no modelo:

| Nível | Significado |
| --- | --- |
| Aprendendo | Conhece ou começa a conhecer as etapas da atividade. |
| Praticando | Executa a atividade com orientação quando necessária. |
| Autonomia | Realiza a atividade com a autonomia adequada às suas necessidades. |

O responsável poderá reconhecer a evolução com base no desempenho observado. Pedir ajuda não reduzirá o nível da habilidade nem a pontuação. Os níveis iniciais Aprendendo, Praticando e Autonomia são os já aprovados acima; critérios específicos, catálogo e interação de avaliação serão detalhados respeitando diferenças individuais.

### Conquistas

O sistema poderá reconhecer automaticamente marcos positivos, incluindo a primeira tarefa concluída, a prática de habilidades diferentes e o desenvolvimento de autonomia em uma habilidade. A criança deverá poder consultar suas conquistas e progresso.

Os gatilhos de conquistas deverão ser definidos explicitamente e impedir a concessão duplicada do mesmo marco quando esta não for prevista.

### Recompensas e experiências

- Responsáveis poderão cadastrar experiências familiares com custo em pontos.
- Crianças poderão resgatar recompensas próprias.
- Responsáveis poderão resgatar recompensas em nome de filhos, conforme o ADR-007.
- O resgate deverá preservar o histórico da criança e identificar o ator real.
- Conquistas de habilidade poderão desbloquear experiências bônus configuradas pela família, sem consumo de pontos para esse bônus e sem restringir a loja comum.

A estratégia de disponibilização, concessão e resgate dos bônus será detalhada posteriormente. Pontos, habilidades e conquistas permanecem independentes e nenhuma penalização será introduzida como mecanismo de motivação.

## Nomenclatura aprovada das entidades

| Entidade | Responsabilidade |
| --- | --- |
| `PointsHistoryEntry` | Registro de pontos recebidos ou utilizados, relacionado à sua origem. |
| `Skill` | Habilidade que pode ser desenvolvida. |
| `SkillProgress` | Progresso individual em uma habilidade. |
| `Achievement` | Definição de conquista disponível. |
| `EarnedAchievement` | Conquista obtida pela criança. |
| `Reward` | Recompensa configurada pela família. |
| `RewardRedemption` | Registro de resgate de uma recompensa. |

A nomenclatura deverá expressar a responsabilidade do conceito de negócio, evitando nomes baseados exclusivamente nos relacionamentos físicos de banco de dados. A mesma convenção será aplicada aos demais módulos durante a modelagem. Os nomes de tabela, cardinalidades e campos ainda não são definidos por este ADR.

## Justificativa

1. Pontos representam uma moeda de troca, enquanto habilidades representam evolução qualitativa; combinar ambos em uma única medida criaria incentivos inadequados.
2. Conquistas permitem reconhecer marcos e conectar a evolução às experiências oferecidas pela família.
3. O histórico de movimentações favorece rastreabilidade, reconciliação e integridade concorrente.
4. O resgate e crédito devem ser realizados no backend, preservando os mesmos controles para Web e Mobile.
5. Nomes expressivos facilitam compreensão, comunicação e manutenção das regras de negócio.

## Consequências

### Positivas

- Evolução de habilidades não reduzida à quantidade de tarefas.
- Progresso e conquistas visíveis para crianças e responsáveis.
- Histórico de pontos e resgates rastreável.
- Possibilidade de reconhecer autonomia por experiências bônus.
- Entidades com nomes alinhados ao domínio.

### Negativas e mitigação

- **Complexidade adicional:** manter três mecanismos simples e explicitar suas responsabilidades, evitando um sistema abrangente de XP ou níveis não requeridos.
- **Concorrência:** garantir transações, idempotência e restrições no backend.
- **Avaliação de habilidades:** não inferir domínio apenas por frequência; permitir reconhecimento contextual pelo responsável.
- **Bônus e conquistas:** definir gatilhos inequívocos, evitando concessão automática repetida.
- **Motivação externa excessiva:** não bloquear a loja comum por nível de habilidade nem penalizar pedidos de ajuda ou tarefas pendentes.
- **Modelagem física:** validar a suficiência dos registros, cardinalidades e consultas antes de implementar.

## Verificação da decisão

- Uma tarefa confirmada deverá acrescentar pontos uma única vez ao perfil correto.
- Resgates simultâneos não poderão ultrapassar o saldo.
- O histórico deverá registrar operações realizadas pela criança ou pelo responsável.
- O progresso de uma habilidade poderá ser reconhecido independentemente da quantidade de tarefas.
- Conquistas deverão ser visíveis e atribuídas conforme os gatilhos definidos.
- A loja deverá permitir resgatar experiências por pontos, e experiências bônus não deverão exigir desconto de pontos.
- Nenhum pedido de ajuda deverá acarretar perda de pontos ou nível de habilidade.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 2–5 (gamificação, autonomia, habilidades, progresso e loja de trocas).
- ADR-001, ADR-007 e ADR-008.
