# ADR-016 - Design system e componentes visuais universais

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** adotar Tamagui como fundamento do design system universal de Next.js e React Native/Expo, com tokens e componentes compartilhados em um pacote de UI; utilizar inicialmente a estilização em runtime, sem compilador/plugin de otimização opcional.
- **Decisões relacionadas:** ADR-002 (Web), ADR-003 (Mobile), ADR-004 (monorepo), ADR-005 (pnpm), ADR-006 (arquitetura interna), ADR-011 (acessibilidade e personalização), ADR-015 (gerenciamento de estado).
- **Revisão explícita do ADR-011:** substituir a preferência por implementações visuais separadas para Web e Mobile por componentes visuais universais. Permanecem válidas as decisões de personalização individual, independência entre acessibilidade e estética, tokens semânticos e coerência visual/cognitiva.

## Contexto

O Hackathon exige uma aplicação Web e outra Mobile com coerência visual e cognitiva, acessibilidade, componentização e Clean Architecture. Foram aprovados Next.js App Router, React Native/Expo, pnpm/Turborepo, Supabase, e temas individuais incluindo opções lúdicas, claro/escuro, alto contraste, quatro níveis de escala de texto, opções de tipografia, redução de complexidade visual, controle de movimento e sons.

A usuária determinou que não deseja duplicar os componentes visuais e pretende otimizar o esforço de desenvolvimento e manutenção das duas aplicações até 29/01/2027. A escolha deve considerar o custo total de implementação/validação, não apenas a facilidade de inicialização.

A Aula 3 — Componentização e Arquitetura Modular orienta responsabilidade única, extensibilidade, contratos focados, substituibilidade e inversão de dependências. Esses princípios favorecem compartilhamento de componentes e comportamento sem acoplar o domínio a bibliotecas de UI.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações no contexto |
|---|---|---|
| Duas implementações visuais com tokens e lógica compartilhados | Controle direto de HTML e renderização nativa, menor dependência de uma biblioteca universal. | Duplicação de implementação visual, esforço de manutenção e validação de variantes e telas; contraria a restrição de reutilizar componentes. Descartada nesta decisão. |
| React Native Web + design system universal próprio | Primitivas React Native compartilhadas por Web/Mobile, interoperabilidade React DOM, maior controle e menos acoplamento a uma biblioteca completa. | Precisaríamos implementar/integrar temas, tokens, variantes, seleção, diálogos e outros recursos de UI; integração com Next.js App Router requer configuração e validação. Alternativa válida, sem duplicação de componentes. |
| Tamagui + design system universal do projeto | Primitivas e componentes multiplataforma, temas, tokens, variantes e recursos responsivos; reduz trabalho de infraestrutura de UI; documentação de integração com Next.js App Router e Expo. | Dependência de uma biblioteca mais abrangente, risco de incompatibilidade entre versões, bugs específicos de componentes e esforço inicial de configuração. **Escolhida.** |
| Gluestack UI | Componentes universais personalizáveis. | A versão 5, segundo a documentação consultada na data da decisão, não suporta Next.js e recomenda v4. Não priorizar enquanto houver restrição concreta à stack aprovada. |

### Evidência técnica e relatos

- Next.js App Router e Expo têm guias de integração do Tamagui. A configuração exata deve corresponder às versões instaladas.
- React Native Web é uma camada de compatibilidade que renderiza primitivas React Native via React DOM, não um kit completo de componentes com sistema de temas equivalente ao Tamagui. Há casos de produção com reutilização de componentes e exceções específicas de plataforma. O guia Next.js do Expo informa limitações do adaptador oficial quanto ao App Router; isso não demonstra incompatibilidade geral do React Native Web com Next.js.
- Relatos públicos sobre Tamagui incluem tanto experiências positivas com reutilização/temas quanto dificuldades de setup, dependências, documentação e componentes particulares. São experiências contextualizadas, não estimativas de prevalência nem prova de inadequação geral.
- Issue tamagui/tamagui #4482, aberta em 04/12/2026, relata falha do plugin Metro do Tamagui 3.3.3 com Expo 58.1.1 e Metro 0.88.1 durante export Web pelo Expo. O relato registra que retirar o plugin permite exportar usando estilização em runtime. Não é evidência de falha na combinação Next.js Web + Expo Mobile que adotamos, nem motivo para descartar Tamagui. O plugin/compilador é opcional.
- Não foi demonstrado impedimento específico de Tamagui com pnpm/Turborepo no nosso futuro ambiente. Compatibilidade exata dependerá da seleção de versões e dos builds na implementação.

