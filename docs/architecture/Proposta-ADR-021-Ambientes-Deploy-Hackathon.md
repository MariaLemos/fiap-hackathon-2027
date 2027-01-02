# Proposta ADR-021 — Ambientes, deploy, agendamento e operação

- **Status:** Proposto — aprovações parciais vigentes: e-mail, estratégia Mobile, hospedagem Web Vercel Hobby e Supabase local/CI + demo remoto Free exclusivo (reafirmados em 27/12/2026). Agendamento S1-04 (Supabase Cron horário, janela local inclusiva de 30 dias, retomada prospectiva sem inventar passado) aprovado em 31/12/2026 às 20h59 BRT. A validação e ativação operacional, e política de alteração de fuso, seguem pendentes. Não é promovido a ADR integralmente aceito por este registro.
- **Data:** 26/12/2026 (America/Sao_Paulo).
- **Relacionado:** ADR-001/002/003/004/005/007/010/012/013/014/015/016/018/019; ADR-020 aceito em 27/12/2026.
- **Requisitos:** TC-01–04, PA-01/06, CR-01, CR-08, PA-09, ET-01/02.
- **Escopo:** serviços e isolamento; não contratar plano, criar contas, usar domínio pessoal/comercial, inserir secrets, publicar app ou enviar mensagens sem aprovação.
- **Restrição de orçamento confirmada por Maria em 27/12/2026:** R$ 0 para infraestrutura, serviços, assinaturas, planos pagos, excedentes, publicação em lojas e serviços de marca; única despesa que pode ser considerada é o registro de até um domínio próprio, opcional, após branding e aprovação do nome/preço. Não autoriza compra nem obriga domínio. Priorizar contas Free sem cobrança automática; nunca ativar upgrade ou trial com conversão automática.

## Contexto

O Hackathon requer Web e Mobile coerentes, testes/CI/CD, repositório público e vídeo explicativo de até 15 minutos (PDF, páginas 3, 5–6). Não exige APK para download, distribuição pública, publicação em App Store/Play Store, infraestrutura própria, SLA ou provedor específico. Supabase/PostgreSQL foi escolhido como autoridade única. Preservar App Router SSR seletivo, Expo nativo, UI compartilhada, sessão/autorizações, dados sintéticos, recorrência antecipada e controle de release. Prazo 29/01/2027. Objetivo: aplicações funcionais demonstradas, ambiente reproduzível, código público e evidência em vídeo; Web HTTPS acadêmica no Vercel Hobby está aprovada, condicionada à elegibilidade gratuita e ao gate de release.

## Critérios antes da comparação

1. Eliminatórios: suportar aplicação Next.js com App Router e SSR dinâmico (não apenas static export), monorepo/pnpm, Expo Android, Supabase Auth/RLS/RPC, HTTPS, isolamento teste vs demo e deploy controlado por CI/CD.
2. Eliminatório adicional: nenhum serviço pago, renovação automática de plano ou cobrança por uso; domínio opcional único conforme restrição acima. Se quota/termos/eligibilidade impedirem uso gratuito, comparar alternativas gratuitas e adaptar execução, nunca contratar ou retirar requisito. Preferenciais: baixo esforço de configuração/manutenção, capacidade de demonstração independente de computador pessoal, logs/rollback, documentação e portabilidade.
3. Sem dados reais de crianças, domínio pessoal, segredos no repo ou compromisso de custo. Nenhum SLA comercial necessário; verificar limites e condições dos planos realmente disponíveis.
4. Estimativas qualitativas/horas de engenharia, não medidas. Configuração atual dos serviços/contas não inspecionada.

## Alternativas consideradas

### Hospedagem Web

| Critério | Vercel | Netlify | Container Next.js Node em PaaS/VPS |
|---|---|---|---|
| App Router/SSR | Integração direta Next e runtime gerenciado | Suporta App Router, SSR e revalidação por adapter OpenNext | Next permite self-hosting; precisa servidor Node e configuração/proxy |
| Monorepo/pnpm/Turbo | Documentação própria, root app + dependências workspace | Package directory/base para monorepo, build configurável | Dockerfile + build workspace/cache manual |
| Isolamento/deploy pelo CI | CLI externa e configurações de env; desativar Git auto deploy para não burlar gates | Deploy via CI/configurável; validar modo exato de runtime/adapter e segregação de deploy | Controle total, exige registry/build/deploy e health checks |
| Custo inicial | Hobby pessoal/não comercial, sujeito a limites/termos | Plano Free por créditos (novas contas; valores variam); medir consumo de builds | Depende do provedor; compute pode custar e exigir configuração |
| Manutenção/diagnóstico | Logs, versões e deploy gerenciado; dependência do fornecedor | Logs/deploy gerenciado + adapter | Mais responsabilidade por runtime, TLS/renovação, reverse proxy e monitoramento |
| Esforço inicial estimado Web (configuração, integração, smoke; exclui app) | 2–4 h | 3–6 h | 5–10 h |

