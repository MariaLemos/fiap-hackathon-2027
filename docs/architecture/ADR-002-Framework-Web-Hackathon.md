# ADR-002 — Framework Web

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** utilizar Next.js com App Router na aplicação Web.
- **Decisão relacionada:** ADR-001 — Estratégia de backend e persistência (Supabase/PostgreSQL).

## Revisão de coerência — 26/12/2026

A decisão de Next.js App Router permanece. ADR-003 define Mobile, ADR-007 a identidade, ADR-015 o cache/estado, ADR-016 UI universal, ADR-017 formulários e ADR-018 navegação. A apresentação compartilhada não importa Next.js diretamente.

## Contexto

O Hackathon exige uma versão Web (React, Angular ou Next.js) e uma versão Mobile (Flutter ou React Native) de uma aplicação para acompanhamento e gamificação da rotina infantil. A Web terá áreas distintas para responsáveis e crianças, com autenticação, cadastros, painéis, tarefas interativas, recompensas, temporizadores e personalização de acessibilidade.

O backend compartilhado foi definido no ADR-001: Supabase, PostgreSQL, Supabase Auth, Data API, RLS e funções servidoras quando necessárias. Assim, não é necessário escolher o framework Web por sua capacidade de implementar uma API própria.

O aplicativo é predominantemente autenticado, dinâmico e interativo. SEO não é um requisito identificado no enunciado. É importante equilibrar simplicidade, prazo de entrega, organização das interfaces, experiência inicial e reaproveitamento de código entre Web e Mobile.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| React + Vite + React Router | SPA com CSR, hospedagem estática simples, menor complexidade de execução, integração direta com Supabase e alto reaproveitamento de lógica TypeScript. | Exige composição explícita do roteamento, dos layouts e das estratégias de carregamento e sessão. Não oferece, por padrão, a mesma integração de renderização no servidor e no cliente. Alternativa válida, com vantagem de simplicidade. |
| Next.js com App Router | Roteamento e layouts integrados, Server Components e Client Components, possibilidade de carregamento inicial autenticado no servidor e flexibilidade de renderização por necessidade. | Exige atenção aos limites cliente/servidor, gerenciamento de sessão, cache de dados personalizados e hospedagem com runtime para recursos servidor-side. **Escolhida.** |
| Angular | Framework completo e modular, com ferramentas integradas e aderência ao enunciado. | A introdução de outra stack acrescentaria esforço e reduziria o compartilhamento de abstrações com o ecossistema React quando comparada às alternativas React. Não há requisito que justifique esse custo neste projeto. |

## Decisão

Implementar a aplicação Web em **Next.js com App Router**, utilizando uma estratégia de renderização híbrida e seletiva.

- Utilizar layouts separados para os fluxos públicos, dos responsáveis e das crianças, com navegação e hierarquia visual apropriadas a cada perfil.
- Utilizar Server Components e renderização no servidor quando houver benefício concreto, como carregamento inicial de dados e contexto autenticado.
- Utilizar Client Components para interações, formulários, temporizadores, modo foco, alterações de preferências e funcionalidades com estado local.
- Integrar a aplicação com o Supabase conforme o ADR-001. A autenticação Web poderá utilizar o mecanismo de sessão compatível com SSR; as autorizações deverão continuar sendo verificadas pelo backend, não apenas pela navegação ou pelo layout.
- Compartilhar domínio, casos de uso, contratos e adaptadores independentes do framework com Mobile; compartilhar componentes e telas aplicáveis conforme ADR-016.
- Não criar uma API intermediária ou um BFF em Next.js sem uma necessidade concreta. Operações compartilhadas com Mobile não devem depender exclusivamente de Server Actions ou de mecanismos internos do framework Web.

ADR-007 define identidade infantil e ADR-015 estratégia de cache, escopada por identidade inclusive no servidor. Versões exatas e ajustes de cache por recurso serão definidos e validados na implementação.

## Justificativa