A comparação foi revisada após identificar que a recomendação inicial de interfaces separadas superestimava riscos de uma alternativa e subestimava o custo de duplicação. A decisão considera a necessidade de componentes compartilhados, complexidade de temas, prazo e relevância comprovada dos riscos. Não haverá spike separado: validação de integração faz parte da fundação normal do projeto.

## Decisão

### Arquitetura de UI

- Criar um pacote de design system/UI universal no monorepo (nome inicial proposto: packages/ui), consumido por apps/web e apps/mobile.
- Utilizar Tamagui como base de estilização e renderização de componentes, design tokens, temas, variantes e componentes adequados às duas plataformas.
- Compartilhar componentes visuais e composições de funcionalidade sempre que suportados. Não criar duas bibliotecas de UI nem duplicar componentes/telas por tema ou plataforma.
- Manter shells, integração de navegação, recursos específicos do sistema e composição de dependências adequados a cada aplicação. Quando inevitável, encapsular diferença em adaptador pequeno de plataforma com contrato comum (por exemplo, seleção nativa de data ou integração com recursos do sistema), sem replicar o componente de negócio.
- Aproveitar os componentes e recursos existentes da biblioteca quando adequados; encapsular no design system as propriedades, variantes e comportamento próprios do produto. Não envolver mecanicamente todos os componentes Tamagui em wrappers vazios, nem permitir que componentes de negócio dependam de implementação externa sem necessidade.
- Core (ADR-006) permanece independente de Tamagui, React, Next.js e Expo. Casos de uso, portas, validações/regras de negócio, queries/mutações e stores de UI (ADR-015) permanecem nas camadas apropriadas, com hooks de apresentação reutilizados e sem inserir regras autoritativas de negócio na UI.

### Tokens, temas e acessibilidade

- Tokens tipados, reutilizáveis e semânticos (background, surface, text, border, ação primária, foco, sucesso, aviso, erro, espaçamento, dimensões, tipografia, raios, movimento).
- Composição de tema estético, luminosidade, contraste, escala/tipografia, complexidade e preferências de movimento/sons, mantendo independência funcional conforme ADR-011. Contraste e legibilidade precedem decoração; estados importantes não dependem apenas de cor.
- Componentes primitivos (Button, Text, Input, Card, Badge etc.), composições reutilizáveis (TaskCard, RewardCard, ChildSelector, VisualTimer) e componentes por funcionalidade. Aplicar SRP, OCP e ISP da aula, evitando abstrações genéricas sem propósito.
- Uma única implementação funcional que varia por tokens, responsividade e diferenças inevitáveis de plataforma; não construir telas independentes para uma paleta ou personagem.
- Web: semântica, foco, teclado, feedback e contraste, com WCAG 2.2 AA como referência de projeto (não declaração de conformidade certificada). Mobile: papéis/rótulos/estados acessíveis, escala do sistema, toque e leitores de tela nativos. Validar combinações de temas e funcionamento real dos controles.

### Integração e dependências

- Na fundação, selecionar e fixar versões compatíveis de React, Next.js App Router, Expo/React Native, Tamagui e demais dependências relevantes; usar lockfile pnpm versionado.
- Iniciar sem compilador/plugin opcional de otimização do Tamagui, reduzindo superfície de integração; não introduzir otimizações sem necessidade comprovada. Utilizar estilização em runtime suportada.
- Configurar providers e temas compartilhados de forma compatível com SSR/hidratação no Next.js e inicialização do Expo. Não presumir que configuração universal implica papéis acessíveis, foco, layout e escala corretos.
- Validar builds de produção Web e Mobile, instalação limpa no monorepo, resolução de dependências, ausência de duplicação de React e comportamento das primeiras funcionalidades. Compatibilidade e execução não foram testadas no ambiente neste ADR. Não criar fase experimental separada.
- Se aparecer um impedimento real, identificar versão, plataforma, reprodução, impacto e mitigação antes de propor revisão. Se não for resolvível no prazo, reavaliar formalmente via ADR sem abrir mão da estratégia de componentes universais.

## Justificativa

