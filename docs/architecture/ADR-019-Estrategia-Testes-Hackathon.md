# ADR-019 — Estratégia de testes automatizados

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** adotar uma estratégia de testes orientada a risco, com Jest no núcleo e na integração TypeScript, React Native Testing Library no Mobile, Cypress para Component Testing e E2E Web, pgTAP no PostgreSQL, Maestro para E2E Mobile e axe-core integrado ao Cypress para verificações de acessibilidade Web.
- **Decisões relacionadas:** ADR-001 (backend), ADR-002/003 (frameworks), ADR-004/005 (monorepo/pnpm), ADR-006 (arquitetura interna), ADR-007 (identidade), ADR-008/009/010 (domínio), ADR-011 (acessibilidade), ADR-012 (notificações), ADR-013/014 (ocorrências/pontos), ADR-015 (estado), ADR-016 (Tamagui), ADR-017 (formulários), ADR-018 (navegação).

## Revisão de coerência — 26/12/2026

Cenários complementados pela auditoria de ADR-007 a ADR-018 e modelo relacional. Cypress permanece aprovado; não adicionar Playwright ou spike. Nenhum build/suíte foi executado.

## Contexto

O enunciado exige testes, CI/CD, boas práticas, Clean Architecture e acessibilidade, sem fixar ferramenta ou percentual mínimo de cobertura. O projeto entrega Web (Next.js) e Mobile (React Native/Expo) até 29/01/2027. O domínio TypeScript, os casos de uso, componentes Tamagui e o backend Supabase/PostgreSQL são compartilhados. Precisamos evitar duplicação de testes e priorizar riscos funcionais, autorização de dados familiares, consistência de pontos, comportamento das interfaces e acessibilidade.

## Alternativas consideradas

| Decisão | Alternativas | Avaliação |
|---|---|---|
| Runner unitário e de integração TypeScript | Jest em todo o monorepo; Vitest para Core/Web + Jest Mobile; Vitest em todo o monorepo | Jest escolhido pela configuração documentada com Next.js e preset oficial jest-expo, reduzindo diversidade de runners. Vitest é alternativa válida, sobretudo para Core/Web, mas não oferece a mesma integração oficial com Expo. |
| Component Testing e E2E Web | Cypress; Playwright | Ambos oferecem automação de navegador e Component Testing. Cypress escolhido após comparar integração, esforço recorrente, maturidade e recursos E2E. Ver avaliação abaixo. |
| E2E Mobile | Maestro; Detox | Maestro escolhido para uma suíte pequena de fluxos de usuário com configuração e execução documentadas pelo Expo. Detox fornece sincronização e controle mais profundos, ao custo de integração nativa adicional. |
| Backend | Somente mocks de repositório; testes reais via Supabase; pgTAP combinado com integração TypeScript | Escolhida a combinação de testes SQL e clientes autenticados reais, pois mocks não evidenciam RLS, autorização, atomicidade ou concorrência de produção. |

### Cypress versus Playwright — avaliação decisiva

Critérios: maturidade e esforço de Component Testing, integração com Next.js/Tamagui/pnpm, reutilização de ambiente e providers, manutenção, E2E multiusuário, acessibilidade, regressão visual, depuração e CI/CD, ecossistema e documentação. Ambas as ferramentas apresentam documentação extensa, manutenção ativa, grande comunidade, suporte a E2E, recursos de espera automática, plugins e integração com CI/CD. Não foi identificada incompatibilidade geral de nenhuma delas com a stack.

| Critério | Cypress | Playwright |
|---|---|---|
| Component Testing | Montagem direta de componentes React; preset Next.js 15/16 com Webpack; custom mount com providers | Desde 1.62, stories e galeria com fixture mount em @playwright/test; substitui pacotes experimentais antigos |
| Ambiente de componentes no Next.js | Dev server Webpack gerenciado pelo Cypress, com preset e possíveis ajustes de aliases/transpilação | O guia oficial de configuração para Next.js recomenda servidor Vite independente para a galeria; reutilizar diretamente o dev server Next.js exigiria implementação específica da galeria |
| Custo recorrente | Montagem e props diretamente na especificação; suporte global reutilizável | Stories reutilizáveis e especificações separadas; manutenção da galeria e configuração de descoberta de stories |
| Regressão visual | Geralmente por plugin ou serviço adicional | Comparação de screenshots nativa |
| WebKit | Experimental | Suporte oficial mais consolidado (não equivale a Safari real) |
| E2E com múltiplos usuários | Alternância de sessão via cy.session; controle simultâneo de contextos não é o modelo principal | Contextos de navegador isolados simultâneos |
| Depuração | Interface interativa; screenshots; Test Replay via Cypress Cloud, inclusive plano gratuito | Trace Viewer local, sem necessidade de serviço hospedado |
| Acessibilidade | Integração comunitária cypress-axe com axe-core | Integração @axe-core/playwright |