1. **Organização arquitetural:** as áreas pública, dos responsáveis e das crianças apresentam estruturas de navegação e experiências diferentes. O App Router fornece layouts e roteamento integrado, permitindo representar essa separação por convenções explícitas.
2. **Renderização adequada ao caso de uso:** o Next.js permite combinar renderização no servidor e no cliente. O projeto pode carregar o contexto autenticado e os dados iniciais das telas que se beneficiem dessa abordagem, mantendo as funcionalidades predominantemente interativas no cliente.
3. **Acessibilidade desde o carregamento inicial:** quando as preferências estiverem disponíveis no servidor, tema e contraste podem ser aplicados inicialmente, reduzindo mudanças visuais indesejadas. Preferências locais, como escala do sistema, também deverão ser respeitadas.
4. **Compatibilidade com o backend:** Supabase oferece integração oficial com aplicações SSR, inclusive Next.js. O framework não substitui as políticas RLS, transações e demais controles previstos no ADR-001.
5. **Manutenibilidade e evolução:** as convenções de roteamento e a flexibilidade de renderização podem reduzir decisões específicas de infraestrutura da aplicação Web e permitem adaptar a estratégia por funcionalidade.
6. **Valor formativo:** o aprofundamento em Next.js é um benefício complementar, não o motivo técnico principal. React + Vite continua sendo uma alternativa aderente e mais simples em infraestrutura. A opção foi aprovada após comparar esses trade-offs.

## Consequências

### Positivas

- Separação explícita das experiências Web por layouts e rotas.
- Possibilidade de renderizar dados iniciais e preferências persistidas junto à interface autenticada.
- Flexibilidade para manter interfaces altamente interativas no cliente.
- Reaproveitamento de lógica TypeScript desacoplada do framework Web.
- Integração com o backend já escolhido sem a necessidade de construir uma API completa em Next.js.

### Negativas e mitigação

- **Complexidade cliente/servidor:** estabelecer fronteiras explícitas, evitando transformar telas inteiras em Client Components ou usar Server Components sem benefício concreto.
- **Gerenciamento de sessão:** seguir a integração oficial Supabase/Next.js, verificar a identidade em ambiente confiável e testar login, expiração, renovação e logout.
- **Cache de dados personalizados:** impedir compartilhamento indevido de respostas autenticadas entre usuários; determinar o comportamento de cache por funcionalidade e testar isolamento entre famílias.
- **Infraestrutura adicional:** hospedar a aplicação em ambiente compatível com o runtime Next.js quando forem utilizados recursos no servidor; validar o deploy cedo no cronograma.
- **Reutilização com Mobile:** manter imports de Next.js fora das camadas compartilhadas; componentes dependentes de DOM ou do framework devem permanecer na aplicação Web.
- **Desempenho não garantido:** não presumir ganho por usar SSR. Verificar carregamento inicial, navegação e experiência em telas reais e utilizar CSR quando for mais apropriado.

## Verificação da decisão

- A Web deverá utilizar Next.js com rotas e layouts coerentes com os diferentes perfis.
- Os fluxos autenticados deverão funcionar com Supabase e respeitar o isolamento autorizado no backend.
- As funcionalidades interativas deverão funcionar sem depender de operações internas exclusivas da Web para as regras de negócio compartilhadas.
- A aplicação deverá ser validada em um ambiente de hospedagem compatível com a estratégia de renderização adotada.
- As preferências de acessibilidade deverão ser aplicadas de forma consistente, e mudanças visuais no carregamento deverão ser avaliadas nas telas reais.

## Referências

- FIAP. *Princípios e Padrões de Arquitetura em Frontend — Aula 6: Comparativo de Arquiteturas Frontend*, pp. 5–9 e 12 (influência do backend, ADRs e escolha da arquitetura conforme o contexto).
- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (tecnologias permitidas, funcionalidades e acessibilidade).
- ADR-001 — Estratégia de backend e persistência.
- [React — Criando uma aplicação React](https://pt-br.react.dev/learn/creating-a-react-app)
- [React Router — Picking a Mode](https://reactrouter.com/start/modes)
- [Next.js — Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)
- [Next.js — Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating)
- [Supabase — Server-Side Rendering](https://supabase.com/docs/guides/auth/server-side)
- [Vite — Deploying a Static Site](https://vite.dev/guide/static-deploy)
