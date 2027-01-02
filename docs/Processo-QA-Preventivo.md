# Processo de QA preventivo — CresceDia

## Regras de trabalho

- O revisor independente de testes é separado de implementação e da auditoria de pipelines.
- Antes de abrir PR, revisar os cenários afetados e executar o menor teste real capaz de encontrar o defeito. Quando o ambiente local não estiver disponível, usar uma validação dedicada da branch e declarar a limitação. Compilação, mocks ou testes locais não substituem a CI real.
- Após três falhas semelhantes, mesmo em PRs ou testes diferentes, registrar as ocorrências comprovadas, classificar a causa, fazer análise estrutural e definir critérios verificáveis de correção. Não contar rechecagens como falhas separadas; não insistir em tentativas cegas.
- Registrar falha de produto, fixture/teste, transporte, acesso e infraestrutura separadamente. Não reduzir cobertura, suprimir asserções, usar clique forçado, desabilitar verificações ou ampliar timeouts apenas para obter CI verde.

## Checklist de entrada do PR

1. **Fixtures e identidade:** explicitar família, perfil, identificadores, autorização, timezone, data civil do servidor, estado e escopo esperado. Isolar dados sintéticos; verificar efeito persistido, não apenas resposta do mock.
2. **Tempo e calendário:** testar virada de dia, domingo→segunda e dezembro→janeiro. Se o cenário não testa tempo, não depender do relógio arbitrário do runner. Para persistência, preservar o mesmo identificador de ocorrência e data; não duplicar ocorrências para mascarar perda de estado. Para testes de dia atual, janela prospectiva limitada, com prova da data civil do servidor. Não fabricar passado.
3. **Interação:** seletores semânticos e estáveis definidos nos componentes, controles visíveis/habilitados/focados antes da ação; confirmar valor digitado e resultado real. Não misturar acionabilidade por teclado e ponteiro sem objetivo claro. Testes por ponteiro e por teclado cobrem riscos distintos.
4. **UI em escala real:** validar 320/360/1280 px conforme aplicável; duas colunas desktop e uma mobile nas telas acordadas, altura intrínseca, alinhamento, espaçamento, áreas de toque, sem interseção/overflow e scroll indevido. Exercitar estados de erro, loading, foco e IME; capturar evidência sanitizada e revisar visualmente. Repetir após correção/rebase.
5. **Concorrência e persistência:** provar concorrência efetiva, estado final, autoria, idempotência, ausência de duplicação e autorização/isolamento. Usar bloqueios/barreiras reais quando pertinentes.
6. **Teardown e dependências:** fixtures descartáveis; portas/servidores liberados; dependências fixadas; hooks de sanitização e limpeza executados mesmo após falha. Não alterar escopo de acesso/credenciais.

## Camadas e evidência

| Camada | Risco coberto |
| --- | --- |
| Jest/core | Regras puras, validação, DTOs, casos-limite, contratos de dependências. |
| RNTL/Cypress CT | Estado e controles, foco/teclado, acionabilidade e geometria. |
| E2E Web/Maestro | Fluxo real, navegação, integração, persistência, isolamento por perfil. |
| pgTAP | Constraints/RLS, funções, atomicidade, invariantes, isolamento. |
| HTTP real | JWT, concorrência, bloqueio/revogação, autoria. |

Evitar duplicação sem valor, não eliminar a cobertura de camadas independentes. Preservar controles de servidores e sanitização existentes.

## Verificador de alterações de testes (planejado)

Relatório leve dos testes alterados, inicialmente sem bloquear automaticamente: novas esperas fixas/timeouts, cliques forçados ou bypass de acionabilidade, seletores posicionais sem contexto, aliases usados para estado antigo, datas dependentes do relógio sem manifestação de fixture, remoção de cobertura negativa, screenshots sem geometria/sanitização. Exceção exige razão e evidência específicas; por exemplo, o teste de frescor de Auth intencionalmente atravessa 5 s. Não remover toda espera indiscriminadamente.

## Riscos conhecidos e prioridade

- P1 B08 Android (fixture uma vez no dia atual, retomada após restart) e B09 Android/Web (escolhas/ordenação e reload): preservar ocorrência/sessão/data, ou fixture com timezone seguro durante execução e testes de fronteira próprios. Não usar duplicação diária genérica.
- P1 B10 Web: semana anterior derivada uma vez; selecionar dia/semana explícitos conforme manifesto, não por posição inicial do calendário.
- P2 pgTAP `my_day_week_test.sql` e `task_reconciliation_test.sql` com statements dependentes de relógio; HTTP `check-guardian-invites.py` usa data civil derivada pelo processo Python. Auditar autoridade temporal e testes de fronteira. São riscos verificados no código, não falhas reproduzidas.

## Saída da revisão

Antes do merge: base atual, HEAD exato, todos os gates requeridos verdes, revisão Copilot sem questões acionáveis, evidência visual pertinente e avaliação de regressão. Não inferir operação real a partir da CI: publicação, migration/ativação, acesso, dispositivo físico e homologação permanecem critérios separados. Em cada entrega revisar requisitos, DS/SRP, reuso, segurança e acessibilidade. Nenhuma pendência deve ficar oculta.