Estimativas de engenharia para configuração incremental de Component Testing (não incluem a suíte E2E ou o desenvolvimento integral dos componentes; não são medições): Cypress 2–3,5 h, Playwright 3–5 h. Cypress: inicialização 30–60 min, integração Tamagui/monorepo 30–60 min, infraestrutura de montagem 15–30 min, primeiro teste/scripts/CI 30–60 min. Playwright: inicialização 45–90 min, integração 30–60 min, galeria/montagem 60–90 min, primeiro teste/scripts/CI 30–60 min. Intervalos se sobrepõem; não foi realizado spike ou benchmark.

A avaliação inicial priorizou múltiplas sessões no Playwright, depois superestimou o diferencial de Component Testing do Cypress. A análise foi reaberta seguindo a diretriz de avaliação técnica. A evidência decisiva foi a recomendação documentada de servidor Vite adicional para a galeria Playwright no Next.js, além da manutenção de stories/galeria. Isso torna a montagem direta e o preset de Component Testing do Cypress mais proporcionais ao escopo. Ganhos de WebKit, regressão visual nativa, contextos simultâneos e trace sem serviço externo são reais, mas não indispensáveis à primeira entrega. Não é necessário testar concorrência de carteira/pontos com navegadores simultâneos: testes de integração com clientes Supabase autenticados e sessões independentes verificam a autoridade do backend. No caso de sincronização de UI, alternância de sessão Cypress cobre fluxos sequenciais; atualização entre sessões deve ser testada com segundo cliente autenticado conectado, conforme cenário mínimo 7. Não afirmar equivalência a contextos simultâneos.

Confiança moderada: a configuração específica do design system e do monorepo ainda não foi executada; o Tamagui tem documentação de integração com Webpack e Vite, e será usado inicialmente em runtime. Não presumir compatibilidade completa nem duplicar toda a configuração de build. Validar resolução dos pacotes e aliases, versão única de React e montagem dos providers durante a fundação normal. Não realizar spike separado.

## Decisão

### Tipos de teste e ferramentas

| Escopo | Ferramenta | Responsabilidade |
|---|---|---|
| Núcleo TypeScript | Jest, ambiente Node | Testar regras de domínio, casos de uso e validações com portas substituíveis; fixtures determinísticas, timers controlados e dados fictícios. |
| Infraestrutura | Jest e Supabase Client | Exercitar adaptadores e operações reais com instâncias/identidades de teste; cenários concorrentes e integrações relevantes. |
| Banco de dados | pgTAP e Supabase CLI | Exercitar constraints, funções/RPC, RLS, permissões e integridade transacional no PostgreSQL isolado. |
| Componentes e hooks Mobile | Jest com jest-expo, React Native Testing Library | Testar comportamento e integração nativa, acessibilidade e diferenças próprias do Expo; testar componentes compartilhados sem duplicar sistematicamente cenários. |
| Component Testing Web | Cypress | Montar componentes compartilhados com provider Tamagui e demais providers necessários, em navegador real, verificar comportamento, estados visuais, interação, semântica e acessibilidade. |
| E2E Web | Cypress | Testar fluxos críticos em aplicação executável com backend isolado; trocar sessões conforme necessário; verificar roteamento, autenticação e comportamento de páginas. |
| E2E Mobile | Maestro | Automatizar uma suíte seletiva de jornadas reais em build Android; avaliar disponibilidade de iOS e infraestrutura sem pressupor sua execução. |
| Acessibilidade Web | axe-core via cypress-axe | Executar scans seletivos em componentes e páginas; complementar com teclado, escala, contraste, foco e validação manual. |

React Testing Library para DOM não será dependência inicial obrigatória: Cypress atende aos testes de componentes Web; reconsiderar se surgir lacuna concreta (por exemplo, hooks exclusivamente Web que não se ajustem aos testes existentes). Para Server Components assíncronos e recursos que dependam do servidor Next.js, preferir E2E a testes de componentes isolados.

