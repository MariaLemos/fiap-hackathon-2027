# ADR-015 - Gerenciamento de estado e comunicação com o backend

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon - Pós Tech Front-end Engineering, Fase 5
- **Decisão:** adotar TanStack Query para estado remoto e cache, Zustand para estado global transitório do cliente, recursos nativos do React para estados locais e providers específicos, e Supabase como fonte de verdade.
- **Decisões relacionadas:** ADR-001 (backend), ADR-002 (Web), ADR-003 (Mobile), ADR-004 (monorepo), ADR-006 (arquitetura interna), ADR-007 (identidade), ADR-008 (tarefas), ADR-011 (acessibilidade), ADR-012 (notificações), ADR-014 (carteira).

## Revisão de coerência — 26/12/2026

ADR-017 especializou o estado de formulários em RHF + Zod. Mantêm-se TanStack Query para cache remoto, Zustand para estado global transitório e React para estado local simples. Não espelhar dados remotos/campos de formulário no Zustand. Troca de identidade/revogação limpa ou desvincula cache/inscrições (ADR-007/012).

## Contexto

O produto terá interfaces Web (Next.js App Router) e Mobile (React Native/Expo), com o mesmo backend Supabase e regras autoritativas no PostgreSQL. Dados de tarefas, agenda escolar, habilidades, carteira, resgates, preferências e alertas são consultados e modificados em múltiplos dispositivos. O frontend também tem estados de interação, incluindo seleção familiar, execução guiada, temporizador e modo foco, que precisam ser previsíveis e corretamente isolados entre perfis.

A Aula 4 — State Management Patterns orienta avaliar abrangência (local/global), complexidade, necessidade de rastreamento e dependências entre componentes, buscando equilíbrio entre previsibilidade e simplicidade. A quantidade de módulos, isoladamente, não justifica uma store global. O TanStack Query não é uma ferramenta especificamente abordada pela aula; seu uso aplica a distinção entre estado remoto e estado do cliente ao contexto do projeto.

A decisão precisa minimizar infraestrutura manual, facilitar o compartilhamento Web/Mobile, manter Clean Architecture, reduzir retrabalho e evitar a adoção de outra estratégia de estado global no meio da implementação, considerando o prazo de 29/01/2027.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações |
|---|---|---|
| Apenas React (useState, useReducer, Context) | Sem dependência extra, adequado a interações simples. | Controle manual de cache, revalidação, deduplicação de consultas e estados assíncronos remotos; aumenta esforço e risco de duplicação. |
| TanStack Query + React nativo | Cache de dados remotos, simplicidade inicial, Context adequado a estados compartilhados pouco dinâmicos. | Contexts múltiplos ou necessidade de reorganização caso os estados transitórios compartilhados cresçam; controle de assinaturas menos granular. Alternativa válida. |
| Redux Toolkit + RTK Query | Fluxos de estado centralizados, ações rastreáveis, cache remoto e invalidação. | Adoção de um ecossistema mais amplo do que o necessário, dada a centralização das regras críticas no backend. |
| TanStack Query + Zustand + React nativo | Cache remoto dedicado, store de cliente minimalista, assinaturas por seletores, compartilhamento TypeScript entre plataformas, limites explícitos. | Dependência adicional, risco de replicação de dados remotos, cuidado com escopo/SSR e limpeza de sessão. **Escolhida.** |

Na comparação entre Context API e Zustand como mecanismo de estado global transitório (considerando TanStack Query já escolhido para estado remoto), utilizamos a seguinte matriz qualitativa. Escala de 1 a 5: notas de julgamento arquitetural, não medidas de benchmark.

| Critério | Peso | Context API | Zustand |
|---|---:|---:|---:|
| Simplicidade inicial | 15% | 5 | 4 |
| Manutenibilidade | 20% | 4 | 5 |
| Escalabilidade do estado global | 15% | 3 | 5 |
| Previsibilidade | 15% | 4 | 4 |
| Controle de renderizações | 10% | 3 | 5 |
| Compartilhamento Web/Mobile | 10% | 5 | 5 |
| Integração com Next.js | 10% | 5 | 4 |
| Redução do risco de retrabalho | 5% | 3 | 5 |
| **Resultado ponderado** | **100%** | **4,05** | **4,60** |

A matriz representa a preferência neste cenário, sobretudo para estados compartilhados de execução/foco. Não implica superioridade universal, nem necessidade de colocar todos os estados no Zustand.

## Decisão

### Responsabilidades e limites

