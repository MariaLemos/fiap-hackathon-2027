# Incidentes de CI e controles de recorrência

Atualização: 02/01/2027, 00h04 (Rio). Registro técnico, separado do board de status.

## Classificação baseada em evidência

| Incidente | Classe | Evidência | Tratamento | Situação |
| --- | --- | --- | --- | --- |
| PR38, a63bd1f, run 53198793646, B06 | Transporte Android, antes de interação | Artefato 18426551159: `adb-device-offline`, `android-transport-unavailable`, launch falhou em 122ms | Diagnóstico; retry estreito apenas pré-interação preparado | Controle estrutural necessário |
| Main cdbe0be, run 53225373329 tentativa 1, B10 | Transporte Android durante execução | Artefato 18437810245: `android-transport-unavailable`, seq67 RUNNING sem asserção | Reexecução integral 7/7, publicação posterior comprovada | Terceira recorrência exige revisão estrutural |
| PR39 4d75b9f, run 53228994561 tentativa 1, B10 | Transporte Android durante execução | Artefato 18439027193: `android-transport-unavailable`, seq100 RUNNING | Reexecução integral 7/7, Cron integrado | Terceira falha semelhante confirmada |
| PR40 7f5ed20, run 53233138582 | Contrato de teste | Preflight rejeitou IDs dinâmicos válidos de logo e avatar | Declaração explícita no produto; preservar scanner protegido | Candidato preparado |
| PR40 428b16c, run 53233429488, B05 Web | Produto: layout responsivo | E2E mediu sobreposição vertical de 36px em configurações compactas | Altura intrínseca das colunas mobile + testes de geometria 320/360/1280 | Geometria e E2E aprovados no HEAD 5851a84 |
| PR40 428b16c, mesmo run, foundation Android | Teste: IME/Back | Artefato 18440595362: diálogo fechado após `hideKeyboard`, não alcança botão submit | Remover Back implícito; preservar validação/Back intencional | Android 9/9 no HEAD 5851a84 |
| PR40 5851a84, run 53235554089, B10 CT | Teste: acionabilidade durante scroll | 56/57 CT, clique considerado animando; mesmo retorno real via pointer no E2E 23/23 | Jornada CT de teclado (scroll determinístico/foco/Enter) sem `force`; E2E conserva pointer | Candidato, CI real pendente |
| Main 6cc08ac, run 53236364156, B07 | Teste: fixture de dia, hipótese forte de rollover | Artefato 18441497193: atividade B ausente após troca de criança às 00h00:29 Rio, sem categoria de transporte; fixture once ancorada no dia anterior | Teste com dados nos dois dias relevantes, usando semântica atual; auditar fixtures de data | Em preparação, não conclusivo até nova CI |

## Controles aprovados

1. Ao terceiro evento semelhante comprovado, analisar estrutura. Agrupar por classe e distinguir transporte, fixture, acionabilidade, código e acesso; não contar rechecagens como incidências. Registrar evidências, causa ou hipótese, mudança estrutural e prova de aceite. Sem reexecuções cegas.
2. Android: dois grupos independentes, com estado temporário isolado, build local por grupo e sem artefatos APK públicos. Primeiro obter equivalência da cobertura, medir tempo real/custo e preservar gate integral; depois revalidar seletivamente somente com prova de linhagem de código, artefatos e últimas tentativas. Testar rejeição de evidência obsoleta/forjada/faltante. Persistência da falha exige outra estratégia, sem suprimir teste funcional.
3. Fixtures de calendário: identificar semântica relativa ao relógio da família, testar transição de dia e semana e garantir dados compatíveis com o cenário durante toda a execução. Não alterar relógio ou comportamento do produto para satisfazer um teste.
4. UI antes do PR: 320/360/1280 reais; duas colunas PC e uma celular nas telas acordadas, dimensões, alinhamento, espaçamento, sem interseções indevidas, scroll e controles por teclado/toque; validar erro, foco e teclado virtual. Usar evidência visual, não só ausência de overflow. Não mostrar trabalho não validado.
5. Prontidão operacional: provar acionamento, aprovação, execução e verificação sem o PC. Aprovação específica de cada migration; não ampliar escopo ou usar token extra desnecessário.

Os itens permanecem abertos até prova real. O board tem apenas estado atual e não substitui este registro.