Vercel e Netlify são alternativas tecnicamente viáveis; não há evidência de incompatibilidade geral do Netlify. A vantagem do Vercel é reduzir ajustes de integração Next e monorepo, considerando entrega acadêmica. Container é portátil e adequado se já houver infra confiável; não se justifica mantê-lo sem necessidade. A estimativa não é benchmark e não é motivo isolado para eliminar uma alternativa. **Decisão vigente, reafirmada por Maria em 27/12/2026 às 14h39 BRT:** Vercel Hobby para uso acadêmico não comercial, Next.js App Router/SSR com HTTPS e URL padrão, sem domínio pago obrigatório, via CLI externa e sem publicação automática. Confirmar elegibilidade e quota Free; sem cartão, trial pago, upgrade ou cobrança de excedente; se inviável, apresentar alternativa gratuita antes de alterar a decisão.

### Estratégia de validação Mobile — aprovada em 27/12/2026

**Decisão aprovada por Maria em 27/12/2026:** manter React Native + Expo, execução/revisão em emulador e aparelho físico, React Native Testing Library e Maestro, orquestrados pelo GitHub Actions conforme ADR-019/020. A entrega será código-fonte público no GitHub e vídeo de até 15 minutos demonstrando as funcionalidades e decisões. Geração de APK de distribuição e EAS Build são opcionais, não dependências do caminho crítico. O artefato de desenvolvimento/teste Android que o CI necessitar para executar Maestro continua obrigatório; não equivale a APK de distribuição assinado para terceiros. Não publicar em Play Store/App Store, não criar uma infraestrutura de distribuição pública (incluindo GitHub Releases para APK, Firebase App Distribution ou links públicos de EAS), não cadastrar conta de publicação/registro de desenvolvedor para esse fim e não contratar serviços. Qualquer mudança desse escopo requer revisão e aprovação explícitas.

**Justificativa:** revisão integral do PDF, páginas 3, 5–6, confirma o desenvolvimento Mobile, coerência Web/Mobile, qualidade e entregáveis de GitHub público e vídeo, sem distribuição. A proposta anterior adicionava trabalho e riscos de autorização e fila sem benefício obrigatório para a nota. A decisão simplifica a operação, preserva a qualidade e mantém a opção de produzir um APK para teste/demonstração se útil e gratuito. Não prometer suporte físico de iOS sem ambiente adequado.

**Validação:** B01/B02 executam o app Android em emulador e verificam o fluxo em aparelho físico, sem impor APK público ou cadastro de distribuição; Maestro no CI continua isolado, com build de teste/Metro conforme ADR-020. B19 verifica os fluxos críticos, acessibilidade e comunicação com o mesmo backend de demonstração, documentando o SHA e evidências. B20 entrega README com instruções reproduzíveis, repo público e vídeo. Eventual limitação de instalação em aparelho deverá ser registrada e tratada como risco de validação, sem contornar proteções do SO. A execução/integração real ainda está pendente.

#### Comparação anterior — histórico, não prescrição vigente

Separar build/assinatura, canal de entrega e autorização de instalação do SO. APK é instalável em Android; AAB é pacote destinado a lojas e não é instalável diretamente. O enunciado exige aplicativo Mobile e repositório público, não publicação nas lojas nem instalação em iOS. Critérios da comparação anterior, condicionados à necessidade de distribuição: custo zero, assinatura, download rastreável, instalação e simplicidade. Não constituem requisitos da entrega atual.

