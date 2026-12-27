# B03 — Interface e navegação universal

Direção CresceDia B00 (pacote final SHA-256 e7ca19682114620a82916941171ccf85f857446395721f3e3df67b5363e1a901): ativos aprovados, Manrope 400/700 (OFL), cores semânticas iniciais. B03 não implementa autenticação, dados, pontuação ou preferências persistentes. B17/B18 expandirão temas e acessibilidade.

- Entradas Next e Expo finas, usando Link/router oficiais e contrato de rotas compartilhado.
- Apresentação e UI universal em packages/presentation e packages/ui.
- Seleção de área é visual, não autorização. A atividade demo-1 é exemplo sem gravação de dados.
- A rota /foundation preserva o smoke técnico B01. O smoke nativo cobre fluxo B03 e B01.
- Testes CT/RNTL/E2E: recuperação de erro, carregamento/vazio, links, teclado, detalhe por ID, retorno explícito e axe; Android Maestro real. Evidência de screenshots da aplicação executada.
- Gate ainda pendente até CI verde e inspeção das capturas. Validação manual com leitor de tela e aparelho físico fica para B19; não afirmar conformidade integral nesta etapa.
