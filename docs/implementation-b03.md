# B03 — Interface e navegação universal

Direção CresceDia B00 (pacote final SHA-256 e7ca19682114620a82916941171ccf85f857446395721f3e3df67b5363e1a901): ativos aprovados, Manrope 400/700 (OFL), cores semânticas iniciais. B03 não implementa autenticação, dados, pontuação ou preferências persistentes. B17/B18 expandirão temas e acessibilidade.

- Entradas Next e Expo finas, usando Link/router oficiais e contrato de rotas compartilhado.
- Apresentação e UI universal em packages/presentation e packages/ui.
- Seleção de área é visual, não autorização. A atividade demo-1 é exemplo sem gravação de dados.
- A rota /foundation preserva o smoke técnico B01. O smoke nativo cobre fluxo B03 e B01.
- Testes CT/RNTL/E2E: recuperação de erro, carregamento/vazio, links, teclado, detalhe por ID, retorno explícito e axe; Android Maestro real. Evidência de screenshots da aplicação executada.
- Gate ainda pendente até CI verde e inspeção das capturas. Validação manual com leitor de tela e aparelho físico fica para B19; não afirmar conformidade integral nesta etapa.

## Diagnóstico inicial — dcb64c12

Foundation 52182984386 confirmou instalação, lock, boundaries, lint, Expo, RNTL e pgTAP; TS2322 rejeitou família literal. Android 52182984401 gerou e executou APK; logo/título na árvore, mas screenshot 320×640 mostrou título sem texto aparente e bounding box 492px, link fora da árvore. Tamagui v3 usa lineHeight numérico como razão; 36 e 24 geraram altura excessiva. Corrigido com família Manrope configurada como token de fonte e proporções 36/28 e 24/16. Mantidos fluxo/seletores, com scroll explícito para tela compacta e asserção de visibilidade antes do toque. E2E exige medidas reais de título, fontes carregadas e viewport 320×640. Evidências finais ainda pendentes.

## Revisão — 63fd72e

Android 52184741038 finalizou Maestro 1/1, 0 falhas, 15,02 s. Capturas reais 320×640 (artefato 18005523544) revisadas: logo, título e cards legíveis, segundo card após scroll e Meu dia com ação primária legível. Foundation 52184741043 validou fonte e line-height na tipagem, mas TS2322 restante apontou focusStyle, uma API v2 removida no Tamagui v3. Substituída junto a pressStyle pelos modificadores condicionais tipados (focus-visible e press), sem relaxar verificação nem remover feedback. E2E exige ainda peso 700 efetivo no título e ambas as fontes. Aguardando novo SHA e CI completo.