| Critério de build | EAS Build Free (Android preview/internal) | Build Android próprio no CI (Expo prebuild/Gradle) | Expo Go somente |
|---|---|---|---|
| Artefato | APK assinado, com bundle, sem Metro | APK release assinado com bundle/keystore configurados | Não é aplicação independente; não atende ao objetivo de artefato próprio |
| Integração | Perfil eas.json no workspace Expo, execução não interativa pelo GitHub Actions, token restrito | Runner GitHub padrão, SDK/Gradle/JDK e dependências nativas; pipeline de release e assinatura configurados explicitamente | Útil na iteração, sujeito a compatibilidade de módulos nativos |
| Custo/risco | Free: 15 Android e 15 iOS builds/mês, fila de baixa prioridade; sem SLA; confirmar quota da conta | Runners padrão gratuitos em repo público; limites de execução/cache/artefato, sem quota EAS; manutenção do toolchain | Gratuito, insuficiente sozinho |
| Manutenção e portabilidade | Serviço gerencia ambiente e credenciais; exportar/guardar keystore em local protegido para fallback | Maior controle/reprodutibilidade sob nossa responsabilidade, chave protegida no CI, build debug ≠ release | Não é alternativa de release |
| Esforço | Favorece configuração inicial gerenciada | Custo marginal menor do que estimado inicialmente porque ADR-019/020 já exigem Android/Gradle no CI para Maestro; release signing continua adicional | Apenas desenvolvimento |

A análise anterior favorecia EAS pela configuração e assinatura gerenciadas, sem benchmark de esforço; o CI já exige ambiente Android para Maestro. A necessidade de distribuir o APK não está demonstrada pelo requisito acadêmico. A comparação permanece informativa, não uma escolha de ferramenta de distribuição.

| Canal de distribuição | Benefício | Limitação |
|---|---|---|
| EAS internal | Link HTTPS, APK direto, acesso anônimo configurável; prático para protótipos | Dependência do serviço e acesso/link a validar; não substitui versionamento no GitHub |
| GitHub Releases | Anexar APK assinado à release/tag do SHA aprovado, canal persistente no repo público, sem login de Expo; cada arquivo <2 GiB, sem limite total por release ou de banda segundo docs | Não compila, não assina, não gerencia autorização do aparelho; publicação deve passar gates |
| Firebase App Distribution | Gratuito, gerenciamento de testadores, feedback e convite | Serviço/contas adicionais, releases expiram após 150 dias; precisa APK gerado e convite para testadores; não substitui regra do Android |
| Play Store / App Store | Distribuição e atualização de loja | Google Play Console US$25 inscrição única; Apple Developer Program US$99 anuais, além de processos de loja; fora de orçamento e não exigidas |

O anúncio de 19/11/2026 sobre a expansão progressiva da verificação Android a partir de janeiro/2027 permanece registrado entre as referências, mas o cadastro de distribuição limitada e a publicação de APK deixaram de integrar o caminho crítico. Se surgir uma necessidade explícita de distribuir futuramente, reavaliar autorização, chaves, quotas e canais antes de aprovar. Não há conta, loja ou registro criado.

### Backend/ambientes

| Alternativa | Benefícios | Limitações |
|---|---|---|
| Supabase local (dev/CI) + um projeto remoto de demo segregado | Migrações/seed reproduzíveis, testes efêmeros, custo menor | Demo não pode ser usado para experimentos destrutivos; staging remoto opcional |
| Local + dois projetos remotos (staging e demo) | Testar migrations e e-mails, preview remoto e builds móveis sem atingir demo | Mais configuração, limites/quota/pausa; precisa 2 projetos livres de outras utilizações |
| Supabase self-hosted completo | Controle da infra e serviços | Esforço de autenticação, TLS, manutenção, backups e disponibilidade; incompatível com foco de redução de trabalho |
 
**Decisão vigente, reafirmada por Maria em 27/12/2026 às 14h39 BRT:** Supabase local para dev/CI e um único projeto remoto Free exclusivo de demo, somente se houver vaga gratuita. Não provisionar staging remoto adicional sem nova justificativa e autorização. A documentação indica 2 projetos Free ativos por owner/admin elegível, mas não sabemos quotas existentes da conta. Não criar/remover projetos de outros trabalhos. Free pausa por baixa atividade em período de 7 dias; não tentar contornar com tráfego artificial. Testar/restaurar antecipadamente antes da apresentação, não prometer uptime. Branching de preview por PR gerenciado exige Pro e não é obrigatório.

### Agendamento de ocorrências

| Alternativa | Benefícios | Limitações/impacto |
|---|---|---|
| Supabase Cron / pg_cron executa função SQL | Mesmo banco, sem rede nem segredo de chamada externa, transações e log de jobs | Precisa habilitar extensão, monitorar falhas, batch/limites de duração; verificar disponibilidade/pausa do projeto |
| GitHub Actions schedule chama endpoint de backend | Infra CI já aprovada no ADR-020, independência do banco scheduler | Credencial de chamada servidor, execução pode atrasar, dependência de CI/quota; não é parte do build |
| Vercel Cron ou endpoint dedicado | Integra ao host Web e permite chamadas HTTP | Acopla geração compartilhada ao Web e configurações/limites do provedor |
| Gerar somente ao ler | Sem scheduler | Contraria geração antecipada e deixa família depender do primeiro acesso; descartada por requisito de ADR-013 |

