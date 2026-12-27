# ADR-001 — Estratégia de backend e persistência

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** utilizar Supabase como Backend as a Service (BaaS), com PostgreSQL.

## Revisão de coerência — 26/12/2026

Os ADR-002/003 definem Web e Mobile; ADR-007 define identidade/convites/pareamento; ADR-012/015 definem persistência de alertas e sincronização; ADR-013/014 e modelo relacional especificam geração e transações. Supabase/PostgreSQL permanece a autoridade do domínio.

## Contexto

O Hackathon exige uma aplicação Web e uma aplicação Mobile para organização e gamificação da rotina infantil. Ambas devem acessar dados consistentes e compartilhados, incluindo tarefas, crianças, responsáveis, histórico de aprovações, recompensas, pontos, agenda escolar e preferências de acessibilidade.

O domínio apresenta relacionamentos entre entidades e operações que precisam ser executadas com integridade, mesmo quando vários responsáveis utilizam o sistema simultaneamente. As informações de uma família não podem ser disponibilizadas para outra família; a autorização deve ser aplicada fora da interface.

O escopo é acadêmico, com entrega em 29/01/2027. A arquitetura deve atender ao enunciado, preservar a separação de responsabilidades e evitar a implementação de infraestrutura que não agregue valor aos requisitos.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Supabase (PostgreSQL, Auth, Data API, RLS e funções) | Modelo relacional, autenticação e acesso a dados integrados, transações, autorização granular e possibilidade de sincronização em tempo real. | Exige modelagem cuidadosa das políticas de acesso e funções, além de introduzir dependência dos serviços gerenciados. **Escolhida.** |
| Firebase (Auth e Cloud Firestore) | Autenticação integrada, sincronização e transações, menor esforço inicial de infraestrutura. | O modelo de documentos não oferece chaves estrangeiras nem relacionamentos relacionais nativos; o domínio proposto exigiria maior cuidado com a modelagem e consistência de dados relacionados. Descartada para este projeto, não por incapacidade técnica. |
| API própria (por exemplo, Node.js ou Next.js Route Handlers) + PostgreSQL | Controle sobre contratos, autenticação, autorização, regras de negócio e infraestrutura. | Aumenta o esforço de implementar, testar e operar a API e integrações. Não há necessidade identificada de uma API própria completa para justificar esse custo no prazo disponível. |
| API própria + MySQL | Modelo relacional e transações adequados ao domínio. | Também exige a camada de API e autorização. A combinação PostgreSQL/Supabase oferece integração nativa com os recursos gerenciados e RLS, favorecendo o escopo e o prazo. |

## Decisão

Adotar o Supabase como backend comum às aplicações Web e Mobile, com:

- **PostgreSQL:** persistência relacional, integridade referencial e transações.
- **Supabase Auth:** autenticação e gerenciamento de sessões dos usuários.
- **Data API e Row Level Security (RLS):** acesso controlado aos dados e isolamento entre famílias, combinado com permissões mínimas.
- **Funções PostgreSQL expostas por RPC:** operações críticas que exigem autorização, atomicidade e integridade, como aprovar tarefas com atribuição de pontos e resgatar recompensas.
- **Edge Functions:** operações administrativas ou integrações que exijam ambiente servidor confiável, quando necessárias. O fluxo de convites poderá utilizar essa abordagem.
- **Realtime:** disponível para sincronização quando necessário; sua adoção por funcionalidade será avaliada conforme a experiência requerida, sem tornar assinaturas em tempo real obrigatórias para toda a aplicação.

As aplicações utilizarão contratos e adaptadores de acesso compartilhados sempre que viável. O domínio e os casos de uso não dependerão diretamente do SDK do Supabase.

Não será criada uma API própria completa inicialmente. Se uma necessidade posterior justificar uma camada intermediária, sua introdução deverá ser registrada em uma decisão complementar.

## Justificativa

1. O domínio é predominantemente relacional: famílias, responsáveis, crianças, tarefas, aprovações, recompensas e registros de pontos estão associados entre si. O PostgreSQL permite representar essas relações com chaves estrangeiras e restrições de integridade.
2. Operações envolvendo pontos e recompensas precisam ser consistentes em caso de acesso concorrente. A execução no banco deve permitir transações atômicas, evitando concessão duplicada de pontos ou resgates que excedam o saldo.
3. As duas plataformas precisam usar a mesma fonte de dados e as mesmas regras de autorização. O Supabase centraliza autenticação, persistência e mecanismos de acesso, sem obrigar a duplicação de backend.
4. RLS permite aplicar políticas de acesso diretamente no banco, complementadas por permissões de operações e verificações das regras de negócio.
5. A infraestrutura gerenciada reduz o esforço de desenvolvimento operacional no prazo do Hackathon. PostgreSQL não é a única solução tecnicamente válida, mas sua integração com Supabase e o modelo relacional tornam a escolha adequada ao projeto.

## Consequências

### Positivas

- Uma fonte central de dados e operações para Web e Mobile.
- Menor esforço de implementação e operação de infraestrutura.
- Regras críticas executadas em ambiente confiável, independentemente da interface.
- Integridade referencial e transacional apoiadas pelo banco relacional.
- Separação entre domínio e SDK, favorecendo testes e manutenibilidade.

### Negativas e mitigação

- **Dependência do fornecedor:** manter contratos de repositórios e adaptadores, e versionar o schema, as migrations e funções PostgreSQL.
- **Complexidade da autorização e RLS:** desenvolver e testar políticas para os diferentes perfis, incluindo tentativas de acesso entre famílias, para evitar vazamento de dados.
- **Lógica distribuída entre aplicação e banco:** documentar os limites de cada camada e não confiar em validações duplicadas no cliente para garantir segurança. Regras críticas terão uma implementação autoritativa no backend.
- **Concorrência:** definir restrições, transações e mecanismos de prevenção de operações repetidas; validar aprovações simultâneas e resgates concorrentes.
- **Credenciais e operações privilegiadas:** nunca expor chaves de administração ou segredos nas aplicações clientes. As operações privilegiadas deverão verificar autenticação e autorização no ambiente servidor.
- **Limites e disponibilidade do serviço:** verificar os limites do plano selecionado e a adequação à demonstração antes da entrega.

## Verificação da decisão

A implementação deverá demonstrar que as versões Web e Mobile consultam a mesma fonte de dados; que um responsável pode aprovar atividades sem conceder pontos em duplicidade; que um resgate não excede o saldo disponível; e que usuários não acessam dados de outras famílias.

O modelo relacional especifica o esquema proposto, ADR-007 define fluxo infantil/convites, ADR-012/015 definem sincronização/cache e ADR-002 define Next.js. Permanecem detalhes operacionais, expiração/limites de códigos e contratos/migrations a validar; não são escolhas de stack em aberto.

## Referências

- FIAP. *Princípios e Padrões de Arquitetura em Frontend — Aula 6: Comparativo de Arquiteturas Frontend*, pp. 5–9 (influência do backend na arquitetura frontend e documentação de ADRs).
- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (requisitos e entregáveis).
- [Supabase — Database](https://supabase.com/docs/guides/database/overview)
- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase — Database Functions](https://supabase.com/docs/guides/database/functions)
- [Supabase — Securing your data](https://supabase.com/docs/guides/database/secure-data)
- [Firebase — Cloud Firestore Data Model](https://firebase.google.com/docs/firestore/data-model)
- [Firebase — Transactions and batched writes](https://firebase.google.com/docs/firestore/manage-data/transactions)
