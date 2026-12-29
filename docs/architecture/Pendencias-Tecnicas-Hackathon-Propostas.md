# Detalhamento técnico das pendências — Hackathon FIAP

**26/12/2026 · Status: propostas para revisão, não substituem as ADRs aceitas; §2 aprovado por Maria em 29/12/2026 às 12h00 BRT (TIMER-01), ainda sem implementação validada.** Base: 19 ADRs, índice e modelo de 34 tabelas regularizados na mesma data. Não são migrations, código implementado ou testes executados. As escolhas abaixo tornam explícitas lacunas identificadas na auditoria; os valores iniciais são parâmetros ajustáveis, não requisitos do PDF.

## 1. Idempotência de sugestões escolares (ADR-007/008/010/013)

**Invariante:** responsáveis criam a tarefa sugerida diretamente; criança pode solicitar. Ambos os caminhos compartilham uma única tarefa/atribuição lógica para (família, evento, criança, chave da sugestão), sem restringir tarefas manuais. Nenhuma ação gera pontos.

| Alternativa | Benefício | Limitação |
|---|---|---|
| Registro específico de materialização | Relação explícita, trilha simples para múltiplas origens | Nova tabela, políticas, manutenção |
| Chave persistida na atribuição existente | Mantém o modelo compacto e permite constraint concorrente | Redundância do evento exige consistência intertabelas |
| Busca apenas no serviço | Menos schema | Corrida entre transações, chave implícita e pouco verificável |

**Proposta:** em task_assignments, acrescentar school_event_id e suggestion_key, ambos nulos ou ambos preenchidos. Índice UNIQUE (school_event_id, child_profile_id, suggestion_key) WHERE suggestion_key IS NOT NULL, inclusive atribuições arquivadas (evita recriação acidental). O evento deve corresponder à task vinculada e à família/participante; garantir em constraint composta ou validação transacional privilegiada sem permitir mutações diretas inseguras. Não inserir outra tabela sem necessidade. Chaves determinísticas por intenção, por exemplo study_before_exam, review_before_exam, prepare_assignment; não usar título, data editável, idioma, posição na lista como chave. Regra de sugestões pura, sem IA nem integração externa. A UI mostra a ação e data sugerida editáveis.

Contrato conceitual (nomes finais na migration):
- create_school_suggested_task(event, child, key, editable_fields, operation_key): apenas responsável autorizado; trava evento, valida chave, checa unicidade, cria definição, atribuição e ocorrências aplicáveis em transação. Se já materializada retorna a mesma entidade, inclusive se ação anterior veio de um pedido; payload incompatível não atualiza silenciosamente.
- request_school_task(event, key): criança somente participante/autora conforme escopo; deriva criança da identidade. Se a tarefa já existir, informa resultado; se pedido ativo existe, retorna o pedido. Não cria tarefas.
- accept_school_task_request(request_id, editable_fields): responsável; reaproveita a mesma rotina transacional. Se havia pedido pendente quando o adulto cria diretamente, aceita esse pedido registrando ator e tarefa vinculada; não fabrica solicitação infantil. Pedidos recusados preservam sua história, não são retroativamente reescritos.
- Política sugerida após recusa: criança pode solicitar novamente de forma explícita, sem ressuscitar o registro; responsável pode adicionar diretamente. Repetição técnica de requisição não é nova solicitação.
- Arquivamento: retornar indicação de sugestão já criada e arquivada; não reviver tarefa silenciosamente. Ações intencionais: restaurar a mesma atribuição após validação de vigência (se disponível) ou criar tarefa manual separada.
- Edição/cancelamento de evento: sugestões ainda não materializadas são recalculadas, pedidos pendentes são sinalizados para reavaliação/cancelados se origem inválida, tarefas já aceitas não são apagadas nem reagendadas sem ação explícita. Histórico permanece intacto.

**Aceite da implementação:** dois responsáveis concorrentes; criação direta e aprovação concorrentes; repetição/redeposicionamento; evento editado; pedido recusado; arquivamento; tarefa manual com mesmo título; rollback sem registros órfãos; tentativa de família alheia não revela existência. UQ é defesa mesmo se um novo caminho esquecer a trava. Definir ordem de locks e testar em sessões separadas.