S1-04 aprovado: Supabase Cron, função transacional idempotente privada no Postgres, job horário. Extensão/registro de job em operação separada, sujeita a autorização específica. Regra de criação imediata pelo servidor e recuperação on-demand autorizada/manual complementam — não substituem — a geração antecipada. Cron não concede pontos. Não criar scheduler paralelo.

### E-mail transacional

Supabase Auth padrão tem serviço de teste, somente envia a endereços de membros do time e tem limites muito reduzidos. Não atende fluxo público de cadastro, confirmação, redefinição e convite a novos responsáveis; não desativar verificação de e-mail para contornar. Há diferença entre o e-mail de confirmação Auth e o convite de domínio: o segundo precisa ser enviado via backend/Edge Function com token de convite de uso único, inclusive para adulto que já possui conta, após registrar convite privado. Não criar conta de adulto fictícia pela UI.

| Alternativa | Avaliação |
|---|---|
| SMTP próprio de provedor/autorizado já existente | Aproveita serviço, mas não presumir acesso ou usar e-mail/domínio comercial pessoal sem autorização; avaliar autenticação de domínio/limites e entrega |
| Resend (SMTP Auth + API de e-mail transacional no backend) | Documentação e plano Free de 3.000 e-mails/mês, 100/dia consultado; exige domínio de envio autenticado para destinatários arbitrários |
| Brevo (SMTP/API) | **Escolhido em 27/12/2026.** Plano Free consultado: 300 envios/dia e transacional; verificar conta/remetente, ativação e entrega. Um endereço gratuito pode ser substituído por um remetente da Brevo; avaliar identidade exibida e links sem domínio próprio. |
| Gmail SMTP pessoal (conta exclusiva do projeto) | Sem domínio próprio ou assinatura, limite de envio sujeito a regras antiabuso; Supabase Auth aceita SMTP, guia específico do Google testado com Workspace, não com nossa conta pessoal. App password exige 2FA e conta elegível; credencial de caixa postal mais ampla que chave transacional. Convites próprios precisam de backend com transporte validado (SMTP TLS 465 a testar ou Gmail API com OAuth). Edge Functions bloqueiam portas 25/587. |
| Gmail API | Envio HTTPS e OAuth com escopo gmail.send, quota e ciclo de vida do token. Não basta preencher o SMTP do Supabase; exigir adaptador adicional (Auth Hook se elegível, ou combinação com SMTP), verificação/reautorização conforme modo da conta. |
| Google Workspace SMTP Relay / Firebase Trigger Email | Workspace exige conta elegível existente (não contratar); extensão Firebase exige Firestore e SMTP terceiro, não resolve transporte e acrescenta complexidade. Não são opções iniciais para o orçamento confirmado. |
 
### Subdecisão de e-mail — aprovada em 27/12/2026

**Brevo Free; SMTP customizado para Supabase Auth; API REST HTTPS da Brevo, chamada exclusivamente por Edge Function do backend, para convites e demais e-mails de domínio.** Um provedor, dois mecanismos; aproveitar os fluxos nativos de autenticação e evitar customizar Auth Hooks/OAuth ou expor credenciais aos clientes. O envio próprio fica atrás de uma porta/adaptador do backend, sem dependência Brevo no núcleo de domínio, Next.js ou Expo. SMTP apenas no Supabase Auth, com credencial própria e TLS; API key exclusivamente no servidor, com o menor privilégio permitido. Não usar credenciais de conta pessoal da Maria. Não confundir convite à família com criação de nova conta/Auth; destinatários já cadastrados devem poder aceitar com e-mail verificado; registrar convite antes do envio e reenvio controlado, não criar vínculo até aceite.

**Justificativa:** SMS e marketing não fazem parte do escopo; Brevo atende SMTP/API e oferece plano gratuito sem depender da compra imediata de domínio, em contraste com Resend para envio arbitrário. Gmail pode ser alternativa legítima, mas aumenta a configuração de credenciais e transporte. A escolha de domínio único opcional após branding não exige mudança de provedor; autenticar o subdomínio de envio no Brevo se domínio for adquirido. Não comprar nada, não ativar cobrança ou assinatura.

