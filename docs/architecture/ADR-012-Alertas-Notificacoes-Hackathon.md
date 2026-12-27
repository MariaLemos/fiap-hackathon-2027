# ADR-012 — Alertas, notificações e pedidos de ajuda

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** adotar notificações internas persistidas com atualização em tempo real quando pertinente, resumos de pendências e pedidos de ajuda independentes do ciclo de execução das tarefas.
- **Decisões relacionadas:** ADR-001 (backend), ADR-007 (identidade), ADR-008 (tarefas), ADR-010 (agenda escolar), ADR-011 (acessibilidade).

## Revisão de coerência — 26/12/2026

Complemento à autorização/sincronização aprovada: modelo relacional seções 6/7 e ADR-007/015/019 exigem acesso vigente e testes entre sessões. Central interna segue vigente, sem promessa de push com app fechado.

## Contexto

O enunciado exige alertas úteis e notificações resumidas aos responsáveis, além de um botão para que a criança solicite ajuda durante uma tarefa, sem punição. O modo foco deve reduzir distrações e impedir interrupções durante a atividade.

O aplicativo possui múltiplos responsáveis, crianças e dispositivos; os alertas precisam ser apresentados apenas aos perfis autorizados, sem confundir as notificações de diferentes membros da família.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Consultar somente os estados das tarefas e eventos ao abrir as telas | Implementação inicial simples e ausência de novos canais. | Não oferece uma central de notificações nem registro adequado de pedidos de ajuda e alertas relevantes. |
| Notificações internas persistidas e atualização em tempo real | Histórico acessível, separação por destinatário, atualização entre dispositivos enquanto a aplicação está conectada e integração direta com o backend já escolhido. | Não assegura alertas enquanto a aplicação está fechada; exige modelagem de destinatários e autorização. **Escolhida.** |
| Push notifications nativas e outros canais desde o início | Possibilidade de alertar usuários quando a aplicação não estiver aberta. | Exige permissões de dispositivo, gestão de tokens, integração e testes adicionais; não é requisito explícito do enunciado. Opcional após o atendimento do escopo inicial. |

## Decisão

### Notificações aos responsáveis

- Pedido de ajuda de uma criança, apresentado de forma destacada quando a aplicação estiver aberta/conectada.
- Tarefas aguardando confirmação, com resumos agrupados, incluindo quantidade e criança quando pertinente.
- Novos eventos escolares registrados pela criança e solicitações de tarefas relacionadas a eventos.
- Resgates de recompensas e outras informações relevantes sobre atividades da família, conforme regras do produto.

Alertas relacionados à mesma situação poderão ser agrupados para reduzir excesso de mensagens. O painel semanal deverá oferecer visão de pendências compreensível, sem exigir a leitura individual de todos os registros.

### Notificações à criança

- Aprovação de tarefa pelo responsável.
- Feedback sobre tarefa devolvida para nova tentativa.
- Nova conquista ou atividade relevante.
- Resposta ou atendimento de pedido de ajuda.

Durante o modo foco, a interface não deverá interromper a atividade com notificações internas. As informações permanecerão disponíveis após o modo foco, conforme o ADR-011.

### Pedidos de ajuda

O pedido de ajuda será ligado à ocorrência de uma tarefa e à criança que necessita de auxílio. Não alterará automaticamente o estado de conclusão, pontos ou progresso da criança.

O sistema deverá permitir ao responsável identificar a atividade correspondente e registrar o atendimento do pedido. A modelagem detalhada dos estados, momentos de criação/atendimento, mensagens opcionais e comportamento de solicitações repetidas será refinada na implementação.

### Persistência e atualização

Notificações serão persistidas para que não dependam exclusivamente de uma conexão em tempo real. A atualização de pedidos de ajuda e eventos relevantes poderá utilizar Supabase Realtime, de acordo com a estratégia de autorização e integração do ADR-001.

