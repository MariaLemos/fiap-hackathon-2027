# ADR-003 — Framework Mobile

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** utilizar React Native com Expo e TypeScript para a aplicação Mobile.
- **Decisões relacionadas:** ADR-001 — Estratégia de backend e persistência; ADR-002 — Framework Web.

## Revisão de coerência — 26/12/2026

O framework permanece Expo/React Native. UI universal (ADR-016) e navegação (ADR-018) consolidam o compartilhamento de componentes, telas e lógica por padrão. Somente integrações inevitáveis da plataforma têm implementação própria.

## Contexto

O Hackathon exige uma aplicação Mobile desenvolvida em Flutter ou React Native, com coerência visual e cognitiva em relação à versão Web. A aplicação inclui áreas para responsáveis e crianças, rotinas, tarefas guiadas, temporizadores, modo foco, progresso, recompensas, agenda escolar e preferências de acessibilidade.

Foram definidos Supabase/PostgreSQL como backend compartilhado (ADR-001) e Next.js com App Router como framework Web (ADR-002). A tecnologia Mobile deve integrar-se ao mesmo backend, permitir uma experiência nativa adequada às necessidades do público e reduzir a duplicação de código e manutenção, respeitando o prazo de entrega em 29/01/2027.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| React Native + Expo + TypeScript | Atende explicitamente ao enunciado, permite reaproveitar contratos, validações, casos de uso e integrações independentes da plataforma com a Web; oferece ferramentas integradas para iniciar, executar e preparar builds Mobile. | Exige atenção às APIs nativas, à compatibilidade das bibliotecas e às diferenças entre plataformas; não elimina a necessidade de interfaces e testes específicos. **Escolhida.** |
| React Native sem framework adicional (sem Expo) | Mesmo ecossistema React/TypeScript, com controle direto da configuração nativa. | Aumenta o esforço de configuração inicial, dependências e builds. Não foi identificado requisito obrigatório que exija começar sem Expo. |
| Flutter + Dart | Aplicação multiplataforma nativa, recursos de interface, integração com Supabase e bom controle da apresentação. | Manteria a mesma fonte de dados, mas demandaria implementação em Dart de parte dos contratos, validações, utilitários e lógica cliente compartilháveis com Next.js. A duplicação de código cliente não se justifica neste prazo. |

## Decisão

Implementar a aplicação Mobile com **React Native, Expo e TypeScript**.

- Manter uma aplicação Mobile distinta da aplicação Next.js Web, em conformidade com o enunciado.
- Consumir o Supabase compartilhado, utilizando as mesmas regras autoritativas, políticas RLS e operações transacionais do ADR-001.
- Reutilizar código TypeScript independente da plataforma sempre que viável: entidades, contratos, validações, casos de uso, interfaces de repositórios e integrações.
- Compartilhar componentes, telas aplicáveis e tokens do Tamagui (ADR-016), preservando integrações e comportamentos específicos de plataforma quando necessários.
- Usar os mecanismos de acessibilidade do React Native e respeitar tanto as preferências armazenadas quanto as configurações nativas relevantes, como escala de fonte e redução de movimento.
- Utilizar o ecossistema Expo para desenvolvimento e execução, recorrendo a builds de desenvolvimento ou personalizados caso uma dependência ou integração nativa exija.

ADR-004/005 definem monorepo/pnpm; ADR-015 define estado, ADR-016 UI universal, ADR-018 Expo Router e adaptador próprio, ADR-007/012 autenticação e notificações internas. Versões exatas e detalhes de armazenamento seguro de sessão ficam para fundação/ambientes. Complemento aprovado por Maria em 27/12/2026: estratégia Mobile sem distribuição pública; execução em emulador/aparelho físico, testes conforme ADR-019/020 e demonstração em vídeo com GitHub público. EAS Build e APK de distribuição são opcionais; não publicar em lojas nem criar infraestrutura de distribuição. Nenhuma mudança no framework, navegação ou testes.

## Justificativa

1. **Aderência aos requisitos:** React Native é uma tecnologia explicitamente autorizada, e Expo é um framework de desenvolvimento para React Native.
2. **Compartilhamento de código:** como a Web foi definida em Next.js, a utilização de TypeScript no Mobile permite compartilhar código de domínio e integração sem portar regras cliente para outra linguagem. Não se presume compatibilidade direta entre componentes Web e nativos.
3. **Coerência visual e cognitiva:** design tokens, padrões de navegação e comportamento compartilhados ajudam a manter a experiência consistente, mantendo a implementação apropriada à plataforma.
4. **Integração com o backend:** o Supabase fornece documentação e SDK para React Native e Expo, permitindo que o Mobile seja um cliente independente da aplicação Web.
5. **Prazo e produtividade:** o uso do Expo reduz o trabalho de configuração inicial e preparação dos ambientes, sem exigir abandonar React Native quando forem necessárias configurações nativas adicionais.

## Consequências

### Positivas

- Maior reaproveitamento de código entre Web e Mobile.
- Um único backend e regras autoritativas comuns às plataformas.
- Menor esforço inicial de preparação do ambiente Mobile.
- Componentes e telas universais por padrão, com vocabulário visual único e adaptações específicas justificadas (ADR-016/018).
- Testes de domínio e contratos compartilháveis.

### Negativas e mitigação

- **Diferenças entre plataformas:** validar componentes e fluxos em ambiente Mobile real ou emulador, sem assumir equivalência com a Web.
- **Dependências e restrições nativas:** selecionar bibliotecas compatíveis com a versão do Expo e avaliar a necessidade de builds de desenvolvimento ou personalizados; não depender exclusivamente de Expo Go.
- **Gerenciamento da sessão:** definir armazenamento e renovação de sessão apropriados ao Mobile. Chaves administrativas e outros segredos não devem ser incluídos na aplicação.
- **Temporizadores e ciclo de vida:** testar pausa, retomada, segundo plano e comportamento do modo foco em condições reais, em vez de confiar somente em intervalos de execução no cliente.
- **Acessibilidade:** validar tamanhos de fonte, contraste, áreas de toque, feedback, controles de movimento e leitura assistiva com recursos nativos.
- **Dependência de integração:** manter código compartilhado independente de APIs de navegador, Next.js, App Router e módulos nativos quando isso puder ser isolado por interfaces e adaptadores.

## Verificação da decisão

- A aplicação Mobile deverá executar com React Native e Expo em um ambiente Mobile.
- Deverá acessar a mesma base Supabase utilizada pela Web, respeitando a sessão e as permissões de cada usuário.
- As funcionalidades obrigatórias deverão manter coerência visual e cognitiva com a Web.
- A lógica de domínio independente da plataforma deverá demonstrar reaproveitamento sem dependência de componentes específicos da Web.
- As preferências de acessibilidade e os principais fluxos interativos, incluindo tarefas guiadas e temporizadores, deverão ser validados no Mobile.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (tecnologias Mobile, coerência visual/cognitiva, funcionalidades e acessibilidade).
- FIAP. *Princípios e Padrões de Arquitetura em Frontend — Aula 6: Comparativo de Arquiteturas Frontend*, pp. 8–9 e 12 (ADRs e escolha conforme o contexto).
- ADR-001 — Estratégia de backend e persistência.
- ADR-002 — Framework Web.
- [React Native — Get Started with React Native](https://reactnative.dev/docs/environment-setup)
- [Supabase — Use Supabase with Expo React Native](https://supabase.com/docs/guides/getting-started/quickstarts/expo-react-native)
- [Supabase — Use Supabase Auth with React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native)
