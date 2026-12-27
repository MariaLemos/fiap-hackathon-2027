# ADR-018 - Navegação universal

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon - Pós Tech Front-end Engineering, Fase 5
- **Decisão:** adotar um adaptador próprio e pequeno de navegação compartilhada, usando as APIs oficiais do Next.js App Router e do Expo Router, sem Solito.
- **Decisões relacionadas:** ADR-002 (framework Web), ADR-003 (framework Mobile), ADR-004 (monorepo), ADR-006 (arquitetura interna), ADR-007 (identidade), ADR-011 (acessibilidade), ADR-016 (UI universal).

## Contexto

O projeto deve entregar interfaces Web (Next.js App Router) e Mobile (React Native/Expo) até 29/01/2027, com telas e componentes universais baseados em Tamagui. A lógica de apresentação compartilhada precisa navegar entre as telas de rotina, agenda escolar, tarefas, recompensas e configurações sem depender diretamente de um roteador específico.

Next.js e Expo Router já oferecem navegação baseada em caminhos, parâmetros e operações de navegação programática. A necessidade do produto é compartilhar o contrato de navegação, não implementar um roteador nem unificar os mecanismos de histórico da Web e da pilha nativa.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações |
|---|---|---|
| Usar os roteadores diretamente em cada aplicativo | APIs oficiais, sem abstração adicional. | Telas compartilhadas precisariam receber callbacks específicos repetidamente ou importar APIs de plataforma, aumentando acoplamento e duplicação de integração. |
| Solito | Abstração pronta de navegação, links e parâmetros para Next.js e React Native, com documentação e exemplos. Menor esforço no cenário de compatibilidade. | Dependência adicional de uma camada de integração entre stacks que evoluem em ritmos diferentes. Compatibilidade oficial com versões recentes do Expo não demonstrada pela matriz consultada. |
| Adaptador próprio de escopo reduzido | Contrato tipado, reutilização de telas, acesso direto às APIs públicas de ambos os roteadores, controle de integração e menor dependência intermediária. **Escolhida.** | Exige implementação e manutenção do contrato, bindings e testes; não elimina diferenças entre plataformas. |

### Avaliação de esforço e risco

Estimativas feitas para planejamento, em horas de engenharia (não benchmarks nem tempo de dedicação da Maria). Consideram configuração, contrato, integração de links e parâmetros e testes de navegação; excluem o desenvolvimento integral das telas, declaração de rotas, configuração de autenticação e deep linking que seriam necessários em qualquer alternativa.

| Atividade | Adaptador próprio | Solito |
|---|---:|---:|
| Configuração e integração | 30–60 min | 30–90 min |
| API compartilhada | 60–90 min | 15–30 min |
| Links e parâmetros | 30–60 min | 30–60 min |
| Testes Web e Mobile | 1–2 h | 1–2 h |
| Faixa aproximada | 3–5,5 h | 2–4 h |

O cenário central de planejamento é de 4,5 h para o adaptador e 3 h para Solito. Solito pode economizar cerca de 1,5 h se a integração funcionar sem intercorrências; trabalho adicional acima desse diferencial anularia a economia. Os valores são aproximações, não promessas ou estimativas de probabilidade de falha.

Evidências consideradas na avaliação de 26/12/2026:

