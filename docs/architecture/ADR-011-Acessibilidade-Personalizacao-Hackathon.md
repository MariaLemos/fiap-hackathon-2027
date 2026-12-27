# ADR-011 — Acessibilidade e personalização visual

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** tratar acessibilidade como fundamento da interface e separar preferências funcionais de personalização estética, com configurações individuais por perfil.
- **Decisões relacionadas:** ADR-002 (Web), ADR-003 (Mobile), ADR-006 (arquitetura), ADR-007 (permissões).

## Revisão de coerência — 26/12/2026

ADR-016 substituiu explicitamente implementação visual separada por Tamagui universal. O texto vigente explicita modo simples (uma coisa por tela), conforme PDF; preferências funcionais e estéticas independentes permanecem.

## Contexto

O enunciado exige personalização de tamanho de fonte em até quatro níveis, respeito à escala do sistema, contraste padrão/alto, tema claro/escuro, fonte de leitura facilitada com opção para dislexia, modos de interface padrão/simples e redução de estímulos mediante controle de movimento e sons.

A aplicação deverá atender crianças, adolescentes e responsáveis, com necessidades e preferências diferentes. Foi também aprovada a adição de paletas e temas estéticos lúdicos, incluindo exemplos como dinossauros e princesas/castelos, para tornar a experiência infantil mais agradável e permitir escolha pessoal.

A versão Web e a versão Mobile deverão manter coerência visual e cognitiva. Os temas não deverão comprometer os requisitos de acessibilidade ou criar implementações independentes da aplicação.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Configuração global para toda a família | Menos configurações e implementação inicial simples. | Não contempla necessidades individuais de acessibilidade ou preferências estéticas distintas entre filhos. |
| Um único tema que combina estética, contraste e preferências | Modelo de configuração aparentemente simples. | Cria combinações rígidas; trocar a estética poderia desativar ajustes funcionais. |
| Preferências individuais, com acessibilidade independente da estética | Permite personalização por perfil, composição com diferentes temas e manutenção de critérios funcionais. | Exige composição consistente de tokens e testes das combinações. **Escolhida.** |

## Decisão

### Preferências de acessibilidade

Cada perfil terá preferências persistidas e aplicadas nas duas plataformas:

| Preferência | Valores ou comportamento |
| --- | --- |
| Escala de texto | Quatro níveis de tamanho, respeitando a escala definida pelo sistema e as capacidades de cada plataforma. |
| Tema de luminosidade | Claro ou escuro. |
| Contraste | Padrão ou alto, compatível com ambos os temas de luminosidade. |
| Tipografia | Padrão e alternativas de leitura facilitada, incluindo opção para dislexia. |
| Complexidade da interface | Padrão ou simplificada. Padrão destaca uma atividade na linha do tempo; modo simples apresenta uma atividade ou ação principal por tela, com navegação essencial e menos distrações. |
| Movimento | Padrão ou reduzido, respeitando as preferências nativas do sistema quando aplicáveis. |
| Sons | Ativados ou desativados independentemente da configuração de movimento. |

Os quatro níveis exatos de escala de texto, fontes e detalhes de layout serão selecionados e validados na implementação. O conjunto deverá preservar legibilidade, navegação, áreas de interação e feedback das ações.

Responsáveis poderão configurar cada filho individualmente e manter suas próprias preferências. Crianças utilizarão as preferências funcionais estabelecidas pelos responsáveis; controles essenciais de execução, como modo foco, permanecem disponíveis conforme os requisitos.

O modo foco deverá reduzir distrações e suspender notificações internas da aplicação durante a atividade. Não se pressupõe controle das notificações de outros aplicativos ou do sistema operacional.

### Preferências estéticas

A identidade visual será configurável independentemente das preferências de acessibilidade.

- Disponibilizar paletas de cores simples e uma seleção inicial de quatro a seis temas visuais predefinidos.
- Temas lúdicos poderão incluir dinossauros, princesas/castelos, exploração espacial, mundo marinho, floresta e opções minimalistas.
- A seleção final de temas, paletas, ilustrações e demais elementos está aberta até a definição do design system; os temas acima são exemplos, não artes ou conteúdos já aprovados.
- Crianças poderão escolher seu tema estético e responsáveis poderão configurar os temas dos filhos e o próprio.
- Não haverá edição arbitrária de temas no escopo inicial.
- Trocar o tema estético não poderá alterar permissões, regras de negócio, dados, níveis de acessibilidade ou navegação necessária para concluir atividades.

### Design system e composição de temas