Cada destinatário deverá ter acesso apenas a notificações autorizadas. Backend verifica destinatário, vínculo familiar vigente e origem protegida antes de expor a própria linha/payload, não só ao abrir link. Revogação bloqueia novas leituras/entregas e invalida cache e inscrições de escopo revogado (ADR-007/015). Não persistir conteúdo sensível desnecessário. Quando existirem vários responsáveis, a leitura e o acompanhamento das respectivas notificações deverão ser individuais. As notificações infantis serão associadas ao perfil persistente da criança, e não exclusivamente à sessão anônima de um dispositivo.

A modalidade inicial é a central de notificações interna e os resumos no painel. Isso não garante entrega de alerta com a aplicação fechada; push notifications nativas poderão ser avaliadas posteriormente sem alterar a lógica central de notificações.

E-mail será utilizado nos fluxos de convite de responsáveis quando pertinente, e não como canal obrigatório de todos os alertas.

## Entidades conceituais

| Entidade | Responsabilidade |
| --- | --- |
| `Notification` | Informação persistida direcionada a um perfil autorizado, com controle de acompanhamento individual. |
| `HelpRequest` | Pedido de ajuda relacionado à atividade de uma criança, incluindo seu atendimento. |

O modelo relacional descreve notificações, destinatários, acesso vigente, estados de leitura e agregação para resumos; detalhes de contratos e agrupamento serão validados na implementação. Não é necessário assumir uma tabela ou mecanismo de entrega separado por tipo de alerta.

## Justificativa

1. Notificações persistidas atendem ao requisito de visibilidade e mantêm a informação disponível após a reconexão.
2. Atualização em tempo real é útil para alertas relevantes quando a aplicação está conectada, especialmente pedidos de ajuda.
3. Resumos de pendências reduzem excesso de notificações e favorecem o acompanhamento pelos responsáveis.
4. Pedidos de ajuda não devem penalizar a criança nem alterar indevidamente o estado de conclusão.
5. Separar o mecanismo de entrega dos registros de domínio permite adicionar notificações push futuramente, sem alterar regras críticas.
6. A estratégia reduz o esforço inicial de infraestrutura e testes, preservando os requisitos obrigatórios.

## Consequências

### Positivas

- Central de alertas comum à Web e Mobile.
- Persistência e recuperação das informações após reconexão.
- Acompanhamento individual de notificações por cada responsável.
- Pedidos de ajuda integrados à rotina sem penalização.
- Respeito às preferências de estímulo e modo foco.

### Negativas e mitigação

- **Aplicação fechada:** deixar claro que notificações internas não garantem alerta em segundo plano; push poderá ser acrescentado se houver prioridade e tempo.
- **Eventos duplicados:** definir idempotência e agrupamento para evitar notificações repetidas.
- **Excesso de estímulos:** agrupar pendências e respeitar preferências de sons, movimento e modo foco.
- **Privacidade:** aplicar RLS e autorização nas consultas e atualizações, inclusive nas inscrições em tempo real.
- **Reconexão:** consultar os registros persistidos e não depender apenas dos eventos recebidos em tempo real para refletir o estado atual.

## Verificação da decisão

- Uma criança deverá poder solicitar ajuda em uma atividade sem perder pontos.
- Responsáveis autorizados deverão visualizar o pedido e poder indicar o atendimento.
- Pendências de confirmação deverão ser apresentadas de forma resumida.
- Notificações deverão permanecer disponíveis após reconexão e respeitar o perfil destinatário.
- A leitura por um responsável não deverá marcar automaticamente como lida a notificação de outro.
- Durante o modo foco, notificações internas não deverão interromper a atividade.
- Web e Mobile apresentam informações coerentes do estado persistido.
- Testar pedido de ajuda e atendimento entre sessões conectadas sem recarga manual, recuperação após desconexão e supressão visual em foco.
- Após revogação, nenhuma nova leitura/entrega retorna conteúdo protegido da notificação, inclusive payload.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (pedido de ajuda, notificações resumidas, modo foco e acessibilidade).
- ADR-001, ADR-007, ADR-008, ADR-010 e ADR-011.