- A matriz oficial do Solito registra uma configuração testada com Next.js 16, React 19.1, Expo SDK 54, React Navigation 7 e Solito 4/5. Configurações não listadas podem funcionar, mas não têm suporte oficial declarado nessa matriz.
- A documentação do Expo Router informa alteração de integração a partir do SDK 56, orientando o uso dos entry points do próprio Expo Router em vez de imports externos de @react-navigation/* em código de aplicação.
- A issue #532 do Solito, aberta em 03/12/2026, relata que push em uma pilha aninhada em Android/iOS altera o histórico de maneira inesperada, usando Solito 5.0.0, Expo Router 58.0.x e React Native 0.88.1, com aliases de resolução. O relato importa solito/router, e não solito/navigation, API apropriada para Next.js App Router. Não foi confirmada a reprodução na API que usaríamos; não constitui evidência de incompatibilidade geral.
- Solito é uma alternativa tecnicamente viável, sobretudo em combinação de versões testada. Não se justifica restringir a versão de uma tecnologia principal apenas pela dependência intermediária quando a abstração requerida é pequena. A versão exata do SDK e demais dependências será fixada na fundação do projeto, considerando inclusive a compatibilidade do design system.

## Decisão

- Manter Next.js App Router na Web e Expo Router no Mobile, com seus layouts, telas de entrada, mecanismos de histórico, configuração de rotas e integração de plataforma.
- Definir, na camada de apresentação compartilhada do monorepo, um contrato mínimo de navegação e construtores tipados de rotas internas. Nome ilustrativo: useAppNavigation; organização física exata será definida na implementação, respeitando o ADR-006.
- Expor as operações push, replace e back quando necessárias; não reimplementar histórico, pilhas, roteamento, tabs, layouts ou políticas de acesso.
- Mapear o contrato para next/navigation na Web e expo-router no Mobile por bindings de plataforma ou injeção via provider. Componentes e telas compartilhados não importam esses roteadores diretamente. Evitar dependências de roteamento no core de domínio.
- Compartilhar a construção de caminhos e parâmetros tipados (identificadores, filtros quando necessários), usando codificação adequada e tipos/validação nas entradas. Não aceitar URLs arbitrárias em operações destinadas a rotas internas.
- Ler parâmetros no ponto de entrada do roteador de cada aplicativo e passá-los às telas compartilhadas por propriedades tipadas. Manter as declarações de rotas por aplicativo.
- Quando a interação representar um link, expor um componente universal com implementação de plataforma apoiada nos componentes Link oficiais; preservar link real, teclado, foco e comportamento esperado do navegador. Não substituir indiscriminadamente links por botões.
- Reconhecer que back na Web usa histórico de navegador e no Mobile a pilha nativa. Para fluxos críticos sem histórico confiável (acesso direto a detalhes, por exemplo), oferecer destino explícito de retorno à lista quando necessário. Não pressupor equivalência semântica de todo o histórico.
- Redirecionamentos e guards de autenticação ficam na integração de cada aplicativo; autorização efetiva permanece no backend (ADR-007). Deep linking e peculiaridades de tabs/modais são tratados pelos roteadores oficiais, sem exigir abstração antecipada.
- Não instalar Solito, criar roteador próprio nem executar spike separado. Implementar e validar a camada durante a fundação normal dos aplicativos.

### Exemplo ilustrativo, não implementação definitiva

```tsx
const navigation = useAppNavigation();

navigation.push(routes.task.details(taskId));
```

A tela não conhece o roteador subjacente. O contrato e a construção da rota são compartilhados; somente a integração com Web e Mobile é específica de plataforma.

## Justificativa

1. O escopo requerido é suficientemente pequeno para que uma camada própria seja proporcional aos requisitos.
2. As APIs oficiais oferecem operações de navegação semelhantes, reduzindo o esforço de adaptação.
3. A economia potencial de Solito é limitada frente à incerteza de compatibilidade adicional; o prazo favorece uma implementação com custo mais delimitado.
4. O contrato compartilhado preserva a reutilização de telas e design system sem duplicar componentes visuais.
5. A dependência fica isolada na apresentação e permite reconsiderar outra solução no futuro sem alterar as telas, desde que o contrato permaneça estável.

## Consequências

**Positivas:** navegação uniforme do ponto de vista das telas; menor acoplamento aos roteadores; controle de versões e de comportamentos específicos de plataforma; testes focados na integração; independência de dependência intermediária.

**Negativas e mitigações:** custo inicial e manutenção próprios (contrato mínimo, testes e documentação); semântica diferente de histórico e links (usar APIs oficiais e definir retorno explícito quando necessário); risco de crescimento do adaptador (adicionar operações somente diante de necessidade concreta); necessidade de declarar rotas em ambos os aplicativos (entradas finas que reutilizam a mesma tela).

## Verificação da decisão

- Web e Mobile compilam e passam no typecheck com a camada compartilhada.
- Uma tela de rotina compartilhada navega para detalhes de tarefa por ID nas duas plataformas sem importar next/navigation ou expo-router.
- Push, replace e retorno são verificados nos fluxos representativos Web e Mobile, incluindo acesso direto à tela de detalhes e retorno explícito quando apropriado.
- Navegação por link utiliza semântica acessível na Web (teclado, foco e link real) e navegação nativa no Mobile.
- Parâmetros inválidos ou ausentes recebem tratamento consistente, e rotas dinâmicas são construídas com codificação adequada.
- Redirecionamentos de identidade e proteção de recursos respeitam ADR-007; a segurança não depende do roteamento.
- Testar a resolução de imports e garantir que dependências específicas de plataforma não sejam incluídas incorretamente na outra aplicação.

A decisão foi aprovada pela Maria. O adaptador ainda não foi implementado nem testado. A compatibilidade desta alternativa deve ser confirmada na integração normal dos aplicativos, e as estimativas poderão ser ajustadas com base no trabalho efetivo.

## Referências

- FIAP. POSTECH - FRNT - Hackathon - Fase 5.
- [Next.js - useRouter (App Router)](https://nextjs.org/docs/app/api-reference/functions/use-router)
- [Expo Router - Navegação](https://docs.expo.dev/router/basics/navigation/)
- [Expo Router - Referência e compatibilidade](https://docs.expo.dev/versions/latest/sdk/router/)
- [Solito - Next.js App Router](https://solito.dev/app-directory/overview)
- [Solito - Compatibilidade](https://solito.dev/compatibility)
- [Solito - Issue #532](https://github.com/nandorojo/solito/issues/532)