Teremos uma única experiência funcional com UI universal Tamagui (ADR-016), componentes, telas aplicáveis e design tokens compartilhados. Somente integrações e comportamentos inevitavelmente específicos têm implementação própria; não duplicar telas por tema ou plataforma.

Os temas poderão definir paletas, elementos decorativos, ícones, aparência de conquistas e personalidade visual. Tokens funcionais e de acessibilidade terão prioridade sobre tokens decorativos.

A composição deverá considerar o tema estético, tema de luminosidade, contraste, tipografia, escala e movimento, preservando estados semânticos (sucesso, aviso, erro, foco e outros). Decorações não poderão ser a única forma de transmitir informação, e poderão ser reduzidas no modo simples ou de baixo estímulo.

### Persistência e entidades

| Entidade | Responsabilidade |
| --- | --- |
| `AccessibilityPreferences` | Configurações funcionais de acessibilidade de um perfil. |
| `AppearancePreferences` | Configurações estéticas, paleta ou tema selecionado de um perfil. |

As preferências serão persistidas no Supabase, associadas ao perfil correto e disponíveis entre Web e Mobile. Alterações deverão respeitar as permissões do responsável e da criança, conforme o tipo de configuração. O modelo relacional define a representação física proposta; ADR-015 define responsabilidades de cache e escopo do perfil. Valores padrão exatos e detalhes de carregamento serão implementados e validados.

## Justificativa

1. Acessibilidade é requisito obrigatório e não deve depender da aparência escolhida.
2. Preferências individuais contemplam necessidades distintas entre crianças e responsáveis, sem exigir versões separadas do produto.
3. Temas decorativos oferecem escolha e identificação pessoal, sem aumentar a complexidade das regras de negócio.
4. Um design system com tokens permite manter consistência visual e modificar aparências sem duplicar telas.
5. Permitir escolha estética à criança favorece autonomia sem alterar os controles de acessibilidade definidos pelo responsável.
6. Temas predefinidos limitam o esforço de design, implementação e validação no prazo do Hackathon.

## Consequências

### Positivas

- Personalização individual adequada a públicos de diferentes idades.
- Preferências compartilhadas entre plataformas.
- Estética lúdica opcional e independente de acessibilidade.
- Coerência visual apoiada por design tokens.
- Possibilidade de adicionar temas sem duplicar casos de uso ou telas.

### Negativas e mitigação

- **Combinações de temas e acessibilidade:** definir tokens semânticos e validar contraste, legibilidade e estados de interação nos temas claro/escuro e alto contraste.
- **Escala de texto:** testar ampliação sem truncamento indevido, sobreposição ou perda de operações necessárias.
- **Consistência entre plataformas:** compartilhar fundamentos, componentes e telas; adaptações específicas somente para necessidades reais da plataforma.
- **Sobrecarga visual:** manter elementos decorativos opcionais e respeitar modo simples, redução de movimento e desativação de sons.
- **Configuração de temas adicionais:** limitar o número de temas iniciais e priorizar requisitos obrigatórios antes de investir em variações decorativas.
- **Segurança e persistência:** assegurar que uma criança não modifique preferências funcionais protegidas ou configurações de outros perfis.
- **Validação real:** testar com navegação por teclado, leitores de tela e recursos nativos, além de verificações visuais. Não presumir acessibilidade apenas pela existência de configurações.

## Verificação da decisão

- Todos os controles de acessibilidade previstos no enunciado deverão produzir alterações reais na experiência.
- Preferências deverão persistir ao voltar à aplicação e ser aplicadas ao perfil correspondente nas duas plataformas.
- A escala do sistema deverá ser respeitada conjuntamente com o tamanho de fonte selecionado.
- O alto contraste deverá funcionar em temas claro e escuro e permanecer ativo ao trocar tema estético.
- Modo simples apresenta uma atividade/ação principal por tela sem perder ações essenciais. Distinguir da linha do tempo padrão (destaque) e do modo foco (execução atual, temporizador e ajuda sem alertas internos). Modo simples, movimento e sons operam independentemente.
- Uma criança deverá poder selecionar seu tema visual, sem alterar indevidamente preferências funcionais ou dados de outros usuários.
- Os temas deverão compartilhar funcionalidades e navegação; elementos decorativos não poderão impedir operações nem prejudicar legibilidade.
- Durante modo foco, notificações internas não deverão interromper a atividade.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 3–6 (personalização, acessibilidade, modo foco e coerência Web/Mobile).
- ADR-002, ADR-003, ADR-006 e ADR-007.