**Limitações e validação:** o envio transacional pode exigir ativação da conta via suporte; remetente gratuito pode ser temporariamente reescrito pela Brevo. Testar em B02/B05 Auth (cadastro/recuperação) e convites a responsáveis já cadastrados e não membros do time, com contas sintéticas autorizadas; inspecionar entrega real, identidade do remetente, links, logs sem dados sensíveis e limites; evitar repetição indiscriminada. Caso a ativação/entrega não seja viável no Free, documentar a falha e solicitar revisão para outro provedor gratuito, sem alteração unilateral. Nenhum domínio, serviço ou conta foi adquirido/criado. No local, testar convite e confirmação pelo capturador de e-mails da stack Supabase (não enviar a destinatários reais). No demo preparar contas sintéticas com endereços de teste autorizados e verificação real; executar cadastro/convite de um endereço de teste externo ao time antes de fechar release. Link de convite pode ser copiado por responsável como fallback explícito de entrega falha, mas aceitação permanece condicionada ao e-mail autenticado/verificado correto. Não inserir tokens de convite na evidência pública.

## Decisão proposta

**S1-04 aprovado em 31/12/2026:** Supabase Cron horário, horizonte de 30 dias inclusivos (hoje local + 29), fuso IANA da família, sem fabricar ocorrência ou ponto passado. A política de mudança de fuso e a ativação/validação operacional permanecem separadas; ADR-013 mantém geração antecipada/janela móvel/snapshots. **Subdecisões aprovadas:** Vercel Hobby acadêmico para Web e Supabase local dev/CI + remoto Free exclusivo de demo, conforme reafirmação de Maria; estratégia mobile sem distribuição pública, com execução/testes e demonstração em vídeo; Brevo Free e mecanismos de envio. Nenhuma configuração ou provisionamento executado. GitHub Actions orquestra validação e release controlado conforme ADR-020 já aceito. Sem produção real, sem hospedagem do backend no Next. Usar exclusivamente planos gratuitos elegíveis, sem ativar cobrança por excedente ou upgrade; conferir quotas e condições antes da configuração. Se a opção não for gratuita no cenário real, avaliar alternativa gratuita. A única despesa que Maria admite considerar é até um domínio próprio opcional após aprovar nome/preço; não houve autorização de compra.

### Matriz de ambientes

| Ambiente | Web | Mobile | Banco/Auth/Realtime | Dados/secrets |
|---|---|---|---|---|
| Dev | Next dev | Expo dev | Supabase local CLI | Seeds fictícios; e-mail local; sem credencial demo |
| CI efêmero por job/isolado | build e servidor teste em runner | RNTL e APK/Metro de teste + emulador Maestro | Supabase local isolado no runner | Banco descartável; service role local apenas em fixture servidor; sem e-mail real |
| Staging remoto (alternativa, não autorizado no escopo inicial) | preview confiável | execução/teste Mobile com configuração staging, se necessário | projeto Supabase distinto se quota e aprovação | Seeds e contas de teste, segredo apenas release/staging |
| Demo (entrega) | Vercel Hobby acadêmico HTTPS (aprovado, após gate) | execução Mobile em emulador/aparelho físico para evidência em vídeo; sem distribuição pública | Supabase Free remoto exclusivo do projeto (se houver vaga) | Dados fictícios, RLS/Auth, usuários de demonstração autorizados, credenciais nunca no Git ou vídeo |
| Preview Web de PR confiável (exceção aprovada em 30/12/2026) | URL HTTPS única para SHA/PR no mesmo projeto Vercel Hobby, sem promoção/alias de produção | não cria distribuição Mobile | mesmo Supabase remoto de demo, somente com lineage de migrations compatível e readiness verificada; não constitui banco isolado por PR | contas e dados sintéticos autorizados, Auth/RLS existentes; nenhuma credencial administrativa no cliente ou no build |

Não conectar PRs de fork a staging/demo. CI local permanece efêmero e não grava nem reseta o demo. Releases confiáveis são os únicos com acesso de deploy de entrega. Nenhum dado real de criança/adulto necessário ao domínio; contas de teste de e-mail controladas. Não abrir cadastro ilimitado sem limites/abuse prevention e análise de privacidade, mas preservar fluxo obrigatório de responsável e convite para demonstração.

