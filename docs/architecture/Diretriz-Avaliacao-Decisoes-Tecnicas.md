# Diretriz de trabalho — avaliação e decisão técnica

**Preferência explícita da Maria, registrada em 26/12/2026.** Aplicar em futuras decisões técnicas, especialmente arquitetura, frameworks, bibliotecas e infraestrutura.

## Regra permanente

Não iniciar uma análise com uma tecnologia favorita e buscar argumentos para justificar sua escolha ou descartar alternativas. A recomendação deve ser consequência dos critérios do projeto e de uma comparação equilibrada, não o ponto de partida.

1. **Começar pelos requisitos reais.** Identificar necessidades funcionais e não funcionais, restrições aprovadas, contexto técnico, prazo, custo total de implementação/manutenção e critérios de sucesso. Respeitar decisões anteriores; quando houver conflito, explicitar e revisar a decisão.
2. **Comparar alternativas com profundidade equivalente.** Aplicar os mesmos critérios, nível de investigação e exigência de evidência a todas as opções. Considerar o custo de não adotar uma ferramenta (retrabalho, duplicação, infraestrutura manual), não apenas seu custo inicial de configuração.
3. **Separar fato, hipótese e relato.** Distinguir documentação oficial, caso de produção, issue reproduzível, opinião/relato anedótico e risco hipotético. Não tratar uma experiência negativa isolada como evidência de inadequação geral, nem assumir que uma experiência positiva garante compatibilidade.
4. **Qualificar toda incompatibilidade antes de usar como argumento.** Informar versão, dependência, ambiente/plataforma, recurso afetado, se é obrigatório ou opcional, reprodução/status quando disponíveis, consequência para a stack real e mitigação. Não afirmar impedimento geral se a falha é localizada em versão, recurso opcional ou outro fluxo de build. Quando não houver evidência concreta, dizer isso.
5. **Evitar trabalho preventivo sem necessidade.** Não propor spike separado automaticamente quando integração normal e testes da fundação são suficientes. Se houver risco material ainda não resolvido, explicar a dúvida específica, o que pode ser validado, custo e impacto, antes de sugerir experimentação.
6. **Recomendação objetiva e rastreável.** Explicitar trade-offs, limites das evidências, alternativas viáveis e razão técnica para recomendar. Se usar pontuações, declarar que são julgamentos qualitativos, não benchmarks, e justificar critérios/pesos. Não impor decisão com base em preferências pessoais ou familiaridade quando requisitos apontarem outra escolha.
7. **Registrar e revisar com transparência.** Documentar decisão aprovada em ADR com contexto, alternativas, decisão, justificativa, consequências, critérios de verificação e referências. Se novas evidências ou requisito explícito alterarem a avaliação, corrigir sem defesa da proposta anterior. Não confundir decisão documentada com integração, build ou testes já realizados.

## Caso que motivou a regra

Na avaliação do design system do Hackathon FIAP, a preferência inicial por componentes separados subestimou a duplicação de esforço entre Web/Mobile. Tamagui foi avaliado com maior rigor negativo que React Native Web, e uma issue de um compilador/plugin opcional numa combinação específica de versões foi tratada como risco amplo sem relação comprovada com o build Next.js Web + Expo Mobile. A comparação foi corrigida e Tamagui selecionado no ADR-016, adotando componentes universais e sem compilador opcional inicialmente.

## Resultado esperado

Maria não deve precisar questionar repetidamente uma recomendação para obter uma comparação justa. Antecipar as perguntas críticas: por que esta alternativa? Qual limitação afeta efetivamente o projeto? Qual custo evitamos? O que foi verificado e o que permanece pendente?

## Protocolo obrigatório de decisão técnica (26/12/2026)

Esta seção operacionaliza a diretriz acima. É um controle de qualidade para o assistente, não uma tarefa adicional de conferência da Maria. Aplicar a cada decisão arquitetural ou de ferramenta que tenha impacto material no Hackathon; para perguntas de esclarecimento, manter a mesma disciplina sem repetir uma matriz inteira desnecessariamente.

### Etapa 1 — Fixar o problema antes da recomendação

