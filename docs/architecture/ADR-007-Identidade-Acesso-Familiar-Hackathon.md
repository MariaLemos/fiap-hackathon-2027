# ADR-007 — Identidade, permissões familiares e acesso infantil por pareamento

- **Status:** Aceito
- **Data:** 26/12/2026
- **Projeto:** Hackathon — Pós Tech Front-end Engineering, Fase 5
- **Decisão:** autenticação individual dos responsáveis, perfis infantis independentes e sessões infantis restritas habilitadas por pareamento de dispositivo.
- **Decisões relacionadas:** ADR-001 (backend), ADR-006 (arquitetura interna).

## Revisão de coerência — 26/12/2026

Matriz vigente consolidada com ADR-008/009/010/011/012/014/015. Criança não cria tarefas pontuadas nem administra outros perfis. Exceções estritas de bootstrap não concedem leitura do domínio; modelo relacional seção 7 aplica a matriz.

## Contexto

O Hackathon exige cadastro e login de responsáveis com e-mail e senha, múltiplas crianças, convite de outros responsáveis com as mesmas permissões e cadastro e primeiro acesso da criança realizados por um responsável.

O público inclui crianças e adolescentes de aproximadamente 6 a 18 anos. A experiência deve permitir autonomia infantil sem exigir e-mail pessoal ou compartilhar credenciais administrativas. Responsáveis devem poder auxiliar cada filho, inclusive ao marcar tarefas como realizadas e resgatar recompensas, com rastreabilidade e preservação das regras de negócio.

## Alternativas consideradas

| Alternativa | Benefícios | Limitações e motivo da decisão |
| --- | --- | --- |
| Perfil infantil dentro da sessão do responsável | Simplicidade inicial e alternância rápida de perfil. | Ocultar funções administrativas na interface não restringe a autorização da sessão. Não será adotada como mecanismo de acesso infantil. |
| Conta infantil permanente com login próprio | Identidade independente e recuperação de acesso. | Exige credenciais adicionais e, conforme o mecanismo adotado, pode depender de dados de contato pessoais. Aumenta o esforço e a fricção para crianças menores. |
| Sessão infantil restrita por pareamento de dispositivo | Permite acesso sem e-mail ou senha infantil, mantém a identidade administrativa separada e permite revogar dispositivos. | Exige gerenciamento seguro de códigos e vínculos; perda de sessão requer novo pareamento. **Escolhida.** |

## Decisão

### Responsáveis e crianças

- Cada responsável terá credenciais individuais e um vínculo com sua família, autenticado por Supabase Auth com e-mail e senha.
- Os responsáveis convidados e vinculados à mesma família terão permissões equivalentes, conforme o enunciado.
- Cada criança terá um perfil persistente independente de dispositivos e sessões de autenticação. O responsável será capaz de cadastrar múltiplos filhos.
- O responsável poderá consultar, administrar e executar ações de auxílio para qualquer filho vinculado à sua família.
- A identidade infantil será restrita ao próprio perfil, sem acesso administrativo ou a dados de outros filhos/famílias.
- A volta à área administrativa deverá exigir autenticação do responsável; uma sessão infantil não poderá ser elevada apenas por navegação na interface.

### Pareamento de dispositivo

O acesso infantil será habilitado por um responsável autenticado, mediante autorização de pareamento para o perfil selecionado:

1. O responsável seleciona a criança e solicita um código temporário, associado ao perfil e à família.
2. No dispositivo infantil, o código é informado e uma identidade de autenticação anônima do Supabase é estabelecida, caso ainda não exista uma identidade infantil válida.
3. O backend valida o código e a autorização para vinculá-lo à identidade autenticada, consumindo-o uma única vez.
4. O dispositivo passa a utilizar uma sessão infantil vinculada exclusivamente ao perfil autorizado.

A autenticação anônima do Supabase cria uma identidade autenticada com identificador próprio, sem exigir e-mail pessoal. O vínculo autorizado no nosso backend é condição necessária para acessar dados infantis. Um usuário anônimo não pareado não terá acesso aos dados da família.

O perfil infantil e seu histórico não dependerão do identificador de uma sessão anônima. Se a sessão for perdida ou o dispositivo for trocado, o responsável poderá realizar novo pareamento.

### Controles de segurança

Os códigos deverão possuir geração aleatória segura, validade curta, uso único e proteção contra tentativas repetidas. O backend deverá validar autorização e consumo de forma atômica, sem permitir reutilização ou vinculação arbitrária de crianças. O formato exato, prazo de validade, limitação de tentativas e política de armazenamento do verificador do código serão definidos na implementação.

O acesso deverá ser revogável pelo responsável. A autorização deverá consultar um vínculo ativo e não depender exclusivamente de uma informação imutável contida no token. Operações administrativas e chaves privilegiadas permanecerão no ambiente servidor.

Antes do vínculo ativo, somente operações de bootstrap estritas: criar família por responsável autenticado, aceitar convite pelo destinatário autenticado/verificado e consumir código de pareamento por sessão infantil apta. Validar identidade, propósito, validade e consumo no servidor; nenhuma exceção autoriza consulta genérica de dados familiares ou tabelas privadas.

Vínculos de dispositivos não substituirão os perfis de crianças e não concederão permissões administrativas. A interface Web infantil, assim como a Mobile, deverá utilizar identidade restrita quando em modo infantil. Troca de identidade/revogação invalida escopo anterior, limpa/desvincula caches e inscrições (ADR-015) e bloqueia nova leitura/operação protegida, inclusive notificações (ADR-012).