## 2. Temporizador e modo foco (ADR-008/011/012/015) — aprovado em 29/12/2026

| Alternativa | Benefício | Limitação |
|---|---|---|
| Estado volátil da tela | Simples | Perde tempo em recarga/segundo plano |
| Persistência local por identidade e ocorrência | Funciona em recarga, baixo custo e sem acoplamento remoto | Não sincroniza dispositivos |
| Temporizador persistido no banco | Sincroniza entre dispositivos | Conflitos, tráfego e estado de domínio desnecessário |

**Decisão aprovada (TIMER-01):** estado local de apresentação, persistência mínima por (identidade ativa, ocorrência, etapa opcional), usando adaptadores de storage de plataforma. Não guardar em cache de dados remotos nem misturar com sessão de outro perfil. Campos: running/paused, deadline absoluto em UTC ou remaining_ms, duration_ms, stage_id, versão do estado; não salvar a cada segundo. Duração efetiva: etapa se definida, senão duração da tarefa ao executar tarefa sem etapas; quando ausente apresentar seleção simples e explícita (sugestão inicial 10 minutos, editável). Não requer configurar tempo para toda tarefa. Relógio deriva do deadline, sem contagem acumulativa baseada em intervalos; pausa captura restante, retomada redefine deadline. Segundo plano não pausa automaticamente; reload no mesmo dispositivo recupera. Ao voltar, recalcular restante; chegada a zero só mostra feedback gentil, nunca conclui tarefa, penaliza, autoriza ou altera pontos. Sem promessa de alerta do sistema operacional em background. Ajuste manual do relógio só afeta UI; dados do servidor permanecem autoritativos. Troca de perfil limpa/desvincula o temporizador; se ocorrência concluída/cancelada remotamente, encerrar relógio e sair do foco com feedback. Ajuda sempre acessível; alertas internos suprimidos durante foco, persistidos no servidor para depois (integração backend B16, não alegada como pronta nesta decisão).

**Aceite:** fake clock, duração ausente, pausa/retomada, recarga, app suspenso, chegada a zero, troca de sessão, ocorrência resolvida por outro dispositivo, modo simples distinto de foco, movimento reduzido; zero escrita de banco por tick.

## 3. Ocorrências antecipadas, fuso e cron (ADR-008/013; proposta ADR-021)

Proposta inicial: 30 dias corridos [hoje, hoje+29] no fuso IANA da família, execução horária pelo Supabase Cron se a ADR-021 for aprovada. Operações de criação/atribuição/edição geram/reconciliam a parte aplicável do horizonte imediatamente no servidor; não depender de abrir aplicativo. A validade de tarefa, atribuição, dias da semana e grupo intersecta a janela. Materializar snapshots de conteúdo, horário, etapas, pontos e confirmação. Reconciliar apenas ocorrências de hoje/futuro ainda não iniciadas: atualiza snapshot/agenda ou cancela conforme alterações; nunca sobrescrever estados de execução, retornos, aprovações e histórico. Uma data local do calendário é única mesmo em mudança de DST; horário civil não é UTC e dia não pressupõe 24 horas. Alteração de fuso exige reconciliação da programação futura ainda não iniciada, preservar datas e horários registrados e não recriar ocorrência já executada. Não inferir fuso do aparelho para registros da família.

Persistir unicidade por atribuição/data e grupo/data, incluindo as opções do grupo. Cron recupera automaticamente a janela presente/futura; lacunas passadas após desligamento são sinalizadas para revisão e só podem ser reconstruídas se regras históricas forem demonstráveis. Não fabricar passado nem punir por ausência. Job serializado por família, operações curtas, monitorar sucesso/erro, reexecutável sem duplicar; sem pontos por geração. Testes: mudança de fuso, fim/início, DST, edições, suspensão, recorrência semanal, duas execuções, falha/retomada, cancelamento e congelamento do histórico.

## 4. Pareamento, convites e revogação (ADR-007/012/015)