### Organização e princípios

- Manter testes de domínio e casos de uso junto ao código das funcionalidades, com ambiente e configuração apropriados por pacote. Compartilhar fixtures e builders de dados quando úteis; não introduzir abstrações de teste sem uso real.
- Configurar Cypress em apps/web, com suporte de montagem universal que utilize a mesma configuração Tamagui e providers necessários. Usar a integração Next.js/Webpack; reproduzir somente as configurações de resolução e transpilação necessárias. Não alterar o bundler da aplicação para acomodar a suíte. Separar specs de Component Testing e E2E.
- Evitar duplicar testes de comportamento compartilhado: testar no nível mais apropriado e complementar com verificações específicas por plataforma, especialmente semântica Web, foco, teclado, leitor de tela nativo, roteamento e layout. Um teste em navegador não valida o Android/iOS real.
- Automatizar verificações de acessibilidade com axe-core, complementando com avaliações manuais de leitor de tela, teclado, escala de fonte, temas/contraste, modo simples, redução de movimento e área clicável. Automação não comprova conformidade integral. Não introduzir regressão visual extensa nem serviço externo pago como requisito inicial.
- Priorizar comportamentos observáveis e testes determinísticos; evitar snapshots amplos, sleeps arbitrários e testes redundantes de implementação. Reportar cobertura sem impor uma meta global arbitrária; exigir casos positivos, negativos e limites dos fluxos de maior risco.
- Utilizar ambiente Supabase local/isolado, seeds fictícios, credenciais de teste e clientes com privilégios correspondentes ao perfil. Não usar dados reais de crianças, chaves de administração no cliente ou banco de produção. Testes de concorrência devem usar clientes/requisições independentes e verificar estado final, não apenas chamadas simuladas.
- Executar testes à medida que as funcionalidades forem entregues. Executar jobs e gates definidos no ADR-020 (GitHub Actions; Cypress CT/E2E, Jest/RNTL, pgTAP e integração em PR/main, Maestro Android em release e sob demanda relevante); testes E2E e de banco/integração dependentes de estado externo não reutilizam resultados em cache (ADR-004); não exigir infraestrutura de emulador iOS ou serviços pagos nesta decisão.

## Cenários mínimos prioritários

1. Isolamento entre famílias e perfis, permissões de responsáveis e crianças, pareamento/revogação, ações em nome de um filho e tentativas indevidas de acesso a recursos.
2. Geração antecipada de ocorrências, recorrência, escolhas, etapas, confirmação e tratamento de pedidos de ajuda sem punição.
3. Crédito de pontos atômico e não duplicado, aprovações simultâneas, resgate com saldo insuficiente e resgates concorrentes, histórico coerente com carteira.
4. Criação de eventos escolares por criança/responsável e sugestões de tarefas; criação direta por responsável, sem duplicação indevida.
5. Fluxo E2E de cadastro/acesso, execução de tarefa, aprovação pelo responsável, atualização de progresso e resgate; verificar a mesma fonte de dados em Web e Mobile em cenários representativos.
6. Preferências de acessibilidade e temas aplicados; modo simples com uma atividade/ação por tela, foco preservando ajuda e suprimindo alertas; feedback, pausa/retomada do temporizador, erros/rede indisponível e navegação universal. TIMER-01: fake clock, duração ausente com seleção explícita editável (10 min sugeridos), pausa manual/retomada, recarga no mesmo dispositivo, app suspenso sem pausa automática, chegada a zero sem efeitos de negócio, troca de sessão e ocorrência resolvida/cancelada por outro dispositivo; modo simples distinto de foco, movimento reduzido, nenhuma escrita de banco por tick. Validar CT/RNTL e fluxo em aparelho, sem confundir testes locais com integração posterior de ajuda/alertas (B16).
7. Sincronização real entre sessões: responsável conectado recebe pedido de ajuda de cliente infantil autenticado e criança recebe atendimento. Testar recuperação após desconexão, deduplicação e revogação do payload. Uma sessão Cypress Web e outro cliente autenticado de teste podem representar dois atores; alternar sessões não comprova simultaneidade ou entrega Realtime.
8. Bootstrap de família, convite e pareamento concedem apenas operação permitida antes do vínculo; leitura de domínio negada. Aceitação direta e pedido correspondente em concorrência não duplicam tarefa. Testar escolha concorrente, categoria/visual e invalidação de escopo/cache na troca de identidade.