**Exceção restrita, aprovada explicitamente por Maria em 30/12/2026 às 23h15 BRT:** permitir a URL Web de Preview por PR do próprio repositório no mesmo projeto Vercel Hobby e usar o único backend Supabase Free de demonstração existente para validação funcional com contas e dados fictícios autorizados. Substitui somente a proibição anterior de escrita funcional pelo cliente de preview nesse demo: acesso continua condicionado a Auth/RLS e às permissões normais de cada usuário, sem service role, token administrativo, bypass de RLS ou dados reais. A URL Web é distinta por SHA/PR; o banco e os dados de demo não são isolados por PR. O gate confiável da main protegida exige PR aberto não-draft, SHA exato revisado, Foundation verde, main atual incorporada, lineage de migrations compatível com a aplicação remota previamente verificada e readiness por leitura. PR com alteração de schema não verificada fica pendente; nenhuma migration/seed/reset/Edge/config/Cron automática, novo projeto/database ou serviço pago. Não promover ou alterar aliases do deploy de entrega. O pipeline usa o token Vercel selecionado somente no ambiente main-only, exige leitura viva do time Hobby exato; token apenas de projeto não prova o plano e é recusado, sem fallback. O token de repositório temporário previamente autorizado foi limitado a workflows manuais protegidos e cessa em 05/01/2027 às 00h00 BRT (03h00 UTC). O Preview automático usa por padrão a credencial do ambiente protegido, com leitura viva do time Hobby; escolher/ativar essa credencial com o escopo autorizado. Não estender automaticamente a autorização do token temporário ao novo fluxo automatizado; qualquer uso desse token nele exige autorização explícita específica e o mesmo corte. Validação offline não comprova build/permite acesso live: após integração, verificar URL HTTPS, permissões reais, isolamento de aliases de produção, Auth/RLS e fluxos sintéticos no ambiente publicado antes de declarar aceite. R$ 0 permanece obrigatório.

### Configuração e segredos

- Workspace `apps/web`, `apps/mobile`, pacotes conforme ADR-006/016; Vercel root do Web, build/instalação na raiz workspace de acordo com integração documentada. Verificar imports, pnpm lockfile, SSR e variáveis reais em build. Configuração Expo no diretório próprio conforme docs do monorepo; build de teste Android sob demanda do CI. EAS Build é opcional.
- Web: NEXT_PUBLIC_SUPABASE_URL e chave publishable/anon (identificável pública e sujeita a RLS), Expo: EXPO_PUBLIC_SUPABASE_URL e chave publishable/anon. São valores públicos inclusos em bundles e não são autorização. Nenhuma service_role, segredo SMTP, Supabase access token, DB password, EAS/VERCEL token ou HMAC nos prefixes públicos, clientes, logs, artefatos ou repo. Segredos somente em ambiente servidor e release confiável com menor privilégio possível.
- Config files versionam exemplos sem segredos, Auth settings templates/redirect URLs e migrations sempre reproduzíveis. Ajustar URL de confirmação HTTPS e deep link quando necessário pelo adaptador; allowlist exata das origens controladas. No local Captura de e-mail e testes de confirmação (configuração explícita). Sessão anônima também possui role authenticated: bloquear pelo vínculo/role real do domínio e RLS, não apenas role do token.
- Auth anônimo somente condicionado a rate limiting/abuse prevention e pareamento autorizado; CAPTCHA/invisible challenge documentado pelo Supabase, detalhar Web e native (não assumir plugin interoperabilidade). Chave anônima pública não permite bypass de autorização. Validar retentativas, expiração, convites, revogação e caches do ADR-007/015.
- Seed demo sintético, sem relatórios reais e sem e-mails/senhas públicas. Demo pode conter duas contas de adulto e dois perfis de criança, preparados de forma segura por administradora e distribuídos somente quando necessário.

### Deploy controlado e reversão

1. Definir workflow dispatch de release de SHA confirmado em main; revalidar gates do ADR-020. Guardar SHA e status, evitar jobs simultâneos para mesmo ambiente.
2. Confirmar target (project ref/URL), dry-run/revisão de migration, backup/export de dados sintéticos conforme necessário; aplicar migrations versionadas via CLI confiável, sem reset remoto. Não rodar seed com dados reais; migrations aditivas permitem versão anterior do cliente. Testar schema/compatibilidade após aplicação; se falhar não publicar apps.
3. Vercel: usar pipeline CLI externo controlado (build e deploy), desativar Git integration auto deploy (git.deploymentEnabled false) ou não conectar Git auto; validar configuração precisa no projeto. Assim não há promoção automática antes do gate. Build antes de upload pode precisar variáveis do demo; somente confiável. Não presumir recurso de Deployment Checks em determinado plano; pipeline externo garante ordem.
4. Mobile: validar o mesmo SHA por testes Android do CI e smoke funcional de demonstração em emulador/aparelho físico. Usar build de teste/Metro conforme necessidade; APK de distribuição e EAS Build são opcionais e não gates de entrega. Não publicar APK nem em loja sem nova aprovação.
5. Smoke de demo com usuários sintéticos e teste de funcionalidade crítico pós-release; se falhar, bloquear anúncio como entrega. Web versão anterior pode voltar se compatível; DB não reverter destrutivamente/automaticamente, criar correção forward e restaurar somente com autorização e backup validado. Preservar compatibilidade do app Mobile com o backend da demonstração.
6. Registrar versão/commit, URL de demo Web após provisionamento e gate autorizados, instruções de execução Mobile, critérios e evidências em README. Link final e vídeo <=15 min, GitHub público, formato .docx/.txt ou zip conforme PDF; não colocar .env/README solto na plataforma. A publicação/entrega acadêmica será conferida por Maria ou usuário autorizado.