| Tipo de estado/responsabilidade | Tecnologia | Exemplos |
|---|---|---|
| Dados remotos | TanStack Query | Tarefas, ocorrências, agenda, saldo, histórico, habilidades, recompensas, preferências persistidas, notificações |
| Operações remotas | TanStack Query mutations + casos de uso/adaptadores | Criar/editar tarefa, submeter, confirmar, resgatar, salvar preferências |
| Estado global transitório do cliente | Zustand | Seleção familiar/infantil quando compartilhada, contexto temporário de execução, modo foco, feedback global quando necessário |
| Providers e injeção de dependências | Context API | Sessão derivada de Supabase Auth, dependências, tema/acessibilidade efetivos e infraestrutura de store quando apropriado |
| Estado local simples | useState | Modal, interações isoladas e outros estados locais; ciclo de vida de formulários usa RHF conforme ADR-017 |
| Estado local com transições | useReducer | Navegação por etapas, regras de interação da experiência guiada, estados locais relacionados |
| Autenticação | Supabase Auth | Sessão, renovação, logout e pareamento |
| Persistência/autorização/regras críticas | Supabase/PostgreSQL | RLS, funções transacionais, histórico, restrições |
| Sincronização seletiva | Supabase Realtime + TanStack Query | Eventos de interesse de responsáveis/crianças conectados |

A store Zustand não é necessária para estados locais ou dados do servidor. As preferências persistidas são geridas pelo TanStack Query, e os providers expõem o tema e a acessibilidade efetivos sem criar outra fonte de verdade persistente. Dados de sessão são geridos pelo SDK de autenticação; não armazenar tokens ou credenciais em Zustand, nem duplicar a sessão em caches genéricos.

O temporizador não atualiza a store global a cada segundo: usar a referência temporal necessária e calcular a apresentação localmente. TIMER-01 (29/12/2026, aprovação às 12h00 BRT): persistência mínima por identidade ativa, ocorrência e etapa opcional com adaptadores de storage da plataforma, sem cache de dados remotos. Guardar versão do estado, running/paused, deadline absoluto em UTC ou remaining_ms, duration_ms e stage_id; persistir apenas transições relevantes, nunca cada tick. Pausa é manual; segundo plano não pausa automaticamente; ao retornar/recarregar no mesmo dispositivo, recalcular restante. Troca de identidade limpa/desvincula esse estado. Não sincronizar relógio entre dispositivos; encerramento remoto da ocorrência encerra relógio/foco, e zero não altera domínio. Detalhes de duração e critérios de aceite no ADR-008 e §2 de Pendencias-Tecnicas-Hackathon-Propostas.md. Conclusão persistida de etapas e tarefas pertence ao backend. Modo foco e a coordenação de interrupções são transitórios; não alterar estado de negócio ou destruir alertas persistidos. Dados de navegação que já são fonte de verdade em parâmetros de rota não serão duplicados desnecessariamente numa store.

### Arquitetura e compartilhamento

- Core (ADR-006): domínio, portas e casos de uso TypeScript independentes de React, Zustand, TanStack Query, Next.js, Expo e SDK Supabase.
- Infraestrutura: adaptadores implementam as portas e utilizam Supabase JS SDK, Data API e RPCs. Auth e Realtime usam adaptadores apropriados. Não introduzir Axios ou um BFF em Next.js sem necessidade demonstrada.
- Apresentação compartilhável: hooks/fábricas de query keys, queries, mutations, stores/ações puramente de interface e coordenação de estados transitórios, fora de packages/core. Organização exata dos arquivos/pacotes será definida na fundação do monorepo.
- Apps Web/Mobile: composição de dependências, providers, instâncias de QueryClient/store, integração de navegação, armazenamento autorizado de sessão e ciclo de vida da plataforma.
- Separar stores ou slices coerentes por responsabilidade; usar seletores específicos. Evitar store monolítica e acesso a todo o estado onde somente um campo é necessário.
- Expor interfaces de uso claras e ações nomeadas no código de apresentação; não espalhar mutações arbitrárias, regras de domínio ou comunicação direta com SDK em componentes.

### Cache e consistência

- Query keys devem incluir o escopo de identidade e os identificadores de família/criança, recurso e filtros relevantes. IDs fornecidos pelo cliente nunca substituem autorização RLS.
- A mutação utiliza o caso de uso e o adaptador; o backend é autoridade final. Atualizar/invalidate as consultas pertinentes após sucesso, inclusive dados derivados, sem duplicar em Zustand.
- Aprovação, saldo, crédito e resgate só aparecem como confirmados após resposta bem-sucedida do servidor; não usar alteração otimista de valores críticos. Repetições de operações devem seguir os contratos de idempotência do backend; evitar retries indiscriminados de mutações não idempotentes.
- Realtime é sinal seletivo de atualização, não estado autoritativo. Em eventos relevantes, invalidar/refazer queries pertinentes. Revalidar ao reconectar/retornar ao aplicativo para recuperar mudanças perdidas.
- Não adicionar persistência offline geral de cache ou store de dados sensíveis no MVP. Exibir estados de carregamento, erro e desconexão adequados; não prometer confirmação sem comunicação com servidor.
- Ajustes de staleTime, gcTime, retries e estratégia de invalidação serão definidos por recurso, evitando refetch desnecessário sem sacrificar consistência.

### Limites Web / Mobile