- Recuperar os requisitos pertinentes do enunciado, os ADRs aceitos e as restrições de prazo e esforço. Identificar o que a ferramenta precisa resolver de fato.
- Definir os critérios comuns antes de avaliar as opções: requisitos indispensáveis, aderência à stack, esforço inicial e recorrente, duplicação evitada, testabilidade, manutenção, risco e impacto real. Distinguir requisitos eliminatórios de fatores de preferência. Não inventar pesos numéricos nem transformar preferência em requisito sem justificativa.

### Etapa 2 — Comparar e verificar de modo simétrico

- Investigar todas as alternativas viáveis pelos mesmos critérios e com exigência de evidência equivalente. Usar fontes primárias atuais quando versões, APIs e suporte forem decisivos; separar suporte oficialmente documentado da compatibilidade efetivamente testada no projeto.
- Para cada afirmação relevante, classificar o estado como documentada/verificada, inferida, estimada, relatada por terceiros ou não determinada. Não denominar uma hipótese como incompatibilidade, nem estimativa como medição.
- Estimar o custo de adotar e o custo de não adotar cada alternativa (configuração, integração, código de adaptação, testes, manutenção), com escopo explícito e intervalos quando pertinente. Se a diferença de esforço não puder ser estimada com segurança, declarar essa incerteza.
- Não criar um spike apenas para preencher uma lacuna de evidência; usar documentação, análise da arquitetura e validação normal da fundação quando suficientes.

### Etapa 3 — Portão para recomendar

Antes de apresentar uma recomendação como concluída, verificar:

- [ ] Os requisitos e decisões anteriores estão refletidos na análise.
- [ ] As mesmas perguntas e o mesmo padrão de evidência foram aplicados às alternativas.
- [ ] Benefícios e custos de todas as opções foram considerados, inclusive o custo de não adotar cada ferramenta.
- [ ] As limitações são específicas da versão, do ambiente e do recurso realmente relevantes; fatos e hipóteses estão separados.
- [ ] A conclusão indica o critério determinante, e por que o benefício da alternativa escolhida supera suas desvantagens.
- [ ] As pendências de compatibilidade e esforço estão explícitas e a confiança da conclusão é proporcional à evidência.

Se algum critério material estiver em aberto, não apresentar uma escolha definitiva. Fazer a investigação documental faltante ou apresentar uma recomendação condicional com a incerteza e o efeito sobre a decisão. Não simular uma certeza para acelerar a discussão. Questões menores que não mudam a conclusão podem ser validadas na implementação normal.

### Etapa 4 — Questionamento não equivale a mudança de requisito

Se a Maria questionar uma recomendação, não interpretar a pergunta como aprovação da alternativa contrária. Explicar a justificativa original; verificar se existe evidência nova, uma restrição nova explícita ou um erro de avaliação. Ao revisar a recomendação, registrar: o que mudou; qual critério foi afetado; por que isso muda (ou não) o balanço; quais incertezas permanecem. Se não houver fundamento para mudar, manter a recomendação com justificativa. Não mudar apenas para concordar nem defender uma escolha apenas por tê-la feito antes.

### Etapa 5 — Encerramento e aprovação

Apresentar uma síntese rastreável, com alternativas, critério determinante, confiança, lacunas e validações previstas. Somente registrar como Aceito no ADR após aprovação explícita da Maria. Em cada nova decisão material, usar este protocolo antes de propor a escolha. Se o próprio assistente detectar descumprimento, interromper a conclusão, explicar o ponto violado e corrigir a avaliação, sem exigir que a Maria identifique novamente o erro.

### Segundo caso de descumprimento: Cypress versus Playwright (ADR-019)

A recomendação inicial favoreceu Playwright por múltiplas sessões simultâneas; após uma pergunta sobre a importância de testes de componentes, mudou para Cypress sem demonstrar que o critério alterava o custo-benefício global. A investigação também revelou que Playwright possui integração de testes de componentes com um modelo de stories e galeria desde a versão 1.62, de modo que ambos atendem ao requisito de mesma ferramenta Web. A decisão foi aprovada no ADR-019 (Cypress para Component Testing e E2E Web). O erro inicial permanece registrado como histórico. A comparação final examinou o custo de configuração do Component Testing em Cypress (incluindo Webpack) versus a galeria e o pipeline da aplicação em Playwright; o uso do Tamagui; diferenças entre teste de concorrência no backend e interação entre sessões de navegador; acessibilidade; e esforço de manutenção. Não é necessário um spike separado a menos que uma dúvida material e irredutível o justifique.
 
