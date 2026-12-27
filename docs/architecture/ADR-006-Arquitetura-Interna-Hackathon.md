# ADR-006 — Arquitetura interna e organização das camadas

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** aplicar Clean Architecture em uma organização híbrida: núcleo compartilhado modular por domínio, infraestrutura separada, apresentação universal e entradas/adaptadores próprios de Web/Mobile.
- **Decisões relacionadas:** ADR-001 (backend), ADR-002 (Web), ADR-003 (Mobile), ADR-004 (monorepo), ADR-005 (gerenciador de pacotes).

## Revisão de coerência — 26/12/2026

ADR-016 consolidou UI universal; ADR-015, ADR-017 e ADR-018 delimitam estado, formulários e navegação. Clean Architecture e modularidade permanecem. A estrutura abaixo descreve o estado vigente, não exige um pacote separado por camada.

## Contexto

O enunciado exige separação clara entre módulos, camada de domínio isolada, casos de uso independentes da interface e adaptadores/interfaces bem definidos. A aplicação terá Web (Next.js) e Mobile (React Native com Expo), acessando um backend Supabase/PostgreSQL comum.

A arquitetura deve preservar a reutilização de regras e contratos entre as plataformas, a testabilidade e a separação de responsabilidades, sem criar uma quantidade desnecessária de pacotes no monorepo. O prazo de entrega é 29/01/2027.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Pacotes organizados exclusivamente por camada | Fronteiras físicas explícitas entre domínio, aplicação e infraestrutura. | Alterações de uma funcionalidade podem exigir navegação por vários pacotes; menor coesão física por domínio. |
| Um pacote independente por domínio, cada qual com suas camadas | Alta coesão, isolamento e autonomia dos módulos. | Aumenta o número de pacotes e o esforço de configurar e manter as dependências entre eles; não há necessidade identificada de publicar ou implantar cada módulo separadamente. |
| Organização híbrida — núcleo modular compartilhado, infraestrutura e apresentação com limites definidos | Preserva a coesão por funcionalidade, separa os detalhes tecnológicos e facilita compartilhamento e testes, com menos pacotes. | Os limites internos dos módulos precisam ser preservados por interfaces, regras de importação e revisão das dependências. **Escolhida.** |

## Decisão

Adotar uma organização híbrida, com um núcleo TypeScript compartilhado organizado por domínio. Os módulos conterão as camadas de domínio e aplicação; os adaptadores externos ficarão separados em infraestrutura; a apresentação reutilizável será compartilhada; as aplicações específicas conterão entradas de rota, composição de dependências e integrações inevitáveis de plataforma.

Estrutura macro vigente (nomes dos módulos exemplificativos; domínio detalhado nos ADR-007 a ADR-014 e no modelo relacional):

```text
apps/
  web/                       # Entradas, composição e adaptadores Web
  mobile/                    # Entradas, composição e adaptadores Mobile
packages/
  core/
    src/
      families/
        domain/
        application/
      tasks/
        domain/
        application/
      rewards/
        domain/
        application/
      school/
        domain/
        application/
  infrastructure/
    src/
      supabase/
      repositories/
  ui/                        # Tamagui: tokens, temas e componentes universais
  # Apresentação compartilhada: telas, hooks, queries, formulários e
  # contrato de navegação; organização física final durante a fundação.
supabase/                    # Migrations, funções e regras servidoras
docs/
  adr/
```

### Responsabilidades e direção das dependências

| Camada | Responsabilidades | Pode depender de |
| --- | --- | --- |
| Domínio | Entidades, tipos e regras de domínio independentes de tecnologia. | Código de domínio e abstrações independentes de frameworks. |
| Aplicação | Casos de uso, portas de repositório e orquestração de operações. | Domínio e suas próprias abstrações. |
| Infraestrutura | Implementações de portas, mapeamento de dados e comunicação com Supabase. | Interfaces e tipos do núcleo, SDKs e bibliotecas externas. |
| UI universal | Tokens, temas e componentes visuais (Tamagui). | React, Tamagui e contratos visuais; sem SDK do backend ou roteador específico. |
| Apresentação compartilhada | Telas, hooks, formulários, queries/mutações e contrato tipado de navegação. | UI, interfaces/casos de uso do núcleo e bibliotecas de apresentação; sem import direto de roteadores ou SDK Supabase. |
| Composição Web e Mobile | Entradas de rota, injeção de dependências, providers e bindings específicos. | Apresentação compartilhada, infraestrutura e APIs da plataforma. |

