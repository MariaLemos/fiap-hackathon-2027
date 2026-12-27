# Hackathon FIAP 2027

Projeto acadêmico da Pós Tech Front-end Engineering — Fase 5. Nome provisório do repositório; branding ainda pendente.

## Estado da fundação

B01 em execução. Este primeiro checkpoint estabelece a estrutura do workspace e preserva as decisões; A instalação base usa um lockfile gerado em runner GitHub Actions; Web/Mobile executáveis, testes e CI integral ainda precisam de implementação e validação. Não há deploy ou release.

## Estrutura

- `apps/web`: entradas da aplicação Next.js (App Router).
- `apps/mobile`: entradas React Native/Expo Router.
- `packages/core`: domínio e aplicação independentes.
- `packages/infrastructure`: adaptadores externos (Supabase).
- `packages/ui`: design system universal Tamagui.
- `packages/presentation`: apresentação compartilhada e contrato de navegação.
- `supabase`: migrations, funções e testes do banco local.
- `docs/architecture`: decisões técnicas, propostas, rastreabilidade e verificador.

## Documentação

[Índice de decisões e rastreabilidade](docs/architecture/Indice-Decisoes-e-Rastreabilidade-Hackathon.md) · [Plano de execução](docs/architecture/Plano-Execucao-Hackathon-2027.md).

```sh
python3 docs/architecture/verificar_documentacao_hackathon.py --root docs/architecture --self-test
```

O verificador é obrigatório e não pode ser substituído por regeneração automática de hashes. Para instalar a estrutura atual, use Node 22.24.0 e pnpm 10.34.10: `pnpm install --frozen-lockfile`. O lockfile é único e versionado. Não usar dados reais ou credenciais; nenhum serviço pago está autorizado.