## Matriz de permissões aprovada

| Ação | Responsável | Criança |
| --- | --- | --- |
| Cadastrar e gerenciar crianças | Filhos da família | Não |
| Convidar responsáveis | Própria família | Não |
| Criar e editar tarefas | Filhos da família | Não |
| Marcar tarefas como realizadas | Em nome de qualquer filho da família | Próprias |
| Aprovar tarefas | Filhos da família | Não |
| Cadastrar recompensas | Própria família | Não |
| Resgatar recompensas | Em nome de qualquer filho da família | Próprias |
| Consultar progresso | Filhos da família | Próprio |
| Configurar acessibilidade | Própria e dos filhos da família | Não; utiliza preferências configuradas |
| Escolher aparência/tema | Própria e dos filhos da família | Própria |
| Avaliar habilidades | Filhos da família | Não; consulta próprias |
| Consultar agenda escolar | Filhos da família | Própria |
| Criar evento escolar | Um ou mais filhos da família | Para si |
| Editar/cancelar evento escolar | Eventos dos filhos da família | Próprios eventos de sua autoria, sem adicionar outros participantes |
| Configurar grade escolar | Filhos da família | Consulta a própria |
| Criar diretamente tarefa sugerida | Filhos da família | Não |
| Solicitar inclusão de sugestão | Cria diretamente, sem pedido fictício | Para si, confirmação pelo responsável |
| Pedido de ajuda | Resolve pedidos dos filhos | Solicita em ocorrência própria |
| Consultar/marcar notificações | Próprias, acesso vigente à origem | Próprias, acesso vigente à origem |
| Gerenciar/revogar acesso infantil | Filhos da família | Não |

### Ações realizadas em nome da criança

Quando um responsável auxiliar a criança, a ação será registrada com a identidade real do responsável e a identificação da criança beneficiada, sem impersonar sua sessão.

- Ao marcar a tarefa como realizada em nome da criança, o responsável poderá confirmar a conclusão no mesmo fluxo, sem exigir uma segunda aprovação.
- Pontos serão creditados ou debitados do perfil da criança correspondente.
- Os mesmos controles de integridade se aplicarão quando um responsável resgatar recompensas, incluindo verificação de saldo.
- Aprovações, conclusões e resgates deverão preservar o histórico necessário para identificar quem executou a ação e evitar duplicação de pontos.

## Entidades conceituais

Os conceitos iniciais são Family, Guardian, FamilyMembership, Child, Invitation, PairingCode e vínculo de acesso infantil. O modelo relacional descreve nomes, cardinalidades, campos e representação física proposta; constraints/RPCs definitivas serão validadas na implementação. O modelo poderá representar vínculos entre contas e famílias sem exigir inicialmente uma experiência de gestão de várias famílias.

## Justificativa

1. Separa identidade administrativa e identidade infantil na camada de autorização, e não somente na interface.
2. Atende ao acesso inicial mediado pelo responsável sem exigir dados de contato pessoais da criança.
3. Preserva a autonomia e o progresso da criança em diferentes sessões e dispositivos.
4. Permite que responsáveis auxiliem os filhos na própria sessão administrativa, mantendo rastreabilidade.
5. Integra-se ao Supabase Auth e às políticas RLS previstas no ADR-001.

## Consequências

### Positivas

- Acesso infantil simples e com escopo restrito.
- Ausência de necessidade de e-mail pessoal da criança.
- Revogação de acesso a dispositivos sem excluir o histórico da criança.
- Identificação real do responsável que auxiliou ou confirmou uma ação.
- Um modelo comum de permissões para Web e Mobile.

### Negativas e mitigação

- **Perda de sessão:** orientar novo pareamento, sem vincular dados persistentes a uma identidade anônima descartável.
- **Tentativas de adivinhar ou reutilizar códigos:** implementar expiração, uso único, limitação de tentativas e validação transacional.
- **Usuários anônimos não vinculados:** negar acesso por padrão e monitorar/limitar criação abusiva de sessões, avaliando os mecanismos suportados pelo Supabase.
- **Revogação:** garantir que as políticas e operações servidoras rejeitem vínculos inativos, inclusive quando o token da sessão ainda existir.
- **Ações concorrentes:** aplicar regras transacionais do backend para evitar créditos ou débitos duplicados.
- **Complexidade de sessão no mesmo dispositivo:** evitar reutilizar uma sessão administrativa para operações infantis e testar as transições de perfil em Web e Mobile.

## Verificação da decisão

- Um responsável autenticado poderá cadastrar múltiplas crianças e convidar outros responsáveis com permissões equivalentes.
- Um responsável poderá habilitar acesso infantil por pareamento, e um código usado, expirado ou inválido deverá ser rejeitado.
- Uma identidade infantil não pareada ou revogada não poderá acessar dados familiares.
- A identidade infantil só poderá acessar os dados e operações do perfil correspondente.
- Um responsável poderá concluir tarefas e resgatar recompensas para um filho, com identificação do ator real e integridade do saldo.
- A troca de dispositivo não ocasionará perda do progresso infantil.
- As regras deverão ser verificadas por testes de autorização e integração, e não apenas por testes de navegação.

## Referências

- FIAP. *POSTECH — FRNT — Hackathon — Fase 5*, pp. 2–5 (público e requisitos de autenticação, múltiplos responsáveis, crianças e atividades).
- ADR-001 e ADR-006.
- [Supabase — Anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous)
- [Supabase — Users](https://supabase.com/docs/guides/auth/users)
- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