1. Não duplicar componentes é requisito de desenvolvimento explicitamente estabelecido pela usuária.
2. Tamagui reduz o trabalho de infraestrutura e consistência visual para os vários temas e preferências individuais aprovados.
3. A integração documentada com Next.js e Expo favorece a stack escolhida; os problemas localizados encontrados não constituem bloqueio comprovado.
4. Encapsular componentes de negócio e preservar tokens/contratos reduz o acoplamento ao fornecedor, sem forçar abstrações excessivas.
5. A decisão é guiada por contexto do projeto, não pelo tamanho da biblioteca ou por relatos isolados.
6. Uma validação inicial de instalação e build é parte normal da implementação e não exige um spike adicional.

## Consequências

### Positivas

- Reutilização de componentes entre Web e Mobile, menor duplicação e maior paridade.
- Temas e variantes padronizados, mantendo preferências independentes.
- Potencial de reduzir tempo de implementação e ajustes visuais repetidos.
- Componentes compatíveis com o design system sem comprometer a separação de domínio.

### Negativas e mitigação

- Dependência de um ecossistema UI: fixar versões compatíveis, limitar acoplamento fora da camada de UI, testar instalação/build.
- Bugs pontuais e divergências de plataforma: avaliar impacto real, adaptar controles inevitavelmente específicos em camada estreita, testar comportamento/apresentação.
- Temas e acessibilidade: validar combinações, foco, toque, escala, contraste, leitores de tela e redução de estímulo; não confiar somente na biblioteca.
- SSR e hidratação: providers e configuração coerentes, testes sem erro de hidratação.
- Sem compilador inicialmente: aceitar estilização em runtime; somente considerar otimização se teste de desempenho indicar necessidade e compatibilidade.

## Verificação da decisão

- A mesma implementação de um botão, card de tarefa, campos de formulário e componentes adequados é consumida pelas duas aplicações.
- As duas aplicações executam e geram builds com o lockfile e as versões escolhidas, sem exigir o compilador opcional inicial do Tamagui.
- Temas decorativos, claro/escuro e alto contraste operam independentemente e se propagam de forma consistente.
- Quatro níveis de texto respeitam escala do sistema; não há recortes, perda de operações ou redução de contraste em combinações relevantes.
- Um card/fluxo de tarefa adaptável mantém coerência visual e comportamento nas duas plataformas.
- Sem dependência do Tamagui no domínio ou nos casos de uso.
- Navegação por teclado, feedback perceptível, áreas de toque e leitores de tela são validados nas superfícies aplicáveis.
- Não há duplicação desnecessária de componentes por plataforma ou tema; exceções têm justificativa concreta e contrato comum.

Nenhuma instalação, configuração, build ou teste de acessibilidade foi executado por este registro. Versões específicas, estrutura final do pacote, catálogo visual e controles específicos serão definidos na implementação.

## Referências

- FIAP. POSTECH — FRNT — Hackathon — Fase 5, pp. 3–6.
- FIAP. Princípios e Padrões de Arquitetura em Frontend — Aula 3: Componentização e Arquitetura Modular, pp. 4–6 e 10.
- [React Native Web — Introduction](https://necolas.github.io/react-native-web/docs/).
- [Expo — Going Universal: React Native and Next.js](https://expo.dev/blog/from-a-brownfield-react-native-and-next-js-stack-to-one-expo-app).
- [Expo — Using Next.js with Expo for web](https://docs.expo.dev/guides/using-nextjs/).
- [React Native Web — Maintenance and modernization](https://github.com/react/react-native-web/discussions/2872).
- [Tamagui — Next.js guide](https://tamagui.dev/docs/guides/next-js).
- [Tamagui — Expo guide](https://tamagui.dev/docs/guides/expo).
- [Tamagui — Metro guide](https://tamagui.dev/docs/guides/metro).
- [Tamagui — Issue #4482](https://github.com/tamagui/tamagui/issues/4482).
- [Gluestack UI — Installation](https://gluestack.io/ui/docs/home/getting-started/installation).
- Relatos comunitários (evidência anedótica): [React Native Web frameworks](https://www.reddit.com/r/reactnative/comments/1i5o5ln), [Tamagui experience](https://www.reddit.com/r/reactnative/comments/1s8gj80/tamagui_is_hot_garbage_now_and_i_will_never/), [React Native Web experience](https://www.reddit.com/r/expo/comments/1sclzos/should_i_use_react_native_web_or_build_web/).