## Justificativa

1. Núcleo independente possibilita reaproveitar testes de regras de negócio sem acoplamento a frameworks.
2. PostgreSQL/Supabase é autoridade das regras críticas; pgTAP e integração autenticada verificam riscos não evidenciados por testes de UI ou mocks.
3. Cypress centraliza testes de componentes e E2E Web em uma ferramenta, com custo de montagem direta e manutenção inferior estimado para o escopo, preservando o design system universal.
4. Maestro permite validação seletiva do aplicativo real, complementando os testes rápidos de React Native.
5. Acessibilidade é requisito explícito; combinar automação e inspeção real reduz risco de regressões sem prometer cobertura completa.

## Consequências e mitigação

- **Positivas:** qualidade verificável, menor duplicação, proteção de dados familiares, testes de regressão dos fluxos relevantes, evidências para CI/CD e demonstração.
- **Negativas e mitigação:** múltiplos ambientes de teste (configurações versionadas e responsabilidades distintas); Webpack separado do bundler Next.js no CT (validar aliases e transpilação na fundação); diferenças Web/Mobile (testes seletivos em ambos); custo de testes E2E (suíte enxuta, seeds e isolamento, não repetir cada combinação); dependência de ambiente local para testes de banco e build/emulador para Maestro (documentar comandos, separar jobs); limitações de acessibilidade automatizada (avaliação manual). Cypress Cloud não é obrigatório. Fixar versões compatíveis na implementação.

## Verificação da decisão

- Typecheck e testes Jest nos pacotes pertinentes passam em instalação limpa via pnpm; suíte Mobile usa preset jest-expo sem duplicar regras do core.
- Component Testing Cypress monta componente Tamagui real com providers e pacote compartilhado, incluindo mudança de tema e interação. Testes de navegação Web usam aplicação executável.
- Testes pgTAP/integração demonstram autorização, isolamento entre famílias e atomicidade concorrente, sem dados reais.
- E2E Web e Android verificam fluxos críticos em ambiente controlado; accessibility scans e checagens manuais identificam regressões importantes.
- Comandos e resultados reproduzíveis são registrados no README/CI. Caso surja incompatibilidade específica, documentar versão, ambiente, recurso, impacto e mitigação antes de revisar a decisão.

A Maria aprovou Cypress em 26/12/2026, após discussão da estratégia de testes. O restante da estratégia segue a proposta anterior. Não foram implementados testes, instaladas dependências ou executadas suítes nesta decisão, e as estimativas não foram medidas. Em 27/12/2026, ADR-020 aprovou GitHub Actions e release automatizado após autorização explícita. A configuração prática do pipeline, build e suítes continua pendente de execução; a escolha de ambientes/provedores de deploy ainda aguarda decisão.

## Referências

- FIAP. POSTECH — FRNT — Hackathon — Fase 5, pp. 3–6.
- [Expo — Unit testing with Jest](https://docs.expo.dev/develop/unit-testing/)
- [Next.js — Jest](https://nextjs.org/docs/app/guides/testing/jest)
- [Next.js — Cypress](https://nextjs.org/docs/app/guides/testing/cypress)
- [Cypress — React Component Testing](https://docs.cypress.io/app/component-testing/react/overview)
- [Cypress — Custom Mount Commands](https://docs.cypress.io/app/component-testing/react/examples)
- [Cypress — Accessibility testing](https://docs.cypress.io/app/guides/accessibility-testing)
- [Playwright — Component Testing](https://playwright.dev/docs/test-components)
- [Playwright — guia de configuração da galeria, incluindo Next.js](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/tools/skills/playwright-component-testing/SKILL.md)
- [Playwright — comparação visual](https://playwright.dev/docs/test-snapshots)
- [Tamagui — Webpack](https://tamagui.dev/docs/guides/webpack)
- [Tamagui — Vite](https://tamagui.dev/docs/guides/vite)
- [Supabase — Testing Overview](https://supabase.com/docs/guides/local-development/testing/overview)
- [Expo — E2E com Maestro](https://docs.expo.dev/tutorial/cicd/e2e-tests/)
- [Detox — Getting Started](https://wix.github.io/Detox/docs/introduction/getting-started/)
