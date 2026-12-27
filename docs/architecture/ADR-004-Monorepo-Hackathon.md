# ADR-004 — Organização do repositório e orquestração de tarefas

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** utilizar um monorepo com Workspaces e Turborepo.
- **Decisões relacionadas:** ADR-001 — Estratégia de backend e persistência; ADR-002 — Framework Web; ADR-003 — Framework Mobile.

## Revisão de coerência — 26/12/2026

ADR-005 define pnpm; ADR-006 atualizado define limites/pacotes vigentes, complementados pelos ADR-015 a ADR-019.

## Complemento — 27/12/2026

ADR-020 aprova o GitHub Actions como orquestrador. Turborepo continua responsável pela execução local/grafo de tarefas; CI chama scripts portáveis e mantém o gate documental incondicional. Nenhum workflow está implementado.

## Contexto

O Hackathon requer duas aplicações distintas: Next.js para Web e React Native com Expo para Mobile, ambas integradas ao mesmo backend Supabase. Há oportunidades de compartilhar entidades e casos de uso, contratos, validações, adaptadores, utilitários, design tokens e configurações técnicas.

A organização do código precisa permitir mudanças coordenadas entre as duas aplicações, facilitar testes e CI/CD e evitar duplicação desnecessária. O desenvolvimento é individual, com entrega em 29/01/2027; por isso, a adoção de ferramentas deve ter benefício prático e configuração enxuta.

Workspaces gerencia pacotes e dependências locais. Turborepo complementa esse mecanismo, orquestrando e otimizando a execução de tarefas, sem substituir o gerenciador de pacotes nem os frameworks Web e Mobile.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Repositórios independentes | Isolamento de desenvolvimento e possibilidade de evolução/deploy separados. | Compartilhar pacotes internos exige estratégia adicional de distribuição ou dependências entre repositórios; alterações coordenadas ficam mais trabalhosas. Não há necessidade identificada desse isolamento. |
| Monorepo com Workspaces | Dependências e pacotes compartilhados por meio do gerenciador de pacotes, configuração simples e uma fonte central de código. | A ordenação, paralelização e filtragem de tarefas dependem das capacidades do gerenciador e dos scripts definidos. Não oferece por si só cache integrado dos resultados de build/testes. Alternativa viável. |
| Monorepo com Workspaces + Turborepo | Mantém os benefícios dos Workspaces e acrescenta grafo de tarefas, execução ordenada, paralelização de tarefas independentes, filtros e cache. | Requer configuração de tarefas, entradas, saídas e dependências. Cache incorretamente configurado pode introduzir resultados desatualizados. **Escolhida.** |

## Decisão

Manter um único repositório Git com aplicativos independentes organizados como Workspaces. Adotar Turborepo para orquestrar os scripts de desenvolvimento, build, lint, verificação de tipos e testes, com configuração mínima inicialmente.

Estrutura macro (organização interna consolidada no ADR-006):

```text
hackathon/
  apps/
    web/          # Next.js
    mobile/       # React Native + Expo
  packages/       # Código compartilhado
  supabase/       # Migrations e funções
  docs/
    adr/          # Registros de decisões
  turbo.json
  package.json
```

- Cada aplicação e pacote terá responsabilidade e dependências explícitas.
- O pnpm (ADR-005) é responsável pela instalação e vinculação dos Workspaces.
- Turborepo executará scripts existentes nos respectivos pacotes, respeitando as dependências de tarefas e paralelizando atividades independentes.
- Utilizar cache local para tarefas adequadas ao cache, declarando entradas, saídas e variáveis relevantes.
- Processos persistentes, efeitos externos e deploy não são cacheáveis sem justificativa específica. Testes E2E e testes de banco/integração dependentes de estado externo (ADR-019) não reutilizam resultados em cache; ADR-020 define GitHub Actions, checks obrigatórios em PR e main e entrega após disparo autorizado, sem cache de testes externos ou do gate documental.
- Não adotar cache remoto, pipelines avançados ou microfrontends inicialmente. A necessidade de recursos adicionais poderá ser avaliada posteriormente.
- As ferramentas específicas de Next.js e Expo continuarão responsáveis pela construção e execução de suas aplicações. A publicação e a distribuição de cada plataforma não serão necessariamente executadas juntas.

