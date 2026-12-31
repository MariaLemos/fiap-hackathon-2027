# CresceDia — melhorias opcionais

Esta lista reúne ideias para considerar somente se houver tempo após cumprir e homologar os requisitos obrigatórios e preservar a reserva da entrega. Não constitui compromisso de implementação, etapa do cronograma, requisito acadêmico ou alteração dos ADRs aprovados. Não contratar serviços pagos.

## Foto da família na polaroid do banner

- Decisão de Maria em 30/12/2026: adicionar à lista opcional; **não incluir no cronograma**.
- Objetivo: tornar o espaço familiar mais afetivo, permitindo que o responsável escolha, recorte, comprima, substitua ou remova uma única foto da família; manter a ilustração atual como fallback.
- Escopo se houver tempo: Web e Android, objeto privado vinculado à família no Supabase Storage, autorização por vínculo vigente do responsável, limitação do tamanho/tipo, remoção de metadados desnecessários, acesso restrito e limpeza das imagens substituídas. Validar isolamento entre famílias e revogação, erros e recuperação. Não usar URL pública ou imagens reais em testes/artefatos.
- Estimativa preliminar: 1–2 dias de implementação e testes; reestimar antes de priorizar. Plano gratuito possui armazenamento, mas confirmar limites e uso efetivo antes de provisionar. R$ 0 extra.
- Estado: **opcional, não iniciada, sem data**.
