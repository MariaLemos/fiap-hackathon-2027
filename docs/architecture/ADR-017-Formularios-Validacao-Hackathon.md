# ADR-017 - Formulários e validação

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** utilizar React Hook Form para estado e ciclo de vida dos formulários e Zod para validação de entrada e inferência de tipos, com integração pelos resolvers e componentes universais do design system.
- **Decisões relacionadas:** ADR-001 (backend), ADR-006 (arquitetura interna), ADR-007 (identidade), ADR-008 (tarefas), ADR-010 (agenda escolar), ADR-011 (acessibilidade), ADR-015 (estado), ADR-016 (UI universal).

## Contexto

O produto contém formulários de autenticação, gestão familiar, tarefas com recorrência e etapas, grupos de tarefas, recompensas, grade escolar, eventos e preferências. Alguns incluem campos condicionais, listas dinâmicas e transformações de valores de entrada. Web (Next.js App Router) e Mobile (React Native/Expo) utilizarão componentes universais baseados em Tamagui e compartilharão lógica TypeScript.

Precisamos reduzir duplicação de validações, manter feedback acessível, preservar a independência de domínio e aproveitar a arquitetura de estado aprovada. Validação de entrada no cliente não substitui regras de negócio, RLS, transações e constraints do backend.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações |
|---|---|---|
| React nativo (useState/useReducer e validação manual ou esquema separado) | Menor dependência, apropriado para formulários isolados simples. | Exige implementar estado de campos, erros, touched/dirty, submissão, listas dinâmicas e comportamento de validação repetidamente. |
| Formik + Yup | Formulários com estado, validação por esquema, campos dinâmicos e suporte a ReactDOM/RN. Alternativa válida. | Modelo de gerenciamento e integração diferente; não apresenta vantagem determinante no contexto identificado, considerando controle granular de formulários e integração TypeScript com schemas de Zod. |
| React Hook Form + Zod | Controle de estado, campos dinâmicos e condicionais, integração com inputs controlados, validação declarativa e inferência de tipos. Compartilhável nas duas plataformas. **Escolhida.** | Dependências adicionais e adaptação de campos universais, atenção a tipos de entrada/saída e compatibilidade das versões do resolver. |

As alternativas são tecnicamente válidas. A recomendação considera complexidade concreta de formulários e reutilização, não uma alegação de superioridade universal ou benchmark não executado.

## Decisão

- Usar React Hook Form para estado **local ao formulário**, campos, erros, touched/dirty, reset, validação, listas dinâmicas e submissão.
- Utilizar Zod para schemas de entrada reutilizáveis em TypeScript e inferência de tipos, com @hookform/resolvers quando apropriado. Tratar explicitamente tipos de entrada e saída de esquemas que realizem coerção/transformação (por exemplo, quantidade de pontos digitada como texto e validada como inteiro).
- Conectar os campos Tamagui usando Controller/useController quando forem controlados/necessitarem adaptação, com contratos de campo universal. Compartilhar componentes, validações e comportamento entre Web e Mobile. Diferenças inevitáveis, como seletores nativos, são encapsuladas por adaptadores de UI.
- Validar campos condicionais conforme a regra vigente: por exemplo, recorrência semanal requer dias da semana; horário e período de rotina são mutuamente exclusivos; etapas dinâmicas têm ordem e dados válidos.
- Não replicar estados de formulários no Zustand ou no TanStack Query. TanStack Query carrega dados iniciais/remotos e executa mutações; React Hook Form mantém a edição local. Cuidar de reset ao mudar o registro/perfil, evitando sobrescrever edição em andamento por refetch.
- Submissão invoca casos de uso através dos hooks de apresentação/adaptadores; tratar erros estáveis de negócio/backend e estados de envio. Não apresentar sucesso antes de operação autoritativa concluir.
- Feedback acessível: rótulos, instruções, mensagens associadas aos campos, indicação de campos obrigatórios, foco/feedback de erro quando possível em cada plataforma; não usar somente cor para indicar invalidez.
- Não duplicar invariantes no schema de entrada como única proteção. O backend valida autorização, integridade, concorrência e regras críticas; os casos de uso e o domínio permanecem independentes de React Hook Form. Schemas de apresentação/entrada podem ficar em pacote compartilhado apropriado sem introduzir SDK ou bibliotecas de UI no core. Regras de domínio continuam testáveis isoladamente.
- Fixar versões compatíveis de React Hook Form, Zod e resolvers na fundação, respeitando TypeScript strict. Validar typecheck especialmente para transformações; não introduzir casts para ocultar incompatibilidades.

### Fluxo de responsabilidade

Tamagui (campos/componentes) → React Hook Form (estado de formulário) → Zod (validação/parse de entrada) → caso de uso → adaptador/RPC Supabase (validação autoritativa) → resultado e atualização de cache.

## Justificativa

1. Formulários com estruturas dinâmicas e condicionais justificam uma biblioteca, evitando infraestrutura de formulário manual.
2. A integração com inputs controlados favorece o compartilhamento de componentes Tamagui nas duas plataformas.
3. Zod aproxima definição do esquema e tipos TypeScript, reduzindo duplicação e inconsistências.
4. Estado local do formulário preserva limites do ADR-015 e evita centralização indevida em stores globais.
5. O backend permanece autoridade sobre negócio e segurança.

## Consequências

**Positivas:** menor repetição de código de formulários; feedback uniforme; schemas reutilizáveis; integração com UI universal; separação de responsabilidades.

**Negativas e mitigações:** dependências e controle de versão (lockfile/typecheck); adaptação de inputs e diferenças de semântica de submissão Web/Mobile (componentes universais e fluxo explícito); risco de validações divergentes (contratos e testes); risco de sobrescrever edição por dados remotos (política de inicialização/reset e feedback).

## Verificação da decisão

- Formulário de tarefa com recorrência semanal, horário/período e etapas dinâmicas funciona nas duas interfaces reutilizando componentes e lógica.
- Schemas rejeitam entradas inválidas e campos condicionais inconsistentes; coerções preservam tipagem e valores esperados.
- Feedback identifica o campo e a causa do erro de forma acessível.
- Troca de entidade/identidade não deixa dados de formulário anterior; refetch não apaga edição não submetida sem tratamento explícito.
- Erros de RPC/servidor e falhas de rede não deixam operação aparentemente concluída; mutações atualizam cache somente conforme estratégia do ADR-015.
- Validação de cliente pode ser contornada sem comprometer segurança: backend rejeita operação inválida/não autorizada.
- Typecheck e testes de schemas, integração de campos e formulários passam nas duas plataformas.

Não foram instaladas dependências, implementados formulários ou executados testes neste ADR. Versões e organização física exata serão definidas na implementação.

## Referências

- FIAP. POSTECH — FRNT — Hackathon — Fase 5.
- FIAP. Princípios e Padrões de Arquitetura em Frontend — Aulas 3 (componentização) e 4 (gerenciamento de estado).
- [React Hook Form — Controller](https://react-hook-form.com/docs/usecontroller/controller)
- [React Hook Form — Resolvers](https://github.com/react-hook-form/resolvers)
- [Zod — Introdução](https://zod.dev/)
- [Formik — React Native](https://formik.org/docs/guides/react-native)
