# CresceDia — design system: estados das atividades

Decisão de 30/12/2026 (Maria): paleta B, superfícies estruturais brancas e lilás; amarelo exclusivamente para atraso no contexto de estados. Os ícones de atividades em Hoje em família são lilás; botão secundário branco com contorno roxo. A cor nunca substitui o rótulo.

| Estado | Fundo | Texto | Tratamento |
| --- | --- | --- | --- |
| Pendente | #FFFFFF | #5040B0 | Contorno roxo #5040B0 |
| Em andamento | #E4DCFA | #5040B0 | Lilás preenchido |
| Aguardando confirmação | #E8F0FC | #284D8A | Azul claro |
| Concluída | #E8F6F0 | #20604D | Verde menta |
| Atrasada | #FFF3D8 | #72500D | Amarelo, apenas atraso |
| Nova tentativa | #FCE7E8 | #A5324D | Rosé |
| Cancelada | #666A75 | #FFFFFF | Cinza preenchido |

Atraso é indicação adicional, não um novo estado persistido: quando a lógica existente identifica ocorrência atrasada, o amarelo prevalece e o texto preserva o estado original seguido de "Atrasada". Não inferir prazo sem dados. Componentes e novas telas devem reutilizar taskStatusColors e RoutineStatus do pacote UI. A paleta de decoração da marca é independente dos estados. Evite cores como único sinal e preserve os contrastes WCAG AA.

Painel familiar: visão consolidada padrão; filtro por criança preserva a semana, faixa horizontal inicia no dia atual. Colunas desktop 40%/60%, celulares empilhadas.

## Ações, componentes e responsabilidades

Decisão de Maria: existem quatro variantes de ação. A aparência não muda a semântica de navegação ou submissão.

| Variante | Aparência | Uso |
| --- | --- | --- |
| primary | roxo #5040B0, texto branco #FFFFFF | ação principal do contexto |
| secondary | branco #FFFFFF, contorno e texto roxo #5040B0 | ação complementar |
| icon | apenas o ícone (roxo sobre fundo claro; branco sobre roxo), fundo e contorno padrão transparentes | setas, configurações e comandos compactos, sempre com nome acessível |
| link | transparente, texto roxo sublinhado | ação de menor ênfase; destinos continuam links reais |

Alvo mínimo de 48 px/dp, texto livre para quebrar em múltiplas linhas, estado desabilitado, foco visível e ativação de teclado sem duplicar a ação. A densidade compacta não cria uma quinta variante. Os seletores (família, criança, avatar, filtros) são controles de seleção: preservam o estado/semântica selecionado: opções compactas da família/avatar mantêm lilás/roxo quando não selecionadas; opções contornadas do B06 (categorias, crianças, dias, filtros) mantêm branco/contorno roxo quando não selecionadas. Ambas ficam roxo/branco quando selecionadas e preservam o alvo de toque e foco. São apresentações do controle `SegmentOption`, não variantes do botão; `Button` genérico não recebe `selected`.

A tipografia usa Manrope. `Heading` representa títulos semanticamente, `BodyText` corpo, `Card` superfície estrutural, `FormField` campo controlado com rótulo, ajuda e erro. Cada componente nomeado de produção tem seu próprio arquivo; módulos de tokens, hooks e dados auxiliares não precisam virar componentes. Exports públicos existentes permanecem temporariamente para migração compatível. Lógica de formulário, autorização, roteador, consultas e mutações permanece fora dos primitivos visuais.

### Mapa de migração e verificação

- `BrandButton` e `AccessAction` sem `selected`: primary/secondary segundo uso original. `AccessAction` com `selected` delega a `SegmentOption` contornada, preservando rótulo composto, estado e referência de foco.
- `RoutineAction`: primary mantém roxo, outline/soft passam a secondary branco/roxo, plain com texto a link, display vazio e ícone a icon (inclusive banner com contraste invertido); segment é `SegmentOption`.
- Ações de navegar continuam com os adapters Next/Expo. CTA home tem aparência primary, links de seção secondary, navegação textual link. Os atalhos agenda/recompensas são cards de navegação, não variantes extras de Button. A integração dos adapters precisa respeitar o fix de estilo `Slot/asChild` no Expo e ocorrer depois das PRs de preview.
- Não mudar cores dos estados, ícones, tempos, rotas, rótulos, autorização, dados privados, callbacks, foco ou estados de seleção ao extrair responsabilidades.
- Critérios antes de publicar: typecheck; CT/RNTL de Button/seleção; E2E Web e Maestro Android de login, pareamento, gestão, família, semana, foco/cronômetro; capturas em 320/390/768/1280, fontScale ampliado, foco/teclado e contraste; revisar visual de secondary/link/icon/selecionado. Comparar com baseline PR21. A validação da implementação ainda está pendente.

### Validação local da implementação candidata

Node 22.24.0 e pnpm 10.34.10, lockfile congelado. Typecheck 6/6, lint e limites de arquitetura aprovados; 56 testes nativos em 12 suites aprovados. Fixture Web sintética executada em Chromium 158, 320/390/1280 px: quatro variantes, botão HTML desabilitado, dimensões mínimas, seleção contornada, foco e Enter sem duplicação, cabeçalho e live region verificadas. Sem overflow ou warning de hidratação/prop acessível nessa fixture. Estrelas compactas 74 px e desktop 164 px confirmadas, sem alteração da ilustração aprovada.

Durante a validação observamos problemas já presentes nas primitivas equivalentes: ação desabilitada não descobrível nativamente e host Web sem disabled efetivo; atributos RN não reconhecidos no DOM; cálculos subpixel e escolha compacta/desktop divergentes na hidratação. As correções são restritas à semântica, precisão e snapshot inicial responsivo; os desenhos, cores e lógica de produto permanecem. Cypress integrado, Maestro e CI de cada PR ainda dependem de execução própria antes de merge.