### Agendamento operacional aprovado (S1-04; ativação pendente)

- Uma função servidor `extend_occurrence_window` (ou wrapper privado) executa para famílias ativas; usa fuso IANA do perfil familiar, intervalo móvel de 30 dias aprovado, inclusive hoje + 29; gerar com unicidade do ADR-013 e snapshots; transação por família/unidade, batches determinísticos e evitar sobreposição. Execução horária aprovada (até 24/dia), cada execução idempotente e limitada; ajustar com dados medidos, não otimizar prematuramente.
- Cadastro/atribuição/edição de tarefa materializa imediatamente oportunidades futuras ainda elegíveis, em transação; não aguardar cron. Testes com clock/data de referência injetável, janela, DST/fuso, corrida entre cron e edição, reinstalação e retomada.
- Registrar métricas/logs sem PII (quantidade, duração, falha), inspecionar cron.job_run_details; recuperação do job privado autorizado a partir da data local atual, sem preencher lacuna passada. Job em plano Free pausado não executa; antes de demo restaurar serviço e recuperar a janela prospectiva. Mudança de fuso permanece pendente; não fabricar ocorrências ou realizações.
- Não expor funções privilegiadas para clientes, não usar service_role em app nem endpoint Cron público sem autenticação.

## Justificativa

É uma arquitetura simples de operação, sem servidor próprio, com tooling documentado para monorepo. O backend/autorizações permanecem no Supabase, Web e Mobile compartilham o domínio. CI usa banco local descartável, um projeto remoto de demonstração evita custo de múltiplos ambientes; staging adicional só se justificado e aprovado. A alternativa de agendamento no banco reduziria dependência de Web/segredo de chamada; a execução e a evidência em vídeo demonstram o app Mobile sem distribuição pública ou submissão a loja. Restrições do Free tier, e-mail, autenticidade dos tokens e disponibilidade não serão escondidas.

## Consequências

- Positivas: deploy determinístico controlado, URL HTTPS Web no Vercel Hobby aprovado + código Mobile reproduzível e vídeo, separação de dados, cron centralizado aprovado (ativação/validação pendentes), pipeline auditável.
- Negativas: projeto Free pode pausar; integração de execução Android e validação física a verificar; SMTP exige conta/remetente autorizados; usuários anônimos exigem proteção. A configuração não foi executada, não houve teste de disponibilidade, compatibilidade ou custo da conta.

## Verificação antes do aceite de implementação

- Web acessível HTTPS no Vercel Hobby, após checagem de elegibilidade, provisionamento autorizado e gates; uma tela renderizada com shell Next e Tamagui, sessão e cache corretos. Mobile executa em emulador e aparelho físico com o mesmo backend de demo, autenticação/isolamento e fluxo crítico verificados. APK de distribuição, download público e cadastro de loja não integram o aceite.
- CI não pode resetar ou gravar no demo, keys públicas nunca autorizam acesso a família errada; acesso revogado falha inclusive payload Realtime; branch indevida não publica.
- Duas contas de adulto verificadas, criar família, convite para e-mail não membro do projeto, parear criança, revogar dispositivo; não depender de e-mail default restrito.
- Após a aprovação S1-04, validar: Cron roda e reexecuta sem duplicação; janela cobre hoje e futuros; falha e recuperação testadas no ambiente isolado; confirmar estado Free 1–2 dias antes da demo.
- Release registra SHA e smoke, ausência de segredos, instruções de execução Mobile e doc de entrega. Nenhuma promessa de 100% conformidade ou SLA.
- Estimativa anterior de implantação/operação 7–12 h precisa ser recalibrada após a fundação; distribuição pública deixa de ser atividade prevista, mas validação Android continua. Não somar duas vezes se já contabilizado no backlog.

