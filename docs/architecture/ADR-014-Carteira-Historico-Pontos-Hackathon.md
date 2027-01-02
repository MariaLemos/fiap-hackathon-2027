# ADR-014 — Carteira e histórico de pontos

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** manter uma carteira de pontos por criança e um histórico de todas as movimentações, atualizados atomicamente.
- **Decisões relacionadas:** ADR-001 (backend), ADR-007 (permissões), ADR-008 (tarefas), ADR-009 (gamificação).
- **Complemento ao ADR-009:** o saldo permanece reconstruível a partir do histórico, mas também será armazenado na carteira para consultas e operações transacionais.

## Revisão de coerência — 26/12/2026

Modelo relacional especifica points_wallets/points_history_entries, resgates e operações atômicas propostas. Critérios de crédito único, saldo não negativo e autoria permanecem. Migrações e testes de concorrência ainda não executados.

## Contexto

Pontos são concedidos após a conclusão confirmada de uma tarefa e consumidos no resgate de recompensas. A criança e seus responsáveis autorizados poderão realizar operações sobre o mesmo saldo em dispositivos distintos. Uma aprovação duplicada não pode gerar créditos adicionais e resgates concorrentes não podem produzir saldo negativo.

O histórico de movimentações deve ser preservado. Precisamos escolher como representar o saldo atual sem comprometer consistência e rastreabilidade.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Apenas histórico de movimentações; saldo calculado por agregação | Uma única fonte de dados, sem redundância de saldo e histórico. | Consultas exigem agregação; operações concorrentes sobre o saldo precisam de serialização explícita. Alternativa válida. |
| Carteira com saldo atual + histórico de movimentações | Consulta direta do saldo; atualização condicional, transacional e controle de saldo não negativo; permite auditoria e reconstrução pelo histórico. | Armazena informação redundante e exige que carteira e histórico sejam mantidos consistentes em toda operação. **Escolhida.** |
| Apenas saldo atual, sem histórico | Modelo mínimo e consultas diretas. | Não oferece rastreabilidade suficiente para créditos, resgates, auditoria e reconciliação. Descartada. |

## Decisão

### Entidades e tabelas

| Entidade | Tabela proposta | Responsabilidade |
| --- | --- | --- |
| `PointsWallet` | `points_wallets` | Uma carteira por perfil infantil, contendo o saldo disponível. |
| `PointsHistoryEntry` | `points_history_entries` | Registro do crédito ou débito relacionado à operação de origem, à carteira e ao ator real, quando aplicável. |

A carteira será uma projeção materializada do histórico, não uma segunda fonte independente de pontos. O saldo inicial será zero e o saldo deverá corresponder à soma das movimentações válidas vinculadas à carteira.

### Operações transacionais

Toda alteração de saldo deverá ocorrer por uma operação autoritativa no backend, conforme a estratégia do ADR-001.

- **Crédito:** confirmar a ocorrência, registrar os pontos e atualizar a carteira na mesma transação; uma mesma ocorrência não poderá gerar crédito duplicado.
- **Débito:** verificar autorização e requisitos da recompensa; executar atualização condicional da carteira que impeça saldo negativo; registrar resgate e movimentação de débito na mesma transação.
- **Idempotência:** repetições de solicitações e concorrência não poderão gerar movimentações duplicadas. Resgates comuns futuros continuarão válidos quando forem novas operações autorizadas, não simples repetições da mesma solicitação.
- **Atomicidade:** se qualquer etapa falhar, a operação completa será revertida.
- **Auditoria:** preservar autoria, criança beneficiada, operação de origem e valor efetivamente concedido ou debitado. A edição de definição de tarefa/recompensa não deverá modificar movimentações históricas.
- **Permissões:** impedir alterações diretas de saldo/histórico pelos clientes; utilizar funções transacionais com autorização explícita, restrições e políticas de acesso adequadas.
- **Experiências bônus:** não gerar débito de pontos quando a recompensa não possui custo, conforme o ADR-009.

Exemplo conceitual de atualização condicional (não é uma migration definitiva):

```sql
UPDATE points_wallets
SET balance = balance - :cost
WHERE child_profile_id = :child_id
  AND balance >= :cost
RETURNING balance;
```

A ausência de linha atualizada deverá recusar o débito, sem criar um resgate nem uma movimentação isolada. O registro do resgate e do histórico deverá estar na mesma transação que a atualização.

### Restrições e reconciliação

- Uma carteira por criança.
- Saldo não negativo.
- Integridade referencial e unicidade adequadas às operações de origem.
- Reconstrução ou conferência do saldo a partir dos registros do histórico.
- Escrita de movimentações e atualizações de saldo somente pelos fluxos definidos.

O modelo relacional propõe tipos, chaves, índices e operações RPC. Assinaturas e constraints definitivas, e eventual política de estorno, serão detalhadas/validadas na implementação. Alterações manuais do saldo ou exclusão de movimentações não fazem parte do fluxo normal.

## Contrato físico B11 — candidato de implementação

