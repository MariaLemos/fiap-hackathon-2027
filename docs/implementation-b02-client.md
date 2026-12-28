# B02 — integração dos clientes (escopo de infraestrutura)

O adaptador único em `packages/infrastructure` usa Supabase SDK 2.121.0, release oficial 21/12/2026, Node >=22, e URL polyfill 4.0.0 no adaptador Mobile conforme orientação do SDK React Native. Nenhuma sessão persiste, nada autentica ou escreve no domínio: o RPC `backend_readiness()` retorna somente marcador fixo sem elevação de privilégio. Login/pareamento/RLS de família pertencem a B04. As telas de produto B03 continuam como exemplos, sem alterar identidade e navegação.

## Execução local

Inicie a pilha em `supabase/` conforme README; obtenha somente chave publicável/anon do status. Copie os exemplos de env para `.env.local` e rode Web/Mobile conforme README da raiz. A rota técnica `/foundation` ou deep link `fiap-hackathon-2027://foundation` tem "Verificar conexão": a resposta vem do RPC real via Data API. Se config faltar/for inválida a interface informa indisponibilidade, se rede/RPC falhar não exibe erro interno; retry manual. Não há dados pessoais nem sessão. Web local usa loopback, Android emulador usa 10.0.2.2. Para build Android nativo descartável em CI, o plugin restringe HTTP ao host 10.0.2.2; builds de demo não habilitam esta exceção. Em CI, pilhas locais descartáveis independentes dos jobs verificam Web/Android; somente public key efêmera compõe bundles; nenhuma credencial remota. O teste Cypress de resposta usa rede real e a injeção de falha é explícita, não substitui o backend bem-sucedido.

## Aparelho físico — gate futuro, não executado

1. Fixar o SHA de integração/release candidato e verificar gates (ci-required + Android/Maestro) do mesmo código. Obter ABI/Android do aparelho autorizado (não presumir arm64-v8a).
2. Selecionar endpoint sintético autorizado e alcançável por HTTPS, com chave publicável e isolamento. 10.0.2.2 é alias do host do emulador, não IP da rede do aparelho. Não alterar proteção de rede global; plugin de cleartext só para CI local e domínio exato 10.0.2.2, sem uso em build de demo. A configuração demo e Brevo continuam pendentes.
3. Quando autorizado, build local/sob demanda do SHA, ABI correta, JavaScript integrado, assinatura instalável de teste, verificar `apksigner`, hash, ABI e SHA. Não anexar APK em workflow público, não EAS/Play/registro de distribuição. Transferir internamente com autorização para instalar no dispositivo da Maria; registrar build/hash/dispositivo e execução, sem incluir segredos ou dados reais.
4. Verificar abertura, navegação e resposta real do backend; desligar/reconectar rede no dispositivo quando puder, observar erro/recuperação e registrar evidência. Este gate é posterior e **não** foi confirmado pelo emulador.

B02 demo remoto/SMTP Brevo e release mínimo ainda não concluídos.