Propostas iniciais de segurança (valores calibráveis, revisão antes de expor):
- Código infantil: 8 dígitos aleatórios criptograficamente, validade 10 min, uso único. Convite adulto: token aleatório de pelo menos 128 bits, validade 48 h, ligado ao e-mail verificado e à família. Verificadores HMAC com chave apenas no servidor; não armazenar/logar token em claro. Não colocar chave privilegiada ou segredo de HMAC no bundle.
- Limite de tentativas por identidade, origem e operação no servidor; proposta 5 por identidade em 10 min, limite agregado também para IP/serviço; proteger obtenção de sessões anônimas. Registrar falha em transação que efetivamente comita, não revertida pela exceção de validação. Evitar enumeração pelo erro uniforme; recuperação explícita de novo código. Valores sob teste de abuso, não garantias de invulnerabilidade.
- Bootstrap mínimo: sessão anônima autenticada não pareada acessa só consumo de código; conta responsável sem vínculo pode criar família/aceitar convite válido. Não conceder SELECT genérico. Usar actor derivado de auth.uid(), RLS ativa, grants explícitos, funções privadas, search_path fixado, schema qualificado. Autorizar propósito e identidade, consumir e vincular atomicamente. Revogação consulta vínculo ativo, não claim antiga. Não remover último responsável sem sucessor ativo.
- Convite: persistir intenção primeiro, enviar e-mail pelo servidor, repetir envio do mesmo convite de forma controlada (sem criar dois vínculos), revogar/expirar quando necessário. Confirmar entregabilidade e fluxo em dois usuários sintéticos desde início; subdecisão aprovada de e-mail da proposta ADR-021: Brevo Free, SMTP para autenticação, API REST HTTPS pela Edge Function de convites (atrás de adaptador); validar ativação e entrega sem custo, não criar vínculo até aceite. Configuração ainda pendente. Não usar e-mail de criança nem dados pessoais reais.
- Testes negativos: token expirado/reutilizado; corrida; outro e-mail; sessão sem vínculo; acesso a irmão; família alheia; revogação com sessão ainda válida; escalada administrativa; rate limit; não vazamento em logs.

## 5. Concorrência, lote e pontos (ADR-008/009/014)

Aprovação em lote: proposta transação única, ordenar IDs e travar na ordem consistente, validar todas as autorizações e transições antes de finalizar. IDs repetidos no payload são normalizados. Já concluídas no caminho permitido, idempotentes; retornadas/canceladas/inválidas ou fora do escopo rejeitam o lote inteiro com mensagem segura. Caso de uso de retorno reabre execução com feedback, sem recriar ocorrência e sem crédito anterior. Confirmar e creditar uma única vez, update de carteira e lançamento em transação. Para operações que atingem mais de uma carteira, ordem estável de travas. Auto-confirmação infantil e auxílio adulto seguem ADR-008; registrar ator real. Saldo não negativo, derivável do livro de lançamentos; resgate com operação idempotente e payload compatível e débito condicional. Não usar saldo do cliente para autorizar; falha desfaz todos os efeitos. Bônus não cria lançamento de zero. Entrega posterior registra responsável/horário, não altera débito; eventual estorno demanda decisão separada, não implementá-lo implicitamente.

Escolhas: ordem flexível persiste por ocorrência do grupo, não altera a definição. Em escolha uma de três, bloquear ocorrência do grupo, registrar opção única atomicamente; alternativas não escolhidas não são pendências, nem geram perdas. Escolha concorrente retorna estado coerente (ou conflito), sem selecionar segunda opção. Não atribuir pontos à seleção, apenas conclusão válida da escolhida.

Aceite: dois clientes concorrentes, dois responsáveis, saldo insuficiente, chave repetida com payload diferente, rollback simulado, histórico e saldo iguais, aprovação em lote com item inválido, ator real, opções concorrentes, testes RLS/pgTAP e integração em conexões independentes.

## 6. Notificações, sincronização e acessibilidade (ADR-011/012/015/019)