A migração aditiva B11 (`20261228215000_rewards_redemptions.sql`, candidata somente após integração do Cron 214000) conserva todos os créditos existentes: `task_occurrence_id` mantém sua unicidade, e as antigas linhas têm `reward_redemption_id IS NULL`. A restrição de origem exclusiva e sinal permite exclusivamente crédito positivo de ocorrência ou débito negativo de resgate. O débito referencia o resgate e a mesma criança; um resgate tem uma única movimentação. Não se altera a carteira histórica durante o upgrade.

`redeem_reward` serializa família, oferta e carteira nessa ordem, revalida a autorização vigente e preço/versão, verifica saldo suficiente e grava carteira, snapshot do resgate e débito dentro da mesma transação. A chave UUID por criança é vinculada à família, oferta, ator, versão e custo originais; replays autorizados retornam o mesmo resgate e saldo atual, sem novo débito; parâmetros divergentes retornam conflito. A conclusão da entrega é idempotente, por responsável autorizado, sem movimentação adicional. Triggers protegem o snapshot e impedem alteração/exclusão do débito, ou criação de débito incompatível com resgate, criança, preço, ator e data. RLS e RPCs não concedem escrita direta ao cliente.

O contrato antigo `get_points_history` permanece credit-only para versões B10 instaladas; a nova leitura `get_points_movements` inclui créditos e débitos, em ordem data/ID decrescente, com cursor exato e inteiros decimais em texto para não perder precisão no cliente. Só a identidade autorizada da criança ou seu responsável ativo podem ler o histórico. A interface B11 reconcilia saldo com movimentações assinadas; clientes antigos não exibem débitos e não representam o histórico completo. Atualizar clientes antes de homologar a fatia B11, sem remover prematuramente o RPC legado.

**Prova obrigatória:** sem reset entre dados históricos e migration, comparar os IDs, ocorrência, ator, datas, valores e saldo de créditos reais B10; confirmar ausência de origem de resgate nesses créditos; executar resgate real, verificar débito único/saldo reconciliado, RPC legado sem débito e RPC novo completo, depois comprovar que novo crédito B10 continua válido. Cobrir concorrência criança/responsável e dois responsáveis sobre a mesma carteira, reversão de falha, autorização revogada, retry e isolamento. O verificador de catálogo deve provar a nova constraint, colunas/chaves, RLS/grants, funções e triggers sem relaxar as cinco linhagens anteriores.

Validação local parcial não significa validação PostgreSQL 17, CI, publicação ou homologação. A autorização de migration remota é específica e posterior ao CI verde; o deploy não aplica schema. A eventual política de estorno e o bônus sem pontos permanecem fora da fatia B11. Nenhuma decisão aprovada nos ADR-009/014 é substituída.

## Justificativa

1. A carteira permite consultar o saldo diretamente e facilita operações concorrentes por perfil infantil.
2. Uma atualização condicional no PostgreSQL pode assegurar disponibilidade de pontos sem depender de um saldo previamente consultado pela interface.
3. Transações preservam a consistência entre saldo, movimentações e resgates.
4. O histórico permite auditoria, identificação de operações duplicadas e reconciliação.
5. A separação das responsabilidades entre carteira e histórico torna a lógica de pontos explícita e independente das interfaces Web e Mobile.

## Consequências

### Positivas

- Consulta direta de saldo disponível.
- Controle de resgates concorrentes com atualização condicional.
- Histórico completo e reconstrução de saldo.
- Regras centralizadas e consistentes entre dispositivos.

### Negativas e mitigação

- **Redundância de saldo e histórico:** atualizar os dois registros na mesma transação e restringir escritas fora dos fluxos autoritativos.
- **Possibilidade de divergência por erro de implementação:** adicionar testes de reconciliação e de rollback.
- **Créditos ou débitos duplicados:** definir restrições de operações de origem e idempotência.
- **Concorrência:** testar múltiplas requisições de aprovação e resgate sobre a mesma carteira, inclusive de responsáveis diferentes.
- **Complexidade adicional do esquema:** manter uma relação simples de uma carteira por criança e histórico de movimentações, sem introduzir sistemas financeiros ou de contabilidade desnecessários ao domínio.

## Verificação da decisão

- A carteira deve refletir a soma das movimentações.
- Aprovações concorrentes da mesma tarefa devem conceder pontos apenas uma vez.
- Resgates simultâneos que excedam o saldo disponível devem ser recusados na quantidade necessária para evitar saldo negativo.
- Falhas durante crédito/débito não devem deixar saldo, histórico ou resgate parcialmente alterados.
- Repetição de uma solicitação não deve gerar nova movimentação indevida.
- Uma identidade infantil deverá acessar apenas sua carteira, e responsáveis somente as carteiras das crianças autorizadas.
- Pedidos de ajuda, tarefas não realizadas e experiências bônus sem custo não deverão reduzir o saldo.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 4–5 (pontos, confirmação e loja de trocas).
- ADR-001, ADR-007, ADR-008 e ADR-009.