## Protocolo obrigatório de controle de mudanças e consistência documental

**Vigente a partir de 26/12/2026. Responsabilidade do assistente.** Não basta registrar um novo ADR. A auditoria encontrou decisões anteriores desatualizadas; este protocolo torna obrigatória a atualização coordenada e sua verificação.

### 1. Antes de propor uma decisão
- Abrir o índice vigente, PDF, diretriz e versões atuais dos ADRs/modelo afetados, não apenas memória ou resumo.
- Mapear requisitos, dependências e documentos impactados: domínio/permissões, esquema, UI/estado, testes, infraestrutura e prazo.
- Classificar alteração como complemento, revisão/sucessão, esclarecimento ou pendência. Não alterar escolha material sem aprovação explícita; não tratar hipótese como fato.

### 2. Após aprovação
- Atualizar no mesmo ciclo todos os registros afetados; corrigir seções vigentes, atualizar referências, matriz de permissões/modelo/testes e índice quando impactados. Preservar alternativas e justificativas históricas, indicar revisão/complemento/data.
- Manter as identidades dos documentos, versionar edições e publicar coordenadamente. No Git futuro, manter documentação no mesmo commit/PR pertinente; evitar versões paralelas.
- Indicar o que foi resolvido e o que depende de decisão ou implementação. Atualizar a diretriz quando um exemplo pendente for concluído.

### 3. Portão obrigatório de fechamento
- [ ] Aprovação e escopo da decisão registrados; protocolo de comparação seguido.
- [ ] ADRs relacionados e requisitos lidos nas versões vigentes, referências/dependências revisadas.
- [ ] Matriz de produto, modelo, contratos, estado, UI e testes harmonizados se afetados; há critérios verificáveis para requisito e risco.
- [ ] Índice e registro de consistência atualizados; toda alteração e status explícitos; não existem ADRs órfãos, duplicados, referências locais inválidas ou decisão aceita descrita como pendente.
- [ ] Revisão semântica do diff e busca por trechos legados concluídas. Verificação automatizada executada e seus testes negativos passaram.
- [ ] Escritas confirmadas nas mesmas identidades/versionadas; se parcial, conflito ou resultado incerto, não anunciar documentação concluída.
- [ ] Não confundir documentação validada com builds, testes do app, migrations, segurança ou compatibilidade comprovados.
 
### 4. Mecanismo de verificação implementado

O índice **Indice-Decisoes-e-Rastreabilidade-Hackathon.md** é o mapa humano. **Registro-Consistencia-Hackathon.json** contém o inventário, dependências, rastreabilidade, regras críticas e hashes do conjunto revisado. **verificar_documentacao_hackathon.py** verifica inventário, seções, estados, referências locais, consistência do índice, requisitos e sentinelas de conteúdo, além de detectar alteração sem nova revisão registrada. Executar no diretório contendo os arquivos:

```sh
python3 verificar_documentacao_hackathon.py --root . --self-test
```

O comando falha com código diferente de zero diante de inconsistências; integra o CI/CD aprovado no ADR-020 como job obrigatório antes da aprovação de mudanças documentais (a implementação do workflow permanece pendente). Os autotestes simulam falhas, sem alterar arquivos reais. Não regenerar o registro/hashes para mascarar falhas: atualizar manualmente após revisar diff, evidências, impactos e status, e executar novamente. A automação detecta regressões mecânicas e de sentinelas conhecidas, não prova coerência semântica completa. A revisão humana/assistida acima permanece obrigatória.

### 5. Encerramento público

Informar ADR, arquivos atualizados, dependências verificadas, resultado do verificador e pendências remanescentes. O usuário não deve repetir a revisão no lugar do assistente. O PDF é a autoridade de requisitos; ADRs aceitos são autoridade das escolhas; modelo/contratos são especificações. O índice é rastreabilidade, não decisão nova.