Notificação possui family_id, destinatário e referência à origem protegida. Payload mínimo (tipo e ID; texto sem conteúdo sensível ou reconstruído sob autorização na leitura). RLS checa destinatário e autorização atual à origem, inclusive se relacionamento ou participante mudou. Ação de marcar lida apenas na própria notificação. Realtime é sinal de invalidação, não autoridade; validar origem novamente, revalidar na retomada/reconexão e na troca de escopo. Em revogação/troca de identidade, fechar subscriptions, descartar solicitações antigas, limpar cache remoto/estado vinculado e exigir nova autorização; não presumir entrega imediata do evento de revogação. Ajuda cria evento persistido, alerta ao responsável, permite retorno, sem efeitos punitivos em status/saldo/habilidades. Notificação resumida não depende de push nativo, que não foi aprovado como requisito. Modo foco suprime apresentação, sem apagar alertas.

Temas: tokens semânticos por perfil, composição independente de escala, modo claro/escuro, contraste, fontes, sons e movimento. Início sugerido: tema neutro, 2 paletas de cores e opções dinossauros/princesas, usando ilustrações originais/ativos licenciados e legíveis; não criar telas e componentes duplicados. Quatro níveis de fonte sem substituir escala do sistema; manter alvo/legibilidade em todos os temas. Assets e tipografia com licenças registradas; contraste e leitura manual em ambos. Sem autoplay de sons. Preferências de acessibilidade só responsável administra, tema próprio criança escolhe conforme ADR-007.

## 7. Catálogo, grade e detalhes restantes

- Catálogo visual pequeno por categoria: higiene, escola, alimentação, autonomia, organização, lazer; ao menos uma referência válida e fallback consistente. Não exigir upload. Domínio não conhece asset de plataforma.
- Habilidades: catálogo inicial organização, autonomia, cuidado pessoal, estudo (ajustável pelo responsável). Progresso em learning/practicing/autonomous avaliado por responsável, não inferido de pontos. Conquistas propostas: primeira conclusão; experimentar 3 habilidades distintas; alcançar autonomia por habilidade. Bônus opcional criado por responsável associado ao marco, uma oferta por conquista na forma prevista, sem impedir loja regular. Sem estorno nem ranking.
- Grade escolar: datas de vigência inclusivas; preferir intervalos sem sobreposição por criança, constraint/exclusion ou lock/validação transacional; validar horários de aulas sem sobreposição na mesma grade/dia. Edição de versão futura não sobrescreve grade passada; grade é escolar, evento específico aparece na rotina do dia e gera sugestões pelo tipo quando aplicável. Criança consulta grade e cria/edita/cancela próprios eventos para si; adulto pode definir grade e eventos dos filhos, inclusive múltiplos.
- RPC/infra: contratos tipados, erros unauthorized/not_found/invalid_state/conflict/insufficient_points/validation_error; Zod no limite, constraints e autorização no servidor. Versionar migrations, fixtures sintéticas e seeds; tipagem gerada no limite do adaptador, nunca SDK no core. Versionar dependências efetivamente compatíveis na primeira entrega de fundação, sem spike apartado, sem trocar ferramenta aprovada unilateralmente.

## 8. O que ainda precisa de revisão

| Grupo | Aprovação necessária | Validação para fechar |
|---|---|---|
| Idempotência/arquivamento/recusa | mecanismo físico, política de recriação e mudanças relevantes no modelo | constraints/migrations e concorrência reais |
| Temporizador | TIMER-01 aprovado por Maria em 29/12/2026 às 12h00 BRT; implementação/validação pendentes | CT/RNTL, fake clock e fluxo em aparelho; ajuda/alertas backend B16 |
| Cron/fuso | ADR-021, horizonte/frequência e política histórica | SQL, logs e simulação de lacuna |
| Segurança | parâmetros iniciais e fluxo de convite; sem reduzir controles aprovados | RLS/grants reais, SMTP e abusos |
| Lote, entrega, conquistas e grade | confirmar semântica de lote, marcos e vigência | suíte de casos de uso e SQL |
| Catálogo e contratos | implementação dentro das regras; revisão de tema e texto no uso | build dos dois apps, acessibilidade, contratos |

Após aprovações, editar ADRs/modelo/índice/registro de consistência juntos, publicar e confirmar versões; executar gate com autotestes negativos. Alterações materiais identificadas em implementação retornam à decisão técnica, não são incorporadas de forma silenciosa.
