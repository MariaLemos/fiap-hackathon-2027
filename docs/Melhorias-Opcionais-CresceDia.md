# CresceDia — melhorias opcionais

Esta lista reúne ideias para considerar somente se houver tempo após cumprir e homologar os requisitos obrigatórios e preservar a reserva da entrega. Não constitui compromisso de implementação, etapa do cronograma, requisito acadêmico ou alteração dos ADRs aprovados. Não contratar serviços pagos.

## Foto da família na polaroid do banner

- Decisão de Maria em 30/12/2026: adicionar à lista opcional; **não incluir no cronograma**.
- Objetivo: tornar o espaço familiar mais afetivo, permitindo que o responsável escolha, recorte, comprima, substitua ou remova uma única foto da família; manter a ilustração atual como fallback.
- Escopo se houver tempo: Web e Android, objeto privado vinculado à família no Supabase Storage, autorização por vínculo vigente do responsável, limitação do tamanho/tipo, remoção de metadados desnecessários, acesso restrito e limpeza das imagens substituídas. Validar isolamento entre famílias e revogação, erros e recuperação. Não usar URL pública ou imagens reais em testes/artefatos.
- Estimativa preliminar: 1–2 dias de implementação e testes; reestimar antes de priorizar. Plano gratuito possui armazenamento, mas confirmar limites e uso efetivo antes de provisionar. R$ 0 extra.
- Estado: **opcional, não iniciada, sem data**.

## Personalização visual dos e-mails transacionais

- Decisão de Maria em 01/01/2027: incluir somente na lista de melhorias se houver tempo; **não incluir no cronograma obrigatório**.
- Objetivo: aplicar a identidade do CresceDia (logo, roxo/lilás, tipografia, estrelas e textos acolhedores) aos e-mails de confirmação de endereço, convites de responsáveis e demais fluxos transacionais existentes.
- Escopo se houver tempo: templates responsivos e acessíveis, botão principal claro, fallback em texto simples, validação em Gmail e Yahoo; manter URLs e ações de autenticação/aceite seguras, sem rastreamento de credenciais ou mudanças no comportamento obrigatório.
- Estado: **opcional, não iniciada, sem data**. A correção funcional do aceite de convite é tarefa obrigatória separada. Sem custo adicional.