O núcleo não importará Next.js, React Native, Expo ou Supabase. As portas necessárias aos casos de uso serão implementadas por adaptadores externos. A composição de dependências nas aplicações deverá conectar os casos de uso a esses adaptadores.

A estrutura de pastas por si só não garante Clean Architecture. Os limites de importação e a ausência de dependências do núcleo em relação a detalhes externos deverão ser preservados durante a implementação.

### Operações críticas e autoridade de regras

As operações que exigem autorização, atomicidade e integridade compartilhada entre dispositivos continuarão sendo garantidas pelo backend, conforme o ADR-001. O núcleo cliente poderá realizar validações e orquestrar casos de uso de forma reutilizável, mas não será fonte autoritativa para permissões, pontuação, aprovações ou saldo de recompensas.

Por exemplo, o caso de uso de aprovação de tarefa deverá utilizar uma porta de aplicação cujo adaptador invoque a operação transacional correspondente no Supabase. A autorização, o registro da aprovação e o crédito de pontos serão verificados no ambiente confiável, não apenas na interface cliente.

Modelo relacional e domínio constam dos ADR-007 a ADR-014. Estado, UI, formulários, navegação e testes são definidos pelos ADR-015 a ADR-019. Assinaturas de portas, composição física final e versões compatíveis são detalhamento da implementação.

## Justificativa

1. A organização modular por domínio favorece a coesão das funcionalidades e a clareza entre responsabilidades exigidas pelo enunciado.
2. Domínio e casos de uso independentes de frameworks podem ser compartilhados entre Web e Mobile, sem duplicação de lógica cliente.
3. A inversão de dependências permite que a aplicação utilize contratos estáveis e substitua adaptadores externos por implementações em memória nos testes.
4. A separação entre infraestrutura e núcleo evita que o SDK do Supabase ou as APIs de plataforma determinem a organização do domínio.
5. A estrutura híbrida reduz a necessidade de configurar um pacote independente para cada módulo, equilibrando separação e produtividade.
6. A manutenção das regras críticas no backend preserva a consistência e a segurança quando diferentes dispositivos utilizam o mesmo conjunto de dados.

## Consequências

### Positivas

- Domínio e lógica de aplicação reutilizáveis e testáveis sem UI.
- Separação clara entre responsabilidades e tecnologias externas.
- Coesão de arquivos por módulo de negócio.
- Adaptação independente da experiência Web e Mobile.
- Menos configuração de pacotes do que uma abordagem que cria um pacote por domínio.
- Contratos estáveis entre o núcleo e os adaptadores.

### Negativas e mitigação

- **Limites internos não impostos somente por pacotes:** definir interfaces públicas, regras de importação e evitar acessos diretos a detalhes internos de outros módulos.
- **Abstrações excessivas:** introduzir portas e adaptadores quando houver uma dependência externa ou necessidade de isolamento, sem criar camadas vazias ou abstrações sem finalidade.
- **Dependências entre módulos:** definir responsabilidades e contratos antes da implementação e evitar ciclos no núcleo.
- **Integração compartilhada Web/Mobile:** manter código comum sem APIs específicas de um ambiente; configurar sessão e dependências de plataforma nas respectivas aplicações.
- **Duplicação de regras:** não permitir que validações no cliente substituam controles transacionais e de autorização do backend; documentar o que é responsabilidade de cada camada.
- **Custos iniciais de arquitetura:** implementar os fluxos de forma incremental e manter a estrutura proporcional às funcionalidades reais.

## Verificação da decisão

- Testes de entidades e casos de uso deverão executar sem Next.js, React Native e Supabase.
- O núcleo não deverá importar infraestrutura ou apresentação.
- Adaptadores deverão implementar contratos do núcleo, sendo substituíveis em testes.
- As versões Web e Mobile compartilham telas, componentes e lógica aplicáveis, com entradas/adaptadores específicos e exceções justificadas. Verificar direção de imports e ausência de frameworks, UI, Query, Zustand e SDKs no core.
- Operações críticas deverão ser validadas no backend com testes de integridade, autorização e concorrência.
- Os módulos definitivos deverão possuir limites claros, sem dependências circulares indevidas.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (arquitetura, módulos, Clean Architecture e entregáveis).
- FIAP. *Princípios e Padrões de Arquitetura em Frontend — Aula 6: Comparativo de Arquiteturas Frontend*, pp. 8–9 e 12 (documentação de ADRs e escolha de arquitetura conforme o contexto).
- ADR-001 a ADR-005.
