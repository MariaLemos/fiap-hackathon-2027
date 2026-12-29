# B03 — Interface e navegação universal

**Estado vigente (29/12/2026):** B03 integrado via PR #3 e consolidado com consumidores do backend no PR #4, com regressão local Web/Android validada no mesmo SHA de PR #12 (`48435aa0`, [Foundation 52573191001](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52573191001/attempts/2)). Acessibilidade integral, leitor de tela em dispositivo real, preferências individuais e QA de release permanecem em B17/B19. As observações abaixo preservam a sequência histórica de correções.

Direção CresceDia B00 (pacote final SHA-256 e7ca19682114620a82916941171ccf85f857446395721f3e3df67b5363e1a901): ativos aprovados, Manrope 400/700 (OFL), cores semânticas iniciais. B03 não implementa autenticação, dados, pontuação ou preferências persistentes. B17/B18 expandirão temas e acessibilidade.

- Entradas Next e Expo finas, usando Link/router oficiais e contrato de rotas compartilhado.
- Apresentação e UI universal em packages/presentation e packages/ui.
- Seleção de área é visual, não autorização. A atividade demo-1 é exemplo sem gravação de dados.
- A rota /foundation preserva o smoke técnico B01. O smoke nativo cobre fluxo B03 e B01.
- Testes CT/RNTL/E2E: recuperação de erro, carregamento/vazio, links, teclado, detalhe por ID, retorno explícito e axe; Android Maestro real. Evidência de screenshots da aplicação executada.
- Estado inicial (histórico): gate então pendente até CI verde e inspeção das capturas. Validação manual com leitor de tela e aparelho físico fica para B19; não afirmar conformidade integral nesta etapa.

## Diagnóstico inicial — dcb64c12

Foundation 52182984386 confirmou instalação, lock, boundaries, lint, Expo, RNTL e pgTAP; TS2322 rejeitou família literal. Android 52182984401 gerou e executou APK; logo/título na árvore, mas screenshot 320×640 mostrou título sem texto aparente e bounding box 492px, link fora da árvore. Tamagui v3 usa lineHeight numérico como razão; 36 e 24 geraram altura excessiva. Corrigido com família Manrope configurada como token de fonte e proporções 36/28 e 24/16. Mantidos fluxo/seletores, com scroll explícito para tela compacta e asserção de visibilidade antes do toque. E2E exige medidas reais de título, fontes carregadas e viewport 320×640. Evidências finais ainda pendentes.

## Revisão — 63fd72e

Android 52184741038 finalizou Maestro 1/1, 0 falhas, 15,02 s. Capturas reais 320×640 (artefato 18005523544) revisadas: logo, título e cards legíveis, segundo card após scroll e Meu dia com ação primária legível. Foundation 52184741043 validou fonte e line-height na tipagem, mas TS2322 restante apontou focusStyle, uma API v2 removida no Tamagui v3. Substituída junto a pressStyle pelos modificadores condicionais tipados (focus-visible e press), sem relaxar verificação nem remover feedback. E2E exige ainda peso 700 efetivo no título e ambas as fontes. Aguardando novo SHA e CI completo.

## Validação — 825175a

Foundation [52187732432](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52187732432) 5/5 jobs; typecheck 4/4, builds 2/2, Jest 30/30, RNTL 3/3, CT 2/2, E2E 3/3 (inclui axe nas áreas e teclado real; fonte Manrope com peso 700 no título), pgTAP 4/4, gate documental 18/18 negativos. Artefato Web 18006334514 capturas 320×826 e 1280×720 (viewports de teste 320×640 e 1280×900); inspeção legível. Android [52187732425](https://github.com/MariaLemos/fiap-hackathon-2027/actions/runs/52187732425) APK real, Maestro 1/1, JUnit 20,505s e artefato 18008230602; fluxo funcional e legível.

Inspeção visual final identificou hierarquia de peso mais leve no Android que no Web. A documentação oficial [Fonts — Tamagui](https://tamagui.dev/docs/core/fonts) confirma que Android depende do mapa de nomes por peso, mesmo que fontWeight esteja presente. Os arquivos B00 são distintos (Manrope-Regular e Manrope-Bold). Corrigida integração Android para nomes de arquivo sem extensão, conforme [Expo SDK 58 — Font](https://docs.expo.dev/versions/v58.0.0/sdk/font/), e mapa face 400/700 correspondente. Gate APK verifica bytes das duas fontes empacotadas iguais aos arquivos aprovados. Sem mudar composição, iOS/Web, backend ou lock. Revalidação integral no próximo SHA.

## Auditoria de revisão — nomes de fonte iOS

Após revisar a observação do Copilot, a conferência independente do fonte pinado [Tamagui 3.3.3, getSplitStyles.tsx](https://github.com/tamagui/tamagui/blob/385dcd1463f91c66545c81d13f567305eb8a83ba/code/core/web/src/helpers/getSplitStyles.tsx#L1673-L1732) mostrou que o override de face é aplicado em native, não somente em Android, apesar da documentação genérica. [Expo SDK 58 Font](https://docs.expo.dev/versions/v58.0.0/sdk/font/) registra em iOS os nomes internos do arquivo. Os arquivos aprovados têm PostScript Manrope-Regular e Manrope-Bold, diferente dos stems Android Manrope_400Regular e Manrope_700Bold. Corrigida seleção por plataforma e incluídos testes determinísticos dos nomes dos dois pesos no Android e iOS, e família CSS Web sem face override. Sem mudança de arte, layout, lock, APK gate ou fluxos. Não executamos iOS; verificação específica é de contrato e metadados, não de execução/prova física. Escopo de validação real aprovado permanece Web/Android.