## Justificativa

1. **Reaproveitamento:** Workspaces viabiliza o consumo de pacotes internos pelas duas aplicações sem necessidade de publicar bibliotecas em um registro.
2. **Mudanças coordenadas:** o monorepo permite ajustar contratos e seus consumidores Web/Mobile em uma única alteração.
3. **Orquestração:** Turborepo permite expressar dependências entre tarefas, organizar builds em ordem apropriada e executar tarefas independentes em paralelo.
4. **Eficiência:** cache de tarefas corretamente configurado pode evitar execução repetida de builds, lint, testes e typecheck cujas entradas relevantes não tenham mudado.
5. **CI/CD:** comandos centralizados e filtros facilitam verificar ou construir as partes relevantes do repositório, sem exigir que todos os deploys ocorram juntos.
6. **Custo de adoção:** a configuração inicial de Turborepo é limitada e a ferramenta já foi utilizada nos Tech Challenges anteriores. O benefício esperado justifica esse custo, ainda que o projeto pudesse funcionar apenas com Workspaces.

## Consequências

### Positivas

- Compartilhamento e evolução conjunta de código Web/Mobile.
- Tarefas consistentes e centralizadas para desenvolvimento, validação e build.
- Possibilidade de reduzir repetição de trabalho por meio de cache.
- Menor necessidade de scripts manuais para dependências entre tarefas.
- Flexibilidade para executar cada aplicação independentemente.

### Negativas e mitigação

- **Configuração e curva de manutenção adicionais:** iniciar com poucas tarefas e adicionar regras somente quando necessário.
- **Cache incorreto:** definir entradas, saídas, variáveis relevantes e dependências de tarefas; validar alterações em pacotes compartilhados e evitar cache para tarefas não determinísticas ou com efeitos externos.
- **Resolução de dependências, especialmente no Mobile:** utilizar versões compatíveis com Next.js e Expo, declarar dependências de cada pacote explicitamente e validar o consumo de pacotes compartilhados em ambas as aplicações.
- **Acoplamento entre pacotes:** preservar limites e direção de dependências definidos pela arquitetura, sem utilizar o monorepo como justificativa para compartilhamento arbitrário.
- **CI/CD:** conforme ADR-020, inicialmente executar todos os checks de PR e main sem filtro de caminhos que possa suprimir gates obrigatórios. Android E2E em release e sob demanda em mudanças nativas; revisar filtros e cache com dados medidos. Deploy controlado por SHA, sem presumir plataforma de hospedagem aprovada.
- **Ganhos variáveis:** não assumir uma redução de tempo específica; avaliar os benefícios reais durante a implementação.

## Verificação da decisão

- Uma instalação na raiz deverá disponibilizar as dependências dos Workspaces.
- As aplicações Web e Mobile deverão executar e consumir os pacotes compartilhados com suas ferramentas próprias.
- Os scripts unificados de lint, typecheck e testes deverão respeitar as dependências e funcionar sem exigir execução manual em cada diretório.
- Será verificado que alterações em um pacote compartilhado invalidam o cache das tarefas dependentes quando necessário e que tarefas sem alterações relevantes podem aproveitar o cache.
- As aplicações deverão poder ser construídas separadamente, conforme a estratégia de cada plataforma.

## Referências

- FIAP. *Princípios e Padrões de Arquitetura em Frontend — Aula 6: Comparativo de Arquiteturas Frontend*, pp. 8–9 (ADRs e trade-offs).
- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (arquitetura, modularidade, testes e tecnologias).
- ADR-001, ADR-002 e ADR-003.
- [npm — Workspaces](https://docs.npmjs.com/cli/using-npm/workspaces/)
- [Turborepo — Package and Task Graphs](https://turborepo.dev/docs/core-concepts/package-and-task-graph)
- [Turborepo — Configuring tasks](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks)
- [Turborepo — Configuring turbo.json](https://turborepo.dev/docs/reference/configuration)
- [Expo — Work with monorepos](https://docs.expo.dev/guides/monorepos/)