**Web (Next.js):** usar SSR/Server Components quando houver benefício concreto, como inicialização autenticada ou pré-carregamento de dados. Ao prefetchar, utilizar QueryClient isolado por requisição, hidratar somente dados autorizados e evitar caches públicos/compartilhados de dados personalizados. Store com estado específico de usuário/rota deve ser instanciada no escopo adequado, inicializada consistentemente no servidor/cliente quando aplicável, sem singleton mutável com dados de usuário em processo servidor. Server Components não consomem hooks/store cliente.

**Mobile:** integrar TanStack Query ao ciclo de vida de React Native, incluindo retorno ao primeiro plano e estado de conectividade. Compor store e QueryClient por aplicação/sessão; não importar mecanismos exclusivos do navegador ou Next.js em pacotes compartilhados.

**Ambos:** ao trocar identidade ou encerrar sessão, encerrar inscrições antigas, cancelar/descartar consultas e efeitos pendentes, limpar caches privados e reinicializar stores específicas de usuário. Impedir que respostas assíncronas de sessão anterior repovoem o contexto. A seleção de uma criança pelo responsável não é troca de identidade ou impersonação: o backend conserva o ator real, de acordo com ADR-007.

## Justificativa

1. TanStack Query resolve necessidades concretas de cache, controle de ciclo de consultas, refetch e invalidação de dados remotos compartilhados.
2. Zustand oferece organização por ações e seletores para estados globais transitórios, com baixo custo de adoção inicial e espaço para evolução estável sem migrar Contexts quando estados compartilhados se tornam mais complexos.
3. React nativo permanece adequado aos estados de interface locais e à injeção de dependências; não é necessário globalizar estado indiscriminadamente.
4. A autoridade permanece no Supabase; o histórico de negócio não depende do estado global no cliente.
5. Web e Mobile podem compartilhar consultas, contratos e lógica de apresentação independente de APIs específicas de plataforma, respeitando Clean Architecture.
6. A escolha segue a orientação da aula de aplicar a ferramenta conforme abrangência, complexidade e dependências, preservando previsibilidade.

## Consequências

### Positivas

- Menos infraestrutura manual de cache e estados assíncronos.
- Estratégia estável para estados globais do cliente nas duas interfaces.
- Separação clara entre dados remotos, estado de UI e regras de negócio.
- Seletores e ações testáveis, evitando prop drilling desnecessário.
- Revalidação coordenada entre dispositivos via backend compartilhado.

### Negativas e mitigação

- Dependências adicionais: limitar o uso de Zustand à necessidade real de compartilhamento, evitando replicação de Query e Context.
- Risco de stores excessivas: escopo por responsabilidade e seleção granular; estados locais permanecem locais.
- Complexidade SSR/hidratação: isolamento por requisição/perfil, composição em providers e testes de hidratação e troca de sessão.
- Cache temporariamente defasado ou evento perdido: invalidação direcionada e revalidação no retorno/reconexão.
- Risco de acesso indevido ao cache: segmentação, descarte de dados de sessão anterior, autorização efetiva no backend e ausência de persistência offline geral inicial.

## Verificação da decisão

- Casos de uso e domínio testáveis sem React, Zustand, TanStack Query nem Supabase.
- Web/Mobile consomem os mesmos contratos, sem duplicar estado remoto em Zustand.
- Alteração no estado de modo foco não provoca re-renderizações dos consumidores que selecionam dados independentes; temporizador não escreve na store global a cada tick.
- Tarefa confirmada em outro dispositivo atualiza painel ao receber evento ou revalidar; mudança não depende de manter o aplicativo online permanentemente.
- Falha de aprovação/resgate não apresenta saldo ou conclusão como confirmados.
- Logout, troca de perfil e revogação não exibem dados da sessão anterior; requisições antigas não repovoam cache/store/alertas.
- Renderização Web com requisições simultâneas de usuários diferentes preserva isolamento e hidratação.
- App Mobile revalida dados autorizados ao voltar ao primeiro plano/reconectar.
- Estado de detalhes de formulário ou modal não foi promovido a global sem necessidade.

A decisão está aprovada. A instalação de dependências, versões finais, implementação, testes, configuração e validação em dispositivos serão realizados posteriormente; não foram executados por este ADR.

## Referências

- FIAP. Princípios e Padrões de Arquitetura em Frontend — Aula 4: State Management Patterns, pp. 5–6 e 9–13.
- FIAP. POSTECH - FRNT - Hackathon - Fase 5.pdf, pp. 3–6.
- ADRs 001–014, conforme relações no início do registro.
- [React - useContext](https://react.dev/reference/react/useContext)
- [TanStack Query - Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr)
- [TanStack Query - React Native example](https://tanstack.com/query/latest/docs/framework/react/examples/react-native)
- [Zustand - Setup with Next.js](https://zustand.docs.pmnd.rs/learn/guides/nextjs)
- [Zustand - Prevent rerenders with useShallow](https://zustand.docs.pmnd.rs/learn/guides/prevent-rerenders-with-use-shallow)