## Impacto documental caso aprovado

Criar ADR-021 integralmente aceito somente após aprovação de todas as partes, com dependência do ADR-020 já aceito; executar revisão cruzada e gate. Subdecisões de e-mail e estratégia Mobile aprovadas por Maria em 27/12/2026, e escolha de Vercel Hobby e Supabase local/CI + demo Free reafirmada em 27/12 às 14h39 BRT e esclarecida em 14h40 como decisão já tomada, registradas no índice/registro. Complemento Mobile já existente no ADR-003; não alterar ADRs aceitos sem impacto concreto ou promover a ativação remota de Cron sem autorização específica. O modelo continua proposto e ajustes físicos futuros requerem revisão semântica e gate. Não há implementação concluída por este registro.

## Referências consultadas em 26/12/2026

- Vercel monorepo/Turbo: https://vercel.com/docs/monorepos ; https://vercel.com/docs/monorepos/turborepo ; https://vercel.com/legal/terms
- Vercel pipeline externo: https://vercel.com/docs/git/external-pipelines ; https://vercel.com/docs/project-configuration/git-configuration ; https://vercel.com/docs/plans/hobby ; https://vercel.com/docs/frameworks/full-stack/nextjs
- Netlify frameworks/monorepo/credit: https://docs.netlify.com/build/frameworks/overview/ ; https://docs.netlify.com/build/configure-builds/overview/ ; https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- Next self-hosting e env: https://nextjs.org/docs/app/guides/self-hosting ; https://nextjs.org/docs/app/guides/environment-variables
- Expo EAS: https://docs.expo.dev/build-reference/apk/ ; https://docs.expo.dev/build/eas-json/ ; https://docs.expo.dev/build-reference/build-with-monorepos/ ; https://docs.expo.dev/guides/environment-variables/ ; https://expo.dev/pricing
- Supabase ambientes/CLI: https://supabase.com/docs/guides/local-development ; https://supabase.com/docs/guides/deployment/managing-environments ; https://supabase.com/docs/guides/deployment ; https://supabase.com/docs/guides/platform/free-project-pausing ; https://supabase.com/docs/guides/platform/billing-on-supabase ; https://supabase.com/docs/guides/platform/backups ; https://supabase.com/docs/guides/platform/cost-control ; https://supabase.com/pricing
- Supabase Cron: https://supabase.com/docs/guides/cron
- Auth: https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/docs/guides/auth/auth-anonymous ; https://supabase.com/docs/guides/auth/testing-auth-flows ; https://supabase.com/docs/guides/auth/rate-limits
- Provedores SMTP (condicionais): https://resend.com/pricing ; https://resend.com/changelog/three-domains-on-the-free-tier ; https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans
- Complemento 27/12/2026 (Google e custo): https://supabase.com/kb/troubleshooting/using-google-smtp-with-supabase-custom-smtp-ZZzU4Y ; https://support.google.com/mail/answer/22839 ; https://support.google.com/accounts/answer/185833 ; https://developers.google.com/workspace/gmail/api/auth/scopes ; https://developers.google.com/identity/protocols/oauth2 ; https://docs.cloud.google.com/compute/docs/tutorials/sending-mail ; https://firebase.google.com/docs/extensions/official/firestore-send-email ; https://supabase.com/docs/guides/functions/limits ; https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan ; https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders ; https://supabase.com/partners/catalog/resend

- Brevo (subdecisão aprovada): https://developers.brevo.com/docs/smtp-integration ; https://developers.brevo.com/docs/send-a-transactional-email ; https://help.brevo.com/hc/en-us/articles/115000188150-Troubleshooting-Issues-with-Brevo-SMTP ; https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans

- Distribuição Mobile (revisão 27/12/2026): https://docs.expo.dev/build/internal-distribution/ ; https://docs.expo.dev/build/building-on-ci/ ; https://expo.dev/pricing ; https://docs.github.com/en/actions/concepts/billing-and-usage ; https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases ; https://firebase.google.com/products/app-distribution ; https://firebase.google.com/docs/app-distribution/troubleshooting?platform=android ; https://support.google.com/googleplay/android-developer/answer/6112435 ; https://developer.apple.com/br/help/account/membership/program-enrollment ; https://developer.android.com/blog/posts/android-developer-verification-2027?hl=pt-BR ; https://developer.android.com/developer-verification/guides/limited-distribution ; https://developer.android.com/developer-verification/guides/faq?hl=pt-BR
